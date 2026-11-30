import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.REVIEW_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true });

function reply(status, body) {
  let release, started, finished;
  return {
    status, body,
    gate: new Promise((resolve) => { release = resolve; }),
    started: new Promise((resolve) => { started = resolve; }),
    finished: new Promise((resolve) => { finished = resolve; }),
    release: () => release(),
    onStart: () => started(),
    onFinish: () => finished(),
  };
}

async function check(plans, run, { lang = 'en', viewport = { width: 390, height: 640 }, fontSize = 16 } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block', locale: 'en-IN', viewport });
  const errors = [];
  const page = await context.newPage();
  await page.addInitScript((lang) => localStorage.setItem('ui.lang', JSON.stringify(lang)), lang);
  page.on('pageerror', (error) => errors.push(error.message));
  await context.route('https://**/*', (route) => route.abort());
  let requests = 0;
  await context.route('**/api/ask', async (route) => {
    const plan = plans[requests++];
    assert(plan, 'the UI must not send an unexpected extra request');
    plan.onStart();
    await plan.gate;
    try { await route.fulfill({ status: plan.status, json: plan.body }); }
    catch { /* Stop/New conversation intentionally abort an in-flight browser request. */ }
    finally { plan.onFinish(); }
  });
  try {
    await page.goto(`${base}/#voice`);
    await page.locator('#question').waitFor();
    await page.evaluate((size) => { document.documentElement.style.fontSize = `${size}px`; }, fontSize);
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    for (const plan of plans) plan.release();
    await context.close();
  }
}

async function submit(page, text, plan) {
  await page.locator('#question').fill(text);
  await page.locator('#question').press('Enter');
  await plan.started;
}

async function focused(page, selector, message) {
  assert(await page.locator(selector).evaluate((element) => element === document.activeElement), message);
}

async function visibleQuestion(page, stage) {
  await page.waitForFunction(() => {
    const input = document.querySelector('#question');
    const rect = input.getBoundingClientRect();
    const header = document.querySelector('.phone-nav').getBoundingClientRect();
    const footer = document.querySelector('.bottom-nav').getBoundingClientRect();
    const top = header.height ? header.bottom : 0;
    const bottom = footer.height ? footer.top : innerHeight;
    return document.activeElement === input && rect.top >= top - 1 && rect.bottom <= bottom + 1;
  });
  const bounds = await page.locator('#question').evaluate((input) => {
    const rect = input.getBoundingClientRect();
    const header = document.querySelector('.phone-nav').getBoundingClientRect();
    const footer = document.querySelector('.bottom-nav').getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, header: header.height ? header.bottom : 0, footer: footer.height ? footer.top : innerHeight };
  });
  assert(bounds.top >= bounds.header - 1 && bounds.bottom <= bounds.footer + 1, `${stage}: focused composer is actually visible: ${JSON.stringify(bounds)}`);
}

try {
  for (const status of [403, 429, 503]) {
    const plan = reply(status, { error: 'Simulated review failure' });
    await check([plan], async (page) => {
      const question = `Question retried after ${status}`;
      await page.locator('#voice-error').evaluate((element) => { window.reviewErrorRegion = element; });
      await submit(page, question, plan);
      await focused(page, '#question', 'keyboard submission keeps focus during a pending request');
      assert(await page.locator('#question').evaluate((element) => element.readOnly && !element.disabled));
      plan.release();
      await page.waitForFunction(() => document.querySelector('#voice-error')?.textContent.trim());
      const alert = page.getByRole('alert');
      assert.equal(await alert.count(), 1);
      assert(await alert.evaluate((element) => element === window.reviewErrorRegion), 'the live region exists before its message changes');
      assert.equal(await alert.getAttribute('aria-atomic'), 'true');
      assert.equal(await page.locator('#question').inputValue(), question);
      assert.equal(await page.locator('#question').getAttribute('aria-describedby'), 'voice-error');
      await focused(page, '#question', `${status} leaves the restored question ready for keyboard retry`);
      assert.equal(await page.locator('.bubble.user').count(), 0, 'failed requests do not leave an unanswered duplicate turn');
    });
  }

  const moved = reply(503, { error: 'Simulated failure after a focus change' });
  await check([moved], async (page) => {
    await submit(page, 'Keep my chosen focus', moved);
    await page.getByRole('button', { name: 'Voice', exact: true }).focus();
    moved.release();
    await page.waitForFunction(() => document.querySelector('#voice-error')?.textContent.trim());
    assert(await page.getByRole('button', { name: 'Voice', exact: true }).evaluate((element) => element === document.activeElement), 'an error does not steal deliberately moved focus');
  });

  const clicked = reply(503, { error: 'Simulated failure after pressing Send' });
  await check([clicked], async (page) => {
    await page.locator('#question').fill('Return after the Send button was disabled');
    await page.getByRole('button', { name: 'Send', exact: true }).focus();
    await page.keyboard.press('Enter');
    await clicked.started;
    clicked.release();
    await page.waitForFunction(() => document.querySelector('#voice-error')?.textContent.trim());
    await focused(page, '#question', 'a keyboard-activated Send failure returns to the question');
  });

  const longAnswer = 'Practical field observations and next steps.\n'.repeat(90);
  const first = reply(200, { mode: 'live', answer: longAnswer });
  const second = reply(200, { mode: 'live', answer: `Follow-up guidance.\n${longAnswer}` });
  await check([first, second], async (page) => {
    await submit(page, 'First long conversation turn', first);
    first.release();
    await page.waitForFunction(() => document.querySelectorAll('.bubble.assistant').length === 1 && !document.querySelector('form.composer').matches('[aria-busy="true"]'));
    await focused(page, '#question', 'a successful keyboard request preserves composer focus');
    await submit(page, 'Follow up without moving me', second);
    const choice = page.getByRole('button', { name: 'Text', exact: true });
    await choice.focus();
    await choice.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    second.release();
    await page.waitForFunction(() => document.querySelectorAll('.bubble.assistant').length === 2 && !document.querySelector('form.composer').matches('[aria-busy="true"]'));
    assert(await choice.evaluate((element) => element === document.activeElement), 'a long answer does not move focus from the user’s chosen control');
    assert(Math.abs(await page.evaluate(() => scrollY) - before) <= 1, 'a long answer scrolls the conversation internally without moving the document');
    assert.equal(await page.locator('#voice-error').textContent(), '');
  });

  for (const action of ['Stop', 'New conversation']) {
    const cancelled = reply(200, { mode: 'live', answer: 'OBSOLETE cancelled answer' });
    await check([cancelled], async (page) => {
      const question = 'Pending request to cancel';
      await submit(page, question, cancelled);
      await page.getByRole('button', { name: action, exact: true }).click();
      await focused(page, '#question', `${action} returns focus from the disappearing control to the composer`);
      assert.equal(await page.locator('#question').inputValue(), action === 'Stop' ? question : '');
      assert.equal(await page.locator('form.composer').getAttribute('aria-busy'), 'false');
      cancelled.release();
      await cancelled.finished;
      await page.waitForTimeout(50);
      assert.equal(await page.getByText('OBSOLETE cancelled answer', { exact: true }).count(), 0);
      assert.equal(await page.locator('.bubble.user').count(), 0);
      assert.equal(await page.locator('#voice-error').textContent(), '');
    });
  }

  for (const lang of ['en', 'mr', 'hi']) {
    for (const viewport of [{ width: 320, height: 640 }, { width: 640, height: 320 }]) {
      const failure = reply(503, { error: 'Enlarged-text layout review' });
      await check([failure], async (page) => {
        await submit(page, 'Retry this question after the service returns', failure);
        await visibleQuestion(page, `${lang} ${viewport.width} request-start at 200% text`);
        failure.release();
        await page.waitForFunction(() => document.querySelector('#voice-error').textContent.trim());
        await visibleQuestion(page, `${lang} ${viewport.width} failed request at 200% text`);
        assert.equal(await page.locator('#question').inputValue(), 'Retry this question after the service returns');
      }, { lang, viewport, fontSize: 32 });
    }
  }

  for (const action of ['Stop', 'New conversation']) {
    for (const viewport of [{ width: 320, height: 640 }, { width: 640, height: 320 }]) {
      const cancelled = reply(200, { mode: 'live', answer: 'OBSOLETE enlarged-text request' });
      await check([cancelled], async (page) => {
        await submit(page, 'Cancel this enlarged-text request', cancelled);
        await page.getByRole('button', { name: action, exact: true }).click();
        await visibleQuestion(page, `${action} at 200% text ${viewport.width}`);
        cancelled.release();
        await cancelled.finished;
        await page.waitForTimeout(50);
        assert.equal(await page.getByText('OBSOLETE enlarged-text request', { exact: true }).count(), 0);
      }, { viewport, fontSize: 32 });
    }
  }
  console.log('PASS: announced 403/429/503 errors; focused composer stays visible in en/mr/hi portrait/landscape at 200% text; deliberate focus and long-chat scroll preserved; Stop/New conversation cancel stale replies.');
} finally { await browser.close(); }
