// The colour popover's maths (v1.8.0, src/picker.js), no browser:
//  H1 harmonies(hex): complement, split ×2, triad ×2, analogous ×2, each the OKLCH hue turned by 180, ±150, ±120, ±30
//     at the same lightness, chroma never raised (lowered only to stay in sRGB), all valid #RRGGBB, pure
//  H2 a grey has no hue, so every harmony of a grey is that grey; a bad colour throws
//  H3 lighten(hex, L): sets OKLCH lightness, keeps the hue, clamps to 0..1 (0 is black, 1 is white)
//  H4 picker.js on its own (no fills.js) gives the same answers
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = { console }; sandbox.window = sandbox; sandbox.globalThis = sandbox; vm.createContext(sandbox);
for (const f of ['dist/tokens.js', 'src/readability.js', 'src/fills.js', 'src/picker.js']) vm.runInContext(readFileSync(join(root, f), 'utf8'), sandbox);
const P = sandbox.FrostingPicker, F = sandbox.FrostingFills, C = sandbox.FrostingColor;
let fails = 0;
const expect = (c, ...m) => { if (!c) { fails++; if (fails < 30) console.log('FAIL', ...m); } };
const HEX = /^#[0-9A-F]{6}$/;
const hueGap = (a, b) => { const d = ((b - a) % 360 + 360) % 360; return d > 180 ? d - 360 : d; };   // signed, -180..180

expect(P && typeof P.harmonies === 'function' && typeof P.lighten === 'function' && typeof P.open === 'function', 'FrostingPicker has harmonies, lighten and open');

// H1 on hand-picked colours and on 600 random ones
const TURNS = { complement: [180], split: [150, -150], triad: [120, -120], analogous: [30, -30] };
const picks = ['#2E7D4F', '#9D7BFF', '#C8402F', '#1F3FBF', '#B45309', '#0A2540', '#FFE36E', '#E6F4FF', '#3B0A45'];
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
for (let i = 0; i < 600; i++) picks.push(C.rgbToHex([rnd() * 255, rnd() * 255, rnd() * 255]));
let checkedHue = 0;
for (const hex of picks) {
  const h = P.harmonies(hex), o = F.oklch(hex);
  expect(JSON.stringify(Object.keys(h)) === JSON.stringify(['complement', 'split', 'triad', 'analogous']), 'H1 keys', hex, Object.keys(h));
  expect(JSON.stringify(P.harmonies(hex)) === JSON.stringify(h), 'H1 pure: same colour, same answer', hex);
  for (const [k, turns] of Object.entries(TURNS)) {
    expect(Array.isArray(h[k]) && h[k].length === turns.length, 'H1', k, 'has', turns.length, hex);
    h[k].forEach((out, i) => {
      expect(HEX.test(out), 'H1 valid hex', k, hex, out);
      const q = F.oklch(out);
      expect(Math.abs(q[0] - o[0]) < 0.012, 'H1 same lightness', k, hex, out, o[0].toFixed(3), q[0].toFixed(3));
      expect(q[1] <= o[1] + 0.006, 'H1 chroma never raised', k, hex, out, o[1].toFixed(3), q[1].toFixed(3));
      // the hue only means something with chroma; 8-bit rounding moves it a little, more at low chroma
      if (o[1] > 0.06 && q[1] > 0.04) {
        checkedHue++;
        const want = turns[i], got = hueGap(o[2], q[2]), tol = q[1] > 0.08 ? 2.5 : 6;
        expect(Math.abs(hueGap(want, got)) <= tol, 'H1 hue turned by', want, k, hex, out, 'turned by', got.toFixed(1));
      }
    });
  }
}
expect(checkedHue > 2000, 'H1 checked enough hues', checkedHue);
// the split complement sits either side of the complement; analogous either side of the colour
{
  const o = F.oklch('#1F3FBF'), h = P.harmonies('#1F3FBF');
  const s = h.split.map((x) => hueGap(o[2], F.oklch(x)[2]));
  expect(s[0] > 140 && s[0] < 160 && s[1] < -140 && s[1] > -160, 'H1 split either side of the complement', s);
  const a = h.analogous.map((x) => hueGap(o[2], F.oklch(x)[2]));
  expect(a[0] > 25 && a[0] < 35 && a[1] < -25 && a[1] > -35, 'H1 analogous either side', a);
}
// a vivid colour whose turned hue is out of sRGB at that lightness comes back with less chroma, never clipped
{
  const vivid = '#00FF00', o = F.oklch(vivid), h = P.harmonies(vivid);
  const q = F.oklch(h.complement[0]);
  expect(q[1] < o[1] - 0.05 && Math.abs(q[0] - o[0]) < 0.012, 'H1 gamut-mapped by lowering chroma (lightness kept)', h.complement[0], q.map((v) => v.toFixed(3)));
}

// H2
for (const g of ['#000000', '#FFFFFF', '#808080', '#1C1B19'.replace('1C1B19', '444444')]) {
  const h = P.harmonies(g), all = [].concat(h.complement, h.split, h.triad, h.analogous);
  expect(all.every((x) => x === g), 'H2 a grey stays that grey', g, all);
}
for (const bad of ['red', '#12345', '', null, '#GGGGGG']) {
  let threw = false; try { P.harmonies(bad); } catch { threw = true; }
  expect(threw, 'H2 a bad colour throws', bad);
}

// H3
for (const hex of picks.slice(0, 200)) {
  const o = F.oklch(hex);
  for (const L of [0.15, 0.35, 0.5, 0.65, 0.85]) {
    const out = P.lighten(hex, L), q = F.oklch(out);
    expect(HEX.test(out), 'H3 valid hex', hex, L, out);
    expect(Math.abs(q[0] - L) < 0.012, 'H3 lightness set', hex, L, out, q[0].toFixed(3));
    expect(q[1] <= o[1] + 0.006, 'H3 chroma never raised', hex, L, out);
    if (o[1] > 0.06 && q[1] > 0.04) expect(Math.abs(hueGap(o[2], q[2])) <= (q[1] > 0.08 ? 2.5 : 6), 'H3 hue kept', hex, L, out, hueGap(o[2], q[2]).toFixed(1));
  }
  expect(P.lighten(hex, 0) === '#000000' && P.lighten(hex, 1) === '#FFFFFF', 'H3 0 is black and 1 is white', hex, P.lighten(hex, 0), P.lighten(hex, 1));
  expect(P.lighten(hex, -2) === '#000000' && P.lighten(hex, 9) === '#FFFFFF', 'H3 clamps outside 0..1', hex);
}
// lighter goes up, darker goes down, in order
{
  const ls = [0.1, 0.3, 0.5, 0.7, 0.9].map((L) => F.oklch(P.lighten('#2E7D4F', L))[0]);
  expect(ls.every((v, i) => i === 0 || v > ls[i - 1]), 'H3 lighter is lighter', ls);
  const wcag = [0.2, 0.5, 0.8].map((L) => C.lum(P.lighten('#C8402F', L)));
  expect(wcag[0] < wcag[1] && wcag[1] < wcag[2], 'H3 lighter has more luminance too', wcag);
}

// H4 without fills.js the popover uses its own copy of the OKLCH maths, with the same answers
{
  const bare = { console }; bare.window = bare; bare.globalThis = bare; vm.createContext(bare);
  vm.runInContext(readFileSync(join(root, 'src/picker.js'), 'utf8'), bare);
  const Q = bare.FrostingPicker;
  const diff = picks.filter((hex) => JSON.stringify(Q.harmonies(hex)) !== JSON.stringify(P.harmonies(hex)) || Q.lighten(hex, 0.42) !== P.lighten(hex, 0.42));
  expect(!diff.length, 'H4 picker.js alone gives the same harmonies and lighten as with fills.js', diff.slice(0, 5));
}

console.log(fails ? `FAIL: ${fails} failures` : `PASS: harmonies on ${picks.length} colours (${checkedHue} hue turns checked), greys, bad input, lighten`);
if (fails) process.exitCode = 1;
