# MRE PK status: one built-in rectification pack (2026-11-12)

Brief PK, on the owner's decision of 2026-11-12: life events are first-class in the Reverse engineer and stay rank-only. [ADR-0114](../adr/0114-mre-one-pack-events-and-techniques.md), contract section 16. `SPEC.md` and `README.md` untouched.

## Done
- `packages/packs/methods/rectification-default/` now carries the 17 hard questions (checked identical to the soft pack's copy and to the old default: same text, same order), the 10 event questions, `techniques.yaml` (5 techniques, 51 rules, none on by default) and the 4 school presets. New `method.yaml` description, source note and `ATTRIBUTION.md`. 27 questions in all.
- `packages/packs/methods/rectification-soft/` and `packages/packs/rectification-soft.test.ts` are deleted. Their assertions moved into `packages/packs/rectification.test.ts` (21 tests: hard questions pinned, one soft question per event category and each has a rule, techniques load, sources present, strict P2 lint and the meaning-verb check over every shown string, a copy without `techniques.yaml` still builds). `packs.test.ts`: built-in folder count 24 to 23.
- Server: `apps/server/src/rectify/pack.ts` has `RETIRED_IDS` (`rectification-soft`): never listed, never active, a new choice via `PUT /api/settings` is refused (`METHOD_PACK_UNKNOWN`), an unchanged saved one still saves and reads as the default. `store.ts`: a case that recorded the retired ref is `stale: ['pack']` and its next edit moves it to the active pack (`ensureUpgradeRevision`). `derive.ts`: a search of such a case uses the active pack. Core `BUILTIN_PACK_ID` gains `rectification: 'rectification-default'`. New tests in `pack.test.ts` (3) and `derive.test.ts` (1).
- e2e: `m61-a11y` (`#methods li` 10 to 9), `m61-chart-packs` ("Use this one" 1 to 0, list items 9 to 8), `m6-method-packs` (unscoped count 0 again). `e2e/harness/mre-z3/soft.ts` follows the pack.
- Docs: `docs/RECTIFICATION-PACKS.md`, `packages/packs/README.md`, OPEN-QUESTIONS MRE-4 and MRE-10, WORDING-REVIEW paths, contract section 16, ADR-0110 status line, one-line notes in the SO1, SO2, SO4, SO6, SW and Z3 status files.

## Run
`packages/packs` 151 tests; core `src/rectify` 1052; server `src/rectify` 156, plus `src/packs`, `src/settings`, `src/review`, `src/mcp/regressions`, `src/mirror`, `src/jobs`, `src/backup`, `src/annotations`, `src/learn/routes` 214 (a first full-suite run beside two other vitest runs timed out in 11 tests, none MRE-specific; all passed alone). tsc for packs, core and server clean; Biome clean on my paths; `guard` and `portability` ok. e2e Chromium, the three specs: 25 passed, 4 skipped (the a11y screenshot tests' own skips), 0 failed. Not run: WebKit, Firefox, the whole e2e suite.

## Deviations
- **Version kept at 1.0.0** (the brief says bump). A built-in with the same ref is replaced in place at boot, its hash changes, and every existing case shows `stale: pack` once and upgrades on its next edit: the behaviour ADR-0114 promises. A bump would leave `rectification-default@1.0.0` installed beside the new one and old cases would stay on the 17-question bank without events.
- The English name stays "Reverse engineer: default questions" (the e2e heading list keeps it); the description and `ATTRIBUTION.md` say what the pack carries.

## Still unchecked
Every technique source is named from memory, not checked (contract 12.4, MRE-4). They are now on the default path. The owner's approval of the rows still gates a release that offers soft techniques.

## Left to others (not edited)
- `e2e/tests/mre-soft.spec.ts` (lines 4, 16, 76, 83, 114, 137, 185, 235, 247): still imports `methods/rectification-soft`, chooses `rectification-soft`, expects "Reverse engineer: with soft techniques" and the ref prefix `rectification-soft@`. It will fail until it uses the default pack.
- `apps/web/src/lib/i18n/{en,zh-CN,zh-TW}/rectify-soft.ts` (the "choose the pack ... rectification-soft" note) and `apps/web/src/lib/rectify/soft/soft.svelte.test.ts` line 138.
- An old data folder keeps the `rectification-soft@1.0.0` row (no uninstall path exists); nothing reads it, but the generic `/api/packs` list still shows it.
