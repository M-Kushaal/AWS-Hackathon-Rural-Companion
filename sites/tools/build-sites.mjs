import { build as viteBuild } from 'vite';
import { build as bundle } from 'esbuild';
import { readFile, readdir, mkdir, writeFile, cp } from 'node:fs/promises';
import path from 'node:path';
import config from '../vite.config.js';

await viteBuild({ ...config, configFile: false, build: { outDir: 'dist/client', emptyOutDir: true } });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
const assets = {};
async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await collect(file);
    else assets['/' + path.relative('dist/client', file).split(path.sep).join('/')] = { body: (await readFile(file)).toString('base64'), type: types[path.extname(file)] || 'application/octet-stream' };
  }
}
await collect('dist/client');
await mkdir('dist/server', { recursive: true });
await bundle({
  entryPoints: ['worker/index.mjs'], outfile: 'dist/server/index.js', bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', minify: true,
  external: ['cloudflare:workers', 'node:buffer'],
  plugins: [{ name: 'site-adapters', setup(build) {
    build.onResolve({ filter: /^site-assets$/ }, () => ({ path: 'site-assets', namespace: 'embedded' }));
    build.onLoad({ filter: /.*/, namespace: 'embedded' }, () => ({ contents: `export const STATIC_ASSETS=${JSON.stringify(assets)};`, loader: 'js' }));
    build.onResolve({ filter: /[\\/]bedrock\.mjs$/ }, () => ({ path: path.resolve('worker/no-bedrock.mjs') }));
  } }],
});
await mkdir('dist/.openai', { recursive: true });
await cp('.openai/hosting.json', 'dist/.openai/hosting.json');
await writeFile('dist/server/package.json', '{"type":"module"}\n');
console.log(`Built Sites Worker with ${Object.keys(assets).length} embedded static assets.`);
