import { useEffect, useRef, useState } from 'react';
import { Mic, Send, Volume2, ArrowRight, RotateCcw } from 'lucide-react';
import { REPLY_MODES, languageFor, speechSynthesisSupported, hasVoiceFor, speakSmart } from '../speech.js';
import { useStored, writeStored } from '../lib/storage.js';
import { useLang, useT } from '../lib/i18n.js';
import { useDictation, ListeningBar } from '../components/Dictation.jsx';
import { ICON_PROPS } from '../components/icons.js';
import { postJSON } from '../lib/api.js';

const HISTORY_TURNS = 6; // the last few messages go to the server so follow-ups make sense

// Words that point to a tool. Checked against the question and the answer.
const CROP_WORDS = {
  Onion: ['onion', 'कांदा', 'कांद्या', 'प्याज'],
  Tomato: ['tomato', 'टोमॅटो', 'टमाटर'],
  Potato: ['potato', 'बटाटा', 'आलू'],
  Soyabean: ['soybean', 'soyabean', 'सोयाबीन'],
  Cotton: ['cotton', 'कापूस', 'कपास'],
  Wheat: ['wheat', 'गहू', 'गेहूं', 'गेहूँ'],
};
const TOOL_WORDS = {
  sell: ['mandi', 'market', 'markets', 'price', 'prices', 'sell', 'selling', 'मंडी', 'बाजार', 'भाव', 'विक', 'बेच'],
  schemes: ['scheme', 'schemes', 'yojana', 'योजना'],
  land: ['7/12', 'सातबारा', 'satbara', 'land record', 'deed', 'जमीन', 'ज़मीन', 'खरेदीखत', 'उतारा'],
  complaints: ['complaint', 'complaints', 'grievance', 'तक्रार', 'शिकायत'],
  weather: ['weather', 'rain', 'हवामान', 'पाऊस', 'मौसम', 'बारिश'],
  sos: ['emergency', 'ambulance', 'आपत्काल', 'रुग्णवाहिका', 'एम्बुलेंस', 'आपातकाल'],
  'crop-photo': ['leaf', 'leaves', 'pest', 'pests', 'disease', 'रोग', 'कीड', 'कीट', 'पान पिवळ'],
};

// Latin words must match whole words ("deed" must not match "indeed", "rain" not "training").
// Devanagari words match as stems, because Marathi and Hindi add endings (कांद्याला, बाजारात).
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

export function has(text, word) {
  if (/[a-z]/i.test(word)) {
    return new RegExp(`(^|[^a-z0-9])${escapeRe(word)}($|[^a-z0-9])`, 'i').test(text);
  }
  return text.includes(word);
}

function actionsFor(text) {
  const s = text.toLowerCase();
  const crop = Object.keys(CROP_WORDS).find((c) => CROP_WORDS[c].some((w) => has(s, w)));
  const tools = Object.keys(TOOL_WORDS).filter((tool) => TOOL_WORDS[tool].some((w) => has(s, w)));
  if (crop && !tools.includes('sell')) tools.unshift('sell');
  return tools.slice(0, 3).map((tool) => ({ tool, crop: tool === 'sell' ? crop : undefined }));
}

export default function VoiceAssistant({ go }) {
  const t = useT();
  const { lang } = useLang();
  const [replyMode, setReplyMode] = useStored('voice.reply', 'text');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [voiceMissing, setVoiceMissing] = useState(false);
  const abortRef = useRef(null);
  const logRef = useRef(null);

  const current = languageFor(lang);
  const canSpeak = speechSynthesisSupported();
  const dictation = useDictation(current.bcp47, { onFinal: (text) => ask(text) });

  useEffect(() => {
    if (!canSpeak) return;
    const check = () => setVoiceMissing(!hasVoiceFor(current.bcp47));
    check();
    window.speechSynthesis.addEventListener('voiceschanged', check);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', check);
  }, [current.bcp47, canSpeak]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, busy, dictation.interim]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function ask(question) {
    const text = question.trim();
    if (!text || busy) return;
    setError('');
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const history = messages.slice(-HISTORY_TURNS).map((m) => ({ role: m.role, text: m.text }));
    setMessages((m) => [...m, { role: 'user', text, lang: current.code }]);
    setDraft('');
    try {
      const data = await postJSON('/api/ask', { question: text, lang: current.code, history }, { signal: ctrl.signal });
      const unavailable = data.mode === 'demo';
      const reply = unavailable ? t('voice.unavailable') : data.answer;
      const actions = actionsFor(unavailable ? text : `${text} ${data.answer}`);
      setMessages((m) => [...m, { role: 'assistant', text: reply, lang: current.code, mode: data.mode, actions }]);
      if (replyMode === 'voice' && data.mode !== 'demo') {
        speakSmart(data.answer, current.code).catch((e) => setError(t('voice.speechFailed', { msg: e.message })));
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.kind === 'network' ? t('voice.noServer') : err.kind === 'limit' ? t('voice.limit') : t('voice.failed', { msg: err.message }));
        setDraft(text);
        setMessages((m) => m.slice(0, -1));
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  function openTool(a) {
    if (a.crop) writeStored('mandi.crop', a.crop);
    go?.(a.tool);
  }

  const empty = messages.length === 0;

  return (
    <section className="stack tone-voice">
      {!dictation.supported && <p className="note">{t('voice.noMic')}</p>}
      {(error || dictation.error) && <p className="error">{error || dictation.error}</p>}

      {empty && !dictation.listening && (
        <>
          {dictation.supported && (
            <button type="button" className="speak-big" onClick={dictation.start} disabled={busy}>
              <Mic size={24} strokeWidth={1.75} aria-hidden="true" /> {t('voice.speakBig')}
            </button>
          )}
          <div className="stack" style={{ gap: 8 }}>
            <span className="label">{t('voice.tryAsking')}</span>
            <div className="chips">
              {['voice.ex1', 'voice.ex2', 'voice.ex3'].map((k) => (
                <button key={k} type="button" className="chip" onClick={() => ask(t(k))} disabled={busy} lang={current.code}>
                  {t(k)}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {(!empty || dictation.interim) && (
        <div className="log" ref={logRef} aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} className={`bubble ${m.role}`} lang={m.lang}>
              {m.text}
              {m.role === 'assistant' && (
                <>
                  <span className="meta">
                    {m.mode === 'demo' ? t('voice.demo') : t('voice.fromModel')}
                    {m.mode !== 'demo' && (
                      <button type="button" className="btn ghost small" style={{ minHeight: 24, padding: '0 6px', marginLeft: 8 }} onClick={() => speakSmart(m.text, m.lang).catch((e) => setError(`${e.message}.`))}>
                        <Volume2 size={14} aria-hidden="true" /> {t('voice.play')}
                      </button>
                    )}
                  </span>
                  {m.actions?.length > 0 && (
                    <span className="chips" style={{ marginTop: 8 }}>
                      {m.actions.map((a) => (
                        <button key={a.tool} type="button" className="chip action" onClick={() => openTool(a)}>
                          {t('voice.open', { tool: t(`tool.${a.tool}`) })}{a.crop ? `: ${a.crop}` : ''} <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      ))}
                    </span>
                  )}
                </>
              )}
            </div>
          ))}
          {dictation.interim && <div className="bubble interim" lang={current.code}>{dictation.interim}</div>}
          {busy && (
            <div className="bubble assistant muted">
              {t('voice.answering')} <button className="btn ghost small" type="button" onClick={() => { abortRef.current?.abort(); setBusy(false); }}>{t('voice.stop')}</button>
            </div>
          )}
        </div>
      )}

      <ListeningBar dictation={dictation} langLabel={current.label} />

      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
        {!empty && dictation.supported && !dictation.listening && (
          <button type="button" className="btn" onClick={dictation.start} disabled={busy}>
            <Mic {...ICON_PROPS} /> {t('voice.speakAgain')}
          </button>
        )}
        <label htmlFor="question" className="sr-only">{t('voice.question')}</label>
        <input
          id="question"
          type="text"
          className="lg"
          lang={current.bcp47}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={busy}
          aria-label={t('voice.question')}
          placeholder={t('voice.orType')}
        />
        <button type="submit" className="btn primary" disabled={busy || !draft.trim()}>
          <Send {...ICON_PROPS} /> {t('voice.send')}
        </button>
      </form>

      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="field">
          <span className="label" id="reply-mode">{t('voice.replyAs')}</span>
          <div className="segmented" role="group" aria-labelledby="reply-mode">
            {REPLY_MODES.map((m) => (
              <button key={m.code} type="button" aria-pressed={m.code === replyMode} onClick={() => setReplyMode(m.code)}>{t(`voice.${m.code}`)}</button>
            ))}
          </div>
        </div>
        {!empty && (
          <button type="button" className="btn ghost" onClick={() => { setMessages([]); setError(''); }}>
            <RotateCcw {...ICON_PROPS} /> {t('voice.newChat')}
          </button>
        )}
      </div>
      {replyMode === 'voice' && voiceMissing && <p className="small muted">{t('voice.geminiVoice', { lang: current.label })}</p>}
    </section>
  );
}
