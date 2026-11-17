// Seed data. Everything in this file is sample data unless a screen says otherwise.
// Coordinates are approximate town centres. Prices, facilities, water and jobs are invented
// for the prototype and are labelled "Sample data" wherever they appear.

export const SAMPLE_DATE = '2026-11-14';

export const VILLAGES = [
  { id: 'lasalgaon', name: 'Lasalgaon', district: 'Nashik', lat: 20.1426, lon: 74.2332 },
  { id: 'pune', name: 'Pune', district: 'Pune', lat: 18.5204, lon: 73.8567 },
  { id: 'solapur', name: 'Solapur', district: 'Solapur', lat: 17.6599, lon: 75.9064 },
  { id: 'kolhapur', name: 'Kolhapur', district: 'Kolhapur', lat: 16.705, lon: 74.2433 },
];

export const MANDIS = [
  // `match` is tested against live AGMARKNET market names. It is anchored so sub-yards and
  // co-op societies in the same district do not count as the main APMC. onionPrice is the sample fallback.
  { id: 'lasalgaon', name: 'Lasalgaon APMC', match: /^(apmc )?lasalgaon\b/i, lat: 20.142, lon: 74.237, onionPrice: 1450 },
  { id: 'pimpalgaon', name: 'Pimpalgaon Baswant APMC', match: /^(apmc )?pimpalgaon\b/i, lat: 20.14, lon: 74.0, onionPrice: 1520 },
  { id: 'nashik', name: 'Nashik APMC', match: /^(apmc )?nashik$/i, lat: 20.003, lon: 73.786, onionPrice: 1380 },
  { id: 'ahmednagar', name: 'Ahmednagar APMC', match: /^(apmc )?(ahmednagar|ahilyanagar)$/i, lat: 19.095, lon: 74.748, onionPrice: 1400 },
  { id: 'pune', name: 'Pune APMC', match: /^(apmc )?pune$/i, lat: 18.511, lon: 73.866, onionPrice: 1300 },
  { id: 'solapur', name: 'Solapur APMC', match: /^(apmc )?solapur$/i, lat: 17.66, lon: 75.906, onionPrice: 1250 },
];

// Approximate locations of Maharashtra mandis that appear in the AGMARKNET feed, used to estimate
// distance. Keyed by marketKey(name). A mandi missing here is listed but not ranked.
export const MARKET_LOCATIONS = {
  lasalgaon: { lat: 20.142, lon: 74.237 },
  lasalgaonniphad: { lat: 20.08, lon: 74.11 },
  lasalgaonvinchur: { lat: 20.11, lon: 74.23 },
  pimpalgaon: { lat: 20.165, lon: 73.988 },
  pimpalgaonbaswant: { lat: 20.165, lon: 73.988 },
  nashik: { lat: 20.003, lon: 73.786 },
  yeola: { lat: 20.042, lon: 74.489 },
  manmad: { lat: 20.252, lon: 74.437 },
  malegaon: { lat: 20.555, lon: 74.525 },
  chandvad: { lat: 20.329, lon: 74.248 },
  sinnar: { lat: 19.85, lon: 74.0 },
  ahmednagar: { lat: 19.095, lon: 74.748 },
  ahilyanagar: { lat: 19.095, lon: 74.748 },
  rahata: { lat: 19.712, lon: 74.483 },
  rahuri: { lat: 19.39, lon: 74.648 },
  newasa: { lat: 19.552, lon: 74.929 },
  parner: { lat: 19.003, lon: 74.438 },
  sangamner: { lat: 19.567, lon: 74.211 },
  kopargaon: { lat: 19.883, lon: 74.477 },
  shrirampur: { lat: 19.622, lon: 74.658 },
  junnar: { lat: 19.208, lon: 73.876 },
  junnaralephata: { lat: 19.175, lon: 74.111 },
  junnarotur: { lat: 19.27, lon: 73.996 },
  junnarnarayangaon: { lat: 19.119, lon: 73.972 },
  pune: { lat: 18.511, lon: 73.866 },
  punepimpri: { lat: 18.63, lon: 73.8 },
  punemoshi: { lat: 18.674, lon: 73.848 },
  punemanjri: { lat: 18.511, lon: 73.98 },
  punekhadiki: { lat: 18.564, lon: 73.846 },
  satara: { lat: 17.681, lon: 74.018 },
  vai: { lat: 17.952, lon: 73.891 },
  wai: { lat: 17.952, lon: 73.891 },
  solapur: { lat: 17.66, lon: 75.906 },
  mangalwedha: { lat: 17.515, lon: 75.456 },
  kolhapur: { lat: 16.705, lon: 74.243 },
  chattrapatisambhajinagar: { lat: 19.876, lon: 75.343 },
  chhatrapatisambhajinagar: { lat: 19.876, lon: 75.343 },
  paithan: { lat: 19.479, lon: 75.385 },
  bhusaval: { lat: 21.045, lon: 75.785 },
  jalgaon: { lat: 21.007, lon: 75.563 },
  ramtek: { lat: 21.396, lon: 79.328 },
  nagpur: { lat: 21.146, lon: 79.088 },
};

// "APMC Junnar " -> "junnar", "Pune(Pimpri)" -> "punepimpri"
export const marketKey = (name) => String(name || '').toLowerCase().replace(/\bapmc\b/g, '').replace(/[^a-z]/g, '');

// Weekly case reports per village and disease, the last 8 weeks, oldest first (sample).
export const HEALTH_WEEKS = [
  { village: 'lasalgaon', disease: 'Fever', counts: [4, 5, 3, 4, 5, 4, 3, 4] },
  { village: 'lasalgaon', disease: 'Diarrhoea', counts: [1, 2, 1, 1, 2, 1, 1, 2] },
  { village: 'pune', disease: 'Fever', counts: [2, 3, 2, 2, 3, 2, 2, 9] },
  { village: 'pune', disease: 'Cough', counts: [3, 3, 4, 3, 2, 3, 3, 4] },
  { village: 'solapur', disease: 'Diarrhoea', counts: [1, 1, 2, 1, 1, 2, 1, 7] },
  { village: 'solapur', disease: 'Fever', counts: [6, 5, 6, 7, 6, 5, 6, 6] },
  { village: 'kolhapur', disease: 'Fever', counts: [2, 2, 3, 2, 2, 3, 2, 3] },
];

export const ALERT_EVENTS = [
  { id: 'a1', type: 'weather', village: 'lasalgaon', text: 'Heavy rain (64.5 mm or more in a day) forecast this week (sample).' },
  { id: 'a2', type: 'prices', village: 'lasalgaon', text: 'Onion price at Pimpalgaon Baswant is above Lasalgaon today (sample).' },
  { id: 'a4', type: 'deadlines', village: 'lasalgaon', text: 'Sample reminder: an application deadline is 30 days away.' },
];

// SAMPLE monthly onion history for Lasalgaon, ₹ per quintal. Generated from a made-up seasonal shape.
// It is NOT real Agmarknet data. Replace it with real monthly modal prices before any real use.
const SAMPLE_YEAR_BASE = { 2021: 1000, 2022: 1300, 2023: 1100, 2024: 1500, 2025: 1200, 2026: 1400 };
const SAMPLE_SEASON = [0.95, 0.9, 0.85, 0.9, 1.0, 1.15, 1.25, 1.2, 1.05, 0.9, 0.85, 0.9];
export const ONION_HISTORY_IS_SAMPLE = true;
export const ONION_HISTORY = Object.entries(SAMPLE_YEAR_BASE).flatMap(([year, base]) =>
  SAMPLE_SEASON.map((s, m) => {
    const wiggle = 1 + (((Number(year) * 7 + m * 3) % 5) - 2) * 0.02;
    return { year: Number(year), month: m, price: Math.round(base * s * wiggle) };
  })
).filter((p) => p.year < 2026 || p.month <= 10); // data runs to November 2026

// Scheme rules. "basis" says where each rule came from; PM-KISAN follows the official FAQ.
// The others are summaries and are labelled so. Each result links to its source and official site.
export const SCHEMES_REVIEWED = '2026-11-16';
export const SCHEMES = [
  {
    id: 'pm-kisan',
    name: 'PM-KISAN income support',
    url: 'https://pmkisan.gov.in',
    source: 'https://pmkisan.gov.in/Documents/RevisedFAQ.pdf',
    basis: 'official PM-KISAN FAQ',
    benefit: 'Income support in instalments every year for landholding farmer families',
    docs: ['Aadhaar', 'Land record (7/12 or 8A)', 'Bank passbook with IFSC', 'Mobile number linked to Aadhaar'],
  },
  {
    id: 'pmfby',
    name: 'Pradhan Mantri Fasal Bima Yojana (crop insurance)',
    url: 'https://pmfby.gov.in',
    basis: 'summary of the scheme site, not the full guidelines',
    benefit: 'Crop insurance for notified crops and seasons, including for tenant farmers and sharecroppers',
    docs: ['Aadhaar', 'Land record or tenancy or sowing declaration', 'Bank passbook', 'Sowing details for the crop'],
  },
  {
    id: 'pm-kmy',
    name: 'PM Kisan Maandhan Yojana (farmers pension)',
    url: 'https://maandhan.in',
    basis: 'summary of the operational guidelines; exclusions follow the PM-KISAN list',
    benefit: 'A monthly pension after age 60 for small and marginal farmers who contribute while young',
    docs: ['Aadhaar', 'Land record', 'Savings bank account for auto-debit', 'Age proof'],
  },
  {
    id: 'pmjay',
    name: 'Ayushman Bharat PM-JAY (hospital cover)',
    url: 'https://pmjay.gov.in',
    basis: 'eligibility is a government list; the app only points you to it',
    benefit: 'Hospital cover for eligible families. Eligibility comes from a central and state list of households',
    docs: ['Aadhaar or ration card', 'Family details', 'Mobile number'],
  },
  {
    id: 'pmuy',
    name: 'PM Ujjwala Yojana (LPG connection)',
    url: 'https://pmuy.gov.in',
    basis: 'summary of public sources, not the official notification',
    benefit: 'An LPG connection for an adult woman from a poor household that has no LPG connection',
    docs: ['Aadhaar of the woman applicant', 'Ration card', 'Bank passbook', 'Address proof', 'Poor-household declaration if not in a listed category'],
  },
];
