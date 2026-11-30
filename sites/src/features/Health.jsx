import { useMemo, useState } from 'react';
import { TriangleAlert, Phone, ExternalLink } from 'lucide-react';
import { HEALTH_WEEKS, VILLAGES } from '../data/seed.js';
import { distanceKm, fmtNum } from '../lib/geo.js';
import { useFacilities, FACILITY_TYPES, TYPE_COLOR } from '../lib/facilities.js';
import { useStored, newRecordId } from '../lib/storage.js';
import { VillagePicker, useVillage, villageById } from '../components/Shell.jsx';
import MapView from '../components/MapView.jsx';
import { ICON_PROPS } from '../components/icons.js';
import { useT, useLang } from '../lib/i18n.js';

// ---------- Facilities (real OpenStreetMap data, on a map) ----------
const RADIUS_KM = 30;
const LIST_STEP = 15;
const MAP_MAX = 200; // nearest facilities drawn on the map; the list shows all of them

export function Facilities() {
  const t = useT();
  const { lang } = useLang();
  const [villageId, setVillageId] = useVillage();
  const [type, setType] = useState('All');
  const [shown, setShown] = useState(LIST_STEP);
  const village = villageById(villageId);
  const src = useFacilities();

  const rows = useMemo(() => {
    if (src.status !== 'ready') return [];
    return src.data.facilities
      .filter((f) => type === 'All' || f.type === type)
      .map((f) => ({ ...f, km: distanceKm(village, f) }))
      .filter((f) => f.km <= RADIUS_KM)
      .sort((a, b) => a.km - b.km);
  }, [src, type, villageId]); // eslint-disable-line react-hooks/exhaustive-deps

  const points = useMemo(
    () => [
      ...rows.slice(0, MAP_MAX).map((f) => ({ id: f.id, lat: f.lat, lon: f.lon, color: TYPE_COLOR[f.type], radius: 6, label: `${f.name}, ${t(`health.type.${f.type}`)}` })),
      { id: 'me', lat: village.lat, lon: village.lon, color: '#17191a', fill: '#ffffff', radius: 9, label: `${village.name} (${t('health.village')})` },
    ],
    [rows, lang] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const nearestHospital = rows.find((f) => f.type === 'Hospital');
  const nearestPhc = rows.find((f) => f.type === 'PHC');

  if (src.status === 'loading') return <p className="muted">{t('health.loading')}</p>;
  if (src.status === 'error') return <div className="panel stack"><p className="error" role="alert">{t('health.loadFailed')}</p><button type="button" className="btn" onClick={src.retry}>{t('health.retry')}</button></div>;

  return (
    <div className="stack tone-health">
      <div className="row">
        <VillagePicker value={villageId} onChange={(v) => { setVillageId(v); setShown(LIST_STEP); }} label={t('health.village')} />
        <div className="field">
          <span className="label" id="type-label">{t('health.type')}</span>
          <div className="segmented" role="group" aria-labelledby="type-label">
            {['All', ...FACILITY_TYPES].map((kind) => (
              <button key={kind} type="button" aria-pressed={type === kind} onClick={() => { setType(kind); setShown(LIST_STEP); }}>{t(`health.type.${kind}`)}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><div className="value tone num">{rows.length}</div><span className="label small muted">{t('health.within', { radius: RADIUS_KM, village: village.name })}</span></div>
        {nearestPhc && <div className="stat"><div className="value tone num">{t('health.km', { n: fmtNum(nearestPhc.km, 1) })}</div><span className="label small muted">{t('health.nearestPhc', { name: nearestPhc.name })}</span></div>}
        {nearestHospital && <div className="stat"><div className="value tone num">{t('health.km', { n: fmtNum(nearestHospital.km, 1) })}</div><span className="label small muted">{t('health.nearestHospital', { name: nearestHospital.name })}</span></div>}
      </div>

      <MapView points={points} frame={[village, ...rows.slice(0, 5)]} focus={village} label={t('health.map')} height={380} />
      <div className="legend">
        {FACILITY_TYPES.map((kind) => <span key={kind}><i style={{ background: TYPE_COLOR[kind] }} /> {t(`health.type.${kind}`)}</span>)}
        <span><i style={{ background: '#fff', border: '2px solid #17191a' }} /> {t('health.village')}</span>
      </div>

      <div className="panel">
        {rows.length === 0 && <p className="muted">{t('health.noFacilities')}</p>}
        <table className="table">
          <thead><tr><th>{t('health.facility')}</th><th className="num">{t('health.distance')}</th></tr></thead>
          <tbody>
            {rows.slice(0, shown).map((f) => (
              <tr key={f.id}>
                <td>
                  {f.name}
                  <span className="meta">
                    {t(`health.type.${f.type}`)}
                    {f.emergency ? t('health.emergencyRecorded') : ''}
                    {f.phone && (
                      <>
                        {', '}
                        <a href={`tel:${f.phone.replace(/[^\d+]/g, '')}`}>{f.phone}</a>
                      </>
                    )}
                  </span>
                </td>
                <td className="num">{t('health.km', { n: fmtNum(f.km, 1) })}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > shown && (
          <button type="button" className="btn ghost" onClick={() => setShown(shown + LIST_STEP)}>{t('health.more', { n: Math.min(LIST_STEP, rows.length - shown) })}</button>
        )}
      </div>
      <p className="small muted">
        {t('health.source', { source: src.data.source, date: new Date(src.data.fetchedAt).toLocaleDateString(`${lang}-IN`, { day: 'numeric', month: 'short', year: 'numeric' }) })}
      </p>
    </div>
  );
}

// ---------- Emergency SOS ----------
export function Sos() {
  const t = useT();
  const [contacts, setContacts] = useStored('sos.contacts', []);
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [link, setLink] = useState('');
  const [locating, setLocating] = useState(false);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const [locError, setLocError] = useState('');
  const [copied, setCopied] = useState(false);

  function addContact(e) {
    e.preventDefault();
    if (!name.trim() || !number.trim()) return;
    if (!setContacts((current) => [...current, { id: newRecordId(), name: name.trim(), number: number.trim() }])) return;
    setName('');
    setNumber('');
  }

  function getLocation() {
    setLink('');
    setLocError('');
    setCopied(false);
    if (!navigator.geolocation) {
      setLocError('sos.noLocation');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLink(`https://maps.google.com/?q=${latitude.toFixed(5)},${longitude.toFixed(5)}`);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocError('sos.locationDenied');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function shareLink() {
    try {
      await navigator.share({ title: t('sos.locationTitle'), text: t('sos.helpMessage'), url: link });
    } catch {
      /* share sheet closed: nothing to do */
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setLocError('sos.copyFailed');
    }
  }

  return (
    <div className="stack tone-health">
      <div className="row">
        <a className="btn sos lg full-phone" href="tel:112"><Phone {...ICON_PROPS} /> {t('sos.call112')}</a>
        <a className="btn lg full-phone" href="tel:108"><Phone {...ICON_PROPS} /> {t('sos.call108')}</a>
      </div>
      <p className="small muted">{t('sos.numbers')}</p>

      <section className="panel stack">
        <h2>{t('sos.shareLocation')}</h2>
        <p>{t('sos.shareHint')}</p>
        <div className="row">
          <button className="btn" type="button" onClick={getLocation} disabled={locating}>
            {locating ? t('sos.locating') : link ? t('sos.updateLocation') : t('sos.getLocation')}
          </button>
          {link && canShare && <button className="btn" type="button" onClick={shareLink}>{t('sos.shareLink')}</button>}
          {link && <button className="btn" type="button" onClick={copyLink}>{copied ? t('sos.copied') : t('sos.copyLink')}</button>}
        </div>
        {link && <p><code style={{ wordBreak: 'break-all' }}>{link}</code></p>}
        {locError && <p className="error" role="alert">{t(locError)}</p>}
      </section>

      <section className="panel stack">
        <h2>{t('sos.contacts')}</h2>
        {contacts.length === 0 && <p className="muted">{t('sos.noContacts')}</p>}
        {contacts.length > 0 && (
          <ul className="list">
            {contacts.map((c) => (
              <li key={c.id} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{c.name} <span className="muted">{c.number}</span></span>
                <span className="row" style={{ gap: 8 }}>
                  <a className="btn" href={`tel:${c.number.replace(/\s+/g, '')}`}><Phone {...ICON_PROPS} /> {t('sos.call')}</a>
                  <button className="btn ghost" type="button" onClick={() => setContacts((current) => current.filter((x) => x.id !== c.id))}>{t('sos.remove')}</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <form className="row" onSubmit={addContact}>
          <div className="field"><label htmlFor="cname">{t('sos.name')}</label><input id="cname" type="text" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="field"><label htmlFor="cnum">{t('sos.number')}</label><input id="cnum" type="tel" value={number} onChange={(e) => setNumber(e.target.value)} /></div>
          <button className="btn" type="submit" disabled={!name.trim() || !number.trim()}>{t('sos.addContact')}</button>
        </form>
        <p className="small muted">{t('sos.contactPrivacy')}</p>
      </section>
    </div>
  );
}

// ---------- ABHA and ABDM: what they are (not connected) ----------
export function Abha() {
  const t = useT();
  return (
    <div className="stack tone-health">
      <div className="grid-2">
        <section className="explain"><h2>{t('abha.title')}</h2><p>{t('abha.what')}</p></section>
        <section className="explain"><h2>{t('abha.abdmTitle')}</h2><p>{t('abha.abdm')}</p></section>
      </div>
      <section className="panel stack">
        <h2>{t('abha.why')}</h2>
        <ul className="list">{[1, 2, 3].map((n) => <li key={n}>{t(`abha.benefit${n}`)}</li>)}</ul>
      </section>
      <section className="panel stack">
        <h2>{t('abha.plannedTitle')}</h2>
        <ol style={{ margin: 0, paddingLeft: 20 }}>{[1, 2, 3].map((n) => <li key={n}>{t(`abha.step${n}`)}</li>)}</ol>
      </section>
      <p className="notice">
        {t('abha.notConnected')}{' '}
        <a href="https://abha.abdm.gov.in" target="_blank" rel="noreferrer">abha.abdm.gov.in <ExternalLink size={12} aria-hidden="true" /></a>
      </p>
    </div>
  );
}

// ---------- Village health trends (sample reports + local entries) ----------
const DISEASES = ['Fever', 'Diarrhoea', 'Cough', 'Vomiting', 'Rash'];

export function HealthTrends() {
  const t = useT();
  const [localReports, setLocalReports] = useStored('health.reports', []);
  const [villageId, setVillageId] = useVillage();
  const [disease, setDisease] = useState('Fever');
  const [count, setCount] = useState(1);
  const [formError, setFormError] = useState('');
  const [added, setAdded] = useState('');

  function addReport(e) {
    e.preventDefault();
    if (!Number.isInteger(count) || count < 1 || count > 500) {
      setFormError('health.invalidCount');
      setAdded('');
      return;
    }
    setFormError('');
    if (!setLocalReports((current) => [...current, { id: newRecordId(), village: villageId, symptom: disease, count }])) return;
    setAdded({ count, disease, village: villageById(villageId).name });
  }

  // Latest week = sample count + reports entered on this device for that village and disease.
  const rows = HEALTH_WEEKS.map((s) => {
    const extra = localReports
      .filter((r) => r.village === s.village && (r.symptom || 'Fever') === s.disease)
      .reduce((sum, r) => sum + r.count, 0);
    const counts = [...s.counts];
    counts[counts.length - 1] += extra;
    const prev = counts.slice(0, -1);
    const mean = prev.reduce((a, b) => a + b, 0) / prev.length;
    const sd = Math.sqrt(prev.reduce((a, b) => a + (b - mean) ** 2, 0) / prev.length) || 1;
    const last = counts[counts.length - 1];
    const z = (last - mean) / sd;
    return { ...s, name: villageById(s.village).name, district: villageById(s.village).district, last, mean, flag: z > 2 && last - mean >= 3 };
  }).sort((a, b) => Number(b.flag) - Number(a.flag) || b.last - a.last);

  const spikes = rows.filter((r) => r.flag);

  return (
    <div className="stack tone-health">
      {spikes.length === 0 ? (
        <p className="note">{t('health.noRise')}</p>
      ) : (
        spikes.map((s) => (
          <div key={`${s.village}-${s.disease}`} className="alert-line" role="alert">
            <TriangleAlert {...ICON_PROPS} />
            <div>
              <p className="strong">
                {t('health.rising', { disease: t(`health.disease.${s.disease}`), village: s.name, district: s.district, n: s.last })}
              </p>
              <p className="small">
                {t('health.usual', { n: fmtNum(s.mean, 0) })}
              </p>
            </div>
          </div>
        ))
      )}

      <p className="small muted">
        {t('health.method', { n: rows.length })}
      </p>

      <section className="panel stack">
        <h2>{t('health.reportTitle')}</h2>
        <form className="row" onSubmit={addReport}>
          <VillagePicker value={villageId} onChange={setVillageId} label={t('health.village')} />
          <div className="field">
            <label htmlFor="symptom">{t('health.symptom')}</label>
            <select id="symptom" value={disease} onChange={(e) => setDisease(e.target.value)}>
              {DISEASES.map((s) => <option key={s} value={s}>{t(`health.disease.${s}`)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="count">{t('health.weekCount')}</label>
            <input id="count" type="number" min="1" value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </div>
          <button className="btn" type="submit">{t('health.addReport')}</button>
        </form>
        {formError && <p className="error">{t(formError)}</p>}
        {added && <p className="result-ok" aria-live="polite">{t('health.added', { count: added.count, disease: t(`health.disease.${added.disease}`), village: added.village })}</p>}
        <p className="small muted">
          {t('health.localReports', { villages: VILLAGES.map((v) => v.name).join(', ') })}
        </p>
      </section>
    </div>
  );
}
