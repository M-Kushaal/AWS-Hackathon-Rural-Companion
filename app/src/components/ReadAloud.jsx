import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Volume2, Square } from 'lucide-react';
import { postJSON } from '../lib/api.js';
import { LANGUAGES, speakSmart, stopSpeaking, hasVoiceFor } from '../speech.js';
import { ICON_PROPS } from './icons.js';
import { useLang, useT } from '../lib/i18n.js';

const MAX_CHARS = 2000;

// Select any text on the page and a small bar offers to read it aloud in Marathi, Hindi or
// English. Non-English targets are translated on the server first.
export default function ReadAloud() {
  const t = useT();
  const { lang: uiLang } = useLang();
  const [sel, setSel] = useState(null); // { text, x, y }
  const [position, setPosition] = useState(null);
  const [state, setState] = useState({ phase: 'idle' }); // idle | translating | reading | error
  const barRef = useRef(null);
  const requestRef = useRef(null);
  useEffect(() => () => { requestRef.current?.abort(); stopSpeaking(); }, []);
  useLayoutEffect(() => {
    if (!barRef.current) return;
    const place = () => {
      const rect = barRef.current?.getBoundingClientRect();
      if (!rect) return;
      const half = rect.width / 2;
      const x = Math.max(half + 16, Math.min(sel?.x ?? innerWidth / 2, innerWidth - half - 16));
      const header = document.querySelector('.phone-nav')?.getBoundingClientRect();
      const footer = document.querySelector('.bottom-nav')?.getBoundingClientRect();
      const top = header?.height ? Math.max(16, header.bottom + 8) : 16;
      const bottom = footer?.height ? footer.top - 8 : innerHeight - 16;
      const preferred = sel && sel.y - rect.height < top ? sel.below + rect.height : sel?.y ?? 80;
      const y = Math.max(top + rect.height, Math.min(preferred, bottom));
      setPosition((current) => current?.x === x && current?.y === y ? current : { x, y });
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(barRef.current);
    window.addEventListener('resize', place);
    return () => { observer?.disconnect(); window.removeEventListener('resize', place); };
  }, [sel, state.phase, uiLang]);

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
        setSel({ text: text.slice(0, MAX_CHARS), x, y, below: rect.bottom + 8, truncated: text.length > MAX_CHARS });
      }, 150);
    };
    const hide = (event) => { if (!barRef.current?.contains(event.target) && state.phase === 'idle') setSel(null); };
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
    requestRef.current?.abort();
    const request = new AbortController();
    requestRef.current = request;
    const isAsciiEnglish = /^[\x00-\x7F₹–—‘’“”]+$/.test(sel.text);
    let text = sel.text;
    try {
      if (!(lang.code === 'en' && isAsciiEnglish)) {
        setState({ phase: 'translating', lang });
        const data = await postJSON('/api/translate', { text: sel.text, target: lang.code }, { signal: request.signal });
        if (data.mode === 'demo') throw new Error('Translation needs an AI key on the server');
        text = data.text;
      }
      if (request.signal.aborted || requestRef.current !== request) return;
      setState({ phase: 'voicing', lang });
      const done = () => {
        if (request.signal.aborted || requestRef.current !== request) return;
        setState({ phase: 'idle' });
        setSel(null);
      };
      const r = await speakSmart(text, lang.code, { onEnd: done, onError: (err) => {
        if (!request.signal.aborted && requestRef.current === request) setState({ phase: 'error' });
      } });
      if (request.signal.aborted || requestRef.current !== request) return;
      setState((s) => (s.phase === 'voicing' ? { phase: 'reading', lang, note: r.note || '' } : s));
    } catch (err) {
      if (request.signal.aborted || requestRef.current !== request || err.name === 'AbortError') return;
      setState({ phase: 'error' });
    }
  }

  function stop() {
    requestRef.current?.abort();
    stopSpeaking();
    setState({ phase: 'idle' });
    setSel(null);
  }

  if (!sel && state.phase === 'idle') return null;
  const pos = position || sel || { x: window.innerWidth / 2, y: 80 };
  const busy = state.phase === 'translating' || state.phase === 'voicing' || state.phase === 'reading';
  const statusText = {
    translating: () => t('read.translating', { lang: state.lang.label }),
    voicing: () => t('read.voicing', { lang: state.lang.label }),
    reading: () => t('read.reading', { lang: state.lang.label }),
  };

  return (
    <div
      ref={barRef}
      className="read-bar"
      role="toolbar"
      aria-label={t('read.label')}
      style={{ left: pos.x, top: pos.y }}
      onMouseDown={(e) => e.preventDefault()} // keep the selection when a button is pressed
    >
      {busy ? (
        <>
          <span className="read-status" aria-live="polite" title={statusText[state.phase]?.()}>
            {statusText[state.phase]?.()}
          </span>
          <button type="button" className="read-btn" onClick={stop} aria-label={t('read.stop')}>
            <Square {...ICON_PROPS} /> {t('voice.stop')}
          </button>
        </>
      ) : state.phase === 'error' ? (
        <>
          <span className="read-status error-text" title={t('read.failed')}>{t('read.failed')}</span>
          <button type="button" className="read-btn" onClick={stop}>{t('read.close')}</button>
        </>
      ) : (
        <>
          <Volume2 {...ICON_PROPS} />
          <span className="read-status" title={sel?.truncated ? t('read.truncated') : undefined}>{t(sel?.truncated ? 'read.truncated' : 'read.choose')}</span>
          {LANGUAGES.map((l) => (
            <button key={l.code} type="button" className="read-btn" onClick={() => read(l)} title={hasVoiceFor(l.bcp47) ? '' : t('read.noVoice', { lang: l.label })}>
              {l.label}
            </button>
          ))}
        </>
      )}
    </div>
  );
}
