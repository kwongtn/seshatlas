# MRE U5 status: Candidates screen (MRE.3)

Done 2026-11-12. Commit scope `feat(web): MRE candidates screen (MRE.3 U5)`. No ADR (the brief names none). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists
- `routes/rectify/[id]/candidates/+page.svelte` renders `lib/rectify/candidates/CandidatesScreen.svelte` (props `store?`, `run?`, default to the layout's context; `run` is `Pick<RunStore, 'result'|'resultCurrent'|'pack'|'plan'|'unavailable'>`, so a test passes a plain object).
- The screen, top to bottom: no-result state; "older list" note when `!resultCurrent` (Select and Adopt are disabled then); headline "N windows; narrowest X, widest Y" (N is `windows_total`, X and Y over the listed windows) with the shared `Meter`; low-input block (`low_input.missing`, `bounding_questions`, links to Set-up and Questions); conflicts with "Ignore" / "Use again" per answer (`store.setIgnored`); the chosen window with Clear; Restore for an adopted case; the list (first 20, "Show more"); compare; "What would settle it" (`result.settle`); answers no runner can use (plan reasons, else the engine's); `SoftPanel` when `settings.soft.enabled`.
- `WindowRow.svelte`: date and width, the local clock of each (clock rule, place) with the offset used, conventions and genders that fit, "N answers held" (`supported_by`, worded from the pack), Select (writes `selection`, variant only when one fits, again to clear), "Adopt this window" (opens U7's `AdoptDialog`, reload on adopted/restored), Compare checkbox (at most `COMPARE_MAX`; two or more mount C1's `ChartCompare`).
- `ConflictList.svelte`, `candidates.ts` (pure: `spread`, `durationParts`, `offsetText`, `spanText`, `selectionOf`, `answerLabel`, `schoolNames`, `gendersOf`).
- Area `rectifyCandidates` (`rectify.cand.*`) in en, zh-CN, generated zh-TW. The unavailable reasons and capability names are reused from `rectifySoft` (`rectify.soft.reason.*`, `CAPABILITY_KEY`), which the screen loads.

## Tests (all green)
`candidates.test.ts` 12 (pure), `candidates.svelte.test.ts` 17 (no result, headline and rows, empty, cap and Show more, older list disabled, select/clear and selection body, no single variant, selection outside the list, conflicts ignore and restore through settings, settle, low input, unavailable answers, soft panel only when on, compare 2 to 3 and a fourth refused, Adopt dialog on the pressed window and case reload, Restore when adopted, zh-CN, axe in en and zh-CN). Mutation-checked: the `locked` gate fails a test. Web `svelte-check`: nothing in my files. Biome clean on my paths; `guard`, `portability`, `i18n:zh-tw --check`, X1's `boundary.test.ts` (P2 lint) green.

## Deviations and notes
- "A tables-only compare": there is no separate table. C1's `ChartCompare` already is the tables (pillars, 紫微, ASC/MC) with the chart pictures in closed disclosures; mounting it is the compare.
- The soft stage is not started from here (U0b: the run store runs the hard stage only), so `SoftPanel` shows the hard result with its "not run" state until a soft run exists.
- Windows keep the engine's order (by start). Select toggles; no sorting control.
- Not measured: a real browser at 390 px and the keyboard walk (jsdom axe only).

## Outside my paths, for the orchestrator
- `routes/rectify/rectify.test.ts` (S3's): I removed the `candidates` row and import (the page now needs both stores in context). NOT committed by me: the file also holds U3's and U4's uncommitted hunks (AGENT-RULES 7). Until it is committed with theirs, HEAD's copy fails that row.
- `routes/rectify/shell.test.ts:86` fails (`getByRole('status')` finds two) with U3's RunPanel in progress; not caused by this brief.
- `corepack pnpm i18n:zh-tw` rewrote the zh-TW files of U3, U4, U6 from their in-progress zh-CN; I committed only `zh-TW/rectify-candidates.ts`.

## Contract changes needed
None.

## Open questions
None for the owner.
