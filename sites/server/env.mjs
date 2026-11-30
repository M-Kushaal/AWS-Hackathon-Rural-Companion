// Loads app/.env into process.env for local runs. Values already set in the shell win.
// Tolerant of spaces around "=" and of quoted values.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export function loadLocalEnv(file = path.join(here, '..', '.env')) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return; // no .env file: fine, the server runs in sample mode
  }
  for (const raw of text.split(/\r?\n/)) {
    const i = raw.indexOf('=');
    if (i < 0 || raw.trim().startsWith('#')) continue;
    const name = raw.slice(0, i).trim();
    const value = raw.slice(i + 1).trim().replace(/^["']|["']$/g, '');
    if (name && value && process.env[name] === undefined) process.env[name] = value;
  }
}
