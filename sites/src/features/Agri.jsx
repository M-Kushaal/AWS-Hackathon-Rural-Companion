import { useEffect, useMemo, useRef, useState } from 'react';
import { postJSON } from '../lib/api.js';
import {
  Sun, Moon, CloudSun, CloudMoon, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudLightning,
  MapPin, Calculator, ChevronRight,
} from 'lucide-react';
import { ONION_HISTORY, ONION_HISTORY_IS_SAMPLE } from '../data/seed.js';
import { fmtDate, fmtNum } from '../lib/geo.js';
import { readStored, writeStored, useStored } from '../lib/storage.js';
import { VillagePicker, useVillage, villageById } from '../components/Shell.jsx';
import { useLiveMandi, pick, commonDate, fmtArrival, median as medianOf } from '../lib/mandi.js';
import { VILLAGES } from '../data/seed.js';
import { ICON_PROPS } from '../components/icons.js';
import { useLang, useT } from '../lib/i18n.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HEAVY_RAIN_MM = 64.5; // IMD: 64.5 mm or more in 24 hours is heavy rain
const ARCHIVE_LAG_DAYS = 6; // archive data lags real time by a few days

const isoDay = (date) => date.toISOString().slice(0, 10);

// ---------- Weather (live, Open-Meteo, no key) ----------

// WMO weather codes to a label, an icon and a colour.
function sky(code, isDay = true) {
  if (code === 0) return { label: 'Clear', Icon: isDay ? Sun : Moon, color: isDay ? 'var(--sun)' : 'var(--cloud)' };
  if (code <= 2) return { label: 'Partly cloudy', Icon: isDay ? CloudSun : CloudMoon, color: 'var(--sun)' };
  if (code === 3) return { label: 'Cloudy', Icon: Cloud, color: 'var(--cloud)' };
  if (code === 45 || code === 48) return { label: 'Fog', Icon: CloudFog, color: 'var(--cloud)' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', Icon: CloudDrizzle, color: 'var(--rain)' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Rain', Icon: CloudRain, color: 'var(--rain)' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Snow', Icon: CloudSnow, color: 'var(--cloud)' };
  if (code >= 95) return { label: 'Thunderstorm', Icon: CloudLightning, color: 'var(--rain)' };
  return { label: 'Weather', Icon: Cloud, color: 'var(--cloud)' };
}

const METRICS = {
  temp: { label: 'Temperature', key: 'temperature_2m', unit: '°', color: 'var(--sun)' },
  rain: { label: 'Rain chance', key: 'precipitation_probability', unit: '%', color: 'var(--rain)' },
  wind: { label: 'Wind', key: 'wind_speed_10m', unit: '', color: 'var(--tone-voice)' },
};

function useForecast(village, revision) {
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    const ctrl = new AbortController();
    setState({ status: 'loading' });
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${village.lat}&longitude=${village.lon}` +
      '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day' +
      '&hourly=temperature_2m,precipitation_probability,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum' +
      '&timezone=Asia%2FKolkata&forecast_days=7';
    fetch(url, { signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(15_000)]) })
      .then((r) => {
        if (!r.ok) throw new Error(`Forecast request failed (${r.status})`);
        return r.json();
      })
      .then((d) => {
        const fields = {
          hourly: ['temperature_2m', 'precipitation_probability', 'wind_speed_10m'],
          daily: ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max', 'precipitation_sum'],
        };
        if (!d.current || typeof d.current.time !== 'string' ||
            !['temperature_2m', 'relative_humidity_2m', 'weather_code', 'wind_speed_10m', 'is_day'].every((key) => Number.isFinite(d.current[key])) ||
            !Object.entries(fields).every(([group, keys]) => Array.isArray(d[group]?.time) && d[group].time.length > 0 &&
              d[group].time.every((time) => typeof time === 'string' && Number.isFinite(new Date(time).getTime())) &&
              keys.every((key) => Array.isArray(d[group][key]) && d[group][key].length === d[group].time.length && d[group][key].every(Number.isFinite)))) {
          throw new Error('Forecast data is incomplete');
        }
        setState({ status: 'ready', d });
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) setState({ status: 'error', message: err.message });
      });
    return () => ctrl.abort();
  }, [village.lat, village.lon, revision]);
  return state;
}

// Hourly values for the chart: the next 24 hours for today, or 00:00 to 23:00 for another day.
function hoursFor(d, dayIndex, metric) {
  const times = d.hourly.time;
  const values = d.hourly[METRICS[metric].key];
  let start;
  if (dayIndex === 0) {
    const nowHour = d.current.time.slice(0, 13);
    start = Math.max(0, times.findIndex((t) => t.slice(0, 13) === nowHour));
  } else {
    start = times.findIndex((t) => t.startsWith(d.daily.time[dayIndex]));
  }
  return times.slice(start, start + 24).map((t, i) => ({ t, v: values[start + i] ?? 0 }));
}

// Drawn at its real pixel width, so labels keep their size instead of stretching.
function useWidth(ref, fallback = 800) {
  const [w, setW] = useState(fallback);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

function Chart({ points, metric }) {
  const t = useT();
  const { lang } = useLang();
  const boxRef = useRef(null);
  const W = useWidth(boxRef);
  const H = 150, top = 28, bottom = 26;
  const step = W < 480 ? 6 : 3; // fewer labels on a phone
  const vals = points.map((p) => p.v);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || 1;
  const x = (i) => (i / Math.max(points.length - 1, 1)) * W;
  const y = (v) => top + (1 - (v - min) / span) * (H - top - bottom);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = `${line} L${W},${H - bottom} L0,${H - bottom} Z`;
  const color = METRICS[metric].color;
  const unit = METRICS[metric].unit;
  return (
    <div ref={boxRef}>
    <svg className="wx-chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('wx.byHour', { metric: t(`wx.${metric}`) })}>
      <path d={area} fill={color} opacity="0.18" />
      <path d={line} fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      {points.map((p, i) =>
        i % step === 0 ? (
          <g key={p.t}>
            <text x={Math.min(Math.max(x(i), 14), W - 14)} y={y(p.v) - 8} textAnchor="middle">{Math.round(p.v)}{unit}</text>
            <text x={Math.min(Math.max(x(i), 20), W - 20)} y={H - 6} textAnchor="middle">
              {new Date(p.t).toLocaleTimeString(`${lang}-IN`, { hour: 'numeric' })}
            </text>
          </g>
        ) : null
      )}
    </svg>
    </div>
  );
}

export function Weather() {
  const t = useT();
  const { lang } = useLang();
  const [villageId, setVillageId] = useVillage();
  const village = villageById(villageId);
  const [revision, setRevision] = useState(0);
  const fc = useForecast(village, revision);
  const [day, setDay] = useState(0);
  const [metric, setMetric] = useState('temp');

  if (fc.status === 'loading') return <p className="muted" role="status">{t('wx.loading', { village: village.name })}</p>;
  if (fc.status === 'error') {
    return <div className="stack"><VillagePicker value={villageId} onChange={setVillageId} /><p className="error" role="alert">{t('wx.failed')}</p><button className="btn" onClick={() => setRevision((n) => n + 1)}>{t('wx.retry')}</button></div>;
  }

  const d = fc.d;
  const now = sky(d.current.weather_code, d.current.is_day === 1);
  const NowIcon = now.Icon;
  const nowIdx = Math.max(0, d.hourly.time.findIndex((t) => t.slice(0, 13) === d.current.time.slice(0, 13)));
  const rainNow = d.hourly.precipitation_probability[nowIdx];
  const points = hoursFor(d, day, metric);
  const heavyDays = d.daily.time.filter((_, i) => d.daily.precipitation_sum[i] >= HEAVY_RAIN_MM);
  const nowDate = new Date(d.current.time);
  const todayLabel = t('wx.today');
  const heavyLabel = t('wx.heavy');
  const translateDay = (date, condition, index) => t('wx.highLow', {
    day: new Date(date).toLocaleDateString(`${lang}-IN`, { weekday: 'long' }), sky: t(`sky.${condition.label}`),
    high: Math.round(d.daily.temperature_2m_max[index]), low: Math.round(d.daily.temperature_2m_min[index]),
  });

  return (
    <div className="stack">
      <section className="wx" aria-label={t('wx.for', { village: village.name })}>
        <div className="row" style={{ alignItems: 'center', marginBottom: 12 }}>
          <MapPin {...ICON_PROPS} />
          <span className="strong">{village.name}, {village.district}</span>
          <label htmlFor="wx-village" className="sr-only">{t('wx.area')}</label>
          <select id="wx-village" value={villageId} onChange={(e) => { setVillageId(e.target.value); setDay(0); }} style={{ minHeight: 30 }}>
            {VILLAGES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </div>

        <div className="wx-top">
          <div className="wx-now">
            <NowIcon size={56} strokeWidth={1.5} color={now.color} aria-hidden="true" />
            <span className="wx-temp">{Math.round(d.current.temperature_2m)}</span>
            <span className="wx-unit">°C</span>
            <div className="wx-facts">
              <div>{t('wx.rain')}: <span className="num">{rainNow ?? 0}%</span></div>
              <div>{t('wx.humidity')}: <span className="num">{d.current.relative_humidity_2m}%</span></div>
              <div>{t('wx.wind')}: <span className="num">{Math.round(d.current.wind_speed_10m)} km/h</span></div>
            </div>
          </div>
          <div className="wx-side">
            <div className="big">{t('wx.title')}</div>
            <div className="muted">
              {nowDate.toLocaleDateString(`${lang}-IN`, { weekday: 'long' })},{' '}
              {nowDate.toLocaleTimeString(`${lang}-IN`, { hour: 'numeric', minute: '2-digit' })}
            </div>
            <div className="muted">{t(`sky.${now.label}`)}</div>
          </div>
        </div>

        <div className="wx-tabs" role="group" aria-label={t('wx.chart')}>
          {Object.entries(METRICS).map(([k, m]) => (
            <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)}>{t(`wx.${k}`)}</button>
          ))}
        </div>
        <p className="small muted">
          {day === 0 ? t('wx.next') : new Date(d.daily.time[day]).toLocaleDateString(`${lang}-IN`, { weekday: 'long', day: 'numeric', month: 'short' })}
          {metric === 'wind' ? ', km/h' : ''}
        </p>
        <Chart points={points} metric={metric} />

        <div className="wx-days">
          {d.daily.time.map((t, i) => {
            const s = sky(d.daily.weather_code[i]);
            const Icon = s.Icon;
            const heavy = d.daily.precipitation_sum[i] >= HEAVY_RAIN_MM;
            return (
              <button key={t} type="button" className="wx-day" aria-pressed={day === i} onClick={() => setDay(i)} aria-label={translateDay(t, s, i)}>
                <span>{i === 0 ? todayLabel : new Date(t).toLocaleDateString(`${lang}-IN`, { weekday: 'short' })}</span>
                <Icon size={28} strokeWidth={1.5} color={s.color} aria-hidden="true" />
                <span className="num"><span className="hi">{Math.round(d.daily.temperature_2m_max[i])}°</span> <span className="lo">{Math.round(d.daily.temperature_2m_min[i])}°</span></span>
                {heavy && <span className="small result-bad">{heavyLabel}</span>}
              </button>
            );
          })}
        </div>
      </section>

      <p className="small muted">
        {t('wx.source', { village: village.name })}{' '}
        {heavyDays.length
          ? t('wx.heavyDates', { dates: heavyDays.map((date) => new Date(date).toLocaleDateString(`${lang}-IN`, { day: 'numeric', month: 'short' })).join(', ') })
          : t('wx.noHeavy')}
      </p>
    </div>
  );
}

// ---------- Price outlook ----------
// Method: for each past year, take the change from this month to the target month.
// The median change is applied to the starting price. The range is the lowest and highest past change.
function outlookFor(monthsAhead, liveStart) {
  const last = ONION_HISTORY[ONION_HISTORY.length - 1];
  const curYear = last.year;
  const curMonth = last.month;
  const price = (y, m) => ONION_HISTORY.find((p) => p.year === y && p.month === m)?.price;

  const targetAbs = curMonth + monthsAhead;
  const targetYear = curYear + Math.floor(targetAbs / 12);
  const targetMonth = targetAbs % 12;

  const past = [];
  for (let y = ONION_HISTORY[0].year; y < curYear; y++) {
    const from = price(y, curMonth);
    const to = price(y + Math.floor(targetAbs / 12), targetMonth);
    if (from && to) past.push({ year: y, from, to, change: to / from - 1 });
  }
  if (past.length === 0) return null;

  const changes = past.map((p) => p.change).sort((a, b) => a - b);
  const mid = Math.floor(changes.length / 2);
  const median = changes.length % 2 ? changes[mid] : (changes[mid - 1] + changes[mid]) / 2;
  const start = liveStart ? liveStart.price : last.price;
  return {
    start,
    startIsLive: Boolean(liveStart),
    startLabel: liveStart
      ? `today's live median of ${liveStart.reports} onion reports in Maharashtra, ${liveStart.date}`
      : `sample price for ${MONTHS[curMonth]} ${curYear}`,
    fromMonth: MONTHS[curMonth],
    toMonth: MONTHS[targetMonth],
    fromYear: curYear,
    toYear: targetYear,
    targetLabel: `${MONTHS[targetMonth]} ${targetYear}`,
    expected: start * (1 + median),
    lowChange: changes[0],
    highChange: changes[changes.length - 1],
    low: start * (1 + changes[0]),
    high: start * (1 + changes[changes.length - 1]),
    median,
    past,
  };
}

// Local climate context: last 30 days against the same 30 days in earlier years (real data).
function useClimate(village) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const endDate = new Date(Date.now() - ARCHIVE_LAG_DAYS * 86400000);
    const end = isoDay(endDate);
    const cacheKey = `climate.v2.${village.id}.${end}`;
    const cached = readStored(cacheKey, null);
    if (cached && cached.end === end && cached.years >= 1 && ['years', 'rainNow', 'rainAvg', 'tempNow', 'tempAvg'].every((key) => Number.isFinite(cached[key]))) {
      setResult(cached);
      setError('');
      return;
    }
    const ctrl = new AbortController();
    setResult(null);
    setError('');
    const url =
      `https://archive-api.open-meteo.com/v1/archive?latitude=${village.lat}&longitude=${village.lon}` +
      `&start_date=2016-01-01&end_date=${end}&daily=precipitation_sum,temperature_2m_mean&timezone=Asia/Kolkata`;
    fetch(url, { signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(15_000)]) })
      .then((r) => {
        if (!r.ok) throw new Error(`Archive request failed (${r.status})`);
        return r.json();
      })
      .then((d) => {
        const dates = d.daily.time;
        const rain = d.daily.precipitation_sum;
        const temp = d.daily.temperature_2m_mean;
        const sumWindow = (endDay) => {
          let r = 0, t = 0, n = 0;
          for (let k = 0; k < 30; k++) {
            const day = isoDay(new Date(Date.UTC(endDay.getUTCFullYear(), endDay.getUTCMonth(), endDay.getUTCDate() - k)));
            const i = dates.indexOf(day);
            if (i >= 0 && Number.isFinite(rain[i]) && Number.isFinite(temp[i])) {
              r += rain[i];
              t += temp[i];
              n++;
            }
          }
          return n === 30 ? { rain: r, temp: t / n } : null;
        };
        const now = sumWindow(new Date(end + 'T00:00:00Z'));
        const pastWindows = [];
        for (let y = 2016; y < endDate.getUTCFullYear(); y++) {
          const w = sumWindow(new Date(Date.UTC(y, endDate.getUTCMonth(), endDate.getUTCDate())));
          if (w) pastWindows.push(w);
        }
        if (!now || pastWindows.length === 0) throw new Error('Not enough archive data for this village');
        const value = {
          end,
          years: pastWindows.length,
          rainNow: now.rain,
          rainAvg: pastWindows.reduce((s, w) => s + w.rain, 0) / pastWindows.length,
          tempNow: now.temp,
          tempAvg: pastWindows.reduce((s, w) => s + w.temp, 0) / pastWindows.length,
        };
        writeStored(cacheKey, value);
        setResult(value);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => ctrl.abort();
  }, [village.id, village.lat, village.lon]);
  return { result, error };
}

export function PriceOutlook() {
  const t = useT();
  const { lang } = useLang();
  const [villageId, setVillageId] = useVillage();
  const village = villageById(villageId);
  const [monthsAhead, setMonthsAhead] = useStored('outlook.months', 3);
  const live = useLiveMandi('Maharashtra');
  const liveStart = useMemo(() => {
    const { good } = pick(live, 'Onion');
    if (!good.length) return null;
    return { price: medianOf(good.map((r) => r.modal_price)), reports: good.length, date: fmtArrival(commonDate(good)) };
  }, [live]);
  const o = useMemo(() => outlookFor(monthsAhead, liveStart), [monthsAhead, liveStart]);
  const climate = useClimate(village);

  const pct = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`;
  const month = (value) => new Date(2000, MONTHS.indexOf(value), 1).toLocaleDateString(`${lang}-IN`, { month: 'short' });
  const source = o && (liveStart
    ? t('out.liveSource', { n: liveStart.reports, date: liveStart.date })
    : t('out.sampleSource', { date: `${month(o.fromMonth)} ${o.fromYear}` }));

  return (
    <div className="stack tone-agri">
      <div className="row">
        <VillagePicker value={villageId} onChange={setVillageId} label={t('out.village')} />
        <div className="field">
          <label htmlFor="ahead">{t('out.sellIn')}</label>
          <select id="ahead" value={monthsAhead} onChange={(e) => setMonthsAhead(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6].map((m) => <option key={m} value={m}>{t('out.months', { n: m })}</option>)}
          </select>
        </div>
      </div>

      {/* No estimate is shown from invented history: a number here would be read as a forecast. */}
      {ONION_HISTORY_IS_SAMPLE ? (
        <section className="panel stack">
          <h2>{t('out.noEstimate')}</h2>
          <p>
            {t('out.historyRequired')}
          </p>
          <p className="small muted">
            {t('out.historySetup')}
          </p>
        </section>
      ) : (
        o && (
          <div className="stats">
            <div className="stat"><div className="value tone num">₹{fmtNum(o.expected)}</div><span className="label small muted">{t('out.estimate', { date: `${month(o.toMonth)} ${o.toYear}` })}</span></div>
            <div className="stat"><div className="value num">₹{fmtNum(o.low)} – ₹{fmtNum(o.high)}</div><span className="label small muted">{t('out.range')}</span></div>
            <div className="stat"><div className="value num">₹{fmtNum(o.start)}</div><span className="label small muted">{t('out.start')}</span></div>
          </div>
        )
      )}

      {o && (
        <>
          <details className="explain">
            <summary>
              <ChevronRight size={16} strokeWidth={1.75} className="chev" aria-hidden="true" />
              <Calculator {...ICON_PROPS} /> {t(ONION_HISTORY_IS_SAMPLE ? 'out.howExample' : 'out.how')}
            </summary>
            <ol>
              <li>{t('out.stepStart', { price: fmtNum(o.start), source })}</li>
              <li>{t('out.stepPast', { from: month(o.fromMonth), to: month(o.toMonth), n: monthsAhead })}</li>
              <li>{t('out.stepMedian', { median: pct(o.median), low: pct(o.lowChange), high: pct(o.highChange) })}</li>
              <li>
                {t('out.stepEstimate', { start: fmtNum(o.start), sign: o.median >= 0 ? '+' : '−', percent: Math.abs(o.median * 100).toFixed(1), expected: fmtNum(o.expected) })}
              </li>
              <li>{t('out.stepWeather')}</li>
            </ol>
            <table className="table" style={{ marginTop: 12 }}>
              <caption className="sr-only">{t('out.table')}</caption>
              <thead>
                <tr>
                  <th>{t('out.pastYear')}</th>
                  <th className="num">{month(o.fromMonth)}, ₹</th>
                  <th className="num">{month(o.toMonth)}, ₹</th>
                  <th className="num">{t('out.change')}</th>
                </tr>
              </thead>
              <tbody>
                {o.past.map((p) => (
                  <tr key={p.year}>
                    <td>{p.year}</td>
                    <td className="num">{fmtNum(p.from)}</td>
                    <td className="num">{fmtNum(p.to)}</td>
                    <td className={`num ${p.change >= 0 ? 'result-ok' : 'result-bad'}`}>{pct(p.change)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}

      <div className="panel stack">
        <h2>{t('out.climate')}</h2>
        {climate.error && <p className="error">{t('out.unavailable')}</p>}
        {!climate.result && !climate.error && <p className="muted">{t('out.loading', { village: village.name })}</p>}
        {climate.result && (
          <>
            <table className="table">
              <thead>
                <tr>
                  <th />
                  <th className="num">{t('out.period')}</th>
                  <th className="num">{t('out.average', { years: climate.result.years })}</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>{t('out.rain')}</td><td className="num">{fmtNum(climate.result.rainNow)}</td><td className="num">{fmtNum(climate.result.rainAvg)}</td></tr>
                <tr><td>{t('out.temperature')}</td><td className="num">{fmtNum(climate.result.tempNow, 1)}</td><td className="num">{fmtNum(climate.result.tempAvg, 1)}</td></tr>
              </tbody>
            </table>
            <p className="small muted">{t('out.source', { village: village.name, date: new Date(climate.result.end).toLocaleDateString(`${lang}-IN`, { day: 'numeric', month: 'short', year: 'numeric' }) })}</p>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- Crop photo (needs an AI key on the server for live answers) ----------
export function CropPhoto() {
  const t = useT();
  const { lang: uiLang } = useLang();
  const [lang, setLang] = useStored('crop.lang', uiLang);
  const [symptoms, setSymptoms] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const requestRef = useRef(null);
  useEffect(() => () => requestRef.current?.abort(), []);

  function resetResult() {
    requestRef.current?.abort();
    requestRef.current = null;
    setBusy(false);
    setResult(null);
    setError('');
  }

  useEffect(() => {
    if (!file) return setPreview('');
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function submit(e) {
    e.preventDefault();
    if (!file || requestRef.current) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('crop.large');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('crop.type');
      return;
    }
    const request = new AbortController();
    requestRef.current = request;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const imageBase64 = await readAsBase64(file);
      if (request.signal.aborted) return;
      const data = await postJSON('/api/crop', { imageBase64, mediaType: file.type, symptoms, lang }, { signal: request.signal });
      if (!request.signal.aborted && requestRef.current === request) setResult(data);
    } catch (err) {
      if (!request.signal.aborted && requestRef.current === request && err.name !== 'AbortError') setError('crop.failed');
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <form className="stack tone-agri" onSubmit={submit}>
      <div className="row">
        <div className="field">
          <label htmlFor="photo">{t('crop.photo')}</label>
          <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { resetResult(); setFile(e.target.files?.[0] || null); }} />
        </div>
        <div className="field">
          <span className="label" id="crop-lang-label">{t('crop.reply')}</span>
          <div className="segmented" role="group" aria-labelledby="crop-lang-label">
            {[['mr', 'मराठी'], ['hi', 'हिन्दी'], ['en', 'English']].map(([code, label]) => (
              <button key={code} type="button" aria-pressed={lang === code} onClick={() => { if (code !== lang) { resetResult(); setLang(code); } }}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      {preview && <img src={preview} alt={t('crop.preview')} style={{ maxWidth: 320, width: '100%', borderRadius: 6, border: '1px solid var(--line)' }} />}

      <div className="field">
        <label htmlFor="symptoms">{t('crop.see')}</label>
        <textarea id="symptoms" value={symptoms} onChange={(e) => { resetResult(); setSymptoms(e.target.value); }} />
      </div>

      <div className="row">
        <button className="btn primary" type="submit" disabled={!file || busy}>{t(busy ? 'crop.checking' : 'crop.check')}</button>
      </div>
      <p className="small muted">{t('crop.privacy')}</p>

      {error && <p className="error" role="alert">{t(error)}</p>}
      {result && (
        <div className="panel">
          <p style={{ whiteSpace: 'pre-wrap' }} lang={lang}>{result.mode === 'demo' ? t('crop.unavailable') : result.answer || result.message}</p>
        </div>
      )}
    </form>
  );
}

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read the photo'));
    reader.readAsDataURL(file);
  });
}
