# MM status index (more chart methods on the entity page)

Written 2026-11-24. **Read first:** the contract `docs/handoffs/mm-contracts.md` (binding), the plan `docs/ideas/more-methods.md`, the rounds in `docs/handoffs/mm-spec-proposal.md`. `SPEC.md`, `README.md` and `schemas/` are not edited by the build (contract 2.2) and were not edited. The plan's 24 questions are open: the contract takes their defaults as assumptions (contract 2.1).

## Where it stands
| Slice | State | Status file | ADR | Round |
|---|---|---|---|---|
| MM.0 groundwork | **built**, `check` green, committed | `mm-0-status.md` | 0118 | none needed |
| MM.3a Mesoamerican | **built 2026-11-25** (R-0 and R-3a applied on the owner's authorisation), `check` green, e2e 9 of 9, Docker smokes pass | `mm-3a-status.md` (section 9) | 0119 | R-0, R-3a applied; R-3a2 (the `labels` key) drafted, not authorised |
| MM.3a glyphs (follow-up) | **built 2026-11-25** at the owner's request: built-in public-domain day-sign glyphs, pluggable glyph sets, a local mayankin plugin (not run); `check` green but for load flakes, e2e 9 of 9, Docker smokes pass | `mm-3a-status.md` (section 10) | 0122 | R-3a3 drafted, not authorised |
| MM.3b Hebrew date | **built 2026-11-25** (R-3b applied on the owner's authorisation), `check` green, e2e 9 of 9, Docker smokes pass | `mm-3b-status.md` (section 9) | 0120 | R-3b applied; R-3b2 (`labels`, the withheld shape) drafted, not authorised |
| MM.4b Western extra blocks | **built 2026-11-25** without fixed stars (R-4b E3a and E4a applied on the owner's authorisation; E3b and E4b struck, still drafted), `check` green but for one load-flaky timing test, e2e 13 of 13, Docker smokes pass | `mm-4b-status.md` (section 9) | 0121 | R-4b applied (E3a, E4a) |
| MM.4a Western timing | evidence done, round drafted | `mm-4a-status.md` | | R-4a |
| Owner review stop (contract 4.1) | after MM.4a is built | this file will be rewritten for it | | |
| MM.6, MM.5, MM.3c, MM.7 | not started; MM.6 waits for the owner's word after the review | | | |

## What the owner has to do next (in this order)
1. **Done 2026-11-25:** R-0 and R-3a were authorised by name and applied (this session, on the owner's say-so; `spec-edit-log.md`); the switch lives at `charts.<group>.enabled`; MM.3a is built. **Decide next:** R-3a2 (the `labels` key, one edit, does not block anything); the redaction over-reach of a Long Count under `pseudonymize` (`mm-3a-status.md` section 9); the zh names in `WORDING-REVIEW.md`; whether MM.3b is next (its round R-3b needs the owner's authorisation by name first, and its questions below).
2. The other slices' questions are numbered with a recommended default each in their own status file and in their round's "Owner questions that change this text" table. They do not block MM.3a. In the order they will be needed:
   - **R-3b**: the new code `SUNSET_UNAVAILABLE` (the contract said existing codes only; Q2), sunset versus nightfall (Q1), the angel dating (Q6: **no source states either convention**; the round words it as "the pack declares" and defaults the option to `none`; option (A) drops it entirely), the upper date bound (Q4).
   - **R-4a**: the new codes `TARGET_REQUIRED` (named by the contract) and `RETURN_NOT_FOUND` (Q10), which pass a planetary return takes (Q1), what a typed year means (Q2).
   - **R-4b**: `sefstars.txt` has no licence line and its third-party inputs are UNCLEAR, so the star part is a **separate edit (E3b, E4b) that can be struck alone**; also an optional star function on `EphemerisBackend` (a contract 2.3 interface question, Q2). Lots: only Fortune (two schools) and Spirit are sourced. Pattern thresholds are NOT CONFIRMED against a textbook.

## Apply order
The rounds chain: **R-0, R-3a, R-3b, R-4a, R-4b** (R-3b and R-4a anchor on lines the earlier round inserts; SPEC sections 12.9, 12.10, 12.11). Each was validated on a copy in that order: every `old` string and anchor unique, `validate_spec_blocks.py` 0 problems, P2 word scan 0 hits.

**To re-validate after the owner's answers change a round** (the edits are parsed from `mm-spec-proposal.md`, so what is checked is what the owner reads; R-0 and R-3a are applied and skipped by default, `MM_ROUNDS_APPLIED` changes that):
`MM_ROUNDS_WORK=/tmp/mm-rounds MM_ROUNDS_PYTHON=<a python with pyyaml and jsonschema> python3 -I docs/handoffs/mm-apply-rounds.py R-4b` (the argument is the last round to apply; `SKIP=R-4b:E3b,R-4b:E4b` leaves edits out). It only reads the real SPEC.md and README.md.

## Choices made by the drafting, for the owner to check
- R-3b: sunset and angel dating limited to the years 1000 to 3000 (the Western span) while the date itself runs 1582-10-15 to 9999-12-31 (R-3b drafting choice 2).
- R-4a: `requires: ['birth']`; a profection shows the natal chart with the profected house; the shape of the `technique` block (R-4a drafting choices 2 to 4).
- R-4b: declination is computed in core from the tropical ecliptic coordinates of date and the mean obliquity, so `BodyResult` does not change; the option names `lot_set`, `sect_rule` and `star_set` are proposals.

## Corrections to the contract and the plan
The consolidators checked what the collectors claimed against the actual files and proposed exact old and new text for the ones that are real; they are in section "Contract corrections" of each status file. **None is applied** (the contract is an agent-owned file; the plan is the owner's reading). Claims by collectors that the files do not contain (a Ptolemy chapter citation, a Brady title, a translator name, a royal-star list, a Lilly attribution) were dropped as phantom.

## Not verified anywhere yet
MM.0, MM.3a, MM.3b and MM.4b are built. MM.4a is **evidence and a drafted round only**: no provider, pack, route or tab exists for them. Much of the evidence for 3a rests on Wikipedia as a pointer (facts only, no text copied) and on second-hand reads of Thompson, Tedlock and Lounsbury. The angel dating, the aspect pattern thresholds, the lots other than Fortune and Spirit, and every Western timing fixture except the USNO equinox and solstice times are not confirmed by a published value. Details and the lists of what could not be read are in each status file's "What was not verified". The helper scripts of the evidence step were scratchpad files; the fixture values are written into the status files.
