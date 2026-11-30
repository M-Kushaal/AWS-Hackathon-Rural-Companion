import { useEffect, useState } from 'react';

export const STATES = ['Maharashtra', 'Gujarat', 'Karnataka', 'Madhya Pradesh', 'Rajasthan', 'Uttar Pradesh', 'Punjab', 'Telangana'];

// AGMARKNET dates arrive as dd/mm/yyyy.
export function parseArrival(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim());
  if (!m) return new Date(NaN);
  const date = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return date.getFullYear() === Number(m[3]) && date.getMonth() === Number(m[2]) - 1 && date.getDate() === Number(m[1])
    ? date : new Date(NaN);
}

export const fmtArrival = (s) =>
  parseArrival(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export const fmtTime = (iso) =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

export function median(nums) {
  if (!nums.length) return NaN;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// Share in-flight work, but never pin a successful response for the lifetime of the page.
// The server has its own 30-minute source cache; the browser must eventually ask it again.
export function createMandiLoader({ fetcher = (...args) => fetch(...args), now = () => Date.now(), maxAgeMs = 5 * 60_000, retryAgeMs = 30_000 } = {}) {
  const cache = new Map();
  return function loadState(state, { force = false } = {}) {
    const cached = cache.get(state);
    if (cached?.inFlight) return cached.inFlight;
    if (!force && cached?.result && now() - cached.at < (cached.result.status === 'live' ? maxAgeMs : retryAgeMs)) {
      return Promise.resolve(cached.result);
    }
    const entry = {};
    cache.set(state, entry);
    const request = Promise.resolve().then(() => fetcher(`/api/mandi?state=${encodeURIComponent(state)}`))
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
        return { data, cached: r.headers.get('x-from-cache') === '1' };
      })
      .then(({ data, cached }) => {
        if (data.mode === 'empty') return { status: 'empty', data };
        if (data.mode !== 'live') return { status: 'sample', data };
        // Older offline snapshots may predate the server's validation. Never let malformed dates
        // reach the mandi grouping, where an empty latest-day group would crash the screen.
        if (!Array.isArray(data.records)) throw new Error('The saved price report is invalid');
        data.records = data.records.filter((row) => row && typeof row.commodity === 'string' &&
          typeof row.market === 'string' && typeof row.district === 'string' &&
          Number.isFinite(row.modal_price) && row.modal_price > 0 && Number.isFinite(parseArrival(row.arrival_date).getTime()));
        if (!data.records.length) return { status: 'empty', data };
        return { status: 'live', data, stale: Boolean(data.stale), cached };
      })
      .then((result) => {
        entry.result = result;
        entry.at = now();
        return result;
      })
      .catch((err) => {
        cache.delete(state); // allow an immediate retry rather than caching failures
        return { status: 'error', message: err.message };
      })
      .finally(() => { entry.inFlight = null; });
    entry.inFlight = request;
    return request;
  };
}

const loadState = createMandiLoader();

export function useLiveMandi(state = 'Maharashtra') {
  const [result, setResult] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setResult({ status: 'loading' });
    const refresh = (force = false) => loadState(state, { force }).then((s) => alive && setResult(s));
    refresh(attempt > 0);
    const visible = () => document.visibilityState !== 'hidden';
    const onReturn = () => { if (visible() && navigator.onLine !== false) refresh(true); };
    // Publish connectivity changes even when prices themselves have not changed, so the
    // source line immediately identifies the last known report as an offline copy.
    const onOffline = () => setResult((current) => ({ ...current, offline: true }));
    const poll = window.setInterval(() => {
      if (visible() && navigator.onLine !== false) refresh();
    }, 30_000);
    window.addEventListener('focus', onReturn);
    window.addEventListener('online', onReturn);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      alive = false;
      window.clearInterval(poll);
      window.removeEventListener('focus', onReturn);
      window.removeEventListener('online', onReturn);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [state, attempt]);
  return { ...result, retry: () => setAttempt((n) => n + 1) };
}

// Filter a live result to one crop and optional district. Splits out suspect per-kg rows.
export function pick(live, crop, district = 'All') {
  if (live.status !== 'live') return { good: [], suspect: [] };
  const rows = live.data.records.filter(
    (r) => r.commodity === crop && (district === 'All' || r.district === district)
  );
  return { good: rows.filter((r) => !r.suspect), suspect: rows.filter((r) => r.suspect) };
}

export function cropsIn(live) {
  if (live.status !== 'live') return [];
  const counts = {};
  for (const r of live.data.records) counts[r.commodity] = (counts[r.commodity] || 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n }));
}

export function districtsIn(live, crop) {
  if (live.status !== 'live') return [];
  return [...new Set(live.data.records.filter((r) => r.commodity === crop).map((r) => r.district))].sort();
}

// The most common report date, for one "Reported" label instead of a column.
export function commonDate(records) {
  const counts = {};
  for (const r of records) counts[r.arrival_date] = (counts[r.arrival_date] || 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}
