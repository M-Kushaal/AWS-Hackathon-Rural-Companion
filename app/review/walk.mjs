// Walks every page doing real tasks, logs what happened, saves screenshots.
// Usage (from app/): node review/walk.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import zlib from 'node:zlib';

const BASE = 'http://localhost:5173';
const OUT = 'review/walk';
fs.mkdirSync(OUT, { recursive: true });

const log = [];
const note = (tab, msg) => {
  log.push(`[${tab}] ${msg}`);
  console.log(`[${tab}] ${msg}`);
};

// A tiny valid PNG (8x8 green) for the crop photo upload.
function makePng() {
  const w = 8, h = 8;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) raw.set([40, 140, 60], y * (w * 3 + 1) + 1 + x * 3);
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const pngPath = `${OUT}/leaf.png`;
fs.writeFileSync(pngPath, makePng());

const browser = await chromium.launch();

async function session(width, scheme = 'light', extra = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 860 }, colorScheme: scheme, locale: 'en-IN', ...extra });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => note('ERROR', e.message));
  page.on('console', (m) => { if (m.type() === 'error') note('CONSOLE', m.text().slice(0, 200)); });
  return { ctx, page };
}

async function open(page, tab) {
  await page.goto(`${BASE}/#${tab}`);
  await page.reload();
  await page.waitForTimeout(1800);
}

const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });

async function step(tab, fn) {
  try { await fn(); } catch (e) { note(tab, `STEP FAILED: ${e.message.split('\n')[0]}`); }
}

// ---------- Phone, light ----------
{
  const { ctx, page } = await session(390, 'light', {
    permissions: ['geolocation', 'clipboard-read', 'clipboard-write'],
    geolocation: { latitude: 20.08, longitude: 74.11 },
  });

  await step('shell', async () => {
    await page.goto(BASE);
    await page.waitForTimeout(1500);
    await shot(page, 'phone-landing');
    const options = await page.locator('#phone-menu option').count();
    note('shell', `phone menu: ${options} features reachable from one control`);
    await page.locator('#phone-menu').selectOption('sos');
    await page.waitForTimeout(500);
    note('shell', `after picking SOS in menu: url=${page.url().split('#')[1]}, h1=${await page.locator('main h1').textContent()}`);
    await page.goBack();
    await page.waitForTimeout(500);
    note('shell', `after Back: h1=${await page.locator('main h1').textContent()}`);
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    note('shell', `page scrollWidth ${scrollW} at 390px (over 390 means horizontal page scroll)`);
  });

  await step('voice', async () => {
    await open(page, 'voice');
    await page.getByRole('button', { name: 'मराठी', exact: true }).click();
    await page.getByRole('button', { name: 'Voice', exact: true }).click();
    const send = page.getByRole('button', { name: 'Send' });
    note('voice', `Send disabled when empty: ${await send.isDisabled()}`);
    await page.locator('#question').fill('कांद्याला सर्वात चांगला बाजार कोणता?');
    await send.click();
    await page.waitForTimeout(1500);
    note('voice', `reply bubbles: ${await page.locator('.bubble.assistant').count()}`);
    await page.locator('#question').fill('क'.repeat(1100));
    await send.click();
    await page.waitForTimeout(1500);
    note('voice', `long question error: ${(await page.locator('.error').textContent().catch(() => 'none'))}`);
    await shot(page, 'phone-voice');
  });

  await step('offline', async () => {
    await open(page, 'offline');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await open(page, 'mandi'); // visit once online so prices are cached
    await page.waitForTimeout(2000);
    await open(page, 'offline');
    await page.getByRole('button', { name: 'Save for offline' }).first().click();
    await page.locator('#draft').fill('Ask KVK about thrips spray dose');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await ctx.setOffline(true);
    await page.waitForTimeout(500);
    await shot(page, 'phone-offline-offline');
    note('offline', `status text while offline: ${await page.locator('.notice, .note').first().textContent()}`);
    const reload = await page.reload({ timeout: 8000 }).then(() => 'reloaded').catch((e) => `reload failed: ${e.message.split('\n')[0]}`);
    note('offline', `reload with no connection: ${reload}; h1=${await page.locator('main h1').textContent().catch(() => 'none')}`);
    await page.goto(`${BASE}/#mandi`).catch(() => {});
    await page.waitForTimeout(1500);
    note('offline', `mandi while offline: ${await page.locator('.note, .notice').first().textContent().catch(() => 'none')}`);
    await shot(page, 'phone-offline-mandi');
    await ctx.setOffline(false);
  });

  await step('mandi', async () => {
    await open(page, 'mandi');
    await page.waitForTimeout(1500);
    const prices = await page.locator('tbody tr td.num:nth-of-type(3)').allTextContents().catch(() => []);
    note('mandi', `rows: ${await page.locator('tbody tr').count()}; modal prices: ${prices.join(', ')}`);
    await shot(page, 'phone-mandi');
  });

  await step('profit', async () => {
    await open(page, 'profit');
    await page.waitForTimeout(1500);
    note('profit', `best (default): ${await page.locator('main .panel > p').first().textContent()}`);
    await page.locator('#qty').fill('');
    await page.waitForTimeout(300);
    note('profit', `qty blank -> ${await page.locator('main p.muted').first().textContent()}`);
    await page.locator('#qty').fill('-5');
    await page.waitForTimeout(300);
    note('profit', `qty -5 -> ${await page.locator('main p.muted').first().textContent()}`);
    await page.locator('#qty').fill('40');
    await page.locator('#rate').fill('3');
    await page.waitForTimeout(300);
    await shot(page, 'phone-profit');
  });

  await step('weather', async () => { await open(page, 'weather'); await page.waitForTimeout(1500); await shot(page, 'phone-weather'); });
  await step('price-outlook', async () => { await open(page, 'price-outlook'); await page.waitForTimeout(2500); await shot(page, 'phone-outlook'); });

  await step('crop-photo', async () => {
    await open(page, 'crop-photo');
    note('crop-photo', `submit disabled with no photo: ${await page.getByRole('button', { name: 'Check photo' }).isDisabled()}`);
    await page.setInputFiles('#photo', pngPath);
    await page.locator('#symptoms').fill('Yellow tips on onion leaves, white spots');
    await page.getByRole('button', { name: 'Check photo' }).click();
    await page.waitForTimeout(1500);
    await shot(page, 'phone-crop');
  });

  await step('facilities', async () => {
    await open(page, 'facilities');
    await page.getByRole('button', { name: 'Hospital' }).click();
    note('facilities', `hospital rows: ${await page.locator('tbody tr').count()}`);
    await shot(page, 'phone-facilities');
  });

  await step('sos', async () => {
    await open(page, 'sos');
    const call = page.getByRole('link', { name: 'Call 112' });
    const box = await call.boundingBox();
    note('sos', `Call 112 href=${await call.getAttribute('href')} size ${Math.round(box.width)}x${Math.round(box.height)} at y=${Math.round(box.y)}`);
    await page.getByRole('button', { name: 'Get my location' }).click();
    await page.waitForTimeout(1000);
    note('sos', `link: ${await page.locator('code').textContent().catch(() => 'none')}`);
    await page.locator('#cname').fill('Rahul (son)');
    await page.locator('#cnum').fill('98220 00000');
    await page.getByRole('button', { name: 'Add contact' }).click();
    await shot(page, 'phone-sos');
  });

  await step('abha', async () => { await open(page, 'abha'); await shot(page, 'phone-abha'); });

  await step('health-trends', async () => {
    await open(page, 'health-trends');
    await page.locator('#count').fill('-5');
    await page.getByRole('button', { name: 'Add report' }).click();
    await page.waitForTimeout(300);
    note('health-trends', `after -5 report, Lasalgaon latest: ${await page.locator('tbody tr').first().locator('td').nth(1).textContent()}`);
    await shot(page, 'phone-health');
  });

  await step('land', async () => {
    await open(page, 'land');
    await page.locator('#text-a').fill('7/12 उतारा. गाव: सिन्नर. सर्व्हे नं. 12/2. भोगवटादार: रमेश पाटील. क्षेत्र 1.20 हेक्टर.');
    await page.getByRole('button', { name: 'Read fields' }).first().click();
    await page.waitForTimeout(1200);
    note('land', `after Read fields: ${await page.locator('.notice').textContent().catch(() => 'no notice')}`);
    await page.locator('#a-survey_no').fill('12/2');
    await page.locator('#b-survey_no').fill('12/2A');
    await page.locator('#a-owner').fill('Ramesh Patil');
    await page.locator('#b-owner').fill('Patil Ramesh Bhausaheb');
    await page.locator('#a-area').fill('1.20 hectare');
    await page.locator('#b-area').fill('120 R');
    await page.locator('#b-signature_present').selectOption('no');
    await page.waitForTimeout(300);
    const flags = await page.locator('section.panel ul.list li').allTextContents();
    note('land', `flags: ${flags.join(' | ')}`);
    await shot(page, 'phone-land');
  });

  await step('complaints', async () => {
    await open(page, 'complaints');
    await page.locator('#cat').selectOption('Road');
    await page.locator('#desc').fill('The road from Sinnar to our village has deep potholes for 2 km. A tractor overturned last week.');
    await page.waitForTimeout(300);
    await shot(page, 'phone-complaints');
  });

  await step('schemes', async () => {
    await open(page, 'schemes');
    await page.locator('#age').fill('55');
    await page.locator('#occ').selectOption('other');
    await page.locator('#land').fill('0');
    await page.locator('#gender').selectOption('woman');
    await page.locator('#income').selectOption('50000');
    await page.waitForTimeout(300);
    const statuses = await page.locator('article .row span').allTextContents();
    note('schemes', `55y landless woman labourer: ${statuses.join(', ')}`);
    await shot(page, 'phone-schemes');
  });

  await step('tracker', async () => {
    await open(page, 'tracker');
    await page.locator('#ts').fill('PM-KISAN');
    await page.locator('#tr').fill('MH-2026-118734');
    await page.locator('#td').fill('2026-11-01');
    await page.locator('#tm').fill('8A extract');
    await page.getByRole('button', { name: 'Add' }).click();
    await page.reload();
    await page.waitForTimeout(800);
    note('tracker', `rows after reload: ${await page.locator('tbody tr').count()}; overdue shown: ${await page.locator('text=Overdue').count()}`);
    await shot(page, 'phone-tracker');
  });

  await step('twin', async () => { await open(page, 'twin'); await page.waitForTimeout(2500); await shot(page, 'phone-map'); });
  await step('alerts', async () => { await open(page, 'alerts'); await shot(page, 'phone-alerts'); });

  await step('dues', async () => {
    await open(page, 'dues');
    await page.locator('#dn').fill('Shinde Traders');
    await page.locator('#da').fill('42000');
    await page.locator('#dd').fill('2026-11-09');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.locator('table input[type="number"]').first().fill('50000');
    await page.getByRole('button', { name: 'Received' }).first().click();
    await page.waitForTimeout(300);
    note('dues', `after overpay of 50000 on 42000: ${await page.locator('.note').last().textContent()}`);
    await shot(page, 'phone-dues');
  });

  await ctx.close();
}

// ---------- Desktop, dark ----------
{
  const { ctx, page } = await session(1280, 'dark');
  for (const tab of ['voice', 'mandi', 'schemes', 'twin']) {
    await step(tab, async () => { await open(page, tab); await page.waitForTimeout(1500); await shot(page, `desk-dark-${tab}`); });
  }
  // keyboard pass: tab from start, see what gets focus
  await step('keyboard', async () => {
    await page.goto(`${BASE}/#voice`);
    await page.reload();
    const seen = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      seen.push(await page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 30) || document.activeElement?.tagName));
    }
    note('keyboard', `first 6 Tab stops: ${seen.join(' > ')}`);
  });
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/log.txt`, log.join('\n'));
console.log('\nDone.');
