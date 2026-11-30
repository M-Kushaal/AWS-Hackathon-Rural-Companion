import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';

test('local HTTP API validates bodies and preserves split Marathi UTF-8 bytes', async (t) => {
  const server = spawn(process.execPath, ['server/dev-server.mjs'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, API_PORT: '0', API_HOST: '127.0.0.1', GEMINI_API_KEY: '', ANTHROPIC_API_KEY: '', DATA_GOV_MANDI_API_KEY: '', AI_PROVIDER: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => server.kill());
  const base = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Local API did not start')), 10_000);
    server.on('error', reject);
    server.stdout.on('data', (chunk) => {
      const match = /API listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(String(chunk));
      if (match) { clearTimeout(timeout); resolve(match[1]); }
    });
  });
  for (const body of ['null', '[]', '"text"', '{']) {
    const response = await fetch(`${base}/api/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    assert.equal(response.status, 400, body);
  }
  for (const contentType of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', 'application/jsonp']) {
    const response = await fetch(`${base}/api/ask`, {
      method: 'POST', headers: { 'content-type': contentType, origin: 'https://public-origin-review.example' },
      body: JSON.stringify({ question: 'A cross-origin simple request', lang: 'en' }),
    });
    assert.equal(response.status, 415, contentType);
  }
  const oversized = await fetch(`${base}/api/crop`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: Buffer.alloc(6_000_001, 97),
  });
  assert.equal(oversized.status, 413, 'oversized bodies receive an explicit error response');
  const text = 'कांदा साठवण्याची नोंद';
  const payload = Buffer.from(JSON.stringify({ text, target: 'mr' }));
  const cut = payload.findIndex((byte) => byte > 127) + 1;
  const response = await new Promise((resolve, reject) => {
    const request = http.request(`${base}/api/translate`, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': payload.length } }, (res) => {
      let raw = '';
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw) }));
    });
    request.on('error', reject);
    request.write(payload.subarray(0, cut));
    setTimeout(() => request.end(payload.subarray(cut)), 30);
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.text, text);
});
