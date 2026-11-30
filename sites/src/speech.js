// Speech in and out. Speech recognition and browser voices come from the Web Speech API (free).
// When the browser has no voice for a language (Marathi on most Windows and Chrome setups),
// speakSmart asks the server for Gemini speech audio instead.

import { postJSON } from './lib/api.js';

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
    const done = () => {
      clearTimeout(timer);
      window.speechSynthesis.removeEventListener('voiceschanged', done);
      resolve(window.speechSynthesis.getVoices());
    };
    const timer = setTimeout(done, 1200);
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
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

const speechSession = () => ({ audio: null, utterances: [], controller: new AbortController(), timer: null });
let current = speechSession(); // kept so utterances are not garbage-collected mid-speech
const ensureCurrent = (session) => {
  if (session !== current || session.controller.signal.aborted) throw new DOMException('Speech stopped', 'AbortError');
};

export function stopSpeaking() {
  current.controller.abort();
  clearTimeout(current.timer);
  if (speechSynthesisSupported()) window.speechSynthesis.cancel();
  if (current.audio) {
    current.audio.pause();
    current.audio.src = '';
  }
  current = speechSession();
}

function speakWithVoice(text, voice, onEnd, session = current, onError) {
  ensureCurrent(session);
  const synth = window.speechSynthesis;
  const list = chunks(text).map((part, i, all) => {
    const u = new SpeechSynthesisUtterance(part);
    u.voice = voice;
    u.lang = voice.lang;
    u.onerror = (event) => {
      if (session !== current) return;
      stopSpeaking();
      if (onError) onError(new Error(`Voice playback failed (${event.error || 'audio unavailable'})`));
      else onEnd?.();
    };
    if (i === all.length - 1) {
      u.onend = () => session === current && onEnd?.();
    }
    return u;
  });
  session.utterances = list;
  // Chrome sometimes drops an utterance queued right after cancel(); a short pause avoids it.
  session.timer = setTimeout(() => {
    if (session === current) list.forEach((u) => synth.speak(u));
  }, 60);
}

async function speakWithServer(text, langCode, onEnd, session, onError) {
  // Translation and AI answers can be longer than one TTS request. Fetch successive parts
  // only as playback advances so Stop cancels both the audio and any pending request.
  const parts = chunks(text, 1200);
  const fail = (error) => {
    if (session !== current || error.name === 'AbortError') return;
    stopSpeaking();
    if (onError) onError(error);
    else onEnd?.();
  };
  const playPart = async (index) => {
    const data = await postJSON('/api/tts', { text: parts[index], lang: langCode }, { signal: session.controller.signal });
    ensureCurrent(session);
    const audio = new Audio(`data:${data.mimeType};base64,${data.audio}`);
    session.audio = audio;
    audio.onended = () => {
      if (session !== current) return;
      if (index === parts.length - 1) onEnd?.();
      else playPart(index + 1).catch(fail);
    };
    audio.onerror = () => fail(new Error('Could not play the speech audio'));
    await audio.play();
  };
  if (parts.length) await playPart(0);
  else onEnd?.();
}

/**
 * Read text aloud in the given language.
 * Resolves to { engine: 'browser' | 'server' | 'hindi-voice', note? } once speech has started.
 * Throws if nothing can speak the text.
 */
export async function speakSmart(text, langCode, { onEnd, onError } = {}) {
  stopSpeaking();
  const session = current;
  const lang = languageFor(langCode);
  const voices = await voicesReady();
  ensureCurrent(session);
  const voice = pickVoice(voices, lang.bcp47);
  if (voice) {
    speakWithVoice(text, voice, onEnd, session, onError);
    return { engine: 'browser', voice: voice.name };
  }
  try {
    await speakWithServer(text, lang.code, onEnd, session, onError);
    ensureCurrent(session);
    return { engine: 'server', note: `This device has no ${lang.label} voice, so Gemini's voice is used.` };
  } catch (err) {
    ensureCurrent(session);
    if (err.name === 'AbortError') throw err;
    // Last resort for Marathi: a Hindi voice can read Devanagari script, with a Hindi accent.
    const hindi = lang.code === 'mr' ? pickVoice(voices, 'hi-IN') : null;
    if (hindi) {
      speakWithVoice(text, hindi, onEnd, session, onError);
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
