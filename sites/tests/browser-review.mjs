import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { translate } from '../src/lib/i18n.js';

// Run against the production preview with the API proxy enabled.
const base = process.env.REVIEW_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ serviceWorkers: 'block' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await context.route('https://**/*', (route) => route.abort());
const days = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 10, 30 + i)).toISOString().slice(0, 10));
const hours = Array.from({ length: 168 }, (_, i) => new Date(Date.UTC(2026, 10, 30, i)).toISOString().slice(0, 16));
await context.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: {
  current: { time: `${days[0]}T10:00`, temperature_2m: 25, relative_humidity_2m: 60, weather_code: 2, wind_speed_10m: 10, is_day: 1 },
  hourly: { time: hours, temperature_2m: hours.map(() => 25), precipitation_probability: hours.map(() => 20), wind_speed_10m: hours.map(() => 10) },
  daily: { time: days, weather_code: days.map(() => 2), temperature_2m_max: days.map(() => 29), temperature_2m_min: days.map(() => 19), precipitation_probability_max: days.map(() => 20), precipitation_sum: days.map(() => 0) },
} }));
const records = ['Lasalgaon', 'Pimpalgaon Baswant', 'Nashik'].map((market, i) => ({
  state: 'Maharashtra', district: 'Nashik', market, commodity: 'Onion', variety: 'Other',
  arrival_date: '30/11/2026', min_price: 1500, max_price: 2500, modal_price: 2000 + i * 100,
}));
await context.route('**/api/mandi?*', (route) => route.fulfill({ json: {
  mode: 'live', state: 'Maharashtra', fetchedAt: '2026-11-30T08:00:00Z', records,
} }));
await context.route('**/api/ask', (route) => route.fulfill({ json: { mode: 'live', answer: 'Compare mandi prices after transport and fees.' } }));
const screens = ['voice', 'sell', 'weather', 'crop-photo', 'sos', 'facilities', 'schemes', 'complaints',
  'land', 'tracker', 'dues', 'saved', 'price-outlook', 'health-trends', 'twin', 'alerts', 'abha', 'about'];
const overflow = [];
try {
  await page.goto(base);
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const lang of ['en', 'mr', 'hi']) {
      await page.evaluate((value) => localStorage.setItem('ui.lang', JSON.stringify(value)), lang);
      await page.reload();
      for (const screen of screens) {
        await page.goto(`${base}/#${screen}`);
        await page.getByRole('heading', { level: 1, name: translate(lang, `tool.${screen}`), exact: true }).waitFor();
        await page.getByText(translate(lang, 'screen.loading'), { exact: true }).waitFor({ state: 'hidden' });
        await page.waitForTimeout(40);
        assert.equal(await page.locator('main > .panel[role=alert]').count(), 0, `${screen} opened successfully`);
        const sizes = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
        if (sizes.scroll > sizes.width + 1) overflow.push({ screen, lang, ...sizes });
      }
    }
  }
  await page.evaluate(() => localStorage.setItem('ui.lang', '"en"'));
  await page.reload();
  await page.goto(`${base}/#weather`);
  await page.getByRole('button', { name: 'Temperature', exact: true }).click();
  await page.getByRole('button', { name: 'Rain chance', exact: true }).click();
  await page.getByRole('img', { name: 'Rain chance by hour' }).waitFor();
  await page.goto(`${base}/#sell`);
  await page.locator('.hero-result .amount').waitFor();
  assert.doesNotMatch(await page.locator('.hero-result .amount').innerText(), /NaN|Infinity/);
  await page.goto(`${base}/#voice`);
  for (const id of ['sell', 'weather', 'land']) {
    await page.locator('.quick-tool').filter({ has: page.getByText(translate('en', `tool.${id}`), { exact: true }) }).click();
    await page.getByRole('heading', { level: 1, name: translate('en', `tool.${id}`), exact: true }).waitFor();
    await page.goto(`${base}/#voice`);
  }
  await page.locator('#question').fill('Where should I sell onion?');
  await page.locator('button[type=submit]').click();
  await page.getByText('Compare mandi prices after transport and fees.', { exact: false }).waitFor();
  await page.goto(`${base}/#land`);
  for (const doc of ['a', 'b']) {
    for (const [key, value] of Object.entries({ survey_no: '214/2', owner: 'Ramesh Patil', area: '1.20 hectare', village: 'Lasalgaon' })) {
      await page.locator(`#${doc}-${key}`).fill(value);
    }
  }
  await page.getByRole('button', { name: /save report/i }).click();
  await page.goto(`${base}/#saved`);
  await page.locator('main').getByText(/214\/2/).waitFor();
  assert.equal(await page.locator('main').getByText(/214\/2/).count(), 1, 'saved land report is visible');
  await page.locator('#draft').fill('Review backup round trip');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  const download = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup', exact: true }).click()]);
  const file = await download[0].path();
  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByText(/Restored \d+ record collections/).waitFor();
  await page.waitForTimeout(1500);
  await page.getByText('Review backup round trip', { exact: false }).first().waitFor();
  await page.goto(`${base}/#dues`);
  await page.locator('#dn').fill('Onion buyer');
  await page.locator('#da').fill('1000');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByLabel('Amount received for Onion buyer').fill('1200');
  await page.getByRole('button', { name: 'Received', exact: true }).click();
  await page.getByText('Settled', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('Settled', { exact: true }).waitFor();
  // A populated narrow ledger must remain readable, not just avoid page overflow.
  const nameWidth = await page.locator('main .table tbody tr').first().locator('td').first().evaluate((cell) => cell.getBoundingClientRect().width);
  assert(nameWidth >= 120, `ledger entry column is readable (${nameWidth}px)`);
  await page.goto(`${base}/#facilities`);
  await page.getByText('Some map images could not load.', { exact: false }).waitFor();
  await page.goto(`${base}/#saved`);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    window.restoreReviewStorage = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function (key, value) {
      if (key === 'rural-companion.records.v1') throw new DOMException('Storage full', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.locator('#draft').fill('Keep this text if saving fails');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  assert.equal(await page.locator('#draft').inputValue(), 'Keep this text if saving fails');
  await page.getByRole('alert').waitFor();
  await page.evaluate(() => window.restoreReviewStorage());
  await context.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: {} }));
  await page.goto(`${base}/#weather`);
  await page.getByRole('alert').filter({ hasText: 'Could not load the forecast' }).waitFor();
  await page.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  for (const invalid of [null, {}, 'invalid!']) {
    await page.evaluate((value) => {
      localStorage.setItem('ui.lang', JSON.stringify(value));
      localStorage.setItem('theme', JSON.stringify(value));
    }, invalid);
    await page.goto(`${base}/#facilities`);
    await page.reload();
    await page.locator('main h1').waitFor();
    await page.getByText('From OpenStreetMap', { exact: false }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ui.lang'))), 'en');
  }
  for (const hash of ['constructor', '__proto__', 'toString', 'unknown-tool']) {
    await page.goto(`${base}/#${hash}`);
    await page.getByRole('heading', { name: 'Assistant', exact: true, level: 1 }).waitFor();
    await page.locator('#question').waitFor();
  }
  await mkdir('review', { recursive: true });
  await writeFile('review/browser-results.json', JSON.stringify({ combinations: 162, errors, overflow, journeys: ['chat', 'weather chart', 'mandi ranking', 'manual land comparison and save', 'backup restore round trip', 'ledger overpayment and reload', 'populated mobile ledger readability', 'map failure notice', 'storage failure preserves draft', 'invalid weather response recovery'] }, null, 2));
  console.log(JSON.stringify({ combinations: 162, errors, overflow }, null, 2));
  assert.deepEqual(errors, [], 'no runtime exceptions');
  assert.deepEqual(overflow, [], 'no page-level horizontal overflow');
} finally {
  await browser.close();
}
