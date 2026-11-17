import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Landmark } from 'lucide-react';
import { ALERT_EVENTS, VILLAGES } from '../data/seed.js';
import { useFacilities, TYPE_COLOR } from '../lib/facilities.js';
import { distanceKm, fmtDate, fmtInr, fmtNum } from '../lib/geo.js';
import { useStored } from '../lib/storage.js';
import { useVillage, villageById, VillagePicker } from '../components/Shell.jsx';
import MapView from '../components/MapView.jsx';
import { ICON_PROPS } from '../components/icons.js';

// ---------- Village map (real facilities; villages far from a hospital or PHC are marked) ----------
const GAP_KM = 15; // no hospital or PHC within this distance counts as a gap

export function VillageMap() {
  const [villageId, setVillageId] = useVillage();
  const village = villageById(villageId);
  const src = useFacilities();

  const care = useMemo(
    () => (src.status === 'ready' ? src.data.facilities.filter((f) => f.type === 'Hospital' || f.type === 'PHC') : []),
    [src]
  );
  const villages = VILLAGES.map((v) => {
    const nearest = care.length ? Math.min(...care.map((f) => distanceKm(v, f))) : Infinity;
    return { ...v, nearest, gap: nearest > GAP_KM };
  });
  const gaps = villages.filter((v) => v.gap);
  const near = care.filter((f) => VILLAGES.some((v) => distanceKm(v, f) <= GAP_KM));

  const points = useMemo(
    () => [
      ...near.map((f) => ({ id: f.id, lat: f.lat, lon: f.lon, color: TYPE_COLOR[f.type], radius: 5, label: `${f.name}, ${f.type}` })),
      ...villages.map((v) => ({
        id: v.id,
        lat: v.lat,
        lon: v.lon,
        color: v.gap ? '#c62828' : '#17191a',
        fill: '#ffffff',
        radius: v.id === villageId ? 10 : 8,
        label: `${v.name}: nearest hospital or PHC ${fmtNum(v.nearest, 1)} km${v.gap ? ' (gap)' : ''}`,
      })),
    ],
    [care, villageId] // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (src.status === 'loading') return <p className="muted">Loading facilities</p>;
  if (src.status === 'error') return <p className="error">Could not load the facility list ({src.message}).</p>;
  const mine = villages.find((v) => v.id === villageId);

  return (
    <div className="stack tone-village">
      <div className="row"><VillagePicker value={villageId} onChange={setVillageId} /></div>
      <div className="stats">
        <div className="stat"><div className="value tone num">{fmtNum(mine.nearest, 1)} km</div><span className="label small muted">{village.name} to the nearest hospital or PHC</span></div>
        <div className="stat"><div className="value num">{gaps.length} of {villages.length}</div><span className="label small muted">Villages with none within {GAP_KM} km</span></div>
      </div>
      <MapView points={points} frame={VILLAGES} focus={village} label="Map of hospitals, PHCs and villages" />
      <div className="legend">
        <span><i style={{ background: TYPE_COLOR.Hospital }} /> Hospital</span>
        <span><i style={{ background: TYPE_COLOR.PHC }} /> PHC</span>
        <span><i style={{ background: '#fff', border: '2px solid #17191a' }} /> Village</span>
        <span><i style={{ background: '#fff', border: '2px solid #c62828' }} /> Village with no hospital or PHC within {GAP_KM} km</span>
      </div>
      <p className="small muted">
        {gaps.length === 0 ? 'Every village in the list has a hospital or PHC within 15 km.' : `Gaps: ${gaps.map((g) => `${g.name} (${fmtNum(g.nearest, 0)} km)`).join(', ')}.`}{' '}
        Facilities from OpenStreetMap, saved {fmtDate(src.data.fetchedAt)}; OpenStreetMap can miss small centres.
      </p>
    </div>
  );
}

// ---------- Alerts (preferences + sample events) ----------
const ALERT_TYPES = [
  { code: 'weather', label: 'Weather' },
  { code: 'prices', label: 'Prices' },
  { code: 'deadlines', label: 'Scheme deadlines' },
];

export function Alerts() {
  const [villageId, setVillageId] = useVillage();
  const [prefs, setPrefs] = useStored('alerts.prefs', { weather: true, prices: true, deadlines: false });

  const feed = ALERT_EVENTS.filter((e) => prefs[e.type] && e.village === villageId);

  return (
    <div className="stack tone-village">
      <div className="row"><VillagePicker value={villageId} onChange={setVillageId} /></div>

      <section className="panel stack">
        <h2>Show alerts about</h2>
        {ALERT_TYPES.map((t) => (
          <label key={t.code} className="check">
            <input type="checkbox" checked={!!prefs[t.code]} onChange={(e) => setPrefs({ ...prefs, [t.code]: e.target.checked })} />
            {t.label}
          </label>
        ))}
      </section>

      <div className="panel">
        {feed.length === 0 && <p className="muted">No alerts for the types you chose.</p>}
        {feed.length > 0 && <ul className="list">{feed.map((e) => <li key={e.id}>{e.text}</li>)}</ul>}
        <p className="small muted" style={{ marginTop: 12 }}>
          A sample feed shown inside the app only. No notifications are sent to your phone, and nothing appears when the
          app is closed. Real alerts need a live data feed and push delivery, which are not built yet.
        </p>
      </div>
    </div>
  );
}

// ---------- Dues ledger: to get, to give, loan ----------
const KINDS = [
  { code: 'get', label: 'To get', hint: 'Someone owes you', paid: 'Received', Icon: ArrowDownLeft, cls: 'result-ok' },
  { code: 'give', label: 'To give', hint: 'You owe someone', paid: 'Paid', Icon: ArrowUpRight, cls: 'result-bad' },
  { code: 'loan', label: 'Loan', hint: 'A loan you are repaying', paid: 'Paid', Icon: Landmark, cls: 'result-warn' },
];
const kindOf = (code) => KINDS.find((k) => k.code === code) || KINDS[0];

// Entries saved before the three-type change used longer names.
const OLD_KIND = { 'Buyer payment': 'get', 'Benefit payment': 'get', 'Loan instalment': 'loan' };

export function DuesLedger() {
  const [stored, setItems] = useStored('dues.items', []);
  const items = stored.map((i) => (OLD_KIND[i.kind] ? { ...i, kind: OLD_KIND[i.kind] } : i));
  const [kind, setKind] = useState('get');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState('');
  const [partial, setPartial] = useState({});
  const [payNote, setPayNote] = useState('');
  const today = new Date().toISOString().slice(0, 10);

  function add(e) {
    e.preventDefault();
    const amt = Number(amount);
    if (!name.trim() || !(amt > 0)) return;
    setItems([...items, { id: Date.now(), name: name.trim(), kind, amount: amt, paid: 0, due }]);
    setName(''); setAmount(''); setDue('');
  }

  function pay(id) {
    const amt = Number(partial[id]);
    if (!(amt > 0)) return;
    const item = items.find((i) => i.id === id);
    const left = item.amount - item.paid;
    const recorded = Math.min(amt, left);
    setItems(items.map((i) => (i.id === id ? { ...i, paid: i.paid + recorded } : i)));
    setPartial({ ...partial, [id]: '' });
    const verb = kindOf(item.kind).paid.toLowerCase();
    setPayNote(
      amt > left
        ? `Recorded ₹${fmtNum(recorded)} ${verb} for ${item.name}. The extra ₹${fmtNum(amt - left)} was more than the amount left, so it was not recorded.`
        : `Recorded ₹${fmtNum(recorded)} ${verb} for ${item.name}. ₹${fmtNum(left - recorded)} left.`
    );
  }

  const remaining = (i) => i.amount - i.paid;
  const total = (code) => items.filter((i) => i.kind === code).reduce((s, i) => s + remaining(i), 0);
  const late = items.filter((i) => remaining(i) > 0 && i.due && i.due < today);
  const k = kindOf(kind);

  return (
    <div className="stack tone-village">
      <div className="stats">
        <div className="stat"><div className="value num result-ok">{fmtInr(total('get'))}</div><span className="label small muted">To get</span></div>
        <div className="stat"><div className="value num result-bad">{fmtInr(total('give'))}</div><span className="label small muted">To give</span></div>
        <div className="stat"><div className="value num result-warn">{fmtInr(total('loan'))}</div><span className="label small muted">Loan left</span></div>
        <div className="stat"><div className="value num">{late.length}</div><span className="label small muted">Past due date</span></div>
      </div>

      <section className="panel stack">
        <h2>Add an entry</h2>
        <div className="segmented" role="group" aria-label="Type">
          {KINDS.map((x) => (
            <button key={x.code} type="button" aria-pressed={kind === x.code} onClick={() => setKind(x.code)}>{x.label}</button>
          ))}
        </div>
        <p className="small muted">{k.hint}.</p>
        <form className="row" onSubmit={add}>
          <div className="field"><label htmlFor="dn">{kind === 'loan' ? 'Bank or lender' : 'Name'}</label><input id="dn" type="text" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="field"><label htmlFor="da">Amount, ₹</label><input id="da" type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div className="field"><label htmlFor="dd">Due date</label><input id="dd" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>
          <button className="btn primary" type="submit" disabled={!name.trim() || !(Number(amount) > 0)}>Add</button>
        </form>
      </section>

      {payNote && <p className="note" aria-live="polite">{payNote}</p>}
      {items.length === 0 && <p className="muted">No entries yet.</p>}
      {items.length > 0 && (
        <div className="panel">
          <table className="table">
            <thead><tr><th>Entry</th><th className="num">Left, ₹</th><th>Record payment</th></tr></thead>
            <tbody>
              {items.map((i) => {
                const kk = kindOf(i.kind);
                const isLate = remaining(i) > 0 && i.due && i.due < today;
                return (
                  <tr key={i.id}>
                    <td>
                      <span className="row" style={{ gap: 6, alignItems: 'center' }}>
                        <kk.Icon {...ICON_PROPS} className={kk.cls} />
                        {i.name}
                      </span>
                      <span className="meta">{kk.label}. ₹{fmtNum(i.paid)} of ₹{fmtNum(i.amount)} {kk.paid.toLowerCase()}.</span>
                      <span className="meta">
                        {i.due ? `Due ${fmtDate(i.due)}` : 'No due date'}
                        {isLate && <span className="result-bad"> Late</span>}
                      </span>
                    </td>
                    <td className="num strong">{fmtNum(remaining(i))}</td>
                    <td>
                      {remaining(i) > 0 ? (
                        <form className="row" onSubmit={(e) => { e.preventDefault(); pay(i.id); }} style={{ flexWrap: 'nowrap' }}>
                          <input type="number" min="1" aria-label={`Amount ${kk.paid.toLowerCase()} for ${i.name}`} value={partial[i.id] || ''} onChange={(e) => setPartial({ ...partial, [i.id]: e.target.value })} style={{ width: 90 }} />
                          <button className="btn" type="submit">{kk.paid}</button>
                        </form>
                      ) : (
                        <span className="result-ok">Settled</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted">Entries stay in this browser. Late means the due date is before today.</p>
    </div>
  );
}
