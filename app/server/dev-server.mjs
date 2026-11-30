// Local API for development. Each route maps to one function in handler.mjs.
import http from 'node:http';
import { answer, extractLand, cropAdvice, mandiPrices, translate, complaintDraft, tts } from './handler.mjs';
import { loadLocalEnv } from './env.mjs';

loadLocalEnv();

const PORT = Number(process.env.API_PORT || 8787);
const MAX_BODY_BYTES = 6_000_000; // room for a compressed crop photo
const HOST = process.env.API_HOST || '127.0.0.1'; // this machine only; set API_HOST to expose it

// AI routes cost quota, so each client gets a small number per minute.
const AI_ROUTES = new Set(['/api/ask', '/api/land', '/api/crop', '/api/translate', '/api/tts', '/api/complaint']);
const AI_LIMIT_PER_MIN = Number(process.env.AI_LIMIT_PER_MIN || 20);
const hits = new Map(); // ip -> timestamps in the last minute
function overLimit(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > AI_LIMIT_PER_MIN;
}

// POST routes take a JSON body.
const postRoutes = {
  '/api/ask': (b) => answer({ question: b.question, lang: b.lang, history: b.history }),
  '/api/land': (b) => extractLand({ text: b.text, docType: b.docType }),
  '/api/crop': (b) => cropAdvice({ imageBase64: b.imageBase64, mediaType: b.mediaType, symptoms: b.symptoms, lang: b.lang }),
  '/api/translate': (b) => translate({ text: b.text, target: b.target }),
  '/api/tts': (b) => tts({ text: b.text, lang: b.lang }),
  '/api/complaint': (b) => complaintDraft({ raw: b.raw, lang: b.lang, category: b.category, district: b.district }),
};

// GET routes take query parameters.
const getRoutes = {
  '/api/mandi': (q) => mandiPrices({ state: q.get('state') || 'Maharashtra' }),
};

const server = http.createServer(async (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && getRoutes[url.pathname]) {
    try {
      return send(200, await getRoutes[url.pathname](url.searchParams));
    } catch (err) {
      if (!err.status) console.error(err);
      return send(err.status || 500, { error: err.status ? err.message : 'Server error' });
    }
  }

  const route = req.method === 'POST' ? postRoutes[url.pathname] : undefined;
  if (!route) return send(404, { error: 'Not found' });
  // These endpoints accept JSON. Reject CORS-simple text/form requests before invoking a
  // provider; cross-origin application/json requests require a preflight we do not allow.
  if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
    return send(415, { error: 'Use application/json for API requests' });
  }
  if (AI_ROUTES.has(url.pathname) && overLimit(req.socket.remoteAddress || 'unknown')) {
    return send(429, { error: 'Too many requests. Wait a minute and try again' });
  }

  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) return send(413, { error: 'Request too large' });
      chunks.push(chunk);
    }
  } catch {
    return; // The client disconnected while sending the body.
  }
  const raw = Buffer.concat(chunks).toString('utf8');

  let body;
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return send(400, { error: 'Invalid JSON' });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return send(400, { error: 'Expected a JSON object' });

  try {
    send(200, await route(body));
  } catch (err) {
    if (!err.status) console.error(err);
    send(err.status || 500, { error: err.status ? err.message : 'Server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`API listening on http://${HOST}:${server.address().port}`);
  const p = process.env.GEMINI_API_KEY ? 'live (Gemini)' : process.env.ANTHROPIC_API_KEY ? 'live (Anthropic)' : 'demo (set GEMINI_API_KEY in app/.env)';
  console.log(`Answers: ${p}`);
  console.log(process.env.DATA_GOV_MANDI_API_KEY ? 'Mandi prices: live (data.gov.in)' : 'Mandi prices: sample (set DATA_GOV_MANDI_API_KEY for live)');
});
