# fournee-colours

A small Cloudflare Worker that reads a client's website and hands the Fournée panel its colours and logo, because a page in the browser can't read another site (spec v1.9, steps 9–11). It runs on its own `*.workers.dev` address, so there is no DNS record or route.

## What it answers

- `GET /colours?url=https://client.example/` →
  `{ "data": { "colours": [{ "hex": "#0b5fff", "share": 0.42, "where": "theme-color" }], "logo": "https://client.example/apple-touch-icon.png" } }`
  - Reads `<meta name="theme-color">` (counts as 5 uses), inline `style` and SVG `fill`/`stroke` attributes, `<style>` blocks, and up to three linked stylesheets.
  - Counts hex, `rgb()` and `hsl()` colours by how often each is used. Transparent colours are skipped; pure white and black only come back when nothing else is there. At most 8, largest share first; shares add up to 1. `where` is where a colour was mostly found: `theme-color`, `inline`, `style` or `stylesheet`.
  - Logo: `apple-touch-icon`, then an `<img>` whose src, alt or class says "logo", then `og:image`, then the site icon. An absolute address, or `null`.
- `GET /image?url=…` → the image itself, so the panel can read its pixels. Only `image/*`, up to 1 MB. SVGs are served with a sandboxing content-security rule.

Errors are always readable JSON: `{ "error": { "code": "bad_scheme", "message": "Only http and https addresses can be read." } }`. Codes: `missing_url`, `bad_url`, `bad_scheme`, `blocked_host`, `not_found`, `method_not_allowed`, `rate_limited`, `not_html`, `not_image`, `too_large`, `upstream_status`, `unreachable`, `timeout`.

## Limits

- http and https only; local and private addresses (localhost, 10.x, 192.168.x, …) refused.
- Page up to 2 MB, each stylesheet up to 500 KB (an oversized or missing stylesheet is skipped), images up to 1 MB.
- 5-second timeout.
- Only colours and images come back, never the page text.
- 30 requests a minute per visitor address (Cloudflare's rate-limiting binding; an in-memory count if the binding is missing).
- `Access-Control-Allow-Origin: *` on GET only; anything else gets 405.

## Run it here

```powershell
npm --prefix colours-worker install
```

```powershell
npm --prefix colours-worker test
```

```powershell
npm --prefix colours-worker run dev
```

The tests run offline against the handler with a mocked `fetch`. Parsing uses small regular expressions rather than HTMLRewriter so the same code runs under Node and on Workers.

## Publishing (the maintainer approves this step)

Not deployed yet. When approved, from this folder:

```powershell
npx wrangler deploy
```

That creates `fournee-colours.<account>.workers.dev` and its rate-limit namespace on the Workers Paid plan (no extra cost). Apps then opt in with `siteColours: 'https://fournee-colours.<account>.workers.dev'`, and an app with a strict content-security rule adds that address to `connect-src` and `img-src`.
