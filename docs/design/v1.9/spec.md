# Fournée v1.9: start from a picture, more like this

**What this is.** Two new ways to start a colour scheme in step 1 (Frosting): from a client's logo, website screenshot or any picture, and from a ready-made look you already like. Both show a row of variations, with one slider that says how far they may stray.

Status: ⬜ spec only, not built. Written 2026-12-24 from a voice call with the maintainer.

## Takeaways

- **Drop in a logo, get schemes in its colours.** The picture is read in the browser and never uploaded, so client files stay on your machine.
- **"More like this" on any look.** Love Neon Arcade? You get six looks that are close to it but not the same.
- **One slider, "Range", from "Just these colours" to "Far out".** Each press of "More" moves it one notch further unless you pin it, so refreshing drifts further away, as asked.
- **"Greys + one colour"** makes a mostly neutral scheme with just one brand colour carrying the accent and buttons.
- **Or paste the client's web address.** A small shared Fournée Worker reads the site's colours and logo. It is new and runs on Cloudflare (included in your plan), so publishing it is a step you approve.

## The story

1. **Where it goes.** "Build around a colour" becomes **Build around a colour or picture**. Beside the colour boxes there is a drop area: *Drop a logo, screenshot or image, or paste one (Ctrl+V), or choose a file.*
2. **Reading the picture.**
   - The image is drawn on a hidden canvas and its pixels are grouped by colour (OKLab k-means).
   - Transparent pixels, the near-white or near-black backdrop and anti-aliased edges are dropped, so a logo on white gives its ink colours rather than "white".
   - Up to five colours come back as chips, largest first. Each chip says what Fournée thinks it is: background, accent or button. The biggest dark or light area is taken as the background only when it really fills the picture.
   - You tick up to three (the best three come ticked) and can change what each one is, exactly as with the colour boxes today. The existing builder (`derive()`) does the rest and keeps everything readable.
3. **The variations row.** After Build, a row of six cards appears under it: **From your picture**. The first card is the plain build; the other five are variations at the current Range. Clicking a card wears it, the same as a ready-made look. **More** replaces the five with new ones.
4. **More like this.** Every ready-made look card, and the look you are wearing, gets a small **More like this** button. It fills the same row with six looks, starting from that look's background, accent and button.
5. **The Range slider** sits above the row and goes in six notches:

   | Notch | What changes | Colour-wheel name |
   |---|---|---|
   | Just these colours | only lightness and strength (tints, shades, tones) of your colours | the same hues |
   | Close | hues move up to ±30° | analogous |
   | Wider | one colour moves to either side of the opposite | split complementary |
   | Opposite | the accent goes across the wheel | complementary |
   | Three-way | three hues evenly spaced | triadic |
   | Far out | four hues, two pairs of opposites | tetradic |

   Each **More** press moves the slider one notch to the right, until Far out. A **pin** beside the slider stops it moving, so you can keep rolling at one distance. Within a notch each roll also varies lightness and strength, so no two rolls repeat.
6. **Greys + one colour.** A button beside More: **Greys + one colour**. Everything goes to neutral greys, faintly tinted toward the chosen colour so they don't look dead. Only the accent, button and focus ring keep that one colour (your ticked one, or the look's accent). Pressing it again cycles through your other ticked colours.
7. **Always readable.** Every card is fitted with the same checks as everything else (`FrostingColor.fit`, the spec dial). A variation that can't be made readable is dropped and another is rolled, never shown.
8. **Saving.** A card you like saves to My palettes like any look, with its name, for example "Acme logo · Close 2". Recipes record where a look came from: `{ from: 'picture' | 'look', range, seed }`. The picture itself is never saved, only its colours.

## Build around a web address (decided 2026-12-24: in v1.9)

9. **The box.** Under the drop area: *Or paste the client's website address.* Fournée fetches the site and returns the same chips as for a picture, so the rest (tick, Build, the row) is unchanged. A screenshot still works when a site blocks fetching.
10. **Who fetches it.** A page in the browser can't read another site, so one small shared Worker, **fournee-colours**, does it. It runs on its own `*.workers.dev` address, so there is no new DNS record to wait for. It costs nothing extra on the Workers Paid plan.
    - `GET /colours?url=…` reads the page: `theme-color`, inline styles and up to three stylesheets, counted by how often each colour is used. It also finds the logo (the site icon, apple-touch-icon, og:image, or an `<img>` named logo) and returns `{ colours: [{ hex, share, where }], logo }`.
    - `GET /image?url=…` passes the logo back so the panel can read its pixels too. It accepts images only, up to 1 MB.
    - **Limits so it can't be misused:** http and https only, the page capped at 2 MB, a 5-second timeout, only colours and images ever returned (never the page itself), and a per-address rate limit.
11. **Apps opt in.** The address box shows only when an app passes `siteColours: '<worker url>'`. An app with a strict content-security rule (Front Desk) adds the Worker's address to `connect-src` and `img-src`. Apps that don't opt in just don't show the box.

## Decisions

All open decisions are settled: pictures, screenshots and web addresses are all in v1.9.

## Drawbacks and alternatives

- Pictures with photos in them (hero images, gradients) give muddy colours. The chips and the "you tick three" step let you fix that, but you will sometimes need to untick one.
- "Greys + one colour" overlaps Mono Ink (a single-colour look) and Sprinkles off (plain greys). It is still worth having because it keeps *your* colour and works on any look, but it could be dropped if those two are enough.

## Is there an easier way?

Partly. Copying hexes from the logo into the existing colour boxes already works. This feature does the copying for you and adds the variations, and nothing like it exists in Fournée now. The browser libraries for colour extraction (for example node-vibrant) do the picture step, but grouping the colours ourselves in OKLab is about 60 lines and keeps Fournée free of dependencies.

<details>
<summary>The detail: where the code goes, tests</summary>

- `frosting/src/extract.js` (new, global `FrostingExtract`): `fromImage(imgOrBlob, { max: 5 }) → Promise<[{ hex, share, guess: 'bg'|'a'|'b' }]>`. It reads a downscaled canvas (no more than 256 px wide) and groups the pixels with OKLab k-means (k = 8, merged to 5). It drops alpha below 0.5, pixels within ΔE 3 of the corner colour when the corners agree (the backdrop), and edge pixels.
- `frosting/src/gallery.js`: `variations(spec, { range: 0..5, seed, count }) → [colors]`, where spec is `{ bg, a, b }`. The hue moves per notch as in the table, lightness and chroma jitter by seed, and each result goes through `derive()` and is fitted. `monoPlus(look, hex) → colors`.
- `frosting/src/panel.js`: the drop zone (drag and drop, paste, file input; images only, up to 10 MB), the chips, the variations row, the Range slider with its pin, More, Greys + one colour, and More like this on cards. All text and colours come from existing `--fr-*` and `--fd-*` tokens.
- `delivery/panel-files.json`: add `frosting/src/extract.js` before `panel.js`. Apps get it with their next upgrade, with no app changes (semver: minor).
- Tests:
  - `frosting/test/extract.mjs`: synthetic logos (two inks on white, an ink on transparent, a dark background) give the expected inks and guesses.
  - `frosting/test/variations.mjs`: every notch keeps its hue band; every result passes the House spec; the same seed gives the same result.
  - `kitchen/test/picker-browser.mjs`-style browser test: drop a PNG, the chips appear, Build fills the row, More moves the slider, the pin stops it.
- Recipes: `KitchenRecipe` adds an optional `frosting.source`. Old recipes still load.
</details>
