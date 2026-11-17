import { useEffect, useState } from 'react';

export const STATES = ['Maharashtra', 'Gujarat', 'Karnataka', 'Madhya Pradesh', 'Rajasthan', 'Uttar Pradesh', 'Punjab', 'Telangana'];

// AGMARKNET dates arrive as dd/mm/yyyy.
export function parseArrival(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim());
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : new Date(s);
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

// One fetch per state per page load, shared by every tab that needs prices.
const pending = new Map();

function loadState(state) {
  if (!pending.has(state)) {
    const p = fetch(`/api/mandi?state=${encodeURIComponent(state)}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
        return { data, cached: r.headers.get('x-from-cache') === '1' };
      })
      .then(({ data, cached }) => {
        if (data.mode === 'empty') return { status: 'empty', data };
        if (data.mode !== 'live') return { status: 'sample', data };
        return { status: 'live', data, stale: Boolean(data.stale), cached };
      })
      .catch((err) => {
        pending.delete(state); // allow a retry on the next visit
        return { status: 'error', message: err.message };
      });
    pending.set(state, p);
  }
  return pending.get(state);
}

export function useLiveMandi(state = 'Maharashtra') {
  const [result, setResult] = useState({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    setResult({ status: 'loading' });
    loadState(state).then((s) => alive && setResult(s));
    return () => {
      alive = false;
    };
  }, [state]);
  return result;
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
