// One Gemini text-to-speech call per model until one works. Saves a WAV to listen to.
// Usage (from app/): node review/tts-probe.mjs model-a [model-b ...]
import fs from 'node:fs';
import { loadLocalEnv } from '../server/env.mjs';

loadLocalEnv();
const text = 'कांद्याचा आजचा भाव एकोणचाळीसशे रुपये प्रति क्विंटल आहे.';

function wav(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

for (const model of process.argv.slice(2)) {
  const t0 = Date.now();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `Read this aloud in Marathi: ${text}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
      },
    }),
  });
  const data = await res.json();
  const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (!res.ok || !part) {
    console.log(`${model}: HTTP ${res.status} in ${secs}s ${(data.error?.message || 'no audio in reply').slice(0, 200)}`);
    continue;
  }
  const pcm = Buffer.from(part.inlineData.data, 'base64');
  const rate = Number((part.inlineData.mimeType.match(/rate=(\d+)/) || [])[1] || 24000);
  fs.mkdirSync('review/walk', { recursive: true });
  fs.writeFileSync('review/walk/tts-marathi.wav', wav(pcm, rate));
  console.log(`${model}: HTTP 200 in ${secs}s, ${part.inlineData.mimeType}, ${(pcm.length / (rate * 2)).toFixed(1)}s of audio -> review/walk/tts-marathi.wav`);
  break;
}
