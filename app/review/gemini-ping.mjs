// One tiny generateContent call per model name, printing Google's error text if it fails.
// Usage (from app/): node review/gemini-ping.mjs model-a [model-b ...]
import { loadLocalEnv } from '../server/env.mjs';

loadLocalEnv();
for (const model of process.argv.slice(2)) {
  const t0 = Date.now();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with the word ok.' }] }], generationConfig: { maxOutputTokens: 5 } }),
  });
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`${model}: HTTP ${res.status} in ${secs}s ${res.ok ? `reply="${text.trim()}"` : (data.error?.message || '').slice(0, 300)}`);
}
