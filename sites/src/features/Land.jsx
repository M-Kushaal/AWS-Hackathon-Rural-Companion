import { useEffect, useRef, useState } from 'react';
import {
  Mic, Copy, ExternalLink, History, ChevronRight, CircleCheck, CircleX, CircleHelp, CircleMinus,
  Archive, Download, Share2, ListPlus,
} from 'lucide-react';
import { SCHEMES, SCHEMES_REVIEWED, VILLAGES } from '../data/seed.js';
import { useStored, readStored, writeStored, newRecordId } from '../lib/storage.js';
import { languageFor } from '../speech.js';
import { useLang, useT, translate } from '../lib/i18n.js';
import { postJSON } from '../lib/api.js';
import { normSurvey, normText, overlap, parseArea } from '../lib/landParse.js';
import { downloadText } from './Saved.jsx';
import { useDictation, ListeningBar } from '../components/Dictation.jsx';
import { ICON_PROPS } from '../components/icons.js';

const EMPTY_FIELDS = { survey_no: '', owner: '', area: '', village: '', signature_present: '', stamp_present: '' };
const fmtAres = (ares) => `${ares.toLocaleString('en-IN', { maximumFractionDigits: 2 })} R`;
// Dates in the app language (mr-IN gives Marathi month names).
const fmtDay = (iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }, lang = 'en') => new Date(iso).toLocaleDateString(`${lang}-IN`, opts);

// A readable message for a failed request, in the app's language.
const failText = (t, err) => (err.kind === 'network' ? t('common.netFail') : err.kind === 'limit' ? t('common.limit') : err.message);

// ---------- Land records ----------
// Deterministic checks on the extracted fields; parsing is in lib/landParse.js (tested in tests/land-parse.test.mjs).
// The model only reads the text; it never decides matches. A field with missing information never counts as a pass.
// status: match | different | partial | missing | unclear
function checkFields(a, b, t) {
  const both = (k) => a[k].trim() && b[k].trim();
  const missing = (k) =>
    !a[k].trim() && !b[k].trim() ? t('land.d.missingBoth') : a[k].trim() ? t('land.d.missingDeed') : t('land.d.missing712');
  const rows = [];

  rows.push(
    !both('survey_no')
      ? { key: 'survey', label: t('land.survey'), status: 'missing', detail: missing('survey_no') }
      : normSurvey(a.survey_no) === normSurvey(b.survey_no)
        ? { key: 'survey', label: t('land.survey'), status: 'match', detail: a.survey_no }
        : { key: 'survey', label: t('land.survey'), status: 'different', detail: t('land.d.diff', { a: a.survey_no, b: b.survey_no }) }
  );

  if (!both('owner')) rows.push({ key: 'owner', label: t('land.owner'), status: 'missing', detail: missing('owner') });
  else {
    const o = overlap(a.owner, b.owner);
    rows.push(
      o === 1
        ? { key: 'owner', label: t('land.owner'), status: 'match', detail: a.owner }
        : o >= 0.6
          ? { key: 'owner', label: t('land.owner'), status: 'partial', detail: t('land.d.ownerPartial', { a: a.owner, b: b.owner }) }
          : { key: 'owner', label: t('land.owner'), status: 'different', detail: t('land.d.diff', { a: `"${a.owner}"`, b: `"${b.owner}"` }) }
    );
  }

  if (!both('area')) rows.push({ key: 'area', label: t('land.areaShort'), status: 'missing', detail: missing('area') });
  else {
    const aa = parseArea(a.area);
    const ab = parseArea(b.area);
    if (!aa || !ab) rows.push({ key: 'area', label: t('land.areaShort'), status: 'unclear', detail: t('land.d.noNumber', { a: a.area, b: b.area }) });
    else if (!aa.unit || !ab.unit || aa.ares <= 0 || ab.ares <= 0) rows.push({ key: 'area', label: t('land.areaShort'), status: 'unclear', detail: t('land.d.noUnit', { a: a.area, b: b.area }) });
    else if (Math.abs(aa.ares - ab.ares) / Math.max(aa.ares, ab.ares) > 0.01) {
      rows.push({ key: 'area', label: t('land.areaShort'), status: 'different', detail: t('land.d.areaDiff', { a: a.area, ra: fmtAres(aa.ares), b: b.area, rb: fmtAres(ab.ares) }) });
    } else {
      rows.push({ key: 'area', label: t('land.areaShort'), status: 'match', detail: aa.unitName === ab.unitName ? a.area : t('land.d.areaConv', { a: a.area, b: b.area }) });
    }
  }

  if (!both('village')) rows.push({ key: 'village', label: t('land.village'), status: 'missing', detail: missing('village') });
  else {
    const o = overlap(a.village, b.village);
    rows.push(
      normText(a.village) === normText(b.village) || o === 1
        ? { key: 'village', label: t('land.village'), status: 'match', detail: a.village }
        : o >= 0.5
          ? { key: 'village', label: t('land.village'), status: 'partial', detail: t('land.d.villagePartial', { a: a.village, b: b.village }) }
          : { key: 'village', label: t('land.village'), status: 'different', detail: t('land.d.diff', { a: a.village, b: b.village }) }
    );
  }

  for (const [doc, docKey] of [[a, 'land.doc712'], [b, 'land.docDeed']]) {
    for (const [field, whatKey] of [['signature_present', 'land.signature'], ['stamp_present', 'land.stamp']]) {
      const v = doc[field];
      rows.push({
        key: `${docKey}-${field}`,
        label: `${t(docKey)}: ${t(whatKey)}`,
        status: v === 'yes' ? 'match' : v === 'no' ? 'different' : 'missing',
        detail: v === 'yes' ? t('land.d.seen') : v === 'no' ? t('land.d.notSeen') : t('land.d.unknown'),
      });
    }
  }
  return rows;
}

const STATUS_VIEW = {
  match: { cls: 'result-ok', Icon: CircleCheck },
  different: { cls: 'result-bad', Icon: CircleX },
  partial: { cls: 'result-warn', Icon: CircleHelp },
  unclear: { cls: 'result-warn', Icon: CircleHelp },
  missing: { cls: 'muted', Icon: CircleMinus },
};

function reportText(rows, docs, verdict, t) {
  const f = (d) => `${t('land.survey')} ${d.survey_no || '-'}, ${t('land.owner')} ${d.owner || '-'}, ${t('land.areaShort')} ${d.area || '-'}, ${t('land.village')} ${d.village || '-'}`;
  return [
    t('land.reportTitle'),
    `${t('land.reportDate')}: ${fmtDay(new Date().toISOString(), { day: 'numeric', month: 'long', year: 'numeric' })}`,
    '',
    verdict,
    '',
    ...rows.map((r) => `${r.label}: ${t(`land.st.${r.status}`)}. ${r.detail}`),
    '',
    `${t('land.doc712')}: ${f(docs.a)}`,
    `${t('land.docDeed')}: ${f(docs.b)}`,
    '',
    t('land.verify'),
  ].join('\n');
}

export function LandCheck() {
  const t = useT();
  const [docs, setDocs] = useState({ a: EMPTY_FIELDS, b: EMPTY_FIELDS });
  const [text, setText] = useState({ a: '', b: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [noticeDoc, setNoticeDoc] = useState(null); // which panel the last message belongs to
  const [, setReports] = useStored('land.reports', []);
  const [savedNote, setSavedNote] = useState('');
  const extractionRequest = useRef(null);

  function cancelExtraction(doc) {
    const request = extractionRequest.current;
    if (!request || request.doc !== doc) return;
    request.controller.abort();
    extractionRequest.current = null;
    setBusy(false);
    setError('');
    setNotice('');
  }

  useEffect(() => () => extractionRequest.current?.controller.abort(), []);

  const setField = (doc, key, value) => {
    cancelExtraction(doc);
    setDocs((d) => ({ ...d, [doc]: { ...d[doc], [key]: value } }));
  };

  async function extract(doc, docType) {
    extractionRequest.current?.controller.abort();
    const request = { doc, controller: new AbortController() };
    extractionRequest.current = request;
    setBusy(true);
    setError('');
    setNotice('');
    setNoticeDoc(doc);
    try {
      const data = await postJSON('/api/land', { text: text[doc], docType }, { signal: request.controller.signal });
      if (request.controller.signal.aborted || extractionRequest.current !== request) return;
      if (data.mode === 'demo') {
        setNotice(t('land.demo'));
      } else {
        const f = data.fields;
        setDocs((d) => ({
          ...d,
          [doc]: {
            survey_no: f.survey_no ?? '',
            owner: f.owner ?? '',
            area: f.area ?? '',
            village: f.village ?? '',
            signature_present: f.signature_present == null ? '' : f.signature_present ? 'yes' : 'no',
            stamp_present: f.stamp_present == null ? '' : f.stamp_present ? 'yes' : 'no',
          },
        }));
      }
    } catch (err) {
      if (!request.controller.signal.aborted && extractionRequest.current === request) setError(t('land.failed', { msg: failText(t, err) }));
    } finally {
      if (extractionRequest.current === request) {
        extractionRequest.current = null;
        setBusy(false);
      }
    }
  }

  const rows = checkFields(docs.a, docs.b, t);
  const core = rows.slice(0, 4); // survey, owner, area, village
  const count = (st) => core.filter((r) => r.status === st).length;
  const anyFilled = Object.values(docs.a).some((v) => v) || Object.values(docs.b).some((v) => v);
  const verdict =
    count('match') === 4
      ? { cls: 'result-ok', text: t('land.allMatch') }
      : count('different') > 0
        ? { cls: 'result-bad', text: t('land.someDiff', { n: count('different') }) }
        : { cls: 'result-warn', text: t('land.someMatch', { m: count('match'), r: 4 - count('match') }) };

  function saveReport() {
    const title = `${t('land.reportName')} ${docs.a.survey_no || docs.b.survey_no || ''} ${fmtDay(new Date().toISOString(), { day: 'numeric', month: 'short' })}`.replace(/\s+/g, ' ').trim();
    const saved = setReports((current) => [{ id: newRecordId(), createdAt: new Date().toISOString(), title, summary: verdict.text, text: reportText(rows, docs, verdict.text, t) }, ...current]);
    setSavedNote(saved ? t('land.saved') : '');
  }

  const textFields = [
    ['survey_no', 'land.survey'],
    ['owner', 'land.owner'],
    ['area', 'land.area'],
    ['village', 'land.village'],
  ];
  const seenFields = [
    ['signature_present', 'land.signature'],
    ['stamp_present', 'land.stamp'],
  ];

  return (
    <div className="stack tone-land">
      <details className="explain">
        <summary>
          <ChevronRight size={16} strokeWidth={1.75} className="chev" aria-hidden="true" />
          {t('land.what')}
        </summary>
        <p>{t('land.what1')}</p>
        <ol>
          <li>{t('land.step1')}</li>
          <li>{t('land.step2')}</li>
          <li>{t('land.step3')}</li>
        </ol>
      </details>
      <p className="small muted">{t('land.privacy')}</p>
      <div className="grid-2">
        {[
          ['a', 'land.doc712', '7/12'],
          ['b', 'land.docDeed', 'deed'],
        ].map(([doc, labelKey, type]) => (
          <section key={doc} className="panel stack">
            <h2>{t(labelKey)}</h2>
            <div className="field">
              <label htmlFor={`text-${doc}`}>{t('land.docText')}</label>
              <textarea id={`text-${doc}`} className="lg" value={text[doc]} onChange={(e) => { cancelExtraction(doc); setText({ ...text, [doc]: e.target.value }); }} />
            </div>
            <div className="row">
              <button className="btn" type="button" disabled={!text[doc].trim() || busy} onClick={() => extract(doc, type)}>
                {busy && noticeDoc === doc ? t('land.reading') : t('land.read')}
              </button>
            </div>
            {noticeDoc === doc && error && <p className="error" role="alert">{error}</p>}
            {noticeDoc === doc && notice && <p className="notice">{notice}</p>}
            {textFields.map(([key, labelKey2]) => (
              <div className="field" key={key}>
                <label htmlFor={`${doc}-${key}`}>{t(labelKey2)}</label>
                <input id={`${doc}-${key}`} type="text" value={docs[doc][key]} onChange={(e) => setField(doc, key, e.target.value)} />
              </div>
            ))}
            <div className="row">
              {seenFields.map(([key, labelKey2]) => (
                <div className="field" key={key}>
                  <label htmlFor={`${doc}-${key}`}>{t(labelKey2)}</label>
                  <select id={`${doc}-${key}`} value={docs[doc][key]} onChange={(e) => setField(doc, key, e.target.value)}>
                    <option value="">{t('land.unknown')}</option>
                    <option value="yes">{t('land.seen')}</option>
                    <option value="no">{t('land.notSeen')}</option>
                  </select>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <section className="panel stack">
        <h2>{t('land.result')}</h2>
        {!anyFilled ? (
          <p className="muted">{t('land.fillBoth')}</p>
        ) : (
          <>
            <p className={`strong ${verdict.cls}`}>{verdict.text}</p>
            <ul className="list">
              {rows.map((r) => {
                const v = STATUS_VIEW[r.status];
                return (
                  <li key={r.key} className="field-status">
                    <v.Icon size={16} strokeWidth={1.75} className={v.cls} aria-hidden="true" />
                    <span>
                      <span className="strong">{r.label}</span>: <span className={v.cls}>{t(`land.st.${r.status}`)}</span>
                      <span className="meta">{r.detail}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="row">
              <button type="button" className="btn primary" onClick={saveReport}><Archive {...ICON_PROPS} /> {t('land.save')}</button>
              <button type="button" className="btn" onClick={() => downloadText('land-check.txt', reportText(rows, docs, verdict.text, t))}><Download {...ICON_PROPS} /> {t('land.download')}</button>
              {typeof navigator !== 'undefined' && navigator.share && (
                <button type="button" className="btn" onClick={() => navigator.share({ title: t('land.reportTitle'), text: reportText(rows, docs, verdict.text, t) }).catch(() => {})}><Share2 {...ICON_PROPS} /> {t('land.share')}</button>
              )}
            </div>
            {savedNote && <p className="result-ok small" aria-live="polite">{savedNote}</p>}
          </>
        )}
        <p className="small muted">{t('land.verify')}</p>
      </section>
    </div>
  );
}

// ---------- Civic complaints ----------
// Speak or type -> the model fixes punctuation and gives a local and an English version -> the person
// copies the letter to the right office. Sent complaints and replies are kept on this device.
const CATEGORIES = ['Water supply', 'Road', 'Electricity', 'Ration', 'Health', 'Other'];

const PORTALS = {
  aaple: 'https://aaplesarkar.mahaonline.gov.in',
  cpgrams: 'https://pgportal.gov.in',
  msedcl: 'https://www.mahadiscom.in',
  nfsa: 'https://nfsa.gov.in',
};

// Where to send each kind of complaint. Offline steps first, then portals. Office names are in i18n-docs.js.
const NEXT_STEPS = {
  'Water supply': { call: null, portals: ['aaple', 'cpgrams'] },
  Road: { call: null, portals: ['aaple', 'cpgrams'] },
  Electricity: { call: '1912', portals: ['msedcl', 'aaple'] },
  Ration: { call: '1967', portals: ['nfsa', 'aaple'] },
  Health: { call: '104', portals: ['aaple', 'cpgrams'] },
  Other: { call: null, portals: ['aaple', 'cpgrams'] },
};

const STATUSES_C = ['Draft', 'Submitted', 'Reply received', 'Closed'];

const LETTER = {
  en: (d) => `To: ${d.department}, ${d.district} district\nSubject: ${d.subject}\n\n${d.body}\n\nPlease look into this and reply. My name and contact details are on the portal form.`,
  mr: (d) => `प्रति: ${d.department}, ${d.district} जिल्हा\nविषय: ${d.subject}\n\n${d.body}\n\nकृपया याची दखल घेऊन उत्तर द्यावे.`,
  hi: (d) => `सेवा में: ${d.department}, ${d.district} जिला\nविषय: ${d.subject}\n\n${d.body}\n\nकृपया इस पर ध्यान देकर उत्तर दें।`,
};

function letter({ department, district, subject, body, lang }) {
  return (LETTER[lang] || LETTER.en)({ department, district, subject, body });
}

export function Complaints() {
  const t = useT();
  const { lang } = useLang(); // the app-wide language
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [district, setDistrict] = useState(VILLAGES[0].district);
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null); // { local, english, subject_local, subject_english, department, department_local }
  const [copied, setCopied] = useState('');
  const [saved, setSaved] = useStored('complaints.saved', []);
  const [openId, setOpenId] = useState(null);
  const draftRequest = useRef(null);
  const currentLang = useRef(lang);
  currentLang.current = lang;
  const current = languageFor(lang);
  const dictation = useDictation(current.bcp47, {
    continuous: true,
    onFinal: (x) => { invalidateDraft(); setRaw((r) => (r ? `${r} ${x}` : x)); },
  });
  const officeLocal = t(`office.${category}`);
  const officeEn = translateEn(`office.${category}`);

  function invalidateDraft() {
    draftRequest.current?.abort();
    draftRequest.current = null;
    setBusy(false);
    setDraft(null);
    setError('');
    setCopied('');
  }

  useEffect(() => {
    invalidateDraft();
    return () => draftRequest.current?.abort();
  }, [lang]);

  async function makeDraft() {
    draftRequest.current?.abort();
    const request = new AbortController();
    draftRequest.current = request;
    const requestedLang = lang;
    setBusy(true);
    setError('');
    setDraft(null);
    setCopied('');
    try {
      const data = await postJSON('/api/complaint', { raw, lang, category, district }, { signal: request.signal });
      if (request.signal.aborted || draftRequest.current !== request || currentLang.current !== requestedLang) return;
      if (data.mode === 'demo') {
        setDraft({ local: raw.trim(), english: '', subject_local: t(`cat.${category}`), subject_english: category, department: officeEn, department_local: officeLocal, demo: true });
      } else {
        setDraft({ ...data.draft, department: data.draft.department || officeEn });
      }
    } catch (err) {
      if (!request.signal.aborted && draftRequest.current === request) setError(t('cmp.failed', { msg: failText(t, err) }));
    } finally {
      if (draftRequest.current === request) {
        draftRequest.current = null;
        setBusy(false);
      }
    }
  }

  const localLetter = draft ? letter({ department: draft.department_local || draft.department, district, subject: draft.subject_local, body: draft.local, lang }) : '';
  const englishLetter = draft && draft.english ? letter({ department: draft.department, district, subject: draft.subject_english, body: draft.english, lang: 'en' }) : '';

  async function copy(textToCopy, which) {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(which);
    } catch {
      setCopied('');
      setError(t('cmp.copyFail'));
    }
  }

  function save() {
    const item = {
      id: newRecordId(),
      createdAt: new Date().toISOString(),
      category,
      district,
      subject: draft.subject_local || draft.subject_english,
      localLetter,
      englishLetter,
      status: 'Draft',
      sentTo: '',
      reference: '',
      reply: '',
    };
    if (setSaved((current) => [item, ...current])) setOpenId(item.id);
  }

  const update = (id, patch) => setSaved((current) => current.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const steps = NEXT_STEPS[category];
  const open = saved.find((c) => c.id === openId);

  return (
    <div className="stack tone-land">
      <div className="row">
        <div className="field">
          <label htmlFor="cat">{t('cmp.problem')}</label>
          <select id="cat" value={category} onChange={(e) => { invalidateDraft(); setCategory(e.target.value); }}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="dist">{t('cmp.district')}</label>
          <select id="dist" value={district} onChange={(e) => { invalidateDraft(); setDistrict(e.target.value); }}>
            {[...new Set(VILLAGES.map((v) => v.district))].map((d) => <option key={d}>{d}</option>)}
          </select>
        </div>
      </div>
      <p className="small muted">{t('cmp.how', { lang: current.label })}</p>

      <div className="field">
        <label htmlFor="desc">{t('cmp.what')}</label>
        <textarea id="desc" className="lg" lang={current.bcp47} value={raw} onChange={(e) => { invalidateDraft(); setRaw(e.target.value); }} />
      </div>
      <ListeningBar dictation={dictation} langLabel={current.label} />
      {dictation.error && <p className="error" role="alert">{dictation.error}</p>}
      <div className="row">
        {dictation.supported && !dictation.listening && (
          <button className="btn" type="button" onClick={dictation.start}><Mic {...ICON_PROPS} /> {t('cmp.speak')}</button>
        )}
        <button className="btn primary" type="button" onClick={makeDraft} disabled={!raw.trim() || busy || dictation.listening}>
          {busy ? t('cmp.making') : t('cmp.make')}
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {draft && (
        <section className="panel stack">
          <h2>{t('cmp.draft')}</h2>
          {draft.demo && <p className="notice">{t('cmp.demo')}</p>}
          <div>
            <p className="small muted">{current.label}</p>
            <pre style={{ whiteSpace: 'pre-wrap', margin: '4px 0 0', fontFamily: 'inherit', fontSize: 16 }} lang={current.bcp47}>{localLetter}</pre>
          </div>
          {englishLetter && lang !== 'en' && (
            <div>
              <p className="small muted">English</p>
              <pre style={{ whiteSpace: 'pre-wrap', margin: '4px 0 0', fontFamily: 'inherit', fontSize: 14 }} lang="en">{englishLetter}</pre>
            </div>
          )}
          <div className="row">
            <button className="btn" type="button" onClick={() => copy(localLetter, 'local')}><Copy {...ICON_PROPS} /> {copied === 'local' ? t('cmp.copied') : t('cmp.copy', { lang: current.label })}</button>
            {englishLetter && lang !== 'en' && (
              <button className="btn" type="button" onClick={() => copy(englishLetter, 'en')}><Copy {...ICON_PROPS} /> {copied === 'en' ? t('cmp.copied') : t('cmp.copy', { lang: 'English' })}</button>
            )}
            <button className="btn primary" type="button" onClick={save}>{t('cmp.save')}</button>
          </div>
        </section>
      )}

      <section className="explain stack" style={{ gap: 8 }}>
        <h2>{t('cmp.next', { cat: t(`cat.${category}`) })}</h2>
        <ol>
          <li>{t('cmp.step1', { office: officeLocal })}</li>
          {steps.call && (
            <li>
              {t('cmp.step2a')} <a href={`tel:${steps.call}`} className="strong">{steps.call}</a> {t('cmp.step2b', { label: t(`call.${category}`) })}
            </li>
          )}
          <li>
            {t('cmp.step3a')}{' '}
            {steps.portals.map((p, i) => (
              <span key={p}>
                {i > 0 && ` ${t('cmp.or')} `}
                <a href={PORTALS[p]} target="_blank" rel="noreferrer">{t(`portal.${p}`)} <ExternalLink size={12} aria-hidden="true" /></a>
              </span>
            ))}
            . {t('cmp.step3b', { lang: current.label })}
          </li>
          <li>{t('cmp.step4')}</li>
          <li>{t('cmp.step5')}</li>
        </ol>
        <p className="small muted">{t('cmp.numbersNote')}</p>
      </section>

      <section className="panel stack">
        <h2><History {...ICON_PROPS} /> {t('cmp.mine')}</h2>
        {saved.length === 0 && <p className="muted">{t('cmp.none')}</p>}
        {saved.length > 0 && (
          <ul className="list">
            {saved.map((c) => (
              <li key={c.id}>
                <button type="button" className="btn ghost" style={{ padding: 0, minHeight: 0, textAlign: 'left' }} onClick={() => setOpenId(openId === c.id ? null : c.id)} aria-expanded={openId === c.id}>
                  <span className="strong">{c.subject}</span>
                </button>
                <span className="meta">
                  {t(`cat.${c.category}`)}, {c.district}. {fmtDay(c.createdAt, { day: 'numeric', month: 'short' }, lang)}. {t(`cst.${c.status}`)}
                  {c.reference ? `, ${t('cmp.numberShort', { n: c.reference })}` : ''}
                </span>
                {open && open.id === c.id && (
                  <div className="stack" style={{ marginTop: 12, gap: 12 }}>
                    <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit' }}>{c.localLetter}</pre>
                    {c.englishLetter && <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit' }} className="muted" lang="en">{c.englishLetter}</pre>}
                    <div className="row">
                      <div className="field">
                        <label htmlFor={`st-${c.id}`}>{t('cmp.status')}</label>
                        <select id={`st-${c.id}`} value={c.status} onChange={(e) => update(c.id, { status: e.target.value })}>
                          {STATUSES_C.map((st) => <option key={st} value={st}>{t(`cst.${st}`)}</option>)}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor={`to-${c.id}`}>{t('cmp.sentTo')}</label>
                        <input id={`to-${c.id}`} type="text" value={c.sentTo} onChange={(e) => update(c.id, { sentTo: e.target.value })} />
                      </div>
                      <div className="field">
                        <label htmlFor={`ref-${c.id}`}>{t('cmp.number')}</label>
                        <input id={`ref-${c.id}`} type="text" value={c.reference} onChange={(e) => update(c.id, { reference: e.target.value })} />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor={`rep-${c.id}`}>{t('cmp.reply')}</label>
                      <textarea id={`rep-${c.id}`} value={c.reply} onChange={(e) => update(c.id, { reply: e.target.value })} />
                    </div>
                    <div className="row">
                      <button type="button" className="btn danger" onClick={() => { if (setSaved((current) => current.filter((x) => x.id !== c.id))) setOpenId(null); }}>{t('common.delete')}</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="small muted">{t('cmp.replyNote')}</p>
      </section>
    </div>
  );
}

// English text for a key, for the English copy of a letter whatever the app language is.
const translateEn = (key) => translate('en', key);

// ---------- Scheme finder ----------
// Starts empty: nothing is shown until the person answers. Rules are plain code with a reason for each result.
const QUESTIONS = {
  age: { label: 'q.age', type: 'number', min: 1, max: 110 },
  work: { label: 'q.work', options: [['farming', 'opt.farming'], ['other', 'opt.otherWork']] },
  land: { label: 'q.land', type: 'number', min: 0, max: 500, step: 0.1 },
  gender: { label: 'q.gender', options: [['woman', 'opt.woman'], ['man', 'opt.man'], ['other', 'opt.other']] },
  excluded: {
    label: 'q.excluded',
    list: ['ex.1', 'ex.2', 'ex.3', 'ex.4', 'ex.5'],
    options: [['no', 'opt.noneOfThese'], ['yes', 'opt.atLeastOne']],
  },
  pension: { label: 'q.pension', options: [['no', 'common.no'], ['yes', 'common.yes']] },
  lpg: { label: 'q.lpg', options: [['no', 'common.no'], ['yes', 'common.yes']] },
  poor: { label: 'q.poor', options: [['yes', 'common.yes'], ['no', 'common.no']] },
};
const REQUIRED = ['age', 'work', 'land', 'gender', 'excluded', 'pension', 'lpg', 'poor'];

function validate(a, t) {
  const errors = {};
  for (const k of REQUIRED) {
    const q = QUESTIONS[k];
    if (a[k] === '' || a[k] == null) continue;
    if (q.type === 'number') {
      const n = Number(a[k]);
      if (!Number.isFinite(n) || n < q.min || n > q.max) errors[k] = t('sch.range', { min: q.min, max: q.max });
      else if (k === 'age' && !Number.isInteger(n)) errors[k] = t('sch.wholeAge');
    }
  }
  return errors;
}

// Returns { status, reason } with reason as a dictionary key plus variables.
function checkScheme(id, a) {
  const age = Number(a.age);
  const land = Number(a.land);
  const farmer = a.work === 'farming';
  switch (id) {
    case 'pm-kisan':
      if (!farmer || land <= 0) return { status: 'no', reason: ['r.kisanNoLand'] };
      if (a.excluded === 'yes') return { status: 'no', reason: ['r.kisanExcluded'] };
      return { status: 'likely', reason: ['r.kisanOk'] };
    case 'pmfby':
      return farmer ? { status: 'likely', reason: ['r.fbyOk'] } : { status: 'no', reason: ['r.fbyNo'] };
    case 'pm-kmy':
      if (!farmer || land <= 0) return { status: 'no', reason: ['r.kmyNoLand'] };
      if (age < 18 || age > 40) return { status: 'no', reason: ['r.kmyAge', { age }] };
      if (land > 4.94) return { status: 'no', reason: ['r.kmyLand'] };
      if (a.excluded === 'yes') return { status: 'no', reason: ['r.kmyExcluded'] };
      if (a.pension === 'yes') return { status: 'no', reason: ['r.kmyPension'] };
      return { status: 'likely', reason: ['r.kmyOk', { age, land }] };
    case 'pmjay':
      return { status: 'check', reason: ['r.jay'] };
    case 'pmuy':
      if (a.gender !== 'woman' || age < 18) return { status: 'no', reason: ['r.uyWoman'] };
      if (a.lpg === 'yes') return { status: 'no', reason: ['r.uyLpg'] };
      if (a.poor !== 'yes') return { status: 'no', reason: ['r.uyPoor'] };
      return { status: 'likely', reason: ['r.uyOk'] };
    default:
      return { status: 'check', reason: ['r.default'] };
  }
}

const STATUS_CLS = { likely: 'result-ok', check: 'result-warn', no: 'muted' };
const ORDER = ['likely', 'check', 'no'];

export function SchemeFinder({ go }) {
  const t = useT();
  const { lang } = useLang();
  const [a, setA] = useState(Object.fromEntries(REQUIRED.map((k) => [k, ''])));
  const inTracker = (id) => readStored('tracker.items', []).some((i) => i.schemeId === id || i.scheme === SCHEMES.find((s) => s.id === id)?.name);
  const [added, setAdded] = useState(() => Object.fromEntries(SCHEMES.filter((s) => inTracker(s.id)).map((s) => [s.id, true])));
  const errors = validate(a, t);
  const answered = REQUIRED.filter((k) => a[k] !== '' && !errors[k]).length;
  const complete = answered === REQUIRED.length;
  const results = complete
    ? SCHEMES.map((s) => ({ ...s, ...checkScheme(s.id, a) })).sort((x, y) => ORDER.indexOf(x.status) - ORDER.indexOf(y.status))
    : [];

  function addToApplications(s) {
    const items = readStored('tracker.items', []);
    if (inTracker(s.id)) {
      setAdded({ ...added, [s.id]: true }); // already there: never add twice
      return;
    }
    const entry = {
      id: newRecordId(),
      schemeId: s.id,
      scheme: s.name,
      reference: '',
      deadline: '',
      status: 'Preparing',
      url: s.url,
      docs: s.docs.map((d) => ({ name: d, have: false })),
      missing: '',
    };
    if (writeStored('tracker.items', [entry, ...items])) setAdded({ ...added, [s.id]: true });
  }

  return (
    <div className="stack tone-health">
      <section className="panel stack">
        <h2>{t('sch.details')}</h2>
        <div className="grid-2">
          {REQUIRED.map((k) => {
            const q = QUESTIONS[k];
            return (
              <div className="field" key={k} style={q.list || k === 'poor' ? { gridColumn: '1 / -1' } : undefined}>
                <label htmlFor={`q-${k}`}>{t(q.label)}</label>
                {q.list && (
                  <ul className="small" style={{ margin: '0 0 4px', paddingLeft: 20 }}>
                    {q.list.map((x) => <li key={x}>{t(x)}</li>)}
                  </ul>
                )}
                {q.type === 'number' ? (
                  <input id={`q-${k}`} type="number" min={q.min} max={q.max} step={q.step || 1} value={a[k]} onChange={(e) => setA({ ...a, [k]: e.target.value })} aria-invalid={Boolean(errors[k])} />
                ) : (
                  <select id={`q-${k}`} value={a[k]} onChange={(e) => setA({ ...a, [k]: e.target.value })}>
                    <option value="">{t('common.choose')}</option>
                    {q.options.map(([v, labelKey]) => <option key={v} value={v}>{t(labelKey)}</option>)}
                  </select>
                )}
                {errors[k] && <span className="small result-bad">{errors[k]}</span>}
              </div>
            );
          })}
        </div>
        <p className="small muted">
          {complete ? t('sch.allAnswered') : t('sch.progress', { n: answered, total: REQUIRED.length })} {t('sch.private')}
        </p>
      </section>

      {complete && (
        <section className="stack">
          {results.map((s) => (
            <article key={s.id} className="panel stack">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <h2 style={{ margin: 0 }}>{t(`scheme.${s.id}`)}</h2>
                <span className={`strong ${STATUS_CLS[s.status]}`}>{t(`sch.${s.status}`)}</span>
              </div>
              <p>{t(`benefit.${s.id}`)}</p>
              <p className="small">{t(s.reason[0], s.reason[1])}</p>
              {s.status === 'likely' && <p className="small muted">{t('sch.officeDecides')}</p>}
              {s.status !== 'no' && (
                <>
                  <div>
                    <p className="small muted">{t('sch.docs')}</p>
                    <ul className="small" style={{ margin: '4px 0 0', paddingLeft: 20 }}>
                      {s.docs.map((d) => <li key={d}>{t(`doc.${d}`)}</li>)}
                    </ul>
                  </div>
                  <div className="row">
                    {added[s.id] ? (
                      <span className="result-ok small">
                        {t('sch.added')}{' '}
                        <a href="#tracker" onClick={(e) => { e.preventDefault(); go?.('tracker'); }}>{t('tool.tracker')}</a>
                      </span>
                    ) : (
                      <button type="button" className="btn" onClick={() => addToApplications(s)}><ListPlus {...ICON_PROPS} /> {t('sch.add')}</button>
                    )}
                  </div>
                </>
              )}
              <p className="small muted">
                {t('sch.rules', { basis: t(`basis.${s.id}`), date: fmtDay(SCHEMES_REVIEWED, undefined, lang) })}{' '}
                <a href={s.source || s.url} target="_blank" rel="noreferrer">{(s.source || s.url).replace('https://', '')} <ExternalLink size={12} aria-hidden="true" /></a>
                . {t('sch.confirm')}
              </p>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

// ---------- Application tracker (per device) ----------
const STATUSES = ['Preparing', 'Applied', 'Approved', 'Rejected'];

export function Tracker({ go }) {
  const t = useT();
  const [items, setItems] = useStored('tracker.items', []);
  const [scheme, setScheme] = useState('');
  const [reference, setReference] = useState('');
  const [deadline, setDeadline] = useState('');

  function add(e) {
    e.preventDefault();
    if (!scheme.trim()) return;
    if (!setItems((current) => [{ id: newRecordId(), scheme: scheme.trim(), reference: reference.trim(), deadline, status: 'Preparing', docs: [], missing: '' }, ...current])) return;
    setScheme('');
    setReference('');
    setDeadline('');
  }

  const update = (id, patch) => setItems((current) => current.map((i) => (i.id === id ? { ...i, ...(typeof patch === 'function' ? patch(i) : patch) } : i)));
  const today = new Date().toISOString().slice(0, 10);
  const nameOf = (i) => (i.schemeId ? t(`scheme.${i.schemeId}`) : i.scheme);

  return (
    <div className="stack tone-village">
      {items.length === 0 && (
        <p className="muted">
          {t('trk.none1')}{' '}
          <a href="#schemes" onClick={(e) => { e.preventDefault(); go?.('schemes'); }}>{t('tool.schemes')}</a> {t('trk.none2')}
        </p>
      )}

      {items.map((i) => {
        const docs = i.docs || [];
        const have = docs.filter((d) => d.have).length;
        const status = i.status === 'Pending' ? 'Preparing' : i.status;
        const overdue = i.deadline && i.deadline < today && status === 'Preparing';
        return (
          <article key={i.id} className="panel stack">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0 }}>{nameOf(i)}</h2>
              <select aria-label={`${t('cmp.status')}: ${nameOf(i)}`} value={status} onChange={(e) => update(i.id, { status: e.target.value })}>
                {STATUSES.map((st) => <option key={st} value={st}>{t(`tst.${st}`)}</option>)}
              </select>
            </div>
            {docs.length > 0 && (
              <div className="stack" style={{ gap: 4 }}>
                <span className="small muted">{t('trk.docsReady', { have, total: docs.length })}</span>
                {docs.map((d, k) => (
                  <label key={d.name} className="check">
                    <input type="checkbox" checked={d.have} onChange={(e) => { const have = e.target.checked; update(i.id, (current) => ({ docs: (current.docs || []).map((x, j) => (j === k ? { ...x, have } : x)) })); }} />
                    {t(`doc.${d.name}`)}
                  </label>
                ))}
              </div>
            )}
            <div className="row">
              <div className="field">
                <label htmlFor={`ref-${i.id}`}>{t('trk.number')}</label>
                <input id={`ref-${i.id}`} type="text" value={i.reference} onChange={(e) => update(i.id, { reference: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor={`dl-${i.id}`}>{t('trk.deadline')}</label>
                <input id={`dl-${i.id}`} type="date" value={i.deadline} onChange={(e) => update(i.id, { deadline: e.target.value })} />
              </div>
              {i.url && <a className="btn" href={i.url} target="_blank" rel="noreferrer">{t('trk.site')} <ExternalLink size={12} aria-hidden="true" /></a>}
              <button type="button" className="btn ghost danger" onClick={() => setItems((current) => current.filter((x) => x.id !== i.id))}>{t('common.delete')}</button>
            </div>
            {overdue && <p className="result-bad small">{t('trk.overdue')}</p>}
          </article>
        );
      })}

      <section className="panel stack">
        <h2>{t('trk.addTitle')}</h2>
        <form className="row" onSubmit={add}>
          <div className="field"><label htmlFor="ts">{t('trk.scheme')}</label><input id="ts" type="text" value={scheme} onChange={(e) => setScheme(e.target.value)} /></div>
          <div className="field"><label htmlFor="tr">{t('trk.number')}</label><input id="tr" type="text" value={reference} onChange={(e) => setReference(e.target.value)} /></div>
          <div className="field"><label htmlFor="td">{t('trk.deadline')}</label><input id="td" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></div>
          <button className="btn" type="submit" disabled={!scheme.trim()}>{t('common.add')}</button>
        </form>
        <p className="small muted">{t('trk.note')}</p>
      </section>
    </div>
  );
}
