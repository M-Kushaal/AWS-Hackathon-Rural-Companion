import { useEffect, useRef, useState } from 'react';
import { Square } from 'lucide-react';
import { createRecognition, speechRecognitionSupported } from '../speech.js';
import { ICON_PROPS } from './icons.js';
import { useT } from '../lib/i18n.js';

const ERRORS = {
  'no-speech': 'dict.noSpeech',
  'not-allowed': 'dict.denied',
  'audio-capture': 'dict.noMic',
  network: 'dict.network',
};

// Speech to text with live feedback: interim words as they are heard, and a real microphone level.
// onFinal(text) is called for each finished phrase.
export function useDictation(bcp47, { continuous = false, onFinal }) {
  const t = useT();
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');
  const recRef = useRef(null);
  const meterRef = useRef(null); // { stream, ctx, raf }
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const stopMeter = () => {
    const m = meterRef.current;
    if (!m) return;
    cancelAnimationFrame(m.raf);
    m.stream?.getTracks().forEach((t) => t.stop());
    m.ctx?.close().catch(() => {});
    meterRef.current = null;
    setLevel(0);
  };

  const startMeter = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    const m = { stream: null, ctx: null, raf: 0 };
    meterRef.current = m;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (meterRef.current !== m) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      m.stream = stream;
      const ctx = m.ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const loop = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        setLevel(Math.min(1, Math.sqrt(sum / data.length) * 5));
        m.raf = requestAnimationFrame(loop);
      };
      loop();
    } catch {
      if (meterRef.current === m) stopMeter();
    }
  };

  const finish = () => {
    stopMeter();
    setListening(false);
    setInterim('');
    recRef.current = null;
  };

  function start() {
    if (!speechRecognitionSupported() || recRef.current) return;
    setError('');
    const rec = createRecognition(bcp47);
    rec.interimResults = true;
    rec.continuous = continuous;
    rec.onresult = (e) => {
      if (recRef.current !== rec) return;
      let finalText = '';
      let interimText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t;
        else interimText += t;
      }
      if (finalText.trim()) onFinalRef.current?.(finalText.trim());
      setInterim(interimText);
    };
    rec.onerror = (e) => {
      if (recRef.current !== rec) return;
      if (e.error !== 'aborted') setError(ERRORS[e.error] || 'dict.failed');
      finish();
    };
    rec.onend = () => {
      if (recRef.current === rec) finish();
    };
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      finish();
      setError('dict.failed');
      return;
    }
    setListening(true);
    startMeter();
  }

  function stop() {
    stopMeter();
    recRef.current?.stop();
  }

  useEffect(() => {
    setListening(false);
    setInterim('');
    setError('');
    return () => {
    const rec = recRef.current;
    recRef.current = null;
    if (rec) {
      rec.onresult = rec.onerror = rec.onend = null;
      rec.abort();
    }
    stopMeter();
    };
  }, [bcp47]);

  return { supported: speechRecognitionSupported(), listening, interim, level, error: error ? t(error) : '', start, stop };
}

// Shows that the microphone is live: pulsing dot, level bars that follow your voice, and the words heard so far.
export function ListeningBar({ dictation, langLabel }) {
  const t = useT();
  if (!dictation.listening) return null;
  const heights = [0.5, 0.8, 1, 0.8, 0.5].map((k) => 4 + Math.round(dictation.level * k * 16));
  return (
    <div className="listening" role="status" aria-live="polite">
      <span className="dot" aria-hidden="true" />
      <span className="bars" aria-hidden="true">
        {heights.map((h, i) => <span key={i} style={{ height: h }} />)}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="strong">{t('dict.listening', { lang: langLabel })}</span>
        <span className="meta">{dictation.interim || (dictation.level > 0.08 ? t('dict.hearing') : t('dict.speakNow'))}</span>
      </span>
      <button type="button" className="btn" onClick={dictation.stop}>
        <Square {...ICON_PROPS} /> {t('voice.stop')}
      </button>
    </div>
  );
}
