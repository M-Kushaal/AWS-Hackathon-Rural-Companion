import { useEffect, useMemo, useRef, useState } from 'react';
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

function useForecast(village) {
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
    fetch(url, { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`Forecast request failed (${r.status})`);
        return r.json();
      })
      .then((d) => setState({ status: 'ready', d }))
      .catch((err) => {
        if (err.name !== 'AbortError') setState({ status: 'error', message: err.message });
      });
    return () => ctrl.abort();
  }, [village.lat, village.lon]);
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
    <svg className="wx-chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${METRICS[metric].label} by hour`}>
      <path d={area} fill={color} opacity="0.18" />
      <path d={line} fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      {points.map((p, i) =>
        i % step === 0 ? (
          <g key={p.t}>
            <text x={Math.min(Math.max(x(i), 14), W - 14)} y={y(p.v) - 8} textAnchor="middle">{Math.round(p.v)}{unit}</text>
            <text x={Math.min(Math.max(x(i), 20), W - 20)} y={H - 6} textAnchor="middle">
              {new Date(p.t).toLocaleTimeString('en-IN', { hour: 'numeric' })}
            </text>
          </g>
        ) : null
      )}
    </svg>
    </div>
  );
}

export function Weather() {
  const [villageId, setVillageId] = useVillage();
  const village = villageById(villageId);
  const fc = useForecast(village);
  const [day, setDay] = useState(0);
  const [metric, setMetric] = useState('temp');

  if (fc.status === 'loading') return <p className="muted">Loading the forecast for {village.name}</p>;
  if (fc.status === 'error') {
    return <p className="error">Could not load the forecast ({fc.message}). Check the connection, then pick the village again.</p>;
  }

  const d = fc.d;
  const now = sky(d.current.weather_code, d.current.is_day === 1);
  const NowIcon = now.Icon;
  const nowIdx = Math.max(0, d.hourly.time.findIndex((t) => t.slice(0, 13) === d.current.time.slice(0, 13)));
  const rainNow = d.hourly.precipitation_probability[nowIdx];
  const points = hoursFor(d, day, metric);
  const heavyDays = d.daily.time.filter((_, i) => d.daily.precipitation_sum[i] >= HEAVY_RAIN_MM);
  const nowDate = new Date(d.current.time);

  return (
    <div className="stack">
      <section className="wx" aria-label={`Weather for ${village.name}`}>
        <div className="row" style={{ alignItems: 'center', marginBottom: 12 }}>
          <MapPin {...ICON_PROPS} />
          <span className="strong">{village.name}, {village.district}</span>
          <label htmlFor="wx-village" className="sr-only">Choose area</label>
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
              <div>Rain chance: <span className="num">{rainNow ?? 0}%</span></div>
              <div>Humidity: <span className="num">{d.current.relative_humidity_2m}%</span></div>
              <div>Wind: <span className="num">{Math.round(d.current.wind_speed_10m)} km/h</span></div>
            </div>
          </div>
          <div className="wx-side">
            <div className="big">Weather</div>
            <div className="muted">
              {nowDate.toLocaleDateString('en-IN', { weekday: 'long' })},{' '}
              {nowDate.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
            </div>
            <div className="muted">{now.label}</div>
          </div>
        </div>

        <div className="wx-tabs" role="group" aria-label="Chart">
          {Object.entries(METRICS).map(([k, m]) => (
            <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)}>{m.label}</button>
          ))}
        </div>
        <p className="small muted">
          {day === 0 ? 'Next 24 hours' : new Date(d.daily.time[day]).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}
          {metric === 'wind' ? ', km/h' : ''}
        </p>
        <Chart points={points} metric={metric} />

        <div className="wx-days">
          {d.daily.time.map((t, i) => {
            const s = sky(d.daily.weather_code[i]);
            const Icon = s.Icon;
            const heavy = d.daily.precipitation_sum[i] >= HEAVY_RAIN_MM;
            return (
              <button key={t} type="button" className="wx-day" aria-pressed={day === i} onClick={() => setDay(i)} aria-label={`${new Date(t).toLocaleDateString('en-IN', { weekday: 'long' })}, ${s.label}, high ${Math.round(d.daily.temperature_2m_max[i])}, low ${Math.round(d.daily.temperature_2m_min[i])}`}>
                <span>{i === 0 ? 'Today' : new Date(t).toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                <Icon size={28} strokeWidth={1.5} color={s.color} aria-hidden="true" />
                <span className="num"><span className="hi">{Math.round(d.daily.temperature_2m_max[i])}°</span> <span className="lo">{Math.round(d.daily.temperature_2m_min[i])}°</span></span>
                {heavy && <span className="small result-bad">Heavy rain</span>}
              </button>
            );
          })}
        </div>
      </section>

      <p className="small muted">
        Forecast from Open-Meteo for {village.name}.{' '}
        {heavyDays.length
          ? `Heavy rain (64.5 mm or more in a day) expected on ${heavyDays.map((t) => fmtDate(t)).join(', ')}.`
          : 'No heavy rain (64.5 mm or more in a day) in the next seven days.'}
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
    const cacheKey = `climate.${village.id}.${end}`;
    const cached = readStored(cacheKey, null);
    if (cached) {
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
    fetch(url, { signal: ctrl.signal })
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
            if (i >= 0 && rain[i] != null && temp[i] != null) {
              r += rain[i];
              t += temp[i];
              n++;
            }
          }
          return n ? { rain: r, temp: t / n } : null;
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

  return (
    <div className="stack tone-agri">
      <div className="row">
        <VillagePicker value={villageId} onChange={setVillageId} label="Village, for climate" />
        <div className="field">
          <label htmlFor="ahead">Sell in</label>
          <select id="ahead" value={monthsAhead} onChange={(e) => setMonthsAhead(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6].map((m) => <option key={m} value={m}>{m} {m === 1 ? 'month' : 'months'}</option>)}
          </select>
        </div>
      </div>

      {/* No estimate is shown from invented history: a number here would be read as a forecast. */}
      {ONION_HISTORY_IS_SAMPLE ? (
        <section className="panel stack">
          <h2>No estimate yet</h2>
          <p>
            An estimate needs at least five years of real monthly onion prices. The app does not have them yet, so it does
            not show a number. Today’s price is in Best mandi.
          </p>
          <p className="small muted">
            To turn this on, load monthly modal prices from AGMARKNET (for example the CEDA Ashoka archive) into the app.
            The example below shows how the estimate will be worked out, using sample numbers.
          </p>
        </section>
      ) : (
        o && (
          <div className="stats">
            <div className="stat"><div className="value tone num">₹{fmtNum(o.expected)}</div><span className="label small muted">Estimate for {o.targetLabel}, per quintal</span></div>
            <div className="stat"><div className="value num">₹{fmtNum(o.low)} to ₹{fmtNum(o.high)}</div><span className="label small muted">Range from past years</span></div>
            <div className="stat"><div className="value num">₹{fmtNum(o.start)}</div><span className="label small muted">Starting price</span></div>
          </div>
        )
      )}

      {o && (
        <>
          <details className="explain">
            <summary>
              <ChevronRight size={16} strokeWidth={1.75} className="chev" aria-hidden="true" />
              <Calculator {...ICON_PROPS} /> {ONION_HISTORY_IS_SAMPLE ? 'How the estimate will be worked out (example with sample numbers)' : 'How this estimate is calculated'}
            </summary>
            <ol>
              <li>Start from <span className="strong num">₹{fmtNum(o.start)}</span>, the {o.startLabel}.</li>
              <li>For each past year, see how much the price changed from {o.fromMonth} to {o.toMonth} ({monthsAhead} {monthsAhead === 1 ? 'month' : 'months'}). The table below lists them.</li>
              <li>Take the middle of those changes (the median): <span className="strong num">{pct(o.median)}</span>. The smallest was {pct(o.lowChange)} and the largest {pct(o.highChange)}.</li>
              <li>
                Estimate = ₹{fmtNum(o.start)} × (1 {o.median >= 0 ? '+' : '−'} {Math.abs(o.median * 100).toFixed(1)}%) = <span className="strong num">₹{fmtNum(o.expected)}</span>. The range applies the smallest and largest change the same way.
              </li>
              <li>Weather is shown below for context but is not used: five years of prices are too few to show how rain or heat moves the price.</li>
            </ol>
            <table className="table" style={{ marginTop: 12 }}>
              <caption className="sr-only">Past changes used in the estimate</caption>
              <thead>
                <tr>
                  <th>Past year</th>
                  <th className="num">{o.fromMonth}, ₹</th>
                  <th className="num">{o.toMonth}, ₹</th>
                  <th className="num">Change</th>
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
        <h2>Local climate, last 30 days</h2>
        {climate.error && <p className="error">Climate data unavailable: {climate.error}</p>}
        {!climate.result && !climate.error && <p className="muted">Loading archive for {village.name}</p>}
        {climate.result && (
          <>
            <table className="table">
              <thead>
                <tr>
                  <th />
                  <th className="num">Last 30 days</th>
                  <th className="num">Average, {climate.result.years} earlier years</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>Rain, mm</td><td className="num">{fmtNum(climate.result.rainNow)}</td><td className="num">{fmtNum(climate.result.rainAvg)}</td></tr>
                <tr><td>Mean temperature, °C</td><td className="num">{fmtNum(climate.result.tempNow, 1)}</td><td className="num">{fmtNum(climate.result.tempAvg, 1)}</td></tr>
              </tbody>
            </table>
            <p className="small muted">Open-Meteo archive for {village.name}, data to {fmtDate(climate.result.end)}.</p>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- Crop photo (needs an AI key on the server for live answers) ----------
export function CropPhoto() {
  const [lang, setLang] = useStored('crop.lang', 'mr');
  const [symptoms, setSymptoms] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!file) return setPreview('');
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function submit(e) {
    e.preventDefault();
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('Photo is larger than 4 MB. Use a smaller photo.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const imageBase64 = await readAsBase64(file);
      const res = await fetch('/api/crop', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ imageBase64, mediaType: file.type, symptoms, lang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      setResult(data);
    } catch (err) {
      setError(`${err.message}. Your photo was not saved.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack tone-agri" onSubmit={submit}>
      <div className="row">
        <div className="field">
          <label htmlFor="photo">Photo, JPEG, PNG or WebP</label>
          <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </div>
        <div className="field">
          <span className="label" id="crop-lang-label">Reply in</span>
          <div className="segmented" role="group" aria-labelledby="crop-lang-label">
            {[['mr', 'मराठी'], ['hi', 'हिन्दी'], ['en', 'English']].map(([code, label]) => (
              <button key={code} type="button" aria-pressed={lang === code} onClick={() => setLang(code)}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      {preview && <img src={preview} alt="Selected crop photo" style={{ maxWidth: 320, width: '100%', borderRadius: 6, border: '1px solid var(--line)' }} />}

      <div className="field">
        <label htmlFor="symptoms">What you see</label>
        <textarea id="symptoms" value={symptoms} onChange={(e) => setSymptoms(e.target.value)} />
      </div>

      <div className="row">
        <button className="btn primary" type="submit" disabled={!file || busy}>{busy ? 'Checking' : 'Check photo'}</button>
      </div>
      <p className="small muted">Check photo sends the photo and your note to Google Gemini. The photo is not saved.</p>

      {error && <p className="error">{error}</p>}
      {result && (
        <div className="panel">
          <p style={{ whiteSpace: 'pre-wrap' }}>{result.answer || result.message}</p>
          {result.mode === 'demo' && <p className="small muted" style={{ marginTop: 8 }}>Demo mode. No photo was sent to a model.</p>}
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
