import { useEffect, useState } from 'react';

// Real health facilities from OpenStreetMap, saved by tools/fetch-facilities.mjs into public/data.
// Loaded once per page, only on screens that need it (the file is a few hundred KB).
export function createFacilitiesLoader({ fetcher = (...args) => fetch(...args), timeoutMs = 15_000 } = {}) {
  let pending = null;
  return function load() {
    if (pending) return pending;
    pending = Promise.resolve().then(async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetcher('/data/facilities-osm.json', { signal: controller.signal });
        if (!response.ok) throw new Error(`Facility list not found (${response.status})`);
        const data = await response.json();
        if (!data || !Array.isArray(data.facilities) || typeof data.source !== 'string' ||
          !Number.isFinite(Date.parse(data.fetchedAt)) || !data.facilities.every((f) => f &&
            typeof f.id === 'string' && typeof f.name === 'string' && FACILITY_TYPES.includes(f.type) &&
            Number.isFinite(f.lat) && Math.abs(f.lat) <= 90 && Number.isFinite(f.lon) && Math.abs(f.lon) <= 180 &&
            (f.phone == null || typeof f.phone === 'string'))) {
          throw new Error('Invalid facility list');
        }
        return { status: 'ready', data };
      } catch (err) {
        pending = null;
        return { status: 'error', message: err.message };
      } finally {
        clearTimeout(timer);
      }
    });
    return pending;
  };
}

const load = createFacilitiesLoader();

export function useFacilities() {
  const [state, setState] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    load().then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, [attempt]);
  return { ...state, retry: () => { setState({ status: 'loading' }); setAttempt((n) => n + 1); } };
}

export const FACILITY_TYPES = ['Hospital', 'PHC', 'Sub centre', 'Clinic'];
export const TYPE_COLOR = { Hospital: '#be123c', PHC: '#2e7d32', 'Sub centre': '#b45309', Clinic: '#1d4ed8' };
