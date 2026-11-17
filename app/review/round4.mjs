// Checks round-4 fixes: Marathi read-aloud, collapsed explainers, health trends shows spikes only.
// Uses 2 Gemini calls (translate + speech). Usage (from app/): node review/round4.mjs
import { chromium } from 'playwright';

const BASE = 'http://localhost:5173';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'en-IN' });
page.on('pageerror', (e) => console.log(`PAGE ERROR: ${e.message}`));
const open = async (tab) => { await page.goto(`${BASE}/#${tab}`); await page.waitForTimeout(1500); };
const step = async (name, fn) => { try { await fn(); } catch (e) { console.log(`[${name}] FAILED: ${e.message.split('\n')[0]}`); } };

await step('read-aloud mr', async () => {
  await open('abha');
  const voices = await page.evaluate(() => speechSynthesis.getVoices().map((v) => v.lang).join(', ') || 'none');
  console.log(`[read-aloud] browser voices in headless Chrome: ${voices}`);
  await page.locator('.explain p').nth(1).evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  });
  await page.waitForTimeout(400);
  const bar = page.locator('.read-bar');
  const tr = page.waitForResponse((r) => r.url().includes('/api/translate'), { timeout: 60000 });
  const sp = page.waitForResponse((r) => r.url().includes('/api/tts'), { timeout: 90000 });
  const t0 = Date.now();
  await bar.getByRole('button', { name: 'मराठी' }).click();
  const r1 = await tr;
  console.log(`[read-aloud] translate HTTP ${r1.status()}`);
  const r2 = await sp;
  const body = await r2.json();
  console.log(`[read-aloud] speech HTTP ${r2.status()} after ${((Date.now() - t0) / 1000).toFixed(1)}s, ${body.audio ? Math.round((body.audio.length * 3) / 4 / 1024) + ' KB of ' + body.mimeType : body.error}`);
  await page.waitForTimeout(800);
  const playing = await page.evaluate(() => [...document.querySelectorAll('audio')].length);
  console.log(`[read-aloud] bar: "${await bar.textContent().catch(() => '(closed)')}"`);
  await page.screenshot({ path: 'review/walk/desk-readaloud-mr.png' });
});

await step('collapsed', async () => {
  await open('profit');
  await page.waitForTimeout(1000);
  const d = page.locator('details.explain');
  console.log(`[profit] calculation open by default: ${await d.evaluate((el) => el.open)}`);
  await page.locator('tbody tr').nth(1).getByRole('button').click();
  console.log(`[profit] after tapping a mandi, open: ${await d.evaluate((el) => el.open)}; summary: ${await d.locator('summary').textContent()}`);
  await open('price-outlook');
  await page.waitForTimeout(1000);
  console.log(`[outlook] explanation open by default: ${await page.locator('details.explain').evaluate((el) => el.open)}`);
  await open('land');
  console.log(`[land] "What this checks" open by default: ${await page.locator('details.explain').evaluate((el) => el.open)}`);
  await page.screenshot({ path: 'review/walk/desk-land-collapsed.png' });
});

await step('health', async () => {
  await open('health-trends');
  const banners = await page.locator('.alert-line').allTextContents();
  const normalShown = await page.getByText('Within the usual range').count();
  console.log(`[health] banners: ${banners.length}; "Within the usual range" rows shown: ${normalShown}`);
  console.log(`[health] note: ${await page.locator('main p.small.muted').first().textContent()}`);
  await page.screenshot({ path: 'review/walk/desk-health.png' });
});

await browser.close();
