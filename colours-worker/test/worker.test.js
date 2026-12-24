// Offline tests: the handler runs against a mocked fetch, nothing touches the network.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle, resetMemoryLimiter, coloursIn, coloursInCss, LIMITS } from '../src/index.js';

const PAGE = `<!doctype html>
<html><head>
  <meta name="theme-color" content="#0B5FFF">
  <meta property="og:image" content="/social.png">
  <link rel="icon" href="/favicon.ico">
  <link rel="apple-touch-icon" href="/touch.png">
  <link rel="stylesheet" href="/site.css">
  <link rel="stylesheet" href="https://cdn.example.net/missing.css">
  <style>
    #fade, .bad { color: #ff6600; border: 1px solid rgb(255 102 0); }
    .x { background: transparent; color: rgba(0, 0, 0, 0); }
  </style>
  <script>var secret = "#123456";</script>
</head>
<body style="background:#ffffff;color:#000">
  <!-- <div style="color:#abcdef"></div> -->
  <header style="background-color: hsl(150, 50%, 40%)">
    <img class="site-logo" src="img/brand.svg" alt="Acme">
  </header>
  <p>Some private page text that must never be returned.</p>
</body></html>`;

const CSS = `
/* #999999 in a comment is ignored */
:root { --brand: #0b5fff; }
.btn { background: #0B5FFF; color: #fff; }
.btn:hover { background: #0a4fd6; }
@media (min-width: 40em) { .card { border-color: #ff6600; } }
`;

let routes;
let calls;
const realFetch = globalThis.fetch;

function mockFetch() {
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    calls.push(url);
    const route = routes[url];
    if (!route) return new Response('nope', { status: 404 });
    return route(init);
  };
}

function page(body, type = 'text/html; charset=utf-8', extra = {}) {
  return () => new Response(body, { headers: { 'Content-Type': type, ...extra } });
}

function hanging() {
  return (init) =>
    new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => reject(init.signal.reason));
    });
}

async function call(path, env = {}, method = 'GET') {
  const res = await handle(new Request('https://fournee-colours.test' + path, { method }), env);
  return res;
}

beforeEach(() => {
  resetMemoryLimiter();
  calls = [];
  routes = {
    'https://acme.example/': page(PAGE),
    'https://acme.example/site.css': page(CSS, 'text/css'),
  };
  mockFetch();
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

test('colours are counted from the page and its stylesheet, largest share first', async () => {
  const res = await call('/colours?url=' + encodeURIComponent('https://acme.example/'));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  const body = await res.json();
  const { colours } = body.data;

  // theme-color (weight 5) + 2 stylesheet uses
  assert.deepEqual(colours[0], { hex: '#0b5fff', share: colours[0].share, where: 'theme-color' });
  const byHex = Object.fromEntries(colours.map((c) => [c.hex, c]));
  // #ff6600 twice in <style> (hex and rgb()) and once in the stylesheet
  assert.equal(byHex['#ff6600'].where, 'style');
  assert.ok(byHex['#0a4fd6'], 'hover colour from the stylesheet');
  assert.equal(byHex['#0a4fd6'].where, 'stylesheet');
  assert.ok(byHex['#339966'], 'hsl() converted');
  assert.equal(byHex['#339966'].where, 'inline');

  // ignored: white/black (other colours exist), transparent, comments, scripts, the comment in CSS
  for (const hex of ['#ffffff', '#000000', '#123456', '#abcdef', '#999999']) {
    assert.equal(byHex[hex], undefined, hex + ' should be ignored');
  }
  assert.ok(colours.length <= 8);
  const sum = colours.reduce((s, c) => s + c.share, 0);
  assert.ok(Math.abs(sum - 1) < 0.01, 'shares add up to 1');
  for (let i = 1; i < colours.length; i++) assert.ok(colours[i - 1].share >= colours[i].share);

  // the page itself never comes back
  assert.ok(!JSON.stringify(body).includes('private page text'));
  // the missing stylesheet was tried and skipped
  assert.ok(calls.includes('https://cdn.example.net/missing.css'));
});

test('the logo prefers apple-touch-icon, then an <img> named logo, then og:image, then icon', async () => {
  let body = await (await call('/colours?url=https://acme.example/')).json();
  assert.equal(body.data.logo, 'https://acme.example/touch.png');

  routes['https://acme.example/'] = page(PAGE.replace(/<link rel="apple-touch-icon"[^>]*>/, ''));
  body = await (await call('/colours?url=https://acme.example/')).json();
  assert.equal(body.data.logo, 'https://acme.example/img/brand.svg');

  routes['https://acme.example/'] = page(
    PAGE.replace(/<link rel="apple-touch-icon"[^>]*>/, '').replace(/<img[^>]*>/, ''),
  );
  body = await (await call('/colours?url=https://acme.example/')).json();
  assert.equal(body.data.logo, 'https://acme.example/social.png');

  routes['https://acme.example/'] = page('<link rel="shortcut icon" href="//static.acme.example/i.png">');
  body = await (await call('/colours?url=https://acme.example/')).json();
  assert.equal(body.data.logo, 'https://static.acme.example/i.png');

  routes['https://acme.example/'] = page('<p>nothing</p>');
  body = await (await call('/colours?url=https://acme.example/')).json();
  assert.equal(body.data.logo, null);
});

test('white and black are kept when they are all there is', async () => {
  routes['https://acme.example/'] = page('<body style="background:#fff;color:#000000"><p style="color:#000">x</p>');
  const body = await (await call('/colours?url=https://acme.example/')).json();
  assert.deepEqual(body.data.colours.map((c) => c.hex), ['#000000', '#ffffff']);
});

test('at most eight colours come back', async () => {
  const many = Array.from({ length: 20 }, (_, i) => `<i style="color:#${(i + 16).toString(16)}2233"></i>`).join('');
  routes['https://acme.example/'] = page(many);
  const body = await (await call('/colours?url=https://acme.example/')).json();
  assert.equal(body.data.colours.length, 8);
});

test('only three stylesheets are fetched', async () => {
  const links = Array.from({ length: 6 }, (_, i) => `<link rel="stylesheet" href="/s${i}.css">`).join('');
  routes['https://acme.example/'] = page(links);
  await call('/colours?url=https://acme.example/');
  assert.equal(calls.filter((u) => u.endsWith('.css')).length, 3);
});

test('bad schemes, bad addresses and private hosts are refused before any fetch', async () => {
  for (const [target, code] of [
    ['ftp://acme.example/', 'bad_scheme'],
    ['javascript:alert(1)', 'bad_scheme'],
    ['file:///etc/passwd', 'bad_scheme'],
    ['not a url', 'bad_url'],
    ['http://localhost:8080/', 'blocked_host'],
    ['http://127.0.0.1/', 'blocked_host'],
    ['http://192.168.1.10/', 'blocked_host'],
    ['http://[::1]/', 'blocked_host'],
  ]) {
    const res = await call('/colours?url=' + encodeURIComponent(target));
    assert.equal(res.status, 400, target);
    const body = await res.json();
    assert.equal(body.error.code, code, target);
    assert.ok(body.error.message.length > 0);
  }
  const missing = await call('/colours');
  assert.equal((await missing.json()).error.code, 'missing_url');
  assert.equal(calls.length, 0);
});

test('a page over 2 MB is refused, by header and while streaming', async () => {
  const big = 'a'.repeat(LIMITS.pageBytes + 1);
  routes['https://acme.example/'] = page(big);
  let res = await call('/colours?url=https://acme.example/');
  assert.equal(res.status, 413);
  assert.equal((await res.json()).error.code, 'too_large');

  routes['https://acme.example/'] = page('x', 'text/html', { 'Content-Length': String(LIMITS.pageBytes + 10) });
  res = await call('/colours?url=https://acme.example/');
  assert.equal(res.status, 413);
});

test('a page that is not HTML is refused', async () => {
  routes['https://acme.example/'] = page('{}', 'application/json');
  const res = await call('/colours?url=https://acme.example/');
  assert.equal(res.status, 415);
  assert.equal((await res.json()).error.code, 'not_html');
});

test('an upstream error status is reported', async () => {
  const res = await call('/colours?url=https://acme.example/gone');
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error.code, 'upstream_status');
});

test('a slow site times out with a readable error', async () => {
  routes['https://slow.example/'] = hanging();
  const started = Date.now();
  const res = await call('/colours?url=https://slow.example/', { TIMEOUT_MS: 50 });
  assert.equal(res.status, 504);
  const body = await res.json();
  assert.equal(body.error.code, 'timeout');
  assert.ok(Date.now() - started < 2000);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});

test('the default timeout is 5 seconds', () => {
  assert.equal(LIMITS.timeoutMs, 5000);
});

test('/image passes an image back', async () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  routes['https://acme.example/touch.png'] = () => new Response(png, { headers: { 'Content-Type': 'image/png', 'Set-Cookie': 'a=b' } });
  const res = await call('/image?url=https://acme.example/touch.png');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Content-Type'), 'image/png');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(res.headers.get('Set-Cookie'), null);
  assert.match(res.headers.get('Content-Security-Policy'), /sandbox/);
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), png);
});

test('/image refuses things that are not images', async () => {
  routes['https://acme.example/page'] = page('<html></html>');
  const res = await call('/image?url=https://acme.example/page');
  assert.equal(res.status, 415);
  assert.equal((await res.json()).error.code, 'not_image');
});

test('/image refuses images over 1 MB', async () => {
  routes['https://acme.example/huge.png'] = () =>
    new Response(new Uint8Array(LIMITS.imageBytes + 1), { headers: { 'Content-Type': 'image/png' } });
  const res = await call('/image?url=https://acme.example/huge.png');
  assert.equal(res.status, 413);
  assert.equal((await res.json()).error.code, 'too_large');
});

test('/image refuses a bad scheme', async () => {
  const res = await call('/image?url=' + encodeURIComponent('data:image/png;base64,AAAA'));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'bad_scheme');
});

test('only GET is answered, and CORS is sent on GET only', async () => {
  const res = await call('/colours?url=https://acme.example/', {}, 'POST');
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal((await res.json()).error.code, 'method_not_allowed');

  const notFound = await call('/elsewhere');
  assert.equal(notFound.status, 404);
  assert.equal((await notFound.json()).error.code, 'not_found');
});

test('the rate limit uses the binding when present, else an in-memory count', async () => {
  const seen = [];
  const env = { RATE_LIMITER: { limit: async ({ key }) => (seen.push(key), { success: false }) } };
  let res = await handle(
    new Request('https://w.test/colours?url=https://acme.example/', { headers: { 'CF-Connecting-IP': '203.0.113.9' } }),
    env,
  );
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error.code, 'rate_limited');
  assert.deepEqual(seen, ['203.0.113.9']);

  const small = { RATE_LIMIT_PER_MINUTE: 2 };
  assert.equal((await call('/colours?url=https://acme.example/', small)).status, 200);
  assert.equal((await call('/colours?url=https://acme.example/', small)).status, 200);
  res = await call('/colours?url=https://acme.example/', small);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Retry-After'), '60');
});

test('colour parsing: hex lengths, rgb/hsl syntaxes, alpha', () => {
  assert.deepEqual(coloursIn('#abc #AABBCC #abcd #11223344 #11223300 #1234'), ['#aabbcc', '#aabbcc', '#aabbcc', '#112233', '#112233']);
  assert.deepEqual(coloursIn('rgb(10,20,30) rgba(10 20 30 / 50%) rgb(100% 0% 0%) rgba(1,2,3,0)'), ['#0a141e', '#0a141e', '#ff0000']);
  assert.deepEqual(coloursIn('hsl(0 100% 50%) hsla(120deg, 100%, 25%, .5) hsl(0.5turn 100% 50%)'), ['#ff0000', '#008000', '#00ffff']);
  assert.deepEqual(coloursIn('rgb(var(--x)) transparent red'), []);
  assert.deepEqual(coloursInCss('#bad, #fade:hover { color: #cafe00 }'), ['#cafe00']);
});
