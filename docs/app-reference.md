# How Fournée appears in an app

This is the shape an app takes when it is "built around Fournée": where the button goes, what opens, and what is
inside. It was settled on the maintainer's Front Desk app (2026-11) and repeated in Sifter (2026-12). Copy it; do not
design a different colour or font picker.

## What the person sees

1. **One small icon button at the top right** of the app's top bar, titled "Fournee settings".
   - The icon is Fournée's bread mark, or a paint palette where the owner asks for one. Nothing else differs.
   - About 2rem square, a 1px `--fr-control-border` edge, transparent ground, `--fr-accent-faint` on hover and a
     `--fr-focus-ring` outline on keyboard focus.
2. **A drawer on the right**, titled "Fournee settings".
   - It opens 840px wide. Drag its left edge to resize it: never narrower than 560px, and a 48px strip of the page always
     stays visible. Double-click the edge to reset. Arrow keys, Home, End and Enter work on the edge too.
   - **The page stays undimmed and live** (v1.7.0), so its colours read true while the person works. The drawer closes
     with its ✕ or Esc only; clicking or holding on the page never closes it, because holding the page is how the
     person compares (below).
   - It is a non-modal dialog: `<dialog>` opened with `show()` (not `showModal()`), or `role="dialog"` without
     `aria-modal`; no backdrop, no focus trap, no scroll lock. On open, focus moves into the drawer; on close it goes
     back to the settings button. Mark the drawer element `data-fournee-panel` so a hold on its header or edge doesn't
     count as a hold on the page.
   - **Hold to compare** comes with the panel: holding the left mouse button on the page for a quarter second, or the key
     under Esc, or the bar's "Hold to compare" button, shows the page as the current step started; letting go brings
     it back. A short tip says so when the drawer opens. Frosting and Expo compare against the published look; Fontdant
     and Spec against the page as the person entered the step, with the earlier steps' choices in it.
   - **Publish sits in the panel's bar on every step**, with a dot while something isn't published. It opens a short
     summary with any problems (they warn, they don't block) and a way to review them in Expo.
3. **Inside, a section called "Look" that holds the whole four-step panel** (`kitchen/src/steps.js`, `KitchenSteps.mount`),
   with all of its depth and not a cut-down version: **1 Frosting** (colour), **2 Fontdant** (type), **3 Spec** (the
   standard the look is held to), **4 Expo** (the final check, and Publish again at the end). An app's other settings may follow
   below it.
4. **The page changes live while the person tries things. Nothing is kept until Publish.** Closing without publishing
   puts the published look back.

## How an app wires it

- **Copy the panel in with a build script** and commit the copies (never edit them): the scripts in load order, the four
  stylesheets, `fontdant/dist/metrics.js`, and `delivery/src/apply.js`. Record the Fournée commit beside them.
- **Copy the font library too** (`fontdant/fonts`, about 7 MB, each folder with its licence). Without the files, a face
  picked in step 2 cannot be shown or published.
- **Load the panel only when the drawer opens.** It is about 900 KB of scripts; pages should not pay for it.
- **Give the panel a storage adapter** (`get(key)`, `set(key, value)`, both returning promises) that keeps what it saves
  (published look, draft, saved palettes) as text under short keys in the app's own storage. The app stores these values
  and does not read into them.
- **Mount it** with the colour store (`target: document.documentElement`), the type store and font shelf, Sprinkles, the
  app's name, `designColors`, and `handoff: true`.
- **On Publish, keep the look as CSS**: `MiseApply.css(steps.recipe(), { baseUrl })`, saved with the rest. Every page load
  then paints the look, type included, from that one string, without loading the panel.
- **On close without Publish**, remove the draft from the page: the inline `--fr-*` values on `<html>`, the contents of
  `<style id="fontdant-live">`, then paint the published look again.

## One look, or one per person

- **One look for the whole app** is the default. Publish says "for everyone"; only the app's owner or admin gets the button.
- **A look per person**: pass `publishFor: 'you'` to `KitchenSteps.mount`. Publish then says it is the person's own look.
  Keep each person's values under their own name, give everyone the button, and paint a person's look only on their pages.

## The rules that go with it

Colours only from Frosting roles (`--fr-*`), type only from Fontdant roles (`--fd-*`, `.fd-*`), nothing under 12px, fonts
self-hosted. See the READMEs of `frosting/`, `fontdant/` and `kitchen/`.
