// kitchen/src/update.js (the update dot) in a fake window: newer → a link is mounted; same → nothing; offline → nothing
// and no throw; cached within a day → no second fetch; opted out → no fetch; FourneeUpdate.version equals package.json.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = readFileSync(join(root, 'kitchen/src/update.js'), 'utf8');
const PKG = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
let fails = 0, checks = 0;
const ok = (cond, msg, detail) => { checks++; if (!cond) { fails++; console.log(`FAIL ${msg}`); if (detail !== undefined) console.log(detail); } };

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}
function el(doc, tag) {
  return { tag, ownerDocument: doc, children: [], attrs: {}, text: '', parentNode: null,
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; } };
}
function fakeWindow({ fetch, storage = memStorage() } = {}) {
  const doc = { createElement: (t) => el(doc, t), createTextNode: (t) => ({ tag: '#text', text: t }) };
  const calls = [];
  const sb = { console, document: doc, localStorage: storage, Date, Promise, JSON,
    fetch: fetch ? (...a) => { calls.push(a); return fetch(...a); } : undefined };
  sb.window = sb; sb.globalThis = sb; vm.createContext(sb);
  vm.runInContext(SRC, sb);
  return { sb, doc, calls, storage, U: sb.FourneeUpdate };
}
const release = (tag) => async () => ({ ok: true, status: 200, json: async () => ({ tag_name: tag, html_url: `https://github.com/fournee/fournee/releases/tag/${tag}` }) });
const tick = () => new Promise((r) => setTimeout(r, 5));
const textOf = (a) => a.children.filter((c) => c.tag === '#text').map((c) => c.text).join('');

// version stamping: a release can't forget to bump update.js
{
  const { U } = fakeWindow();
  ok(U.version === PKG.version, `FourneeUpdate.version (${U.version}) equals the root package.json version (${PKG.version}); bump whichever is behind`);
}

// semver
{
  const { U } = fakeWindow();
  const cases = [['1.8.0', '1.8.0', 0], ['1.9.0', '1.8.0', 1], ['v1.10.0', '1.9.9', 1], ['1.8.0', '1.8.1', -1], ['2.0.0', '1.99.99', 1],
    ['1.8.0-beta.1', '1.8.0', -1], ['1.8.0-beta.2', '1.8.0-beta.10', -1], ['1.8.0-alpha', '1.8.0-beta', -1], ['nope', '1.8.0', null]];
  for (const [a, b, want] of cases) ok(U.compare(a, b) === want, `compare(${a}, ${b}) is ${want}`, U.compare(a, b));
}

// newer → mounts a link with a dot
{
  const w = fakeWindow({ fetch: release('v1.9.0') });
  const host = el(w.doc, 'div');
  const h = w.U.mount(host, { current: '1.8.0' });
  await tick();
  const a = host.children[0];
  ok(a && a.tag === 'a', 'newer release: a link is mounted');
  if (a) {
    ok(a.href === 'https://github.com/fournee/fournee/releases/tag/v1.9.0', 'the link goes to the release page', a.href);
    ok(a.target === '_blank' && a.rel === 'noopener', 'the link opens in a new tab with rel=noopener');
    ok(textOf(a) === 'Fournée 1.9 is out', 'the link says "Fournée 1.9 is out"', textOf(a));
    ok(a.children.some((c) => c.className === 'fournee-update__dot'), 'the link has a dot');
  }
  ok(w.calls.length === 1 && /api\.github\.com\/repos\/fournee\/fournee\/releases\/latest/.test(w.calls[0][0]), 'asks the GitHub latest-release API once');
  h.destroy();
  ok(host.children.length === 0, 'destroy removes the link');

  // cached within a day → no second fetch, same answer
  const host2 = el(w.doc, 'div');
  w.U.mount(host2, { current: '1.8.0' });
  await tick();
  ok(w.calls.length === 1, 'within a day the cached answer is used (no second fetch)', w.calls.length);
  ok(host2.children.length === 1, 'the cached answer still mounts the link');
  // after a day → asks again
  const r = await w.U.check({ current: '1.8.0', now: Date.now() + 25 * 3600e3 });
  ok(w.calls.length === 2 && r && r.newer, 'after a day it asks again', w.calls.length);
}

// same version → nothing
{
  const w = fakeWindow({ fetch: release('v1.8.0') });
  const host = el(w.doc, 'div');
  w.U.mount(host, { current: '1.8.0' });
  await tick();
  ok(host.children.length === 0, 'same version: nothing mounted');
  const r = await w.U.check({ current: '1.8.0' });
  ok(r && r.newer === false && r.latest === '1.8.0' && r.current === '1.8.0', 'check() reports { newer: false }', r);
}

// older release than this copy → nothing
{
  const w = fakeWindow({ fetch: release('v1.7.0') });
  const host = el(w.doc, 'div');
  w.U.mount(host, { current: '1.8.0' });
  await tick();
  ok(host.children.length === 0, 'older release: nothing mounted');
}

// offline → nothing, no throw, not cached (asks again next load)
{
  const w = fakeWindow({ fetch: async () => { throw new TypeError('Failed to fetch'); } });
  const host = el(w.doc, 'div');
  let threw = false, r;
  try { w.U.mount(host, {}); r = await w.U.check({}); } catch { threw = true; }
  await tick();
  ok(!threw && r === null && host.children.length === 0, 'offline: nothing mounted, check() resolves null, no throw');
  ok(w.storage.getItem('fournee.update') === null, 'offline: nothing cached');
}

// rate-limited → nothing, and the try is remembered for a day
{
  const w = fakeWindow({ fetch: async () => ({ ok: false, status: 403, json: async () => ({ message: 'rate limit' }) }) });
  const r1 = await w.U.check({});
  const r2 = await w.U.check({});
  ok(r1 === null && r2 === null && w.calls.length === 1, 'rate-limited: silent, and not asked again within a day', w.calls.length);
}

// fetch missing, storage throwing → still no throw
{
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const w = fakeWindow({ fetch: release('v9.0.0'), storage: bad });
  let threw = false, r;
  try { r = await w.U.check({ current: '1.8.0' }); } catch { threw = true; }
  ok(!threw && r && r.newer, 'a storage that throws does not break the check');
  const w2 = fakeWindow({});
  ok((await w2.U.check({})) === null, 'no fetch available: resolves null');
  ok(w2.U.mount(null, {}) && typeof w2.U.mount(null, {}).destroy === 'function', 'mount(null) is harmless');
}

// opt out: opts.off and localStorage fournee.update.off = '1'
{
  const w = fakeWindow({ fetch: release('v9.0.0') });
  ok((await w.U.check({ off: true })) === null && w.calls.length === 0, 'opts.off: no fetch, null');
  w.storage.setItem('fournee.update.off', '1');
  const host = el(w.doc, 'div');
  w.U.mount(host, {});
  await tick();
  ok(w.calls.length === 0 && host.children.length === 0, "localStorage fournee.update.off = '1': no fetch, nothing mounted");
}

// drafts and prereleases are ignored
{
  const w = fakeWindow({ fetch: async () => ({ ok: true, status: 200, json: async () => ({ tag_name: 'v9.0.0-rc.1', prerelease: true, html_url: 'x' }) }) });
  ok((await w.U.check({ current: '1.8.0' })) === null, 'a prerelease is not offered');
}

// update.css: tokens only, nothing under 12px
{
  const css = readFileSync(join(root, 'kitchen/src/update.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i.test(css), 'update.css has no hard-coded colours');
  const sizes = [...css.matchAll(/font-size:\s*([^;]+);/g)].map((m) => m[1]);
  ok(sizes.every((s) => /^max\(12px,/.test(s.trim())), 'update.css font sizes never go under 12px', sizes);
  ok(!/font-family/.test(css), 'update.css sets no font stack');
}

console.log(fails ? `FAIL: ${fails} of ${checks} update checks` : `PASS: update.mjs - FourneeUpdate check/mount, cache, offline, opt-out, version ${PKG.version} (${checks} checks)`);
process.exit(fails ? 1 : 0);
