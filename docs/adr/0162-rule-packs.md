# ADR-0162: Rule packs and I Ching regrouping

Status: accepted, 2026-12-22. The owner asked for a way to flag a reading from a person's own patterns ("if the question has these tags and
the prediction has this"), then for the I Ching's changing line in those patterns, and authorised the SPEC round (decision 32: sections 6.6,
7.7, 10.5 and Appendix A.9). Design: [docs/ideas/rules-packs.md](../ideas/rules-packs.md). Authors' guide:
[docs/RULES-PACKS.md](../RULES-PACKS.md). Builds on [ADR-0045](0045-pluggable-method-packs.md) (several method packs per adapter),
[ADR-0159](0159-iching-nuclear-in-preview-and-search.md) and [ADR-0161](0161-iching-settings.md) (King Wen numbers, bottom line first).

## Context
There was no way to say "show me when these things meet". Saved filters are run by hand, statistics are a fixed list, and code plugins are
not planned. A declarative pack does the job without running anyone's code and without the app saying what anything means.

## Decision
1. **A data-only method-pack adapter, `rules`** (`adapter: rules`, `input_kind: none`). Its data file holds rules (id, label, condition).
   There is no expression, script or calculation, and an unknown key is refused. The built-in set ships **no rules**: shipping one would
   mean saying what a pattern means.
2. **A label is a name the author wrote, never a meaning** (P2). A match is a derived fact, computed on read and never stored (P3, P10).
3. **Matching happens in the browser**, from the data of the reading page. There is no server route. The web reads the installed packs
   through `GET /api/methods` and `GET /api/methods/:ref/data` (which serves the data files merged; `rulesOfMerged` reads that shape).
   The caller passes only the predictions of accepted interpretations (P10).
4. **Nothing about a match is stored, exported, copied, bundled, mirrored or returned over MCP** (SPEC 10.5). The pack itself is served and
   handled like any pack.
5. **The newest version of every installed rules pack runs.** There is nothing to choose, unlike the one active pack of other adapters,
   because rules add up and do not replace each other.
6. **Badges show on the reading page only.**
7. **Import is admin-only and instance-wide**, as for every pack, so the labels of an imported pack are visible to every account.
8. **The loader refuses rather than skips:** any fault refuses the pack, and a pack that could flag nothing (no rules file, or an empty
   `rules` list) is refused too.
9. **`not` is plain negation.** It is true whenever the inner condition is false, including for a reading with no I Ching cast. A rule
   that means "an I Ching reading without X" also says `reading: { method: iching }`.
10. **Regrouping (半相重组)** (SPEC 7.7) is shown on the reading page and readable by rules (`iching.regroup`). It uses the half that
    holds the changing lines: T1 from the primary hexagram, T2 from the same half of its nuclear hexagram, T3 from the same half of the
    relating hexagram. Six hexagrams, 12, 21, 13, 31, 23, 32, the first of a pair being the upper trigram, given by number and name only (the
    page shows the number in the person's hexagram order, ADR-0161; rules always use King Wen). With changing lines in both halves the app picks nothing (P1): the person names the half on the page and the choice is not stored.
    With no changing line there is no block.

## Not built
A `rule:` filter key, statistics over matches, badges in lists or anywhere but the reading page, turning a rules pack on or off per person,
terms for cards or other methods, notifications, rules that read other rules, a rule on the nuclear hexagram of the relating hexagram,
restricting `hexagram` or `trigram` to one role.

## Tests
`packages/core/src/rules/rules.test.ts` (matcher over all 4,096 casts where it compares equivalents, the worked cases, every loader check),
`packages/core/src/packs/check-rules.test.ts` and `apps/server/src/packs/rules-pack.test.ts` (loading, import, newest version, data route),
with `fixtures/packs/valid/rules-example` and `fixtures/packs/invalid/rules-*`.

## Consequences and limits
- Editing a pack (a new version) relabels every reading at once; nothing stale exists.
- **The app has no route to uninstall or disable an imported pack.** A rules pack stays, and its labels stay visible to every account.
  A newer version replaces what runs, but cannot be empty.
- Ids are unique across all the data files of a pack (one set for the pack, fixed in 4c6e5f84 after the packs agent found that a per-file set let a
  repeat through, which made the merged data the browser reads match nothing).
- A tag, method or category that a rule names is not checked against what exists: a typo loads and never matches.
