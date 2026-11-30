import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchMandiReport } from '../server/mandi-source.mjs';

test('official state filter and bounded 1000-record pages retrieve subsequent markets', async () => {
  const urls = [];
  const signals = [];
  const data = await fetchMandiReport({ apiKey: 'fixture', state: 'Maharashtra', fetcher: async (url, { signal }) => {
    const q = new URL(url).searchParams;
    urls.push(q); signals.push(signal);
    const offset = Number(q.get('offset'));
    return Response.json({ total: '1001', records: Array.from({ length: offset ? 1 : 1000 }, (_, i) => ({ market: `market-${offset + i}` })) });
  } });
  assert.equal(data.records.length, 1001);
  assert.equal(data.records.at(-1).market, 'market-1000');
  assert.equal(data.truncated, false);
  assert.deepEqual(urls.map((q) => q.get('limit')), ['1000', '1000']);
  assert.equal(urls[0].get('filters[state.keyword]'), 'Maharashtra');
  assert.equal(signals[0], signals[1], 'all pages share one deadline');
});
test('upstream 521 produces a useful error without exposing the API key', async () => {
  await assert.rejects(fetchMandiReport({ apiKey: 'private-fixture', state: 'Maharashtra', fetcher: async () => new Response('', { status: 521 }) }), (e) => /HTTP 521/.test(e.message) && !e.message.includes('private-fixture'));
});
test('oversized feeds are explicitly marked as partial instead of claiming complete coverage', async () => {
  let calls = 0;
  const result = await fetchMandiReport({ apiKey: 'fixture', state: 'Maharashtra', fetcher: async () => {
    calls++;
    return Response.json({ total: 8000, records: Array.from({ length: 1000 }, () => ({ market: 'fixture' })) });
  } });
  assert.equal(calls, 5);
  assert.equal(result.truncated, true);
});
