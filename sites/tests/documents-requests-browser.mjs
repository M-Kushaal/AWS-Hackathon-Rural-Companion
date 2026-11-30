import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ serviceWorkers: 'block', locale: 'en-IN' });
  await context.addInitScript(() => {
    localStorage.setItem('ui.lang', '"en"');
    window.SpeechRecognition = class {
      constructor() { window.reviewRecognition = this; }
      start() {}
      stop() { this.onend?.(); }
      abort() { this.onend?.(); }
    };
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('Microphone not used in this test'));
  });
  const complaints = [];
  const lands = [];
  await context.route('**/api/complaint', (route) => { complaints.push(route); });
  await context.route('**/api/land', (route) => { lands.push(route); });
  const page = await context.newPage();
  const base = process.env.REVIEW_URL || 'http://127.0.0.1:4173';
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const waitForRequest = async (requests, index) => {
    for (let i = 0; i < 100 && !requests[index]; i++) await new Promise((resolve) => setTimeout(resolve, 10));
    assert(requests[index], 'the expected fixture request was received');
    return requests[index];
  };
  const reply = async (route, json, status = 200) => {
    await route.fulfill({ status, json }).catch(() => {}); // A correctly aborted old request may already be closed.
    await page.waitForTimeout(50);
  };
  const draft = { mode: 'live', draft: { local: 'Old water complaint', english: 'Old water complaint', subject_local: 'Water', subject_english: 'Water', department: 'Gram Panchayat', department_local: 'Gram Panchayat' } };
  await page.goto(`${base}/#complaints`);
  const make = () => page.locator('main button.btn.primary').first().click();
  const mutations = [
    () => page.locator('#desc').fill('New complaint text'),
    () => page.locator('#cat').selectOption('Electricity'),
    () => page.locator('#dist').selectOption('Pune'),
    () => page.locator('.lang-switch').getByRole('button', { name: 'हिन्दी', exact: true }).click(),
    async () => {
      await page.getByRole('button', { name: 'Speak', exact: true }).click();
      await page.evaluate(() => {
        const result = [{ transcript: 'New dictated words' }];
        result.isFinal = true;
        window.reviewRecognition.onresult({ resultIndex: 0, results: [result] });
        window.reviewRecognition.stop();
      });
    },
  ];
  for (const mutate of mutations) {
    await page.locator('.lang-switch').getByRole('button', { name: 'English', exact: true }).click();
    await page.locator('#cat').selectOption('Water supply');
    await page.locator('#dist').selectOption('Nashik');
    await page.locator('#desc').fill('Original water complaint');
    const index = complaints.length;
    await make();
    const route = await waitForRequest(complaints, index);
    await mutate();
    await reply(route, draft);
    assert.equal(await page.locator('main pre').count(), 0, 'an outdated complaint must not become a saveable draft');
    assert.equal(await page.locator('main button.btn.primary').first().isEnabled(), true, 'the person can retry after changing inputs');
  }
  await page.locator('.lang-switch').getByRole('button', { name: 'English', exact: true }).click();
  let index = complaints.length;
  await make();
  await reply(await waitForRequest(complaints, index), draft);
  await page.locator('main pre').first().waitFor();
  await page.locator('#desc').fill('Edited after the draft finished');
  assert.equal(await page.locator('main pre').count(), 0, 'completed drafts are invalidated when their input changes');
  index = complaints.length;
  await make();
  await reply(await waitForRequest(complaints, index), { error: 'Fixture service unavailable' }, 502);
  await page.locator('main [role=alert]').waitFor();
  assert((await page.locator('main [role=alert]').innerText()).length > 0);

  await page.goto(`${base}/#land`);
  const readA = () => page.getByRole('button', { name: 'Read fields', exact: true }).first().click();
  const fields = (owner) => ({ mode: 'live', fields: { survey_no: '214/2', owner, area: '1 hectare', village: 'Lasalgaon', signature_present: null, stamp_present: null } });
  await page.locator('#text-a').fill('Original document');
  index = lands.length;
  await readA();
  const manual = await waitForRequest(lands, index);
  await page.locator('#a-owner').fill('Manual correction');
  await reply(manual, fields('Old extracted owner'));
  assert.equal(await page.locator('#a-owner').inputValue(), 'Manual correction');
  index = lands.length;
  await readA();
  const oldText = await waitForRequest(lands, index);
  await page.locator('#text-a').fill('Replacement document');
  await reply(oldText, fields('Owner from original document'));
  assert.equal(await page.locator('#a-owner').inputValue(), 'Manual correction');
  index = lands.length;
  await readA();
  await reply(await waitForRequest(lands, index), fields('Latest owner'));
  assert.equal(await page.locator('#a-owner').inputValue(), 'Latest owner');
  index = lands.length;
  await readA();
  const otherDoc = await waitForRequest(lands, index);
  await page.locator('#b-owner').fill('Other document manual value');
  await reply(otherDoc, fields('Valid requested-document owner'));
  assert.equal(await page.locator('#a-owner').inputValue(), 'Valid requested-document owner');
  assert.equal(await page.locator('#b-owner').inputValue(), 'Other document manual value');
  index = lands.length;
  await readA();
  await reply(await waitForRequest(lands, index), { error: 'Fixture extraction unavailable' }, 502);
  await page.locator('main [role=alert]').waitFor();
  assert((await page.locator('main [role=alert]').innerText()).length > 0);
  assert.deepEqual(errors, []);
  console.log('PASS: complaint edits/language/dictation invalidate pending and completed drafts; land text/manual edits cancel only their document; retries work; request failures expose alert semantics.');
} finally { await browser.close(); }
