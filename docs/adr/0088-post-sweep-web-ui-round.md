# ADR-0088: Web UI round after the M8.6 sweep (page frames, the (i) size, the sidebar language toggle, the Settings index, reading ids)

Status: accepted, 2026-11-10. A round of web UI changes made after the reflow and accessibility sweep ([ADR-0087](0087-m8-reflow-and-accessibility-fixes.md)). It covers nine commits, `05dda33` to `6ccb12e`. The (i) popover is the one described in [ADR-0078](0078-beginner-mode-switch-and-hint.md). Not covered here: `6527d84` and `6dcce22` (an open More becomes a divider line) and `1f56d8e` (the glossary's sources and review chip). No server or core behaviour changed; the one server change is a test. `SPEC.md`, `README.md` and `schemas/` were not touched.

## Decisions

### 1. Page frames are wider (05dda33, 7002b6d)

- `Page` narrow width goes from 40rem to 48rem. Normal goes from 56rem to 78rem, the same rule as wide (78rem, the width `/stats` already used), so normal and wide pages share one width.
- The home page, the person page (`EntityDetail`) and the reading page had their own caps (52rem, 56rem, 56rem). They are now 78rem.
- Running text keeps its measure: `--measure: 68ch` (`apps/web/src/lib/styles/tokens.css`) still caps prose lines.
- Unchanged: dialogs, the print sheet, and the reading wizard (82rem).

Consequence: on a wide screen, pages of lists and tables get more room. Long prose still wraps at 68ch, so its line length does not grow.

### 2. The (i) popover is twice as wide and its More text twice as tall (67f3c02)

| Part of `Hint.svelte` | Before | Now |
|---|---|---|
| Popover width, 40rem and up | `min(22rem, 100vw - 2rem)` | `min(44rem, 100vw - 2rem)` |
| Popover max height | `min(70dvh, 30rem)` | `min(90dvh, 60rem)` |
| Expanded More text (`.body`) | `min(40dvh, 14rem)` | `min(80dvh, 28rem)` |

Below 40rem the popover stays pinned to the bottom edge, with `width: auto` between the 1rem insets: the window less 2rem. The 44rem cap does not apply there. The phone rule already had `width: auto` before this round, so the "22rem" wording in ADR-0078 and in `docs/ideas/m8-beginner-mode.md` was never true on phones. Both sentences are corrected in place and point here. The height limits above apply on phones too.

Consequence: the sheet is taller than the More text, so the text scrolls inside the sheet and the sheet does not.

### 3. The sidebar has a language toggle (61fb97b, 2769859)

- The sidebar footer has one segmented control with three options, each named in its own language: English, 简体中文, 繁體中文.
- It writes the same `ui_locale` setting as `/settings`, through the same `saveSettings` call. `ProfileSection` follows the shared locale, so the two controls cannot disagree. A failed save puts the old language back and shows the error.
- The sidebar is `display: none` below 64rem and there is no drawer, so phones change the language on `/settings` only.
- The first version (61fb97b) had English and 中文, where 中文 meant both Chinese variants. 2769859 gives each UI locale its own option and removes the `locale.zh` string that 61fb97b added.

Consequence: the three names share one row at the sidebar width. The control has no room for more languages (see "Revisit when").

### 4. The Settings index marks the section on screen (4bf55bd, 538e3ab)

- On screens 64rem and up, the index link of the section at the top of the window gets `aria-current="true"` and an accent edge. A click marks the clicked link at once.
- An `IntersectionObserver` watches the sections in a band that starts at the anchor landing line (scroll-padding-top plus scroll-margin-top, 4rem) and ends at 60% of the window. A `MutationObserver` adds the chart sections that mount after the page.
- `.sections` gets `padding-block-end: calc(100dvh - 14rem)` at 64rem and up. Scrolled to the bottom, the last section can reach the top, as in a code editor, so the index marks it. The earlier rule that marked the last link at the page end is gone.
- The 14rem assumes the app shell's 3rem content bottom padding (`--sp-7`, `AppShell.svelte`) and a last section about 8.5rem tall. The code comment records the measurement at 1280 and 1440 px. A much shorter last section leaves the index on the one above it.
- The index is hidden below 64rem, so the marks are not shown there.

### 5. The always-denied chips sit at the end of their row (34c59af)

- In the "Things no app may ever do" list on `/settings/permissions` (`NeverList.svelte`), each "Always denied" chip sits at the end of its row, the left in RTL. When a long name wraps, the chip drops to a line of its own and stays at the end.
- Before, each chip sat right after its name, so the right edges varied.
- `e2e/tests/m41-settings.spec.ts` checks the right edge at 1280 and 320 px.

### 6. Reading ids stay UUIDv7 (6ccb12e)

Decision: keep UUIDv7 for reading ids. The code is unchanged; the commit adds a test.

Facts, checked in the code:

- `newId()` in `packages/core/src/ids.ts` returns `v7()` from `uuid` 14.0.3. That file has been v7 since its first commit (9d10bf2).
- `createReading` in `apps/server/src/readings/store.ts` is the only reading creation path, and it takes its id from `newId()`.
- `CreateReading` is a strict object with no top-level `id`. A client-sent id is refused with a validation error, the same way an unknown `orientation_key` is (test "never accepts orientation_key from the client"). No test pins that refusal for `id`. The commit message says the API "strips" the id; the code refuses it.
- Mirror import keeps the id from the file (`apps/server/src/mirror/import.ts`).
- The new test ("gives each new reading a UUIDv7 id, so later readings sort after earlier ones", `readings.test.ts`) pins the version nibble and the creation order of two readings.

Consequences and caveats:

- The id shows the creation time to the millisecond. ADR-0028 and `docs/security-review.md` (I6) already say so.
- Within one process, uuid v7 is monotonic: ids made in the same millisecond count up. Across processes or machines (a restore, a mirror import from another machine), ids made in the same millisecond sort in random order, and sorting across clocks is only rough.
- A reading with another UUID keeps its id. The `Id` schema accepts any RFC 9562 UUID, so a mirror file can carry one. Order stays total, because ids are unique and compared in lowercase.
- `ORDER BY id` cannot replace the timeline. Lists order by `occurred_ms`, then `id` (`apps/server/src/readings/list.ts`). The reading date (`occurred_at`) is set by the user and can be back-dated; the id records when the row was made.

### 7. Sources lists are bulleted and collapsed (2a96a30, ee27b16)

- The Sources of a Glossary term and of a Background entry are bulleted and closed by default behind a `>` disclosure, the summary "Sources" (`lib/components/Disclosure.svelte`). The chevron turns down when open.
- Both places use that one component, so the row, the focus ring and the reduced-motion rule are the same in each.

## Revisit when

- **The sidebar language toggle.** Owner decision, 2026-11-10: three fixed options (English, 简体中文, 繁體中文) are the design for now, and there is no plan for more UI languages. **Revisit when UI language options expand.** A three-segment control will not fit more languages, so a menu or a select will be needed then. The phone gap (no toggle below 64rem) must be decided too. The code has the matching `shortcut:` comment in `AppShell.svelte`.
- **The 14rem padding** of the Settings index: retune it when the app shell's bottom padding or the height of the last section changes (decision 4).

## Rules as applied

- No new UI string. The three names already existed (`locale.en`, `locale.zh-CN`, `locale.zh-TW`).
- P1 and P2 hold: no randomness is added, and the id generator is the one that already existed (`newId()`).
- The toggle's legend is visually hidden (`hideLabel`), not removed, so the control keeps its accessible name.

## Not verified

- This ADR was written from the code and the commit diffs. The tests named above were not run for it.
- No screen reader was used on the toggle or the index, and no real phone was used for the (i) sheet. The phone width comes from the CSS, not from a measurement.
- The 14rem and the 8.5rem figure are the code comment's measurements, at 1280 and 1440 px.
