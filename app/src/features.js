// Navigation is organised around what a person wants to do, not around features.
// Names and summaries live in lib/i18n.js as `tool.<id>` and `tool.<id>.s`.

export const TASKS = [
  { id: 'ask', tone: 'voice', tools: ['voice'] },
  { id: 'sell', tone: 'agri', tools: ['sell', 'weather', 'crop-photo'] },
  { id: 'support', tone: 'health', tools: ['sos', 'facilities', 'schemes', 'complaints'] },
  { id: 'documents', tone: 'land', tools: ['land'] },
  { id: 'records', tone: 'village', tools: ['tracker', 'dues', 'saved'] },
];

// Modules that run on sample data or are not connected yet. Kept out of the main tasks.
export const DEMO_TOOLS = ['price-outlook', 'health-trends', 'twin', 'alerts', 'abha'];

// Screens whose text is fully translated. Others show a one-line notice in Marathi and Hindi.
export const LOCALIZED = new Set(['voice', 'sell', 'about', 'land', 'complaints', 'schemes', 'tracker', 'weather', 'crop-photo', 'sos', 'facilities', 'health-trends', 'abha', 'saved', 'dues', 'twin', 'alerts', 'price-outlook']);

// Old addresses still work.
export const REDIRECTS = { mandi: 'sell', profit: 'sell', offline: 'saved' };

export function taskOf(toolId) {
  const t = TASKS.find((x) => x.tools.includes(toolId));
  if (t) return t;
  return { id: 'demo', tone: 'village', tools: DEMO_TOOLS };
}

export const toneOf = (toolId) => taskOf(toolId).tone;

// For the About page only: what each module runs on.
export const BUILD_STATUS = {
  voice: ['Working', 'AI answers (Amazon Bedrock on AWS, Gemini locally) with live price context and the last few turns'],
  sell: ['Working', 'Live AGMARKNET prices from data.gov.in; last saved report when today’s feed is empty'],
  weather: ['Working', 'Live Open-Meteo forecast'],
  'crop-photo': ['Working', 'The AI model reads the photo (Bedrock on AWS, Gemini locally)'],
  sos: ['Working', 'Phone links and browser location; no SMS is sent'],
  schemes: ['Working', 'PM-KISAN rules follow the official FAQ; the other schemes are summaries, labelled on each result'],
  complaints: ['Working', 'The AI model cleans and translates; the person submits it themselves'],
  land: ['Working', 'The AI model reads the text; the comparison is plain, tested code'],
  tracker: ['Working', 'Stored on this device'],
  dues: ['Working', 'Stored on this device'],
  saved: ['Working', 'Stored on this device, with backup and restore'],
  'price-outlook': ['Planned', 'Shows no estimate until real price history is loaded; the method is explained'],
  facilities: ['Working', 'OpenStreetMap data saved 16 Nov 2026; emergency care shown only where OpenStreetMap records it'],
  'health-trends': ['Sample data', 'Weekly counts are sample data'],
  twin: ['Working', 'Real OpenStreetMap facilities; only four villages in the list'],
  alerts: ['Sample data', 'In-app sample feed; no notifications are sent'],
  abha: ['Planned', 'Explains ABHA; linking needs ABDM sandbox registration'],
};
