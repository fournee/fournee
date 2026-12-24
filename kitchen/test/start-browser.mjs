// v1.9: start from a picture or a web address, then variations, in the Frosting panel's steps mode, in Chromium and Firefox:
//  - panel.js loads extract.js from beside itself (like picker.js); the drop area shows; the address box shows unless siteColours is false
//  - dropping a logo (two inks on white) puts its inks in the colour pins (not the white), shows them as found chips,
//    builds, and fills "Variations of …" with six cards, the first "As built"
//  - Range: starts at "Just these colours"; More moves it one notch; Pin stops it; the slider sets it
//  - a variation card wears its colours; Greys + one colour leaves only the accent and button colourful
//  - More like this on a ready-made look fills the row from that look
//  - a web address goes to <siteColours>/colours and its colours become the pins; a failing site says to use a screenshot
//  - nothing new is under 12px; no page errors
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../fontdant/package.json', import.meta.url));
const pw = require('playwright');
const only = process.argv[2];
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2' };
// extract.js is NOT listed: panel.js must fetch it itself
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'">`;
const page = (site, csp) => `<!doctype html><html lang="en"><head><meta charset="utf-8">${csp ? CSP : ''}<title>start</title>
<link rel="stylesheet" href="/frosting/dist/frosting.css"><link rel="stylesheet" href="/fontdant/dist/fontdant.css"><link rel="stylesheet" href="/frosting/src/panel.css">
<style>body{margin:0;background:var(--fr-bg);color:var(--fr-text)} #host{max-width:560px;margin-left:auto;padding:12px}</style>
${['frosting/dist/tokens.js', 'frosting/src/readability.js', 'frosting/src/fills.js', 'frosting/src/gallery.js', 'frosting/dist/store.js', 'kitchen/src/standards.js', 'frosting/src/panel.js'].map((f) => `<script src="/${f}"></script>`).join('')}
</head><body><div id="host"></div>
<script>window.p = FrostingPanel.mount(document.getElementById('host'), { steps: true, siteColours: ${site ? "location.origin + '/w'" : 'false'} });</script></body></html>`;
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/' || u.pathname === '/nosite' || u.pathname === '/strict') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(page(u.pathname === '/', u.pathname === '/strict')); return; }
  if (u.pathname === '/w/colours') {   // a stand-in for the fournee-colours Worker
    const bad = /broken/.test(u.searchParams.get('url') || '');
    res.writeHead(bad ? 502 : 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(bad ? { error: { code: 'fetch_failed', message: 'Couldn\'t read that site.' } } : { data: { colours: [{ hex: '#123456', share: 0.5 }, { hex: '#FF8800', share: 0.3 }], logo: null } }));
    return;
  }
  try { const d = await readFile(join(root, decodeURIComponent(u.pathname))); res.writeHead(200, { 'content-type': types[extname(u.pathname)] || 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('  FAIL ' + m); } };

for (const name of only ? [only] : ['chromium', 'firefox']) {
  const browser = await pw[name].launch();
  const pg = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const pageErrors = []; pg.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  await pg.goto(base + '/');
  await pg.evaluate(() => window.p.ready);
  await pg.waitForFunction(() => !!window.FrostingExtract, null, { timeout: 5000 }).catch(() => {});
  ok(await pg.evaluate(() => !!window.FrostingExtract && !!document.querySelector('script[data-fr-extract-auto]')), `${name}: panel.js loaded extract.js from beside itself`);
  ok(await pg.isVisible('[data-drop]'), `${name}: the drop area shows`);
  ok(await pg.isVisible('[data-site]'), `${name}: the address box shows with siteColours`);

  const pins = () => pg.$$eval('[data-pinx]', (e) => e.map((i) => i.value.toUpperCase()));
  const chroma = (hex) => pg.evaluate((h) => FrostingFills.oklch(h)[1], hex);
  const dist = (a, b) => pg.evaluate(([a, b]) => { const p = FrostingFills.oklab(a), q = FrostingFills.oklab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }, [a, b]);

  // drop a logo: two inks on white
  await pg.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 160; c.height = 80;
    const x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, 160, 80);
    x.fillStyle = '#0B3D91'; x.fillRect(20, 15, 50, 50); x.fillStyle = '#E4002B'; x.fillRect(90, 15, 50, 50);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'acme-logo.png', { type: 'image/png' }));
    document.querySelector('[data-drop]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await pg.waitForSelector('[data-vars]:not([hidden])', { timeout: 5000 }).catch(() => {});
  const got = await pins();
  const hasInk = async (ink) => { for (const h of got) if (await dist(h, ink) < 0.06) return true; return false; };
  ok(await hasInk('#0B3D91') && await hasInk('#E4002B'), `${name}: the logo's two inks became pins (${got})`);
  ok(!got.includes('#FFFFFF'), `${name}: the white backdrop is not a pin`);
  ok(await pg.$$eval('.fr-found__sw', (e) => e.length) >= 2, `${name}: found colours show as chips`);
  ok(/acme-logo\.png/.test(await pg.textContent('[data-buildnote]')), `${name}: the note says it was built from the picture`);
  ok(/acme-logo\.png/.test(await pg.textContent('[data-varstitle]')), `${name}: the variations are titled for the picture`);
  ok(await pg.$$eval('[data-vargrid] .fr-pal__card', (e) => e.length) === 6, `${name}: six variation cards`);
  ok(/As built/.test(await pg.textContent('[data-vargrid] .fr-pal__card')), `${name}: the first card is the plain build`);

  // Range, More, Pin
  const label = () => pg.textContent('[data-rangelabel]');
  ok((await label()) === 'Just these colours', `${name}: Range starts at Just these colours`);
  await pg.click('[data-varmore]');
  ok((await label()) === 'Close' && (await pg.inputValue('[data-range]')) === '1', `${name}: More moves Range one notch`);
  await pg.click('[data-rangepin]');
  await pg.click('[data-varmore]');
  ok((await label()) === 'Close', `${name}: Pin keeps Range where it is`);
  await pg.fill('[data-range]', '4');
  ok((await label()) === 'Three-way', `${name}: the slider sets Range`);
  ok(await pg.$$eval('[data-vargrid] .fr-pal__card', (e) => e.length) === 6, `${name}: still six cards after rolling`);

  // a variation card, then Greys + one colour
  const before = await pg.evaluate(() => JSON.stringify(window.p.draft()));
  await pg.click('[data-vargrid] [data-varpick="2"]');
  ok((await pg.evaluate(() => JSON.stringify(window.p.draft()))) !== before, `${name}: a variation card wears its colours`);
  ok(await pg.getAttribute('[data-vargrid] [data-varpick="2"]', 'aria-pressed') === 'true', `${name}: the worn variation is marked`);
  await pg.click('[data-mono]');
  const d = await pg.evaluate(() => window.p.draft());
  ok(await chroma(d.bg) < 0.02 && await chroma(d.surface) < 0.02 && await chroma(d.text) < 0.02, `${name}: Greys + one colour: background, surface and text are grey`);
  ok(await chroma(d.accent) > 0.04 || await chroma(d.button) > 0.04, `${name}: Greys + one colour keeps one colour on the accent or button`);

  // More like this
  await pg.hover('#host [data-grid] .fr-pal__favwrap');
  const look = await pg.textContent('#host [data-grid] .fr-pal__favwrap b');
  await pg.click('#host [data-grid] [data-like="0"]');
  ok((await pg.textContent('[data-varstitle]')).includes(look), `${name}: More like this titles the row for ${look}`);
  ok(await pg.$$eval('[data-vargrid] .fr-pal__card', (e) => e.length) === 6, `${name}: More like this gives six looks`);

  // a web address
  await pg.fill('[data-siteurl]', 'client.example');
  await pg.click('[data-site] button[type=submit]');
  await pg.waitForFunction(() => /client\.example/.test(document.querySelector('[data-varstitle]').textContent), null, { timeout: 5000 }).catch(() => {});
  ok((await pins()).includes('#FF8800'), `${name}: the site's colours became pins (${await pins()})`);
  await pg.fill('[data-siteurl]', 'https://broken.example');
  await pg.click('[data-site] button[type=submit]');
  await pg.waitForFunction(() => /screenshot/.test(document.querySelector('[data-flash]').textContent), null, { timeout: 5000 }).catch(() => {});
  ok(/screenshot/.test(await pg.textContent('[data-flash]')), `${name}: a failing site suggests a screenshot`);

  // sizes
  const small = await pg.$$eval('.fr-drop, .fr-drop *, .fr-site *, .fr-found *, .fr-vars *, .fr-pal__like', (els) => els.filter((e) => e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.className || e.tagName));
  ok(!small.length, `${name}: nothing new under 12px (${small})`);

  // without siteColours: no address box
  await pg.goto(base + '/nosite');
  await pg.evaluate(() => window.p.ready);
  ok(!(await pg.isVisible('[data-site]')), `${name}: no address box without siteColours`);

  ok(!pageErrors.length, `${name}: no page errors (${pageErrors})`);
  // a strict app (Front Desk's rules: img-src 'self' data:, no blob:) still reads a dropped picture
  const strict = await browser.newPage(); const cspErr = []; strict.on('pageerror', (e) => cspErr.push(String(e.message || e)));
  await strict.goto(base + '/strict'); await strict.evaluate(() => window.p.ready);
  await strict.waitForFunction(() => !!window.FrostingExtract, null, { timeout: 5000 }).catch(() => {});
  await strict.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 160; c.height = 80;
    const x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, 160, 80); x.fillStyle = '#0B3D91'; x.fillRect(20, 15, 50, 50); x.fillStyle = '#E4002B'; x.fillRect(90, 15, 50, 50);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'acme-logo.png', { type: 'image/png' }));
    document.querySelector('[data-drop]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await strict.waitForSelector('[data-vars]:not([hidden])', { timeout: 5000 }).catch(() => {});
  ok(await strict.isVisible('[data-vars]'), `${name}: under a strict Content-Security-Policy (no blob:) a dropped logo still builds`);
  ok(!cspErr.length, `${name}: no page errors under the strict policy (${cspErr})`);
  await strict.close();
  await browser.close();
}
server.close();
console.log(fails ? `start-browser: ${fails} failed` : 'start-browser: all passed');
process.exit(fails ? 1 : 0);
