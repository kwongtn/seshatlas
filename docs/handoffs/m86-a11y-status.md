# Web status, M8.6 "Reflow and accessibility sweep"

Decision record: [ADR-0087](../adr/0087-m8-reflow-and-accessibility-fixes.md) (each finding, its cause and its fix). Plan: `docs/ideas/m8-beginner-mode.md` (the M8.6 row). Built on the status files of
[M8.0](m80-web-status.md), [M8.1b](m81-web-status.md), [M8.2](m82-web-status.md), [M8.3b](m83b-web-status.md) and [M8.5](m85-background-ui-status.md), whose open findings it takes up. SPEC.md,
README.md, `schemas/`, core, the server, `packages/packs/guides/`, `docs/IMPLEMENTATION.md` and `docs/WORDING-REVIEW.md` were not touched.

**State: built and committed (2026-11-08).** The four findings handed over are closed or explained; the sweep keeps them closed.

## Findings handed over, and what became of them

| | Finding | Result |
|---|---|---|
| a | Spread page scrolls sideways at 390 px (542 px); hexagram page does with the mode on (447 px) | Fixed. Two causes: the six-column positions table sat in the page (now in a `ScrollRegion`); and the hidden status region of the (i) in a table head escaped the table's scroller (`.hint { position: relative }`). |
| b | axe `label-content-name-mismatch` on the phone top bar's Pending link | Fixed, but not as the brief suggested: a name that begins with the number cannot work when two numbers show ("11"). The counts are now drawn on the icon, beside the link, not in it. |
| c | axe `target-size` on another (i) after the page scrolled for an open sheet; keyboard focus under the sticky bar | The axe finding is the scroll position (explained, not a defect of the (i)); the keyboard finding was real and is fixed: `scroll-padding-top` was 32 px under a 56 px bar (59 stops under it at 320 px); now `64px + safe area` under 64rem. The bottom padding was raised (180 to 200 px plus the safe area) because the wizard's save bar and the tab bar together are taller than 180 px (the sweep found controls 8 to 15 px under the save bar at 320 and 390 px). |
| d | m81: `button[data-hint="app:orientation"]` `target-size` on the deck page at 390 px | Not reproduced (same cause as c). The deck pages pass at 320 and 390 px, en and zh-CN. |

New, found by the sweep and fixed: Settings > Backups at 320 px (a 29-character variable name pushed the (i) off screen: 354 px), the `Button` label at 200% text (nowrap and ellipsis: 407 px on
Settings > Packs, and a 3 px clip of Chinese labels), the "In use for new readings" badge at 200% text (393 px).

## Commits

- `8fe68ca` fix(web): the spread table, the (i) in a table head, Backups, `Button` labels and the Packs badge (`Hint`, the spread page, `BackupsSection`, `MethodPacks`, `Button`).
- `b5f15c2` fix(web): the phone Pending link and the scroll padding (`AppShell`, `base.css`, `routes/layout.svelte.test.ts`).
- the commit after those: `test(e2e)` for `m86-reflow-a11y.spec.ts` and `harness/m86.ts`.
- docs (this file and ADR-0087): the commit after that.
- The zh-TW conversion table did not change (no string was added), so there is no chore commit; `i18n:zh-tw --check` is clean.

## What the sweep covers

`e2e/tests/m86-reflow-a11y.spec.ts` (helpers `e2e/harness/m86.ts`), Chromium, Beginner mode on, the built-in guides, a real server per test.

- **36 routes**, in three groups: *library* (Settings, Settings > Packs with Guides, the Glossary, the Library lists, four decks, a card, three spreads, Library > Methods > I Ching hexagram table),
  *readings* (new reading; the wizard with a card placed; the I Ching wizard with the six lines set; edit; a tarot, Lenormand, I Ching, runes and playing-card reading; export; paste), *people*
  (home, timeline, statistics, open loops, a person, and the Western, 紫微 and 八字 chart tabs each with every legend of terms open).
- **Widths and languages:** 320x640 and 390x844, en and zh-CN (12 tests); dark at 320 px in en (3 tests). zh-TW is not swept (it is generated from zh-CN and shares its layout).
- **Per route:** no sideways scroll (the widest offenders named), axe with the WCAG 2.2 AA tags closed, one (i) opened (first and last on the screen) inside the window, "More" opened, axe with each open, one
  Background opened inside the window and axe again. 36 routes x about 4 scans x 15 tests.
- **200% text** (root font size doubled): the Glossary and Settings > Packs (Guides, methods, import) at 390 and 1280 px, en and zh-CN: no sideways scroll, nothing clipping its content, no text running out of
  its control, no control on another (line boxes, not bounding boxes).
- **Keyboard focus** (45 Tab and 45 Shift+Tab on eight long routes, at 320 and 390 px, en and zh-CN): the focused control is not under the top bar, the tab bar or the wizard's save bar (hit-tested at its
  corners and middle).
- **The Pending link** with one waiting, then one waiting and one asking (a real connected app), at 320 and 390 px on three screens, en and zh-CN: its name contains the numbers it shows; axe clean.
- Env switches for chasing one finding: `M86_ONLY="reading lenormand,card"` (just those routes) and `M86_TRACE=1` (time per route; axe's markup and message on each line).

## Tests and counts

- Browser: `m86-reflow-a11y.spec.ts` 23 tests (12 sweep, 3 dark, 2 text size, 4 focus, 2 Pending link).
- Web unit: `routes/layout.svelte.test.ts` 18 (two assertions adapted, one added).

## Results (2026-11-08, Chromium, one private `--output` folder)

- `m86-reflow-a11y.spec.ts`: **23 passed** (one clean run of the whole file, 4.3 min, 3 workers). It was also mutation-checked: with the `Hint` `position: relative`, the top scroll padding and the `Button` wrapping
  taken out again, the "library at 390 px", "focus stays clear at 390 px" and "200% text" tests failed, and they passed with the fixes back.
- The M8 and M7 chart specs, one run: `m80`, `m81`, `m82` (both files), `m83`, `m84`, `m84c`, `m85`, `m71`, `m73`, `m75`, `m76b`, `m7r`, `m61-a11y`, `a11y`: **133 passed, 4 skipped (not mine), 1 failed.**
  The failure is `m85-backgrounds.spec.ts` "the chart tab: below the chart, closed ...": it expects NO Background on the 八字 tab, and the built-in Bazi guide has since gained background entries for `bazi-default`
  (commit `1c014d3`, another agent). That assertion is stale, not broken by this slice (nothing here touches `Background` or the guides); the owner of `m85` should change the expectation. I did not edit it.
- Web unit: the whole suite, **1283 passed (112 files)**. `corepack pnpm typecheck` clean for every package (the first attempt was killed by the busy machine; the e2e typecheck error in my own spec was fixed and re-run).
  Biome clean on my paths. The full e2e suite and the root `corepack pnpm check` were NOT run.

## Not verified

- **No screen reader** (VoiceOver, NVDA, TalkBack): the Pending link's name, the (i) in a table head, the Background disclosure and the scroll regions are checked by axe and by the accessibility tree, not by ear.
- **Chromium only.** WebKit (`E2E_WEBKIT=1`) and Firefox were not run; the Popover API, `env(safe-area-inset-*)` and the native file picker differ there.
- **No real phone.** 320x640 and 390x844 are emulated windows with a mouse; no touch, no `isMobile` (it would hide a sideways scroll by widening the layout viewport), no software keyboard, no notch (the
  safe-area insets are 0 in the test).
- **Text size, not page zoom.** The root font size was doubled; the browser's page zoom (which also halves the window in CSS pixels) was not tried; the 320 px runs are its nearest cousin for width.
- **Forced colours** contrast is not measurable by axe (it ran with the rule on in light and dark). Contrast in the print view and exported pictures is out of scope.
- **Not swept:** the connected-apps and consent screens, the Audit log, Trash, Compare, Write and the print view (no Beginner-mode UI beyond what M8.2 counted; the Pending link was swept on three of them);
  a guide with hundreds of terms (the Glossary renders them all at once); the owner has not looked at the pages.
- The sweep leaves out of one axe scan a control that the page's own fixed or sticky chrome covers at that scroll position (ADR-0087 finding 8). They are listed in the test annotations; the keyboard test
  judges that such controls scroll clear. A person who scrolls with a wheel or finger can always bring them into the clear.

## For the orchestrator

1. **The brief's fix for the Pending link could not work as written** (ADR-0087, "Why not make the name begin with the number"). The result is the same goal reached another way; two assertions of
   `routes/layout.svelte.test.ts` that looked for the number inside the phone link now look inside its group.
2. **`Button` changed globally** (label wraps instead of an ellipsis; `max-width: 100%`; 4 px vertical padding). One-line buttons are the same height (the minimum heights decide); a label too long for its line
   now wraps where it used to be cut or to overflow. Worth a glance at a screenshot of any narrow row of buttons.
3. **`scroll-padding-bottom` rose from 180 px to 200 px plus the safe area**, below 64rem and above (desktop keeps its own 120 px). It only changes where focus scrolls to.
4. **No new strings**: nothing for `docs/WORDING-REVIEW.md`, and `corepack pnpm i18n:zh-tw --check` is unaffected.
5. **`m85-backgrounds.spec.ts` has one stale assertion** (above): the 八字 tab now has a built-in Background. Not mine, not edited.
6. **The machine was loaded** (load average above 14 during one run): several tests of that run timed out waiting for the network and passed on a quiet re-run; the focus test now waits for pictures and two
   frames after each key because a late image moved the layout under it.
