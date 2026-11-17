// Opens every tab, records page errors, and saves a screenshot per tab.
// Usage: node review/smoke.mjs [outDir] [width] [theme]
//   theme: light | dark (default light)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.APP_URL || 'http://localhost:5173';
const outDir = process.argv[2] || 'review/shots';
const width = Number(process.argv[3] || 1280);
const theme = process.argv[4] || 'light';

const TABS = ['voice','sell','weather','crop-photo','sos','schemes','complaints','land','tracker','dues','saved','price-outlook','facilities','health-trends','twin','alerts','abha','about'];

fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width, height: 900 },
  colorScheme: theme,
  locale: 'en-IN',
});
const page = await context.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push({ tab: page.url(), kind: 'pageerror', text: e.message }));
page.on('console', (m) => {
  if (m.type() === 'error') problems.push({ tab: page.url(), kind: 'console', text: m.text() });
});

for (const tab of TABS) {
  await page.goto(`${BASE}/#${tab}`);
  await page.reload(); // hash change alone does not re-run the initial tab logic
  await page.waitForTimeout(2500); // let live fetches settle
  const file = path.join(outDir, `${tab}-${width}-${theme}.png`);
  await page.screenshot({ path: file, fullPage: true });
  const heading = await page.locator('main h1').first().textContent().catch(() => '(no h1)');
  console.log(`${tab}: ${heading}`);
}

await browser.close();
console.log(problems.length ? `\nProblems:\n${problems.map((p) => `- [${p.kind}] ${p.tab}: ${p.text}`).join('\n')}` : '\nNo page errors.');
