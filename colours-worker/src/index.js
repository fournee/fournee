// fournee-colours: reads a web page's colours and logo for the Fournée panel.
//
//   GET /colours?url=…  -> { data: { colours: [{ hex, share, where }], logo } }
//   GET /image?url=…    -> the image itself (image/* only, up to 1 MB)
//
// Errors are always { error: { code, message } }. The page text is never returned.
// Parsing is done with small regular expressions rather than HTMLRewriter so the
// same code runs unchanged under `node --test` and in the Workers runtime.

export const LIMITS = {
  pageBytes: 2 * 1024 * 1024,
  stylesheetBytes: 500 * 1024,
  stylesheets: 3,
  imageBytes: 1024 * 1024,
  timeoutMs: 5000,
  maxColours: 8,
  // Fallback limiter, used only when the RATE_LIMITER binding is absent.
  perMinute: 30,
};

// theme-color is the site saying "this is my colour", so it counts as several uses.
const THEME_WEIGHT = 5;

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const CORS = { 'Access-Control-Allow-Origin': '*' };

function json(status, body, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...CORS,
      ...extra,
    },
  });
}

function errorResponse(err) {
  if (err instanceof HttpError) {
    return json(err.status, { error: { code: err.code, message: err.message } });
  }
  return json(500, { error: { code: 'internal', message: 'Something went wrong reading that address.' } });
}

// ---------------------------------------------------------------- rate limit

const memoryHits = new Map();

export function resetMemoryLimiter() {
  memoryHits.clear();
}

async function allowed(request, env) {
  const key = request.headers.get('CF-Connecting-IP') || 'local';
  if (env && env.RATE_LIMITER && typeof env.RATE_LIMITER.limit === 'function') {
    const { success } = await env.RATE_LIMITER.limit({ key });
    return success;
  }
  const limit = Number(env && env.RATE_LIMIT_PER_MINUTE) || LIMITS.perMinute;
  const now = Date.now();
  const entry = memoryHits.get(key);
  if (!entry || now - entry.start >= 60_000) {
    memoryHits.set(key, { start: now, count: 1 });
    if (memoryHits.size > 10_000) memoryHits.clear();
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

// ---------------------------------------------------------------- fetching

const PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[::1?\]|\[f[cd][0-9a-f:]*\]|\[fe80:[0-9a-f:]*\])$/i;

export function checkUrl(raw) {
  if (!raw) throw new HttpError(400, 'missing_url', 'Add ?url= with the address to read.');
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(400, 'bad_url', 'That is not a web address.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new HttpError(400, 'bad_scheme', 'Only http and https addresses can be read.');
  }
  if (url.username || url.password) {
    throw new HttpError(400, 'bad_url', 'Addresses with a user name or password are not read.');
  }
  if (PRIVATE_HOST.test(url.hostname)) {
    throw new HttpError(400, 'blocked_host', 'Local and private addresses are not read.');
  }
  return url;
}

async function get(url, accept, timeoutMs) {
  try {
    return await fetch(url.toString(), {
      headers: { Accept: accept, 'User-Agent': 'fournee-colours/1.0 (+https://fournee.github.io/fournee/)' },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw fetchFailure(err);
  }
}

function fetchFailure(err) {
  if (err instanceof HttpError) return err;
  if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
    return new HttpError(504, 'timeout', 'The site took longer than 5 seconds to answer.');
  }
  return new HttpError(502, 'unreachable', 'The site could not be reached.');
}

// Reads a body as bytes, refusing anything over `max` (by header first, then while streaming).
async function readCapped(response, max, what) {
  const tooLarge = () => new HttpError(413, 'too_large', `The ${what} is larger than ${Math.round(max / 1024)} KB.`);
  const declared = Number(response.headers.get('Content-Length'));
  if (declared && declared > max) {
    try { await response.body?.cancel(); } catch {}
    throw tooLarge();
  }
  if (!response.body) return new Uint8Array(0);
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        try { await reader.cancel(); } catch {}
        throw tooLarge();
      }
      chunks.push(value);
    }
  } catch (err) {
    throw fetchFailure(err);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

function upstreamStatus(response) {
  if (!response.ok) {
    throw new HttpError(502, 'upstream_status', `The site answered with status ${response.status}.`);
  }
}

// ---------------------------------------------------------------- colours

function clamp255(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function toHex(r, g, b) {
  return '#' + [r, g, b].map((v) => clamp255(v).toString(16).padStart(2, '0')).join('');
}

function channel(token, scale = 255) {
  token = token.trim();
  if (token.endsWith('%')) return (parseFloat(token) / 100) * scale;
  return parseFloat(token);
}

function alpha(token) {
  if (token === undefined) return 1;
  token = token.trim();
  if (token.endsWith('%')) return parseFloat(token) / 100;
  return parseFloat(token);
}

function splitArgs(inner) {
  // rgb(1, 2, 3, .5) | rgb(1 2 3 / .5)
  const [main, slashAlpha] = inner.split('/');
  const parts = main.split(/[\s,]+/).filter(Boolean);
  if (slashAlpha !== undefined) parts[3] = slashAlpha;
  return parts;
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function hue(token) {
  token = token.trim().toLowerCase();
  const n = parseFloat(token);
  if (token.endsWith('turn')) return n * 360;
  if (token.endsWith('grad')) return n * 0.9;
  if (token.endsWith('rad')) return (n * 180) / Math.PI;
  return n;
}

const COLOUR = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])|\b(rgba?|hsla?)\(\s*([^()]*?)\s*\)/gi;

// Every colour written in a CSS value (or attribute value), as lowercase #rrggbb.
export function coloursIn(text) {
  const found = [];
  if (!text) return found;
  for (const m of text.matchAll(COLOUR)) {
    if (m[1]) {
      let h = m[1].toLowerCase();
      if (h.length <= 4) {
        if (h.length === 4 && h[3] === '0') continue;
        h = h.slice(0, 3).split('').map((c) => c + c).join('');
      } else if (h.length === 8) {
        if (h.slice(6) === '00') continue;
        h = h.slice(0, 6);
      }
      found.push('#' + h);
      continue;
    }
    const fn = m[2].toLowerCase();
    const inner = m[3];
    if (/var\(|calc\(|from\s/i.test(inner)) continue;
    const p = splitArgs(inner);
    if (p.length < 3) continue;
    const a = alpha(p[3]);
    if (!(a > 0)) continue;
    let rgb;
    if (fn.startsWith('rgb')) {
      rgb = [channel(p[0]), channel(p[1]), channel(p[2])];
    } else {
      rgb = hslToRgb(hue(p[0]), parseFloat(p[1]) / 100, parseFloat(p[2]) / 100);
    }
    if (rgb.some((v) => Number.isNaN(v))) continue;
    found.push(toHex(...rgb));
  }
  return found;
}

// Colours in a stylesheet's declarations only, so id selectors like #fade or #bad are not taken.
export function coloursInCss(css) {
  const out = [];
  if (!css) return out;
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const block of css.matchAll(/\{([^{}]*)\}/g)) {
    for (const decl of block[1].split(';')) {
      const colon = decl.indexOf(':');
      if (colon < 0) continue;
      out.push(...coloursIn(decl.slice(colon + 1)));
    }
  }
  return out;
}

class Tally {
  constructor() {
    this.map = new Map();
  }
  add(hex, where, weight = 1) {
    let e = this.map.get(hex);
    if (!e) this.map.set(hex, (e = { hex, count: 0, from: {} }));
    e.count += weight;
    e.from[where] = (e.from[where] || 0) + weight;
  }
  addAll(list, where, weight) {
    for (const hex of list) this.add(hex, where, weight);
  }
  result(max = LIMITS.maxColours) {
    const all = [...this.map.values()];
    const plain = (e) => e.hex === '#ffffff' || e.hex === '#000000';
    const kept = all.some((e) => !plain(e)) ? all.filter((e) => !plain(e)) : all;
    kept.sort((a, b) => b.count - a.count || a.hex.localeCompare(b.hex));
    const top = kept.slice(0, max);
    const total = top.reduce((s, e) => s + e.count, 0) || 1;
    return top.map((e) => ({
      hex: e.hex,
      share: Math.round((e.count / total) * 1000) / 1000,
      where: Object.entries(e.from).sort((a, b) => b[1] - a[1])[0][0],
    }));
  }
}

// ---------------------------------------------------------------- HTML

function decodeEntities(s) {
  return s
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/gi, '&');
}

function attributes(source) {
  const attrs = {};
  for (const m of source.matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    const name = m[1].toLowerCase();
    if (name in attrs) continue;
    attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function absolute(href, base) {
  if (!href) return null;
  try {
    const u = new URL(href.trim(), base);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

// Reads one HTML document: colours, stylesheet addresses, the logo. Pure, no network.
export function readHtml(html, pageUrl) {
  const tally = new Tally();
  const styleBlocks = [];
  html = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (_, css) => {
      styleBlocks.push(css);
      return '';
    });

  let base = pageUrl;
  const stylesheets = [];
  const logo = { touch: null, img: null, og: null, icon: null };

  for (const m of html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)) {
    const tag = m[1].toLowerCase();
    const a = attributes(m[2]);

    if (a.style) tally.addAll(coloursIn(a.style), 'inline');
    for (const k of ['fill', 'stroke', 'stop-color', 'color', 'bgcolor']) {
      if (a[k] && tag !== 'meta' && tag !== 'link') tally.addAll(coloursIn(a[k]), 'inline');
    }

    if (tag === 'base' && a.href && base === pageUrl) {
      base = absolute(a.href, pageUrl) || pageUrl;
    } else if (tag === 'meta') {
      const name = (a.name || a.property || '').toLowerCase();
      if (name === 'theme-color' || name === 'msapplication-tilecolor') {
        tally.addAll(coloursIn(a.content), 'theme-color', THEME_WEIGHT);
      } else if ((name === 'og:image' || name === 'og:image:url' || name === 'og:image:secure_url') && !logo.og) {
        logo.og = a.content;
      }
    } else if (tag === 'link') {
      const rel = (a.rel || '').toLowerCase().split(/\s+/);
      if (rel.includes('stylesheet') && !rel.includes('alternate') && a.href) {
        stylesheets.push(a.href);
      }
      if ((rel.includes('apple-touch-icon') || rel.includes('apple-touch-icon-precomposed')) && a.href && !logo.touch) {
        logo.touch = a.href;
      } else if (rel.includes('icon') && a.href && !logo.icon) {
        logo.icon = a.href;
      }
    } else if (tag === 'img' && !logo.img) {
      const src = a.src || (a.srcset || '').split(/\s+/)[0] || a['data-src'];
      const named = [a.src, a.alt, a.class, a['data-src']].some((v) => v && /logo/i.test(v));
      if (src && named) logo.img = src;
    }
  }

  for (const css of styleBlocks) tally.addAll(coloursInCss(css), 'style');

  const sheets = [];
  for (const href of stylesheets) {
    const abs = absolute(href, base);
    if (abs && !sheets.includes(abs)) sheets.push(abs);
    if (sheets.length >= LIMITS.stylesheets) break;
  }

  let logoUrl = null;
  for (const candidate of [logo.touch, logo.img, logo.og, logo.icon]) {
    logoUrl = absolute(candidate, base);
    if (logoUrl) break;
  }

  return { tally, stylesheets: sheets, logo: logoUrl };
}

// ---------------------------------------------------------------- routes

async function colours(target, env) {
  const timeout = Number(env && env.TIMEOUT_MS) || LIMITS.timeoutMs;
  const started = Date.now();
  const response = await get(target, 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1', timeout);
  upstreamStatus(response);
  const type = (response.headers.get('Content-Type') || '').toLowerCase();
  if (type && !type.includes('html')) {
    try { await response.body?.cancel(); } catch {}
    throw new HttpError(415, 'not_html', 'That address is not a web page.');
  }
  const bytes = await readCapped(response, LIMITS.pageBytes, 'page');
  const html = new TextDecoder().decode(bytes);
  const pageUrl = response.url || target.toString();
  const { tally, stylesheets, logo } = readHtml(html, pageUrl);

  const left = Math.max(500, timeout - (Date.now() - started));
  const sheets = await Promise.all(
    stylesheets.map(async (href) => {
      try {
        const u = checkUrl(href);
        const r = await get(u, 'text/css,*/*;q=0.1', left);
        if (!r.ok) return '';
        return new TextDecoder().decode(await readCapped(r, LIMITS.stylesheetBytes, 'stylesheet'));
      } catch {
        return ''; // a missing or oversized stylesheet is skipped, not fatal
      }
    }),
  );
  for (const css of sheets) tally.addAll(coloursInCss(css), 'stylesheet');

  return json(200, { data: { colours: tally.result(), logo } }, { 'Cache-Control': 'public, max-age=3600' });
}

async function image(target, env) {
  const timeout = Number(env && env.TIMEOUT_MS) || LIMITS.timeoutMs;
  const response = await get(target, 'image/*', timeout);
  upstreamStatus(response);
  const type = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (!type.startsWith('image/')) {
    try { await response.body?.cancel(); } catch {}
    throw new HttpError(415, 'not_image', 'That address is not an image.');
  }
  const bytes = await readCapped(response, LIMITS.imageBytes, 'image');
  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': type,
      'Content-Length': String(bytes.byteLength),
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      // An SVG opened straight from this address can't run anything.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      ...CORS,
    },
  });
}

export async function handle(request, env = {}) {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(
      JSON.stringify({ error: { code: 'method_not_allowed', message: 'Only GET is answered.' } }),
      { status: 405, headers: { 'Content-Type': 'application/json; charset=utf-8', Allow: 'GET' } },
    );
  }
  try {
    if (url.pathname !== '/colours' && url.pathname !== '/image') {
      throw new HttpError(404, 'not_found', 'Use /colours?url=… or /image?url=….');
    }
    if (!(await allowed(request, env))) {
      return json(429, { error: { code: 'rate_limited', message: 'Too many requests. Try again in a minute.' } }, { 'Retry-After': '60' });
    }
    const target = checkUrl(url.searchParams.get('url'));
    return url.pathname === '/colours' ? await colours(target, env) : await image(target, env);
  } catch (err) {
    return errorResponse(err);
  }
}

export default {
  fetch: (request, env) => handle(request, env),
};
