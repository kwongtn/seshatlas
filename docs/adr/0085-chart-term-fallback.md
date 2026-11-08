# ADR-0085: Group-term fallback for chart marks (M8.4c)

Status: accepted, 2026-11-08. Step M8.4c of `docs/ideas/m8-beginner-mode.md`. Builds on [ADR-0083](0083-chart-terms.md) (the term on a scene node, the closed list, the (i) row and the legend), [0081](0081-guides-in-the-web.md)
(the resolver) and [0082](0082-built-in-guides.md) (the built-in guides). SPEC.md and README.md were not touched. No guide text was written or changed: the guides are the agents' M8.4b drafts, as committed.

## The gap

The three built-in chart guides define 103 of the 254 distinct ids a picture can carry (`docs/CHART-TERMS.md`). The other 151 are marks the guides deliberately do not define one by one: the 10 stems, 12 branches and 5 elements,
the 30 纳音 names, the 12 stages, 23 of the 24 solar terms, the 52 紫微 辅星 and 杂曜 stars, and the Western planets Mercury to Neptune (7 ids; 5 appear on the 八字 sky ring). The guides DO hold a group entry for each
(`bazi-concept:天干`, `地支`, `五行`, `纳音`, `十二长生`, `节气`, `ziwei:辅星`, `杂曜`, `western-astrology:planet`). Without a fallback a beginner who reached one of those marks got no (i), and the legend left them out.

## Decision

**When no guide has text for a term id, its explanation is the text of its group term, if one exists.** It is the guide's own group text, shown as written (P2: nothing is generated or composed from two entries).

- **Core, `chartviz/terms.ts`:** `chartTermFallback(id): string | undefined`, pure and fixed, one table. Namespace rules: `planet` to `western-astrology:planet`; `bazi-stem` to `bazi-concept:天干`; `bazi-branch` to `地支`;
  `bazi-element` to `五行`; `bazi-nayin` to `纳音`; `bazi-stage` to `十二长生`; `bazi-solar-term` to `节气`. A per-id rule for `ziwei-star`: the stars follow the three lists the provider files them under
  (`majorStars` 主星, `minorStars` 辅星, `adjectiveStars` 杂曜). The lists in `terms.ts` were already split that way; they are now three constants (the order and the ids of `CHART_TERMS` are unchanged) and the
  fallback reads them, so no star id was typed a second time. A test runs 33 sample charts and checks that every star the provider puts in each list gets the matching group. An id outside the closed list has no fallback;
  a group id is not in the closed list, so a fallback never leads to another fallback (tested: no chain, no cycle, deterministic, every target well formed).
- **No scene change.** The scene still carries the mark's own `term`; the fallback is a lookup the web makes and is never serialised. Every golden under `fixtures/charts/golden/`, the exports and the server privacy matrix
  (`charts-export.test.ts`, 43 tests) are unchanged; `git status fixtures/` is clean.
- **Web, `help/chart-terms.svelte.ts`:** for each term the scene carries it resolves the term, then its group. `of(term)` gives the explained term of one mark (the (i) row); `explained` gives the legend's entries, de-duplicated
  by the RESOLVED id, in the order of the picture. The group's namespace is asked for through the same store as the term's (one list, one view per scope; with the mode off, or in the print view, nothing is asked).
- **The (i) row (`SceneFigure.svelte`):** the Hint is given the GROUP id, so the popover title is the group term's own name and its Glossary link is the group's. The row beside the (i) names the mark (the node's short `label`
  such as "Mercury", else the table row), because the title now names the kind. A text of the mark's own always wins; the group is used only when no guide defines the mark's term.
- **The legend (`ChartLegend.svelte`):** an entry appears once however many marks use it (Mercury, Venus and Mars: one "Planet (in a chart)" line). It sits under the KIND of the first mark that uses it, i.e. the namespace of
  the term the picture carries: the 天干 entry is under "Heavenly stems", the 辅星 and 杂曜 entries under "Stars", the planet entry under "Planets and luminaries". An entry that is both a group and a mark's own text
  (`bazi-concept:纳音` is the row head AND the group of the 30 names) is listed once, under the first mark that uses it.
- **Honest about what is not covered.** An id with neither text nor a group draws no (i) and no legend entry; nothing is invented. Today there is no such id (see below), but the test keeps it that way or says so.
  The fallback does not make the guides more specific: Mercury's (i) explains "planet", not Mercury. A guide author can still add an entry of its own for any id and it wins.

## The accessible name: "About {mark} (see {group})"

The (i) is a separate button after the picture, so its name must say which mark it speaks about, and, when the text is general, that it is the group's. Chosen: `About Mercury (see Planet (in a chart))` (zh-CN
`关于“水星（见行星）”`), made from the existing `help.open` ("About {term}") with the new `charts.fig.via` = `{mark} (see {group})` as its `label`. Rejected: naming only the group ("About Planet (in a chart)": the person
does not hear which mark; it reads as if the picture had asked about planets in general); "About Mercury: Planet": the colon reads as a title. The string lives in the `charts` area (not `help`) so it does not share a file
with the tradition hints being placed on other screens; it is in `en` and `zh-CN`, and `zh-TW` is generated. The mark name is in the chart language and the group title in the interface language: the (i)'s name can mix
two languages when the person chose a chart language apart from the interface (the same limit as the existing "Pinned: {name}" line, WCAG 3.1.2 cannot be met for an accessible name).

## What the marks really are (a finding that shaped the tests)

The focusable marks are the Western bodies, signs, houses and aspects, the 紫微 palaces, the 八字 pillars and 大运 cells and the sky ring's bodies. The stems, branches, elements, 纳音, stages, solar terms and the 紫微
stars are drawn INSIDE a mark and are not marks, so in practice the (i) fallback shows on the Western Mercury to Neptune and the sky ring's Mercury to Saturn (7 ids), and the other 144 group ids reach the person through
the legend only. A beginner cannot focus a single stem. That is how M7 built the pictures (ADR-0070); making stems focusable would be a change of the interaction layer and is not done here.

## Tests

Core `terms.test.ts` (25, 4 new). Packs `chart-terms-coverage.test.ts` (4): for every id of `CHART_TERMS` the built-in guide of its namespace has the text in every language it ships, or the fallback names an id that has,
or the id is in `KNOWN_NO_TEXT` (empty today; the test fails on an unnamed gap and on a named gap that now has text, and checks the doc). `docs/CHART-TERMS.md` has a "Text" column (`own`, `group: <id>`, `none`) per id
that the same test keeps identical; `UPDATE_CHART_TERMS_DOC=1` rewrites it. Web `SceneFigure.fallback.svelte.test.ts` (9): off asks for nothing; the group text in the (i) with the footer, Glossary link and the
accessible name; the table row when the node has no name; a text of its own wins; the popover of the mark before closes; the legend lists the group once under the kind; neither text nor group draws nothing; axe.
Browser `m84c-chart-term-fallback.spec.ts` (5), with the real built-in guides and nothing imported. `m84-chart-terms.spec.ts` had one line changed: Venus used to have no (i) with the fixture guide, and now shows
the planet entry that the built-in guide, next in the chain, defines.

## Decisions for the owner

1. **Is a general entry acceptable on a specific mark?** Mercury's (i) says what a planet is, not who Mercury is. The alternative is seven short astronomical entries (the Western status file's question 2). The fallback
   is the cheap answer; own entries replace it per id with no code change.
2. **The legend groups an entry under the kind of the first mark that uses it**, not under the group's own namespace (`bazi-concept`, `ziwei`, `western-astrology` have no heading). Say if a separate "General" heading is wanted.
3. **Stems and stars are not focusable.** If the owner wants a beginner to be able to reach a single stem or star with the keyboard, that is a new mark model for the pictures (ADR-0068, 0070), not a fallback matter.
