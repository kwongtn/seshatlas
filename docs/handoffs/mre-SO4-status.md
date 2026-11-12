# MRE SO4 status: the 八字 soft technique (MRE.6)

Done 2026-11-12. No ADR (the brief names none); the rule reading of 八字 is ADR-0110 item 4, the choices below are in the code header. Accept met: 15 tests in `soft/bazi/`, Biome and the core typecheck clean on my paths, `guard` and `portability` green. No change under `schemas/`, `types.ts`, `api.ts`; SPEC and README untouched.

## What exists
- `packages/core/src/rectify/soft/bazi/evaluate.ts`: `evaluateBaziSoft: SoftPredicateFn`, exported through `soft/bazi/index.ts` (replaces SO1's stub whole). SO5 dispatches a technique of kind `bazi.dayun_liunian` to it. `TEN_GOD_NAME` (id to the library's 十神 name) is exported from the file for the test only.
- `evaluate.test.ts` (15 tests). The core of it is a differential against `baziFacts` (the production provider): 45 seeded births (three places, both genders, both 子时 conventions, 1950 to 2020), the day boundary either side (22:59 | 23:00 | 23:59 | 00:00), no place (UTC+8), a manual-offset civil variant, 真太阳时; mutation-checked (changing the 日主, the luck period, the orb or the read instant each fails a test).

## How a rule is scored (SO1's conventions, ADR-0110 items 3 to 5)
- `spec.rule` scores that rule; without it, every rule of the technique for the event's category. `tried` counts the rules that apply: a rule of another category, or with a `gender:` id that is not the variant's gender, is not tried (`{held: 0, tried: 0}`, also for an unknown rule id).
- Holds: the 十神 of a touched flow-year stem, or of the stem of the luck period holding that flow year, against the candidate's 日主, is one of the rule's `ten_god:` ids.
- Span: `eventWhen(date, precision)` widened by `orbFor` days each side (UTC+8 civil dates); every 立春 year it touches is tried. A date within the orb of 立春 touches two flow years.
- 日主: K2a `pillarSegments` on the variant's civil rule and school. 大运: `lunar-typescript` `Yun` (sect 1, UTC+8, gender from the variant), found by the flow-year number exactly as `baziFacts` does. The provider itself is NOT imported (it pulls iztro into the worker; the browser loads iztro lazily).
- Throws `PredicateError` `value_refused` (not an event, or an unreadable date), `missing_capability` (no `kernel.pillars`), `RangeError` (a technique of another kind). Messages hold no case data.

## Shortcuts (marked `shortcut:` in the code)
- The window is read at its middle instant, whole second. A window that spans several 日柱 is read by the middle one. Fine for the minutes-to-hours windows the hard stage leaves; read each pillar segment if windows wider than a day are ranked.
- Luck cycles are memoised by (second, gender), cleared at 512 entries.

## Numbers (this machine, Node, one run)
Cold (new instant: builds the Lunar and Yun): 0.7 ms. Warm (cycles memoised, one rule): 0.004 ms. A new flow year costs about 0.5 ms once (LunarYear table).
Ranking cost for SO5: about 0.7 ms per window instant, plus microseconds per (event, rule). The shifted-window control multiplies instants, not rules.

## Notes for others
- SO5: shifted windows are read at THEIR middle, so a shift that crosses a 日柱 or 节 boundary can change the score; that is the control working. `ctx.segments` must cover `[mid, mid+1 s)`: a shifted window beyond the search space's tz coverage throws `RangeError` from the segmenter (clamp the shift or catch it).
- The ten-god names come from the library's table, not a chart-data pack (a pack may rename them for display only).

## Contract changes needed
None.

## Open for the owner
The 11 bazi rows of `rectification-soft` are still "named from memory, not checked" (SO1's list). [2026-11-12: `rectification-soft` was folded into `rectification-default`, ADR-0114.]
