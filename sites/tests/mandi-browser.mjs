import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ serviceWorkers: 'block', locale: 'en-IN' });
  await context.addInitScript(() => localStorage.setItem('ui.lang', '"en"'));
  let requests = 0;
  let price = 1000;
  await context.route('**/api/mandi?*', (route) => {
    requests++;
    return route.fulfill({ json: { mode: 'live', fetchedAt: new Date().toISOString(), records: [{
      commodity: 'Onion', market: 'Lasalgaon', district: 'Nashik', arrival_date: '30/11/2026',
      min_price: price, max_price: price, modal_price: price, suspect: false,
    }] } });
  });
  const page = await context.newPage();
  await page.clock.install();
  const base = process.env.REVIEW_URL || 'http://127.0.0.1:4173';
  await page.goto(`${base}/#sell`);
  await page.locator('.hero-result .amount').waitFor();
  let amount = await page.locator('.hero-result .amount').innerText();
  const changed = async () => {
    await page.waitForFunction((previous) => {
      const value = document.querySelector('.hero-result .amount')?.textContent;
      return Boolean(value && value !== previous);
    }, amount);
    amount = await page.locator('.hero-result .amount').innerText();
  };
  price = 1100;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await changed();
  price = 1200;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await changed();
  price = 1300;
  await page.clock.fastForward(6 * 60_000);
  await changed();
  await context.setOffline(true);
  await page.waitForFunction(() => /No connection\. Showing the saved copy/i.test(document.querySelector('main p.notice')?.textContent || ''));
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  assert.equal(await page.locator('.hero-result .amount').innerText(), amount, 'going offline preserves the last known comparison');
  price = 1350;
  await context.setOffline(false);
  await changed();
  await page.goto(`${base}/#saved`);
  await page.locator('#draft').waitFor();
  price = 1400;
  await page.clock.fastForward(6 * 60_000);
  await page.goto(`${base}/#sell`);
  await page.locator('.hero-result .amount').waitFor();
  await changed();
  assert(requests >= 5, `expected revalidation requests, got ${requests}`);
  console.log('PASS: mandi prices revalidate on focus, reconnect, visible polling and expired-cache screen reopening; offline provenance updates immediately.');
} finally { await browser.close(); }
