# MRE INT status: life events first-class, integration (2026-11-12)

Brief INT after PK, B1, B2, B3 and D (owner decision of 2026-11-12, ADR-0114). `SPEC.md` and `README.md` untouched. Index: [mre-status.md](mre-status.md).

## Gate and e2e
- `corepack pnpm check`: first run (before any fix) EXIT 0, 466 files passed + 1 skipped, 8201 tests passed + 4 skipped. Final run (after all fixes): EXIT 0, 466 files passed + 1 skipped, 8202 tests passed + 4 skipped.
- Chromium, own `--output` dir, built first: all 15 `mre-*.spec.ts` (incl. the new `mre-journey`) and `m61-a11y`, `m61-chart-packs`, `m6-method-packs`, `m3-purge`, `m41-settings`, `m5-privacy`: 158 passed, 4 skipped (the screenshot tests of `m61-a11y`, their own skip), 0 failed, no rerun needed. Not run: WebKit, Firefox, a real phone.

## The owner's journey, run once for real (`e2e/tests/mre-journey.spec.ts`)
New case (1985 to 1994, Kuala Lumpur, female) made through the API, then only the UI: the Questions step asked `birth_period` and `weekday` and both were answered; on Life events a marriage (2015-06), a bereavement (2019-03-09) and an illness (2021) were typed. Set-up was never opened, yet the case now holds soft on with 5 techniques (B2). Candidates: 52 windows, the same 52 as a case with the same hard answers and no events. Ordered by support (shares non-increasing down the list), headline "Highest support: 1990-01-30 ..., rules held 7 of 14 tried; windows of the same width shifted ... held between 3 of 11 and 4 of 11", badge "Highest support", "Above the control ... in all 12 cases", hold-out "Not tested" (3 events), "Rule of pack ... Techniques not validated.", and every rule line ends in `held` or `not held` (both seen). No you, will, means, indicates, predicts, fate on either step (regex over the page text). 390 px: no sideways scroll.

## Screenshots read (1280 and 390 px, Life events and Candidates; kept only in the scratchpad)
- No cut-off text, overlap or sideways scroll at either width. (The sidebar or bottom bar seen mid-image is a full-page capture artefact of sticky bars.) No second person.
- Fixed: for about 0.4 s after the ranking switched on by itself the soft part said "No ticked technique can run here, so nothing is counted" beside "checking which techniques can run here…" (a plan made with the stage off was read as "nothing to run"; measured 658 to 1074 ms). `run.svelte.ts` now trusts a nothing-to-run plan only for today's soft settings (25f2717, test in `run-soft.test.ts`).
- Fixed: the "Rules for this window" disclosure listed events by answer key (bereavement, illness, marriage), the Life events step by the pack's order. Now the pack's order (c58fd76; one test expectation changed with a comment).
- Fixed, zh-CN: 生活事件 became 人生事件 and 软技法 became 软性技法 on the Candidates note, zh-TW regenerated (8730a84, d94cf31).
- Left as owner questions (MRE-40): a rule line ends in its outcome and repeats "Named from memory, not checked." on every line; the Candidates lead says "not ranked by likelihood" above a list ordered by support; Life events uses the narrow page width (like Questions and Set-up). Existing, not touched: the feasible-time meter wraps "24 h / a day" at 390 px.

## Open questions added (docs/OPEN-QUESTIONS.md)
MRE-36 technique sources from memory are now on the default path; MRE-37 a guess counts as entered, is not scored; MRE-38 untick all then switch off looks untouched; MRE-39 an old case with dated events sends one settings PATCH on open; MRE-40 wording and layout above; MRE-41 the retired `rectification-soft@1.0.0` row stays in old data folders; MRE-42 not run (WebKit, Firefox, phone, screen reader, zh screens by eye). Wording: `docs/WORDING-REVIEW.md`, new subsection with the zh-CN of `rectifyEvents` and the new Candidates keys.
