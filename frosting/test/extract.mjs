// The picture reader (v1.9, src/extract.js), no browser: synthetic logos drawn as RGBA pixel arrays.
//  E1 two inks on white: both inks come back, exact, white is not a chip, no 'bg', the more saturated is 'a'
//  E2 one ink on transparent (with soft alpha edges): just the ink, guess 'a'
//  E3 a dark full background with a light ink: the background comes back first as 'bg', the ink as 'a'
//  E4 two inks touching, with anti-aliased edges between them and the white: no in-between colour comes back
//  E5 a gradient-ish photo strip: no crash, at most 5 chips, valid hexes, shares add up to 1
//  E6 only the backdrop: one chip, 'bg'; max is respected; the same pixels give the same answer
//  E7 fromImage rejects non-pictures and files over 10 MB with a readable message
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = { console, Blob, Map, Promise }; sandbox.window = sandbox; sandbox.globalThis = sandbox; vm.createContext(sandbox);
vm.runInContext(readFileSync(join(root, 'src/extract.js'), 'utf8'), sandbox);
const X = sandbox.FrostingExtract;
let fails = 0;
const expect = (c, ...m) => { if (!c) { fails++; if (fails < 30) console.log('FAIL', ...m); } };
const HEX = /^#[0-9A-F]{6}$/;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const dE = (h1, h2) => { const p = X.oklab(...rgb(h1)), q = X.oklab(...rgb(h2)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 100; };
const valid = (out, label) => {
  expect(Array.isArray(out) && out.length >= 1 && out.length <= 5, label, 'gives 1..5 chips', out && out.length);
  for (const c of out) {
    expect(HEX.test(c.hex), label, 'uppercase hex', c.hex);
    expect(c.share > 0 && c.share <= 1, label, 'share in 0..1', c.share);
    expect(c.guess === 'bg' || c.guess === 'a' || c.guess === 'b' || c.guess === null, label, 'guess', c.guess);
  }
  const sum = out.reduce((s, c) => s + c.share, 0);
  expect(Math.abs(sum - 1) < 0.01, label, 'shares add up to 1', sum);
  expect(out.every((c, i) => i === 0 || c.share <= out[i - 1].share), label, 'largest first', out.map((c) => c.share));
  expect(out.filter((c) => c.guess === 'bg').length <= 1 && out.filter((c) => c.guess === 'a').length <= 1 && out.filter((c) => c.guess === 'b').length <= 1, label, 'each guess at most once');
};

// a tiny painter: shapes with anti-aliased edges, blended over what is already there (straight alpha)
function canvas(w, h, fill) {
  const d = new Uint8ClampedArray(w * h * 4);
  if (fill) for (let i = 0; i < w * h; i++) d.set(fill, i * 4);
  return { w, h, d };
}
function paint(c, coverage, hex, alpha = 255) {   // coverage(x+.5, y+.5) → 0..1
  const [r, g, b] = rgb(hex);
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    // 4×4 supersampling for the coverage, as a real rasteriser would
    let cov = 0;
    for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) cov += coverage(x + (sx + 0.5) / 4, y + (sy + 0.5) / 4) ? 1 : 0;
    cov /= 16;
    if (!cov) continue;
    const o = (y * c.w + x) * 4, a = cov * alpha / 255, da = c.d[o + 3] / 255, oa = a + da * (1 - a);
    if (!oa) continue;
    c.d[o] = (r * a + c.d[o] * da * (1 - a)) / oa;
    c.d[o + 1] = (g * a + c.d[o + 1] * da * (1 - a)) / oa;
    c.d[o + 2] = (b * a + c.d[o + 2] * da * (1 - a)) / oa;
    c.d[o + 3] = oa * 255;
  }
}
const circle = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
const ring = (cx, cy, r0, r1) => (x, y) => { const d = Math.hypot(x - cx, y - cy); return d >= r0 && d <= r1; };
const read = (c, opts) => X.fromPixels(c.d, c.w, c.h, opts);
const WHITE = [255, 255, 255, 255];

// E1 two inks on white
{
  const RED = '#C8402F', BLUE = '#1F3FBF';
  const c = canvas(240, 120, WHITE);
  paint(c, circle(60, 60, 38.3), RED);
  paint(c, rect(120.4, 30.6, 210.3, 89.2), BLUE);
  paint(c, ring(165, 60, 8, 12.5), '#FFFFFF');   // a white counter inside the blue, like a letter's hole
  const out = read(c);
  valid(out, 'E1');
  expect(out.length === 2, 'E1 two inks', JSON.stringify(out));
  const red = out.find((x) => x.hex === RED), blue = out.find((x) => x.hex === BLUE);
  expect(red && blue, 'E1 the exact inks', JSON.stringify(out));
  expect(!out.some((x) => dE(x.hex, '#FFFFFF') < 10), 'E1 white is not a chip', JSON.stringify(out));
  expect(!out.some((x) => x.guess === 'bg'), 'E1 no background guessed', JSON.stringify(out));
  const C = (h) => { const p = X.oklab(...rgb(h)); return Math.hypot(p[1], p[2]); };
  const [more, less] = C(RED) > C(BLUE) ? [red, blue] : [blue, red];
  expect(more && more.guess === 'a' && less && less.guess === 'b', 'E1 the more saturated (OKLCH chroma) is a, the other b', JSON.stringify(out));
}

// E2 one ink on transparent, soft alpha edges
{
  const GREEN = '#2E7D4F';
  const c = canvas(160, 160);
  paint(c, circle(80, 80, 61.7), GREEN);
  paint(c, rect(20, 140, 141.5, 152), GREEN, 200);   // a slightly see-through underline
  const out = read(c);
  valid(out, 'E2');
  expect(out.length === 1 && out[0].hex === GREEN && out[0].guess === 'a', 'E2 just the ink, as a', JSON.stringify(out));
}

// E3 a dark full background with a light ink
{
  const NAVY = '#0F1E3C', CREAM = '#F4E9D8';
  const c = canvas(256, 144, [...rgb(NAVY), 255]);
  for (let i = 0; i < 5; i++) paint(c, rect(30.3 + i * 40, 50.5, 58.6 + i * 40, 95.1), CREAM);   // a word of light letters
  paint(c, circle(220, 40, 14.4), CREAM);
  const out = read(c);
  valid(out, 'E3');
  expect(out.length === 2, 'E3 two colours', JSON.stringify(out));
  expect(out[0] && out[0].hex === NAVY && out[0].guess === 'bg', 'E3 the dark background first, as bg', JSON.stringify(out));
  expect(out[1] && out[1].hex === CREAM && out[1].guess === 'a', 'E3 the light ink as a', JSON.stringify(out));
}

// E3b a dark area that does not fill the picture is not the background
{
  const c = canvas(240, 120, WHITE);
  paint(c, rect(0, 0, 160, 120), '#14213D');   // dark, over half, but misses the right side
  paint(c, circle(200, 60, 20.3), '#E85D04');
  const out = read(c);
  valid(out, 'E3b');
  expect(!out.some((x) => x.guess === 'bg'), 'E3b a dark area that misses a side is not bg', JSON.stringify(out));
}

// E4 two inks touching, anti-aliased against each other and the white: no purple, no pink
{
  const RED = '#D62828', BLUE = '#003F88';
  const c = canvas(200, 100, WHITE);
  paint(c, circle(70, 50, 36.6), RED);
  paint(c, circle(125, 50, 36.6), BLUE);   // overlaps the red: a blended seam
  const out = read(c);
  valid(out, 'E4');
  expect(out.length === 2 && out.some((x) => x.hex === RED) && out.some((x) => x.hex === BLUE), 'E4 just the two inks', JSON.stringify(out));
}

// E5 a gradient-ish photo strip
{
  const c = canvas(256, 64);
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) {
    const o = (y * 256 + x) * 4, t = x / 255, u = y / 63;
    c.d[o] = 40 + 200 * t + (rnd() - 0.5) * 30;
    c.d[o + 1] = 90 + 120 * Math.sin(t * 3 + u) + (rnd() - 0.5) * 30;
    c.d[o + 2] = 200 - 150 * t * u + (rnd() - 0.5) * 30;
    c.d[o + 3] = 255;
  }
  const out = read(c);
  valid(out, 'E5');
  const out3 = read(c, { max: 3 });
  valid(out3, 'E5 max 3');
  expect(out3.length <= 3, 'E5 max 3 gives at most 3', out3.length);
}

// E6 only the backdrop; max; determinism
{
  const out = read(canvas(50, 40, WHITE));
  expect(out.length === 1 && out[0].hex === '#FFFFFF' && out[0].guess === 'bg' && out[0].share === 1, 'E6 a blank picture is its backdrop, bg', JSON.stringify(out));
  expect(read(canvas(10, 10)).length === 0, 'E6 a fully transparent picture gives nothing');

  const c = canvas(300, 100, WHITE), inks = ['#C8402F', '#1F3FBF', '#2E7D4F', '#F2B705'];
  inks.forEach((h, i) => paint(c, rect(20 + i * 70, 20, 75 + i * 70, 80), h));
  const four = read(c);
  valid(four, 'E6 four inks');
  expect(four.length === 4 && inks.every((h) => four.some((x) => x.hex === h)), 'E6 four inks come back', JSON.stringify(four));
  expect(four.filter((x) => x.guess === null).length === 2, 'E6 chips past a and b have guess null', JSON.stringify(four));
  const two = read(c, { max: 2 });
  expect(two.length === 2, 'E6 max 2 gives 2', JSON.stringify(two));
  expect(JSON.stringify(read(c)) === JSON.stringify(four), 'E6 same pixels, same answer');
  let threw = false; try { X.fromPixels(new Uint8ClampedArray(4), 2, 2); } catch { threw = true; }
  expect(threw, 'E6 too few pixels for the size throws');
}

// E7 fromImage refuses what it cannot read, readably
{
  const r1 = await X.fromImage(new Blob(['hello'], { type: 'text/plain' })).then(() => '', (e) => e.message);
  expect(/not a picture/.test(r1), 'E7 a text file is refused as not a picture', r1);
  const r2 = await X.fromImage(new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], { type: 'image/png' })).then(() => '', (e) => e.message);
  expect(/over 10 MB/.test(r2), 'E7 an 11 MB PNG is refused as over 10 MB', r2);
  const r3 = await X.fromImage(null).then(() => '', (e) => e.message);
  expect(r3.length > 0, 'E7 nothing is refused', r3);
  const r4 = await X.fromImage({}).then(() => '', (e) => e.message);
  expect(/not a picture/.test(r4), 'E7 a plain object is refused', r4);
}

// a dark website screenshot: a near-black #111111 background that fills it is the background, not paper
{
  const c = canvas(120, 80, [17, 17, 17, 255]);
  paint(c, rect(20, 20, 60, 60), '#F5C518'); paint(c, rect(70, 30, 100, 50), '#EEEEEE');
  const out = read(c);
  valid(out, 'dark site');
  const bg = out.find((q) => q.guess === 'bg');
  expect(bg && dE(bg.hex, '#111111') < 3, 'a near-black background that fills the picture comes back as bg', JSON.stringify(out));
  expect(out.some((q) => dE(q.hex, '#F5C518') < 3), 'its yellow ink comes back', JSON.stringify(out));
}
console.log(fails ? `FAIL: ${fails} failures` : 'PASS: picture reader on synthetic logos (two inks on white, ink on transparent, dark background, touching inks, photo strip, blank, max, refusals)');
if (fails) process.exitCode = 1;
