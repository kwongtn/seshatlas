# MRE K1 status: civil time (MRE.0)

Date: 2026-11-12. Brief K1 of `docs/handoffs/mre-contracts.md` section 10. Decisions section below extends [ADR-0102](../adr/0102-mre-kernels.md). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists (`packages/core/src/rectify/civil/`)

| File | What |
|---|---|
| `tz.ts` | `buildTzSegments(tz, fromMs, toMs)`: the only `Intl` use under `rectify/`. Offsets in whole seconds (Intl prints seconds: Shanghai 1895 is 29,143 s), boundaries bisected to the whole second, one cached formatter per valid zone. Unknown zone or a `+08:00` style name throws `RangeError`; empty range gives `[]` |
| `civil.ts` | `variantSegments`, `utcToLocal`, `localToUtc`, `clockIntervals`, `weekdayIntervals`, `tzSetHash`. Pure arithmetic over segments; imports `interval/` and `engine/hash.ts` (`canonicalJson`, `sha256Hex`) only |
| `civil.test.ts` | 50 tests, see below |

## Decisions the contract left open (E1 and E2b must know)

- `variantSegments`: `tz_rule` with a place returns the given segments as a copy (not clipped); with no segments it throws (a missing tz input must not look like "no feasible time"). No place gives one UTC+8 segment; `manual_offset` and `lmt` give one segment over the range (`lmt` = `Math.round(lon * 240)` s, throws without a place).
- `utcToLocal` and `localToUtc` treat the exclusive end of the LAST segment as inside it (a window end reads a clock too). `utcToLocal` throws `RangeError` outside the segments. `local` is `YYYY-MM-DDTHH:mm:ss`, `.sss` only when not zero. `localToUtc` takes the reading as ms-as-if-UTC (`Date.parse(local + 'Z')`).
- `clockIntervals`: `to` is exclusive. No `to` = the one minute starting at `from`. `to` at or before `from` runs past midnight (equal = the whole day), so E1 need not split a night span. The margin widens the instants (real minutes), then the result is clipped to the range. A gap gives nothing, a fold two stretches.
- `weekdayIntervals`: 0 = Sunday on the LOCAL civil date; `marginDays` widens the instants, then clips to the range. The seven weekdays partition the range (tested).
- `tzSetHash` equals the `tz` term of `deriveInputHash` (both `sha256Hex(canonicalJson(places))`).

## Tests and numbers (Node 24, one machine, one run)

- Differential against `zonedTimestamp` / `tzOffsetMinutes` / `toOffsetTimestamp`: KL 1930-1990 (1981/82 half-hour gap), Shanghai 1940-1992 (1986-91 folds and gaps), New York 2020-25, London 1968-75, Lord Howe and St John's (half-hour DST); every minute within 90 min of each change plus 300 seeded walls per zone: 0, 1 or 2 instants equal `zonedTimestamp` `reject`/`earlier`/`later`. Shanghai 1895 is +08:05:43. Seeded property `localToUtc(utcToLocal(t))` contains `t`, with ms and before 1900. Clock and weekday sets equal the production wall clock at seeded instants and around changes.
- `buildTzSegments` costs about 90 ms for a zone over 1900-2030 (418 zones scanned in 38 s). R3's `civil` unit should come from its own benchmark.
- `corepack pnpm --filter @seshatlas/core typecheck`, Biome, `guard`, `portability` green. No `node:` import.

## Risks and shortcuts

- The scan probes once a day. Two offset changes inside one day would be missed. Across all 418 zones of this ICU, 1900-2030, the shortest interior segment is 6.96 days (`America/Boa_Vista`, 2000), so none is expected; not proved. The `shortcut:` comment in `tz.ts` names it.
- Years before 1 and after 9999 are not handled (the span is 1900-2030).
- Browser engines run these files only in B1's battery; their ICU may print different seconds for pre-1900 zones (that is what the TzSet input and `tz_source` record).

## Contract changes needed

None to `types.ts` or `api.ts`.
