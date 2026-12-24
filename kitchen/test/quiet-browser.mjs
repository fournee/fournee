// The quiet layout and Spacing (kitchen/src/quiet.js, spacing.js) in real browsers, on the steps panel:
//  - without the options nothing changes: no toggles, no foot, no Spacing
//  - quiet: four numbered steps, all closed; one open at a time; sections closed and evenly spaced
//  - nothing goes missing: every control of the standard layout is still in the panel
//  - a Fix link opens the step and the toggle its control is in
//  - Compare holds, Discard puts the published look back (a saved draft too), Revert is the app's, Publish saves it all
//  - Spacing: in Fontdant in both layouts, paints --sp-*, waits for Publish, comes back on reload, shows in Compare
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const pw = createRequire(new URL('../../fontdant/package.json', import.meta.url))('playwright');
const only = process.argv[2], root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try { const d = await readFile(join(root, decodeURIComponent(u.pathname))); res.writeHead(200, { 'content-type': types[extname(u.pathname)] || 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}/kitchen/test/steps.html`;
let failures = 0;
const ok = (cond, msg) => { if (!cond) { failures++; console.log('  FAIL ' + msg); } };

for (const name of only ? [only] : ['chromium', 'firefox']) {
  const browser = await pw[name].launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } }); page.setDefaultTimeout(8000);
  const open = async (q) => { await page.goto(base + q); await page.waitForFunction(() => window.steps && document.querySelector('.fr-pal__card[data-pick]')); await page.evaluate(() => window.steps.ready); };
  const inventory = () => page.evaluate(() => [...document.querySelectorAll('#mise button, #mise input, #mise select')]
    .flatMap((e) => [...e.attributes].filter((a) => a.name.startsWith('data-') && !['data-tab', 'data-sec', 'data-step-head', 'data-discard', 'data-revert'].includes(a.name)).map((a) => a.name + '=' + a.value)).sort().join('\n'));
  const sp = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sp-section').trim());
  const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fr-accent').trim().toUpperCase());
  const slide = async (v) => page.$eval('[data-space="section"]', (i, x) => { i.value = x; i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const opened = () => page.$$eval('.mise-q__step[aria-expanded="true"]', (h) => h.map((x) => x.dataset.stepHead).join());

  await open('');
  ok(await page.$('.mise-q, .mise-q__foot, [data-spacesec]') === null, 'nothing changes without the options');
  const before = await inventory();

  await open('?layout=quiet');
  ok(await inventory() === before, 'every control of the standard layout is still there');
  ok((await page.$$eval('.mise-q__step', (h) => h.map((x) => x.textContent))).join() === '1Frosting,2Fontdant,3Spec,4Expo', 'four numbered steps');
  ok(await opened() === '', 'every step starts closed');
  ok(!(await page.isVisible('.mise-shell__bar')), 'the bar is not shown');
  for (const [id, want] of [['frosting', 'Presets,My Palettes,My Colours,Build Around a Colour'], ['fontdant', 'Presets,Fonts,Size and Styles,Mode,Add a Font'], ['spec', ''], ['expo', 'Final Check,Send It']]) {
    await page.click(`[data-step-head="${id}"]`);
    ok(await opened() === id, `only ${id} is open`);
    const t = await page.$$eval(`[data-body="${id}"] .mise-q__tog > summary`, (s) => s.filter((e) => e.checkVisibility() && !e.closest('[data-extras]')).map((e) => [e.textContent, Math.round(e.getBoundingClientRect().top), e.parentNode.open]));
    ok(t.map((x) => x[0]).join() === want, `${id} sections: ${t.map((x) => x[0])}`);
    ok(t.every((x) => !x[2]), `${id} sections start closed`);
    const gaps = t.slice(1).map((x, i) => x[1] - t[i][1]);
    ok(gaps.every((g) => Math.abs(g - gaps[0]) <= 1), `${id} toggles are evenly spaced: ${gaps}`);
  }
  await page.click('[data-step-head="expo"]'); ok(await opened() === '', 'a second click closes the step');
  await page.evaluate(() => window.steps.show('spec')); ok(await opened() === 'spec', 'show(step) opens that step');
  await page.click('[data-body="spec"] [data-step-go="expo"]'); ok(await opened() === 'expo', 'Next opens the next step');

  // a failing colour, and the way back to it
  const was = await accent();
  await page.evaluate(() => { const d = JSON.parse(JSON.stringify(window.steps.frosting().draft())); d.text = d.bg; window.steps.frosting().setDraft(d); });
  await page.evaluate(() => { document.querySelector('[data-body="expo"] .mise-q__tog').open = true; });
  await page.locator('[data-body="expo"] [data-pass] button', { hasText: /Fix|Look/ }).first().click();
  await page.waitForTimeout(150);
  ok(await opened() === 'frosting' && await page.isVisible('[data-swatches] [data-k="text"]'), 'a Fix link opens the step and shows the colour');

  // the foot
  ok((await page.$$eval('.mise-q__acts > button', (b) => b.map((x) => x.textContent))).join() === 'Compare,Discard,Revert,Publish', 'the foot, in order');
  ok(await page.isEnabled('[data-discard]') && await page.isDisabled('[data-revert]'), 'Discard waits for a change, Revert for the app');
  await page.evaluate(() => { const d = JSON.parse(JSON.stringify(window.steps.frosting().draft())); d.accent = '#7A1F5C'; window.steps.frosting().setDraft(d); return window.steps.frosting().save(); });
  const box = await page.locator('[data-peekbtn]').boundingBox();
  await page.mouse.move(box.x + 5, box.y + 5); await page.mouse.down(); await page.waitForTimeout(350);
  ok(await accent() === was, 'holding Compare shows the published look'); await page.mouse.up();
  ok(await accent() === '#7A1F5C', 'letting go brings the change back');
  await page.click('[data-discard]'); await page.waitForTimeout(100);
  ok(await accent() === was && await page.isDisabled('[data-discard]'), 'Discard puts the published look back');
  await open('?layout=quiet&spacing=1'); ok(await accent() === was, 'a saved draft is discarded too');

  // Spacing
  await page.click('[data-step-head="fontdant"]');
  ok(await page.$$eval('[data-body="fontdant"] .mise-q__tog > summary', (s) => s.filter((e) => e.checkVisibility()).pop().textContent) === 'Spacing', 'Spacing is the last toggle in Fontdant');
  ok(await sp() === '2rem', 'spacing starts at its default'); await slide(3);
  ok(await sp() === '3rem' && await page.isEnabled('[data-discard]') && await page.isVisible('[data-pubdot]'), 'a slider paints the page and waits for Publish');
  await page.click('[data-step-head="frosting"]');
  await page.evaluate(() => window.steps.peek(true)); ok(await sp() === '2rem', 'Compare covers spacing');
  await page.evaluate(() => window.steps.peek(false)); ok(await sp() === '3rem', 'and gives it back');
  await page.click('[data-discard]'); ok(await sp() === '2rem', 'Discard covers spacing');
  await slide(3); await page.click('[data-toppub]');
  ok(/spacing/.test(await page.textContent('.mise-pubsheet__say')), 'Publish says it saves spacing');
  await page.click('[data-pubgo]'); await page.waitForFunction(() => window.__published === 1);
  ok(await page.isEnabled('[data-revert]'), 'Revert is offered after a Publish');
  await page.click('[data-revert]'); ok(await page.evaluate(() => window.__reverted) === 1, 'Revert calls the app');
  await open('?spacing=1');
  ok(await sp() === '3rem', 'published spacing comes back');
  await page.evaluate(() => window.steps.show('fontdant'));
  ok(await page.isVisible('[data-spacesec] h3') && await page.isVisible('[data-space="cards"]'), 'Spacing works in the standard layout too');
  // narrow: nothing wider than the panel
  await page.setViewportSize({ width: 390, height: 800 }); await open('?layout=quiet&spacing=1');
  for (const id of ['frosting', 'fontdant', 'spec', 'expo']) {
    await page.evaluate((s) => { window.steps.show(s); document.querySelectorAll('.mise-q__tog').forEach((d) => { d.open = true; }); }, id);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${id} fits a phone`);
  }
  const errors = await page.evaluate(() => window.__errors); ok(!errors.length, 'no page errors: ' + errors);
  await browser.close();
  console.log((failures ? 'FAIL' : 'PASS') + `: the quiet layout and Spacing in ${name}`);
}
server.close();
if (failures) process.exit(1);
