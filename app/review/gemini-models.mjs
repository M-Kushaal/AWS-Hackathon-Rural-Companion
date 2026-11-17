// Lists Gemini models this key can call with generateContent. Does not use generation quota.
// Usage (from app/): node review/gemini-models.mjs
import { loadLocalEnv } from '../server/env.mjs';

loadLocalEnv();
const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
  headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY },
});
console.log(`HTTP ${res.status}`);
const data = await res.json();
if (!res.ok) {
  console.log(data.error?.message || data);
  process.exit(1);
}
const usable = (data.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'));
for (const m of usable) {
  if (/flash|lite/i.test(m.name)) console.log(`${m.name.replace('models/', '')}  —  ${m.displayName}`);
}
console.log(`\n${usable.length} models support generateContent in total.`);
