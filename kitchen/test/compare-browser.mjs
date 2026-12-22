// Hold to compare and Publish from any step, in real browsers (Chromium and Firefox):
//  - a Publish button in the tab bar with a dot when something is unpublished; it opens a sheet that sums up
//    Colours, Type and Spec, says whether the checks pass, and publishes, reviews (Expo) or cancels; Escape closes it
//  - holding the left mouse button on the page (not the panel) shows the look from before this step; release puts it back
//    exactly; a quick click never peeks and the click after a long hold does not reach the page
//  - Hold to compare button, the key under Esc (Backquote), the hint with its ✕ and key checkbox, window blur restores
//  - baselines build on each other: Frosting's before is the opening look, Fontdant's before carries the new colours,
//    Expo's before is the published look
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

for (const name of only ? [only] : ['chromium', 'firefox']) {
  const browser = await pw[name].launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  const open = async () => {
    await page.waitForFunction(() => window.steps && document.querySelector('.fr-pal__card[data-pick]'));
    await page.evaluate(() => window.steps.ready);
  };
  await page.goto(base + '/kitchen/test/steps.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await open();

  const bg = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fr-bg').trim().toUpperCase());
  const type = () => page.evaluate(() => (document.getElementById('fontdant-live') || {}).textContent || '');
  const peekAttr = () => page.evaluate(() => document.documentElement.getAttribute('data-fournee-peek'));
  const status = () => page.evaluate(() => (document.querySelector('[data-peekstatus]') || {}).textContent || '');
  // a spot on the page, left of the panel (the panel sits in the right-hand 520px)
  const OUT = [140, 450];
  // hold the left button at (x, y) for ms, read what the page shows while held, then let go
  const hold = async ([x, y], during, ms = 400) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    const r = await during();
    await page.mouse.up();
    await page.waitForTimeout(80);
    return r;
  };
  const shown = async () => ({ attr: await peekAttr(), bg: await bg(), type: await type(), status: await status() });

  // the controls are there on open
  ok(await page.$('.mise-shell__tools [data-toppub]') !== null, 'a Publish button sits in the tab bar tools');
  ok(/Publish/.test(await page.textContent('[data-toppub]').catch(() => '')), 'the tab bar button says Publish');
  ok(await page.isHidden('[data-toppub] [data-pubdot]'), 'no unpublished dot on open');
  ok(await page.$('[data-peekbtn]') !== null && /Hold to compare/.test(await page.textContent('[data-peekbtn]').catch(() => '')), 'a Hold to compare button in the bar');
  ok(await page.$eval('[data-peekbtn]', (b) => b.hasAttribute('aria-pressed')).catch(() => false), 'Hold to compare has aria-pressed');
  ok(await page.isVisible('[data-peekhint]'), 'the hold hint shows when the panel opens');
  const hint = await page.textContent('[data-peekhint]').catch(() => '');
  ok(/Hold/.test(hint) && /key under Esc/.test(hint), 'the hint says Hold and names the key under Esc: ' + hint);
  ok(await page.$('[data-peekhint] [data-peekhintclose], [data-peekhintclose]') !== null, 'the hint has a ✕');
  ok(await page.$eval('[data-peekkey]', (c) => c.checked).catch(() => false), 'the key checkbox is on by default');
  ok(await page.$eval('[data-peekstatus]', (e) => e.getAttribute('role') === 'status').catch(() => false), 'a status line for screen readers');
  ok(await page.evaluate(() => typeof window.steps.peek === 'function' && typeof window.steps.peeking === 'function'), 'steps.peek and steps.peeking exist');

  // 1. Frosting: pick a ready-made look, A → B
  const A = await bg();
  const nCards = await page.$$eval('[data-grid] .fr-pal__card[data-pick]', (c) => c.length);
  for (let i = 0; i < nCards; i++) {
    await page.click(`[data-grid] .fr-pal__card[data-pick="${i}"]`);
    await page.waitForTimeout(50);
    if (await bg() !== A) break;
  }
  const B = await bg();
  ok(B && B !== A, `a ready-made look changes the background (${A} → ${B})`);
  ok(await page.isVisible('[data-toppub] [data-pubdot]'), 'the dot shows after a change');

  // a click counter on the page, outside the panel
  await page.evaluate(([x, y]) => {
    const d = document.createElement('div'); d.id = 'counter';
    d.style.cssText = `position:fixed;left:${x - 100}px;top:${y - 50}px;width:200px;height:100px;z-index:1`;
    d.textContent = 'counter'; window.__clicks = 0; d.addEventListener('click', () => window.__clicks++);
    document.body.appendChild(d);
  }, OUT);

  // a quick click never peeks
  await page.mouse.move(...OUT);
  await page.mouse.down();
  await page.waitForTimeout(50);
  const quick = await peekAttr();
  await page.mouse.up();
  await page.waitForTimeout(350);
  ok(quick === null && await peekAttr() === null, 'a quick click does not peek');
  ok(await page.evaluate(() => window.__clicks) === 1, 'a quick click reaches the page as a click');
  ok(await bg() === B, 'a quick click leaves the look alone');

  // a long hold shows the before, release restores
  const held1 = await hold(OUT, shown);
  ok(held1.attr === 'before', 'holding on the page sets data-fournee-peek="before": ' + held1.attr);
  ok(held1.bg === A, `holding on Frosting shows the opening colours (${held1.bg}, want ${A})`);
  ok(/Showing before/.test(held1.status), 'the status says Showing before: ' + held1.status);
  ok(await peekAttr() === null, 'release removes the peek attribute');
  ok(await bg() === B, 'release restores the current colours exactly');
  ok(await status() === '', 'the status is empty after release');
  ok(await page.evaluate(() => window.__clicks) === 1, 'the click after a long hold does not reach the page');

  // holding on the panel never peeks
  const panelSpot = await page.$eval('[data-body="frosting"] h3', (h) => { const r = h.getBoundingClientRect(); return [r.left + 10, r.top + r.height / 2]; });
  const onPanel = await hold(panelSpot, shown);
  ok(onPanel.attr === null && onPanel.bg === B, 'holding on the panel does not peek');

  // Hold to compare button: peeks at once on pointer down
  const btn = await page.$eval('[data-peekbtn]', (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.move(...btn);
  await page.mouse.down();
  await page.waitForTimeout(40);
  const viaBtn = await shown();
  const pressed = await page.$eval('[data-peekbtn]', (b) => b.getAttribute('aria-pressed'));
  await page.mouse.up();
  await page.waitForTimeout(80);
  ok(viaBtn.attr === 'before' && viaBtn.bg === A, 'pressing Hold to compare peeks at once: ' + JSON.stringify(viaBtn));
  ok(pressed === 'true', 'Hold to compare shows pressed while held: ' + pressed);
  ok(await peekAttr() === null && await bg() === B, 'letting go of Hold to compare restores');

  // the key under Esc
  await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await page.keyboard.down('Backquote');
  await page.waitForTimeout(60);
  const viaKey = await shown();
  await page.keyboard.up('Backquote');
  await page.waitForTimeout(60);
  ok(viaKey.attr === 'before' && viaKey.bg === A, 'holding the key under Esc peeks: ' + JSON.stringify(viaKey));
  ok(await peekAttr() === null && await bg() === B, 'releasing the key restores');
  // ignored while typing
  await page.focus('[data-pinx="0"]');
  await page.keyboard.down('Backquote');
  await page.waitForTimeout(60);
  const inInput = await peekAttr();
  await page.keyboard.up('Backquote');
  ok(inInput === null, 'the key does nothing while typing in a field');
  await page.evaluate(() => document.activeElement.blur());
  ok(await bg() === B, 'still the current look after typing');
  // window blur during a peek restores
  await page.keyboard.down('Backquote');
  await page.waitForTimeout(60);
  const beforeBlur = await peekAttr();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(60);
  ok(beforeBlur === 'before' && await peekAttr() === null && await bg() === B, 'leaving the window during a peek restores');
  await page.keyboard.up('Backquote');
  await page.waitForTimeout(60);
  ok(await peekAttr() === null && await bg() === B, 'no peek left over after the key comes up');
  // the key can be turned off
  await page.setChecked('[data-peekkey]', false);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.down('Backquote');
  await page.waitForTimeout(60);
  const keyOff = await peekAttr();
  await page.keyboard.up('Backquote');
  ok(keyOff === null, 'with the key checkbox off, the key does nothing');
  await page.setChecked('[data-peekkey]', true);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());

  // the API
  await page.evaluate(() => window.steps.peek(true));
  const apiOn = { peeking: await page.evaluate(() => window.steps.peeking()), attr: await peekAttr(), bg: await bg() };
  await page.evaluate(() => window.steps.peek(false));
  ok(apiOn.peeking === true && apiOn.attr === 'before' && apiOn.bg === A, 'steps.peek(true) peeks: ' + JSON.stringify(apiOn));
  ok(await page.evaluate(() => window.steps.peeking()) === false && await peekAttr() === null && await bg() === B, 'steps.peek(false) restores');

  // 2. Fontdant: its before carries the new colours
  await page.click('.mise-shell__tab[data-tab="fontdant"]');
  await page.waitForTimeout(100);
  const T1 = await type();
  ok(T1.length > 0, 'the type is on the page');
  const fd0 = await hold(OUT, shown);
  ok(fd0.attr === 'before' && fd0.bg === B, `on Fontdant, before shows the colours you just chose (${fd0.bg}, want ${B})`);
  ok(fd0.type === T1, 'on Fontdant, before any change, the type is unchanged');
  ok(await bg() === B && await type() === T1, 'release after an unchanged hold keeps the look');
  // the first preset can match the starting look, so try presets until the type changes
  let T2 = T1;
  for (const i of [3, 5, 1, 2, 4]) {
    await page.click(`[data-body="fontdant"] [data-fdpick="${i}"]`);
    await page.waitForTimeout(150);
    T2 = await type();
    if (T2 !== T1) break;
  }
  ok(T2 !== T1, 'a different type preset changes the type');
  const fd1 = await hold(OUT, shown);
  ok(fd1.bg === B && fd1.type === T1, 'on Fontdant, holding shows the colours kept and the type from before');
  ok(await peekAttr() === null && await bg() === B && await type() === T2, 'release brings back the new type exactly');

  // 3. back to Frosting: its baseline was kept
  await page.click('.mise-shell__tab[data-tab="frosting"]');
  await page.waitForTimeout(100);
  const fr = await hold(OUT, shown);
  ok(fr.bg === A, `back on Frosting, holding still shows the opening colours (${fr.bg}, want ${A})`);
  ok(await bg() === B && await type() === T2, 'and release restores the current look');

  // 4. Expo: before is the published look (nothing published yet in this test)
  await page.click('.mise-shell__tab[data-tab="expo"]');
  await page.waitForTimeout(100);
  const ex = await hold(OUT, shown);
  ok(ex.bg === A, `on Expo, holding shows the published look (${ex.bg}, want ${A})`);
  ok(await bg() === B && await type() === T2, 'release on Expo restores the current look');

  // Publish from any step: the sheet
  await page.click('.mise-shell__tab[data-tab="frosting"]');
  await page.click('[data-toppub]');
  ok(await page.isVisible('[data-pubsheet]'), 'Publish opens the sheet');
  ok(await page.$eval('[data-pubsheet]', (s) => s.getAttribute('role') === 'dialog' && !!s.closest('#mise')).catch(() => false), 'the sheet is a dialog inside the panel');
  const sum = await page.textContent('[data-pubsummary]');
  ok(/Colours/.test(sum) && /Type/.test(sum) && /Spec/.test(sum), 'the summary covers Colours, Type and Spec: ' + sum);
  const probs = (await page.textContent('[data-pubproblems]')).trim();
  ok(/Passes|\d+ failing|\d+ warning/.test(probs), 'the sheet says whether the checks pass: ' + probs);
  const goLabel = (await page.textContent('[data-pubgo]')).trim();
  ok(/failing/.test(probs) ? goLabel === 'Publish anyway' : goLabel === 'Publish', `the go button reads right (${goLabel} / ${probs})`);
  ok(await page.$('[data-pubreview]') !== null && await page.$('[data-pubcancel]') !== null, 'Review and Cancel are there');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);
  ok(await page.isHidden('[data-pubsheet]'), 'Escape closes the sheet');
  await page.click('[data-toppub]');
  await page.click('[data-pubcancel]');
  ok(await page.isHidden('[data-pubsheet]'), 'Cancel closes the sheet');
  await page.click('[data-toppub]');
  await page.click('[data-pubreview]');
  await page.waitForTimeout(80);
  ok(await page.$eval('.mise-shell__tab[data-tab="expo"]', (t) => t.getAttribute('aria-selected') === 'true'), 'Review opens the Expo step');
  ok(await page.isHidden('[data-pubsheet]'), 'and closes the sheet');
  ok(await page.isVisible('[data-toppub] [data-pubdot]'), 'still unpublished after Review');
  await page.click('.mise-shell__tab[data-tab="fontdant"]');
  const pubs = await page.evaluate(() => window.__published);
  await page.click('[data-toppub]');
  await page.click('[data-pubgo]');
  await page.waitForFunction((n) => window.__published > n, pubs, { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => window.__published) > pubs, 'Publish from the sheet publishes');
  ok(await page.isHidden('[data-pubsheet]'), 'the sheet closes after Publish');
  ok(await page.isHidden('[data-toppub] [data-pubdot]'), 'the dot goes away after Publish');
  await page.reload();
  await open();
  ok(await bg() === B, `the published colours are there after a reload (${await bg()}, want ${B})`);
  ok(await page.isHidden('[data-toppub] [data-pubdot]'), 'no dot after a reload of a published look');

  // the hint's ✕ is remembered
  ok(await page.isVisible('[data-peekhint]'), 'the hint is still there until closed');
  await page.click('[data-peekhintclose]');
  ok(await page.isHidden('[data-peekhint]'), '✕ hides the hint');
  await page.reload();
  await open();
  ok(await page.isHidden('[data-peekhint]'), 'the hint stays hidden after a reload');

  const errs = await page.evaluate(() => window.__errors);
  ok(!errs.length && !pageErrors.length, 'no page errors: ' + errs.concat(pageErrors));
  await page.evaluate(() => localStorage.clear());
  await browser.close();
  console.log((failures ? 'FAIL' : 'PASS') + `: hold to compare and Publish from any step in ${name}`);
}
server.close();
if (failures) process.exit(1);
