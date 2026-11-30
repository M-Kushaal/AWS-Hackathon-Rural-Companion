// Build the real CDK assets and load the resulting Lambda locally. Never deploys or calls AWS.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { App } from 'aws-cdk-lib';
import { RuralCompanionStack } from '../lib/stack.mjs';
import { verifyPackagedBedrock } from '../tests/packaged-bedrock.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const infra = path.resolve(here, '..');
const repo = path.resolve(infra, '..');

function hasUnreadableAncestor(directory) {
  for (let current = directory; ; current = path.dirname(current)) {
    try { fs.readdirSync(current); } catch { return true; }
    if (path.dirname(current) === current) return false;
  }
}

// esbuild scans ancestor directories during resolution. A temporary alias rooted at this
// same checkout avoids unrelated Windows profile ACLs; no files outside the checkout are read.
if (process.platform === 'win32' && !process.env.RURAL_PACKAGE_MAPPED && hasUnreadableAncestor(repo)) {
  const drive = ['R:', 'S:', 'T:', 'U:'].find((candidate) => !fs.existsSync(`${candidate}/`));
  if (!drive) throw new Error('No free drive letter for the restricted Windows packaging check');
  execFileSync('subst.exe', [drive, repo]);
  try {
    execFileSync(process.execPath, ['--preserve-symlinks', '--preserve-symlinks-main', `${drive}/infra/tools/verify-package.mjs`], {
      cwd: `${drive}/infra`, env: { ...process.env, RURAL_PACKAGE_MAPPED: '1' }, stdio: 'inherit',
    });
  } finally {
    execFileSync('subst.exe', [drive, '/D']);
  }
} else {
  const outdir = path.join(repo, 'app', 'review', 'cdk-package');
  const app = new App({ outdir, context: JSON.parse(fs.readFileSync(path.join(infra, 'cdk.json'), 'utf8')).context });
  // An inert account ID lets CDK resolve account-scoped template values without credentials.
  new RuralCompanionStack(app, 'PackageReview', { env: { region: 'ap-south-1', account: '111111111111' } });
  app.synth();
  const assets = JSON.parse(fs.readFileSync(path.join(outdir, 'PackageReview.assets.json'), 'utf8'));
  const bundle = Object.values(assets.files)
    .map((asset) => path.join(outdir, asset.source.path, 'index.mjs'))
    .find((file) => fs.existsSync(file));
  assert(bundle, 'The synthesized Lambda asset contains index.mjs');
  for (const key of ['AI_PROVIDER', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'DATA_GOV_MANDI_API_KEY', 'SECRETS_PREFIX', 'SNAPSHOT_TABLE']) process.env[key] = '';
  process.env.AI_GLOBAL_LIMIT_PER_MIN = '0';
  globalThis.fetch = async () => { throw new Error('Network calls are prohibited in the package smoke test'); };
  const { handler } = await import(pathToFileURL(bundle));
  assert.equal(typeof handler, 'function');
  const event = (rawPath, body) => ({ rawPath, body, requestContext: { http: { method: 'POST', sourceIp: '127.0.0.1' } } });
  assert.equal((await handler(event('/api/ask', 'null'))).statusCode, 400);
  const response = await handler(event('/api/ask', JSON.stringify({ question: 'How should I store onions?', lang: 'en' })));
  assert.equal(response.statusCode, 200);
  assert.equal(JSON.parse(response.body).mode, 'demo');
  assert.equal((await handler(event('/not-a-route', '{}'))).statusCode, 404);
  await verifyPackagedBedrock(handler, event);
  console.log('PASS: full CDK synthesis, Lambda bundling, generated-handler responses, and packaged SDK text/photo paths. No deployment or external network calls.');
}
