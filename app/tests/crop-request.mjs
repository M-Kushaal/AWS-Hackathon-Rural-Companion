import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.REVIEW_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true });
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6bCMAAAAASUVORK5CYII=', 'base64');
try {
  for (const change of ['photo', 'symptoms', 'language']) {
    const context = await browser.newContext({ serviceWorkers: 'block', locale: 'en-IN' });
    const page = await context.newPage();
    const errors = [];
    const requests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    let releaseFirst;
    let finishedFirst;
    const gate = new Promise((resolve) => { releaseFirst = resolve; });
    const firstDone = new Promise((resolve) => { finishedFirst = resolve; });
    await context.route('**/api/crop', async (route) => {
      requests.push(route.request().postDataJSON());
      if (requests.length === 1) {
        await gate;
        try { await route.fulfill({ json: { mode: 'live', answer: 'OBSOLETE observations from the first request.' } }); }
        finally { finishedFirst(); }
      } else await route.fulfill({ json: { mode: 'live', answer: 'Observations for the current inputs only.' } });
    });
    await page.goto(`${base}/#crop-photo`);
    const secondImage = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 2; canvas.height = 2;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#dc2626'; ctx.fillRect(0, 0, 2, 2);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.locator('#photo').setInputFiles({ name: 'first.png', mimeType: 'image/png', buffer: png });
    const sent = page.waitForRequest('**/api/crop');
    await page.getByRole('button', { name: 'Check photo', exact: true }).click();
    await sent;
    if (change === 'photo') await page.locator('#photo').setInputFiles({ name: 'second.png', mimeType: 'image/png', buffer: Buffer.from(secondImage, 'base64') });
    else if (change === 'symptoms') await page.locator('#symptoms').fill('New symptoms after the first request');
    else await page.locator('form').getByRole('button', { name: 'हिन्दी', exact: true }).click();
    releaseFirst();
    await firstDone;
    assert.equal(await page.getByText('OBSOLETE observations from the first request.', { exact: true }).count(), 0, change);
    await page.getByRole('button', { name: 'Check photo', exact: true }).click();
    await page.getByText('Observations for the current inputs only.', { exact: true }).waitFor();
    if (change === 'symptoms') assert.equal(requests[1].symptoms, 'New symptoms after the first request');
    if (change === 'language') assert.equal(requests[1].lang, 'hi');
    if (change === 'photo') {
      assert.equal(await page.locator('#photo').evaluate((input) => input.files[0].name), 'second.png');
      assert.equal(requests[1].imageBase64, secondImage);
      assert.notEqual(requests[1].imageBase64, requests[0].imageBase64);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log('PASS: changing the photo, symptoms, or reply language cancels obsolete advice and the next request uses the current inputs.');
} finally { await browser.close(); }
