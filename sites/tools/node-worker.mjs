import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

export function memoryBucket() {
  const objects = new Map();
  return { objects, async get(key) { const value = objects.get(key); return value ? { json: async () => JSON.parse(value) } : null; }, async put(key, value) { objects.set(key, value); } };
}
export async function loadWorker(runtime) {
  globalThis.__sitesRuntime = runtime;
  await mkdir('.cache', { recursive: true });
  const output = path.resolve('.cache/test-worker.mjs');
  await build({ entryPoints: ['dist/server/index.js'], outfile: output, bundle: true, platform: 'node', format: 'esm', plugins: [{ name: 'test-env', setup(build) {
    build.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: 'env', namespace: 'fixture' }));
    build.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const env = globalThis.__sitesRuntime;' }));
  } }] });
  return (await import(pathToFileURL(output).href + `?v=${Date.now()}`)).default;
}
