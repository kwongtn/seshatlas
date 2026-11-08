# ADR-0087: Reflow and accessibility fixes on the Beginner-mode surfaces (M8.6)

Status: accepted, 2026-11-08. The accessibility sweep of M8 (`docs/ideas/m8-beginner-mode.md`, the M8.6 row), after the switch and the (i) ([ADR-0078](0078-beginner-mode-switch-and-hint.md)), app help
([ADR-0080](0080-app-help-terms.md)), guides and the Glossary ([ADR-0081](0081-guides-in-the-web.md)), tradition hints ([ADR-0084](0084-tradition-hints.md)), chart terms
([ADR-0083](0083-chart-terms.md), [ADR-0085](0085-chart-term-fallback.md)) and the Background section ([ADR-0086](0086-guide-backgrounds-in-the-web.md)). SPEC.md, README.md, `schemas/`, core and the
server were not touched. The browser test is `e2e/tests/m86-reflow-a11y.spec.ts` (helpers in `e2e/harness/m86.ts`); the state of the work is `docs/handoffs/m86-a11y-status.md`.

## What the sweep does

With Beginner mode on and the built-in guides (installed at boot, no fixture), it visits 36 routes that carry M8 UI at 320x640 and 390x844, in en and zh-CN (and dark, at 320 px, in en), and for each:

1. asserts `scrollWidth <= innerWidth` (WCAG 1.4.10 reflow) and, when it fails, names the widest elements that stick out and that no scrolling container of their own holds in;
2. runs axe with the WCAG 2.2 AA tags (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`; `target-size`, `color-contrast` and `label-content-name-mismatch` are in them), any impact, closed;
3. opens the first and the last (i) (the last is the one a phone scrolls the page for), asserts the popover is wholly inside the window, opens "More" of the first, runs axe with each open;
4. opens the Background where the route has one, asserts the disclosure's sides are inside the window and runs axe again.

Also: 200% text (the root font size doubled) on the Glossary and Settings > Packs (nothing clips its own content, no text runs out of its control, no control overlaps another; at 390 and 1280 px, en and
zh-CN); keyboard focus that is never under the sticky top bar, the tab bar or the wizard's save bar (45 Tab and 45 Shift+Tab presses on eight long routes, at 320 and 390 px, en and zh-CN, hit-tested);
and the phone top bar's Pending link with something pending (one waiting, then one waiting and one asking). No rule is switched off.

## Findings, causes, fixes

| # | Where | Seen at | Cause | Fix |
|---|---|---|---|---|
| 1 | Spread page (Library > Spreads) | 542 px (horseshoe), 508 px (Celtic cross), 419 px (Grand Tableau) in a 390 px window | The positions table has six columns and sat directly in the page. | `ScrollRegion` (the app's labelled region that scrolls inside itself, and joins the tab order only while it overflows), with the existing "Scroll sideways to see all 6 columns" line. No new string. |
| 2 | Library > Methods > I Ching (hexagram table), mode on | 447 px at 390 px | The (i) in the "Upper trigram" column head carries a visually hidden status region (`position: absolute`). Its containing block was the page, not the (i): the scrolling region of the table is not positioned, so the 1 px box kept its place in the table, escaped the region's clip and made the page scroll. Any (i) in a table head inside a scroller did it (the statistics tables too). | `position: relative` on `.hint` in `Hint.svelte`: the status region is placed inside its own (i), wherever the (i) is. |
| 3 | Settings > Backups (mode on or off) | 354 px (en) and 359 px (zh-CN) at 320 px | The status line "To encrypt them, set SESHATLAS_BACKUP_AGE_RECIPIENT ..." holds a 29-character word. The flex item could not shrink below it and pushed the (i) after it out of the window. | `min-width: 0; overflow-wrap: anywhere` on the line's text. |
| 4 | Phone top bar, Pending link | `label-content-name-mismatch` (serious), with BOTH a count and a request waiting | The link's visible text was two numbers in two spans ("1" and "1"). Axe joins them ("11") and requires that run to sit inside the name. The name says "Pending, 1 waiting, 1 app is asking ...", where the numbers are apart. | The counts are drawn on the icon, **beside** the link (`span.pending` holds the link and the badges), not inside it. The link is then the icon alone, named by the same localised label as before, with no visible text to mismatch. See "Why not make the name begin with the number". |
| 5 | Every route, widths under 64rem | A control focused by Shift+Tab, a skip or a link to an id stopped under the sticky top bar | `scroll-padding-top` was 2rem (32 px); the top bar is 56 px (more with a safe-area inset). 59 stops at 320 px and 45 at 390 px in the first run. | Below 64rem (where the bar exists) `scroll-padding-top: calc(env(safe-area-inset-top) + 64px)` on the root (`base.css`). The same walk now finds none. The wizard's save bar and the tab bar together (about 190 px at 320 px) were taller than `scroll-padding-bottom: 180px` too, leaving a focused card button 8 to 15 px under the save bar: now `calc(200px + env(safe-area-inset-bottom))`. |
| 6 | Every `Button` label, at 200% text or a narrow phone | Settings > Packs, 390 px at 200%: the page was 407 px wide ("Check and install" ended there); in zh-CN the label boxes of "设置" and "检查并安装" clipped 3 px of their line | `.btn` was `white-space: nowrap` with no `max-width`, so a long label pushed the row wider than the window; and `.label` was `overflow: hidden; text-overflow: ellipsis`, which cuts a label at the edge of its line box and shortens it where there is no room (loss of content, 1.4.4). | `.btn { max-width: 100% }`, `.label { white-space: normal; overflow-wrap: anywhere; text-align: center }` (no `overflow`, no ellipsis); a small vertical padding (`--sp-1`) so a label that wraps does not touch the edges (the minimum heights, 36/44/52 px, still decide a one-line button). |
| 7 | Settings > Packs > Methods, badge "In use for new readings" at 200% text | 393 px at 390 px | `Badge` is `white-space: nowrap`; at 200% the badge alone is wider than the row. | In the list that holds it (`MethodPacks.svelte`), `.badges :global(.badge) { white-space: normal }`. `Badge` itself is unchanged: in a table column a nowrap badge sizes the column, and that is not changed for everyone. |
| 8 | An (i) open on a phone, axe `target-size` on ANOTHER control | m83b finding; found again here on a Reading page's disclosure at 320 px and on the new-reading wizard in zh-CN | Not a defect of the control or of the open (i). A phone scrolls the page so the sheet does not cover its own button (ADR-0078); the sticky top bar, the tab bar, the wizard's save bar or the sheet itself then half covers another control, and axe measures what is on screen. The control passes where it is not covered. | No change of the control. The sweep leaves a control out of THAT axe scan when the page's own fixed or sticky chrome covers it at that scroll position (hit-tested; anything covered by non-fixed content is a real overlap and is kept), lists each one in the test's annotations, and relies on the keyboard-focus test (finding 5) for "it scrolls clear". |
| 9 | Deck page, `button[data-hint="app:orientation"]`, `target-size` at 390 px (m81, once) | m81 finding | Not reproduced: the deck pages pass at 320 and 390 px, en and zh-CN, closed and open. The earlier failure was the effect in finding 8. | None. |

### Why not make the name begin with the number (finding 4)

The brief suggested a name that starts with the visible text ("3 pending ..."). That works for one number: the name "Pending, 3 waiting" already contains "3", and axe passes it (measured). It cannot work
for two. Axe reads the visible text of the two badges as one run ("32"), and a name beginning "32 Pending, ..." would be wrong for every reader (checked in a stand-alone page: even "1 1 Pending, ..."
fails against "11"). Putting the digits outside the link makes the link a plain icon button like Search next to it (named, no visible text), keeps the digits on screen, and keeps the label. The cost: the
digits are not text of the link (they are `pointer-events: none`, so a tap on one goes to the link), and two assertions in `routes/layout.svelte.test.ts` that said "the link has the text '3'" now say
"the control has the number" (`shown()`: the sidebar link holds its counts, the phone bar's `.pending` group does); one test was added for the new shape. The sidebar link (desktop) is unchanged: its
visible text is "Pending", which its name contains.

## What the test leaves out, and why

- **Controls under the page's own sticky or fixed chrome** are left out of the axe scan in which they are covered (finding 8), listed per route and state in the test annotations. No rule is off.
- **`<input type="file">`** is not judged by the 200% "clips its content" test: the browser keeps "No file chosen" in a fixed-width box that scrolls its inside, the text is the browser's and the button in it
  stays whole. The import form itself reflows (finding 6).
- **A control taller than half the window** (a scrolling region that holds a whole list, with a tab stop of its own) cannot be clear of the bars at both ends; for it the keyboard test asks the AA question
  (not all of what shows is covered), for every other control the AAA one (no part covered).
- **Animations that never end** (a spinner, a skeleton shimmer) are not waited for before axe reads the colours (`finiteAnimationsDone`).

## Rules as applied

- P1 (nothing random), P2 (no text about the cards), P7 (nothing sent): untouched. No `{@html}`. No new string, so nothing new for the zh-CN review and zh-TW is unchanged.
- The fixes are in the owning components: `Hint.svelte`, `library/spreads/[ref]/+page.svelte`, `BackupsSection.svelte`, `AppShell.svelte`, `Button.svelte`, `MethodPacks.svelte` and `base.css`.

## Not verified

See the status file: no screen reader, Chromium only, no real phone, text size only (the browser's page zoom was not tried), forced colours not measured for contrast.
