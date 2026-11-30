import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';

// Serve two versions of the actual build in memory. Version B changes the hashed entry and
// Saved chunk names as a real rebuild would; no project source or build output is modified.
const versionA = new Map();
function readBuild(directory, prefix = '') {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const relative = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) readBuild(path.join(directory, entry.name), relative);
    else versionA.set(relative, fs.readFileSync(path.join(directory, entry.name)));
  }
}
readBuild('dist/client');
const assetsA = JSON.parse(versionA.get('/offline-assets.json'));
const entry = /src="\/assets\/([^"/]+\.js)"/.exec(String(versionA.get('/index.html')))?.[1];
const saved = assetsA.find((file) => /\/Saved-.*\.js$/.test(file))?.split('/').at(-1);
assert(entry && saved, 'production build contains lazy entry and Saved chunks');
const replacements = [[entry, 'index-updated.js'], [saved, 'Saved-updated.js']];
const replace = (value) => replacements.reduce((text, [from, to]) => text.replaceAll(from, to), value);
const versionB = new Map([...versionA].map(([name, data]) => [replace(name), /\.(js|json|html|css)$/.test(name) ? Buffer.from(replace(String(data))) : data]));
const assetsB = JSON.stringify(JSON.parse(versionB.get('/offline-assets.json')).sort());
const oldCache = /const CACHE = '([^']+)'/.exec(String(versionA.get('/sw.js')))?.[1];
const expectedCache = `rural-companion-${createHash('sha256').update(assetsB).digest('hex').slice(0, 16)}`;
assert(oldCache && !oldCache.includes('__BUILD_ID__'), 'the build stamps the worker with its asset revision');
assert.notEqual(oldCache, expectedCache);
versionB.set('/offline-assets.json', Buffer.from(assetsB));
versionB.set('/sw.js', Buffer.from(String(versionB.get('/sw.js')).replace(oldCache, expectedCache)));

let current = versionA;
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const name = pathname === '/' ? '/index.html' : pathname;
  const data = current.get(name);
  const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : name.endsWith('.json') ? 'application/json' : name.endsWith('.html') ? 'text/html' : 'application/octet-stream';
  response.writeHead(data ? 200 : 404, { 'content-type': type, 'cache-control': 'no-store' });
  response.end(data || 'Not found');
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ locale: 'en-IN' });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('response', (response) => requests.push({ url: response.url(), status: response.status(), worker: response.fromServiceWorker() }));
  page.on('requestfailed', (request) => requests.push({ url: request.url(), failure: request.failure() }));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', (error) => errors.push(error.message));
  const base = `http://127.0.0.1:${server.address().port}`;
  await page.goto(base);
  await page.evaluate(() => Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Initial worker installation did not finish')), 15_000)),
  ]));
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 15_000 });
  current = versionB;
  await page.reload();
  assert.match(await page.locator('script[type=module]').getAttribute('src'), /index-updated\.js$/);
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  await page.waitForFunction(async ({ expectedCache, oldCache }) => {
    const registration = await navigator.serviceWorker.getRegistration();
    const keys = await caches.keys();
    return registration?.active?.state === 'activated' && keys.includes(expectedCache) && !keys.includes(oldCache);
  }, { expectedCache, oldCache }, { timeout: 15_000 });
  await context.setOffline(true);
  await page.goto(`${base}/#saved`);
  await page.locator('#draft').fill('Survives an app upgrade while offline');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  try {
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 10_000 });
  } catch (error) {
    console.log(JSON.stringify({ requests: requests.slice(-25), errors }, null, 2));
    throw error;
  }
  await page.getByText('Survives an app upgrade while offline', { exact: false }).first().waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: build revision changes the worker; update precaches unvisited screen chunks; offline navigation and records survive an upgrade.');
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
