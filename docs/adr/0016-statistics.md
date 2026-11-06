# ADR-0016: Statistics definitions (SPEC §5.14)

Status: accepted, 2026-11-01

## Decisions

- **Two-sided binomial p-value** by the method of small p-values (R `binom.test`, SciPy `binomtest`):
  the sum of P(X = k) over every k with P(X = k) ≤ P(X = x)·(1 + 1e-7). Computed in log space with an
  exact log-factorial table to 18! and Stirling's series beyond; the two tails are located by binary
  search over the monotone sides of the pmf and summed outward with the exact term ratio, so n = 100 000
  costs a few thousand operations per card.
- **Frequency pools.** Canonical keys pool across decks of one method with the same deck size (RWS and
  Thoth readings count together, a 22-card majors deck separately); cards without canonical keys pool
  per deck. `n` is the pool's placement count and `p = 1 / deck_size` (the server passes the deck's card
  count, extras included).
- **Ratios.** `majors_ratio` and `court_ratio` divide by classified tarot placements (majors + minors);
  suit and element shares divide by minors. Element: the card's `correspondences.element`, else the
  default suit mapping.
- **Time** buckets use the reading's wall clock in its own tz; 农历 months and moon octants come from the
  providers (`lunarMonthOf`, `moonOctantAt`), so they agree with the snapshots.
- **Interpretation quality**: accepted only. A follow-up tied to a prediction counts for that
  prediction's interpretation; a whole-reading follow-up counts once for each accepted interpretation of
  the reading. Interpretation `rating` only (the follow-up's hindsight rating is not grouped).
- **Lenormand** adjacency counts orthogonal neighbours (no diagonals) as unordered pairs.

## Deviation

- **`min_count: 2`** added to the recurring-card rule. SPEC's rule alone (observed ≥ 2 × expected and
  p < 0.05) flags every card drawn once while n ≤ 3 for a 78-card deck (p = 1 − (77/78)^n < 0.05), so
  a single draw would be called a "stalker". A card must appear at least twice to recur.
- Results carry `heuristic: true`, the rule, and caveats (`multiple_comparisons` always: about 5 % of
  cards pass by chance; `small_sample` when n < deck size) so the UI can label them.
