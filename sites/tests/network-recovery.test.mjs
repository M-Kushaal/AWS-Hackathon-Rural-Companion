import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { postJSON } from '../src/lib/api.js';
import { createFacilitiesLoader } from '../src/lib/facilities.js';

test('API deadlines cover stalled headers and stalled JSON; cancellation remains distinct', async () => {
  const server = createServer((req, res) => {
    req.resume();
    if (req.url === '/body') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.write('{"answer":');
    } else if (req.url === '/ok') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"answer":"ready"}');
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const route of ['/headers', '/body']) {
      await assert.rejects(postJSON(base + route, {}, { timeoutMs: 100 }), (err) => err.kind === 'network');
    }
    const ctrl = new AbortController();
    const request = postJSON(base + '/headers', {}, { signal: ctrl.signal });
    ctrl.abort();
    await assert.rejects(request, { name: 'AbortError' });
    assert.deepEqual(await postJSON(base + '/ok', {}), { answer: 'ready' });
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('facilities reject damaged data, share downloads and recover without page reload', async () => {
  const data = JSON.parse(await readFile(new URL('../public/data/facilities-osm.json', import.meta.url)));
  const malformed = [{}, { ...data, facilities: [null] }, { ...data, facilities: [{ ...data.facilities[0], lat: 999 }] }, { ...data, facilities: [{ ...data.facilities[0], phone: {} }] }];
  for (const broken of malformed) {
    let calls = 0;
    const load = createFacilitiesLoader({ fetcher: async () => new Response(JSON.stringify(++calls === 1 ? broken : data)) });
    const first = load();
    assert.equal(load(), first);
    assert.equal((await first).status, 'error');
    assert.equal((await load()).status, 'ready');
    assert.equal((await load()).status, 'ready');
    assert.equal(calls, 2);
  }
});

test('a timed-out facility download can be retried', async () => {
  let calls = 0;
  const load = createFacilitiesLoader({ timeoutMs: 20, fetcher: async (_url, { signal }) => {
    calls++;
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  } });
  assert.equal((await load()).status, 'error');
  assert.equal((await load()).status, 'error');
  assert.equal(calls, 2);
});
