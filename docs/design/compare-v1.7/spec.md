# Hold to compare, and Publish from any step: research plan and spec (v1.7.0)

**What this is:** two features for the Fournée panel, written down before any code. The research questions come first,
so we look up how others solve each part before we pick an answer.

Status: ✅ research done · ✅ decisions made · ✅ Fournée side built in v1.7.0 (21 Dec 2026) · ⬜ iCitadel, Sifter, Front Desk

## Takeaways

- **Two features:** (1) hold the mouse on the page to see it as it was when this step started; (2) a Publish button on
  every step, not only at the bottom of Expo.
- **The research backs the idea.** Hold-to-compare is how Snapseed, Lightroom and Apple Photos do it, and the page
  flips in one frame with no font flash.
- **Two changes from the research:** one Publish in the panel's top bar instead of one per step (every site editor
  does it that way), and the key under Esc (§ on a Swedish keyboard) instead of backtick.
- **Front Desk's drawer comes from iCitadel's library,** so the non-dimming option is added there, as iCitadel work
  in its own repo. Sifter's change is about 10 lines.
- **All five decisions are made** (section 7).

## 1. The behaviour we agreed on

1. **Steps build on each other.** Frosting compares new colours with the colours the page had before you opened
   Fournée. Fontdant compares the new font with the old one, both in your new colours. Spec compares with and without
   the new standard, in your new colours and font.
2. **"Before" means how this step started,** with every earlier step already applied. Clicking through five palettes
   doesn't move it.
3. **Hold the left mouse button on the page for about a quarter second:** the whole page shows "before". Let go: it's
   back. A quick click still clicks.
4. **Keyboard:** a key does the same (backtick proposed, see R4). **Phones:** a "Hold to compare" button.
5. **A hint** when the drawer opens: "Hold the left mouse button on the page to compare."
6. **The page no longer dims** while the drawer is open. The drawer closes with ✕ or Esc only, not by clicking the page.
7. **Publish on every step.** It publishes the whole recipe (colour, type, spec, Sprinkles), not only that step.
8. **Where it goes first:** the catalog's four-steps page and the playground, then Front Desk and Sifter.
9. **Later, not now:** the drag-to-split line.
10. **Release:** v1.7.0 on GitHub, with no npm publish.

## 2. Research questions

Each one names what we need to learn, why it matters, and where to look.

**R1. How do other tools do before/after?** *(web, ~10 min)*
- Why: copy a gesture people already know instead of inventing one.
- Look at: Snapseed (press and hold to see the original), Lightroom (the `\` key), Photoshop and Figma previews,
  theme editors (Shopify, WordPress Customizer, Webflow, Squarespace).
- Want: the gesture, its delay, how they show "you're seeing before", and whether hold or toggle wins.

**R2. Can the whole page flip instantly, fonts included?** *(code and prototype, ~10 min)*
- Why: a flip that flashes or reflows is worse than no flip.
- Check: swapping the `--fr-*` values on `<html>` and the `fontdant-live` style; whether the "before" fonts stay
  loaded (`font-display: optional` faces may not be); how long the flip takes on a large page.

**R3. What are the rules for a long press?** *(web, ~10 min)*
- Why: holding on a link or button must not click it, select text or open a menu.
- Look at: Pointer Events (`pointerdown`, `pointerup`, `pointercancel`), stopping the click after a hold, the usual
  hold delay (250–500 ms), `user-select`, `contextmenu`, and touch-and-hold on iOS and Android.

**R4. Which key, so it works on every keyboard?** *(web, ~5 min)*
- Why: on Swedish, German and French keyboards backtick is a dead key (it waits to add an accent), so it may not
  fire cleanly. *(assumption, to verify)*
- Check: `KeyboardEvent.code` against `key`, keys other apps use for this, and whether hold or tap on the keyboard
  is kinder.

**R5. Accessibility.** *(web, ~10 min)*
- Why: a hold-only feature shuts out some people.
- Look at: WCAG 2.2 (2.1.1 Keyboard, 2.5.1 Pointer Gestures, 2.5.7 Dragging, 4.1.3 Status Messages), announcing "showing
  before" to screen readers, and reduced motion.

**R6. A drawer that doesn't dim.** *(web, ~10 min)*
- Why: once the page isn't dimmed and doesn't close the drawer, the drawer is no longer modal. That changes focus,
  Esc and ARIA.
- Look at: the WAI-ARIA non-modal dialog and complementary patterns, focus handling, and `inert`; how Front Desk and
  Sifter build theirs today.

**R7. Publish on every step: four buttons or one?** *(web, ~10 min)*
- Why: Expo runs the final check before Publish. Publishing from Frosting skips it unless we keep it.
- Look at: the WordPress Customizer and Shopify theme editor, which keep one always-visible Publish/Save in the top
  bar; how they warn about failing checks.
- Decide: one Publish in the panel's top bar vs one per step; what happens when the check fails (block, warn, or
  publish with a note).

**R8. What counts as "how the step started"?** *(code, ~5 min)*
- Why: edge cases decide whether the compare feels right.
- Cases: revisiting a step (keep the first baseline or take a new one?); Spec's "fit" changing colours; Expo, which
  changes nothing (compare against the published look?); Load a recipe or Undo mid-step.

## 3. How the research runs

1. R1, R3, R4, R5, R6 and R7 run as web lookups, in parallel (**∥**). **API** *(they need the web, so they can't go to
   the local model)*.
2. R2 and R8 run by reading the code, plus one small prototype page for R2. **Local** for the prototype boilerplate.
3. Findings go into section 5 of this file, one short paragraph each, with links.
4. I bring you the forks as decisions (one-way or two-way door, with a recommendation). Then the build starts.

## 4. Drawbacks and alternatives

- **Hold-to-compare alone shows the whole page,** not one part. The drag-to-split line (later) covers that.
- **A Publish on every step** could let a failing look go out. R7 decides the guard.
- **Changing the drawer** touches two other apps, so the rollout spans more than this repo.

## 5. Is there an easier way?

Yes, two possible:
- **One Publish button in the panel's top bar,** always visible, instead of one per step. It's the usual pattern in
  theme editors (R7 checks this).
- **A "Before / After" switch in the bar** instead of holding the mouse. It's simpler to build and to make
  accessible, but you'd have to find it and click it.

## 6. Findings

**R1. Before/after in other tools.** Hold-to-see-the-original is the standard: Snapseed, Lightroom mobile, VSCO and
Apple Photos (hold "Show Original" or the M key) all do it, and letting go brings the edit back. Most compare against
the original; Lightroom users have asked for "just this change", which is what we do, so ours needs a label saying what
"before" is. Lightroom Classic's backslash is a toggle and is known to fail on Swedish keyboards. Site editors
(Shopify, WordPress, Webflow, Wix, Squarespace) have no compare at all.
[Snapseed](https://support.google.com/snapseed/answer/6155517) ·
[Lightroom mobile](https://helpx.adobe.com/lightroom/mobile/get-started/gesture-controls-in-lightroom-for-mobile.html) ·
[Apple Photos](https://support.apple.com/guide/photos/pht304c2ace6) ·
[Lightroom "this change only" request](https://community.adobe.com/feature-requests-681/p-before-after-current-change-only-661296)

**R2. Flipping the page.** Fast: swapping the colour values and the type stylesheet measured 5 to 7 ms of work, painted
on the next frame, with no font loads and no fallback flash, the mono face included. Do it by putting back saved copies,
not through the panels (which rerun every check on each press). Text reflows when the fonts differ; that is the compare
working.

**R3. A reliable long press.** Pointer Events, left button only; 250 ms; cancel if the pointer moves more than about
10 px first; capture the pointer once it fires; swallow the one click that follows a hold (capture-phase listener);
block text selection, link drag and the context menu only while holding; always restore on window blur, tab hidden and
page hide. Android's long press is 400 to 500 ms, so touch gets its own button instead.
[pointercancel](https://developer.mozilla.org/en-US/docs/Web/API/Element/pointercancel_event)

**R4. The key.** Use the key under Esc, matched by position (`code` Backquote, plus IntlBackslash for a Mac bug on
Swedish keyboards). On a Swedish keyboard it types §, which is not an accent key, and no browser shortcut uses it. Avoid
backslash (needs AltGr on Nordic keyboards) and Alt (Firefox's menu bar eats its key-up). The hint should say "the key
under Esc", not a symbol. [W3C key codes](https://www.w3.org/TR/uievents-code/) ·
[Lightroom Swedish keyboard thread](https://community.adobe.com/t5/lightroom-classic-discussions/unable-to-locate-before-after-button-english-w-swedish-keyboard/td-p/12771333)

**R5. Accessibility.** Passes WCAG 2.2 with the key and the button. The rule that matters is 2.5.2 Pointer
Cancellation: letting go must undo everything, and a hold must never save or publish. 2.5.1 and 2.5.7 don't apply.
2.1.4 applies to a one-key shortcut: it's fine if it only works while the drawer is open, and there's a way to turn it
off. Announce "Showing before" in a polite status line. The hint must close with Esc and not vanish under the pointer
(1.4.13). [Pointer Cancellation](https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html)

**R6. A drawer that doesn't dim.** It becomes a non-modal dialog: `<dialog>` opened with `show()`, no backdrop, no
`aria-modal`, no focus trap, our own Esc handler, focus back to the settings button on close.
[APG dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- **Sifter** (its own code, `web/app.js`): about 10 lines. One catch: its page shortcuts switch off whenever any dialog
  is open, so the drawer must be excluded there.
- **Front Desk**: its drawer comes from the iCitadel `todd-svelte` library, which is modal only. Changing an org library
  breaks the personal-project rule, so Front Desk gets its own small drawer instead.
- `docs/app-reference.md` line 16 changes too.

**R7. Where Publish goes.** Every site editor has one Publish button, nearly always top right, never one per section
(WordPress, Shopify, Webflow, Wix, Framer, Figma Sites). Problems are warnings, not blocks: Figma, Wix and Webflow all
let you publish anyway. [Figma Sites](https://help.figma.com/hc/en-us/articles/31242845959703) ·
[WordPress Customizer](https://make.wordpress.org/core/2017/11/03/new-features-and-enhancements-with-customizer-changesets-in-4-9/)

**R8. How a step started.** Take a snapshot when you enter a step. Coming back to a step keeps its snapshot unless an
earlier step changed since. Spec's snapshot is taken before any fit. Expo changes nothing, so it compares against the
published look (needs one small "published look" accessor in each panel). After Load or Start over, the snapshot is the
look before the load. The hint hides when nothing has changed in this step.

## 7. Decisions

1. **One Publish in the panel's top bar, or one on every step?** Two-way door.
   - Recommendation: one, top right of the panel bar, on every step, with a dot when something isn't published.
     Pressing it shows a short summary and any problems, then "Publish anyway" or "Review in Expo".
   - Long-term option: same.
   - Drawback: Expo's own Publish becomes a second copy of the same button (keep it, it's where the full check is).
2. **Which key?** Two-way door.
   - Recommendation: hold the key under Esc (§ on your keyboard), only while the drawer is open, with an off switch in
     the hint. No Space (it scrolls and presses buttons).
   - Drawback: German and US-International keyboards have an accent key there; it still works, just less obviously.
3. **What does Expo compare against?** Two-way door.
   - Recommendation: the published look, so in Expo a hold shows "what everyone sees now".
4. **Coming back to a step.** Two-way door.
   - Recommendation: keep where it started, unless an earlier step changed since.
5. **Front Desk's drawer.** ✅ Decided (the maintainer, 21 Dec): **the change goes to iCitadel.** Fournée is the maintainer's own; iCitadel
   uses it in all its builds to promote it. So the non-dimming drawer becomes an option in iCitadel's own library
   (`lib-todd-ux`: a `modal={false}` prop on the Svelte `Drawer` and its React twin: no scrim, no focus trap, no
   scroll lock, no `aria-modal`, Esc and focus return kept), and Front Desk uses it. That is iCitadel work, done in its
   own repo by its own process (branch and PR), after the Fournée side ships.

Decisions 1 to 4 are taken as recommended (the maintainer, 21 Dec).

## 8. Pre-flight

**Will need from you:** a short decision round after the research (about 5 minutes).

**Might need:** nothing further known. Front Desk and Sifter changes land in their own repos, after you've tried it here.

## 9. Rollout order

1. ✅ **Fournée** (this repo): hold to compare, the top-bar Publish, step snapshots, tests, docs, v1.7.0. **API**
   (design-heavy), with the tests' boilerplate **Local**.
2. ⬜ **iCitadel** (`lib-todd-ux`, its own session, branch and PR): a non-modal option on the Drawer (Svelte and React),
   plus copying Fournée v1.7.0 into the apps that carry the panel. **∥** with step 3.
3. ⬜ **Sifter** (its own repo): `show()` instead of `showModal()`, Esc handler, keep its shortcuts working. **∥** with
   step 2.
4. ⬜ **Front Desk**: switch its settings drawer to the new library option.

<details><summary>Detail: where things live today</summary>

- Steps and Publish: `kitchen/src/steps.js` (Publish is in Expo, about line 315; Spec already has a Before / After fit
  switch and a sample-card slider).
- Tab bar: `kitchen/src/shell.js` (`tools` mounts Sprinkles at the right end, a natural home for the hint and a
  top-bar Publish).
- Catalog four steps: `catalog/pages/steps.html` (panel in an `<aside class="pull">`, no drawer).
- Playground: `kitchen/demo/index.html` (panel beside the page, no drawer).
- The drawer rules: `docs/app-reference.md` (840 px, resizable, click on the dimmed page closes it).

</details>
