// Live AI tests, one call each, to stay inside the Gemini free tier.
// Usage (from app/): node review/ai-test.mjs crop | land | voice
import { chromium } from 'playwright';
import fs from 'node:fs';

const API = 'http://localhost:8787';
const OUT = 'review/walk';
fs.mkdirSync(OUT, { recursive: true });
const which = process.argv[2];

async function post(path, body) {
  const t0 = Date.now();
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  console.log(`HTTP ${res.status} in ${((Date.now() - t0) / 1000).toFixed(1)}s, mode: ${data.mode || '-'}`);
  return data;
}

// Draws onion leaves with yellowing tips and pale lesions (thrips / purple blotch look).
async function drawLeaf(file) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  await page.setContent(`<canvas id="c" width="640" height="480"></canvas><script>
    const c = document.getElementById('c').getContext('2d');
    c.fillStyle = '#6b4f2a'; c.fillRect(0, 0, 640, 480);              // soil
    for (let i = 0; i < 400; i++) { c.fillStyle = 'rgba(40,25,10,0.4)'; c.fillRect(Math.random()*640, Math.random()*480, 3, 3); }
    const leaf = (x, lean) => {
      const g = c.createLinearGradient(x, 470, x + lean, 30);
      g.addColorStop(0, '#2f7d32'); g.addColorStop(0.65, '#4f9a3a'); g.addColorStop(0.82, '#c9b13a'); g.addColorStop(1, '#d8c27a');
      c.fillStyle = g; c.beginPath();
      c.moveTo(x - 14, 470); c.quadraticCurveTo(x + lean * 0.5, 240, x + lean, 30);
      c.quadraticCurveTo(x + lean * 0.5 + 8, 240, x + 14, 470); c.fill();
      for (let k = 0; k < 9; k++) {                                     // pale streaks and spots
        const t = 0.25 + Math.random() * 0.5, px = x + lean * t * 0.9, py = 470 - t * 420;
        c.fillStyle = 'rgba(235,235,215,0.85)'; c.beginPath(); c.ellipse(px, py, 3, 9, 0, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = 'rgba(110,60,110,0.75)'; c.beginPath();             // one purplish lesion
      c.ellipse(x + lean * 0.35, 470 - 0.4 * 420, 6, 14, 0.2, 0, Math.PI * 2); c.fill();
    };
    [[160,-60],[240,-20],[320,10],[400,40],[480,80]].forEach(([x,l]) => leaf(x,l));
  </script>`);
  await page.locator('#c').screenshot({ path: file, type: 'jpeg', quality: 85 });
  await browser.close();
}

if (which === 'crop') {
  const file = `${OUT}/onion-leaf-test.jpg`;
  await drawLeaf(file);
  const b64 = fs.readFileSync(file).toString('base64');
  console.log(`Image ${file}, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
  const data = await post('/api/crop', {
    imageBase64: b64,
    mediaType: 'image/jpeg',
    symptoms: 'कांद्याच्या पानांची टोके पिवळी पडत आहेत आणि पानांवर पांढरे ठिपके आहेत.',
    lang: 'mr',
  });
  console.log('\n' + (data.answer || data.message || data.error));
}

if (which === 'land') {
  const text = `गाव नमुना सात (7/12 उतारा)
गाव: सिन्नर, तालुका: सिन्नर, जिल्हा: नाशिक
भूमापन क्रमांक / गट नंबर: 214/2
भोगवटादाराचे नाव: रमेश भाऊसाहेब पाटील
क्षेत्र: 1.20 हे.आर
तलाठी स्वाक्षरी: (सही) शिक्का: उपलब्ध`;
  const data = await post('/api/land', { text, docType: '7/12' });
  console.log('\n' + JSON.stringify(data.fields || data, null, 2));
}

// End to end through the real page at phone width.
if (which === 'ui-crop') {
  const file = `${OUT}/onion-leaf-test.jpg`;
  if (!fs.existsSync(file)) await drawLeaf(file);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 860 } });
  await page.goto('http://localhost:5173/#crop-photo');
  await page.waitForTimeout(1000);
  await page.setInputFiles('#photo', file);
  await page.locator('#symptoms').fill('कांद्याच्या पानांची टोके पिवळी पडत आहेत आणि पानांवर पांढरे ठिपके आहेत.');
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Check photo' }).click();
  await page.locator('.panel p').first().waitFor({ timeout: 100000 });
  console.log(`Answer shown in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  const shown = await page.locator('.panel p').first().textContent();
  console.log(`Asterisks on screen: ${shown.includes('*') ? 'yes' : 'no'}`);
  await page.screenshot({ path: `${OUT}/phone-crop-live.png`, fullPage: true });
  await browser.close();
}

if (which === 'voice') {
  const data = await post('/api/ask', { question: 'माझ्याकडे 40 क्विंटल कांदा आहे. आज विकावा की दोन महिने साठवावा?', lang: 'mr' });
  console.log('\n' + (data.answer || data.error));
}
