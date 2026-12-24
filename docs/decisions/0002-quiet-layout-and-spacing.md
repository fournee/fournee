# 0002 · A quiet layout for the panel, and spacing as an app's own sliders

Status: proposed · 23 Dec 2026

## Context
The four-step panel shows every section of a step at once. For some people that is too much on one screen to find a way
through. The recipe book [fournee-looks](https://github.com/kfavkrs/fournee-looks) rearranged the panel from the outside
into closed toggles and added page spacing. That works, but it depends on the panel's markup, so it belongs here.

## Decision
1. **Opt-in.** `layout: 'quiet'` on `KitchenSteps.mount`. Without it the panel is unchanged, so 1.x breaks no app.
2. **Move, don't rebuild.** `kitchen/src/quiet.js` moves the panel's own elements into toggles. Every control keeps its
   code and checks, and a section it doesn't know becomes a closed toggle under its own title.
3. **One step open at a time, everything closed to start.** Steps keep their numbers. Fix links open what they point at.
4. **A foot that stays in view:** Compare, Discard, Revert, Publish. Discard returns to the published look and replaces a saved
   draft with it. Revert is the app's (`onRevert`), because only the app can keep the look before the last Publish.
5. **Spacing belongs to the app.** Fournée adds no spacing roles. The app names its distances and reads them as `--sp-*`;
   the panel gives them sliders, one shared Publish, Discard and hold to compare. They stay out of `recipe.json`.

## What it costs
- The tab bar isn't shown, so neither are its badges ("House", "1 failing"); Publish still lists problems first.
- The hold-to-compare tip isn't shown, nor its two checkboxes. Settings a person already chose still apply.
- Moving elements ties `quiet.js` to the panel's markup. `kitchen/test/quiet-browser.mjs` compares the controls in both
  layouts, so one that goes missing fails the test.

## Not done yet
- Spacing in `recipe.json`, and spacing roles, if they turn out to be wanted.
