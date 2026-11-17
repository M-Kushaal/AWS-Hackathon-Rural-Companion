// Checks the round-3 changes in a real browser. Uses 2 Gemini calls (complaint draft, translation).
// Usage (from app/): node review/features2.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://localhost:5173';
const OUT = 'review/walk';
fs.mkdirSync(OUT, { recursive: true });
const log = (m) => console.log(m);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-IN', permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
page.on('pageerror', (e) => log(`PAGE ERROR: ${e.message}`));

async function open(tab) {
  await page.goto(`${BASE}/#${tab}`);
  await page.waitForTimeout(1500);
}
async function step(name, fn) {
  try { await fn(); } catch (e) { log(`[${name}] FAILED: ${e.message.split('\n')[0]}`); }
}

await step('sidebar', async () => {
  await open('weather');
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await page.waitForTimeout(400);
  const w = await page.locator('nav.sidebar').evaluate((el) => el.getBoundingClientRect().width);
  log(`[sidebar] collapsed width ${Math.round(w)}px; tab labels hidden: ${!(await page.locator('.tab-label').first().isVisible())}`);
  await page.screenshot({ path: `${OUT}/desk-collapsed.png` });
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
});

await step('weather', async () => {
  await open('weather');
  await page.getByRole('button', { name: 'Rain chance' }).click();
  await page.locator('.wx-day').nth(6).click();
  await page.waitForTimeout(300);
  log(`[weather] chart caption after picking day 7: ${await page.locator('.wx .small.muted').first().textContent()}`);
  await page.screenshot({ path: `${OUT}/desk-weather-day7.png` });
});

await step('map', async () => {
  await open('facilities');
  await page.waitForTimeout(2000);
  const zoomOf = () => page.locator('.leaflet-tile-loaded').first().getAttribute('src').then((s) => Number(s.split('/').slice(-3)[0]));
  const paneShift = () => page.locator('.leaflet-map-pane').evaluate((el) => getComputedStyle(el).transform);
  const box = await page.locator('.map').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const z0 = await zoomOf();
  await page.mouse.move(cx, cy);
  // Pinch: ctrl + wheel with negative deltaY zooms in.
  for (let i = 0; i < 6; i++) { await page.keyboard.down('Control'); await page.mouse.wheel(0, -60); await page.keyboard.up('Control'); }
  await page.waitForTimeout(1500);
  const z1 = await zoomOf();
  const t0 = await paneShift();
  await page.mouse.wheel(120, 80); // two-finger swipe
  await page.waitForTimeout(500);
  const t1 = await paneShift();
  log(`[map] tile zoom ${z0} -> ${z1} after pinch; pane moved on swipe: ${t0 !== t1}`);
  await page.screenshot({ path: `${OUT}/desk-facilities.png` });
});

await step('dues', async () => {
  await open('dues');
  await page.getByRole('button', { name: 'To give', exact: true }).click();
  await page.locator('#dn').fill('Seed shop, Niphad');
  await page.locator('#da').fill('8500');
  await page.locator('#dd').fill('2026-11-30');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Loan', exact: true }).click();
  await page.locator('#dn').fill('Bank of Maharashtra crop loan');
  await page.locator('#da').fill('25000');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const stats = await page.locator('.stat .value').allTextContents();
  log(`[dues] stats: ${stats.join(' | ')}`);
  await page.screenshot({ path: `${OUT}/desk-dues.png`, fullPage: true });
});

await step('complaint', async () => {
  await open('complaints');
  await page.locator('#cat').selectOption('Road');
  await page.locator('#dist').selectOption('Nashik');
  await page.locator('#desc').fill('आमच्या गावातील सिन्नर ते लासलगाव रस्त्यावर दोन किलोमीटर मोठे खड्डे आहेत गेल्या आठवड्यात ट्रॅक्टर उलटला लवकर दुरुस्ती करा');
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Make draft' }).click();
  await page.locator('section.panel h2', { hasText: 'Draft' }).waitFor({ timeout: 60000 });
  log(`[complaint] draft in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  const pres = await page.locator('section.panel pre').allTextContents();
  log(`[complaint] Marathi letter:\n${pres[0]}\n[complaint] English letter:\n${pres[1] || '(none)'}`);
  await page.getByRole('button', { name: 'Save to my complaints' }).click();
  await page.locator('#ref-' + (await page.locator('[id^="ref-"]').first().getAttribute('id')).slice(4)).fill('AS-2026-1145');
  await page.reload();
  await page.waitForTimeout(1000);
  log(`[complaint] saved list after reload: ${await page.locator('section.panel .list .meta').first().textContent()}`);
  await page.screenshot({ path: `${OUT}/desk-complaint.png`, fullPage: true });
});

await step('read-aloud', async () => {
  await open('abha');
  const para = page.locator('.explain p').first();
  await para.evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(r);
  });
  await page.waitForTimeout(500);
  const bar = page.locator('.read-bar');
  log(`[read-aloud] bar shown after selecting text: ${await bar.isVisible()}`);
  await page.screenshot({ path: `${OUT}/desk-readaloud.png` });
  const t0 = Date.now();
  const resp = page.waitForResponse((r) => r.url().includes('/api/translate'), { timeout: 60000 });
  await bar.getByRole('button', { name: 'मराठी' }).click();
  const r = await resp;
  const body = await r.json();
  log(`[read-aloud] translate HTTP ${r.status()} in ${((Date.now() - t0) / 1000).toFixed(1)}s: ${(body.text || body.error || '').slice(0, 160)}`);
  await page.waitForTimeout(500);
  log(`[read-aloud] bar now says: ${await bar.textContent().catch(() => '(closed)')}`);
});

await browser.close();
