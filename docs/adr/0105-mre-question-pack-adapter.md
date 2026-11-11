# ADR-0105: The rectification pack adapter: question banks and technique tables checked in code (MRE.4 P1)

Status: accepted, 2026-11-12. Brief P1 of the MRE build ([contract](../handoffs/mre-contracts.md) sections 4.7 and 10; [ADR-0101](0101-mre-contract.md) decision 3). Builds on [ADR-0045](0045-pluggable-method-packs.md) (several method packs per
adapter, the person chooses) and [ADR-0052](0052-chart-data-packs-and-schools.md) (data checked in code, no JSON Schema). `SPEC.md`, `README.md` and `schemas/` were NOT touched.

## Decisions

1. **The adapter id `rectification` is registered** in `BUILTIN_ADAPTERS` (`packs/context.ts`). The manifest is an ordinary `method.yaml` with `adapter: rectification`, `input_kind: questionnaire` and `data:` listing the files. Any other
   `input_kind` is a `SCHEMA` error at `/input_kind`. SPEC 6.6 and A.9 already allow both (round 3, 2026-11-06).
2. **Three data files, found by name in any folder** (`questions.yaml`, `techniques.yaml`, `schools.yaml`; YAML or JSON), each the Zod of `rectify/types.ts` (`QuestionsFile`, `TechniquesFile`, `SchoolsFile`). A pack may ship any subset; a pack with
   none of them is refused. Nothing is added under `schemas/`.
3. **A pack cannot ship code.** The Zod is the whole grammar: strict objects, a closed list of predicate kinds, bounded numbers, plain ids. The loader adds what Zod cannot say: reserved keys and more than 200,000 values (the chart-data guard),
   control, direction and line-separator characters and strings over 1,000 characters anywhere in a file, duplicate ids, `applies_when` references to questions the pack lacks, at most 200 rules in all, a technique `kind` of another `tradition`,
   and the rules for `options` below. Each fault is one `SCHEMA` line naming file and place; at most 40 lines. The code path is `parseRectifyData` (pure, isomorphic); `rectifyDataIssues` is its hook for `packs/check-other.ts`.
4. **`options` belong to the `choice` value only.** Of the hard predicates only `sun_state` takes a `choice`; its options are a subset of `SUN_STATE_OPTIONS` (`dark`, `light`, `dawn_or_dusk`), each once. `unknown` is NOT an option: "I don't know"
   is an answer state. A question of any other kind that lists `options` is refused. A `sun_state` needs `dark_below_deg` lower than `light_above_deg`.
5. **Warnings never block and are not pack issues.** Wording missing in `en`, `zh-CN` or `zh-TW` (one counted line per field and language, the English text is shown instead) and a soft question whose technique or rule the pack lacks are
   returned by the parser and carried in `QuestionPack.warnings` (capped at 40 lines of 300 characters). They are deliberately not reported through `PACK_ISSUE_CODES`: a fitting warning code needs an edit of `packs/issues.ts` and the
   core README, outside this brief (see the status file, "Contract changes needed").
6. **Hash and build.** `rectifyPackHash` is `contentHash` (16 hex) over the three data documents only, so YAML or JSON, key order and file names do not matter, and any value change does. `buildQuestionPack(ref, files, meta?)` returns a
   `QuestionPack` or null; `meta` (the manifest's `name` and `source`) is an optional third argument so that the caller need not patch the result, and without a name the pack id stands in.
7. **Several packs coexist** (a strict "documents and dates only" bank, a fuller bank, a community bank). Each has its own `ref` and hash; the engine takes one pack; swapping it changes the questions, never the engine.

## Consequences

- E6 reads a pack with `buildQuestionPack(ref, loaded.data, { name, source })` and `currentPackHash` with `rectifyPackHash(loaded.data)`; P2 and SO1 author against the rules above (notably decision 4).
- A tightened rule (a lower cap, a stricter option set) would refuse packs that installed before it; relaxing one is safe.
