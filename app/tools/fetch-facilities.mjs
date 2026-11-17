// Fetches real health facilities near each village from OpenStreetMap and saves them to
// public/data/facilities-osm.json. Run again to refresh. Usage (from app/): node tools/fetch-facilities.mjs
// Data © OpenStreetMap contributors, ODbL. Emergency care is only marked where OSM records it.
import fs from 'node:fs';
import { VILLAGES } from '../src/data/seed.js';

const RADIUS_M = 30000;
const SERVERS = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass-api.de/api/interpreter'];

const around = VILLAGES.map((v) => `(around:${RADIUS_M},${v.lat},${v.lon})`);
const query = `[out:json][timeout:240];(${around
  .map((a) => `nwr["amenity"~"^(hospital|clinic|doctors)$"]${a};nwr["healthcare"~"^(hospital|clinic|centre)$"]${a};`)
  .join('')});out center tags;`;

function classify(t) {
  const name = `${t.name || ''} ${t['name:en'] || ''}`;
  if (t.amenity === 'hospital' || t.healthcare === 'hospital') return 'Hospital';
  if (/sub[\s-]*cent(re|er)|उपकेंद्र/i.test(name)) return 'Sub centre';
  if (t.healthcare === 'centre' || /\bphc\b|primary health|प्राथमिक आरोग्य/i.test(name)) return 'PHC';
  return 'Clinic';
}

async function run() {
  for (let attempt = 0; attempt < 6; attempt++) {
    const server = SERVERS[attempt % SERVERS.length];
    const t0 = Date.now();
    try {
      const res = await fetch(server, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'rural-companion-prototype' },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(300_000),
      });
      const text = await res.text();
      if (!res.ok || !text.startsWith('{')) throw new Error(`HTTP ${res.status}`);
      console.log(`${server}: ok in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      return JSON.parse(text).elements || [];
    } catch (err) {
      const wait = 15 * 2 ** attempt;
      console.log(`${server}: ${err.message}; retrying in ${wait}s`);
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
  }
  throw new Error('All OpenStreetMap servers failed');
}

const els = await run();
const seen = new Set();
const facilities = els
  .map((e) => {
    const lat = e.lat ?? e.center?.lat;
    const lon = e.lon ?? e.center?.lon;
    const t = e.tags || {};
    if (lat == null || lon == null || !t.name) return null;
    return {
      id: `${e.type}/${e.id}`,
      name: t.name,
      type: classify(t),
      lat: +lat.toFixed(5),
      lon: +lon.toFixed(5),
      phone: t.phone || t['contact:phone'] || null,
      emergency: t.emergency === 'yes' ? true : null, // null = not recorded, never guessed
    };
  })
  .filter((f) => f && !seen.has(f.id) && seen.add(f.id));

const out = {
  source: 'OpenStreetMap contributors (ODbL)',
  fetchedAt: new Date().toISOString(),
  radiusKm: RADIUS_M / 1000,
  facilities,
};
fs.writeFileSync('public/data/facilities-osm.json', JSON.stringify(out, null, 1));
const byType = facilities.reduce((m, f) => ((m[f.type] = (m[f.type] || 0) + 1), m), {});
console.log(`Saved ${facilities.length} named facilities: ${JSON.stringify(byType)}`);
