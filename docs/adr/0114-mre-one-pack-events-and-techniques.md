# ADR-0114: One built-in rectification pack carries the hard questions, the event questions and the technique tables (MRE PK)

Status: accepted, 2026-11-12, on the owner's decision of the same day. Supersedes decision 1 of [ADR-0110](0110-mre-soft-techniques.md) (the soft pack as a second built-in pack). Related: [ADR-0105](0105-mre-question-pack-adapter.md) (the pack adapter), [ADR-0045](0045-pluggable-method-packs.md) (several packs per adapter, the person chooses), [contract](../handoffs/mre-contracts.md) sections 4.7, 7, 12 and 16.
`SPEC.md`, `README.md` and `schemas/` were NOT touched.

## Decision
The owner decided that life events (marriage, divorce, child birth, bereavement, relocation, education, career start, career change, illness or accident, windfall or loss) are **first-class** in the Reverse engineer and stay **rank-only**: they re-order candidate windows and never remove one.
Therefore there is **one** built-in rectification pack, `rectification-default` (the id is kept). It carries:
- the seventeen hard questions and the four school presets, unchanged (a test pins which questions they are, in order);
- the ten event questions (soft, `category: events`, one per category, ids equal to the categories);
- `techniques.yaml`: five techniques, 51 rules, none on by default.

The second built-in pack, `rectification-soft`, is **deleted** (folder, its test and its row in the pack list). The pack-list tests, the e2e method-pack counts (9 method rows, not 10) and the docs follow. The pack's English name stays "Reverse engineer: default questions" (it is still the default pack); its description, source text and `ATTRIBUTION.md` say what it carries.

## Why
Owner decision of 2026-11-12. Asking the person to find a second pack under Settings > Packs > Method packs before the event questions appeared made the feature that most people could use (dates they remember) the hardest one to reach. Contract section 12.10 / OPEN-QUESTIONS MRE-10 had left this open ("fold, or a second pack"); the owner chose the fold.
The engine still takes one pack. A community pack can omit `techniques.yaml` (or the event questions) and still load; see `docs/RECTIFICATION-PACKS.md`.

## Consequences
1. **Every existing case shows `stale: pack` once and recomputes.** The pack keeps its ref (`rectification-default@1.0.0`) and its content hash changes, so the generic rule applies: a read shows `stale: ['pack']`, the next write keeps the old state as an `upgrade` revision, takes the new hash and drops the summary (`ensureUpgradeRevision`). This is what ADR-0110 decision 1 had refused the fold for; the owner accepted it.
2. **A case that recorded `rectification-soft@1.0.0`, and settings that name it, do not break.** A retired built-in id is never installed-and-offered, never active and cannot be newly chosen (`PUT /api/settings` answers `METHOD_PACK_UNKNOWN`; an unchanged saved value still saves). The active pack then falls back to `rectification-default`. A case that recorded it reads as `stale: ['pack']`, a search uses the active pack (the event question ids are the same), and its next edit moves its record to the active pack. A data folder from before the fold may still hold the old row: nothing reads it. The list is `RETIRED_IDS` in `apps/server/src/rectify/pack.ts`.
3. **The unchecked technique sources are now on the default path.** Every source in `techniques.yaml` is named from memory and has not been checked against the text (contract 12.4, OPEN-QUESTIONS MRE-4). That stays visible in the pack's source text, in `ATTRIBUTION.md`, in the screens' "techniques not validated" line and in `docs/handoffs/mre-PK-status.md`. The owner's approval of the rows is still open and still gates a release that offers soft techniques.
4. **The soft toggle may now be switched on automatically** by the web once dated events exist (brief B2). The pack no longer hides the choice behind a pack switch; the person can still switch it off, and no technique is ticked by the pack itself.
5. `core`'s `BUILTIN_PACK_ID` gains `rectification: 'rectification-default'`, so a community pack whose id sorts before it never becomes the default by accident.
6. Not done here: the web's "choose the pack Reverse engineer: with soft techniques" note and its tests (brief owners of `apps/web/src/lib/rectify` and `i18n/*/rectify-soft.ts`), and `e2e/tests/mre-soft.spec.ts`, which still choose `rectification-soft`.
