import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.REVIEW_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base);
  await page.evaluate(async () => {
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Service worker did not finish installation')), 15_000)),
    ]);
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    }
  });
  await page.evaluate(() => localStorage.setItem('offline.drafts', JSON.stringify([
    { id: 1, text: 'Offline visit after one online load', savedAt: new Date().toISOString() },
  ])));
  const cachedAssets = await page.evaluate(async () => {
    const keys = await caches.keys();
    const cache = await caches.open(keys.find((key) => key.startsWith('rural-companion-')));
    return (await cache.keys()).map((request) => request.url);
  });
  assert(cachedAssets.some((url) => /\/assets\/.*\.js$/.test(url)), 'production JS is cached on the first visit');
  assert(cachedAssets.some((url) => /\/assets\/.*\.css$/.test(url)), 'production CSS is cached on the first visit');
  await context.setOffline(true);
  // Saved has never been opened online in this browser context: its lazy chunk must already
  // be cached, not merely the initial assistant bundle.
  await page.goto(`${base}/#saved`);
  await page.getByText('Offline visit after one online load', { exact: false }).first().waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Offline visit after one online load', { exact: false }).first().waitFor();
  await page.locator('#draft').fill('Written without a connection');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Written without a connection', { exact: false }).first().waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: first-visit app assets cached; an unvisited screen opens offline; offline reload and records persist.');
} finally {
  await browser.close();
}
