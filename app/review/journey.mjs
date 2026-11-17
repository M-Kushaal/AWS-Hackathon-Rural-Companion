// Core journey at phone size in Marathi, plus failure cases. Uses 2 Gemini calls (question + follow-up).
// Usage (from app/): node review/journey.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://localhost:5173';
const OUT = 'review/walk';
fs.mkdirSync(OUT, { recursive: true });
const log = (m) => console.log(m);
const browser = await chromium.launch();
const step = async (name, fn) => { try { await fn(); } catch (e) { log(`[${name}] FAILED: ${e.message.split('\n')[0]}`); } };

// ---------- Phone, Marathi ----------
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'mr-IN', acceptDownloads: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => log(`PAGE ERROR: ${e.message}`));
const open = async (tab) => { await page.goto(`${BASE}/#${tab}`); await page.waitForTimeout(1500); };

await step('first screen', async () => {
  await page.goto(BASE);
  await page.evaluate(() => localStorage.setItem('ui.lang', JSON.stringify('mr')));
  await page.reload();
  await page.waitForTimeout(1500);
  const big = page.locator('.speak-big');
  log(`[first] big speak button: "${await big.textContent().catch(() => 'none')}"`);
  log(`[first] example chips: ${await page.locator('.chips .chip').count()}`);
  log(`[first] bottom tabs: ${(await page.locator('.bottom-nav button').allTextContents()).join(' | ')}`);
  await page.screenshot({ path: `${OUT}/j-phone-voice.png` });
});

await step('assistant + follow-up', async () => {
  await page.locator('.chips .chip').first().click();
  await page.locator('.bubble.assistant:not(.muted)').first().waitFor({ timeout: 60000 });
  const first = await page.locator('.bubble.assistant').first().textContent();
  log(`[assistant] answer 1: ${first.slice(0, 160)}`);
  log(`[assistant] action buttons: ${(await page.locator('.chip.action').allTextContents()).join(' | ')}`);
  await page.locator('#question').fill('त्यासाठी वाहतूक खर्च किती येईल?'); // "how much will transport cost for that?"
  await page.getByRole('button', { name: 'पाठवा' }).click();
  await page.locator('.bubble.assistant:not(.muted)').nth(1).waitFor({ timeout: 60000 });
  const second = await page.locator('.bubble.assistant').nth(1).textContent();
  log(`[assistant] follow-up answer: ${second.slice(0, 200)}`);
  await page.screenshot({ path: `${OUT}/j-phone-chat.png`, fullPage: true });
});

await step('assistant -> sell', async () => {
  const action = page.locator('.chip.action').first();
  if (await action.count()) {
    await action.click();
    await page.waitForTimeout(2000);
    log(`[handoff] opened: ${page.url().split('#')[1]}; crop selected: ${await page.locator('#s-crop').inputValue().catch(() => '-')}`);
  } else log('[handoff] no action button to test');
});

await step('sell (marathi)', async () => {
  await open('sell');
  await page.waitForTimeout(1500);
  log(`[sell] hero: ${(await page.locator('.hero-result').textContent().catch(() => 'none')).replace(/\s+/g, ' ').slice(0, 220)}`);
  log(`[sell] sub-tabs: ${(await page.locator('.subtabs button').allTextContents()).join(' | ')}`);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  log(`[sell] page width ${sw} at 390 (no sideways scroll if 390)`);
  await page.screenshot({ path: `${OUT}/j-phone-sell.png`, fullPage: true });
});

await step('land partial', async () => {
  await open('land');
  await page.locator('#a-survey_no').fill('214/2');
  await page.locator('#b-survey_no').fill('214/2');
  await page.waitForTimeout(300);
  log(`[land] verdict with only survey numbers: ${await page.locator('section.panel p.strong').first().textContent()}`);
  log(`[land] statuses: ${(await page.locator('.field-status').allTextContents()).slice(0, 4).map((s) => s.split('.')[0]).join(' | ')}`);
  await page.getByRole('button', { name: 'अहवाल जतन करा' }).click();
  log(`[land] saved note: ${await page.locator('.result-ok.small').textContent().catch(() => 'none')}`);
});

await step('schemes', async () => {
  await open('schemes');
  log(`[schemes] results before answering: ${await page.locator('article.panel').count()}`);
  const set = (k, v) => page.locator(`#q-${k}`).fill ? null : null;
  await page.locator('#q-age').fill('34');
  await page.locator('#q-work').selectOption('farming');
  await page.locator('#q-land').fill('3');
  await page.locator('#q-gender').selectOption('woman');
  await page.locator('#q-excluded').selectOption('no');
  await page.locator('#q-pension').selectOption('no');
  await page.locator('#q-lpg').selectOption('no');
  await page.locator('#q-poor').selectOption('yes');
  await page.waitForTimeout(300);
  const statuses = await page.locator('article.panel .strong').allTextContents();
  log(`[schemes] results: ${statuses.join(', ')}`);
  await page.locator('#q-age').fill('300');
  log(`[schemes] age 300 -> ${await page.locator('.result-bad').first().textContent().catch(() => 'no error')}, results shown: ${await page.locator('article.panel').count()}`);
  await page.locator('#q-age').fill('34');
  await page.getByRole('button', { name: 'माझ्या अर्जांमध्ये जोडा' }).first().click();
  await open('tracker');
  log(`[tracker] first entry: ${(await page.locator('article.panel h2').first().textContent().catch(() => 'none'))}; checklist items: ${await page.locator('article.panel label.check').count()}`);
});

await step('saved', async () => {
  await open('saved');
  log(`[saved] land reports listed: ${await page.locator('section.panel').nth(1).locator('li').count()}`);
  await page.locator('#draft').fill('Ask talathi about 8A');
  await page.getByRole('button', { name: 'Save draft' }).click();
  log(`[saved] sync button present: ${(await page.getByRole('button', { name: /sync/i }).count()) > 0}`);
  const dl = page.waitForEvent('download', { timeout: 5000 });
  await page.getByRole('button', { name: 'Download backup' }).click();
  const file = await dl;
  log(`[saved] backup file: ${file.suggestedFilename()}`);
  await page.reload();
  await page.waitForTimeout(800);
  log(`[saved] drafts after reload: ${await page.locator('section.panel').nth(2).locator('li').count()}`);
});

await step('alerts', async () => {
  await open('alerts');
  log(`[alerts] notification button present: ${(await page.getByRole('button', { name: /notification/i }).count()) > 0}`);
});

// ---------- Failures ----------
await step('price API down', async () => {
  const p2 = await ctx.newPage();
  await p2.route('**/api/mandi**', (r) => r.abort());
  await p2.goto(`${BASE}/#sell`);
  await p2.waitForTimeout(2000);
  log(`[fail] sell with price API down: ${(await p2.locator('main .error').first().textContent().catch(() => 'no error shown')).slice(0, 160)}; hero shown: ${await p2.locator('.hero-result').count()}`);
  await p2.close();
});

await step('assistant API down', async () => {
  const p3 = await ctx.newPage();
  await p3.route('**/api/ask', (r) => r.abort());
  await p3.goto(`${BASE}/#voice`);
  await p3.waitForTimeout(1200);
  await p3.locator('#question').fill('कांद्याचा भाव?');
  await p3.locator('form.composer button[type=submit]').click();
  await p3.waitForTimeout(1200);
  log(`[fail] assistant down: "${await p3.locator('main .error').first().textContent().catch(() => 'no error')}"; question kept: ${(await p3.locator('#question').inputValue()) === 'कांद्याचा भाव?'}`);
  await p3.close();
});

await step('offline', async () => {
  await open('sell');
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.reload().catch(() => {});
  await page.waitForTimeout(2000);
  log(`[fail] offline sell: ${(await page.locator('main .notice, main .note, main .error').first().textContent().catch(() => 'nothing')).slice(0, 160)}`);
  await ctx.setOffline(false);
});

await browser.close();
