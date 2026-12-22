# Fournée v1.8 and beyond: spec

**What this is:** everything agreed on the 2026-12-22 call, in one place, so nothing gets lost. Parts A to D get built next (v1.8.0). Parts E and F are only specced here and come in the next week or so.

## Takeaways

- **Point at it, change it (A).** Hover anything on the page to see which colour role it uses, with that row highlighted in the panel. Right-click to open the same colour popover the panel uses.
- **One colour popover (B)** replaces the browser's colour picker everywhere. It has a hue picker, a lighter/darker bar and a colour-theory strip, and every suggestion it offers is already checked for readability.
- **Easy upgrades from now on (C).** Apps pin a Fournée version in one place, 1.x never breaks an app, a dot shows when a new release is out, and one script updates the apps you tick.
- **One standard kit (D).** Front Desk's layout and one official bread icon become the standard. At build time an app chooses whether the panel is public (visitors get the button) or admin-only (the look is baked in and controlled from an admin page).
- **Later (E, F):** sharing recipes (links and a GitHub recipes folder) and a Fournée website with a recipe gallery.

## A. Point at it, change it

1. **Hover:** while the drawer is open, hovering an element on the page shows a small label beside the pointer (not on top of the element), such as "Progress fill" or "Tag 1". The matching row in the panel is highlighted and scrolled into view.
2. **How it knows:** by default it compares the element's computed colours (text, background, border, outline, fill) with the current `--fr-*` values. An element can name its roles exactly with `data-fr-role="tag-1"` (or a space-separated list), and the tag wins over colour matching. Colour matching is the starting point; the tags are an upgrade that needs no redo.
3. **Two roles with the same colour:** the label names both and both rows are highlighted. Right-click asks which one you mean. This also shows you when two roles are secretly identical.
4. **Right-click:** opens the shared colour popover (B) next to the element, for that role. Shift+right-click gives the browser's normal menu. Outside the drawer, right-click is never taken over.
5. **Leaves other things alone:** holding the left button still means hold to compare. Nothing happens inside the panel itself (`data-fournee-panel`). Touch: a long press is already hold to compare, so on touch the label shows on tap only while a "Point at it" toggle is on.
6. **Turn off:** the hint (from v1.7) gets a second checkbox, "Label colours on hover".

## B. The colour popover (shared)

The same popover opens from a role's swatch in the panel and from a right-click on the page.

1. **Hue and colour:** the browser's `<input type="color">` stays for choosing a colour, along with the hex field.
2. **Lighter/darker bar:** a vertical slider that changes only OKLCH lightness, keeping hue and chroma (adding white goes up, adding black goes down). Marks on the bar show where the colour stops passing its readability checks, and the current value is shown.
3. **Colour theory:** a small button (◐) opens a strip with complement, split complement (2), triad (2) and analogous (2) colours, rotated in OKLCH hue at the current lightness and chroma. Each one is fitted until it passes the role's checks; one that can't be fitted is shown faded with the reason. Hovering a colour previews it on the page (using the v1.7 peek machinery), and clicking it applies it.
4. **Closes** with Esc, ✕ or a click outside it. Focus returns to the swatch or the page.
5. Tokens only, nothing under 12px, and it works with the keyboard (arrow keys move the bar).

## C. Upgrades from here on

1. **Semver promise:** nothing in 1.x breaks an app built on an earlier 1.x, and anything that would break waits for 2.0. This is written in the README and CONTRIBUTING.
2. **One version file per app:** each app records which Fournée it uses in a single `FOURNEE_VERSION` file (Front Desk already has one), plus where the copy came from.
3. **Update dot:** the panel compares its version with the latest GitHub release (`api.github.com/repos/fournee/fournee/releases/latest`, at most once a day, cached in localStorage, silently skipped offline). When a newer release is out, it shows a small dot with "Fournée 1.x is out" and a link to its changelog. Apps can turn this off.
4. **Upgrade script:** a double-click tool in fournee scans the projects folder for apps with a `FOURNEE_VERSION` file, lists each app with its version and whether it is behind, and updates the ones you tick using each app's own copy script (such as `theme:update`) on a new branch. It runs the app's tests and reports the results. It never pushes.
5. **New apps:** a starter (a template folder or `npx`-free copy script) sets all of this up from day one.
6. **Later, optional:** install from a tagged GitHub release as a dependency instead of a copy. This is not npm (the no-npm-publish rule stands).

## D. The standard kit

1. **Layout:** the Front Desk panel layout (top-right button, right-hand undimmed drawer that closes with ✕ or Esc, the four steps, hold to compare, Publish on every step, A and B above) is the standard. `docs/app-reference.md` is updated to say so.
2. **One bread icon:** a single official icon (`fournee-mark.svg`, the bread/toast), shipped by Fournée in one place. Apps use it instead of their own palette or bread icons. The settings button uses it.
3. **Public or admin-only, chosen at build time:**
   - **Public:** visitors get the bread button and can change the look themselves.
   - **Admin-only:** no button for visitors. The look is baked in (`look.css`) and the full panel lives on an admin page (never deployed, or behind the app's admin login). Publishing there updates the look.
   - This matches the existing rule in the maintainer's own rules, and the instructions shipped with Fournée (the skill and app-reference) ask the question when an app is built.

## E. Sharing recipes (spec only, build later)

1. **Today:** Expo's "Take it with you" already has Download recipe.json (to Downloads) and Load a recipe.
2. **Share link:** a recipe is small, so it fits in a link (`#fournee=` plus compressed JSON). Opening the link loads it as a draft.
3. **Recipes folder:** a `recipes/` folder in the fournee repo that every panel can browse (read through GitHub's raw URLs). It covers the maintainer, their team and their apps, with history for free.
4. **No central hub** with accounts. It isn't needed.

## F. Fournée website (spec only, build later)

1. A GitHub Pages site (it grows out of the current catalog) that explains what Fournée is, walks people through it and links everything.
2. **Recipe gallery:** people submit recipes through GitHub (a PR or an issue form). Once the maintainer approves one, it appears in the gallery and anyone can load it with one click.
3. **Profiles:** maybe later; a contributor's name and link on each recipe covers most of it.

## Order of build (v1.8.0)

1. B: the popover (A needs it). **Local** for the harmony maths tests.
2. A: hover and right-click. ∥ C3: the update dot.
3. C1, C2, C4: semver text, version file, upgrade script.
4. D: icon, layout docs, public/admin instructions.
5. Tests (Chromium and Firefox), the catalog and playground, then release v1.8.0 (GitHub tag and release, no npm). After that, run the upgrade script on Front Desk and Sifter.

## Is there an easier way?

For B, no: this is the normal way (Adobe Color and Coolors do the same). For A, it is the browser's "Inspect element" idea done for colour roles. For C, the textbook route is an npm package, which is ruled out, so pinned copies plus a script is the next-simplest.
