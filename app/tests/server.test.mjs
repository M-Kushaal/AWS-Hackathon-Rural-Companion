// Network-free regressions: all external responses are mocked and snapshots use a temporary directory.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rural-api-tests-'));
process.env.SNAPSHOT_DIR = tempDir;
process.env.SNAPSHOT_TABLE = '';
process.env.SECRETS_PREFIX = '';
process.env.AI_PROVIDER = 'gemini';
process.env.GEMINI_API_KEY = 'test-key-never-sent';
process.env.DATA_GOV_MANDI_API_KEY = 'test-key-never-sent';
process.env.AI_GLOBAL_LIMIT_PER_MIN = '0';
process.env.AI_LIMIT_PER_MIN = '20';
process.env.TRUST_CLOUDFRONT = 'true';

const { extractLand, complaintDraft, cropAdvice, normaliseRecord, translate } = await import('../server/handler.mjs');
const { handler, refreshPrices, clientIp } = await import('../server/lambda.mjs');
const originalFetch = globalThis.fetch;
after(() => { globalThis.fetch = originalFetch; fs.rmSync(tempDir, { recursive: true, force: true }); });

function modelReply(value) {
  globalThis.fetch = async () => ({ ok: true, json: async () => ({
    candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }],
  }) });
}

test('land extraction rejects JSON values that would crash the comparison screen', async () => {
  for (const fields of [{ survey_no: 214 }, { owner: {} }, { area: false }, { signature_present: 'false' }]) {
    modelReply(fields);
    await assert.rejects(extractLand({ text: 'document', docType: '7/12' }), { status: 502 });
  }
});

test('land extraction preserves false checks and treats missing fields as unknown', async () => {
  modelReply({ survey_no: ' 214/2 ', signature_present: false });
  assert.deepEqual((await extractLand({ text: 'document', docType: '7/12' })).fields, {
    survey_no: '214/2', owner: null, area: null, village: null, signature_present: false, stamp_present: null,
  });
});

test('complaint extraction rejects incomplete model JSON instead of saving an undefined letter', async () => {
  modelReply({ local: 'A complaint' });
  await assert.rejects(complaintDraft({ raw: 'No water', lang: 'en', category: 'Water supply', district: 'Nashik' }), { status: 502 });
});

test('empty model replies are failures instead of claiming no text was sent', async () => {
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ candidates: [] }) });
  await assert.rejects(translate({ text: 'hello', target: 'mr' }), { status: 502 });
});

test('complaint metadata and photo contents are checked before contacting a provider', async () => {
  globalThis.fetch = () => { throw new Error('Provider must not be called'); };
  await assert.rejects(complaintDraft({ raw: 'No water', lang: 'en', category: 'arbitrary', district: 'Nashik' }), { status: 400 });
  await assert.rejects(cropAdvice({ imageBase64: {}, mediaType: 'image/png', lang: 'en' }), { status: 400 });
  await assert.rejects(cropAdvice({ imageBase64: Buffer.from('not a photo').toString('base64'), mediaType: 'image/png', lang: 'en' }), { status: 400 });
});

const validRow = { commodity: 'Onion', market: 'Pune', district: 'Pune', modal_price: '1000', min_price: '900', max_price: '1100', arrival_date: '29/11/2026' };
test('mandi reports reject invalid dates and empty prices rather than crashing or ranking them', () => {
  for (const patch of [{ arrival_date: 'bad-date' }, { arrival_date: '31/11/2026' }, { arrival_date: '29/02/2025' }, { modal_price: null }, { modal_price: '' }, { modal_price: 'NaN' }, { market: '' }]) {
    assert.equal(normaliseRecord({ ...validRow, ...patch }), null);
  }
  assert.equal(normaliseRecord(validRow).modal_price, 1000);
  assert.ok(normaliseRecord({ ...validRow, arrival_date: '29/02/2024' }));
  assert.equal(normaliseRecord({ ...validRow, modal_price: '1200' }).suspect, true);
});

test('Lambda rejects invalid request JSON consistently', async () => {
  for (const body of ['null', '[]', '{broken']) {
    const response = await handler({ rawPath: '/api/ask', requestContext: { http: { method: 'POST', sourceIp: 'test' } }, body });
    assert.equal(response.statusCode, 400);
  }
});

test('CloudFront client addresses ignore spoofed prefixes and accept IPv6', () => {
  const event = { headers: { 'x-forwarded-for': '192.0.2.99, 198.51.100.12' }, requestContext: { http: { sourceIp: '203.0.113.8' } } };
  assert.equal(clientIp(event), '203.0.113.8'); // Direct URLs must not trust forwarded headers.
  assert.equal(clientIp(event, { trustCloudFront: true }), '198.51.100.12');
  event.headers['x-forwarded-for'] = '192.0.2.99, 2001:db8::123';
  assert.equal(clientIp(event, { trustCloudFront: true }), '2001:db8::123');
  event.headers['x-forwarded-for'] = '192.0.2.99, invalid';
  assert.equal(clientIp(event, { trustCloudFront: true }), '203.0.113.8');
});

test('viewers sharing a CloudFront edge have independent per-client rate limits', async () => {
  const event = {
    rawPath: '/api/ask', body: JSON.stringify({ question: '', lang: 'en' }),
    headers: { 'x-forwarded-for': '192.0.2.99, 198.51.100.22' },
    requestContext: { http: { method: 'POST', sourceIp: '203.0.113.18' } },
  };
  for (let i = 0; i < 20; i++) assert.equal((await handler(event)).statusCode, 400);
  assert.equal((await handler(event)).statusCode, 429);
  event.headers['x-forwarded-for'] = '192.0.2.88, 198.51.100.22';
  assert.equal((await handler(event)).statusCode, 429); // Spoofing the first value cannot reset a limit.
  event.headers['x-forwarded-for'] = '192.0.2.99, 198.51.100.23';
  assert.equal((await handler(event)).statusCode, 400);
});

test('scheduled refresh checks all states with bounded parallelism and isolates source errors', async () => {
  let active = 0;
  let peak = 0;
  let requests = 0;
  globalThis.fetch = async (url) => {
    active++;
    peak = Math.max(peak, active);
    requests++;
    await new Promise((resolve) => setTimeout(resolve, 10));
    active--;
    if (new URL(url).searchParams.get('filters[state.keyword]') === 'Punjab') throw new Error('test outage');
    return { ok: true, json: async () => ({ records: [] }) };
  };
  const results = await refreshPrices();
  assert.equal(Object.keys(results).length, 8);
  assert.equal(requests, 8);
  assert.equal(peak, 4);
  assert.match(results.Punjab, /^failed:/);
  assert.match(results.Telangana, /^empty,/);
  assert.deepEqual(fs.readdirSync(tempDir), []);
});
