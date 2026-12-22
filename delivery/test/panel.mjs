// The panel manifest (delivery/panel-files.json), its copier (scripts/vendor-panel.mjs) and its loader (src/load-panel.js):
//   every listed file exists; the copy holds every file plus FOURNEE_VERSION ("<version> <commit>") and panel-files.json
//   (names in load order); load-panel.js adds the styles and loads the scripts one at a time, in order.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { ALL, MANIFEST, missing, vendor, version, FOURNEE } from '../scripts/vendor-panel.mjs';

let fails = 0, checks = 0;
const ok = (cond, msg, detail) => { checks++; if (!cond) { fails++; console.log(`FAIL ${msg}`); if (detail !== undefined) console.log(detail); } };

// 1. manifest shape and files
for (const k of ['scripts', 'styles', 'extras']) ok(Array.isArray(MANIFEST[k]) && MANIFEST[k].every((e) => Array.isArray(e) && e.length === 2), `manifest.${k} is a list of [from, as]`);
const names = ALL.map(([, as]) => as);
ok(new Set(names).size === names.length, 'manifest copy names are unique', names.join(', '));
const gone = missing();
ok(gone.length === 0, 'every file the manifest lists exists', gone.map((g) => `  ${g.from}${g.build ? ` (run ${g.build})` : ''}`).join('\n'));
const order = MANIFEST.scripts.map(([f]) => f);
const before = (a, b) => order.indexOf(a) >= 0 && order.indexOf(a) < order.indexOf(b);
ok(order.indexOf('frosting/src/picker.js') === order.indexOf('frosting/src/panel.js') - 1, 'picker.js loads right before frosting/src/panel.js');
ok(before('kitchen/src/point.js', 'kitchen/src/steps.js') && before('kitchen/src/update.js', 'kitchen/src/steps.js'), 'point.js and update.js load before steps.js');
ok(order[order.length - 1] === 'kitchen/src/steps.js', 'steps.js loads last');
ok(MANIFEST.extras.some(([, as]) => as === 'load-panel.js'), 'load-panel.js is copied');
ok(MANIFEST.styles.some(([f]) => f === 'kitchen/src/update.css'), 'update.css is a panel style');

// 2. vendor-panel.mjs into a temp folder
const out = mkdtempSync(join(tmpdir(), 'fournee-vendor-'));
try {
  if (!gone.length) {
    const r = vendor(join(out, 'panel'));
    const dir = join(out, 'panel');
    const files = readdirSync(dir);
    ok(names.every((n) => files.includes(n)), 'the copy holds every listed file', names.filter((n) => !files.includes(n)).join(', '));
    ok(ALL.every(([from, as]) => readFileSync(join(FOURNEE, from), 'utf8') === readFileSync(join(dir, as), 'utf8')), 'copies are byte-for-byte the sources');
    const stamp = readFileSync(join(dir, 'FOURNEE_VERSION'), 'utf8').trim();
    ok(new RegExp(`^${version().replace(/\./g, '\\.')} [0-9a-f]{7,}(\\+dirty)?$`).test(stamp), 'FOURNEE_VERSION is "<version> <short commit>"', stamp);
    ok(stamp.startsWith(`${r.version} ${r.commit}`), 'FOURNEE_VERSION matches what vendor() returned');
    const list = JSON.parse(readFileSync(join(dir, 'panel-files.json'), 'utf8'));
    ok(JSON.stringify(list.scripts) === JSON.stringify(MANIFEST.scripts.map(([, as]) => as)), 'panel-files.json lists the scripts in load order');
    ok(JSON.stringify(list.styles) === JSON.stringify(MANIFEST.styles.map(([, as]) => as)), 'panel-files.json lists the styles');
    ok(list.fournee === stamp, 'panel-files.json carries the same version stamp');
    // fresh folder: a stray file from an older copy is gone after a second run
    writeFileSync(join(dir, 'old-file.js'), '// from an older copy');
    vendor(dir);
    ok(!existsSync(join(dir, 'old-file.js')), 'each copy starts from an empty folder (old files go)');
    let refused = false;
    try { vendor(FOURNEE); } catch { refused = true; }
    ok(refused, 'refuses to empty a folder that contains Fournée');
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}

// 3. load-panel.js in a fake browser
{
  const appended = [], loaded = [];
  const mkEl = (tag) => ({ tag, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return k === 'href' ? this.href : this.attrs[k]; } });
  const doc = {
    head: {
      appendChild(el) {
        appended.push(el);
        if (el.tag === 'script') setTimeout(() => {
          // the next script must not be added before this one has loaded
          loaded.push(el.src);
          if (el.src.endsWith('bad.js')) el.onerror(); else el.onload();
        }, 2);
      },
    },
    createElement: mkEl,
    querySelectorAll: () => appended.filter((e) => e.tag === 'link'),
  };
  const files = { scripts: ['a.js', 'b.js', 'c.js'], styles: ['x.css', 'y.css'] };
  const fetched = [];
  const sb = { console, setTimeout, document: doc, fetch: async (url) => { fetched.push(url); return { ok: true, status: 200, json: async () => files }; } };
  sb.window = sb; sb.globalThis = sb; vm.createContext(sb);
  vm.runInContext(readFileSync(join(FOURNEE, 'delivery/src/load-panel.js'), 'utf8'), sb);
  const list = await sb.FourneePanel.load('/theme/panel');
  ok(fetched[0] === '/theme/panel/panel-files.json', 'load-panel fetches baseUrl + panel-files.json', fetched);
  ok(JSON.stringify(appended.filter((e) => e.tag === 'link').map((e) => e.href)) === '["/theme/panel/x.css","/theme/panel/y.css"]', 'load-panel adds the styles');
  ok(JSON.stringify(loaded) === '["/theme/panel/a.js","/theme/panel/b.js","/theme/panel/c.js"]', 'load-panel loads the scripts in order', loaded);
  const scriptsAdded = appended.filter((e) => e.tag === 'script');
  ok(scriptsAdded.every((s) => s.async === false), 'scripts are not async');
  ok(list && list.scripts.length === 3, 'load-panel resolves with the list');
  const again = await sb.FourneePanel.load('/theme/panel');
  ok(again === list && fetched.length === 1, 'a second load of the same baseUrl reuses the first');
  files.scripts = ['ok.js', 'bad.js', 'never.js'];
  let err = null;
  try { await sb.FourneePanel.load('/other/'); } catch (e) { err = e; }
  ok(err && /bad\.js/.test(err.message), 'a script that fails to load rejects, naming the file', err && err.message);
  ok(!loaded.some((s) => s.endsWith('never.js')), 'scripts after a failed one are not loaded');
}

console.log(fails ? `FAIL: ${fails} of ${checks} panel checks` : `PASS: panel.mjs - manifest (${ALL.length} files), vendor-panel.mjs and load-panel.js (${checks} checks)`);
process.exit(fails ? 1 : 0);
