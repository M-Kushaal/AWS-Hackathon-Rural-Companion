// Parsing for land record fields. Pure functions, tested by tests/land-parse.test.mjs.

const DEV_DIGITS = '०१२३४५६७८९';
export const toAsciiDigits = (s) => String(s ?? '').replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));

// Survey or gat number. Keeps the separators that make it unique: 12/2 and 122 are different plots.
// Drops a leading label ("Survey No.", "Gat No", "गट नं.", "स.नं."), spaces, and treats "-" like "/".
export function normSurvey(s) {
  const t = toAsciiDigits(s).toLowerCase().trim();
  const first = t.search(/\d/);
  if (first < 0) return t.replace(/\s+/g, '');
  return t.slice(first).replace(/\s+/g, '').replace(/[\\\-–—]/g, '/').replace(/[.:,]+$/, '');
}

// Words in a name or place. Keeps Devanagari vowel signs (Unicode marks), which are not letters.
export const words = (s) => toAsciiDigits(s).toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
export const normText = (s) => words(s).join('');

// Share of words in common, 0 to 1, against the longer name.
export function overlap(x, y) {
  const a = words(x);
  const b = words(y);
  const counts = new Map();
  for (const word of b) counts.set(word, (counts.get(word) || 0) + 1);
  let shared = 0;
  for (const word of a) {
    const remaining = counts.get(word) || 0;
    if (remaining === 0) continue;
    shared++;
    counts.set(word, remaining - 1);
  }
  return shared / Math.max(a.length, b.length, 1);
}

// Area, converted to ares (1 R = 1 are = 100 square metres).
// Handles the 7/12 notations: "1-20-00" or "1.20.00" (hectare-are-square metre),
// "0.40 H.R." or "1.20 हे.आर" (hectare.are), plus hectare, acre, guntha, square metre and are.
const UNITS = [
  { name: 'hectare', re: /(hectares?|\bha\b|हेक्टेयर|हेक्टर|हे\.)/i, ares: 100 },
  { name: 'acre', re: /(acres?|एकर)/i, ares: 40.4686 },
  { name: 'guntha', re: /(gunthas?|gunthe|गुंठा|गुंठे)/i, ares: 1.01171 },
  { name: 'sq m', re: /(square\s*met(?:res?|ers?)|sq\.?\s*m|चौ\.?\s*मी(?:टर)?|वर्ग\s*मीटर)/i, ares: 0.01 },
  { name: 'are', re: /(\bares?\b|\br\b|आर)/i, ares: 1 },
];
const HR_NOTATION = /(\bh\.?\s*r\b\.?|हे\.?\s*आर)/i;

export function parseArea(raw) {
  const s = toAsciiDigits(raw).replace(/,/g, '').trim();
  const hrp = s.match(/^(\d+)\s*[-.]\s*(\d{1,2})\s*[-.]\s*(\d{1,2})\s*$/);
  if (hrp) return { ares: +hrp[1] * 100 + +hrp[2] + +hrp[3] / 100, unit: true, unitName: 'H-R-P' };

  const hr = /^(\d+(?:\.\d+)?)\s*(.+)$/.exec(s);
  if (hr && HR_NOTATION.test(hr[2]) && hr[2].replace(HR_NOTATION, '').trim() === '') {
    return { ares: Number(hr[1]) * 100, unit: true, unitName: 'H.R' };
  }

  // Consume the entire input. Reading only its first number silently certified different areas
  // such as "1 hectare 20 are" and "1 hectare" as equal, and turned negatives into positives.
  let rest = s;
  let total = 0;
  const used = [];
  while (rest) {
    const m = /^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?\s*/.exec(rest);
    if (!m) return null;
    const n = Number(m[1]) / (m[2] === undefined ? 1 : Number(m[2]));
    if (!Number.isFinite(n)) return null;
    rest = rest.slice(m[0].length);
    if (!rest) return used.length ? null : { ares: n, unit: false };
    const matched = UNITS.map((unit) => ({ unit, match: unit.re.exec(rest) })).find(({ match }) => match?.index === 0);
    if (!matched) return null;
    total += n * matched.unit.ares;
    if (!Number.isFinite(total)) return null;
    used.push(matched.unit.name);
    rest = rest.slice(matched.match[0].length).trim();
    if (/^[+]/.test(rest)) rest = rest.slice(1).trim();
  }
  return used.length ? { ares: total, unit: true, unitName: used.join(' + ') } : null;
}
