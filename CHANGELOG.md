# Changelog

## Unreleased

- **The catalog has moved** to [fournee.lushharmonics.com](https://fournee.lushharmonics.com/). Every old
  `fournee.github.io/fournee/` link forwards to the same page there.
- **A new ready-made look, Starship**, in both galleries. Colour: black, sky blue, coral pink and slate. Type: Big
  Shoulders titles over Oswald text. Together they give the feel of a starship console. No existing role, contract,
  preset look or library entry changes value.

## v1.9.1 · 25 Dec 2026

Greys + one colour, made calmer and easier to see. No role, contract, preset look or library entry changes value; an
app on 1.9.0 upgrades by re-copying the panel.

- **Greys + one colour stays mostly grey.** Status (ok, warn, bad) keeps its green, amber and red but muted, so it
  still means something without competing with your one colour. Tags and chart series are greys a lightness step
  apart, each still readable as a shape. Only the accent, buttons and focus ring carry the colour.
- **It shows what it did.** Each press adds its result as a card at the front of the Variations and says what changed;
  a second press tries the next colour found, or says the look is already greys plus that colour.
- **Rename a saved palette.** Each card in My palettes has Rename (Enter saves, Esc cancels, duplicate names refused).
- **Fixes.** Moving the pointer across the page toward the drawer no longer scrolls the drawer; the upgrade tool
  installs npm workspaces and tool folders before it runs an app's tests, and `docs/app-reference.md` lists the rules
  an app's update command must keep.

## v1.9.0 · 24 Dec 2026

Build a look around a client's logo, a screenshot, any picture or a web address, then roll variations of it. No role,
contract, preset look or library entry changes value; an app on 1.8 upgrades by re-copying the panel.

- **Build around a picture.** In the steps panel, drop, paste (Ctrl+V) or choose a logo, a screenshot or any image.
  Fournée reads its real ink colours, not the white paper behind them (a dark site's near-black background is kept as
  the background), shows them as chips, puts the likeliest background, brand and button colours in the pins, and
  builds. The new `extract.js` (`FrostingExtract`) does the reading; `panel.js` loads it from beside itself, and
  `delivery/panel-files.json` lists it, so `vendor-panel.mjs` copies it for you.
- **Build around a web address.** Type `client-website.com` and press "Get its colours". The shared fournee-colours
  Worker reads the site's own colours and its logo; anything it can't reach says to paste a screenshot instead. It is
  on by default; pass `siteColours: '<url>'` to `mount` to use your own copy (`colours-worker/`), or
  `siteColours: false` to leave the address box out.
  An app with a Content-Security-Policy adds `https://fournee-colours.chromaglow.workers.dev` to `connect-src`.
  Pictures need nothing extra: they are read straight from their bytes, so `img-src` without `blob:` still works.
- **Variations.** Every build, and any ready-made look's new "More like this", shows a row of schemes made from it,
  each passing every readability check. A Range slider runs from "Just these colours" to "Far out"; each press of More
  rolls a new row one notch wider, and Pin holds the range where it is. `FrostingGallery.variations` and `variation`
  do the work.
- **Greys + one colour.** Turns the look into greys with your one colour on the accent and buttons. Status (ok, warn,
  bad), series and tag colours keep their hues, fitted to read on the new greys. `FrostingGallery.monoPlus`.
- **Fixes.** The Fontdant family tabs wrap to a second line instead of overlapping in a narrow drawer; card captions
  and pills are 12px (were 11px).

## v1.8.1 · 22 Dec 2026

Fixes found while moving eight apps to v1.8.0.

- **Esc on the "Which colour?" menu** closes only the menu, never the drawer behind it.
- **A panel inside a modal dialog:** the colour popover now opens inside that dialog, so it can be used where the page
  behind is blocked. It also scrolls rather than running off the bottom of a short window when a colour fails many
  checks.
- **`publishBar: false`** on `KitchenSteps.mount` leaves out the bar's Publish, for an app whose drawer has its own
  Publish button (Expo keeps its own).

## v1.8.0 · 22 Dec 2026

Point at something on the page and change its colour right there, a better colour picker, and an easy way to keep
every app up to date. No role, contract, preset look or library entry changes value.

- **Point at it, change it.** While the panel is open, hovering anything on the page labels the colour role it uses
  beside the pointer ("Progress fill", "Accent text · Tag 1") and highlights that role in the panel. Right-click opens
  that role's colour popover right there; where two roles share a colour, a small menu asks which. Shift+right-click
  still gives the browser's menu, and right-click is never taken over when the panel is shut. Tag an element
  `data-fr-role="tag-1"` to make the match exact. The tip has a "Label colours on hover" switch.
- **A new colour popover** replaces the browser's picker on every role: the picker and hex, a lighter/darker bar that
  keeps the hue and hatches the range where the colour stops being readable, and a ◐ strip of complement, split
  complement, triad and analogous colours, each already fitted to pass (one that can't is faded, with the reason).
  Hover a suggestion to preview it on the page; click to use it.
- **Upgrades.** A promise: nothing in 1.x breaks an app built on an earlier 1.x. Fournée now owns its file list
  (`delivery/panel-files.json`): `delivery/scripts/vendor-panel.mjs <folder>` copies the panel into an app and writes
  `FOURNEE_VERSION` (version and commit), and `load-panel.js` loads it in order, so a new Fournée file never means
  editing an app. The panel's bar shows a small dot when a newer release is out (checked at most once a day; silent
  offline; `updates: false` turns it off). `scripts/upgrade-apps.mjs` lists every app on the machine with its version
  and updates the ones you pick, each on its own branch, tests run, nothing pushed.
- **The standard kit.** `docs/app-reference.md` now calls the Front Desk layout the standard, names one official icon
  (`kitchen/src/fournee-mark.svg`, the toast slice), and asks at build time whether the panel is public (the button on
  the page) or admin-only (the look baked in, the panel on an admin page).
- **For builders:** `roles()`, `highlight(names)`, `openPicker(name, anchor)` and `closePicker()` on the Frosting panel;
  `FrostingPicker` (`open`, `harmonies`, `lighten`); `KitchenPoint.mount`; `FourneeUpdate`; `FourneePanel.load`;
  `point: false` and `updates: false` on `KitchenSteps.mount`.

## v1.7.0 · 21 Dec 2026

The panel learns to show you what you changed, and to publish from wherever you are. Fournée is now licensed under
Apache 2.0. No role, contract, preset look or library entry changes value.

- **Hold to compare.** Hold the left mouse button on the page for a quarter second, hold the key under Esc (§ on a
  Swedish keyboard, ` on a US one), or hold the bar's "Hold to compare" button: the page shows how this step started,
  with a "Before" badge and a status line, and letting go brings your look back. A quick click still clicks. The steps
  build on each other: Frosting compares your colours against the published look; Fontdant compares your type against
  the page as you entered it, in your new colours; Spec the same, with your new colours and type; Expo against the
  published look. A step keeps where it started until an earlier step changes. A tip says how when the panel opens
  (✕ hides it; the key can be turned off there). Nothing is saved by a hold. The playground has it too.
- **Publish from any step.** The panel's bar has a Publish button on every step, with a dot while something isn't
  published. It opens a short summary (colours, type, spec, Sprinkles, the check) and any problems, which warn but
  don't block: "Publish anyway", or "Review in Expo". Expo keeps its own Publish at the end.
- **Apps: an undimmed drawer.** `docs/app-reference.md` now says the drawer leaves the page undimmed and live, closes
  with ✕ or Esc only, and is a non-modal dialog marked `data-fournee-panel`.
- **For builders:** `KitchenSteps.compare(container, opts)` (the hold to compare for a panel built from the parts),
  `steps.peek(on)` and `steps.peeking()`, `compare: false` to turn it off, and `paintLook()` / `published()` on the
  Frosting and Fontdant panels.
- **Licence: Apache 2.0** from this release (LICENSE, NOTICE). v1.6.0 and earlier stay available under MIT, and
  contributions made under MIT keep their notice in NOTICE.

## v1.6.0 · 21 Dec 2026

Additive only: one new `case` value and two new panel features; no existing role, contract, preset look or library entry
changes value. Thanks to Vienne (kfavkrs), who asked for all three (#4, #5, #6) and fixed #1 to #3.

- **Fontdant: Fine-tune one style at a time (#5).** The folded "Fine-tune" section in the Fontdant tab (closed by default,
  so the tab looks the same until you open it) now holds the whole scale (size steps and weights, as before) and **One
  style**: pick Display, Heading, Body, UI, Caption, Eyebrow, Mono or Metric and set its face, weight, size, line spacing,
  letter spacing and case, with plain labels. Clicking a line in the live preview opens it on that style. It writes
  `look.roles` exactly as a hand-edited `recipe.json` would, and a field set back to its default is no override. A style's
  other sizes follow it (the #2 fix), and the editor says which sizes keep their own value. Each changed field has a ↺, the
  summary says "· 2 styles changed" even while folded, and the readability checks that fail show right under the fields.
- **Fontdant: `case: "capitalize"`, shown as "Each Word" (#4).** The first letter of every word is a capital
  (`text-transform: capitalize`). It is not real title case ("The Art Of Baking"): CSS cannot keep small words small, so the
  name says what it does. Written by the build, the live CSS, role overrides and extension roles; it fails no check.
- **Playground: Take it with you (#6).** The playground (`npm run playground`) gets the same block as the catalog's Expo,
  under The pass: a summary, Download recipe.json, Copy instructions for Claude, and Load a recipe. It is now one piece of
  code, `KitchenSteps.handoff(el, { name, recipe, summary, load })`, that Expo and the playground both mount.
- **Fix: a role's `face` override reaches the CSS (#1, Vienne).** It was checked but never written to the page.
- **Fix: a base role's override reaches its sizes (#2, Vienne).** `roles.heading.weight: 700` made the checks pass for
  every heading size while the page kept their defaults; the CSS now writes the inherited value to each step and variant
  that does not set that field itself.
- **Fix: adding a whole Google Fonts download (#3, Vienne).** Add a font now builds the entry from the variable file and
  drops the static files it covers (about 1 MB of duplicates in Josefin Sans), and reads Thin and ExtraLight as 100 and 200
  from the style name when the font says 250 for both.
- **Panel: a look per person.** `KitchenSteps.mount` takes `publishFor: 'you'` for apps where each person keeps their own
  look. Expo then says "as your own look. Other people keep theirs." and "Published. This is your look now." instead of
  "for everyone". The default is unchanged.
- **Docs: how Fournée appears in an app.** [docs/app-reference.md](docs/app-reference.md) describes the one shape an app
  uses when it lets people change the look: the top-right button, the right-hand drawer, the whole four-step panel, and how
  to wire it. The Claude skill and the global rule written by `Install-Fournee-Everywhere.bat` now point to it.

## v1.5.0 · 14 Nov 2026

Additive only: four new colour roles and ten new readability contracts; no existing role, contract, preset look or
library entry changes value.

- **Frosting: the tint ladder.** Four new roles for the accent as a fill, built the way the other calculated roles are:
  `accent-hover`, `accent-selected` and `accent-pressed` (each a stronger tint of the accent over the background, for hover,
  selected and pressed rows) and `accent-tint-text` (accent text that stays readable on the page, on cards and on every
  tint in the ladder). Each tint is fitted so ordinary text reads on it at 4.5:1; if a look cannot manage that, the tint
  matches the one below it rather than jumping out of order. The two lighter tints you already had (`accent-faint`, `accent-soft`)
  are unchanged. That is 43 roles and 70 readability contracts (ten new). At the default looks the tints are #DEEAE3 /
  #D1E2D8 / #C4DBCE (light) and #26223A / #2E2848 / #372F57 (dark), and `accent-tint-text` equals `accent-text`. Additive only:
  no existing role or contract changes. The readability checks can now name `accent-faint` and `accent-soft` as backgrounds.
- **Spec: comparing two standards now says what it means.** "Compare side by side" opens with a plain verdict ("Nearly
  the same for your page", "NASA is stricter: 2 things on your page would change") and each differing rule in plain
  words ("the keyboard focus ring must be stronger"). Below it, a sample card you drag across: your page now on the
  left, fitted to the other standard on the right. The full rules table is folded under "Show all 12 rules".
- **Fontdant: font names show in full.** Card names and the names under Headings / Body / Code now wrap onto a
  second line instead of being cut off with "…" ("Schibsted Gr…"). A test checks every tab at four panel widths.
- **Fontdant: the Mode switch is readable and fits.** The selected segment was dark text on a dark fill in dark mode and the
  switch was clipped by the live preview in the narrow controls column. It now uses the surface fill with an accent ring
  (as the "Choosing for" switch does) and drops below its label so the whole switch shows.
- **Fontdant: one Faces picker, four tabs across the top.** The three per-slot pickers (a narrow column beside the live
  preview, tabs wrapping, one tiny card per row) are replaced by one full-width picker: "Choosing for" Headings / Body /
  Code, one never-wrapping row of Sans, Serif, Decorative and Mono tabs with the 🎲 at its right end, and a grid of
  "Aa Gg" cards (several per row at the steps page panel width, two on a phone). Tabs a slot cannot use are disabled
  with a reason instead of hidden. Public API, the store and the draft are unchanged.

## v1.4.0 · 14 Nov 2026

Additive only: no existing role, preset look or library entry changes value, apart from the new `tab` field and the
mono families' extra `display` slot.

- **Fontdant: the face picker is four tabs**, Sans, Serif, Decorative and Mono, over a grid of compact preview cards (a
  small "Aa" and the name, set in that face; two or more per row even in a narrow panel). Tabs are a real ARIA tablist. The text slot sees Sans and Serif, the display slot
  sees all four, the mono slot sees Mono.
- **Fontdant: per-tab dice.** 🎲 inside the picker picks any font from the current tab for the slot being picked,
  ignoring the `lucky` flag but still respecting the licence filter. The whole-pairing lucky card is unchanged.
- **Fontdant: curated `tab` field** on every library family in `library-source.json`, separate from `category`.
  Mono families gain the `display` slot (code fonts may set headings, not body text). Fonts a user adds appear in a
  "Your fonts" group in the matching tab.
- **Fontdant: 24 new library families** (63 in all: Sans 25, Serif 17, Decorative 16, Mono 5). Sans: DM Sans, Work
  Sans, Figtree, IBM Plex Sans, Rubik, Lexend. Serif: Lora, Merriweather, Literata, Crimson Pro, IBM Plex Serif,
  Gelasio, Bodoni Moda, DM Serif Display. Decorative: Oswald, Archivo Black, Abril Fatface, Alfa Slab One, Pacifico,
  Caveat, Permanent Marker, Fredoka, Lilita One, Bungee. All OFL-1.1 except Permanent Marker (Apache-2.0).
- **Catalog: the font library page** has the same four tabs.
- **Security: development dependencies patched.** undici (frosting, via wrangler), svelte, esbuild, glob/minimatch
  (delivery) and esbuild (fontdant) moved to patched versions. None ship in Fournée's outputs. deepmerge (low, pulled
  in by style-dictionary) has no patched release yet and stays open.

## v1.3.0 · 13 Nov 2026

Additive only: no existing role value, contract or pass result changes (checked against a frozen copy of v1.2.0).

- **Kitchen: Pass suggestions.** A failed or warned contrast result now carries an optional `suggest`: the nearest
  colour of the same hue, moving lightness only, that reaches the contrast asked for on every ground the pass checks it
  on. When no colour of that hue can, `suggest` is `null` and the result carries `suggestTarget` (the ratio asked
  for). New `KitchenPass.suggest(fg, rules, opts)`. The pass view shows the swatch, hex and ratio, and a "Use this"
  button when the host passes `onSuggest`.
- **Frosting: numeric accent channels.** `--fr-accent-h` (degrees, a bare number), `--fr-accent-s` and
  `--fr-accent-l` (with `%`) beside `--fr-accent`, in `frosting.css`, `MiseApply` output, the live panel and the
  catalog. For component libraries that derive colours from a hue number: `--hue: var(--fr-accent-h, 210)` re-themes
  them. A grey accent has no hue, so it emits hue `0` and saturation `0%`; multiply `--fr-accent-s` into your own
  saturation where grey should stay grey.
- **Frosting: 13 calculated roles with 23 new contracts** (60 in all). `text-secondary`, `accent-text-hover`,
  `button-hover`, `border-strong`, and `-soft`, `-text` and `-border` for each of `ok`, `warn` and `bad`. They are
  worked out from the base roles and fitted to pass their contracts, in every ready-made, brand and lucky look. A
  recipe can override one by name with `frosting.overrides`. In plain CSS they are `color-mix()` expressions with no
  contrast guarantee; build from a recipe for the guarantee. `FrostingColor.complete()` does the fitting and takes the
  accessibility standard's contracts and the look's gradients into account. A new test fails if any of the 13 roles,
  their contracts or the accent channels is removed.
  In about 4.2% of looks (248 of 5,962 in the roles test) no visible hover colour passes both rules, so `button-hover`
  equals `button`.
- **Specified, not built: a tint ladder** (hover, selected and pressed tints of the accent, and text that stays
  readable on them). The design is written down in `docs/design/roles-v1.3/spec.md` for a later release.
- **Frosting: eight tag roles**, `--fr-tag-1` … `--fr-tag-8`, an optional group for telling projects or categories
  apart (a strip, an underline, a dot). Fixed, evenly spread hues in the same order in every look (blue, orange,
  violet, green, magenta, cyan, amber, lime), fitted as shapes to 3:1 on `bg` and `surface`. Every ready-made,
  brand and lucky look derives them.

## v1.2.0 — 11 Nov 2026 · first public release

Fournée goes public under the MIT licence.

- **Frosting** (colour by role): 26 ready-made looks, lucky rolls, locked backgrounds, gradients (Oklab, with a
  worst-case readability check), light and dark defaults, the colour panel.
- **Fontdant** (type by role): reading and dense modes, 21 styles, 16 type contracts, the dial fit, a library of 39
  self-hosted open-licence families with metrics, client fonts (bring your own, read in the browser).
- **Kitchen**: the recipe format and store, **the pass** (colour and type checked together), 21 standards profiles
  (WCAG 2.0 to 2.2, government and organisation rules, an APCA preview), Sprinkles, and the four-step panel
  (Frosting → Fontdant → Spec → Expo) with *Take it with you* (summary, recipe.json, instructions for Claude).
- **Delivery**: one recipe, rendered identically in plain HTML, React, Svelte, Electron, pywebview, Qt and tkinter;
  DTCG 2025.10 export (validated in Style Dictionary 5).
- **Catalog**: every part live, with one navigation bar, light/dark everywhere and a phone layout.
- Works from wherever it's cloned. Optional tests (Python, Electron) skip without their tools.
- Code-level names keep the working name's `mise` prefix (`MiseApply`, `.mise-*`, `mise.js`) for compatibility.
