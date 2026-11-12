# MRE SO1 status: technique tables and the soft pack (MRE.6)

Done 2026-11-12. ADR: `docs/adr/0110-mre-soft-techniques.md`. Accept met: soft and pack tests, Biome and typechecks (core, packs) clean on my paths, `guard` and `portability` green, `i18n:zh-tw --check` green (no table change needed), server `src/rectify` and `src/packs` green (128 tests). No change under `schemas/`; SPEC and README untouched.

## What exists
- `packages/core/src/rectify/soft/techniques/` (18 tests): `vocabulary.ts` (`SIGNIFICATOR_VOCABULARY`, `parseSignificator`, `techniqueIssues`), `tables.ts` (`chosenTechniques`, `defaultTechniqueIds`, `rulesForEvent`, `ruleSpecs`, `orbFor`, `eventWhen`, `ruleCitation`), `scoring.ts` (`SoftEvent`, `softEvents`, `NO_SCORE`, `sumSoftScores`), barrel.
- `soft/index.ts` exports the barrel and the four stub barrels `soft/{western,ziwei,bazi,support}/index.ts` (`export {};`); SO2 to SO5 replace their own whole.
- `packages/packs/methods/rectification-soft/` (`method.yaml`, `questions.yaml`, `techniques.yaml`, `schools.yaml`, `ATTRIBUTION.md`) and `packages/packs/rectification-soft.test.ts` (14 tests): 27 questions (a copy of the default's 17 + 10 soft event questions, one per category), 5 techniques, 51 rules, all in en, zh-CN, zh-TW (the last machine converted). [2026-11-12: `rectification-soft` was folded into `rectification-default`, ADR-0114.]
- The pack test proves: zero validator errors and warnings; non-event questions, schools and margins equal the default's; every rule id readable by `techniqueIssues`; `requires` per technique (Western: `kernel.angles` + `ephemeris.astronomy`, no Swiss, no `accepts`; 紫微 `chart.ziwei`; 八字 `kernel.pillars`); no technique on by default; P2 word lint clean for every shown string and source; no meaning verb; an unknown key is refused.

## Sources: every row is "named from memory, not checked" (for the owner, contracts 12.4)
| Technique | Rules | Named sources |
|---|---|---|
| western_transit_angles | 10 | Hand, Planets in Transit (1976); Ptolemy, Tetrabiblos Book III (topic) and IV |
| western_secondary_progression | 10 | Leo, The Progressed Horoscope (1905); Tyl, Prediction in Astrology (1991); Tetrabiblos III |
| western_solar_arc | 10 | Tyl, Solar Arcs (2001); Tetrabiblos III |
| ziwei_liunian_sihua | 10 | 紫微斗数全书 (palaces), 王亭之 谈星 (流年四化) |
| bazi_dayun_liunian | 11 | 子平真诠 (沈孝瞻), 渊海子平 (no relocation or illness rule: none invented) |
The planet, angle, palace and 十神 lists per event are the pack author's reading, not a quotation; no chapter numbers are claimed; the orbs are starting values. Titles may be wrong.

## Edits outside my paths (necessary, additive)
- `packages/packs/packs.test.ts`: built-in count 23 to 24. `packages/packs/README.md`: one table row.
- `apps/server/src/rectify/pack.test.ts` (E6's): the installed-pack lists gain `rectification-soft@1.0.0` (a second built-in changes them). [2026-11-12: `rectification-soft` was folded into `rectification-default`, ADR-0114.]

## Contract changes needed
None to `types.ts` or `api.ts`. Conventions fixed in the ADR that the contract text does not say: the event question names the first technique as its "home" and every selected technique reads every event (item 2); the unit of `orb_by_precision` is degrees (Western) or days (紫微, 八字); a `gender:` id in a 八字 rule is a condition, not a star.

## Notes for others
- SO2 to SO4: implement `SoftPredicateFn` on `ruleSpecs(...)`; the meaning of "held" per tradition is ADR-0110 item 4. SO5: `tried` counts rules, a rule with a failed `gender:` condition is not tried.
- X1: its prose scan reads the keys `text`, `why`, `help` only; `label` and `name` of a technique are checked by my pack test, you may add them. X1's own test currently fails on other areas' catalogs (second person, `会`), not on this pack.
- DOC: `docs/RECTIFICATION-PACKS.md` (P2's) has no `techniques.yaml` section; the grammar and the vocabulary are in ADR-0110 and `soft/techniques/vocabulary.ts`. Wording of the 10 event questions and 51 labels goes to `WORDING-REVIEW.md`.
- `estimate/reference.test.ts` timing bar flaked under load (other agents running); unrelated.

## Open for the owner
Approve or strike the 51 rows (and the titles) before a release offers soft techniques; say whether the second built-in pack is what you want (contracts 12.10).
