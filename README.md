# 🥖 Fournée

*Une fournée*: a batch fresh from the oven. One recipe, many batches.

Fournée is a theming toolkit for web and desktop apps. A page never names a colour or a font: it names the
**role** ("surface", "accent", "heading", "body"), and a saved **recipe** supplies the values for every role. Change
the recipe and every page that uses it changes with it, and stays readable, because every look is checked against
accessibility rules before it ships.

[![Test](https://github.com/fournee/fournee/actions/workflows/test.yml/badge.svg)](https://github.com/fournee/fournee/actions/workflows/test.yml)
[![Apache 2.0 licence](https://img.shields.io/badge/licence-Apache%202.0-informational)](LICENSE)

## What's in the box

| Part | What it does |
|---|---|
| [**Frosting**](frosting/) | Colour by role (`--fr-*`): 43 roles with light and dark defaults (17 of them calculated and fitted to pass), 70 readability contracts, the accent as plain numbers (`--fr-accent-h/-s/-l`), ready-made looks, gradients, a colour panel |
| [**Fontdant**](fontdant/) | Type by role (`--fd-*`, `.fd-*` classes): a size ladder per mode, type contracts, the fit, and a library of 63 self-hosted open-licence font families in four tabs (Sans, Serif, Decorative, Mono) |
| [**Kitchen**](kitchen/) | The shared parts: the recipe format, the store, **the pass** (checks a look against WCAG 2.2 and 20 other standards, and suggests a nearby colour that would pass), Sprinkles, and the four-step panel |
| [**Delivery**](delivery/) | The same recipe in plain HTML, React, Svelte, Electron, pywebview, Qt and tkinter, plus a [DTCG](https://www.designtokens.org/) 2025.10 export |

The **[catalog](https://fournee.lushharmonics.com/)** shows all of it live, including a playground where you build a look in four steps (Frosting →
Fontdant → Spec → Expo) and take the recipe with you.

## Try it

You need [Node.js](https://nodejs.org) 20 or later.

```
git clone https://github.com/fournee/fournee.git
cd fournee
npm run install:frosting && npm run install:fontdant
npm run playground        # the whole panel on a sample page, in your browser
```

On Windows you can also double-click `scripts/try-the-panel.cmd`.

## Use it in a project

1. **Make a recipe.** Build a look in the playground or the catalog's four-step page, then *Download recipe.json*.
   Save it in your project, for example as `type/recipe.json`.
2. **Build the files your project commits:**
   ```
   node path/to/fournee/delivery/scripts/project.mjs type/recipe.json src/theme
   ```
   This writes `fontdant.css`, the recipe's type (`mise-type.css`), the fonts the look uses and the recipe itself.
   Copy `frosting/dist/frosting.css` alongside for the colour roles. Your project then builds without Fournée.
3. **Style by role, never by value:**
   ```css
   .card  { background: var(--fr-surface); color: var(--fr-text); border: 1px solid var(--fr-border); }
   .price { color: var(--fr-accent-text); }
   .error { color: var(--fr-bad-text); background: var(--fr-bad-soft); border: 1px solid var(--fr-bad-border); }
   ```
   Code that builds colours from a hue number can follow the recipe with one line, `--hue: var(--fr-accent-h, 210)`.
   For a grey accent, also multiply `--fr-accent-s` into your own saturation (see [frosting/SPEC.md](frosting/SPEC.md)).
   ```html
   <h2 class="fd-heading-md">Today's bake</h2>
   <p class="fd-body">Every size, face and colour on this page comes from the recipe.</p>
   ```
4. **Change the recipe, rebuild, done.** Never edit the copied files; change the recipe or Fournée and re-run step 2.

React, Svelte, Electron and Python apps have their own wrappers: see [delivery/README.md](delivery/README.md).

**Upgrading.** Fournée keeps one promise: nothing in 1.x breaks an app built on an earlier 1.x; anything that would
waits for 2.0. Each app records the version it copied in a `FOURNEE_VERSION` file, the panel shows a small dot when a
newer release is out, and `node scripts/upgrade-apps.mjs` lists every app on the
machine with its version and updates the ones you tick, each on its own branch, tests run, nothing pushed. Apps copy the
panel with `delivery/scripts/vendor-panel.mjs`, which reads Fournée's own file list, so a new Fournée file never means
editing the app. See [delivery/README.md](delivery/README.md).

**Letting people change the look inside your app?** There is one shape for that: a small button at the top right, a
drawer on the right, and the whole four-step panel inside it. See [docs/app-reference.md](docs/app-reference.md).

> **A note on names:** Fournée was first built under the working name *Mise*. Code-level names keep that prefix for
> compatibility (`MiseApply`, `.mise-*` classes, `mise.js`, `mise-type.css`, the `mise/` output folder). They are
> part of Fournée's API, not a separate project.

## Develop

```
npm run install:frosting   # likewise install:fontdant (adds Playwright's browsers) and install:delivery
npm test                   # every part's build and tests
npm run test:catalog       # build the catalog and check it in a browser
npm run build              # rebuild the committed dist/ files after changing a source
```

Each part keeps its own `package.json`; the root scripts delegate to them. Built files in `*/dist/` are committed so
projects can copy them; never edit them by hand.

A few tests are optional and skip without their tools: Python delivery (pywebview, PyQt5, fontTools) and
Electron (`ELECTRON_PATH`). Copy [`.env.example`](.env.example) to `.env` to set paths for your machine.

| Path | What |
|---|---|
| [`frosting/`](frosting/) | colour roles ([`tokens.json`](frosting/tokens.json)), contracts, gallery, store, panel |
| [`fontdant/`](fontdant/) | type roles ([`type-tokens.json`](fontdant/type-tokens.json)), fit, font library, the Fontdant tab |
| [`kitchen/`](kitchen/) | recipe format, store, the pass, standards, Sprinkles, the panel shell and steps |
| [`delivery/`](delivery/) | wrappers and exports |
| [`catalog/`](catalog/) | the catalog site (`node catalog/build.mjs`; published with `npm run publish:catalog`; the old GitHub Pages address forwards) |
| [`docs/research/`](docs/research/) | research notes behind the standards and gradients |
| [`docs/decisions/`](docs/decisions/) | design decisions (ADRs) |

## Using Fournée with Claude

`Install-Fournee-Everywhere.bat` (Windows) installs a `fournee` skill for Claude Code from wherever you cloned this
repo, adds a short design-system rule to your global `CLAUDE.md` (with a backup first) and builds `fournee-skill.zip`
for claude.ai. It asks before each step. The catalog's *Copy instructions for Claude* button hands a recipe to Claude
with the steps to apply it.

## Contributing

Fournée is maintained by one person, as time allows, so replies may be slow.

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, and please follow the
[code of conduct](CODE_OF_CONDUCT.md). Security problems: see [SECURITY.md](SECURITY.md).

## Licence

[Apache 2.0](LICENSE), from v1.7.0 (see [NOTICE](NOTICE)); v1.6.0 and earlier were released under MIT and stay
available under it. The fonts in `fontdant/fonts/` keep their own open licences; each family's folder has its
`LICENSE.txt`.
