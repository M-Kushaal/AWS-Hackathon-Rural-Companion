// Checks for src/lib/landParse.js. Usage (from app/): node tests/land-parse.test.mjs
import { normSurvey, words, overlap, parseArea } from '../src/lib/landParse.js';

let failed = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${JSON.stringify(got)}${ok ? '' : ` (want ${JSON.stringify(want)})`}`);
};
const near = (label, got, want) => eq(label, Math.round(got * 100) / 100, want);

// Survey numbers
eq('12/2 vs 122 differ', normSurvey('12/2') === normSurvey('122'), false);
eq('Gat No. 214/2 = २१४/२', normSurvey('Gat No. 214/2') === normSurvey('२१४/२'), true);
eq('गट नं. २१४/२ = 214/2', normSurvey('गट नं. २१४/२') === normSurvey('214/2'), true);
eq('214 / 2 = 214/2', normSurvey('214 / 2') === normSurvey('214/2'), true);
eq('12/2A = 12/2a', normSurvey('12/2A') === normSurvey('12/2a'), true);
eq('12/2 vs 12/2A differ', normSurvey('12/2') === normSurvey('12/2A'), false);
eq('214-2 = 214/2', normSurvey('214-2') === normSurvey('214/2'), true);

// Names in Devanagari
eq('words of रमेश पाटील', words('रमेश पाटील'), ['रमेश', 'पाटील']);
near('overlap रमेश भाऊसाहेब पाटील vs पाटील रमेश', overlap('रमेश भाऊसाहेब पाटील', 'पाटील रमेश'), 0.67);
near('overlap रमेश पाटील vs सुरेश पाटील', overlap('रमेश पाटील', 'सुरेश पाटील'), 0.5);

eq('duplicate owner tokens match only once', overlap('Ram Ram', 'Ram Kumar'), 0.5);
eq('owner overlap is symmetric', overlap('Ram Kumar', 'Ram Ram'), 0.5);
eq('reordered names retain a full match', overlap('Patil Ramesh', 'Ramesh Patil'), 1);

// Areas, in ares
near('0.40 H.R.', parseArea('0.40 H.R.').ares, 40);
near('1.20 हे.आर', parseArea('1.20 हे.आर').ares, 120);
near('१.२० हे.आर', parseArea('१.२० हे.आर').ares, 120);
near('1-20-00', parseArea('1-20-00').ares, 120);
near('0-40-50', parseArea('0-40-50').ares, 40.5);
near('1.20.00', parseArea('1.20.00').ares, 120);
near('1.20 hectare', parseArea('1.20 hectare').ares, 120);
near('120 R', parseArea('120 R').ares, 120);
near('3 acre', parseArea('3 acre').ares, 121.41);
near('12 guntha', parseArea('12 guntha').ares, 12.14);
eq('1.20 with no unit has no unit', parseArea('1.20').unit, false);
near('compound hectares and ares', parseArea('1 hectare 20 are').ares, 120);
near('compound acres and guntha', parseArea('1 acre 20 guntha').ares, 60.7);
near('fractional acre', parseArea('1/2 acre').ares, 20.23);
near('square metres', parseArea('120 square metres')?.ares, 1.2);
near('Hindi hectare', parseArea('१ हेक्टेयर २० आर')?.ares, 120);
eq('negative areas are unclear', parseArea('-3 acre'), null);
eq('division by zero is unclear', parseArea('1/0 acre'), null);
eq('unlabelled compound area is unclear', parseArea('1 hectare 20'), null);
eq('unconsumed text is unclear', parseArea('1 hectare of 2 hectares'), null);
eq('malformed H-R-P is unclear', parseArea('1-120-00'), null);

console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
