import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Landmark } from 'lucide-react';
import { ALERT_EVENTS, VILLAGES } from '../data/seed.js';
import { useFacilities, TYPE_COLOR } from '../lib/facilities.js';
import { distanceKm, fmtNum } from '../lib/geo.js';
import { useStored, newRecordId } from '../lib/storage.js';
import { useVillage, villageById, VillagePicker } from '../components/Shell.jsx';
import MapView from '../components/MapView.jsx';
import { ICON_PROPS } from '../components/icons.js';
import { useLang, useT } from '../lib/i18n.js';

// ---------- Village map (real facilities; villages far from a hospital or PHC are marked) ----------
const GAP_KM = 15; // no hospital or PHC within this distance counts as a gap

export function VillageMap() {
  const t = useT();
  const { lang } = useLang();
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
      ...near.map((f) => ({ id: f.id, lat: f.lat, lon: f.lon, color: TYPE_COLOR[f.type], radius: 5, label: `${f.name}, ${t(f.type === 'Hospital' ? 'vlg.hospital' : 'vlg.phc')}` })),
      ...villages.map((v) => ({
        id: v.id,
        lat: v.lat,
        lon: v.lon,
        color: v.gap ? '#c62828' : '#17191a',
        fill: '#ffffff',
        radius: v.id === villageId ? 10 : 8,
        label: t('vlg.marker', { village: v.name, km: fmtNum(v.nearest, 1), gap: v.gap ? t('vlg.gap') : '' }),
      })),
    ],
    [care, villageId, lang] // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (src.status === 'loading') return <p className="muted">{t('vlg.loading')}</p>;
  if (src.status === 'error') return <div className="panel stack"><p className="error" role="alert">{t('vlg.failed')}</p><button type="button" className="btn" onClick={src.retry}>{t('health.retry')}</button></div>;
  const mine = villages.find((v) => v.id === villageId);

  return (
    <div className="stack tone-village">
      <div className="row"><VillagePicker value={villageId} onChange={setVillageId} label={t('vlg.village')} /></div>
      <div className="stats">
        <div className="stat"><div className="value tone num">{fmtNum(mine.nearest, 1)} km</div><span className="label small muted">{t('vlg.nearestLabel', { village: village.name })}</span></div>
        <div className="stat"><div className="value num">{t('vlg.count', { n: gaps.length, total: villages.length })}</div><span className="label small muted">{t('vlg.noneWithin', { km: GAP_KM })}</span></div>
      </div>
      <MapView points={points} frame={VILLAGES} focus={village} label={t('vlg.mapLabel')} />
      <div className="legend">
        <span><i style={{ background: TYPE_COLOR.Hospital }} /> {t('vlg.hospital')}</span>
        <span><i style={{ background: TYPE_COLOR.PHC }} /> {t('vlg.phc')}</span>
        <span><i style={{ background: '#fff', border: '2px solid #17191a' }} /> {t('vlg.village')}</span>
        <span><i style={{ background: '#fff', border: '2px solid #c62828' }} /> {t('vlg.gapVillage', { km: GAP_KM })}</span>
      </div>
      <p className="small muted">
        {gaps.length === 0 ? t('vlg.noGaps') : t('vlg.gaps', { villages: gaps.map((g) => `${g.name} (${fmtNum(g.nearest, 0)} km)`).join(', ') })}{' '}
        {t('vlg.source', { date: new Date(src.data.fetchedAt).toLocaleDateString(`${lang}-IN`) })}
      </p>
    </div>
  );
}

// ---------- Alerts (preferences + sample events) ----------
const ALERT_TYPES = [
  { code: 'weather' },
  { code: 'prices' },
  { code: 'deadlines' },
];

export function Alerts() {
  const t = useT();
  const [villageId, setVillageId] = useVillage();
  const [prefs, setPrefs] = useStored('alerts.prefs', { weather: true, prices: true, deadlines: false });

  const feed = ALERT_EVENTS.filter((e) => prefs[e.type] && e.village === villageId);

  return (
    <div className="stack tone-village">
      <div className="row"><VillagePicker value={villageId} onChange={setVillageId} label={t('vlg.village')} /></div>

      <section className="panel stack">
        <h2>{t('alerts.show')}</h2>
        {ALERT_TYPES.map((type) => (
          <label key={type.code} className="check">
            <input type="checkbox" checked={!!prefs[type.code]} onChange={(e) => setPrefs({ ...prefs, [type.code]: e.target.checked })} />
            {t(`alerts.${type.code}`)}
          </label>
        ))}
      </section>

      <div className="panel">
        {feed.length === 0 && <p className="muted">{t('alerts.empty')}</p>}
        {feed.length > 0 && <ul className="list">{feed.map((e) => <li key={e.id}>{t(`alerts.${e.id}`)}</li>)}</ul>}
        <p className="small muted" style={{ marginTop: 12 }}>
          {t('alerts.sample')}
        </p>
      </div>
    </div>
  );
}

// ---------- Dues ledger: to get, to give, loan ----------
const KINDS = [
  { code: 'get', Icon: ArrowDownLeft, cls: 'result-ok' },
  { code: 'give', Icon: ArrowUpRight, cls: 'result-bad' },
  { code: 'loan', Icon: Landmark, cls: 'result-warn' },
];
const kindOf = (code) => KINDS.find((k) => k.code === code) || KINDS[0];

// Entries saved before the three-type change used longer names.
const OLD_KIND = { 'Buyer payment': 'get', 'Benefit payment': 'get', 'Loan instalment': 'loan' };

export function DuesLedger() {
  const t = useT();
  const { lang } = useLang();
  const fmtMoney = (n) => new Intl.NumberFormat(`${lang}-IN`, { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);
  const cents = (n) => Math.round(n * 100) / 100;
  const date = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(`${lang}-IN`, { day: 'numeric', month: 'short', year: 'numeric' });
  const [stored, setItems] = useStored('dues.items', []);
  const items = stored.map((i) => (OLD_KIND[i.kind] ? { ...i, kind: OLD_KIND[i.kind] } : i));
  const [kind, setKind] = useState('get');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState('');
  const [partial, setPartial] = useState({});
  const [payNote, setPayNote] = useState('');
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

  function add(e) {
    e.preventDefault();
    const amt = Number(amount);
    if (!name.trim() || !Number.isFinite(amt) || !(amt > 0)) return;
    if (!setItems((current) => [...current, { id: newRecordId(), name: name.trim(), kind, amount: amt, paid: 0, due }])) return;
    setName(''); setAmount(''); setDue('');
  }

  function pay(id) {
    const amt = Number(partial[id]);
    if (!Number.isFinite(amt) || !(amt > 0)) return;
    let payment;
    if (!setItems((current) => current.map((item) => {
      if (item.id !== id) return item;
      const left = Math.max(0, cents(item.amount - item.paid));
      const recorded = Math.min(amt, left);
      payment = { item, left, recorded };
      return { ...item, paid: cents(item.paid + recorded) };
    })) || !payment) return;
    const { item, left, recorded } = payment;
    setPartial({ ...partial, [id]: '' });
    const verb = t((OLD_KIND[item.kind] || item.kind) === 'get' ? 'ledger.received' : 'ledger.paid');
    setPayNote(
      amt > left
        ? t('ledger.extraNote', { recorded: fmtNum(recorded, 2), verb, name: item.name, extra: fmtNum(amt - left, 2) })
        : t('ledger.payNote', { recorded: fmtNum(recorded, 2), verb, name: item.name, left: fmtNum(left - recorded, 2) })
    );
  }

  const remaining = (i) => cents(i.amount - i.paid);
  const total = (code) => items.filter((i) => i.kind === code).reduce((s, i) => s + remaining(i), 0);
  const late = items.filter((i) => remaining(i) > 0 && i.due && i.due < today);

  return (
    <div className="stack tone-village">
      <div className="stats">
        <div className="stat"><div className="value num result-ok">{fmtMoney(total('get'))}</div><span className="label small muted">{t('ledger.get')}</span></div>
        <div className="stat"><div className="value num result-bad">{fmtMoney(total('give'))}</div><span className="label small muted">{t('ledger.give')}</span></div>
        <div className="stat"><div className="value num result-warn">{fmtMoney(total('loan'))}</div><span className="label small muted">{t('ledger.loanLeft')}</span></div>
        <div className="stat"><div className="value num">{late.length}</div><span className="label small muted">{t('ledger.lateCount')}</span></div>
      </div>

      <section className="panel stack">
        <h2>{t('ledger.addEntry')}</h2>
        <div className="segmented" role="group" aria-label={t('ledger.type')}>
          {KINDS.map((x) => (
            <button key={x.code} type="button" aria-pressed={kind === x.code} onClick={() => setKind(x.code)}>{t(`ledger.${x.code}`)}</button>
          ))}
        </div>
        <p className="small muted">{t(`ledger.${kind}Hint`)}</p>
        <form className="row" onSubmit={add}>
          <div className="field"><label htmlFor="dn">{t(kind === 'loan' ? 'ledger.lender' : 'ledger.name')}</label><input id="dn" type="text" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="field"><label htmlFor="da">{t('ledger.amount')}</label><input id="da" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div className="field"><label htmlFor="dd">{t('ledger.dueDate')}</label><input id="dd" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>
          <button className="btn primary" type="submit" disabled={!name.trim() || !(Number(amount) > 0)}>{t('ledger.add')}</button>
        </form>
      </section>

      {payNote && <p className="note" aria-live="polite">{payNote}</p>}
      {items.length === 0 && <p className="muted">{t('ledger.empty')}</p>}
      {items.length > 0 && (
        <div className="panel">
          <table className="table">
            <thead><tr><th>{t('ledger.entry')}</th><th className="num">{t('ledger.left')}</th><th>{t('ledger.recordPayment')}</th></tr></thead>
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
                      <span className="meta">{t('ledger.progress', { kind: t(`ledger.${i.kind}`), paid: fmtNum(i.paid, 2), amount: fmtNum(i.amount, 2), verb: t(i.kind === 'get' ? 'ledger.received' : 'ledger.paid') })}</span>
                      <span className="meta">
                        {i.due ? t('ledger.due', { date: date(i.due) }) : t('ledger.noDue')}
                        {isLate && <span className="result-bad"> {t('ledger.late')}</span>}
                      </span>
                    </td>
                    <td className="num strong">{fmtNum(remaining(i), 2)}</td>
                    <td>
                      {remaining(i) > 0 ? (
                        <form className="row" onSubmit={(e) => { e.preventDefault(); pay(i.id); }} style={{ flexWrap: 'nowrap' }}>
                          <input type="number" min="0.01" step="0.01" placeholder="₹" aria-label={t('ledger.paymentLabel', { verb: t(i.kind === 'get' ? 'ledger.received' : 'ledger.paid'), name: i.name })} value={partial[i.id] || ''} onChange={(e) => setPartial({ ...partial, [i.id]: e.target.value })} style={{ width: 90 }} />
                          <button className="btn" type="submit">{t(i.kind === 'get' ? 'ledger.received' : 'ledger.paid')}</button>
                        </form>
                      ) : (
                        <span className="result-ok">{t('ledger.settled')}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted">{t('ledger.hint')}</p>
    </div>
  );
}
