# MRE Z2 status: accessibility sweep of /rectify (MRE)

Done 2026-11-12, brief Z2 of `docs/handoffs/mre-contracts.md` section 10 (W10). Commit scope `fix(web): MRE accessibility sweep (MRE Z2)`. No ADR (none named). No change to `types.ts`, `api.ts`, SPEC.md, README.md.

## What changed
- Finding 6 of T2 (reflow at 200% text and 390 px) fixed in the owning components. Cause: grid columns of `minmax(14rem|10rem|9rem|11rem, 1fr)` are wider than the window once the root font is 200%. Every such grid in `lib/rectify/` now reads `minmax(min(Nrem, 100%), 1fr)` (RangeField, LunarDate, PlacesField, AnswerEditor, AdoptDialog, AnswerFields). Below 30rem the nested group box (fieldset) of Set-up and of the Adopt dialog gives its side border and padding back, and a Set-up card keeps 0.5rem at the sides, so a zone name such as Asia/Kuala_Lumpur (about 320 px at 200% text) fits its input. In the Adopt dialog a long zone name wraps (`overflow-wrap`) and the tick-box rows use `minmax(0, 1fr)`.
- `mre-a11y.spec.ts`: the `KNOWN` table and its `test.fixme` are gone (all three entries fixed; findings 4 and 5 of T2 were fixed earlier, by db1594c and e00ac06). One justified WebKit-only skip is new (W1 below).
- `e2e/harness/m86.ts` `zoomProblems` (older milestone's helper, one additive hunk): a control behind an open modal dialog, or scrolled out of view inside its own scrolling box (a dialog body), is no longer counted as "on top of" another. T2's "Adopt dialog" 200% failure was exactly that: the body's checkbox, scrolled to y=2000, sat over a page button behind the backdrop. Real overlaps on screen are still found.
- New `e2e/tests/mre-a11y-keys.spec.ts` (11 tests, part 2 of the m85-a11y method, what axe cannot judge): one h1, one main, no skipped heading level on all five screens; every visible control reached by Tab and no positive tabindex; focus never under the sticky bars at 320 and 390 px, forwards and backwards (2.4.11); 24 px targets (2.5.8) at 390 and 1280; text spacing (1.4.12); "Saved" is one quiet status and "Saving" is aria-hidden; the search has one polite atomic live region, a named progress bar and announces start and stop; the meter is a named group whose figures are aria-hidden and whose spoken sentence carries the numbers.

## Numbers
Chromium: `mre-a11y.spec.ts` 45 of 45 and `mre-a11y-keys.spec.ts` 11 of 11 (the first run of the keys spec found nothing but wrong expectations of my own). WebKit (`E2E_WEBKIT=1`): 39 passed, 16 skipped (9 forced colours as before, 3 keyboard Tab tests, 4 compare, one per mode: W1), 1 flake (candidates at 200%, passed 2 of 2 alone). Firefox not run (does not start here, see T2). The older sweeps that use `zoomProblems` (m85-a11y, m86-reflow-a11y) were run together with two other agents' servers on the machine: many timed out under load, and the ones rerun alone passed (m86 200% text en and zh-CN, focus under the bars 390 px en, library 320 px dark); the full m85-a11y matrix was not rerun to the end. Web unit tests of setup, review, adopt, questions: 183 passed. Web typecheck, e2e typecheck, Biome clean on my paths.

## Findings left (not fixed, with reason)
- W1 (WebKit only, compare view): at 1280 px the compare group never settles in WebKit (`animationsDone` waits 4 minutes) and at 200% text WebKit reports "ResizeObserver loop completed with undelivered notifications". Suspect: `methods/ScrollRegion.svelte` (shared, older milestone, unit tests rely on a synchronous ResizeObserver callback) toggling its hint and edge shadow; a `requestAnimationFrame` in its observer callback is the usual cure. The same group passes in Chromium in all five modes. The group is skipped visibly for WebKit only (all four modes that run there; it passed at 390 px, but one skip is simpler to lift).
- W2: the date field of the Adopt dialog still cuts its last digit at 200% text in a 390 px window (ISO date, 260 px of width). The cause is the shared `Dialog.svelte` body padding of 3rem at 200%; a `max-width: 30rem` rule there would give about 60 px back. Not mine; axe and the sweep do not see it (native date field).
- The small buttons of the kit (`size="sm"`) are 36 px tall: they pass 2.5.8 (24 px) but not the 44 px of `--tap`. The m85 sweep asked 44 px of the learn pages' controls; here the spec asks the AA 24 px. Say if 44 px is wanted on these screens.

## Contract changes needed
None.

## Open questions
None for the owner.

## Z2b (2026-11-12): W1 and W2 closed
Details in `docs/handoffs/mre-Z2b-status.md`. W2: `Dialog.svelte` gives side padding back below 30rem (the Adopt date field shows its last digit at 200% text, 390 px). W1: `ScrollRegion.svelte` runs its check in the next animation frame (the 200% "ResizeObserver loop" is gone), and `animationsDone` skips animations that are already `finished` (WebKit never resolves their `finished` promise for a transition on `::after`). The WebKit skip of 'two windows compared' is removed: it passes in all four modes that run in WebKit. The 36 px small buttons are unchanged (owner question).
