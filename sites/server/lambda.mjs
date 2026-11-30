// AWS Lambda entry point. Serves the same API as server/dev-server.mjs through a Lambda function URL
// (behind CloudFront), and refreshes mandi prices when EventBridge invokes it on a schedule.
import { answer, extractLand, cropAdvice, mandiPrices, translate, complaintDraft, tts, MANDI_STATES } from './handler.mjs';
import { takeAiRequestSlot } from './snapshot.mjs';
import { isIP } from 'node:net';

const MAX_BODY_BYTES = 6_000_000;
const AI_ROUTES = new Set(['/api/ask', '/api/land', '/api/crop', '/api/translate', '/api/tts', '/api/complaint']);
const AI_LIMIT_PER_MIN = Number(process.env.AI_LIMIT_PER_MIN || 20);
const AI_GLOBAL_LIMIT_PER_MIN = Number(process.env.AI_GLOBAL_LIMIT_PER_MIN || 0);
const TRUST_CLOUDFRONT = process.env.TRUST_CLOUDFRONT === 'true';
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

export function clientIp(event, { trustCloudFront = false } = {}) {
  const peer = event.requestContext?.http?.sourceIp;
  if (trustCloudFront) {
    // Only enable for the stack's IAM-private URL with CloudFront as its sole public ingress.
    // CloudFront appends the real viewer IP; preceding values can be supplied by the viewer.
    // https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html
    const header = event.headers?.['x-forwarded-for'] ?? event.headers?.['X-Forwarded-For'];
    const viewer = typeof header === 'string' ? header.split(',').at(-1).trim() : '';
    if (isIP(viewer)) return viewer;
  }
  return typeof peer === 'string' && isIP(peer) ? peer : 'unknown';
}

function overLimit(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > AI_LIMIT_PER_MIN;
}

// EventBridge schedule: fetch every state's report so the snapshot stays fresh.
export async function refreshPrices() {
  const results = {};
  // Two batches of at most four 15-second source requests fit inside the 60-second Lambda.
  for (let i = 0; i < MANDI_STATES.length; i += 4) {
    await Promise.all(MANDI_STATES.slice(i, i + 4).map(async (state) => {
      try {
        const data = await mandiPrices({ state, fresh: true });
        results[state] = `${data.mode}${data.stale ? ' (saved copy)' : ''}, ${data.records?.length ?? 0} reports`;
      } catch (err) {
        results[state] = `failed: ${err.message}`;
      }
    }));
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
  const client = new SSMClient({});
  const abortSignal = AbortSignal.timeout(3_000); // One budget for every page, not three seconds per page.
  let nextToken;
  do {
    const out = await client.send(new GetParametersByPathCommand({ Path: prefix, WithDecryption: true, ...(nextToken ? { NextToken: nextToken } : {}) }), { abortSignal });
    for (const p of out.Parameters || []) {
      const env = SECRET_NAMES[p.Name.slice(prefix.length)];
      if (env && !process.env[env]) process.env[env] = p.Value;
    }
    nextToken = out.NextToken;
  } while (nextToken);
}

export async function handler(event) {
  secretsReady ??= loadSecrets().catch((err) => {
    secretsReady = undefined; // Retry a transient SSM failure on the next request.
    console.error(`Could not load secrets: ${err.message}`);
  });
  await secretsReady;
  if (event?.source === 'aws.events' || event?.refresh === 'prices') return refreshPrices();

  const method = event.requestContext?.http?.method || 'GET';
  const path = event.rawPath || '/';
  const ip = clientIp(event, { trustCloudFront: TRUST_CLOUDFRONT });

  try {
    if (method === 'GET' && getRoutes[path]) return reply(200, await getRoutes[path](event.queryStringParameters || {}));

    const route = method === 'POST' ? postRoutes[path] : undefined;
    if (!route) return reply(404, { error: 'Not found' });
    if (AI_ROUTES.has(path) && overLimit(ip)) return reply(429, { error: 'Too many requests. Wait a minute and try again' });

    const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || '';
    if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) return reply(413, { error: 'Request too large' });
    let body;
    try {
      body = JSON.parse(raw || '{}');
    } catch {
      return reply(400, { error: 'Invalid JSON' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, { error: 'Expected a JSON object' });
    if (AI_ROUTES.has(path) && AI_GLOBAL_LIMIT_PER_MIN > 0 && !(await takeAiRequestSlot(AI_GLOBAL_LIMIT_PER_MIN))) {
      return reply(429, { error: 'Too many requests. Wait a minute and try again' });
    }
    return reply(200, await route(body));
  } catch (err) {
    if (!err.status) console.error(err);
    return reply(err.status || 500, { error: err.status ? err.message : 'Server error' });
  }
}
