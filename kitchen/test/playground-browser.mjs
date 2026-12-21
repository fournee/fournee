// The playground (scripts/try-the-panel.cmd → scripts/playground.mjs → kitchen/demo/), in Chromium and Firefox:
// the server starts, the sample page and all three tabs load with no errors, a type preset and a colour look reach
// the bakery page, Sprinkles waits for Publish, High contrast works, and "Start over" clears everything.
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../fontdant/package.json', import.meta.url));
const pw = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const srv = spawn(process.execPath, [join(root, 'scripts', 'playground.mjs'), '--no-open', '--port', '4700'], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
const url = await new Promise((resolve, reject) => {
  let out = ''; const t = setTimeout(() => reject(new Error('playground did not start: ' + out)), 15000);
  srv.stdout.on('data', (d) => { out += d; const m = out.match(/running at (\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
  srv.on('exit', (c) => reject(new Error('playground exited ' + c + ': ' + out)));
});

let fails = 0;
const expect = (c, ...m) => { if (!c) { fails++; console.log('FAIL', ...m); } };
const results = [];
try {
  for (const bt of ['chromium', 'firefox']) {
    const before = fails;
    const browser = await pw[bt].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
      const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });
      await page.goto(url); await page.waitForFunction(() => window.shell && window.spr);
      const h1Font = () => page.evaluate(() => getComputedStyle(document.querySelector('.cb-hero h1')).fontFamily);
      const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const muted = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fr-muted').trim().toUpperCase());

      // type: a preset reaches the bakery page
      await page.click('[data-tab="fontdant"]'); await page.evaluate(() => shell.tab('fontdant').ready);
      const fontBefore = await h1Font();
      const i = await page.evaluate(() => FontdantGallery.PRESETS.findIndex((p) => p.name === 'Editorial'));
      await page.click(`[data-fdpick="${i}"]`);
      expect(/Fraunces/.test(await h1Font()) && (await h1Font()) !== fontBefore, bt + ': a type preset reaches the bakery headline', await h1Font());

      // the Faces picker at the playground's panel width: one tablist, four tabs on one row, several cards per row
      const pgFaces = await page.evaluate(() => {
        const pick = document.querySelector('.fd-pal [data-pick]'), tabs = [...pick.querySelectorAll('[role="tab"]')], cards = [...pick.querySelectorAll('[role="tabpanel"] [data-face]')], t0 = cards[0].getBoundingClientRect().top;
        return { lists: document.querySelectorAll('.fd-pal [role="tablist"]').length, tops: new Set(tabs.map((t) => Math.round(t.getBoundingClientRect().top))).size, n: tabs.length, per: cards.filter((c) => Math.abs(c.getBoundingClientRect().top - t0) < 4).length };
      });
      expect(pgFaces.lists === 1 && pgFaces.n === 4 && pgFaces.tops === 1 && pgFaces.per >= 3, bt + ': playground Faces picker is one row of four tabs over 3+ cards per row', pgFaces);

      // colours: a frosting look reaches the page
      await page.click('[data-tab="frosting"]');
      const bg0 = await bg();
      const cards = await page.$$('.fr-pal [data-pick]');
      for (const c of cards.slice(1)) { await c.click(); if ((await bg()) !== bg0) break; }
      expect((await bg()) !== bg0, bt + ': a colour look reaches the bakery page', bg0, await bg());

      // Sprinkles waits for Publish
      const designed = await muted();
      await page.click('[data-sprinkles]');
      const pending = await page.evaluate(() => !document.querySelector('[data-sprinkles-pending]').hidden);
      expect(pending && (await muted()) !== designed, bt + ': Sprinkles off shows Plain here, marked "Not published yet"');
      await page.click('.fr-pal [data-publish]');
      await page.waitForFunction(() => document.querySelector('[data-sprinkles-pending]').hidden, null, { timeout: 5000 }).catch(() => {});
      expect(await page.evaluate(() => localStorage.getItem('mise-playground.sprinkles')) === 'false', bt + ': the colours\' Publish publishes Sprinkles too');

      // the pass tab renders a verdict
      await page.click('[data-tab="pass"]');
      await page.waitForFunction(() => document.querySelector('[data-tab="pass"]').textContent.match(/ok|warn|failing/), null, { timeout: 15000 });
      expect(true);

      // Fine-tune: clicking a line in the preview opens One style on it; Each Word reaches the page; the summary counts it
      await page.click('[data-tab="fontdant"]');
      expect(await page.evaluate(() => !document.querySelector('[data-fine]').open), bt + ': Fine-tune starts folded');
      await page.click('[data-preview] [data-fd-role="heading"]');
      expect(await page.evaluate(() => document.querySelector('[data-fine]').open && document.querySelector('[data-stylerole="heading"]').getAttribute('aria-pressed') === 'true'), bt + ': clicking the preview headline opens Fine-tune on Heading');
      await page.selectOption('[data-rolefield="case"]', 'capitalize');
      const tf = await page.evaluate(() => getComputedStyle(document.querySelector('.cb-hero h1')).textTransform);
      expect(tf === 'capitalize', bt + ': Each Word reaches the bakery headline', tf);
      expect(/1 style changed/.test(await page.textContent('[data-finesum]')), bt + ': the Fine-tune summary says 1 style changed');
      await page.click('[data-stylerole="eyebrow"]');
      await page.evaluate(() => { const i = document.querySelector('[data-rolefield="tracking"]'); i.value = '0.02'; i.dispatchEvent(new Event('change', { bubbles: true })); });
      expect(/Uppercase tracking/.test(await page.textContent('[data-styles]')) && /2 styles changed/.test(await page.textContent('[data-finesum]')), bt + ': tight uppercase tracking shows the check right in the editor');
      await page.click('[data-fieldreset="tracking"]');
      expect(await page.evaluate(() => JSON.stringify(shell.tab('fontdant').draft().roles)) === '{"heading":{"case":"capitalize"}}', bt + ': ↺ puts one field back', await page.evaluate(() => JSON.stringify(shell.tab('fontdant').draft().roles)));

      // Take it with you (#6): the playground can download the look as recipe.json and load it back
      await page.click('[data-tab="pass"]');
      await page.click('.pg-handoff [data-handoff] > summary');
      const sum = await page.textContent('[data-hsummary]');
      expect(/Name: Corner Bakery/.test(sum) && /styles changed: heading/.test(sum), bt + ': the playground summary names the look and its changed styles', sum);
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-hdownload]')]);
      expect(dl.suggestedFilename() === 'corner-bakery.recipe.json', bt + ': recipe file name', dl.suggestedFilename());
      const recText = await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8'), rec = JSON.parse(recText);
      expect(rec.fontdant && rec.fontdant.roles && rec.fontdant.roles.heading.case === 'capitalize' && rec.frosting.colors.bg, bt + ': the recipe carries colours and the changed style');
      await page.click('[data-tab="fontdant"]'); await page.click('[data-stylesreset]');
      expect(await page.evaluate(() => !shell.tab('fontdant').draft().roles), bt + ': Reset all styles clears them');
      await page.click('[data-tab="pass"]');
      await page.setInputFiles('.pg-handoff [data-hload]', { name: 'corner-bakery.recipe.json', mimeType: 'application/json', buffer: Buffer.from(recText) });
      await page.waitForFunction(() => (shell.tab('fontdant').draft().roles || {}).heading, null, { timeout: 5000 }).catch(() => {});
      expect(await page.evaluate(() => getComputedStyle(document.querySelector('.cb-hero h1')).textTransform) === 'capitalize', bt + ': Load a recipe brings the style back');

      // High contrast switch
      await page.click('.mise-contrast');
      expect(await page.getAttribute('html', 'data-mise-contrast') === 'more', bt + ': High contrast switch sets the page to more');

      // Start over clears everything
      await page.click('[data-pg-reset]'); await page.waitForFunction(() => window.shell && window.spr);
      const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mise-playground')));
      expect(left.length === 0 && (await bg()) === bg0, bt + ': "Start over" clears the playground', left);

      // phone width: no sideways scroll
      await page.setViewportSize({ width: 390, height: 800 });
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(sideways <= 0, bt + ': no sideways scroll at 390px', sideways);

      expect(!errors.length, bt + ': no page errors', errors);
    } catch (e) { fails++; console.log('FAIL', bt, 'crashed:', e.message.split('\n')[0]); }
    finally { await browser.close(); }
    results.push(bt + (fails === before ? ' ✓' : ' ✗'));
  }
} finally { srv.kill(); }
console.log(fails ? `FAIL: ${fails} playground failures (${results.join(', ')})` : `PASS: the playground: server, sample page, three tabs, Sprinkles publish, Fine-tune styles, Take it with you, High contrast, start over, 390px (${results.join(', ')})`);
if (fails) process.exitCode = 1;
