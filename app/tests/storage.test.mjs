import test from 'node:test';
import assert from 'node:assert/strict';
import { readStored, writeStored, restoreBackup, STORAGE_FAILED } from '../src/lib/storage.js';

const values = new Map();
let blocked = false;
globalThis.window = new EventTarget();
window.localStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => { if (blocked) throw new Error('Quota exceeded'); values.set(key, value); },
  removeItem: (key) => values.delete(key),
};
const draft = { id: 1, text: 'A saved Marathi note: कांदा', savedAt: '2026-11-30T10:00:00Z' };
const backup = (records) => ({ text: async () => JSON.stringify({ app: 'rural-ai-companion', version: 1, records }) });

test('saving one legacy record collection retains the others', () => {
  values.clear();
  values.set('offline.drafts', JSON.stringify([draft]));
  values.set('sos.contacts', JSON.stringify([{ id: 2, name: 'Family', number: '1234567890' }]));
  assert.equal(writeStored('offline.drafts', [draft, { ...draft, id: 3 }]), true);
  assert.equal(readStored('offline.drafts', []).length, 2);
  assert.equal(readStored('sos.contacts', []).length, 1);
});

test('invalid stored record shapes cannot crash the mounted screen', () => {
  values.clear();
  values.set('offline.drafts', 'null');
  assert.deepEqual(readStored('offline.drafts', []), []);
  values.set('rural-companion.records.v1', JSON.stringify({ 'offline.drafts': { length: 1 } }));
  assert.deepEqual(readStored('offline.drafts', []), []);
});

test('a malformed collection makes restore atomic, with no partial writes', async () => {
  values.clear();
  writeStored('offline.drafts', [draft]);
  await assert.rejects(restoreBackup(backup({ 'offline.drafts': [], 'sos.contacts': [{ id: 1, name: {} }] })), /Invalid records/);
  assert.deepEqual(readStored('offline.drafts', []), [draft]);
});

test('backup accepts scheme document checklists and rejects script links', async () => {
  const item = { id: 1, scheme: 'PM-KISAN', reference: '', deadline: '', status: 'Preparing', docs: [{ name: 'Aadhaar', have: false }], url: 'https://example.org' };
  assert.equal(await restoreBackup(backup({ 'tracker.items': [item], 'offline.drafts': [draft] })), 2);
  assert.deepEqual(readStored('tracker.items', []), [item]);
  await assert.rejects(restoreBackup(backup({ 'tracker.items': [{ ...item, url: 'javascript:alert(1)' }] })), /Invalid records/);
});

test('failed writes preserve records and report failure', async () => {
  let warned = false;
  window.addEventListener(STORAGE_FAILED, () => { warned = true; }, { once: true });
  blocked = true;
  assert.equal(writeStored('offline.drafts', []), false);
  assert.equal(warned, true);
  await assert.rejects(restoreBackup(backup({ 'offline.drafts': [] })), /Could not save/);
  blocked = false;
  assert.deepEqual(readStored('offline.drafts', []), [draft]);
});

test('restore rejects payments exceeding the balance and negative health counts', async () => {
  for (const records of [
    { 'dues.items': [{ id: 1, name: 'Buyer', kind: 'get', amount: 100, paid: 900, due: '' }] },
    { 'health.reports': [{ id: 2, village: 'lasalgaon', symptom: 'Fever', count: -50 }] },
    { 'health.reports': [{ id: 3, village: 'lasalgaon', symptom: 'Fever', count: 0.5 }] },
  ]) await assert.rejects(restoreBackup(backup(records)), /Invalid records/);
});
