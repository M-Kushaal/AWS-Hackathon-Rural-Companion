// Speaks one Marathi sentence through /api/tts, then has Gemini transcribe the audio, to check
// that only the sentence is spoken (no instruction words). Uses 2 Gemini calls.
// Usage (from app/): node review/tts-verify.mjs
import { loadLocalEnv } from '../server/env.mjs';

loadLocalEnv();
const text = 'कांद्याचा आजचा भाव तीन हजार नऊशे रुपये प्रति क्विंटल आहे.';

const t0 = Date.now();
const res = await fetch('http://localhost:8787/api/tts', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ text, lang: 'mr' }),
});
const data = await res.json();
console.log(`speech: HTTP ${res.status} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (!res.ok) process.exit(1);

const tr = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent', {
  method: 'POST',
  headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
  body: JSON.stringify({
    contents: [{
      role: 'user',
      parts: [
        { inline_data: { mime_type: 'audio/wav', data: data.audio } },
        { text: 'Transcribe this audio exactly, word for word, in the script it is spoken in. Output only the transcript.' },
      ],
    }],
  }),
});
const tj = await tr.json();
const heard = tj.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
console.log(`sent:  ${text}`);
console.log(`heard: ${heard || tj.error?.message}`);
console.log(`instruction words heard: ${/read|aloud|marathi|calm|pace/i.test(heard || '') ? 'YES' : 'no'}`);
