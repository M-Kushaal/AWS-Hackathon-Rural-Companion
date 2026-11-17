// AWS Lambda entry point. Serves the same API as server/dev-server.mjs through a Lambda function URL
// (behind CloudFront), and refreshes mandi prices when EventBridge invokes it on a schedule.
import { answer, extractLand, cropAdvice, mandiPrices, translate, complaintDraft, tts, MANDI_STATES } from './handler.mjs';

const MAX_BODY_BYTES = 6_000_000;
const AI_ROUTES = new Set(['/api/ask', '/api/land', '/api/crop', '/api/translate', '/api/tts', '/api/complaint']);
const AI_LIMIT_PER_MIN = Number(process.env.AI_LIMIT_PER_MIN || 20);
const hits = new Map(); // per warm container; reserved concurrency caps the total

const postRoutes = {
  '/api/ask': (b) => answer({ question: b.question, lang: b.lang, history: b.history }),
  '/api/land': (b) => extractLand({ text: b.text, docType: b.docType }),
  '/api/crop': (b) => cropAdvice({ imageBase64: b.imageBase64, mediaType: b.mediaType, symptoms: b.symptoms, lang: b.lang }),
  '/api/translate': (b) => translate({ text: b.text, target: b.target }),
  '/api/tts': (b) => tts({ text: b.text, lang: b.lang }),
  '/api/complaint': (b) => complaintDraft({ raw: b.raw, lang: b.lang, category: b.category, district: b.district }),
};
const getRoutes = {
  '/api/mandi': (q) => mandiPrices({ state: q.state || 'Maharashtra' }),
};

const reply = (status, body) => ({
  statusCode: status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  body: JSON.stringify(body),
});

function overLimit(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > AI_LIMIT_PER_MIN;
}

// EventBridge schedule: fetch every state's report so the snapshot stays fresh.
async function refreshPrices() {
  const results = {};
  for (const state of MANDI_STATES) {
    try {
      const data = await mandiPrices({ state, fresh: true });
      results[state] = `${data.mode}${data.stale ? ' (saved copy)' : ''}, ${data.records?.length ?? 0} reports`;
    } catch (err) {
      results[state] = `failed: ${err.message}`;
    }
  }
  console.log('Price refresh', JSON.stringify(results));
  return results;
}

// API keys live in SSM Parameter Store as SecureString values under SECRETS_PREFIX, never in the template.
// Loaded once per container: <prefix>data-gov-key and, optionally, <prefix>gemini-key (Marathi speech).
const SECRET_NAMES = { 'data-gov-key': 'DATA_GOV_MANDI_API_KEY', 'gemini-key': 'GEMINI_API_KEY' };
let secretsReady;
async function loadSecrets() {
  const prefix = process.env.SECRETS_PREFIX;
  if (!prefix) return;
  const { SSMClient, GetParametersByPathCommand } = await import('@aws-sdk/client-ssm');
  const out = await new SSMClient({}).send(new GetParametersByPathCommand({ Path: prefix, WithDecryption: true }));
  for (const p of out.Parameters || []) {
    const env = SECRET_NAMES[p.Name.slice(prefix.length)];
    if (env && !process.env[env]) process.env[env] = p.Value;
  }
}

export async function handler(event) {
  secretsReady ??= loadSecrets().catch((err) => console.error(`Could not load secrets: ${err.message}`));
  await secretsReady;
  if (event?.source === 'aws.events' || event?.refresh === 'prices') return refreshPrices();

  const method = event.requestContext?.http?.method || 'GET';
  const path = event.rawPath || '/';
  const ip = event.requestContext?.http?.sourceIp || event.headers?.['x-forwarded-for']?.split(',')[0] || 'unknown';

  try {
    if (method === 'GET' && getRoutes[path]) return reply(200, await getRoutes[path](event.queryStringParameters || {}));

    const route = method === 'POST' ? postRoutes[path] : undefined;
    if (!route) return reply(404, { error: 'Not found' });
    if (AI_ROUTES.has(path) && overLimit(ip)) return reply(429, { error: 'Too many requests. Wait a minute and try again' });

    const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || '';
    if (raw.length > MAX_BODY_BYTES) return reply(413, { error: 'Request too large' });
    let body;
    try {
      body = JSON.parse(raw || '{}');
    } catch {
      return reply(400, { error: 'Invalid JSON' });
    }
    return reply(200, await route(body));
  } catch (err) {
    if (!err.status) console.error(err);
    return reply(err.status || 500, { error: err.status ? err.message : 'Server error' });
  }
}
