# MM proposal for SPEC.md and README.md: round R-0

Status: proposal for the owner, drafted 2026-11-24. **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched
(AGENT-RULES, "Files you must not damage"). Source plan: `docs/ideas/more-methods.md` section 9; the build contract is
`docs/handoffs/mm-contracts.md`. The name "MM" is the plan's working name (its question 16), not an owner decision.

How to use this file: every edit says **where** it goes and gives the **exact text**. Every "replace" has an `old` string that occurs
exactly once in the current file; every "insert" names the one line it follows. The edits are independent, so they can be applied in
any order. The last section shows that the set was applied to a **copy** of SPEC.md and README.md. The code fences use four backticks.
Paste only what is inside them.

## Rounds

The plan's edit list (E1 to E11) is split into rounds, because the text of a provider section (E3) and of a pack-file list (E4)
depends on what the slice's evidence step finds, and an edit that still has a hole in it is not an exact edit.

| Round | Edits | Drafted | Needed before |
|---|---|---|---|
| **R-0** | E1 (SPEC row, numbering note, README bullet), E8 (adapter list), E9 (the Settings switch) | **here, now** | MM.0 |
| R-3a, R-3b | E3 (a section for `mesoamerican`, then `hebrew`), E4 (their pack files and schools) | by the build session, after the slice's evidence step | MM.3a, MM.3b |
| R-4b, R-4a | E3 (amend 12.4 for the extra blocks; a section for `western-timing`), E4 | after the evidence step | MM.4b, MM.4a |
| R-6, R-5 | E3 (`human-design`; `vedic` and `kp`, one round per sub-slice that adds options), E4, E2 only if `requires` needs a value | after the evidence step | MM.6, MM.5 |
| R-3c | E2 (`requires` gains `'spelling'`), E3 (`numerology`, `gematria`), E4, **E5 (Appendix A.10 `spellings`)**, **E6 (10.5 name-derived rule)** | after the evidence step | MM.3c |
| R-7 | E2 (`'property'`), E3 (`feng-shui`), E4, **E5 (Appendix A.10 `property`)** | after the evidence step | MM.7 |

A later round is drafted by appending a section "Round R-x" to this file, in this same format (where, old, new, validated on a copy),
and is applied only after the owner authorises it. Rounds R-3c and R-7 change Appendix A.10, so until they are applied the build
cannot go green for the entity fields (`corepack pnpm schemas:check` compares `schemas/entity.v1.json` with SPEC Appendix A, ADR-0002).

## Round R-0

| Edit | Where | What |
|---|---|---|
| E1a | SPEC section 16 | A row for MM after the MRE row |
| E1b | SPEC section 16 | One sentence at the end of the numbering note |
| E1c | README, Roadmap | A bullet after the MRE bullet |
| E8 | SPEC 6.6 | The planned chart adapter ids, in the same words as the `rectification` sentence |
| E9a | SPEC 5.13 Settings row | The switch, in the `charts` clause |
| E9b | SPEC 12.8 "Choices" | One sentence on the switch |

Deviation from the plan, on purpose: `docs/ideas/more-methods.md` section 9 puts the switch under `methods.<id>.enabled`. The code already has one
Charts section with one group per system (12.8), and its merge, validation and form code is keyed by those groups, so the contract puts
the switch inside each group as `charts.<group>.enabled`. The wording below follows that. If the owner prefers a separate `methods` tree,
E9a and E9b change and the contract's section 5.3 changes with them.

### E1a. SPEC section 16: the MM row

**Where:** section 16, the table, directly after the line that starts `| **MRE Reverse engineer** |`.

**Insert** (one new table line):

````text
| **MM More methods** (planned, not built) | More chart systems on the entity page, each **off until switched on** in Settings and each a calculation with the 12.1 footer: the Mesoamerican calendars and the Hebrew date from the birth date, extra blocks and timing charts for the Western chart, Human Design facts, Vedic charts with KP, numerology and gematria from a spelling the person types, and Feng Shui. Nothing draws, picks or suggests, and no system produces a score, a verdict or advice. The plan is in `docs/ideas/more-methods.md` and the build contract in `docs/handoffs/mm-contracts.md` | Each new provider is off until switched on; every provider's output is a calculation with the 12.1 footer; nothing draws, picks or suggests; every egress passes the gates of 10.5; the golden fixtures of each slice pass |
````

### E1b. SPEC section 16: the numbering note

**Where:** section 16, the paragraph that starts `Numbering:`, its last sentence.

**Old:**

````text
were added; neither is started.
````

**New:**

````text
were added; neither is started. On 2026-11-24 MM (more methods) was added as a plan; nothing of it is built.
````

### E1c. README, Roadmap

**Where:** the Roadmap list, directly after the bullet that starts `- **MRE Reverse engineer:**`.

**Insert** (one new bullet):

````text
- **MM More methods:** planned, not built. More chart systems on the entity page, each off until you switch it on in Settings: the Mesoamerican calendars and the Hebrew date from the birth date, extra blocks and timing charts for the Western chart, Human Design facts, Vedic charts with KP, numerology and gematria from a spelling you type, and Feng Shui. Every one is a calculation; none draws, scores or advises. The plan is in `docs/ideas/more-methods.md`.
````

### E8. SPEC 6.6: the planned chart adapters

**Where:** 6.6, the first paragraph.

**Old:**

````text
A further adapter, `rectification` (birth-time rectification, milestone MRE in §16), is planned and not built yet; its input kind is `questionnaire`.
````

**New:**

````text
A further adapter, `rectification` (birth-time rectification, milestone MRE in §16), is planned and not built yet; its input kind is `questionnaire`. Further chart adapters are planned and not built yet (milestone MM in §16): `mesoamerican`, `hebrew`, `human-design`, `vedic`, `kp`, `numerology`, `gematria` and `feng-shui`. Each is added to this list when it ships.
````

### E9a. SPEC 5.13: the Settings row

**Where:** 5.13, the `Settings` row.

**Old:**

````text
chart choices (`charts`, §12.8), Beginner mode
````

**New:**

````text
chart choices (`charts`, §12.8; each chart system added by milestone MM has a group there with an `enabled` switch, default off), Beginner mode
````

### E9b. SPEC 12.8: the switch

**Where:** 12.8, the "Choices" paragraph, the first sentence.

**Old:**

````text
(紫微斗数, 八字, Western chart; settings group `charts`, §5.13).
````

**New:**

````text
(紫微斗数, 八字, Western chart; settings group `charts`, §5.13). A system added later (milestone MM, §16) adds one group with an `enabled` switch that is off by default; while it is off the system is not computed, shown, bundled, exported or returned over MCP, and its options are hidden. The three systems above have no switch.
````

## What each round's authorisation must say

The owner authorises a round by naming it and its edits, as decision 29 did for M8. For R-0, for example: "Round R-0 of docs/handoffs/mm-spec-proposal.md: E1a, E1b, E1c, E8, E9a, E9b, applied exactly as drafted."
Whoever applies it logs it in `docs/handoffs/spec-edit-log.md` and changes nothing else in SPEC.md or README.md. The build session never applies a
round on its own and never adds the decision line to `docs/AGENT-RULES.md` (that file is the owner's and the orchestrator's).

## Validation

On 2026-11-24 the six edits above were applied, by a throw-away script, to copies of the then-current SPEC.md and README.md (the originals were not
touched). Each `old` string occurred exactly once (E1b, E8, E9a, E9b) and each insertion anchor matched exactly one line (E1a, E1c). The diff of the copies
shows six changed or added lines and nothing else (SPEC.md lines 334, 522, 2631, 2864 changed and one table line added; README.md one bullet added). Not run:
`validate_spec_blocks.py` (the system Python lacks pyyaml, as `spec-edit-log.md` records) and `schemas:check`; the edits touch prose and one table row, no fenced block and no Appendix A.
Whoever applies the round repeats the check on the real files.
