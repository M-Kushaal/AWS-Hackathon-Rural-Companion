import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.REVIEW_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ serviceWorkers: 'block', locale: 'en-IN' });
  await context.route('https://**/*', (route) => route.abort());
  await context.route('**/assets/Health-*.js', (route) => route.abort());
  const page = await context.newPage();
  await page.goto(`${base}/#facilities`);
  await page.getByRole('alert').filter({ hasText: 'This tool could not open' }).waitFor();
  await page.getByRole('button', { name: 'Reload app', exact: true }).waitFor();
  await page.goto(`${base}/#voice`);
  await page.locator('#question').waitFor();
  assert.equal(await page.getByRole('alert').filter({ hasText: /\S/ }).count(), 0, 'navigation recovers from a failed chunk without an error message');
  await context.close();

  for (const scenario of ['complete', 'missing', 'invalid']) {
    const incomplete = scenario !== 'complete';
    const context = await browser.newContext({ serviceWorkers: 'block', locale: 'en-IN' });
    const errors = [];
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await context.route('https://**/*', (route) => route.abort());
    await context.route('**/api/mandi?*', (route) => route.fulfill({ json: { mode: 'empty', records: [] } }));
    await context.route('https://archive-api.open-meteo.com/**', (route) => {
      const end = new Date(`${new URL(route.request().url()).searchParams.get('end_date')}T00:00:00Z`);
      const dates = [];
      for (let year = 2016; year <= end.getUTCFullYear(); year++) {
        for (let day = 0; day < 30; day++) {
          if (scenario === 'missing' && year === end.getUTCFullYear() && day === 0) continue;
          dates.push(new Date(Date.UTC(year, end.getUTCMonth(), end.getUTCDate() - day)).toISOString().slice(0, 10));
        }
      }
      return route.fulfill({ json: { daily: { time: dates, precipitation_sum: dates.map((date) => scenario === 'invalid' && date === end.toISOString().slice(0, 10) ? 'invalid' : 1), temperature_2m_mean: dates.map(() => 20) } } });
    });
    await page.goto(`${base}/#price-outlook`);
    if (incomplete) {
      await page.getByText('Complete climate data is unavailable right now.', { exact: true }).waitFor();
      assert.equal(await page.locator('main > div > .panel table').count(), 0, 'a missing day cannot be presented as a full 30-day total');
    } else {
      await page.getByText('Rain, mm', { exact: true }).waitFor();
      const values = await page.getByRole('row').filter({ hasText: 'Rain, mm' }).locator('td').allTextContents();
      assert.deepEqual(values, ['Rain, mm', '30', '30']);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log('PASS: failed screen chunks recover through navigation; climate summaries require complete 30-day windows.');
} finally {
  await browser.close();
}
