import { useEffect, useRef, useState } from 'react';
import { Volume2, Square } from 'lucide-react';
import { LANGUAGES, speakSmart, stopSpeaking, hasVoiceFor } from '../speech.js';
import { ICON_PROPS } from './icons.js';

const MAX_CHARS = 2000;

// Select any text on the page and a small bar offers to read it aloud in Marathi, Hindi or
// English. Non-English targets are translated on the server first.
export default function ReadAloud() {
  const [sel, setSel] = useState(null); // { text, x, y }
  const [state, setState] = useState({ phase: 'idle' }); // idle | translating | reading | error
  const barRef = useRef(null);

  useEffect(() => {
    let timer;
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const s = window.getSelection();
        const text = s ? s.toString().trim() : '';
        if (!text || text.length < 2 || !s.rangeCount) {
          if (state.phase === 'idle') setSel(null);
          return;
        }
        if (barRef.current && barRef.current.contains(s.anchorNode)) return;
        const rect = s.getRangeAt(0).getBoundingClientRect();
        if (!rect.width && !rect.height) return;
        const x = Math.min(Math.max(rect.left + rect.width / 2, 160), window.innerWidth - 160);
        const y = rect.top > 64 ? rect.top - 8 : rect.bottom + 48;
        setSel({ text: text.slice(0, MAX_CHARS), x, y, truncated: text.length > MAX_CHARS });
      }, 150);
    };
    const hide = () => state.phase === 'idle' && setSel(null);
    document.addEventListener('selectionchange', update);
    window.addEventListener('scroll', hide, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', update);
      window.removeEventListener('scroll', hide, true);
    };
  }, [state.phase]);

  async function read(lang) {
    if (!sel) return;
    const isAsciiEnglish = /^[\x00-\x7F₹–—‘’“”]+$/.test(sel.text);
    let text = sel.text;
    try {
      if (!(lang.code === 'en' && isAsciiEnglish)) {
        setState({ phase: 'translating', lang });
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: sel.text, target: lang.code }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Translation failed');
        if (data.mode === 'demo') throw new Error('Translation needs an AI key on the server');
        text = data.text;
      }
      setState({ phase: 'voicing', lang });
      const done = () => {
        setState({ phase: 'idle' });
        setSel(null);
      };
      const r = await speakSmart(text, lang.code, { onEnd: done });
      setState((s) => (s.phase === 'voicing' ? { phase: 'reading', lang, note: r.note || '' } : s));
    } catch (err) {
      setState({ phase: 'error', message: `${err.message}. Nothing was read.` });
    }
  }

  function stop() {
    stopSpeaking();
    setState({ phase: 'idle' });
    setSel(null);
  }

  if (!sel && state.phase === 'idle') return null;
  const pos = sel || { x: window.innerWidth / 2, y: 80 };
  const busy = state.phase === 'translating' || state.phase === 'voicing' || state.phase === 'reading';
  const statusText = {
    translating: () => `Translating to ${state.lang.label}`,
    voicing: () => `Getting the ${state.lang.label} voice`,
    reading: () => `Reading in ${state.lang.label}${state.note ? '. ' + state.note : ''}`,
  };

  return (
    <div
      ref={barRef}
      className="read-bar"
      role="toolbar"
      aria-label="Read selection aloud"
      style={{ left: pos.x, top: pos.y }}
      onMouseDown={(e) => e.preventDefault()} // keep the selection when a button is pressed
    >
      {busy ? (
        <>
          <span className="read-status" aria-live="polite" title={statusText[state.phase]?.()}>
            {statusText[state.phase]?.()}
          </span>
          <button type="button" className="read-btn" onClick={stop} aria-label="Stop reading">
            <Square {...ICON_PROPS} /> Stop
          </button>
        </>
      ) : state.phase === 'error' ? (
        <>
          <span className="read-status error-text">{state.message}</span>
          <button type="button" className="read-btn" onClick={stop}>Close</button>
        </>
      ) : (
        <>
          <Volume2 {...ICON_PROPS} />
          <span className="read-status">Read aloud in</span>
          {LANGUAGES.map((l) => (
            <button key={l.code} type="button" className="read-btn" onClick={() => read(l)} title={hasVoiceFor(l.bcp47) ? '' : `No ${l.label} voice on this device; Gemini's voice is used`}>
              {l.label}
            </button>
          ))}
        </>
      )}
    </div>
  );
}
