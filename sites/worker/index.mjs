import { answer, extractLand, cropAdvice, mandiPrices, translate, complaintDraft, tts } from '../server/handler.mjs';
import { STATIC_ASSETS } from 'site-assets';

const routes = {
  '/api/ask': (b) => answer({ question: b.question, lang: b.lang, history: b.history }),
  '/api/land': (b) => extractLand({ text: b.text, docType: b.docType }),
  '/api/crop': (b) => cropAdvice({ imageBase64: b.imageBase64, mediaType: b.mediaType, symptoms: b.symptoms, lang: b.lang }),
  '/api/translate': (b) => translate({ text: b.text, target: b.target }),
  '/api/complaint': (b) => complaintDraft({ raw: b.raw, lang: b.lang, category: b.category, district: b.district }),
  '/api/tts': (b) => tts({ text: b.text, lang: b.lang }),
};
const MAX_BODY = 6_000_000;
const hits = new Map();
const json = (status, value) => Response.json(value, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY) {
        await reader.cancel();
        throw Object.assign(new Error('Request too large'), { status: 413 });
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    const value = JSON.parse(new TextDecoder().decode(bytes) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch { throw Object.assign(new Error('Expected a JSON object'), { status: 400 }); }
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const user = request.headers.get('oai-authenticated-user-id') || request.headers.get('cf-connecting-ip') || 'anonymous';
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return json(403, { error: 'Open this tool on the project website' });
      try {
        if (url.pathname === '/api/mandi' && request.method === 'GET') {
          return json(200, await mandiPrices({ state: url.searchParams.get('state') || 'Maharashtra' }));
        }
        if (request.method !== 'POST' || !Object.hasOwn(routes, url.pathname)) return json(404, { error: 'Not found' });
        if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return json(415, { error: 'Use application/json for API requests' });
        const now = Date.now();
        for (const [key, value] of hits) if (now - value.start >= 60_000) hits.delete(key);
        const shared = hits.get('shared-total') || { start: now, count: 0 };
        if (++shared.count > 60) return json(429, { error: 'Too many requests. Wait a minute and try again' });
        hits.set('shared-total', shared);
        const recent = hits.get(user) || { start: now, count: 0 };
        if (++recent.count > 20) return json(429, { error: 'Too many requests. Wait a minute and try again' });
        hits.set(user, recent);
        return json(200, await routes[url.pathname](await readBody(request)));
      } catch (err) {
        return json(err.status || 500, { error: err.status ? err.message : 'Server error. Please try again' });
      }
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    const name = url.pathname === '/' ? '/index.html' : url.pathname;
    const asset = STATIC_ASSETS[name];
    if (!asset) return new Response('Not found', { status: 404 });
    const bytes = Uint8Array.from(atob(asset.body), (c) => c.charCodeAt(0));
    return new Response(request.method === 'HEAD' ? null : bytes, { headers: {
      'content-type': asset.type,
      'cache-control': name.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
    } });
  },
};
