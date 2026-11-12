# ADR-0110: The soft techniques: technique tables, the soft pack and the scoring helpers (MRE.6, brief SO1)

Status: accepted, 2026-11-12. **Decision 1 is superseded by [ADR-0114](0114-mre-one-pack-events-and-techniques.md): the soft pack was folded into `rectification-default` the same day.** Brief SO1 of the MRE build ([contract](../handoffs/mre-contracts.md) sections 2, 3, 10 and 12.4; plan 3.5 and 7; [ADR-0101](0101-mre-contract.md), [ADR-0105](0105-mre-question-pack-adapter.md)).
`SPEC.md`, `README.md` and `schemas/` were NOT touched. The techniques themselves are SO2 (Western), SO3 (紫微), SO4 (八字); the support, control and hold-out are SO5.

## Decisions

1. **The soft pack is a full second built-in pack, `rectification-soft`.** The engine takes ONE pack, so it carries a COPY of the seventeen hard questions and the four school presets of `rectification-default`, ten event questions and `techniques.yaml`.
   `packages/packs/rectification-soft.test.ts` keeps the copy identical to the default's (questions, schools, margins), so it cannot drift. The person chooses the pack in Settings; even then nothing is on until a case ticks `soft.enabled`
   and picks techniques, and no technique has `enabled_default: true`. Folding the tables into `rectification-default` was rejected: its hash would change and every existing case would show stale (contract 12.10).
2. **Events are asked once and read by every selected technique.** There is one soft question per event category (`marriage` ... `windfall_or_loss`, ids equal to the categories), `category: events`, `repeat` 3 to 6, value kind `event`. A `Question` names exactly one
   technique in its predicate, so each event question names the pack's first technique (`western_transit_angles`) as its home and omits `rule`; the soft stage runs EVERY selected technique on EVERY live `event` answer and matches rules by the
   answer's category (this is what `estimate/units.ts` already counts: techniques x events x windows). `softEvents(...)` is that list. A `guess` is left out (plan 5: soft evidence ignores a guess); the note is never read.
3. **A rule holds, a count is kept.** A technique is evaluated through `SoftPredicateFn` (types.ts) one rule at a time (`ruleSpecs(technique, category)` gives one spec per rule). `tried` is the number of rules of the technique that apply to the event; `held` is
   how many hold; counts add (`sumSoftScores`), never weighted, never a probability. An event with no rule in a technique adds nothing. A rule whose `gender:` condition does not match the variant is not tried.
4. **What a rule means to the code** (the only meaning anywhere; the ids are opaque to the person, P2). `SIGNIFICATOR_VOCABULARY` lists the ids a tradition reads and `techniqueIssues` refuses a rule with any other (the loader of P1 only checks the id is plain):
   - Western (`planet:` Sun to Pluto, `angle:` asc dsc mc ic, `aspect:`): the rule holds when, on a day of the event's span, a listed planet, in the technique's position (transiting, secondary-progressed, solar-arc-directed), is within the orb of a listed aspect to a listed
     natal angle. No `aspect:` id means conjunction and opposition. Needs `kernel.angles` and `ephemeris.astronomy`; none needs `ephemeris.swiss` and none declares `accepts`, so the capability set of a result is the same on both runners.
   - 紫微 (`palace:`): holds when a 四化 transformation of a flow year the event span touches lands in a listed palace of the candidate's chart. Needs `chart.ziwei`.
   - 八字 (`ten_god:`, optional `gender:`): holds when the 十神 of the stem of a flow year or luck period the span touches, against the day master, is a listed one. Needs `kernel.pillars`.
5. **Orbs.** `orb_by_precision` is picked by the date's precision, `eventWhen(date, stated)`: the length of `YYYY`, `YYYY-MM`, `YYYY-MM-DD`, made coarser (never finer) by a stated `day`, `month` or `year`. The unit is degrees for the Western techniques and **days of tolerance
   for 紫微 and 八字** (the span is widened by that many days each side before the flow years and periods it touches are tried). The numbers are the pack author's starting values, not measurements.
6. **The P2 line.** `ruleCitation(pack, technique, rule)` gives the names; the web words "rule of pack X (source Y): held / not held; techniques not validated". A rule's own `source`, else the technique's, so a source is never missing. Every technique and
   every rule of the built-in pack names its sources by title and says "from memory, not checked": Ptolemy, Tetrabiblos; Robert Hand, Planets in Transit (1976); Alan Leo, The Progressed Horoscope (1905); Noel Tyl, Prediction in Astrology (1991) and Solar Arcs (2001);
   《紫微斗数全书》; 王亭之《谈星》; 沈孝瞻《子平真诠》; 《渊海子平》. The lists per event are the pack author's reading; nobody has checked them. The owner approves the rows before a release offers them (contract 12.4).
7. **What is left out on purpose.** Primary directions, houses and cusps, nodes, Chiron, asteroids, the sidereal zodiac (all need Swiss or are out of scope), aspects other than conjunction and opposition, personality questions, and the 八字 events relocation and illness or
   accident (no 十神 listing was written for them: a rule is not invented to fill the table). The 紫微 table covers all ten events; the Western ones share one planet-and-angle list.
8. **Numbers.** 5 techniques, 51 rules (30 Western, 10 紫微, 11 八字), 10 event questions, 27 questions in all. All strings in `en`, `zh-CN` and `zh-TW` (the last machine converted, unreviewed). The word lint (`p2Findings`) is clean for every shown string and source.

## Consequences

- SO2 to SO4 read `Technique` through `chosenTechniques`, `ruleSpecs`, `orbFor`, `eventWhen` and `softEvents`, and implement `SoftPredicateFn`; SO5 adds the counts with `sumSoftScores`. X1's strict P2 check already runs over the pack (it scans `text`, `why`, `help`; `label` and `name` are
  checked by this brief's test).
- A second built-in rectification pack is installed at boot. Tests that listed the installed packs (`apps/server/src/rectify/pack.test.ts`, `packages/packs/packs.test.ts`) were updated by one entry.
- Changing a rule is a data edit in a copy of the pack; changing what a tradition reads from a rule (item 4) is a change of this ADR and of SO2 to SO4 together.
