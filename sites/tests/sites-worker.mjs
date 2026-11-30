import assert from 'node:assert/strict';
import { loadWorker, memoryBucket } from '../tools/node-worker.mjs';

const bucket = memoryBucket();
const worker = await loadWorker({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'fixture-only', DATA_GOV_MANDI_API_KEY: 'fixture-only', SNAPSHOTS: bucket });
const originalFetch = globalThis.fetch;
let modelReply = 'Check the report date and transport costs.';
const modelInputs = [];
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith('https://api.data.gov.in/')) return Response.json({ records: [{ commodity: 'Onion', market: 'Lasalgaon', district: 'Nashik', arrival_date: '30/11/2026', min_price: 1000, max_price: 2000, modal_price: 1500 }] });
  assert.match(String(url), /^https:\/\/generativelanguage.googleapis.com\//);
  const body = JSON.parse(options.body);
  modelInputs.push(body);
  if (body.generationConfig.responseModalities) return Response.json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: 'AAAAAA==' } }] } }] });
  return Response.json({ candidates: [{ content: { parts: [{ text: modelReply }] } }] });
};
const request = (path, body, headers = {}) => worker.fetch(new Request(`https://fixture.test${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'oai-authenticated-user-id': 'fixture-user', ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }));
try {
  assert.equal((await worker.fetch(new Request('https://fixture.test/api/mandi'))).status, 200);
  assert.equal((await request('/api/ask', { question: 'Hello', lang: 'en' }, { origin: 'https://unrelated.test' })).status, 403);
  assert.equal((await request('/')).status, 200);
  assert.match(await (await request('/')).text(), /<html/);
  assert.equal((await request('/sw.js')).headers.get('cache-control'), 'no-cache');
  assert.equal((await request('/unknown')).status, 404);
  assert.equal((await request('/api/ask', {}, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await request('/api/ask', [])).status, 400);
  assert.equal((await request('/api/ask', { question: 'x'.repeat(6_000_001), lang: 'en' })).status, 413);
  const answer = await request('/api/ask', { question: 'How can I sell onions?', lang: 'en' });
  assert.equal(answer.status, 200);
  assert.equal((await answer.json()).mode, 'live');
  const prices = await (await request('/api/mandi?state=Maharashtra')).json();
  assert.equal(prices.records[0].modal_price, 1500);
  assert.equal(bucket.objects.size, 1, 'non-empty reports persist through the R2 adapter');
  const providerFetch = globalThis.fetch;
  const realNow = Date.now;
  const later = realNow() + 31 * 60_000;
  try {
    Date.now = () => later;
    globalThis.fetch = (url, options) => String(url).startsWith('https://api.data.gov.in/') ? Promise.resolve(new Response('', { status: 521 })) : providerFetch(url, options);
    const saved = await (await request('/api/mandi?state=Maharashtra')).json();
    assert.equal(saved.stale, true, 'an upstream outage is explicitly marked as saved data');
    assert.equal(saved.records[0].arrival_date, '30/11/2026', 'saved reports keep their original report date');
  } finally { globalThis.fetch = providerFetch; Date.now = realNow; }
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5ZkAAAAASUVORK5CYII=';
  assert.equal((await request('/api/crop', { imageBase64: png, mediaType: 'image/png', lang: 'en' })).status, 200);
  assert.equal(modelInputs.at(-1).contents.at(-1).parts[0].inline_data.data, png);
  assert.equal((await request('/api/translate', { text: 'hello', target: 'mr' })).status, 200);
  assert.equal((await request('/api/tts', { text: 'नमस्कार', lang: 'mr' })).status, 200);
  modelReply = JSON.stringify({ survey_no: '214/2', owner: 'Ramesh Patil', area: '1 hectare', village: 'Lasalgaon', signature_present: false });
  assert.equal((await request('/api/land', { text: 'Survey 214/2 Ramesh Patil', docType: '7/12' })).status, 200);
  modelReply = JSON.stringify({ local: 'Please repair the water supply.', english: 'Please repair the water supply.', subject_local: 'Water supply', subject_english: 'Water supply', department: 'Gram Panchayat', department_local: 'Gram Panchayat' });
  const complaint = await request('/api/complaint', { raw: 'No water supply', category: 'Water supply', district: 'Nashik', lang: 'en' });
  assert.equal(complaint.status, 200, await complaint.text());
  console.log('PASS: packaged Worker serves anonymous visitors, rejects cross-origin API requests, validates bodies, invokes text/photo/translation/speech/document routes, and saves price snapshots. Providers and storage are fixtures.');
} finally { globalThis.fetch = originalFetch; }
