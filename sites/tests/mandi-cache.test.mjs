import test from 'node:test';
import assert from 'node:assert/strict';
import { createMandiLoader } from '../src/lib/mandi.js';

const record = { commodity: 'Onion', market: 'Pune', district: 'Pune', modal_price: 1000, min_price: 900, max_price: 1100, arrival_date: '30/11/2026' };
const response = (body, headers = {}) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers } });
const report = () => ({ mode: 'live', records: [{ ...record }] });

test('a reopened mandi view can get new prices after five minutes without reloading the app', async () => {
  let clock = 0;
  let price = 1000;
  let calls = 0;
  const load = createMandiLoader({ now: () => clock, fetcher: async () => { calls++; return response({ ...report(), records: [{ ...record, modal_price: price }] }); } });
  assert.equal((await load('Maharashtra')).data.records[0].modal_price, 1000);
  price = 2000;
  clock = 4 * 60_000;
  assert.equal((await load('Maharashtra')).data.records[0].modal_price, 1000);
  clock = 5 * 60_000;
  assert.equal((await load('Maharashtra')).data.records[0].modal_price, 2000);
  assert.equal(calls, 2);
});

test('reconnect/focus can bypass a fresh cache while simultaneous consumers share one request', async () => {
  let calls = 0;
  let complete;
  const load = createMandiLoader({ fetcher: () => { calls++; return new Promise((resolve) => { complete = resolve; }); } });
  const first = load('Maharashtra');
  const second = load('Maharashtra', { force: true });
  assert.equal(first, second);
  await Promise.resolve();
  complete(response(report()));
  await first;
  const forced = load('Maharashtra', { force: true });
  await Promise.resolve();
  complete(response(report()));
  await forced;
  assert.equal(calls, 2);
});

test('temporary empty feeds expire sooner than live reports', async () => {
  let clock = 0;
  let calls = 0;
  const load = createMandiLoader({ now: () => clock, fetcher: async () => ++calls === 1 ? response({ mode: 'empty', records: [] }) : response(report()) });
  assert.equal((await load('Maharashtra')).status, 'empty');
  clock = 30_000;
  assert.equal((await load('Maharashtra')).status, 'live');
  assert.equal(calls, 2);
});

test('a failed network request does not poison the shared cache or block retry', async () => {
  let calls = 0;
  const load = createMandiLoader({ fetcher: () => { if (++calls === 1) throw new Error('Offline'); return response(report()); } });
  assert.equal((await load('Maharashtra')).status, 'error');
  assert.equal((await load('Maharashtra')).status, 'live');
  assert.equal(calls, 2);
});

test('offline-cache and server-stale provenance survives shared caching', async () => {
  const load = createMandiLoader({ fetcher: async () => response({ ...report(), stale: true }, { 'x-from-cache': '1' }) });
  for (let i = 0; i < 2; i++) {
    const result = await load('Maharashtra');
    assert.equal(result.cached, true);
    assert.equal(result.stale, true);
    assert.equal(result.status, 'live');
  }
});

test('states have independent cache entries', async () => {
  const urls = [];
  const load = createMandiLoader({ fetcher: async (url) => { urls.push(url); return response(report()); } });
  await Promise.all([load('Maharashtra'), load('Gujarat')]);
  assert.deepEqual(urls, ['/api/mandi?state=Maharashtra', '/api/mandi?state=Gujarat']);
});
