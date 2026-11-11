# MRE DOC status: index, wording review, open questions (W9)

Done 2026-11-12. Commit scope `docs: MRE status index, wording review and open questions (MRE DOC)`. No ADR: DOC owns none, and every ADR named in contract section 10 exists (0101 to 0111, 0113); 0112 is Z1's. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts`, catalogs, packs and code are untouched.

## What exists
- `docs/handoffs/mre-status.md`: index of every brief status file (MRE.0 to MRE.7, architect, DS1, DS2, DOC), the code commit of each brief, the 22 routes for the MU matrix (checked against the handler keys in `apps/server/src/rectify/*.ts` and the audit actions in code), and the open items for the orchestrator.
- `docs/WORDING-REVIEW.md`, appended section "MRE (Reverse engineer)": 8 flagged items (nav name, the soft caveat, soft rule labels, 会 in mechanics, the second-person rule, the packs pointer, 时辰 gloss, terms checked), then the zh-CN wording of the 17 default questions, the 10 event questions and the 5 soft techniques with 51 labels.
- `docs/OPEN-QUESTIONS.md`, appended section "MRE": MRE-1 to MRE-13 (contract section 12) and MRE-14 to MRE-20 (raised by the status files).

## Checks
- `corepack pnpm guard`, `portability`, `i18n:zh-tw --check` and `schemas:check`: green.
- `packages/core` boundary test (X1: P7, P1, P2, P10): 11 of 11 pass when run by DOC.
- en and zh-CN have the same keys in all ten rectify areas (744 keys, checked by script).
- Biome: no code changed; Biome skips `.md` by design.

## Deviations and notes
- **Trailer.** The commit ends with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`, the line of this agent's attribution rule (AGENT-RULES 4 says to use it). The brief named `Claude Code`. Listed as open in `mre-status.md`; the orchestrator decides.
- **WORDING-REVIEW convention.** Rows are flagged strings, as the file's header says. The full zh-CN text stays in the catalogs (744 keys); the pack wording is listed in full.
- **"Learn/README-free cross links"** read as cross links among the MRE docs. README.md, SPEC.md and the Learn docs are not edited.
- **Not landed:** T1, T1b, T2 (W9 siblings) and Z1 to Z4. The index lists them as pending.
- **Stale file, not edited:** `mre-X1-status.md` still says BLOCKED; the test is committed and green. Its owner should update it.
- **Untracked, not committed by DOC:** `mre-DS1-status.md`.
- **SO3 conventions** are in its status file, not ADR-0110 (noted in the index).

## Contract changes needed
None.

## Open questions
For the owner: MRE-1 to MRE-20 in `docs/OPEN-QUESTIONS.md`, and WORDING-REVIEW items 1 to 8. For the orchestrator: the trailer choice and the X1 status file.
