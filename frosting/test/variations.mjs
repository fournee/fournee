// Variations and Greys + one colour (v1.9, src/gallery.js), no browser:
//  V1 every Range notch keeps its hue band: the accent's OKLCH hue measured against the starting accent
//  V2 every result passes every contract (the same checks as the gallery's looks); names are '<notch> <n>'
//  V3 the same seed gives the same looks; different seeds give different ones; an item's seed rebuilds it alone
//  V4 a missing bg, accent or button falls back like the panel's Build does
//  M1 monoPlus: the accent family and the button keep the one colour; status keeps green, amber and red, muted
//     (chroma ≤ 0.07); tags and series are greys a lightness step apart; every other role is a grey (OKLCH chroma
//     ≤ 0.012) tinted toward the one colour's hue; the look stays light or dark; all readable
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (files) => {
  const sb = { console }; sb.window = sb; sb.globalThis = sb; vm.createContext(sb);
  for (const f of files) vm.runInContext(readFileSync(join(root, f), 'utf8'), sb);
  return sb;
};
const sb = load(['dist/tokens.js', 'src/readability.js', 'src/fills.js', 'src/gallery.js']);
const G = sb.FrostingGallery, C = sb.FrostingColor, F = sb.FrostingFills;
let fails = 0;
const expect = (c, ...m) => { if (!c) { fails++; if (fails < 30) console.log('FAIL', ...m); } };
const gap = (a, b) => { const d = ((b - a) % 360 + 360) % 360; return d > 180 ? 360 - d : d; };   // unsigned, 0..180
const failing = (colors) => C.check(colors).filter((c) => !c.ok).map((c) => c.label);

expect(typeof G.variations === 'function' && typeof G.variation === 'function' && typeof G.monoPlus === 'function', 'FrostingGallery has variations, variation and monoPlus');

// the bands each notch's accent must land in (degrees from the starting accent), with room for 8-bit rounding
const BANDS = [[0, 4], [12, 30], [140, 160], [172, 180], [112, 128], [85, 95]], TOL = 4;
const LABELS = ['Just these colours', 'Close', 'Wider', 'Opposite', 'Three-way', 'Far out'];
const starts = G.PRESETS.map((p) => ({ bg: p.bg, a: p.a, b: p.b, name: p.name }));
let measured = 0, made = 0;
for (const st of starts) {
  const A = F.oklch(st.a);
  for (let range = 0; range < 6; range++) {
    for (const seed of [1, 99]) {
      const vs = G.variations(st, { range, seed });
      expect(vs.length === 6, 'V2 six looks by default', st.name, range, seed, vs.length);
      vs.forEach((v, i) => {
        made++;
        expect(v.name === LABELS[range] + ' ' + (i + 1) && v.range === range && typeof v.seed === 'number' && v.scheme, 'V2 name, range, seed, scheme', v.name, v.range);
        const bad = failing(v.colors);
        expect(!bad.length, 'V2 passes every contract', st.name, v.name, bad);
        expect(C.isDark(v.colors.bg) === C.isDark(st.bg), 'V2 keeps light or dark', st.name, v.name, v.colors.bg);
        const q = F.oklch(v.colors.accent);
        // a hue means something only with chroma
        if (A[1] > 0.06 && q[1] > 0.04) {
          measured++;
          const d = gap(A[2], q[2]), [lo, hi] = BANDS[range];
          expect(d >= lo - TOL && d <= hi + TOL, 'V1 hue band', LABELS[range], st.name, st.a, '→', v.colors.accent, d.toFixed(1), 'want', lo, '–', hi);
        }
        if (i === 0) expect(JSON.stringify(G.variation(st, range, v.seed)) === JSON.stringify(v.colors), 'V3 an item seed rebuilds it', st.name, v.name);
      });
    }
  }
}
expect(measured > 1500, 'V1 measured enough hues', measured);

// a wider sweep of seeds on a few starts, dark and bold included
for (const st of [{ bg: '#0E0B1A', a: '#FF3EA5', b: '#00E5FF' }, { bg: '#1F3FBF', a: '#FFD447', b: '#FFD447' }, { bg: '#FAFAF7', a: '#222222', b: '#111111' }]) {
  for (let range = 0; range < 6; range++) for (let seed = 0; seed < 15; seed++) {
    const vs = G.variations(st, { range, seed, count: 3 });
    expect(vs.length === 3, 'V2 count honoured', st.bg, range, seed, vs.length);
    vs.forEach((v) => { made++; const bad = failing(v.colors); expect(!bad.length, 'V2 passes every contract', st.bg, v.name, seed, bad); });
  }
}

// V3 determinism
{
  const st = { bg: '#F4F7FA', a: '#1F5F8B', b: '#D9622B' };
  for (let range = 0; range < 6; range++) {
    const a = JSON.stringify(G.variations(st, { range, seed: 42 })), b = JSON.stringify(G.variations(st, { range, seed: 42 }));
    expect(a === b, 'V3 same seed, same looks', range);
    const c = JSON.stringify(G.variations(st, { range, seed: 43 }).map((v) => v.colors));
    expect(c !== JSON.stringify(JSON.parse(a).map((v) => v.colors)), 'V3 a different seed differs', range);
    const looks = G.variations(st, { range, seed: 7 }).map((v) => v.colors.accent + v.colors.button + v.colors.bg);
    expect(new Set(looks).size >= 5, 'V3 the six looks are not copies of each other', range, looks);
  }
  // no seed: still works, and two calls (almost surely) differ
  expect(G.variations(st, { range: 2 }).length === 6, 'V3 no seed still gives six');
}

// V4 fallbacks
{
  const d = G.defaults('light');
  for (const sp of [{}, { a: '#C8402F' }, { b: '#1D4ED8' }, { bg: '#12141C' }, { bg: 'nope', a: '#2E7D4F' }]) {
    const vs = G.variations(sp, { range: 1, seed: 3, count: 2 });
    expect(vs.length === 2 && vs.every((v) => !failing(v.colors).length), 'V4 a partial spec still builds', JSON.stringify(sp));
  }
  expect(C.isDark(G.variations({}, { range: 0, seed: 1, count: 1 })[0].colors.bg) === C.isDark(d.bg), 'V4 no bg falls back to the light default');
}

// M1 Greys + one colour
const KEEP = (n) => n === 'button' || n === 'button-hover' || n === 'accent' || n.startsWith('accent-');
const STATUS = { ok: 150, warn: 80, bad: 28 }, isStatus = (n) => /^(ok|warn|bad)(-|$)/.test(n), STEPPED = /^(tag|series)-\d+$/;
let stepPairs = 0;
const looks = G.presets().map((p) => ({ name: p.name, colors: p.colors }));
const ones = ['#FF3EA5', '#1D4ED8', '#2E7D4F', '#B45309', '#00E5FF', '#6B2D5C', '#444444'];
let greyChecked = 0;
for (const look of looks) {
  for (const one of ones) {
    const m = G.monoPlus(look, one), H = F.oklch(one), roleNames = G.roles().map((r) => r.name);
    expect(roleNames.every((n) => C.HEX.test(m[n] || '')), 'M1 every role filled', look.name, one, roleNames.filter((n) => !C.HEX.test(m[n] || '')));
    const bad = failing(m);
    expect(!bad.length, 'M1 passes every contract', look.name, one, bad);
    expect(C.isDark(m.bg) === C.isDark(look.colors.bg), 'M1 keeps light or dark', look.name, one, look.colors.bg, '→', m.bg);
    for (const n of roleNames) {
      if (KEEP(n) || isStatus(n)) continue;
      greyChecked++;
      const q = F.oklch(m[n]);
      expect(q[1] <= 0.012, 'M1 grey', look.name, one, n, m[n], q[1].toFixed(4));
      if (H[1] > 0.06 && q[1] > 0.004) expect(gap(H[2], q[2]) <= 25, 'M1 tinted toward the colour', look.name, one, n, m[n], q[2].toFixed(0), H[2].toFixed(0));
    }
    for (const [n, hue] of Object.entries(STATUS)) {
      const q = F.oklch(m[n]);
      expect(q[1] >= 0.03 && q[1] <= 0.075, 'M1 status muted but coloured', look.name, one, n, m[n], q[1].toFixed(3));
      expect(gap(hue, q[2]) <= 25, 'M1 status keeps its meaning hue', look.name, one, n, m[n], q[2].toFixed(0));
    }
    for (const group of ['tag', 'series']) {
      const ls = roleNames.filter((n) => STEPPED.test(n) && n.startsWith(group + '-')).map((n) => F.oklch(m[n])[0]);
      for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
        stepPairs++;
        expect(Math.abs(ls[i] - ls[j]) >= 0.025, 'M1 a lightness step apart', look.name, one, group, i + 1, j + 1, ls[i].toFixed(3), ls[j].toFixed(3));
      }
    }
    if (H[1] > 0.06) {
      for (const n of ['accent', 'button']) {
        const q = F.oklch(m[n]);
        expect(q[1] > 0.04 && gap(H[2], q[2]) <= 8, 'M1 keeps the colour', look.name, one, n, m[n]);
      }
    }
  }
}
// also takes a bare colours map, and the look given is not changed
{
  const p = G.presets()[3], before = JSON.stringify(p.colors);
  expect(JSON.stringify(G.monoPlus(p.colors, '#1D4ED8')) === JSON.stringify(G.monoPlus(p, '#1D4ED8')), 'M1 a look or its colours give the same');
  expect(JSON.stringify(p.colors) === before, 'M1 the look is not changed');
}

// gallery.js without fills.js uses its own OKLCH copy, with the same answers
{
  const bare = load(['dist/tokens.js', 'src/readability.js', 'src/gallery.js']).FrostingGallery;
  const st = { bg: '#FFF4EC', a: '#D24E0B', b: '#7B2CBF' };
  const same = [0, 3, 5].every((range) => JSON.stringify(bare.variations(st, { range, seed: 11 })) === JSON.stringify(G.variations(st, { range, seed: 11 })))
    && JSON.stringify(bare.monoPlus(G.presets()[1], '#C8402F')) === JSON.stringify(G.monoPlus(G.presets()[1], '#C8402F'));
  expect(same, 'gallery.js alone gives the same variations and monoPlus as with fills.js');
}

console.log(fails ? `FAIL: ${fails} failures` : `PASS: ${made} variations (${measured} hue bands measured) all readable and seeded; monoPlus on ${looks.length} looks × ${ones.length} colours (${greyChecked} grey roles, ${stepPairs} tag and series pairs checked)`);
if (fails) process.exitCode = 1;
