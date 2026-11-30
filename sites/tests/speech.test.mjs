import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { speakSmart, stopSpeaking } from '../src/speech.js';

globalThis.window = new EventTarget();
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
window.SpeechSynthesisUtterance = globalThis.SpeechSynthesisUtterance;
const synth = new EventTarget();
let voices = [{ name: 'English', lang: 'en-IN' }];
let spoken = [];
const queued = [];
synth.getVoices = () => voices;
synth.speak = (utterance) => { spoken.push(utterance.text); queued.push(utterance); };
synth.cancel = () => {};
window.speechSynthesis = synth;
const originalFetch = globalThis.fetch;
after(() => { stopSpeaking(); globalThis.fetch = originalFetch; });

test('stop cancels speech queued during the browser startup delay', async () => {
  await speakSmart('This must not start after stop.', 'en');
  stopSpeaking();
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(spoken, []);
});

test('starting a second reading discards the first queued reading', async () => {
  await speakSmart('Old reading', 'en');
  await speakSmart('New reading', 'en');
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(spoken, ['New reading']);
});

test('stop while voices load prevents later playback', async () => {
  voices = [];
  const pending = speakSmart('Cancelled while waiting', 'mr');
  stopSpeaking();
  synth.dispatchEvent(new Event('voiceschanged'));
  await assert.rejects(pending, { name: 'AbortError' });
});

test('an arriving server response cannot restart stopped audio', async () => {
  let resolveFetch;
  globalThis.fetch = () => new Promise((resolve) => { resolveFetch = resolve; });
  let plays = 0;
  globalThis.Audio = class { play() { plays++; return Promise.resolve(); } pause() {} };
  const pending = speakSmart('Server voice', 'mr');
  synth.dispatchEvent(new Event('voiceschanged'));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(typeof resolveFetch, 'function');
  stopSpeaking();
  resolveFetch({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ audio: 'AAAA', mimeType: 'audio/wav' }) });
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(plays, 0);
});

test('long server speech is played in bounded requests and completes only after the last part', async () => {
  const requests = [];
  const audio = [];
  let ended = 0;
  globalThis.fetch = async (_path, options) => {
    requests.push(JSON.parse(options.body).text);
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ audio: 'AAAA', mimeType: 'audio/wav' }) };
  };
  globalThis.Audio = class { constructor() { audio.push(this); } play() { return Promise.resolve(); } pause() {} };
  const pending = speakSmart('Long translated passage. '.repeat(100), 'mr', { onEnd: () => { ended++; } });
  synth.dispatchEvent(new Event('voiceschanged'));
  await pending;
  assert.equal(requests.length, 1);
  assert.equal(ended, 0);
  for (let i = 0; i < audio.length; i++) {
    audio[i].onended();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  assert(requests.length > 1);
  assert(requests.every((text) => text.length <= 1200));
  assert.equal(ended, 1);
});

test('failure on an early browser utterance reports an error and cancels the reading', async () => {
  voices = [{ name: 'English', lang: 'en-IN' }];
  const start = queued.length;
  let message;
  await speakSmart('One sentence. '.repeat(40), 'en', { onError: (error) => { message = error.message; } });
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert(queued.length > start + 1);
  queued[start].onerror({ error: 'synthesis-failed' });
  assert.match(message, /synthesis-failed/);
});
