// Point at it, change it (v1.8.0, kitchen/src/point.js) in real browsers (Chromium and Firefox), on the steps panel:
//  - hovering an element on the page shows a label beside the pointer naming its role, and asks the panel to highlight it
//  - right-click opens the colour popover for that role (frost.openPicker); Shift+right-click is left to the browser
//  - two roles with the same colour: the label names both, right-click asks which one (Esc closes, a click picks)
//  - data-fr-role on the element (or an ancestor) wins over colour matching
//  - nothing happens inside the panel; hold to compare still works; "Label colours on hover" (fournee.pointlabel) turns it off
// The Frosting panel's roles() / highlight() / openPicker() may not exist yet: the test wraps them with spies (calling
// through when they are there).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../fontdant/package.json', import.meta.url));
const pw = require('playwright');
const only = process.argv[2];
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try { const d = await readFile(join(root, decodeURIComponent(u.pathname))); res.writeHead(200, { 'content-type': types[extname(u.pathname)] || 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;
let failures = 0;
const ok = (cond, msg) => { if (!cond) { failures++; console.log('  FAIL ' + msg); } };

// after the panel is ready: spies on the Frosting panel, and a few elements on the page (left of the panel)
const setup = () => {
  const f = window.steps.frosting(), N = window.KitchenPoint.norm, html = document.documentElement;
  // the panel as an app's drawer: fixed, scrolling itself (so highlighting a row never scrolls the page)
  document.querySelector('.pull').style.cssText = 'position:fixed; top:0; right:0; width:520px; height:100vh; overflow:auto;';
  window.__hl = []; window.__op = [];
  const realHl = f.highlight, realOp = f.openPicker;
  f.highlight = function (n) { window.__hl.push(n); if (realHl) return realHl.call(f, n); };
  f.openPicker = function (n, a) { window.__op.push([n, a]); if (realOp) return realOp.call(f, n, a); };
  const list = f.roles ? f.roles() : window.FrostingGallery.roles().map((r) => ({ name: r.name, label: r.label, hex: getComputedStyle(html).getPropertyValue('--fr-' + r.name).trim() }));
  const byHex = {};
  list.forEach((r) => { const x = N(r.hex); if (x) (byHex[x] = byHex[x] || []).push(r.name); });
  const solo = list.find((r) => N(r.hex) && byHex[N(r.hex)].length === 1 && r.name !== 'bg' && r.name !== 'text');
  const shared = Object.values(byHex).find((names) => names.length >= 2 && names.indexOf('bg') < 0 && names.indexOf('text') < 0);
  const box = document.createElement('div');
  box.id = 'pt'; box.style.cssText = 'position:absolute; left:20px; top:120px; width:300px;';
  box.innerHTML =
    '<div id="pt-one" style="height:40px; margin-bottom:20px; background: var(--fr-' + solo.name + ')"></div>' +
    '<div id="pt-two" style="height:40px; margin-bottom:20px; background: var(--fr-' + shared[0] + ')"></div>' +
    '<div id="pt-tag" data-fr-role="tag-1 accent" style="height:40px; margin-bottom:20px; background: var(--fr-' + solo.name + ')"><span id="pt-tag-in" style="display:inline-block; width:20px; height:20px"></span></div>' +
    '<div id="pt-clear" style="height:40px; background: transparent"></div>';
  document.body.appendChild(box);
  window.__menuPrevented = null;
  window.addEventListener('contextmenu', (e) => { window.__menuPrevented = e.defaultPrevented; e.preventDefault(); });   // keep a real menu from opening
  // ^ runs after point.js (a capture listener on document), so it sees what point.js decided
  const label = (n) => (list.find((r) => r.name === n) || {}).label || n;
  return { solo: solo.name, soloLabel: label(solo.name), shared, sharedLabels: shared.map(label) };
};

for (const name of only ? [only] : ['chromium', 'firefox']) {
  const browser = await pw[name].launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  const open = async () => {
    await page.waitForFunction(() => window.steps && document.querySelector('.fr-pal__card[data-pick]'));
    await page.evaluate(() => window.steps.ready);
    await page.waitForFunction(() => window.steps.point && window.steps.point());
  };
  await page.goto(base + '/kitchen/test/steps.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await open();
  let fx = await page.evaluate(setup);

  const centre = async (sel) => { const b = await page.locator(sel).boundingBox(); return [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)]; };
  const hover = async (sel) => { const [x, y] = await centre(sel); await page.mouse.move(x - 3, y - 3); await page.mouse.move(x, y, { steps: 3 }); await page.waitForTimeout(80); return [x, y]; };
  const labelText = () => page.evaluate(() => { const l = document.querySelector('.mise-pointlabel'); return l && l.isConnected ? l.textContent : null; });
  const lastHl = () => page.evaluate(() => window.__hl.length ? window.__hl[window.__hl.length - 1] : 'none');
  const rightClick = async (sel, shift) => {
    const [x, y] = await hover(sel);
    await page.evaluate(() => { window.__menuPrevented = null; });
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.click(x, y, { button: 'right' });
    if (shift) await page.keyboard.up('Shift');
    await page.waitForTimeout(80);
    return page.evaluate(() => window.__menuPrevented);
  };

  ok(await page.evaluate(() => typeof window.KitchenPoint === 'object' && typeof window.KitchenPoint.mount === 'function'), 'KitchenPoint is loaded');
  ok(await page.isVisible('[data-peekhint] [data-pointlabel]'), 'the hint has a "Label colours on hover" checkbox');
  ok(/Label colours on hover/.test(await page.textContent('[data-peekhint]').catch(() => '')), 'the checkbox says Label colours on hover');
  ok(await page.$eval('[data-pointlabel]', (c) => c.checked).catch(() => false), 'it is on by default');

  // 1. hover a known element: the label names its role, beside the pointer, and the panel is asked to highlight it
  const [hx, hy] = await hover('#pt-one');
  ok(await labelText() === fx.soloLabel, `hovering a ${fx.solo} element labels it "${fx.soloLabel}": ${await labelText()}`);
  ok(JSON.stringify(await lastHl()) === JSON.stringify([fx.solo]), 'the panel is asked to highlight ' + fx.solo + ': ' + JSON.stringify(await lastHl()));
  const lb = await page.evaluate(() => { const r = document.querySelector('.mise-pointlabel').getBoundingClientRect(); const cs = getComputedStyle(document.querySelector('.mise-pointlabel')); return { x: r.x, y: r.y, w: r.width, h: r.height, pe: cs.pointerEvents, fs: parseFloat(cs.fontSize), hidden: document.querySelector('.mise-pointlabel').getAttribute('aria-hidden') }; });
  ok(!(hx >= lb.x && hx <= lb.x + lb.w && hy >= lb.y && hy <= lb.y + lb.h), 'the label sits beside the pointer, not under it');
  ok(lb.x >= 0 && lb.y >= 0 && lb.x + lb.w <= 1200 && lb.y + lb.h <= 900, 'the label stays in the viewport');
  ok(lb.pe === 'none' && lb.hidden === 'true', 'the label ignores the pointer and is aria-hidden');
  ok(lb.fs >= 12, 'the label is at least 12px: ' + lb.fs);
  // near the right-hand edge of the page, the label flips to stay in view
  await page.evaluate(() => { const b = document.getElementById('pt'); b.style.left = 'auto'; b.style.right = '0'; b.style.width = '40px'; b.style.zIndex = '99'; b.style.position = 'fixed'; });
  await hover('#pt-one');
  const lb2 = await page.evaluate(() => { const r = document.querySelector('.mise-pointlabel').getBoundingClientRect(); return { x: r.x, w: r.width }; });
  ok(lb2.x + lb2.w <= 1200, 'near the edge the label stays in the viewport');
  await page.evaluate(() => { const b = document.getElementById('pt'); b.style.cssText = 'position:absolute; left:20px; top:120px; width:300px;'; });

  // a transparent element shows its parent's colour; leaving the page clears it
  await hover('#pt-clear');
  ok((await labelText() || '').length > 0, 'a transparent element is labelled by what shows through it: ' + await labelText());

  // 2. right-click: the colour popover for that role
  await page.evaluate(() => { window.__op = []; });
  const prevented = await rightClick('#pt-one');
  ok(prevented === true, 'right-click on a labelled element is taken over (the browser menu is prevented)');
  const op = await page.evaluate(() => window.__op);
  ok(op.length === 1 && op[0][0] === fx.solo && typeof op[0][1].x === 'number' && typeof op[0][1].y === 'number', 'right-click calls openPicker(' + fx.solo + ', {x, y}): ' + JSON.stringify(op));
  await page.evaluate(() => { const f = window.steps.frosting(); if (f.closePicker) f.closePicker(); });

  // 3. Shift+right-click: the browser's own menu
  await page.evaluate(() => { window.__op = []; });
  // (Firefox doesn't even send the page a contextmenu event when Shift is held: null)
  ok(await rightClick('#pt-one', true) !== true, 'Shift+right-click is left to the browser');
  ok((await page.evaluate(() => window.__op)).length === 0, 'Shift+right-click opens no popover');

  // 4. two roles with the same colour: both named, right-click asks which
  await hover('#pt-two');
  const two = await labelText() || '';
  ok(fx.sharedLabels.slice(0, 2).every((l) => two.indexOf(l) >= 0), `two roles, one colour: the label names both (${fx.sharedLabels.join(', ')}): ${two}`);
  const hl2 = await lastHl();
  ok(Array.isArray(hl2) && fx.shared.every((n) => hl2.indexOf(n) >= 0), 'both are highlighted: ' + JSON.stringify(hl2));
  await page.evaluate(() => { window.__op = []; window.__drawerEsc = 0; document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__drawerEsc++; }, true); });
  ok(await rightClick('#pt-two') === true, 'right-click on a shared colour is taken over');
  ok(await page.isVisible('.mise-pointmenu'), 'a chooser opens');
  ok(await page.$$eval('.mise-pointmenu [data-pointrole]', (b) => b.length) === fx.shared.length, 'one button per role');
  ok(await page.$eval('.mise-pointmenu', (m) => m.hasAttribute('data-fournee-panel')), 'the chooser is marked data-fournee-panel');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-pointrole')), 'the first choice has focus');
  await page.keyboard.press('ArrowDown');
  ok(await page.evaluate((n) => document.activeElement.getAttribute('data-pointrole') === n, fx.shared[1]), 'ArrowDown moves to the next choice');
  await page.keyboard.press('Escape');
  ok(await page.$('.mise-pointmenu') === null, 'Escape closes the chooser');
  ok(await page.evaluate(() => window.__drawerEsc) === 0, 'that Escape never reaches a drawer listening on the document');
  ok((await page.evaluate(() => window.__op)).length === 0, 'closing it opens nothing');
  await rightClick('#pt-two');
  await page.mouse.click(5, 880);
  ok(await page.$('.mise-pointmenu') === null, 'a click outside closes the chooser');
  await rightClick('#pt-two');
  await page.click(`.mise-pointmenu [data-pointrole="${fx.shared[1]}"]`);
  const op2 = await page.evaluate(() => window.__op);
  ok(op2.length === 1 && op2[0][0] === fx.shared[1], 'picking a role opens its popover: ' + JSON.stringify(op2));
  ok(await page.$('.mise-pointmenu') === null, 'and the chooser closes');
  await page.evaluate(() => { const f = window.steps.frosting(); if (f.closePicker) f.closePicker(); });

  // 5. data-fr-role wins over colour matching, on the element and its children
  await hover('#pt-tag');
  ok(JSON.stringify(await lastHl()) === JSON.stringify(['tag-1', 'accent']), 'data-fr-role wins: ' + JSON.stringify(await lastHl()));
  ok(/Tag 1/i.test(await labelText() || ''), 'the label names the tagged role: ' + await labelText());
  ok(JSON.stringify(await page.evaluate(() => window.steps.point().match(document.getElementById('pt-tag-in')))) === JSON.stringify(['tag-1', 'accent']), 'a child of a tagged element takes its tag');

  // 6. inside the panel: nothing
  await hover('#pt-one');
  await hover('[data-toppub]');
  ok(await labelText() === null, 'hovering the panel shows no label');
  ok(await lastHl() === null, 'and clears the highlight');
  await page.evaluate(() => { window.__op = []; });
  await rightClick('#mise-tab-fontdant');
  ok((await page.evaluate(() => window.__op)).length === 0, 'right-click inside the panel opens no popover');

  // 7. hold to compare still works, and shows no label while held
  const [ox, oy] = await hover('#pt-one');
  await page.mouse.down();
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.documentElement.getAttribute('data-fournee-peek')) === 'before', 'holding the left button still compares');
  ok(await labelText() === null, 'no label while the button is held');
  await page.mouse.move(ox + 2, oy + 2);
  await page.waitForTimeout(80);
  ok(await labelText() === null, 'no label while peeking, even when the pointer moves');
  await page.mouse.up();
  await page.waitForTimeout(80);
  ok(await page.evaluate(() => !document.documentElement.hasAttribute('data-fournee-peek')), 'letting go ends the compare');

  // 8. the panel shut: nothing, and right-click is the browser's
  await page.evaluate(() => { document.getElementById('mise').parentNode.style.display = 'none'; });
  await page.mouse.move(5, 5);
  await hover('#pt-one');
  ok(await labelText() === null, 'panel shut: no label');
  ok(await rightClick('#pt-one') === false, 'panel shut: right-click is never taken over');
  await page.evaluate(() => { document.getElementById('mise').parentNode.style.display = ''; });

  // 9. Label colours on hover: off
  await page.uncheck('[data-pointlabel]');
  ok(await page.evaluate(() => localStorage.getItem('fournee.pointlabel')) === 'off', 'unticking stores fournee.pointlabel = off');
  await page.mouse.move(5, 5);
  await hover('#pt-one');
  ok(await labelText() === null, 'off: no label');
  ok(await rightClick('#pt-one') === false, 'off: right-click is the browser\'s');
  await page.reload();
  await open();
  fx = await page.evaluate(setup);
  ok(await page.$eval('[data-pointlabel]', (c) => !c.checked), 'off survives a reload');
  await hover('#pt-one');
  ok(await labelText() === null, 'off after a reload: no label');
  await page.check('[data-pointlabel]');
  await hover('#pt-two'); await hover('#pt-one');
  ok(await labelText() === fx.soloLabel, 'ticking it again brings the label back');

  // 9b. passing over the page on the way to the drawer's own buttons does not scroll the drawer; resting does
  const pull = () => page.evaluate(() => document.querySelector('.pull').scrollTop);
  await page.evaluate(() => { document.querySelector('.pull').scrollTop = 0; });
  await page.mouse.move(5, 5); await page.waitForTimeout(800);
  await page.evaluate(() => { document.querySelector('.pull').scrollTop = 0; });
  const one = await page.$eval('#pt-one', (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const esc = await page.evaluate(() => { const r = document.querySelector('#mise-tab-expo').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });   // the drawer's top row, where Esc sits in an app
  await page.mouse.move(one[0], one[1]); await page.waitForTimeout(150);
  await page.mouse.move(esc[0], esc[1], { steps: 5 });
  ok(await pull() === 0, 'passing over the page on the way to Esc leaves the drawer at the top: ' + await pull());
  await page.mouse.move(one[0], one[1]); await page.waitForTimeout(1000);
  ok(await pull() > 0, 'resting on an element scrolls the drawer to its row: ' + await pull());
  await page.mouse.move(5, 5);

  // 10. the panel in the page's flow (it scrolls with the page): highlighting a row never moves the page
  await page.evaluate(() => { document.querySelector('.pull').style.cssText = ''; window.scrollTo(0, 0); });
  await page.mouse.move(5, 5);
  await hover('#pt-two'); await hover('#pt-one');
  ok(await page.evaluate(() => window.scrollY) === 0, 'hovering never scrolls the page: ' + await page.evaluate(() => window.scrollY));
  await page.waitForTimeout(120);
  ok(await labelText() === fx.soloLabel, 'and the label stays: ' + await labelText());

  // 11. destroy
  await page.evaluate(() => window.steps.destroy());
  await page.mouse.move(5, 5);
  await hover('#pt-one');
  ok(await labelText() === null, 'after destroy: no label');

  const errs = await page.evaluate(() => window.__errors || []);
  ok(!errs.length && !pageErrors.length, 'no page errors: ' + errs.concat(pageErrors));
  await browser.close();
  console.log((failures ? 'FAIL' : 'PASS') + `: point at it, change it in ${name}`);
}
server.close();
if (failures) process.exit(1);
