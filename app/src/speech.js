// Speech in and out. Speech recognition and browser voices come from the Web Speech API (free).
// When the browser has no voice for a language (Marathi on most Windows and Chrome setups),
// speakSmart asks the server for Gemini speech audio instead.

export const LANGUAGES = [
  { code: 'mr', label: 'मराठी', bcp47: 'mr-IN' },
  { code: 'hi', label: 'हिन्दी', bcp47: 'hi-IN' },
  { code: 'en', label: 'English', bcp47: 'en-IN' },
];

export const REPLY_MODES = [
  { code: 'text', label: 'Text' },
  { code: 'voice', label: 'Voice' },
];

export function languageFor(code) {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
}

export function speechRecognitionSupported() {
  return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function speechSynthesisSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

export function createRecognition(bcp47) {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = bcp47;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  return rec;
}

// Voices load asynchronously in Chrome. Wait briefly for them.
function voicesReady() {
  if (!speechSynthesisSupported()) return Promise.resolve([]);
  const now = window.speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1200);
  });
}

// Exact locale first (mr-IN), then any voice of the language (mr). Never a different language.
function pickVoice(voices, bcp47) {
  const lang = bcp47.toLowerCase();
  const prefix = lang.split('-')[0];
  return (
    voices.find((v) => v.lang.toLowerCase().replace('_', '-') === lang) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
    null
  );
}

export function hasVoiceFor(bcp47) {
  if (!speechSynthesisSupported()) return false;
  return Boolean(pickVoice(window.speechSynthesis.getVoices(), bcp47));
}

// Chrome's online voices stop after about 15 seconds, so long text is read sentence by sentence.
function chunks(text, max = 180) {
  const parts = text.replace(/\s+/g, ' ').split(/(?<=[.!?।॥])\s+/);
  const out = [];
  for (const p of parts) {
    if (!p) continue;
    if (out.length && (out[out.length - 1] + ' ' + p).length <= max) out[out.length - 1] += ' ' + p;
    else if (p.length <= max) out.push(p);
    else for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max));
  }
  return out;
}

let current = { audio: null, utterances: [] }; // kept so utterances are not garbage-collected mid-speech

export function stopSpeaking() {
  if (speechSynthesisSupported()) window.speechSynthesis.cancel();
  if (current.audio) {
    current.audio.pause();
    current.audio.src = '';
  }
  current = { audio: null, utterances: [] };
}

function speakWithVoice(text, voice, onEnd) {
  const synth = window.speechSynthesis;
  const list = chunks(text).map((part, i, all) => {
    const u = new SpeechSynthesisUtterance(part);
    u.voice = voice;
    u.lang = voice.lang;
    if (i === all.length - 1) {
      u.onend = () => onEnd?.();
      u.onerror = () => onEnd?.();
    }
    return u;
  });
  current.utterances = list;
  // Chrome sometimes drops an utterance queued right after cancel(); a short pause avoids it.
  setTimeout(() => list.forEach((u) => synth.speak(u)), 60);
}

async function speakWithServer(text, langCode, onEnd) {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, lang: langCode }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Speech failed (${res.status})`);
  const audio = new Audio(`data:${data.mimeType};base64,${data.audio}`);
  current.audio = audio;
  audio.onended = () => onEnd?.();
  audio.onerror = () => onEnd?.();
  await audio.play();
}

/**
 * Read text aloud in the given language.
 * Resolves to { engine: 'browser' | 'server' | 'hindi-voice', note? } once speech has started.
 * Throws if nothing can speak the text.
 */
export async function speakSmart(text, langCode, { onEnd } = {}) {
  stopSpeaking();
  const lang = languageFor(langCode);
  const voices = await voicesReady();
  const voice = pickVoice(voices, lang.bcp47);
  if (voice) {
    speakWithVoice(text, voice, onEnd);
    return { engine: 'browser', voice: voice.name };
  }
  try {
    await speakWithServer(text, lang.code, onEnd);
    return { engine: 'server', note: `This device has no ${lang.label} voice, so Gemini's voice is used.` };
  } catch (err) {
    // Last resort for Marathi: a Hindi voice can read Devanagari script, with a Hindi accent.
    const hindi = lang.code === 'mr' ? pickVoice(voices, 'hi-IN') : null;
    if (hindi) {
      speakWithVoice(text, hindi, onEnd);
      return { engine: 'hindi-voice', note: `No Marathi voice and server speech failed (${err.message}). Reading with the Hindi voice.` };
    }
    throw new Error(`No ${lang.label} voice on this device, and server speech failed (${err.message})`);
  }
}

// Older helper kept for callers that only need a quick browser voice.
export function speak(text, bcp47, onEnd) {
  if (!speechSynthesisSupported()) return false;
  const voice = pickVoice(window.speechSynthesis.getVoices(), bcp47);
  if (!voice) return false;
  stopSpeaking();
  speakWithVoice(text, voice, onEnd);
  return true;
}
