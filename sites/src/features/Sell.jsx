import { useMemo, useState } from 'react';
import { Calculator, ChevronRight } from 'lucide-react';
import { MARKET_LOCATIONS, marketKey } from '../data/seed.js';
import { distanceKm, fmtInr, fmtNum } from '../lib/geo.js';
import { useLiveMandi, pick, cropsIn, fmtArrival, fmtTime, median, parseArrival, commonDate } from '../lib/mandi.js';
import { useStored } from '../lib/storage.js';
import { useT, useLang } from '../lib/i18n.js';

// Common AGMARKNET crop names in Marathi and Hindi. Others are shown as the feed spells them.
const CROP_NAMES = {
  Onion: { mr: 'कांदा', hi: 'प्याज' },
  Tomato: { mr: 'टोमॅटो', hi: 'टमाटर' },
  Potato: { mr: 'बटाटा', hi: 'आलू' },
  Garlic: { mr: 'लसूण', hi: 'लहसुन' },
  Cabbage: { mr: 'कोबी', hi: 'पत्ता गोभी' },
  Cauliflower: { mr: 'फुलकोबी', hi: 'फूलगोभी' },
  Brinjal: { mr: 'वांगी', hi: 'बैंगन' },
  'Green Chilli': { mr: 'हिरवी मिरची', hi: 'हरी मिर्च' },
  Soyabean: { mr: 'सोयाबीन', hi: 'सोयाबीन' },
  Cotton: { mr: 'कापूस', hi: 'कपास' },
  Wheat: { mr: 'गहू', hi: 'गेहूं' },
  Maize: { mr: 'मका', hi: 'मक्का' },
  Banana: { mr: 'केळी', hi: 'केला' },
  Pomegranate: { mr: 'डाळिंब', hi: 'अनार' },
  Grapes: { mr: 'द्राक्षे', hi: 'अंगूर' },
};
const cropName = (c, lang) => CROP_NAMES[c]?.[lang] || c;
import { VillagePicker, useVillage, villageById } from '../components/Shell.jsx';
import { ICON_PROPS } from '../components/icons.js';

const STATE = 'Maharashtra'; // villages and mandi locations are in Maharashtra
const ROAD_FACTOR = 1.3; // road distance ≈ 1.3 × straight-line distance
const STRESS = 1.5; // sensitivity check: transport 50% dearer
const CLOSE_CALL = 0.03; // top two within 3%: day-to-day price noise is larger than that
const clamp = (v) => Math.max(0, Number(v) || 0);

// One row per mandi: median modal price of its reports on the latest date.
function byMandi(records) {
  const groups = new Map();
  for (const r of records) {
    const key = marketKey(r.market);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  return [...groups.entries()].map(([key, rs]) => {
    const latest = Math.max(...rs.map((r) => parseArrival(r.arrival_date).getTime()));
    const day = rs.filter((r) => parseArrival(r.arrival_date).getTime() === latest);
    return {
      key,
      name: day[0].market,
      district: day[0].district,
      price: median(day.map((r) => r.modal_price)),
      min: Math.min(...day.map((r) => r.min_price)),
      max: Math.max(...day.map((r) => r.max_price)),
      reported: fmtArrival(day[0].arrival_date),
      loc: MARKET_LOCATIONS[key] || null,
    };
  });
}

export default function SellCrop() {
  const t = useT();
  const { lang } = useLang();
  const live = useLiveMandi(STATE);
  const [crop, setCrop] = useStored('mandi.crop', 'Onion');
  const [villageId, setVillageId] = useVillage();
  const [quintals, setQuintals] = useStored('profit.quintals', 10);
  const [rate, setRate] = useStored('profit.rate', 2);
  const [feePct, setFeePct] = useStored('profit.fee', 1.5);
  const [quotes, setQuotes] = useStored('sell.quotes', {});
  const [deductPerQ, setDeductPerQ] = useStored('sell.deduct', 0);
  const [selected, setSelected] = useState(null);
  const [calcOpen, setCalcOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const cropLabel = (c) => cropName(c, lang);
  const village = villageById(villageId);
  const q = clamp(quintals);
  const r = clamp(rate);
  const f = Math.min(100, clamp(feePct));
  const dq = clamp(deductPerQ);

  const { good, suspect } = pick(live, crop);
  const mandis = useMemo(() => byMandi(good), [live, crop]); // eslint-disable-line react-hooks/exhaustive-deps

  const cost = (m, stress = 1) => {
    const km = distanceKm(village, m.loc) * ROAD_FACTOR;
    const quote = quotes[m.key];
    const transport = quote != null && quote !== '' ? Number(quote) : q * r * km * stress;
    const gross = q * m.price;
    const fee = gross * (f / 100);
    const deduct = q * dq;
    return { km, transport, gross, fee, deduct, net: gross - fee - transport - deduct, quoted: quote != null && quote !== '' };
  };
  const ranked = mandis.filter((m) => m.loc).map((m) => ({ ...m, ...cost(m) })).sort((a, b) => b.net - a.net);
  const unranked = mandis.filter((m) => !m.loc);
  const best = ranked[0];
  const stressedBest = ranked.length > 1 ? [...ranked].sort((a, b) => cost(b, STRESS).net - cost(a, STRESS).net)[0] : best;
  const shown = ranked.find((m) => m.key === selected) || best;

  const crops = cropsIn(live);
  const date = live.status === 'live' ? commonDate(good.length ? good : live.data.records) : null;
  const setQuote = (key, v) => {
    const next = { ...quotes };
    if (v === '' || v == null) delete next[key];
    else next[key] = Math.max(0, Number(v));
    setQuotes(next);
  };

  // ---------- Source line ----------
  let source = null;
  if (live.status === 'loading') source = <p className="muted">{t('sell.loading')}</p>;
  else if (live.status === 'empty') source = <p className="notice">{t('sell.empty', { state: STATE })}</p>;
  else if (live.status !== 'live') source = <div className="stack"><p className="error" role="alert">{t('sell.failed', { msg: live.message || live.data?.message || 'no data' })}</p><button className="btn" type="button" onClick={live.retry}>{t('health.retry')}</button></div>;
  else if (typeof navigator !== 'undefined' && !navigator.onLine) source = <p className="notice">{t('sell.offline', { date: date ? fmtArrival(date) : '' })}</p>;
  else if (live.cached) source = <p className="notice">{t('sell.cached', { date: date ? fmtArrival(date) : '', time: fmtTime(live.data.fetchedAt) })}</p>;
  else if (live.stale) source = <p className="notice">{t('sell.stale', { state: STATE, date: date ? fmtArrival(date) : '' })}</p>;
  else source = <p className="note">{t('sell.live', { date: date ? fmtArrival(date) : '', time: fmtTime(live.data.fetchedAt) })}</p>;

  return (
    <div className="stack tone-agri">
      <div className="row">
        <div className="field">
          <label htmlFor="s-crop">{t('sell.crop')}</label>
          <select id="s-crop" value={crop} onChange={(e) => { setCrop(e.target.value); setSelected(null); }}>
            {!crops.some((c) => c.name === crop) && <option value={crop}>{cropLabel(crop)}</option>}
            {crops.map((c) => <option key={c.name} value={c.name}>{cropLabel(c.name)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="s-qty">{t('sell.qty')}</label>
          <input id="s-qty" type="number" min="0" value={quintals} onChange={(e) => setQuintals(e.target.value)} />
        </div>
        <VillagePicker id="s-village" value={villageId} onChange={setVillageId} label={t('sell.village')} />
      </div>

      {source}
      {live.data?.coverageLimited && <p className="notice">{t('sell.partial')}</p>}

      {live.status === 'live' && (
        <>
          {q === 0 ? (
            <p className="muted">{t('sell.enterQty')}</p>
          ) : !best ? (
            <div className="panel"><p>{t('sell.noLive', { crop: cropLabel(crop) })}</p></div>
          ) : (
            <>
              <section className="hero-result" aria-live="polite">
                <div className="kicker">{t('sell.hero')}</div>
                <div className="amount">{fmtInr(best.net)}</div>
                <div className="where">{t('sell.at', { mandi: best.name })}</div>
                <p className="small muted" style={{ marginTop: 4 }}>
                  {t('sell.heroSub', { q: fmtNum(q), price: fmtNum(best.price), date: best.reported, t: fmtNum(best.transport), f: fmtNum(best.fee) })}
                  {best.quoted ? ` ${t('sell.quoteUsed')}` : ''}
                </p>
                {ranked.length > 1 && (
                  <p className={`small ${stressedBest.key === best.key ? 'result-ok' : 'result-warn'}`} style={{ marginTop: 8 }}>
                    {stressedBest.key === best.key ? t('sell.sensKeep', { mandi: best.name }) : t('sell.sensChange', { other: stressedBest.name })}
                  </p>
                )}
                {ranked[1] && best.net > 0 && (best.net - ranked[1].net) / best.net < CLOSE_CALL && (
                  <p className="small result-warn" style={{ marginTop: 4 }}>
                    {t('sell.close', { other: ranked[1].name, d: fmtNum(best.net - ranked[1].net), pct: (((best.net - ranked[1].net) / best.net) * 100).toFixed(1) })}
                  </p>
                )}
              </section>

              {ranked.length > 1 && (
                <div className="panel stack">
                  <h2>{t('sell.others')}</h2>
                  <table className="table">
                    <caption className="sr-only">{t('sell.others')}</caption>
                    <tbody>
                      {ranked.slice(1, showAll ? undefined : 4).map((m) => (
                        <tr key={m.key} className={m.key === shown?.key ? 'top' : undefined}>
                          <td>
                            <button type="button" className="btn ghost" style={{ padding: 0, minHeight: 0, fontWeight: m.key === shown?.key ? 600 : 400, textAlign: 'left' }} onClick={() => { setSelected(m.key); setCalcOpen(true); }} aria-pressed={m.key === shown?.key}>
                              {m.name}
                            </button>
                            <span className="meta">{t('sell.price', { p: fmtNum(m.price) })}. {t('sell.road', { km: fmtNum(m.km, 0) })}{m.quoted ? `. ${t('sell.quoteUsed')}` : ''}</span>
                          </td>
                          <td className="num">
                            <span className="strong nowrap">{fmtInr(m.net)}</span>
                            <span className="meta result-bad nowrap">{t('sell.less', { d: fmtNum(best.net - m.net) })}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {ranked.length > 4 && (
                    <button type="button" className="btn ghost" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
                      {showAll ? t('sell.showFewer') : t('sell.showAll', { n: ranked.length - 1 })}
                    </button>
                  )}
                </div>
              )}

              <div className="panel stack">
                <h2>{t('sell.transport')}</h2>
                <div className="row">
                  <div className="field">
                    <label htmlFor="s-rate">{t('sell.perKm')}</label>
                    <input id="s-rate" type="number" min="0" step="0.5" value={rate} onChange={(e) => setRate(e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="s-fee">{t('sell.fee')}</label>
                    <input id="s-fee" type="number" min="0" max="100" step="0.1" value={feePct} onChange={(e) => setFeePct(e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="s-deduct">{t('sell.deduct')}</label>
                    <input id="s-deduct" type="number" min="0" step="5" value={deductPerQ} onChange={(e) => setDeductPerQ(e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="s-quote">{t('sell.quote')}: {shown.name}</label>
                    <input id="s-quote" type="number" min="0" value={quotes[shown.key] ?? ''} onChange={(e) => setQuote(shown.key, e.target.value)} />
                  </div>
                </div>
                <p className="small muted">{t('sell.deductHint')} {t('sell.quoteHint')}</p>
              </div>

              {shown && (
                <details className="explain" open={calcOpen} onToggle={(e) => setCalcOpen(e.currentTarget.open)}>
                  <summary>
                    <ChevronRight size={16} strokeWidth={1.75} className="chev" aria-hidden="true" />
                    <Calculator {...ICON_PROPS} /> {t('sell.how')}: {shown.name}
                  </summary>
                  <div className="calc">
                    <div>{t('sell.howSale')} <span className="eq">= {fmtNum(q)} × ₹{fmtNum(shown.price)}</span> = ₹{fmtNum(shown.gross)}</div>
                    <div>{t('sell.howFee')} <span className="eq">= {fmtNum(f, 1)}% × ₹{fmtNum(shown.gross)}</span> = ₹{fmtNum(shown.fee)}</div>
                    <div>
                      {t('sell.howTransport')}{' '}
                      <span className="eq">= {shown.quoted ? t('sell.quote') : `${fmtNum(q)} × ₹${fmtNum(r, 1)} × ${fmtNum(shown.km, 0)} km`}</span> = ₹{fmtNum(shown.transport)}
                    </div>
                    {shown.deduct > 0 && <div>{t('sell.howDeduct')} <span className="eq">= {fmtNum(q)} × ₹{fmtNum(dq)}</span> = ₹{fmtNum(shown.deduct)}</div>}
                    <div className="strong">{t('sell.howNet')} <span className="eq">= ₹{fmtNum(shown.gross)} − ₹{fmtNum(shown.fee)} − ₹{fmtNum(shown.transport)}{shown.deduct > 0 ? ` − ₹${fmtNum(shown.deduct)}` : ''}</span> = ₹{fmtNum(shown.net)}</div>
                  </div>
                  <p className="small muted" style={{ marginTop: 8 }}>{t('sell.howRoad')}</p>
                </details>
              )}
            </>
          )}

          {good.length > 0 && (
            <details className="explain">
              <summary>
                <ChevronRight size={16} strokeWidth={1.75} className="chev" aria-hidden="true" />
                {t('sell.all', { crop: cropLabel(crop), state: STATE, n: good.length })}
              </summary>
              <table className="table">
                <tbody>
                  {[...mandis].sort((a, b) => b.price - a.price).map((m) => (
                    <tr key={m.key}>
                      <td>
                        {m.name}
                        <span className="meta">{m.district}{m.loc ? '' : `, ${t('sell.notRanked')}`}</span>
                      </td>
                      <td className="num">
                        <span className="strong">₹{fmtNum(m.price)}</span>
                        <span className="meta nowrap">{t('sell.range', { min: fmtNum(m.min), max: fmtNum(m.max) })}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {suspect.length > 0 && <p className="small muted" style={{ marginTop: 8 }}>{t('sell.suspect', { n: suspect.length })}</p>}
            </details>
          )}
        </>
      )}
    </div>
  );
}
