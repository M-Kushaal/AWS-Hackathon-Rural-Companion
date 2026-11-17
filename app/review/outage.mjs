// Price server failures. Usage (from app/):
//   node review/outage.mjs fresh    -> new browser, no saved copy, API blocked: expect an error and no ranking
//   node review/outage.mjs prime    -> visit once online so the offline helper saves a copy
//   node review/outage.mjs check    -> run after stopping the API server: expect the "saved copy" note
import { chromium } from 'playwright';

const BASE = 'http://localhost:5173';
const mode = process.argv[2];
const profile = 'review/walk/outage-profile';

if (mode === 'fresh') {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  await p.route('**/api/mandi**', (r) => r.abort());
  await p.goto(`${BASE}/#sell`);
  await p.waitForTimeout(2000);
  console.log(`[fresh] message: ${(await p.locator('main .error').first().textContent().catch(() => 'none')).slice(0, 170)}`);
  console.log(`[fresh] ranking shown: ${(await p.locator('.hero-result').count()) > 0}`);
  await b.close();
} else {
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/#sell`);
  if (mode === 'prime') {
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload();
    await p.waitForTimeout(2500);
    console.log(`[prime] hero: ${(await p.locator('.hero-result .where').textContent().catch(() => 'none'))}`);
  } else {
    await p.waitForTimeout(2500);
    console.log(`[check] note: ${(await p.locator('main .notice, main .error, main .note').first().textContent().catch(() => 'none')).slice(0, 170)}`);
    console.log(`[check] ranking shown from saved copy: ${(await p.locator('.hero-result').count()) > 0}`);
  }
  await ctx.close();
}
