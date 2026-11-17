import { useEffect, useRef, useState } from 'react';
import { Download, Upload, Trash2, FileSearch } from 'lucide-react';
import { useStored, downloadBackup, restoreBackup } from '../lib/storage.js';
import { fmtDate } from '../lib/geo.js';
import { ICON_PROPS } from '../components/icons.js';

// Guides saved for offline reading. Text is written for the prototype; replace with real guides.
const GUIDES = [
  { id: 'g1', title: 'Onion storage basics', body: 'Keep bulbs dry and ventilated. Check stored bags every few days for sprouting or rot.' },
  { id: 'g2', title: 'How to read a 7/12 extract', body: 'The survey number identifies the plot. Owner names and area should match the sale deed.' },
];

export default function Saved({ go }) {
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
    setDrafts([...drafts, { id: Date.now(), text: draft.trim(), savedAt: new Date().toISOString() }]);
    setDraft('');
  }

  async function onRestore(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const n = await restoreBackup(file);
      setRestoreMsg(`Restored ${n} record lists from ${file.name}. Reloading so every screen shows them.`);
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      setRestoreMsg(`${err.message}. Nothing was changed.`);
    }
  }

  return (
    <div className="stack tone-village">
      <p className={online ? 'note' : 'notice'}>
        {online
          ? 'Everything on this page is stored on this device. It also opens without a connection.'
          : 'No connection. Saved items still open. New drafts stay on this device.'}
      </p>

      <section className="panel stack">
        <h2>Backup</h2>
        <p>Records live only in this browser. Download a backup file to keep them safe or move them to another phone.</p>
        <div className="row">
          <button type="button" className="btn primary" onClick={downloadBackup}><Download {...ICON_PROPS} /> Download backup</button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}><Upload {...ICON_PROPS} /> Restore from a file</button>
          <input ref={fileRef} type="file" accept="application/json,.json" onChange={onRestore} hidden />
        </div>
        {restoreMsg && <p className="note" aria-live="polite">{restoreMsg}</p>}
        <p className="small muted">Includes applications, the money ledger, complaints, land reports, drafts, SOS contacts and health reports.</p>
      </section>

      <section className="panel stack">
        <h2><FileSearch {...ICON_PROPS} /> Land reports</h2>
        {reports.length === 0 && (
          <p className="muted">
            No land reports yet. Run a check in{' '}
            <a href="#land" onClick={(e) => { e.preventDefault(); go?.('land'); }}>Land records</a> and save it.
          </p>
        )}
        {reports.length > 0 && (
          <ul className="list">
            {reports.map((r) => (
              <li key={r.id}>
                <button type="button" className="btn ghost" style={{ padding: 0, minHeight: 0 }} onClick={() => setOpenId(openId === r.id ? null : r.id)} aria-expanded={openId === r.id}>
                  <span className="strong">{r.title}</span>
                </button>
                <span className="meta">{fmtDate(r.createdAt)}. {r.summary}</span>
                {openId === r.id && (
                  <div className="stack" style={{ marginTop: 8, gap: 8 }}>
                    <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit' }}>{r.text}</pre>
                    <div className="row">
                      <button type="button" className="btn" onClick={() => downloadText(`${r.title}.txt`, r.text)}><Download {...ICON_PROPS} /> Download</button>
                      <button type="button" className="btn danger" onClick={() => setReports(reports.filter((x) => x.id !== r.id))}><Trash2 {...ICON_PROPS} /> Delete</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel stack">
        <h2>Drafts</h2>
        <form className="composer" onSubmit={addDraft}>
          <label htmlFor="draft" className="sr-only">New draft</label>
          <input id="draft" type="text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="A note to keep" />
          <button className="btn" type="submit" disabled={!draft.trim()}>Save draft</button>
        </form>
        {drafts.length === 0 && <p className="muted">No drafts.</p>}
        {drafts.length > 0 && (
          <ul className="list">
            {drafts.map((d) => (
              <li key={d.id} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{d.text} <span className="small muted">Saved {fmtDate(d.savedAt)}</span></span>
                <button type="button" className="btn ghost" onClick={() => setDrafts(drafts.filter((x) => x.id !== d.id))} aria-label={`Delete draft: ${d.text}`}>
                  <Trash2 {...ICON_PROPS} /> Delete
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="small muted">Drafts stay on this device until you delete them. Nothing is sent anywhere yet.</p>
      </section>

      <section className="panel stack">
        <h2>Guides</h2>
        <ul className="list">
          {GUIDES.map((g) => (
            <li key={g.id} className="stack" style={{ gap: 8 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="strong">{g.title}</span>
                <button className="btn" type="button" onClick={() => setSaved({ ...saved, [g.id]: new Date().toISOString() })}>
                  {saved[g.id] ? 'Saved' : 'Save for offline'}
                </button>
              </div>
              <p>{g.body}</p>
              {saved[g.id] && <p className="small muted">Saved {fmtDate(saved[g.id])}</p>}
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
