# MRE E1 status: hard predicates (MRE.1)

Date: 2026-11-12. Brief E1 of `docs/handoffs/mre-contracts.md` section 10, on K0, K1, K2a, K2b, K3. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched. No ADR (the brief names none).

## What exists (`packages/core/src/rectify/predicates/`)

| File | What |
|---|---|
| `evaluate.ts` | `evaluateHard` (the 12 kinds, result clipped to `ctx.space`), `acceptsValue`, `predicateRequires`, plus two additions below: `inertReason`, `PredicateError` |
| `margins.ts` | `resolveMargin` (certain/none = 0, `guess` = null, `think_so` = preset of the school, then pack table, then `DEFAULT_MARGINS`), `DEFAULT_MARGINS` (the numbers of the built-in pack's `schools.yaml`) |
| `predicates.test.ts` | 99 tests, 12 s: every kind against the production providers on seeded whole-second instants (`baziFacts` via `referencePillars`, `lunarFacts`, `Yun`, `toOffsetTimestamp`, Sun altitude, the default ephemeris backend, K3 `ascMc`) in KL 1981-83, Shanghai 1987-89, New York 2019-20, Tromso; exact margin/precision edges; refusals |

## Decisions the contract left open

- **Precision** widens by half its width each side, only inside its family: `5min` 2.5 min, `15min` 7.5, `60min` 30 on `clock_between`; `month` 15 days, `year` 182.5 on `date_between`; `exact` and `day` add nothing (a civil day is the smallest cell). The other kinds ignore it; a precision of the wrong family is ignored. Margin and precision add.
- **Extra exports (not in the contract, additive):** `inertReason(spec, {place, school})` returns `no_place` (Sun, ASC, MC; pillars, 时辰, 生肖 under 真太阳时) or `polar_latitude` (ASC above `ASC_MAX_ABS_LAT`, K3) without computing; E2b asks first and writes the word in the audit row (`polar_latitude` is a new `AuditRow.reason` word U6 must wording). `evaluateHard` throws `PredicateError` (`code`: `no_place`, `polar_latitude`, `value_refused`, `missing_capability`, message with no case data) if called anyway, so a runner without `ephemeris.astronomy` never prunes by the Moon silently.
- `yun_age` reads the 节 with the 立春 school and UTC+8 whatever the variant's school and civil rule (K2b's shortcut): it needs no place. A reversed `date_range` holds nowhere (empty set; the conflict finder names it). `lunar_date` with no `leap` matches either month.
- `date_between` repeats the civil-day bounds of `engine/range.ts` (private there) and maps them through the variant's segments.

## For other briefs

- **E2b:** cost follows the hull of `ctx.space`. 20 years, Shanghai, one call: pillar 17 ms, 真太阳时 pillar 979 ms, 时辰 10 ms, 生肖/起运 22 to 46 ms, 农历 13 ms, Moon 31 ms, ASC 50 ms, Sun `dark` 456 ms, clock/weekday/date under 2 ms. Chunk by years; give each chunk the margin as a pad and clip back (a margin cannot reach past the range given; tested only for margin 0).
- Each of the four pillar-based kinds rebuilds its own pillar walk; a 真太阳时 variant with 4 pillar answers costs 4 x 1 s. A per-variant cache is E2b's to add (the predicate signature is stateless).
- `effectiveRange` (E2a) ignores `precision`; `date_between` widens by it. A `certain` year-precision date answer is bounded by the unwidened range first.
- A `think_so` hour pillar with the default 1 day margin is vacuous (2 h + 1 day each side). Pack authors may set a small `pillar_equals` margin; the engine has one number per kind.

## Contract changes needed

None to `types.ts` or `api.ts`. Wording: section 3 `resolveMargin` takes `Pick<QuestionPack,'schools'|'margins'>` and `Pick<SchoolVariant,'id'>` (wider than stated); section 3 should list `inertReason`, `PredicateError`, `DEFAULT_MARGINS`.

## Deferred / not checked

- Browser engines run this folder only in B1/B2. ASC/MC truth is K3's closed form (K3's server test holds it to Swiss). Two offset changes inside one day, years before 1900, and the margin reach of a chunked call are not tested.
