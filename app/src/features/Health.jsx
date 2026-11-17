import { useMemo, useState } from 'react';
import { TriangleAlert, Phone, ExternalLink } from 'lucide-react';
import { HEALTH_WEEKS, VILLAGES } from '../data/seed.js';
import { distanceKm, fmtDate, fmtNum } from '../lib/geo.js';
import { useFacilities, FACILITY_TYPES, TYPE_COLOR } from '../lib/facilities.js';
import { useStored } from '../lib/storage.js';
import { VillagePicker, useVillage, villageById } from '../components/Shell.jsx';
import MapView from '../components/MapView.jsx';
import { ICON_PROPS } from '../components/icons.js';

// ---------- Facilities (real OpenStreetMap data, on a map) ----------
const RADIUS_KM = 30;
const LIST_STEP = 15;
const MAP_MAX = 200; // nearest facilities drawn on the map; the list shows all of them

export function Facilities() {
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
      ...rows.slice(0, MAP_MAX).map((f) => ({ id: f.id, lat: f.lat, lon: f.lon, color: TYPE_COLOR[f.type], radius: 6, label: `${f.name}, ${f.type}` })),
      { id: 'me', lat: village.lat, lon: village.lon, color: '#17191a', fill: '#ffffff', radius: 9, label: `${village.name} (your village)` },
    ],
    [rows] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const nearestHospital = rows.find((f) => f.type === 'Hospital');
  const nearestPhc = rows.find((f) => f.type === 'PHC');

  if (src.status === 'loading') return <p className="muted">Loading facilities</p>;
  if (src.status === 'error') return <p className="error">Could not load the facility list ({src.message}). In an emergency, call 108.</p>;

  return (
    <div className="stack tone-health">
      <div className="row">
        <VillagePicker value={villageId} onChange={(v) => { setVillageId(v); setShown(LIST_STEP); }} label="Your village" />
        <div className="field">
          <span className="label" id="type-label">Type</span>
          <div className="segmented" role="group" aria-labelledby="type-label">
            {['All', ...FACILITY_TYPES].map((t) => (
              <button key={t} type="button" aria-pressed={type === t} onClick={() => { setType(t); setShown(LIST_STEP); }}>{t}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><div className="value tone num">{rows.length}</div><span className="label small muted">Within {RADIUS_KM} km of {village.name}</span></div>
        {nearestPhc && <div className="stat"><div className="value tone num">{fmtNum(nearestPhc.km, 1)} km</div><span className="label small muted">Nearest PHC: {nearestPhc.name}</span></div>}
        {nearestHospital && <div className="stat"><div className="value tone num">{fmtNum(nearestHospital.km, 1)} km</div><span className="label small muted">Nearest hospital: {nearestHospital.name}</span></div>}
      </div>

      <MapView points={points} frame={[village, ...rows.slice(0, 5)]} focus={village} label="Map of health facilities" height={380} />
      <div className="legend">
        {FACILITY_TYPES.map((t) => <span key={t}><i style={{ background: TYPE_COLOR[t] }} /> {t}</span>)}
        <span><i style={{ background: '#fff', border: '2px solid #17191a' }} /> Your village</span>
      </div>

      <div className="panel">
        <table className="table">
          <thead><tr><th>Facility</th><th className="num">Distance</th></tr></thead>
          <tbody>
            {rows.slice(0, shown).map((f) => (
              <tr key={f.id}>
                <td>
                  {f.name}
                  <span className="meta">
                    {f.type}
                    {f.emergency ? ', emergency department recorded' : ''}
                    {f.phone && (
                      <>
                        {', '}
                        <a href={`tel:${f.phone.replace(/[^\d+]/g, '')}`}>{f.phone}</a>
                      </>
                    )}
                  </span>
                </td>
                <td className="num">{fmtNum(f.km, 1)} km</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > shown && (
          <button type="button" className="btn ghost" onClick={() => setShown(shown + LIST_STEP)}>Show {Math.min(LIST_STEP, rows.length - shown)} more</button>
        )}
      </div>
      <p className="small muted">
        From OpenStreetMap ({src.data.source}), saved {fmtDate(src.data.fetchedAt)}. Distances are straight-line. Emergency
        care is shown only where OpenStreetMap records it, so most places say nothing about it: call before you go, and in an
        emergency call 108. Phone numbers come from OpenStreetMap and may be out of date.
      </p>
    </div>
  );
}

// ---------- Emergency SOS ----------
export function Sos() {
  const [contacts, setContacts] = useStored('sos.contacts', []);
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [link, setLink] = useState('');
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const [locError, setLocError] = useState('');
  const [copied, setCopied] = useState(false);

  function addContact(e) {
    e.preventDefault();
    if (!name.trim() || !number.trim()) return;
    setContacts([...contacts, { id: Date.now(), name: name.trim(), number: number.trim() }]);
    setName('');
    setNumber('');
  }

  function getLocation() {
    setLocError('');
    setCopied(false);
    if (!navigator.geolocation) {
      setLocError('This browser cannot read location. Type the village name in the message instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLink(`https://maps.google.com/?q=${latitude.toFixed(5)},${longitude.toFixed(5)}`);
      },
      () => setLocError('Location permission was denied or unavailable. Allow it in the browser settings and try again.'),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  async function shareLink() {
    try {
      await navigator.share({ title: 'My location', text: 'I need help. My location:', url: link });
    } catch {
      /* share sheet closed: nothing to do */
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setLocError('Could not copy. Select the link and copy it by hand.');
    }
  }

  return (
    <div className="stack tone-health">
      <div className="row">
        <a className="btn sos lg full-phone" href="tel:112"><Phone {...ICON_PROPS} /> Call 112</a>
        <a className="btn lg full-phone" href="tel:108"><Phone {...ICON_PROPS} /> Call 108 ambulance</a>
      </div>
      <p className="small muted">112 is the national emergency number. 108 is the ambulance number in Maharashtra and many other states.</p>

      <section className="panel stack">
        <h2>Share location</h2>
        <p>This app does not send SMS. Get the link, then send it yourself on WhatsApp or SMS.</p>
        <div className="row">
          <button className="btn" type="button" onClick={getLocation}>{link ? 'Update location' : 'Get my location'}</button>
          {link && canShare && <button className="btn" type="button" onClick={shareLink}>Share link</button>}
          {link && <button className="btn" type="button" onClick={copyLink}>{copied ? 'Copied' : 'Copy link'}</button>}
        </div>
        {link && <p><code style={{ wordBreak: 'break-all' }}>{link}</code></p>}
        {locError && <p className="error">{locError}</p>}
      </section>

      <section className="panel stack">
        <h2>Saved contacts</h2>
        {contacts.length === 0 && <p className="muted">No contacts saved. Add people who agreed to get your location.</p>}
        {contacts.length > 0 && (
          <ul className="list">
            {contacts.map((c) => (
              <li key={c.id} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{c.name} <span className="muted">{c.number}</span></span>
                <span className="row" style={{ gap: 8 }}>
                  <a className="btn" href={`tel:${c.number.replace(/\s+/g, '')}`}><Phone {...ICON_PROPS} /> Call</a>
                  <button className="btn ghost" type="button" onClick={() => setContacts(contacts.filter((x) => x.id !== c.id))}>Remove</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <form className="row" onSubmit={addContact}>
          <div className="field"><label htmlFor="cname">Name</label><input id="cname" type="text" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="field"><label htmlFor="cnum">Number</label><input id="cnum" type="text" value={number} onChange={(e) => setNumber(e.target.value)} /></div>
          <button className="btn" type="submit" disabled={!name.trim() || !number.trim()}>Add contact</button>
        </form>
        <p className="small muted">Save only people who agreed to receive your location. Contacts stay on this phone.</p>
      </section>
    </div>
  );
}

// ---------- ABHA and ABDM: what they are (not connected) ----------
export function Abha() {
  return (
    <div className="stack tone-health">
      <div className="grid-2">
        <section className="explain">
          <h2>ABHA: your health ID</h2>
          <p>
            ABHA is the Ayushman Bharat Health Account: a free 14-digit health ID number for every Indian. You make it
            with Aadhaar or a driving licence. Hospitals, labs and PHCs that join the system can attach your
            prescriptions and test reports to this number, so your records follow you instead of staying in paper files.
          </p>
        </section>
        <section className="explain">
          <h2>ABDM: the system behind it</h2>
          <p>
            ABDM is the Ayushman Bharat Digital Mission, run by the National Health Authority. It builds the health ID,
            the registries of doctors and facilities, and the rules for sharing records. Records are shared only when
            the person approves each request.
          </p>
        </section>
      </div>

      <section className="panel stack">
        <h2>Why it matters in a village</h2>
        <ul className="list">
          <li>A report from the PHC can be seen at the district hospital without carrying papers.</li>
          <li>Old test results are not lost when a file goes missing.</li>
          <li>The person decides who sees what, and for how long, and can withdraw permission.</li>
        </ul>
      </section>

      <section className="panel stack">
        <h2>How this app would use it (planned)</h2>
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li>The person links their ABHA number, with consent.</li>
          <li>A doctor or facility asks to see records. The person approves or refuses on the phone.</li>
          <li>Approved records are shown for the agreed time only.</li>
        </ol>
      </section>

      <p className="notice">
        Not connected yet. Linking needs registration on the ABDM sandbox. Nothing on this screen sends data. To make an
        ABHA number now, use the official site:{' '}
        <a href="https://abha.abdm.gov.in" target="_blank" rel="noreferrer">abha.abdm.gov.in <ExternalLink size={12} aria-hidden="true" /></a>
      </p>
    </div>
  );
}

// ---------- Village health trends (sample reports + local entries) ----------
const DISEASES = ['Fever', 'Diarrhoea', 'Cough', 'Vomiting', 'Rash'];

export function HealthTrends() {
  const [localReports, setLocalReports] = useStored('health.reports', []);
  const [villageId, setVillageId] = useVillage();
  const [disease, setDisease] = useState('Fever');
  const [count, setCount] = useState(1);
  const [formError, setFormError] = useState('');
  const [added, setAdded] = useState('');

  function addReport(e) {
    e.preventDefault();
    if (!Number.isInteger(count) || count < 1 || count > 500) {
      setFormError('Cases must be a whole number from 1 to 500. Nothing was added.');
      setAdded('');
      return;
    }
    setFormError('');
    setLocalReports([...localReports, { id: Date.now(), village: villageId, symptom: disease, count }]);
    setAdded(`Added ${count} ${disease.toLowerCase()} ${count === 1 ? 'case' : 'cases'} for ${villageById(villageId).name}.`);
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
        <p className="note">No unusual rise this week in any village.</p>
      ) : (
        spikes.map((s) => (
          <div key={`${s.village}-${s.disease}`} className="alert-line" role="alert">
            <TriangleAlert {...ICON_PROPS} />
            <div>
              <p className="strong">
                {s.disease} rising in {s.name} ({s.district} district): {s.last} people in the last 7 days.
              </p>
              <p className="small">
                Usually about {fmtNum(s.mean, 0)} a week. Not a confirmed outbreak; the PHC medical officer should check.
              </p>
            </div>
          </div>
        ))
      )}

      <p className="small muted">
        Checked {rows.length} village and disease pairs from sample weekly counts.{' '}
        {spikes.length > 0 && `The other ${rows.length - spikes.length} are within their usual range. `}
        A rise is flagged when this week is more than two standard deviations above the seven weeks before it and at least
        3 cases higher than usual.
      </p>

      <section className="panel stack">
        <h2>Report cases</h2>
        <form className="row" onSubmit={addReport}>
          <VillagePicker value={villageId} onChange={setVillageId} />
          <div className="field">
            <label htmlFor="symptom">Disease or symptom</label>
            <select id="symptom" value={disease} onChange={(e) => setDisease(e.target.value)}>
              {DISEASES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="count">Cases this week</label>
            <input id="count" type="number" min="1" value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </div>
          <button className="btn" type="submit">Add report</button>
        </form>
        {formError && <p className="error">{formError}</p>}
        {added && <p className="result-ok" aria-live="polite">{added}</p>}
        <p className="small muted">
          Reports stay on this device and count toward this week. Sample counts exist for {VILLAGES.map((v) => v.name).join(', ')}.
        </p>
      </section>
    </div>
  );
}
