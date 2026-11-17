// Checks the second-review fixes in Marathi. No AI calls. Usage (from app/): node review/round6.mjs
import { chromium } from 'playwright';

const BASE = 'http://localhost:5173';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'mr-IN' });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log(`PAGE ERROR: ${e.message}`));
const open = async (tab) => { await page.goto(`${BASE}/#${tab}`); await page.waitForTimeout(1500); };
const step = async (name, fn) => { try { await fn(); } catch (e) { console.log(`[${name}] FAILED: ${e.message.split('\n')[0]}`); } };

await page.goto(BASE);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('ui.lang', JSON.stringify('mr')); });

// Latin words left on a translated screen, ignoring names, codes and things typed in.
const ALLOWED = /^(7\/12|8A|LPG|NPS|EPFO|ESIC|PM|SYM|LVM|SC|ST|AI|CPGRAMS|MSEDCL|PHC|IFSC|R|km|Nashik|Pune|Solapur|Kolhapur|Lasalgaon|English|https?|gov|in|pmkisan|pmfby|maandhan|pmjay|pmuy|aaplesarkar|mahaonline|pgportal|mahadiscom|nfsa|www|com|Documents|RevisedFAQ|pdf|KISAN|JAY|FAQ|PSU|MP|MLA|ABHA)$/i;
async function leftovers() {
  const text = await page.evaluate(() => {
    const main = document.querySelector('main');
    const clone = main.cloneNode(true);
    clone.querySelectorAll('input, textarea, select option[value=""] ~ option, pre, .page-foot').forEach((n) => n.remove());
    return clone.innerText;
  });
  const words = [...new Set((text.match(/[A-Za-z][A-Za-z/'-]{1,}/g) || []).filter((w) => !ALLOWED.test(w)))];
  return words;
}

await step('land', async () => {
  await open('land');
  await page.locator('#a-survey_no').fill('गट नं. २१४/२');
  await page.locator('#b-survey_no').fill('214/2');
  await page.locator('#a-owner').fill('रमेश भाऊसाहेब पाटील');
  await page.locator('#b-owner').fill('रमेश भाऊसाहेब पाटील');
  await page.locator('#a-area').fill('1-20-00');
  await page.locator('#b-area').fill('1.20 हे.आर');
  await page.locator('#a-village').fill('सिन्नर');
  await page.locator('#b-village').fill('सिन्नर');
  await page.waitForTimeout(300);
  console.log(`[land] verdict: ${await page.locator('section.panel p.strong').first().textContent()}`);
  await page.locator('#b-survey_no').fill('2142');
  await page.waitForTimeout(200);
  console.log(`[land] 214/2 vs 2142: ${(await page.locator('.field-status').first().textContent()).slice(0, 80)}`);
  console.log(`[land] English left on screen: ${(await leftovers()).join(', ') || 'none'}`);
});

await step('schemes', async () => {
  await open('schemes');
  for (const [k, v] of [['age', '34'], ['land', '3']]) await page.locator(`#q-${k}`).fill(v);
  for (const [k, v] of [['work', 'farming'], ['gender', 'man'], ['excluded', 'yes'], ['pension', 'no'], ['lpg', 'yes'], ['poor', 'no']]) await page.locator(`#q-${k}`).selectOption(v);
  await page.waitForTimeout(300);
  const cards = await page.locator('article.panel').evaluateAll((els) => els.map((e) => `${e.querySelector('h2').innerText}: ${e.querySelector('.row span.strong').innerText}`));
  console.log(`[schemes] government-employee family:\n  ${cards.join('\n  ')}`);
  console.log(`[schemes] English left on screen: ${(await leftovers()).join(', ') || 'none'}`);
  await page.locator('#q-excluded').selectOption('no');
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'माझ्या अर्जांमध्ये जोडा' }).first().click();
  await open('schemes');
  for (const [k, v] of [['age', '34'], ['land', '3']]) await page.locator(`#q-${k}`).fill(v);
  for (const [k, v] of [['work', 'farming'], ['gender', 'man'], ['excluded', 'no'], ['pension', 'no'], ['lpg', 'yes'], ['poor', 'no']]) await page.locator(`#q-${k}`).selectOption(v);
  await page.waitForTimeout(300);
  console.log(`[schemes] after coming back, PM-KISAN add button shown again: ${(await page.getByRole('button', { name: 'माझ्या अर्जांमध्ये जोडा' }).count()) > 0 && (await page.locator('article.panel').first().getByRole('button').count()) > 0}`);
});

await step('tracker', async () => {
  await open('tracker');
  console.log(`[tracker] entries: ${await page.locator('article.panel h2').count()}, first: ${await page.locator('article.panel h2').first().textContent()}`);
  console.log(`[tracker] English left on screen: ${(await leftovers()).join(', ') || 'none'}`);
});

await step('complaints', async () => {
  await open('complaints');
  console.log(`[complaints] next-steps heading: ${await page.locator('section.explain h2').textContent()}`);
  console.log(`[complaints] English left on screen: ${(await leftovers()).join(', ') || 'none'}`);
});

await step('facilities', async () => {
  await open('facilities');
  await page.waitForTimeout(1500);
  console.log(`[facilities] ${(await page.locator('.stat').allTextContents()).join(' | ')}`);
  console.log(`[facilities] "emergency" claims in list: ${await page.getByText('emergency department recorded').count()}`);
});

await step('price outlook', async () => {
  await open('price-outlook');
  console.log(`[outlook] estimate tiles: ${await page.locator('.stat').count()}; heading: ${await page.locator('main section.panel h2').first().textContent()}`);
});

await step('sell', async () => {
  await open('sell');
  await page.waitForTimeout(1500);
  console.log(`[sell] charges field: ${await page.locator('#s-deduct').count()}; hero: ${(await page.locator('.hero-result .amount').textContent().catch(() => 'none'))}`);
});

await step('voice', async () => {
  await open('voice');
  console.log(`[voice] screen language check, English left: ${(await leftovers()).join(', ') || 'none'}`);
});

await browser.close();
