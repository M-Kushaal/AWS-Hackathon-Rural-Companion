import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.REVIEW_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ serviceWorkers: 'block', locale: 'en-IN', viewport: { width: 390, height: 640 } });
  await context.route('https://**/*', (route) => route.abort());
  const a = await context.newPage();
  const b = await context.newPage();
  await b.addInitScript(() => {
    window.blockReviewStorage = (event) => event.stopImmediatePropagation();
    window.addEventListener('storage', window.blockReviewStorage, true);
  });
  const errors = [];
  for (const page of [a, b]) page.on('pageerror', (error) => errors.push(error.message));

  await a.goto(`${base}/#schemes`);
  await a.locator('#q-age').focus();
  for (let i = 0; i < 10; i++) {
    await a.keyboard.press('Tab');
    const focused = await a.evaluate(() => {
      const element = document.activeElement;
      const rect = element.getBoundingClientRect();
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
      const header = document.querySelector('.phone-nav').getBoundingClientRect();
      return { main: Boolean(element.closest('main')), id: element.id, top: rect.top, bottom: rect.bottom, nav: nav.top, header: header.bottom };
    });
    if (focused.main) assert(focused.top >= focused.header && focused.bottom <= focused.nav, `keyboard focus remains visible: ${JSON.stringify(focused)}`);
  }

  await Promise.all([a.goto(`${base}/#saved`), b.goto(`${base}/#saved`)]);
  await Promise.all([a.locator('#draft').waitFor(), b.locator('#draft').waitFor()]);
  // Force B to keep its stale render. A functional update must still read the current records,
  // so correctness does not depend on the browser delivering a storage event before the click.
  await a.locator('#draft').fill('First tab record');
  await a.getByRole('button', { name: 'Save draft', exact: true }).click();
  assert.equal(await b.getByText('First tab record', { exact: false }).count(), 0);
  await b.locator('#draft').fill('Second tab record');
  await b.getByRole('button', { name: 'Save draft', exact: true }).click();
  await b.evaluate(() => window.removeEventListener('storage', window.blockReviewStorage, true));
  for (const page of [a, b]) {
    await page.getByText('First tab record', { exact: false }).first().waitFor();
    await page.getByText('Second tab record', { exact: false }).first().waitFor();
  }
  await b.getByRole('button', { name: 'Delete draft: First tab record', exact: true }).click();
  await a.getByText('First tab record', { exact: false }).first().waitFor({ state: 'detached' });
  await a.getByText('Second tab record', { exact: false }).first().waitFor();

  const longUrl = 'https://mahadbt.maharashtra.gov.in/Farmer/Registration/TrackApplication?applicationReference=20261130000123865309879871078989709871708975132646987989654321098';
  await a.locator('#draft').fill(longUrl);
  await a.getByRole('button', { name: 'Save draft', exact: true }).click();
  assert.equal(await a.evaluate(() => document.documentElement.scrollWidth), 390, 'a realistic saved URL wraps within the phone');

  await a.goto(`${base}/#dues`);
  await a.locator('#dn').fill('Shared buyer');
  await a.locator('#da').fill('1000');
  await a.getByRole('button', { name: 'Add', exact: true }).click();
  await b.goto(`${base}/#dues`);
  await b.getByLabel('Amount received for Shared buyer').waitFor();
  await a.getByLabel('Amount received for Shared buyer').fill('600');
  await a.getByRole('button', { name: 'Received', exact: true }).click();
  await b.getByLabel('Amount received for Shared buyer').fill('500');
  await b.getByRole('button', { name: 'Received', exact: true }).click();
  for (const page of [a, b]) await page.getByText('Settled', { exact: true }).waitFor();
  const paid = await a.evaluate(() => JSON.parse(localStorage.getItem('rural-companion.records.v1'))['dues.items'][0].paid);
  assert.equal(paid, 1000, 'the second payment is capped against the latest saved balance');

  await a.setViewportSize({ width: 320, height: 640 });
  await a.goto(`${base}/#voice`);
  await a.locator('#question').waitFor();
  await a.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
    window.scrollTo(0, 0);
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('h1'));
    const selection = getSelection();
    selection.removeAllRanges(); selection.addRange(range);
  });
  await a.getByRole('toolbar', { name: 'Read selection aloud' }).waitFor();
  await a.waitForTimeout(100);
  const toolbar = await a.locator('.read-bar').evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
      header: document.querySelector('.phone-nav').getBoundingClientRect().bottom,
      nav: document.querySelector('.bottom-nav').getBoundingClientRect().top,
      buttons: [...element.querySelectorAll('button')].map((button) => ({ text: button.textContent, left: button.getBoundingClientRect().left, right: button.getBoundingClientRect().right, clipped: button.scrollWidth > button.clientWidth })),
    };
  });
  assert(toolbar.left >= 0 && toolbar.right <= 320 && toolbar.top >= toolbar.header && toolbar.bottom <= toolbar.nav, JSON.stringify(toolbar));
  assert(toolbar.buttons.every((button) => !button.clipped && button.left >= toolbar.left && button.right <= toolbar.right), 'all language labels remain readable at 200% text size');
  assert.deepEqual(errors, []);
  console.log('PASS: visible keyboard focus, long saved URLs, stale-tab additions/deletions, shared ledger payments, and read-aloud controls at 200% text.');
} finally { await browser.close(); }
