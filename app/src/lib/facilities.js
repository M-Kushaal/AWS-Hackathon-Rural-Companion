import { useEffect, useState } from 'react';

// Real health facilities from OpenStreetMap, saved by tools/fetch-facilities.mjs into public/data.
// Loaded once per page, only on screens that need it (the file is a few hundred KB).
let pending = null;

function load() {
  if (!pending) {
    pending = fetch('/data/facilities-osm.json')
      .then((r) => {
        if (!r.ok) throw new Error(`Facility list not found (${r.status})`);
        return r.json();
      })
      .then((data) => ({ status: 'ready', data }))
      .catch((err) => {
        pending = null;
        return { status: 'error', message: err.message };
      });
  }
  return pending;
}

export function useFacilities() {
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    load().then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

export const FACILITY_TYPES = ['Hospital', 'PHC', 'Sub centre', 'Clinic'];
export const TYPE_COLOR = { Hospital: '#be123c', PHC: '#2e7d32', 'Sub centre': '#b45309', Clinic: '#1d4ed8' };
