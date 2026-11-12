# MRE Z2b status: shared dialog padding and scroll region at narrow width (MRE)

Done 2026-11-12, brief Z2b (the retry of Z2 died on an API 502; its uncommitted edits were judged hunk by hunk). Commits `fix(web): MRE shared dialog padding and scroll region at narrow width (MRE Z2b)` and `test(e2e): MRE a11y matrix after Z2b (MRE Z2b)`. No ADR, no change to `types.ts`, `api.ts`, SPEC.md, README.md.

## The four uncommitted hunks, and what became of each
- `Dialog.svelte` (W2): kept. Below 30rem the header's left padding and the body and footer side padding are `--sp-3` instead of `--sp-5`. At 200% text in 390 px the date field of the Adopt dialog went from 260 to 308 px wide and shows `1990-03-01` and its calendar icon whole (screenshot checked; before the hunk it was cut). All dialogs on a phone get 12 px of side padding at normal text (was 24 px): intended, the window is 390 px.
- `ScrollRegion.svelte` (W1, 200% text): kept. The observer callback runs `check` in the next frame (`requestAnimationFrame`, cancelled on cleanup). Proof it is needed: with the old `new ResizeObserver(check)` and everything else kept, the WebKit compare group failed at 200% text with the console guard ("ResizeObserver loop completed"); with it, it passes. The unit test stubs the observer and calls `check` once at mount, so it is unaffected.
- `e2e/harness/ui.ts` `animationsDone` (W1, 1280 px): kept. Not a ScrollRegion bug: the two opacity transitions of the `::after` edge shadow are `finished`, but WebKit never resolves their `finished` promise (the group took 3.3 minutes with the old code, 6 s with the filter). A finished animation has nothing left to wait for, so it is skipped; running ones are still awaited.
- `mre-a11y.spec.ts`: the WebKit `test.fixme` of 'two windows compared' is gone, and it passes (below).

## Numbers
- Web unit tests (all of `apps/web`, 183 files): 2341 passed. Web typecheck, e2e typecheck, Biome on my four paths: clean.
- Chromium: `mre-a11y.spec.ts` + `mre-a11y-keys.spec.ts` 56 of 56; `m86-reflow-a11y` 23 of 23 (200% text en and zh-CN, 320 and 390 px, Library, focus under the bars); `m85-a11y` 18 of 18 (en light 320, en forced colours 390, en 200% text 390, the person flow with the Learn picker dialog in three modes); `m75-chart-export` (its dialog, rerun alone after a load timeout) 6 of 6; `m4-a11y`, `m41-a11y`, `m5-composer`, `m41-settings`: no failure (16 skipped by their own conditions).
- WebKit (`E2E_WEBKIT=1`): `mre-a11y.spec.ts` 35 passed, 9 skipped (forced colours, as before), 1 flake under load ('review' search at 1280, passed alone in 5.6 s). 'two windows compared' passes in all four modes that run in WebKit, 6 s each.

## Not mine, seen on the way
- `m61-a11y.spec.ts` (8 tests: "M6.1 screens pass axe", "fit 390 px") fails on a stale expectation: `#methods li` has 10 rows, the test expects 8. Older milestone's count, not related to this change.
- The small buttons stay 36 px (the owner question from Z2 stands).

## Contract changes needed
None.

## Open questions
None for the owner.
