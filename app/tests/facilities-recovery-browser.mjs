import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const base = process.env.REVIEW_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true });
try {
  for (const screen of ['facilities', 'twin']) {
    const context = await browser.newContext({ serviceWorkers: 'block', locale: 'en-IN', viewport: { width: 390, height: 844 } });
    await context.route('https://**/*', (route) => route.abort());
    let calls = 0;
    await context.route('**/data/facilities-osm.json', (route) => ++calls === 1 ? route.fulfill({ json: { facilities: null } }) : route.continue());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}/#${screen}`);
    await page.getByRole('alert').waitFor();
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await page.locator('.leaflet-container').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Try again', exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    assert.equal(calls, 2);
    await context.close();
  }
  console.log('PASS: damaged facilities recover in place on the facilities and village map screens.');
} finally { await browser.close(); }
