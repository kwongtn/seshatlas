# MRE DOC2 status: closing docs after SW, EF and RG (MRE)

Done 2026-11-12. Commit `docs: MRE status after SW, EF and RG (MRE DOC2)`. No ADR (the brief names none). Docs only: `types.ts`, `api.ts`, SPEC.md, README.md, `schemas/` and all code untouched.

## What changed
- `docs/handoffs/mre-status.md`: new section "After the close: SW, EF, RG" (SW `49c06c6`; EF `103b690`, `3c91ba3`, `edd4d0a`; RG `b17c127`, `0cdfd13`; DOC2 this commit). Owner list now MRE-1 to MRE-35. The open-items bullets on the e2e flake and on the soft stage not being started are closed. No table row said "not wired"; the two bullets were the ones that did.
- `docs/OPEN-QUESTIONS.md` (MRE section): MRE-32 to MRE-35 appended. MRE-27 gets EF's measurement (the question stands). MRE-29 gets the trailers of SW, EF, RG and DOC2.
- `docs/handoffs/mre-Z3-status.md`: an "Update" line under finding 1 (fixed by EF) and under finding 4 (fixed by SW).

## New owner items
- MRE-32: a dated event answer reruns the hard search (it is in the hard `input_hash`). SW status.
- MRE-33: soft techniques on different runners run as separate soft runs and merge; the hold-out reads "Not tested". SW decision 1.
- MRE-34: soft-stage checks not run (WebKit, Firefox, a real 紫微 count in a browser, phone width). SW status.
- MRE-35: the Learn Western wheel's 50 fps bar is missed here with or without MRE. Not an MRE question; the `m85-l8b` owner question stands. RG status.

## Not done, on purpose
- "Mark the soft-stage item as answered by SW": no such item exists in the MRE section (searched for start, soft stage and screen). The gap lived in the index open items and in Z3 finding 4, both now updated.
- Stale sentences in files I do not own (not edited): `docs/handoffs/mre-Z3-numbers.md` line 110 and `docs/handoffs/mre-Z3b-status.md` line 18 still say no screen starts the soft stage.
- For the contract (section 7.4, not in my three files), SW's decisions to paste: (1) one soft run per runner, merged as MRE-33 says; (2) `windows_total` in soft is the hard stage's, so "only the first n of m" can show; (3) the server soft estimate counts every ticked technique, the run only the ids sent (a mixed run is priced high).
- For the contract (section 7.3), EF's wording: `runBenchmark` is a cold run, a discarded warm-up, then the median of three passes (about 250 ms, cap 400 ms); the high end is `band.high x point + 1.5 x (cheap questions not expected)`, plus the dear terms only when fewer than 5 cheap questions are asked.
- Not raised as owner items (engineering, for the owners): the `estimate` reference bar flakes under load (EF); two 真太阳时 narrow cases exceed `high` by under 3% (EF, `TRUE_SOLAR_SOLVES_PER_SEGMENT`); a second full e2e pass after RG's spec fixes is not run (RG).

## Trailer
The brief and contract 11.13 and 15.3 say `Co-Authored-By: Claude Code`. My attribution reminder gives Claude Haiku 5.5, and AGENT-RULES rule 4 says to use that line. This commit carries Claude Haiku 5.5. MRE-29 stays open; commits are not amended.

## Checks
- Docs only, so no typecheck or focused test applies. Biome does not process `.md` (AGENT-RULES). `corepack pnpm guard` and `corepack pnpm portability`: both green.
- Read: AGENT-RULES; contract sections 1 to 9, 11 and 15; the SW, EF and RG status files and `git show --stat` of their commits; the Z3 findings. The brief names no plan section.
