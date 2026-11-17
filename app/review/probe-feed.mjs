// What does the AGMARKNET feed hold for one state? Prints counts only, never the key.
// Usage (from app/): node review/probe-feed.mjs [State]
import { loadLocalEnv } from '../server/env.mjs';

loadLocalEnv();
const state = process.argv[2] || 'Maharashtra';
const params = new URLSearchParams({ 'api-key': process.env.DATA_GOV_MANDI_API_KEY, format: 'json', limit: '5000' });
params.set('filters[state]', state);
const t0 = Date.now();
const res = await fetch(`https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?${params}`);
const j = await res.json();
const recs = j.records || [];
console.log(`HTTP ${res.status} in ${((Date.now() - t0) / 1000).toFixed(1)}s; total ${j.total}; returned ${recs.length}`);
const count = (key) => Object.entries(recs.reduce((m, r) => ((m[r[key]] = (m[r[key]] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
console.log('\nDates:', count('arrival_date').map(([k, v]) => `${k} (${v})`).join(', '));
console.log('\nDistricts:', count('district').map(([k, v]) => `${k} (${v})`).join(', '));
console.log('\nCommodities:', count('commodity').map(([k, v]) => `${k} (${v})`).join(', '));
