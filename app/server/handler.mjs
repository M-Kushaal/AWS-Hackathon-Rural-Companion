// Server-side answers for the app. Plain functions, so the same file can later be wrapped
// as an AWS Lambda handler. The only Node-specific part is the price snapshot (snapshot.mjs).
import { loadSnapshot, saveSnapshot } from './snapshot.mjs';
import { fetchMandiReport } from './mandi-source.mjs';

export const LANGUAGES = {
  mr: { name: 'Marathi (मराठी)' },
  hi: { name: 'Hindi (हिन्दी)' },
  en: { name: 'English (Indian English)' },
};

export const MAX_QUESTION_CHARS = 1000;
const MAX_DOC_CHARS = 8000;
// Leave time for price context, secret loading and a response within Lambda's 60-second limit.
const MODEL_TIMEOUT_MS = 35_000;

// Shown to people when no AI provider is configured. The app shows its own translated text for code 'no-ai';
// setup instructions go to the server log only (see dev-server.mjs).
const NO_KEY_MESSAGE = 'Answers are not available right now. Nothing was sent anywhere.';

export function isSupportedLanguage(code) {
  return Object.prototype.hasOwnProperty.call(LANGUAGES, code);
}

export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// Provider is chosen by which key is set. Gemini first (free tier for testing), then Anthropic.
// AI_PROVIDER picks the model service. On AWS it is 'bedrock'. Locally it falls back to whichever key is set.
function provider() {
  const chosen = (process.env.AI_PROVIDER || '').toLowerCase();
  if (chosen === 'bedrock') return 'bedrock';
  if (chosen === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini';
  if (chosen === 'anthropic' && process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  return null;
}

function hasKey() {
  return provider() !== null;
}

// content: a string, or an array of { type: 'text', text } and { type: 'image', mediaType, data } parts.
// history: earlier turns [{ role: 'user' | 'assistant', text }], oldest first.
async function callModel({ system, content, maxTokens = 400, history = [] }) {
  const p = provider();
  let reply;
  if (p === 'bedrock') {
    const { callBedrock } = await import('./bedrock.mjs'); // loaded only on AWS, so local runs need no AWS SDK
    reply = await callBedrock({ system, content, maxTokens, history, timeoutMs: MODEL_TIMEOUT_MS, httpError });
  } else {
    reply = await (p === 'gemini'
      ? callGemini({ system, content, maxTokens, history })
      : callAnthropic({ system, content, maxTokens, history }));
  }
  if (!reply?.trim()) throw httpError(502, 'The model returned no usable answer. Try again');
  return reply;
}

async function callGemini({ system, content, maxTokens, history }) {
  // The "latest" alias follows Google's current model, so it keeps working when versions retire.
  // Flash-Lite: about 1s per call on the free tier; full Flash took 40-90s in testing (16 Nov 2026).
  const model = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
  const parts = typeof content === 'string'
    ? [{ text: content }]
    : content.map((b) =>
        b.type === 'image'
          ? { inline_data: { mime_type: b.mediaType, data: b.data } }
          : { text: b.text }
      );
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': process.env.GEMINI_API_KEY, // header, not URL, so the key stays out of logs
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [
        ...history.map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.text }] })),
        { role: 'user', parts },
      ],
      generationConfig: { maxOutputTokens: maxTokens },
    }),
    signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  }).catch((err) => {
    throw httpError(504, err.name === 'TimeoutError' ? `Model took longer than ${MODEL_TIMEOUT_MS / 1000}s` : 'Could not reach the model');
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    console.error(`Gemini ${res.status}: ${detail.error?.message || 'no detail'}`);
    throw httpError(502, `Model call failed (Gemini ${res.status})`);
  }
  const data = await res.json();
  return (data.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '')
    .join('\n')
    .trim();
}

async function callAnthropic({ system, content, maxTokens, history }) {
  const blocks = typeof content === 'string'
    ? content
    : content.map((b) =>
        b.type === 'image'
          ? { type: 'image', source: { type: 'base64', media_type: b.mediaType, data: b.data } }
          : { type: 'text', text: b.text }
      );
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
      max_tokens: maxTokens,
      system,
      messages: [
        ...history.map((h) => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: h.text })),
        { role: 'user', content: blocks },
      ],
    }),
    signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  }).catch((err) => {
    throw httpError(504, err.name === 'TimeoutError' ? `Model took longer than ${MODEL_TIMEOUT_MS / 1000}s` : 'Could not reach the model');
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    console.error(`Anthropic ${res.status}: ${detail.error?.message || 'no detail'}`);
    throw httpError(502, `Model call failed (Anthropic ${res.status})`);
  }
  const data = await res.json();
  return (data.content || [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
}

function parseJsonObject(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw httpError(502, 'Model reply was not JSON');
  try {
    const value = JSON.parse(match[0]);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected object');
    return value;
  } catch {
    throw httpError(502, 'Model reply was not valid JSON');
  }
}

function landFields(text) {
  const value = parseJsonObject(text);
  const fields = {};
  for (const key of ['survey_no', 'owner', 'area', 'village']) {
    if (value[key] != null && typeof value[key] !== 'string') throw httpError(502, 'The model returned invalid land fields. Try again or enter them manually');
    fields[key] = value[key]?.trim() || null;
  }
  for (const key of ['signature_present', 'stamp_present']) {
    if (value[key] != null && typeof value[key] !== 'boolean') throw httpError(502, 'The model returned invalid document checks. Try again or enter them manually');
    fields[key] = value[key] ?? null;
  }
  return fields;
}

function complaintFields(text) {
  const value = parseJsonObject(text);
  const fields = {};
  for (const key of ['local', 'english', 'subject_local', 'subject_english', 'department', 'department_local']) {
    if (typeof value[key] !== 'string' || !value[key].trim()) throw httpError(502, 'The model returned an incomplete complaint. Try again');
    fields[key] = value[key].trim();
  }
  return fields;
}

function requireLang(lang) {
  if (!isSupportedLanguage(lang)) throw httpError(400, 'Unsupported language');
}

// Voice assistant: a short answer in the chosen language.
// Keep only well-formed, short, alternating turns. Bounded so a long chat cannot grow the request.
function cleanHistory(history) {
  if (!Array.isArray(history)) return [];
  const turns = history
    .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string' && h.text.trim())
    .slice(-6)
    .map((h) => ({ role: h.role, text: h.text.slice(0, MAX_QUESTION_CHARS) }));
  while (turns.length && turns[0].role !== 'user') turns.shift(); // a conversation must start with the person
  return turns;
}

export async function answer({ question, lang, history }) {
  requireLang(lang);
  const text = String(question ?? '').trim();
  if (!text) throw httpError(400, 'Question is empty');
  if (text.length > MAX_QUESTION_CHARS) throw httpError(400, `Question is over ${MAX_QUESTION_CHARS} characters. Shorten it`);
  if (!hasKey()) return { mode: 'demo', code: 'no-ai', answer: NO_KEY_MESSAGE };

  const facts = await liveFacts();
  const reply = await callModel({
    system: [
      'You are a rural help assistant for farmers and villagers in India.',
      'Answer only about farming, healthcare, land records, government schemes and civic services.',
      'Keep answers to 3 to 5 short sentences in simple everyday words.',
      `Reply in ${LANGUAGES[lang].name}.`,
      PLAIN_TEXT_RULE,
      'If you are not sure, say so and point the person to the official office or helpline.',
      'Never invent scheme eligibility rules, prices or phone numbers. Use only the prices given below, and say their date.',
      APP_TABS,
      facts,
    ].filter(Boolean).join(' '),
    content: text,
    history: cleanHistory(history),
  });
  return { mode: 'live', answer: cleanReply(reply) || NO_KEY_MESSAGE };
}

const PLAIN_TEXT_RULE = 'Write plain text only: no Markdown, no asterisks, no headings. Use "1." style numbering for lists.';

const APP_TABS =
  'This app has these tools you can point to: "Best mandi" (live crop prices and money left after transport and fees), ' +
  '"Weather", "Crop photo", "Scheme finder", "Land records", and "Emergency SOS". ' +
  'Price outlook is a demonstration only and does not provide a forecast because real price history is not connected.';

// Removes Markdown the model may still add, since the app shows replies as plain text.
function cleanReply(text) {
  return String(text || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^\s*[*•]\s+/gm, '- ')
    .replace(/^#+\s*/gm, '')
    .trim();
}

// Today's live onion price summary for the assistant, or nothing if prices are unavailable.
async function liveFacts() {
  try {
    const data = await mandiPrices({ state: 'Maharashtra' });
    if (data.mode !== 'live') return '';
    const good = data.records
      .filter((r) => !r.suspect && r.commodity.toLowerCase() === 'onion')
      .sort((a, b) => b.modal_price - a.modal_price);
    if (!good.length) return '';
    const middle = Math.floor(good.length / 2);
    const mid = good.length % 2 ? good[middle].modal_price : (good[middle - 1].modal_price + good[middle].modal_price) / 2;
    const top = good[0];
    const low = good[good.length - 1];
    return (
      `AGMARKNET onion prices for Maharashtra, reported ${good[0].arrival_date}, in rupees per quintal (modal): ` +
      `median ${mid} across ${good.length} price reports; highest ${top.modal_price} at ${top.market}; lowest ${low.modal_price} at ${low.market}. ` +
      'Call it the median, not the average. Mandis not listed here did not report.'
    );
  } catch {
    return '';
  }
}

// Land checker: pull fields out of pasted document text as JSON.
export async function extractLand({ text, docType }) {
  const body = String(text ?? '').trim();
  if (!body) throw httpError(400, 'Document text is empty');
  if (body.length > MAX_DOC_CHARS) throw httpError(400, 'Document text is too long');
  if (!['7/12', 'deed'].includes(docType)) throw httpError(400, 'Unknown document type');
  if (!hasKey()) return { mode: 'demo', code: 'no-ai', message: NO_KEY_MESSAGE };

  const reply = await callModel({
    maxTokens: 300,
    system: [
      'Extract fields from an Indian land document (7/12 extract or property deed).',
      'Reply with one JSON object only, no other text.',
      'Keys: survey_no (string or null), owner (string or null), area (string or null, keep the unit as written),',
      'village (string or null), signature_present (boolean or null), stamp_present (boolean or null).',
      'Use null when the text does not show the value. Do not guess.',
    ].join(' '),
    content: `Document type: ${docType}\n\n${body}`,
  });
  return { mode: 'live', fields: landFields(reply) };
}

// Crop photo: possible causes from a photo and a symptom description.
export async function cropAdvice({ imageBase64, mediaType, symptoms, lang }) {
  requireLang(lang);
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mediaType)) {
    throw httpError(400, 'Image must be JPEG, PNG or WebP');
  }
  if (!imageBase64) throw httpError(400, 'Image is missing');
  if (typeof imageBase64 !== 'string' || imageBase64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(imageBase64)) {
    throw httpError(400, 'Image data is invalid');
  }
  const image = Buffer.from(imageBase64, 'base64');
  if (image.length > 4 * 1024 * 1024) throw httpError(413, 'Photo is larger than 4 MB. Use a smaller photo');
  const matchesType = mediaType === 'image/jpeg' ? image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff
    : mediaType === 'image/png' ? image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : image.subarray(0, 4).toString() === 'RIFF' && image.subarray(8, 12).toString() === 'WEBP';
  if (!matchesType) throw httpError(400, 'Photo contents do not match the selected image type');
  if (!hasKey()) return { mode: 'demo', code: 'no-ai', message: NO_KEY_MESSAGE };

  const reply = await callModel({
    maxTokens: 500,
    system: [
      'You help farmers in India look at a crop photo.',
      'List up to three possible causes, the visible evidence for each, and one or two field checks.',
      'Say clearly that this is not a diagnosis and that a local agronomist or Krishi Vigyan Kendra should confirm it.',
      `Reply in ${LANGUAGES[lang].name}. Keep it under 150 words.`,
      PLAIN_TEXT_RULE,
    ].join(' '),
    content: [
      { type: 'image', mediaType, data: imageBase64 },
      { type: 'text', text: `Farmer's description: ${String(symptoms || 'none given').slice(0, 500)}` },
    ],
  });
  return { mode: 'live', answer: cleanReply(reply) || NO_KEY_MESSAGE };
}


// Live mandi prices from data.gov.in (AGMARKNET). The key stays on the server.
// The feed holds only the current day and fills up during the day, so every crop for a state is
// fetched in one call, filtered in the app, and the last non-empty report is kept as a fallback.
const MANDI_CACHE_MS = 30 * 60 * 1000;
const MIN_PLAUSIBLE_PER_QUINTAL = 200;
const mandiCache = new Map(); // state -> { at, data }

export const MANDI_STATES = ['Maharashtra', 'Gujarat', 'Karnataka', 'Madhya Pradesh', 'Rajasthan', 'Uttar Pradesh', 'Punjab', 'Telangana'];

export async function mandiPrices({ state = 'Maharashtra', fresh = false } = {}) {
  const apiKey = process.env.DATA_GOV_MANDI_API_KEY;
  if (!apiKey) {
    return { mode: 'sample', message: 'Live prices are off. Set DATA_GOV_MANDI_API_KEY on the server.' };
  }
  if (!MANDI_STATES.includes(state)) throw httpError(400, 'Unsupported state');
  const cached = mandiCache.get(state);
  if (!fresh && cached && Date.now() - cached.at < MANDI_CACHE_MS) return cached.data; // the scheduled refresh skips the cache

  // If data.gov.in is down or slow, serve the last saved report (marked as such) rather than an error.
  let body;
  let records;
  try {
    body = await fetchMandiReport({ apiKey, state });
    records = body.records.map(normaliseRecord).filter(Boolean);
    if (body.records.length && !records.length) throw new Error('data.gov.in returned no valid price records');
  } catch (err) {
    console.error(`Price source failed for ${state}: ${err.message}`);
    const snap = await loadSnapshot(state);
    if (!snap) throw httpError(502, `${err.message}. No saved report is available yet`);
    const data = { ...snap, stale: true, message: `Could not reach data.gov.in. Showing the last saved ${state} report.` };
    mandiCache.set(state, { at: Date.now() - MANDI_CACHE_MS + 2 * 60_000, data }); // retry the source in 2 minutes
    return data;
  }
  let data;
  if (records.length > 0) {
    data = { mode: 'live', stale: false, coverageLimited: body.truncated, source: 'data.gov.in (AGMARKNET)', fetchedAt: new Date().toISOString(), state, records };
    await saveSnapshot(state, data);
  } else {
    const snap = await loadSnapshot(state);
    data = snap
      ? { ...snap, stale: true, message: `No ${state} reports yet today. Showing the last saved report.` }
      : { mode: 'empty', source: 'data.gov.in (AGMARKNET)', fetchedAt: new Date().toISOString(), state, records: [], message: `No ${state} reports yet today, and no saved report.` };
  }
  mandiCache.set(state, { at: Date.now(), data });
  return data;
}

export function normaliseRecord(r) {
  if (!r || typeof r !== 'object') return null;
  const date = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(r.arrival_date || '').trim());
  if (!date) return null;
  const [, dd, mm, yyyy] = date.map(Number);
  const parsed = new Date(Date.UTC(yyyy, mm - 1, dd));
  if (parsed.getUTCFullYear() !== yyyy || parsed.getUTCMonth() !== mm - 1 || parsed.getUTCDate() !== dd) return null;
  const modal = Number(r.modal_price);
  const min = Number(r.min_price);
  const max = Number(r.max_price);
  if (![r.modal_price, r.min_price, r.max_price].every((v) => v != null && String(v).trim() !== '') ||
      ![modal, min, max].every(Number.isFinite) || modal <= 0 || min < 0 || max < min ||
      !['commodity', 'market', 'district'].every((k) => typeof r[k] === 'string' && r[k].trim())) return null;
  return {
    commodity: String(r.commodity || '').trim(),
    market: String(r.market || '').trim(),
    district: String(r.district || '').trim(),
    variety: r.variety,
    arrival_date: r.arrival_date.trim(),
    min_price: min,
    max_price: max,
    modal_price: modal,
    // Below ₹200 per quintal (₹2 per kg) is almost certainly a per-kg entry, not per quintal.
    suspect: modal < MIN_PLAUSIBLE_PER_QUINTAL || modal < min || modal > max,
  };
}

// ---------- Read aloud: translate selected text ----------
export async function translate({ text, target }) {
  requireLang(target);
  const body = String(text ?? '').trim();
  if (!body) throw httpError(400, 'Nothing to translate');
  if (body.length > 2000) throw httpError(400, 'Selection is over 2,000 characters. Select less text');
  if (!hasKey()) return { mode: 'demo', code: 'no-ai', text: body, message: NO_KEY_MESSAGE };

  const reply = await callModel({
    maxTokens: 800,
    system: `Translate the user's text into ${LANGUAGES[target].name}. Keep numbers, rupee amounts and place names exact. Reply with the translation only. ${PLAIN_TEXT_RULE}`,
    content: body,
  });
  return { mode: 'live', text: cleanReply(reply) };
}

// ---------- Read aloud: speech audio for languages the browser has no voice for ----------
// Windows and Chrome usually ship no Marathi voice, so Marathi is spoken by Gemini on the server.
const TTS_CACHE_MAX = 40;
const ttsCache = new Map(); // `${lang}|${text}` -> { audio, mimeType }

export async function tts({ text, lang }) {
  requireLang(lang);
  const body = String(text ?? '').trim();
  if (!body) throw httpError(400, 'Nothing to read');
  if (body.length > 1500) throw httpError(400, 'Text is over 1,500 characters. Select less');
  if (!process.env.GEMINI_API_KEY) throw httpError(501, 'Spoken Marathi is not available on this server'); // Polly has no Marathi voice

  const key = `${lang}|${body}`;
  if (ttsCache.has(key)) return { mode: 'live', cached: true, ...ttsCache.get(key) };

  const model = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      // Only the text itself: the speech model reads any instruction aloud, so none is sent.
      // The language is taken from the script of the text.
      contents: [{ parts: [{ text: body }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
      },
    }),
    signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  }).catch((err) => {
    throw httpError(504, err.name === 'TimeoutError' ? 'Speech took too long' : 'Could not reach the speech model');
  });
  const data = await res.json().catch(() => ({}));
  const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  if (!res.ok || !part) {
    console.error(`Gemini TTS ${res.status}: ${data.error?.message || 'no audio'}`);
    throw httpError(502, `Speech failed (Gemini ${res.status})`);
  }

  // Gemini returns either a full WAV file or raw 16-bit PCM; browsers need WAV.
  let audio = part.inlineData.data;
  const mime = part.inlineData.mimeType || '';
  if (!/wav/i.test(mime)) {
    const rate = Number((mime.match(/rate=(\d+)/) || [])[1] || 24000);
    audio = pcmToWav(Buffer.from(audio, 'base64'), rate).toString('base64');
  }
  const out = { audio, mimeType: 'audio/wav' };
  ttsCache.set(key, out);
  if (ttsCache.size > TTS_CACHE_MAX) ttsCache.delete(ttsCache.keys().next().value);
  return { mode: 'live', ...out };
}

function pcmToWav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// ---------- Civic complaints: clean up spoken text, give a local and an English version ----------
export async function complaintDraft({ raw, lang, category, district }) {
  requireLang(lang);
  if (!['Water supply', 'Road', 'Electricity', 'Ration', 'Health', 'Other'].includes(category)) throw httpError(400, 'Unknown complaint category');
  if (typeof district !== 'string' || !district.trim() || district.length > 100) throw httpError(400, 'Invalid district');
  const body = String(raw ?? '').trim();
  if (!body) throw httpError(400, 'Complaint is empty');
  if (body.length > 3000) throw httpError(400, 'Complaint is over 3,000 characters');
  if (!hasKey()) return { mode: 'demo', code: 'no-ai', message: NO_KEY_MESSAGE };

  const reply = await callModel({
    maxTokens: 900,
    system: [
      'You help a villager in India turn a spoken complaint into a clear written one.',
      'The text came from speech recognition, so it has no punctuation and may have wrong words.',
      `Fix punctuation and obvious recognition errors in ${LANGUAGES[lang].name}. Do not add facts, names, dates or numbers that are not in the text.`,
      'Then translate the cleaned complaint into English.',
      'Reply with one JSON object only, keys:',
      'local (cleaned complaint in the original language), english (English translation),',
      'subject_local (one-line subject in the original language), subject_english (one-line English subject),',
      'department (the government office most likely responsible, in English, e.g. "Gram Panchayat", "Public Works Department", "MSEDCL", "Tahsildar office"),',
      'department_local (the same office name written in the original language).',
      `Category chosen by the user: ${category}. District: ${district}.`,
    ].join(' '),
    content: body,
  });
  return { mode: 'live', draft: complaintFields(reply) };
}
