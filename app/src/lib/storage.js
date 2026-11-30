import { useEffect, useState } from 'react';

// Per-device storage. Reads fall back quietly; a failed write raises an app-wide warning,
// because records such as dues and complaints must never look saved when they are not.
const PREFIX = ''; // keys are short and app-specific already
const RECORDS_KEY = 'rural-companion.records.v1';
export const STORAGE_FAILED = 'app-storage-failed';
const STORAGE_CHANGED = 'app-records-changed';
export const newRecordId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function readStored(key, fallback) {
  try {
    if (RECORD_KEYS.includes(key)) {
      const records = readStored(RECORDS_KEY, {});
      if (records && Object.hasOwn(records, key)) return validRecordList(key, records[key]) ? records[key] : fallback;
    }
    const raw = window.localStorage.getItem(PREFIX + key);
    const value = raw === null ? fallback : JSON.parse(raw);
    return RECORD_KEYS.includes(key) && !validRecordList(key, value) ? fallback : value;
  } catch {
    return fallback;
  }
}

export function writeStored(key, value) {
  try {
    if (RECORD_KEYS.includes(key)) {
      writeRecords({ [key]: value });
    } else {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    }
    return true;
  } catch {
    window.dispatchEvent(new CustomEvent(STORAGE_FAILED, { detail: { key } }));
    return false;
  }
}

function writeRecords(changes) {
  const records = readStored(RECORDS_KEY, {});
  window.localStorage.setItem(RECORDS_KEY, JSON.stringify({ ...records, ...changes }));
  // Retire legacy copies only after the replacement has been committed.
  for (const key of Object.keys(changes)) {
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch {
      // The committed copy takes precedence if the browser blocks cleanup.
    }
  }
  window.dispatchEvent(new CustomEvent(STORAGE_CHANGED, { detail: { keys: Object.keys(changes) } }));
}

export function useStored(key, fallback, valid = () => true) {
  const [value, setValue] = useState(() => {
    const stored = readStored(key, fallback);
    return valid(stored) ? stored : fallback;
  });
  useEffect(() => {
    // Avoid rewriting a record list just because its screen mounted.
    if (!RECORD_KEYS.includes(key)) writeStored(key, value);
  }, [key, value]);
  useEffect(() => {
    if (!RECORD_KEYS.includes(key)) return;
    const sync = (event) => {
      if (event.type === 'storage' && event.key !== null && event.key !== RECORDS_KEY && event.key !== key) return;
      if (event.type === STORAGE_CHANGED && !event.detail.keys.includes(key)) return;
      setValue(readStored(key, fallback));
    };
    window.addEventListener('storage', sync);
    window.addEventListener(STORAGE_CHANGED, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(STORAGE_CHANGED, sync);
    };
  }, [key]);
  if (RECORD_KEYS.includes(key)) {
    return [value, (next) => {
      const updated = typeof next === 'function' ? next(readStored(key, fallback)) : next;
      const saved = writeStored(key, updated);
      if (saved) setValue(updated);
      return saved;
    }];
  }
  return [value, setValue];
}

// Records worth backing up. Settings and caches are left out.
export const RECORD_KEYS = [
  'tracker.items',
  'dues.items',
  'complaints.saved',
  'land.reports',
  'offline.saved',
  'offline.drafts',
  'sos.contacts',
  'health.reports',
];

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isString = (value) => typeof value === 'string';
const recordFields = {
  'tracker.items': { scheme: isString, reference: isString, deadline: isString, status: isString },
  'dues.items': { name: isString, kind: isString, amount: Number.isFinite, paid: Number.isFinite, due: isString },
  'complaints.saved': { subject: isString, localLetter: isString, englishLetter: isString, status: isString },
  'land.reports': { createdAt: isString, title: isString, summary: isString, text: isString },
  'offline.drafts': { text: isString, savedAt: isString },
  'sos.contacts': { name: isString, number: isString },
  'health.reports': { village: isString, symptom: isString, count: Number.isFinite },
};

function validRecordList(key, value) {
  if (key === 'offline.saved') return isObject(value) && Object.values(value).every(isString);
  return Array.isArray(value) && value.every((item) =>
    isObject(item) &&
    (key !== 'dues.items' || (item.amount > 0 && item.paid >= 0 && item.paid <= item.amount)) &&
    (key !== 'health.reports' || (Number.isInteger(item.count) && item.count >= 1 && item.count <= 500)) &&
    (Number.isFinite(item.id) || isString(item.id)) &&
    (key !== 'tracker.items' || item.url == null || item.url === '' || (isString(item.url) && /^https?:\/\//i.test(item.url))) &&
    Object.entries(item).every(([field, entry]) => key === 'tracker.items' && field === 'docs'
      ? Array.isArray(entry) && entry.every((doc) => isObject(doc) && isString(doc.name) && typeof doc.have === 'boolean')
      : entry === null || ['string', 'number', 'boolean'].includes(typeof entry)) &&
    Object.entries(recordFields[key]).every(([field, check]) => check(item[field]))
  );
}

export function downloadBackup() {
  const data = { app: 'rural-ai-companion', version: 1, savedAt: new Date().toISOString(), records: {} };
  for (const k of RECORD_KEYS) data.records[k] = readStored(k, null);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rural-companion-backup-${data.savedAt.slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Returns the number of record lists restored. Throws with a readable message on a bad file.
export async function restoreBackup(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('This file is not a backup from this app');
  }
  if (data?.app !== 'rural-ai-companion' || data.version !== 1 || !isObject(data.records)) {
    throw new Error('This file is not a backup from this app');
  }
  const restored = {};
  for (const k of RECORD_KEYS) {
    const value = data.records[k];
    if (value == null) continue;
    if (!validRecordList(k, value)) throw new Error(`Invalid records for ${k}`);
    restored[k] = value;
  }
  const count = Object.keys(restored).length;
  if (count) {
    try {
      writeRecords(restored);
    } catch {
      throw new Error('Could not save on this device');
    }
  }
  return count;
}
