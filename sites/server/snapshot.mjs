import { env } from 'cloudflare:workers';
const keyFor = (state) => `mandi/${state.toLowerCase().replace(/[^a-z]+/g, '-')}.json`;
export async function loadSnapshot(state) {
  try { const object = await env.SNAPSHOTS.get(keyFor(state)); return object ? await object.json() : null; }
  catch { console.error('Could not read the saved price report'); return null; }
}
export async function saveSnapshot(state, data) {
  try { await env.SNAPSHOTS.put(keyFor(state), JSON.stringify(data), { httpMetadata: { contentType: 'application/json' } }); }
  catch { console.error('Could not save the latest price report'); }
}
