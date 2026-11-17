// Parsing for land record fields. Pure functions, tested by review/land-parse.test.mjs.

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
  const b = new Set(words(y));
  return a.filter((w) => b.has(w)).length / Math.max(a.length, b.size, 1);
}

// Area, converted to ares (1 R = 1 are = 100 square metres).
// Handles the 7/12 notations: "1-20-00" or "1.20.00" (hectare-are-square metre),
// "0.40 H.R." or "1.20 हे.आर" (hectare.are), plus hectare, acre, guntha, square metre and are.
const UNITS = [
  { name: 'hectare', re: /(hectares?|\bha\b|हेक्टर|हे\.)/i, ares: 100 },
  { name: 'acre', re: /(acres?|एकर)/i, ares: 40.4686 },
  { name: 'guntha', re: /(gunthas?|gunthe|गुंठा|गुंठे)/i, ares: 1.01171 },
  { name: 'sq m', re: /(sq\.?\s*m|square\s*met|चौ\.?\s*मी)/i, ares: 0.01 },
  { name: 'are', re: /(\bares?\b|\br\b|आर)/i, ares: 1 },
];
const HR_NOTATION = /(\bh\.?\s*r\b\.?|हे\.?\s*आर)/i;

export function parseArea(raw) {
  const s = toAsciiDigits(raw).replace(/,/g, '').trim();
  const hrp = s.match(/^(\d+)\s*[-.]\s*(\d{1,2})\s*[-.]\s*(\d{1,2})(?!\d)/);
  if (hrp) return { ares: +hrp[1] * 100 + +hrp[2] + +hrp[3] / 100, unit: true, unitName: 'H-R-P' };

  const m = s.match(/(\d+)(?:\.(\d+))?/);
  if (!m) return null;

  if (HR_NOTATION.test(s)) {
    // Whole number is hectares; the digits after the point are ares ("0.40" = 40 R, "1.5" = 1 ha 50 R).
    const ha = +m[1];
    const frac = m[2] || '';
    const ar = frac.length === 0 ? 0 : frac.length === 1 ? +frac * 10 : +frac.slice(0, 2) + (frac.length > 2 ? +`0.${frac.slice(2)}` : 0);
    return { ares: ha * 100 + ar, unit: true, unitName: 'H.R' };
  }

  const n = parseFloat(m[0]);
  const unit = UNITS.find((u) => u.re.test(s));
  return unit ? { ares: n * unit.ares, unit: true, unitName: unit.name } : { ares: n, unit: false };
}
