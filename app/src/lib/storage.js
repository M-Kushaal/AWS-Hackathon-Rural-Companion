import { useEffect, useState } from 'react';

// Per-device storage. Reads fall back quietly; a failed write raises an app-wide warning,
// because records such as dues and complaints must never look saved when they are not.
const PREFIX = ''; // keys are short and app-specific already
export const STORAGE_FAILED = 'app-storage-failed';

export function readStored(key, fallback) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeStored(key, value) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    window.dispatchEvent(new CustomEvent(STORAGE_FAILED, { detail: { key } }));
    return false;
  }
}

export function useStored(key, fallback) {
  const [value, setValue] = useState(() => readStored(key, fallback));
  useEffect(() => {
    writeStored(key, value);
  }, [key, value]);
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
  if (data?.app !== 'rural-ai-companion' || typeof data.records !== 'object') {
    throw new Error('This file is not a backup from this app');
  }
  let n = 0;
  for (const k of RECORD_KEYS) {
    if (Array.isArray(data.records[k]) || (data.records[k] && typeof data.records[k] === 'object')) {
      if (!writeStored(k, data.records[k])) throw new Error('Could not save on this device');
      n++;
    }
  }
  return n;
}
