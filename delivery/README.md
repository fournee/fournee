# Fournée delivery

One recipe (frosting colours + fontdant type + Sprinkles) applied the same way everywhere a project runs. Built in phase 6.

| Target | Use | How the look arrives | Fonts |
|---|---|---|---|
| Any server or build step | `MiseApply.head(recipe, { baseUrl }).html` into `<head>`, `.htmlAttrs` onto `<html>` | in the first bytes | served `fonts/` folder |
| A page built as a string (Python, templates) | `<script src="mise.js">` + `MiseApply.apply(recipe, { baseUrl })` in `<head>` (`python/mise_web.py` writes it) | synchronous, before first paint | served folder |
| React | `react/`: `<MiseProvider recipe baseUrl>` and `useMise().classes`; `miseHead()` for SSR | `useLayoutEffect`, before paint | served folder |
| Svelte | `svelte/`: `use:mise={{ recipe, baseUrl }}` or `<Mise>`; `miseHead()` for SSR | the action, before paint | served folder |
| Electron | `electron/`: `registerSchemes()` before ready, `serveFonts({ dir })` after | as a page above | `mise-fonts://fonts/…` (privileged scheme, folder-confined, never `file://`) |
| pywebview | `python/mise_web.py`: `copy_assets()`, `head()`, `MiseStore` (the panel's js_api) | as a string-built page | pywebview's own http server |
| Qt, tkinter | `node scripts/desktop.mjs recipe.json out/` then `python/mise_desktop.py` | `qfont(role)`, `tk_font(role)`, `color(role)` | one static TTF per face and weight, registered app-locally |
| Design tools | `node scripts/dtcg.mjs recipe.json out.tokens.json` | W3C DTCG 2025.10 (export only, F3) | — |

`dist/mise.js` (plain script, `require()` returns `MiseApply`), `dist/mise.mjs` (ES module) and `dist/mise.css` (the base stylesheet) are built by `npm run build` from frosting, fontdant and kitchen. Class names come from `MiseApply.classes(recipe)` (`fd-heading-xl`, `fd-ui--button`, …).

**Honest scope.** Qt and tkinter get face, size, weight, case and colours. The fit carries over as a pixel size: Qt measured within 0.3px of the web's cap height. Qt also gets letter spacing; tkinter gets no tracking or line height. tkinter font registration is Windows-only (`AddFontResourceExW`, private to the process). An Adobe Fonts kit can't be exported for desktop.

**Tests** (`npm test`, ~15 s; needs Playwright's Chromium and Firefox; optionally an Electron (`ELECTRON_PATH`) and Python with pywebview, PyQt5, and fontTools):
- `test/web.mjs`: plain HTML, the head boot script, React and Svelte render the same recipe. Every style's computed font, size, weight, leading, tracking, case and height match, plus colours, mode and fonts. Checked in Chromium and Firefox, light and dark system, with no flash and no jump.
- `test/electron.mjs`: the same pages in Electron (set `ELECTRON_PATH` in the repo's `.env`; skipped without it) match Chromium. Fonts come only over `mise-fonts://`, and the handler refuses paths outside its folder and non-font files.
- `test/python.mjs`: pywebview, with the page served by pywebview, matches Chromium. Qt and tkinter use the real faces, and Qt matches the web's cap height.
- `test/dtcg.mjs`: the export follows the 2025.10 shapes and builds in Style Dictionary 5.7.1 (CSS and JS) with warnings treated as errors. In Style Dictionary, expand only typography: `expand: { include: ['typography'] }`.

## Copying the panel into an app (v1.8)

Fournée owns the list of files the four-step panel needs, so an app never keeps its own list and a new Fournée file needs no edit in any app.

- **`panel-files.json`** is the list: `scripts` (in the order the page loads them), `styles` and `extras` (files the panel fetches when needed, plus `apply.js`, `fournee-mark.svg` and `load-panel.js`), each as `[path in Fournée, name in the copy]`.
- **`node delivery/scripts/vendor-panel.mjs <outDir>`** empties `outDir` and copies every file into it. It also writes `FOURNEE_VERSION` (`1.8.0 77d0b5a`: the version and the short commit, with `+dirty` if Fournée had uncommitted panel changes) and a `panel-files.json` of the copied names in load order. It stops and names the build to run (`npm --prefix frosting run build`, `npm --prefix fontdant run build`) if a built file is missing. An app's own copy script calls this instead of listing files.
- **`load-panel.js`** (copied in by the above) loads the panel from that list, so the page needs two tags and never a new one:
  ```html
  <script src="/theme/panel/load-panel.js"></script>
  <script>FourneePanel.load('/theme/panel/').then(() => KitchenSteps.mount(/* … */));</script>
  ```
  `FourneePanel.load(baseUrl)` adds the styles, loads the scripts one at a time in order, and resolves with the list (it rejects, naming the file, if one fails).
- **The update dot** (`kitchen/src/update.js`, `update.css`, both in the list): `FourneeUpdate.mount(el)` adds "Fournée 1.x is out" with a dot when a newer GitHub release exists. It asks at most once a day, stays silent offline, and is off with `{ off: true }` or `localStorage['fournee.update.off'] = '1'`. `FourneeUpdate.check()` gives `{ current, latest, newer, url }` or `null`. `FourneeUpdate.version` must equal the root `package.json` version (a test checks it).
- **Upgrading apps:** `node scripts/upgrade-apps.mjs` (or double-click `a local launcher`) finds every `FOURNEE_VERSION` (and the older `FOURNEE-VERSION.txt`) in the folder Fournée's checkout sits in (`--root` to change it), lists each app with its version, how many Fournée commits behind it is and whether it has uncommitted changes, and updates the ones you type. Each one gets a new branch `fournee-<version>` in a git worktree under the temp folder; the app's update command runs there, then its tests, then a commit. It never pushes and never touches the app's own checkout. An app names its commands in `package.json` as `"fournee": { "update": "…", "test": "…" }` (or in a `fournee.json` at its root when it has no package.json); otherwise a `theme:update` script in the root or `web/` package.json is used, with that package's `test`. `--list` only lists, `--dry-run` shows what would run, `--pick 1,3` answers up front, `--root` looks somewhere else.
- **Tests:** `test/panel.mjs` (the list, the copy, the loader), `test/update.mjs` (the update dot in a fake window), `test/upgrade.mjs` (the upgrade tool on a fake GitHub folder with two small repos).
