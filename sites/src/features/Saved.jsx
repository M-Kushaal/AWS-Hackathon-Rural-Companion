import { useEffect, useRef, useState } from 'react';
import { Download, Upload, Trash2, FileSearch } from 'lucide-react';
import { useStored, downloadBackup, restoreBackup, newRecordId } from '../lib/storage.js';
import { ICON_PROPS } from '../components/icons.js';
import { useLang, useT } from '../lib/i18n.js';

// Guides saved for offline reading. Text is written for the prototype; replace with real guides.
const GUIDES = ['g1', 'g2'];

export default function Saved({ go }) {
  const t = useT();
  const { lang } = useLang();
  const date = (iso) => new Date(iso).toLocaleDateString(`${lang}-IN`, { day: 'numeric', month: 'short', year: 'numeric' });
  const online = useOnline();
  const [reports, setReports] = useStored('land.reports', []);
  const [saved, setSaved] = useStored('offline.saved', {});
  const [drafts, setDrafts] = useStored('offline.drafts', []);
  const [draft, setDraft] = useState('');
  const [openId, setOpenId] = useState(null);
  const [restoreMsg, setRestoreMsg] = useState('');
  const fileRef = useRef(null);

  function addDraft(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    if (!setDrafts((current) => [...current, { id: newRecordId(), text: draft.trim(), savedAt: new Date().toISOString() }])) return;
    setDraft('');
  }

  async function onRestore(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const n = await restoreBackup(file);
      setRestoreMsg(t('rec.restored', { n, file: file.name }));
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      setRestoreMsg(t(err.message === 'Could not save on this device' ? 'rec.restoreStorage' : 'rec.restoreInvalid'));
    }
  }

  return (
    <div className="stack tone-village">
      <p className={online ? 'note' : 'notice'}>
        {online
          ? t('rec.online')
          : t('rec.offline')}
      </p>

      <section className="panel stack">
        <h2>{t('rec.backup')}</h2>
        <p>{t('rec.backupHint')}</p>
        <div className="row">
          <button type="button" className="btn primary" onClick={downloadBackup}><Download {...ICON_PROPS} /> {t('rec.downloadBackup')}</button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}><Upload {...ICON_PROPS} /> {t('rec.restore')}</button>
          <input ref={fileRef} type="file" accept="application/json,.json" onChange={onRestore} hidden />
        </div>
        {restoreMsg && <p className="note" aria-live="polite">{restoreMsg}</p>}
        <p className="small muted">{t('rec.includes')}</p>
      </section>

      <section className="panel stack">
        <h2><FileSearch {...ICON_PROPS} /> {t('rec.landReports')}</h2>
        {reports.length === 0 && (
          <p className="muted">
            {t('rec.noReports')}{' '}
            <a href="#land" onClick={(e) => { e.preventDefault(); go?.('land'); }}>{t('rec.openLand')}</a>
          </p>
        )}
        {reports.length > 0 && (
          <ul className="list">
            {reports.map((r) => (
              <li key={r.id}>
                <button type="button" className="btn ghost" style={{ padding: '4px 0' }} onClick={() => setOpenId(openId === r.id ? null : r.id)} aria-expanded={openId === r.id}>
                  <span className="strong">{r.title}</span>
                </button>
                <span className="meta">{date(r.createdAt)}. {r.summary}</span>
                {openId === r.id && (
                  <div className="stack" style={{ marginTop: 8, gap: 8 }}>
                    <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit' }}>{r.text}</pre>
                    <div className="row">
                      <button type="button" className="btn" onClick={() => downloadText(`${r.title}.txt`, r.text)}><Download {...ICON_PROPS} /> {t('rec.download')}</button>
                      <button type="button" className="btn danger" onClick={() => setReports((current) => current.filter((x) => x.id !== r.id))}><Trash2 {...ICON_PROPS} /> {t('rec.delete')}</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel stack">
        <h2>{t('rec.drafts')}</h2>
        <form className="composer" onSubmit={addDraft}>
          <label htmlFor="draft" className="sr-only">{t('rec.newDraft')}</label>
          <input id="draft" type="text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('rec.draftPlaceholder')} />
          <button className="btn" type="submit" disabled={!draft.trim()}>{t('rec.saveDraft')}</button>
        </form>
        {drafts.length === 0 && <p className="muted">{t('rec.noDrafts')}</p>}
        {drafts.length > 0 && (
          <ul className="list">
            {drafts.map((d) => (
              <li key={d.id} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{d.text} <span className="small muted">{t('rec.savedOn', { date: date(d.savedAt) })}</span></span>
                <button type="button" className="btn ghost" onClick={() => setDrafts((current) => current.filter((x) => x.id !== d.id))} aria-label={t('rec.deleteDraft', { text: d.text })}>
                  <Trash2 {...ICON_PROPS} /> {t('rec.delete')}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="small muted">{t('rec.draftsHint')}</p>
      </section>

      <section className="panel stack">
        <h2>{t('rec.guides')}</h2>
        <ul className="list">
          {GUIDES.map((id) => (
            <li key={id} className="stack" style={{ gap: 8 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="strong">{t(`rec.${id}.title`)}</span>
                <button className="btn" type="button" onClick={() => setSaved((current) => ({ ...current, [id]: new Date().toISOString() }))}>
                  {t(saved[id] ? 'rec.saved' : 'rec.saveOffline')}
                </button>
              </div>
              <p>{t(`rec.${id}.body`)}</p>
              {saved[id] && <p className="small muted">{t('rec.savedOn', { date: date(saved[id]) })}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function downloadText(name, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name.replace(/[\\/:*?"<>|]+/g, '-');
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
