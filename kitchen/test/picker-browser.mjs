// The shared colour popover (v1.8.0, frosting/src/picker.js) in the Frosting panel, in Chromium and Firefox:
//  - panel.js loads picker.js from beside itself when the page didn't; clicking a role's swatch opens the popover instead
//    of the browser's picker (role dialog, non-modal, data-fournee-panel, the role's label, focus inside, kept in the viewport)
//  - the hex field and the browser's colour input inside it edit the draft exactly as the swatch does (onChange fires,
//    the swatch's own fields follow)
//  - the lighter/darker bar: arrow keys move OKLCH lightness only (hue kept), aria-valuenow / aria-valuetext, hatched
//    marks where the colour fails its checks (text on a white background fails near white)
//  - ◐ opens complement, split ×2, triad ×2, analogous ×2; hovering one previews it on the page without changing the
//    draft, leaving puts the draft back, clicking applies it; a suggestion that fails and can't be fitted is faded
//    with its reason and can't be applied
//  - Esc, ✕ and a pointer down outside close it; focus returns to the swatch; only one is open at a time; the swatch toggles
//  - mount() API: roles(), highlight(names | null), openPicker(name, anchor Element | {x, y}), closePicker()
//  - nothing in it is under 12px; when picker.js can't load, the swatch falls back to the browser's picker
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
// picker.js is NOT listed: panel.js must fetch it itself
const page = (title) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<link rel="stylesheet" href="/frosting/dist/frosting.css"><link rel="stylesheet" href="/fontdant/dist/fontdant.css"><link rel="stylesheet" href="/frosting/src/panel.css">
<style>body{margin:0;background:var(--fr-bg);color:var(--fr-text)} #host{max-width:520px;margin-left:auto;padding:12px} #out{position:fixed;left:20px;top:20px;width:200px;height:120px}</style>
${['frosting/dist/tokens.js', 'frosting/src/readability.js', 'frosting/src/fills.js', 'frosting/src/gallery.js', 'frosting/dist/store.js', 'kitchen/src/standards.js', 'frosting/src/panel.js'].map((f) => `<script src="/${f}"></script>`).join('')}
</head><body><div id="out">page</div><div id="host"></div>
<script>window.__errors = []; window.addEventListener('error', function (e) { window.__errors.push(String(e.message)); });
window.__changes = 0; window.p = FrostingPanel.mount(document.getElementById('host'), { onChange: function () { window.__changes++; } });</script></body></html>`;
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/' || u.pathname === '/nopicker') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(page(u.pathname === '/' ? 'picker' : 'nopicker')); return; }
  if (/picker\.js$/.test(u.pathname) && /nopicker/.test(req.headers.referer || '')) { res.writeHead(404); res.end(); return; }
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
  await pg.waitForFunction(() => !!window.FrostingPicker, null, { timeout: 5000 }).catch(() => {});
  ok(await pg.evaluate(() => !!window.FrostingPicker && !!document.querySelector('script[data-fr-picker-auto]')), 'panel.js loaded picker.js from beside itself');

  const css = (k) => pg.evaluate((k) => getComputedStyle(document.documentElement).getPropertyValue('--fr-' + k).trim().toUpperCase(), k);
  const draft = (k) => pg.evaluate((k) => window.p.draft()[k], k);
  const pops = () => pg.$$eval('.fr-pick', (e) => e.length);
  const inPop = () => pg.evaluate(() => !!(document.activeElement && document.activeElement.closest('.fr-pick')));
  const lch = (hex) => pg.evaluate((h) => FrostingFills.oklch(h), hex);

  // opening from a swatch
  const click0 = await pg.evaluate(() => { let prevented = null; document.addEventListener('click', (e) => { if (e.target.matches('[data-k="accent"]')) prevented = e.defaultPrevented; }, { once: true }); window.__prevented = () => prevented; return true; });
  await pg.click('.fr-sw [data-k="accent"]');
  ok(click0 && await pg.evaluate(() => window.__prevented()) === true, 'the swatch click is taken over (the browser picker does not open)');
  ok(await pops() === 1, 'clicking a swatch opens one popover');
  const info = await pg.$eval('.fr-pick', (p) => ({ role: p.getAttribute('role'), modal: p.getAttribute('aria-modal'), panel: p.hasAttribute('data-fournee-panel'), title: p.querySelector('.fr-pick__title').textContent,
    native: !!p.querySelector('input[type=color]'), hex: p.querySelector('[data-pick-hex]').value, r: p.getBoundingClientRect().toJSON() }));
  ok(info.role === 'dialog' && info.modal !== 'true' && info.panel, 'a non-modal dialog marked data-fournee-panel: ' + JSON.stringify(info));
  ok(/accent/i.test(info.title), 'the title is the role label: ' + info.title);
  ok(info.native, 'the browser colour input lives inside the popover');
  ok(info.hex.toUpperCase() === (await draft('accent')), 'the hex field shows the role\'s colour');
  ok(info.r.left >= 0 && info.r.top >= 0 && info.r.right <= 1200 && info.r.bottom <= 900, 'inside the viewport: ' + JSON.stringify(info.r));
  const sw = await pg.$eval('.fr-sw [data-k="accent"]', (i) => i.getBoundingClientRect().toJSON());
  ok(info.r.right <= sw.left + 1 || info.r.left >= sw.right - 1 || info.r.top >= sw.bottom - 1, 'beside the swatch, not on top of it');
  ok(await inPop(), 'focus goes into the popover');
  const small = await pg.$$eval('.fr-pick, .fr-pick *', (els) => els.filter((e) => (e.textContent || '').trim() && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.className + ' ' + getComputedStyle(e).fontSize));
  ok(!small.length, 'nothing under 12px: ' + small.join(', '));

  // the hex field edits the draft like the swatch does
  const changes0 = await pg.evaluate(() => window.__changes);
  await pg.fill('.fr-pick [data-pick-hex]', '#1F3FBF');
  ok(await draft('accent') === '#1F3FBF' && await css('accent') === '#1F3FBF', 'typing a hex in the popover sets the role: ' + await css('accent'));
  ok(await pg.evaluate(() => window.__changes) > changes0, 'onChange fires (Save draft, the publish dot keep working)');
  ok((await pg.$eval('.fr-sw [data-hex="accent"]', (i) => i.value)).toUpperCase() === '#1F3FBF', 'the swatch\'s own hex follows');
  // the browser colour input inside it
  await pg.$eval('.fr-pick input[type=color]', (i) => { i.value = '#c8402f'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  ok(await draft('accent') === '#C8402F', 'the colour input inside the popover sets the role');

  // the lighter/darker bar
  const bar = '.fr-pick [data-pick-bar]';
  ok(await pg.$eval(bar, (b) => b.getAttribute('role') === 'slider' && b.getAttribute('aria-orientation') === 'vertical'), 'the bar is a vertical slider');
  const v0 = +(await pg.$eval(bar, (b) => b.getAttribute('aria-valuenow')));
  const h0 = await lch(await draft('accent'));
  await pg.focus(bar);
  for (let i = 0; i < 8; i++) await pg.keyboard.press('ArrowUp');
  const v1 = +(await pg.$eval(bar, (b) => b.getAttribute('aria-valuenow')));
  const h1 = await lch(await draft('accent'));
  ok(v1 === v0 + 8, `ArrowUp ×8 moves the bar up 8 (${v0} → ${v1})`);
  ok(h1[0] > h0[0] + 0.06, `lighter means higher OKLCH lightness (${h0[0].toFixed(3)} → ${h1[0].toFixed(3)})`);
  ok(Math.abs(((h1[2] - h0[2] + 540) % 360) - 180) < 3, `the hue stays put (${h0[2].toFixed(1)} → ${h1[2].toFixed(1)})`);
  ok(/Lightness \d+/.test(await pg.$eval(bar, (b) => b.getAttribute('aria-valuetext'))), 'aria-valuetext names the lightness');
  ok(/L \d+/.test(await pg.textContent('.fr-pick [data-pick-lval]')), 'the current value is shown');
  await pg.keyboard.press('ArrowDown');
  ok(+(await pg.$eval(bar, (b) => b.getAttribute('aria-valuenow'))) === v1 - 1, 'ArrowDown moves it down');
  // dragging the bar
  const br = await pg.$eval(bar, (b) => b.getBoundingClientRect().toJSON());
  await pg.mouse.move(br.left + br.width / 2, br.top + br.height * 0.8); await pg.mouse.down();
  await pg.mouse.move(br.left + br.width / 2, br.top + br.height * 0.7); await pg.mouse.up();
  const vd = +(await pg.$eval(bar, (b) => b.getAttribute('aria-valuenow')));
  ok(vd >= 25 && vd <= 35, 'dragging the bar sets lightness from the pointer: ' + vd);
  ok(await pops() === 1, 'dragging inside the popover keeps it open');

  // Esc closes and focus returns to the swatch
  await pg.keyboard.press('Escape');
  ok(await pops() === 0, 'Esc closes it');
  ok(await pg.evaluate(() => document.activeElement && document.activeElement.matches('.fr-sw [data-k="accent"]')), 'focus goes back to the swatch');

  // marks where it fails: text on a white background fails near white
  await pg.evaluate(() => window.p.openPicker('text'));
  const marks = await pg.$$eval('.fr-pick .fr-pick__fail', (els) => els.map((e) => ({ b: parseFloat(e.style.bottom), h: parseFloat(e.style.height) })));
  ok(marks.length >= 1 && marks.some((m) => m.b + m.h > 99), 'the bar marks where text stops passing (the light end): ' + JSON.stringify(marks));
  ok(marks.every((m) => m.b > 20), 'and not the dark end: ' + JSON.stringify(marks));
  const textBefore = await draft('text');
  await pg.focus(bar); await pg.keyboard.press('End');
  ok(await draft('text') === '#FFFFFF' && /fails/.test(await pg.$eval(bar, (b) => b.getAttribute('aria-valuetext'))), 'End goes to white, and the bar says it fails');
  ok(/needs/.test(await pg.textContent('.fr-pick [data-pick-status]')), 'the status says why: ' + await pg.textContent('.fr-pick [data-pick-status]'));
  await pg.fill('.fr-pick [data-pick-hex]', textBefore);
  // ✕ closes
  await pg.click('.fr-pick [data-pick-close]');
  ok(await pops() === 0, '✕ closes it');

  // ◐ colour theory
  await pg.click('.fr-sw [data-k="accent"]');
  await pg.fill('.fr-pick [data-pick-hex]', '#2E7D4F');
  ok(await pg.isHidden('.fr-pick [data-pick-strip]'), 'the strip starts closed');
  await pg.click('.fr-pick [data-pick-harm]');
  ok(await pg.$eval('.fr-pick [data-pick-harm]', (b) => b.getAttribute('aria-pressed')) === 'true', '◐ shows pressed');
  const chips = await pg.$$eval('.fr-pick [data-pick-chip]', (c) => c.map((x) => ({ hex: x.getAttribute('data-pick-chip'), failed: x.classList.contains('is-failed'), label: x.getAttribute('aria-label') })));
  ok(chips.length === 7, '7 suggestions: complement, split ×2, triad ×2, analogous ×2 (' + chips.length + ')');
  ok(['Complement', 'Split complement 1', 'Split complement 2', 'Triad 1', 'Triad 2', 'Analogous 1', 'Analogous 2'].every((n, i) => chips[i] && chips[i].label.startsWith(n)), 'named in order: ' + chips.map((c) => c.label).join(' | '));
  const good = chips.find((c) => !c.failed && c.hex !== '#2E7D4F');
  ok(!!good, 'at least one suggestion can be used');
  if (good) {
    const checks = await pg.evaluate((h) => { const d = Object.assign({}, window.p.draft(), { accent: h }); return FrostingColor.check(FrostingColor.complete(d), FrostingColor.contracts().filter((c) => c.level !== 'warn' && (c.role === 'accent' || c.against === 'accent'))).filter((r) => !r.ok).length; }, good.hex);
    ok(checks === 0, 'a usable suggestion already passes the role\'s checks (' + good.hex + ')');
    await pg.hover(`.fr-pick [data-pick-chip="${good.hex}"]`);
    ok(await css('accent') === good.hex && await draft('accent') === '#2E7D4F', 'hovering a suggestion previews it on the page without changing the draft');
    await pg.hover('.fr-pick .fr-pick__title');
    ok(await css('accent') === '#2E7D4F', 'leaving it puts the draft back: ' + await css('accent'));
    await pg.click(`.fr-pick [data-pick-chip="${good.hex}"]`);
    ok(await draft('accent') === good.hex && await css('accent') === good.hex, 'clicking a suggestion applies it');
    ok(await pops() === 1, 'and the popover stays open');
  }
  // pointer down outside closes
  await pg.mouse.click(60, 60);
  ok(await pops() === 0, 'a click outside closes it');
  ok(await pg.$eval('#out', (e) => e.textContent) === 'page', 'the page is untouched');

  // the same swatch toggles; only one open at a time
  await pg.click('.fr-sw [data-k="accent"]');
  await pg.click('.fr-sw [data-k="accent"]');
  ok(await pops() === 0, 'clicking the same swatch again closes it');
  await pg.click('.fr-sw [data-k="accent"]');
  await pg.click('.fr-sw [data-k="bg"]');
  ok(await pops() === 1 && /background/i.test(await pg.textContent('.fr-pick__title')), 'another swatch swaps it: one open at a time');
  await pg.keyboard.press('Escape');

  // a suggestion that fails and can't be fitted is faded with its reason, and does nothing
  const faded = await pg.evaluate(() => {
    const commits = [];
    const h = FrostingPicker.open({ anchor: { x: 300, y: 300 }, hex: '#2E7D4F', label: 'Test', check: (x) => (x === '#2E7D4F' ? { ok: true } : { ok: false, reason: 'Nope 1.2:1 (needs 4.5)' }), fit: () => null, onCommit: (x) => commits.push(x) });
    document.querySelector('.fr-pick [data-pick-harm]').click();
    const cs = [...document.querySelectorAll('.fr-pick [data-pick-chip]')];
    cs[0].click();
    const out = { n: cs.length, failed: cs.filter((c) => c.classList.contains('is-failed') && c.getAttribute('aria-disabled') === 'true').length, label: cs[0].getAttribute('aria-label'), title: cs[0].title, op: getComputedStyle(cs[0]).opacity, commits: commits.length,
      r: document.querySelector('.fr-pick').getBoundingClientRect().toJSON() };
    h.close(); return out;
  });
  ok(faded.n === 7 && faded.failed === 7, 'failing suggestions are marked failed and aria-disabled: ' + JSON.stringify(faded));
  ok(/Nope 1\.2:1/.test(faded.label) && /Nope/.test(faded.title), 'the reason is in its label and title');
  ok(+faded.op < 0.6, 'and it is faded: ' + faded.op);
  ok(faded.commits === 0, 'clicking a failed suggestion does nothing');
  ok(Math.abs(faded.r.left - 308) < 2 && Math.abs(faded.r.top - 308) < 2, 'at {x, y} it opens just below-right of the point: ' + JSON.stringify(faded.r));

  // the mount() API
  const rs = await pg.evaluate(() => window.p.roles());
  ok(Array.isArray(rs) && rs.length === await pg.$$eval('.fr-sw [data-k]', (e) => e.length) && rs.every((r) => r.name && r.label && /^#[0-9A-F]{6}$/i.test(r.hex)), 'roles() lists the shown roles with name, label and hex');
  ok(rs.find((r) => r.name === 'accent').hex === await draft('accent'), 'roles() gives the draft values');
  await pg.evaluate(() => window.p.highlight(['accent', 'text']));
  ok(JSON.stringify(await pg.$$eval('.fr-sw.is-pointed [data-k]', (e) => e.map((x) => x.getAttribute('data-k')).sort())) === '["accent","text"]', 'highlight(names) marks those rows is-pointed');
  await pg.evaluate(() => window.p.highlight(['muted']));
  ok(JSON.stringify(await pg.$$eval('.fr-sw.is-pointed [data-k]', (e) => e.map((x) => x.getAttribute('data-k')))) === '["muted"]', 'and clears the others');
  await pg.click('.fr-sw [data-k="accent"]'); await pg.fill('.fr-pick [data-pick-hex]', '#1F3FBF'); await pg.keyboard.press('Enter');
  ok(await pg.$eval('.fr-sw:has([data-k="muted"])', (s) => s.classList.contains('is-pointed')), 'the highlight survives a repaint of the swatches');
  await pg.keyboard.press('Escape');
  await pg.evaluate(() => window.p.highlight(null));
  ok(await pg.$$eval('.fr-sw.is-pointed', (e) => e.length) === 0, 'highlight(null) clears');
  await pg.evaluate(() => window.p.openPicker('accent', { x: 1195, y: 895 }));
  const edge = await pg.$eval('.fr-pick', (p) => p.getBoundingClientRect().toJSON());
  ok(edge.right <= 1200 && edge.bottom <= 900 && edge.left >= 0 && edge.top >= 0, 'openPicker at the corner stays inside the viewport: ' + JSON.stringify(edge));
  await pg.evaluate(() => window.p.closePicker());
  ok(await pops() === 0, 'closePicker() closes it');
  const elAnchor = await pg.evaluate(() => { window.p.openPicker('bg', document.getElementById('out')); const r = document.querySelector('.fr-pick').getBoundingClientRect(); const a = document.getElementById('out').getBoundingClientRect(); window.p.closePicker(); return { pl: r.left, ar: a.right }; });
  ok(elAnchor.pl >= elAnchor.ar, 'openPicker beside an element on the page: ' + JSON.stringify(elAnchor));

  // v1.8.1: a panel inside a modal dialog (the page behind is inert): the popover opens inside the dialog and can be used
  await pg.evaluate(() => { const d = document.createElement('dialog'); d.id = 'modal'; d.style.maxHeight = '90vh'; document.body.appendChild(d); d.appendChild(document.getElementById('host')); d.showModal(); });
  await pg.click('#modal .fr-sw [data-k="accent"]');
  const inModal = await pg.evaluate(() => { const pop = document.querySelector('.fr-pick'); if (!pop) return null; const r = pop.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + 12); return { inDialog: !!pop.closest('#modal'), hit: !!(at && at.closest('.fr-pick')), fits: r.bottom <= innerHeight + 1 }; });
  ok(inModal && inModal.inDialog, 'in a modal dialog the popover opens inside it: ' + JSON.stringify(inModal));
  ok(inModal && inModal.hit, 'and it can be clicked, not hidden behind the inert page');
  ok(inModal && inModal.fits, 'and it fits the window');
  await pg.keyboard.press('Escape');
  ok(await pg.evaluate(() => document.getElementById('modal').open), 'Esc closes the popover, not the dialog');
  await pg.evaluate(() => { const d = document.getElementById('modal'); d.close(); document.body.appendChild(document.getElementById('host')); d.remove(); });

  const errs = await pg.evaluate(() => window.__errors);
  ok(!errs.length && !pageErrors.length, 'no page errors: ' + errs.concat(pageErrors));

  // without picker.js: the browser's own picker
  await pg.goto(base + '/nopicker');
  await pg.evaluate(() => window.p.ready);
  await pg.waitForTimeout(300);
  const fb = await pg.evaluate(() => { let prevented = null; document.addEventListener('click', (e) => { prevented = e.defaultPrevented; }, { once: true }); document.querySelector('.fr-sw [data-k="accent"]').click(); return { picker: !!window.FrostingPicker, pops: document.querySelectorAll('.fr-pick').length, prevented }; });
  ok(!fb.picker && fb.pops === 0 && fb.prevented === false, 'without picker.js the swatch keeps the browser picker: ' + JSON.stringify(fb));
  ok(await pg.evaluate(() => window.p.openPicker('accent')) === null, 'and openPicker() returns null');

  await browser.close();
  console.log((fails ? 'FAIL' : 'PASS') + `: the colour popover in ${name}`);
}
server.close();
if (fails) process.exit(1);
