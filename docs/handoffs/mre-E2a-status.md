# MRE E2a status: engine helpers (MRE.1)

Done. Files in `packages/core/src/rectify/engine/`: `variants.ts`, `range.ts`, `limits.ts`, `capabilities.ts`, `hash.ts`, `input.ts`, the barrel `index.ts` (E2b takes it over and adds its own exports), five colocated test files and `e2a.fixtures.ts` (test-only, not in the barrel). Imports `../types.js` and `@noble/hashes` only. 73 tests; `tsc`, Biome, `guard`, `portability` green.

## Exports (barrel)
`variantsOf`, `variantKey`, `effectiveRange`, `activeHardQuestions`, `requiredCapabilities`, `effectiveCapabilities`, `limitsOf`, `buildDeriveInput`, `canonicalJson`, `deriveInputHash`, plus two additions: `liveAnswers(a)` (answered, not ignored, sorted by key: the one filter that `activeHardQuestions` and the hash share) and `RectifyRangeError` (a `RangeError` with `.code` `VARIANTS_TOO_MANY` | `RANGE_OUT_OF_SPAN`).

## Contract changes needed
- types.ts / api.ts: none.
- **`inputHash` is named `deriveInputHash`.** `@seshatlas/core` already exports `inputHash` (provider snapshot hash, `providers/snapshot.ts`), and two `export *` of one name break the package barrel. Please change the name in `mre-contracts.md` section 3 (engine/), section 4.9 and the E2b/R2b/U0b briefs that call it. Behaviour is exactly section 4.9.

## Decisions the contract left open (E2b and E1 must know)
- **`effectiveRange` is padded.** The Interval is the civil days of the range widened by 14 h before and 12 h after (the farthest zone offsets, so a local birth on the first or last day is never cut). E1's `date_between` clips it to exact civil days per variant. Do not widen it again. Tested over 300 seeded ranges and offsets.
- Only answers with confidence `certain` or none bound the range. `think_so` needs the pack margin (not visible here) and `guess` never prunes; both still act through the `date_between` predicate inside the range. So "age 40, think so" alone gives `null` (no range). Add an optional margin argument if E2b wants that to bound the search.
- Date answers are found by value kind (`date_range`, `year_range`, `age_now` belong to `date_between` only), so no pack is needed.
- Bounds that contradict each other return a zero-width interval (`end === start`), not `null` (= unbounded) and not a throw; `normalize` drops it and the conflict finder can name the answers. A range or an answer outside `RECTIFY_LIMITS.span` throws `RANGE_OUT_OF_SPAN`; a range that only the narrowing answers bring back inside the span is accepted.
- `age_now` N on day D means born after D minus N+1 years and on or before D minus N years; 29 February counts as 28 February in a year without it.
- `variantKey` writes a missing place as `-` (`tz|common|male|-`). `variantsOf` returns `[]` when no place is given and every civil rule is `lmt`. Duplicate variant ids collapse to one variant. The `VARIANTS_TOO_MANY` check counts the product after dropping `lmt`.
- `requiredCapabilities` has one row per question (a repeated key is deduplicated) and keeps `requires: []` rows (`date_between`). A `guess` answer is live (it may rank), so its capabilities count.
- A technique that the runner cannot serve with its `requires` uses the first `accepts` alternative the runner provides, swapped in for the `ephemeris.*` entry of `requires`. With no alternative it keeps its `requires` and the runner intersection drops the missing capability (no silent degrade).
- The hash follows 4.9 literally: it includes every answered, not ignored answer (also one to a question the pack lacks, and soft event answers in the hard stage) and all of `places` (also a place `name`). A stale flag after such an edit is the price; tell me if you would rather strip them.

## Deferred / not checked
Nothing deferred. `effectiveRange` is not yet wired to E1's `date_between`; that is the E1/E2b seam above.
