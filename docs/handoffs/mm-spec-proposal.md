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
| **R-0** | E1 (SPEC row, numbering note, README bullet), E8 (adapter list), E9 (the Settings switch) | **applied 2026-11-25** on the owner's authorisation (`spec-edit-log.md`) | MM.0 |
| **R-3a** | E3 (a section for `mesoamerican`), E4a (its pack files and schools), E4b (the 12.8 error list gains `OPTION_INVALID`) | **applied 2026-11-25** on the owner's authorisation (`spec-edit-log.md`) | MM.3a |
| **R-3a2** | E3 (one amendment of the 12.9 payload: the `labels` key the build needed) | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`) | MM.3a (did not block it) |
| **R-3b2** | E3 (one amendment of the 12.10 payload: the `labels` key, and the `place_withheld` shape of `date` and `omer`) | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`) | MM.3b (did not block it) |
| **R-3a3** | E3a, E3b (the Tzolk'in glyph sets: the `glyph_set` display option and one bullet in 12.9) | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`) | MM.3a glyph feature (did not block it) |
| **R-3b** | E3 (a section for `hebrew`), E4 (its pack files and schools); names the new code `SUNSET_UNAVAILABLE` | **drafted 2026-11-24, below** | MM.3b |
| **R-4b** | E3a (12.4: lots, aspect patterns, declination parallels), E3b (12.4: fixed stars), E4a (pack files `lots.yaml`, `patterns.yaml`), E4b (`fixed-stars.yaml`); E3b and E4b can be struck together; no new code | **E3a, E4a applied 2026-11-25; E3b, E4b applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`) | MM.4b |
| **R-4a2** | E3 (one amendment of the 12.11 payload: the two names in `labels` that the build needed) | **drafted 2026-11-26, at the end of this file; not authorised** | MM.4a (does not block it) |
| **R-4b2** | E5 (one sentence in the 12.8 "Ephemeris" bullet: the server ships the Swiss star file `sefstars.txt`) | **drafted 2026-11-26, at the end of this file; not authorised** | MM.4b fixed stars (the code ships the file; this is the SPEC text for it) |
| **R-4a** | E3 (a section for `western-timing`), E4 (`rulerships.yaml` and `year-lengths.yaml` in the existing Western pack); names the new codes `TARGET_REQUIRED` and `RETURN_NOT_FOUND` | **drafted 2026-11-24, below** | MM.4a |
| **R-6** | E3 (a section 12.12 for `human-design`), E4 (its pack files and schools in 12.8); no E2 (`requires: ['birth']` exists), no new code | **drafted 2026-11-26, at the end of this file; not authorised.** The licence stop (owner question 1 of `mm-6-status.md`) is separate and comes first | MM.6 |
| R-6, R-5 | R-6: drafted, see the row above. R-5: E3 (`vedic` and `kp`, one round per sub-slice that adds options), E4, E2 only if `requires` needs a value | R-6 drafted; R-5 after its evidence step | MM.6, MM.5 |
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

## Round R-3a

Status: proposal for the owner, drafted 2026-11-24 from `docs/handoffs/mm-3a-status.md` (the MM.3a evidence step). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
Apply it after R-0 (the section says "off until switched on" in the words of R-0's E9a and E9b) and before R-3b and R-4a, whose anchors are lines of the text this round inserts.
Claims are limited to what the status file marks CONFIRMED. A correlation or alignment row is named by its number or id and the SPEC says nothing about what it rests on (each row has a `source` note in the pack); the group naming of Q3 and the year-bearer default of Q2 are worded as what the provider computes.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12, after 12.8 | A new section 12.9 for `mesoamerican` |
| E4a | SPEC 12.8 | A bullet after "Chart-data packs": the files and schools of `mesoamerican-default` |
| E4b | SPEC 12.8 | The error list gains `OPTION_INVALID` and a pointer to the codes of the MM sections. A documentation sync that may be struck alone |
| E8 | SPEC 6.6 | None: R-0's E8 already lists `mesoamerican` as a planned adapter; the plan says each is added when it ships |

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-3a-status.md` section 5. The text below is drafted on the status file's recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | Aztec alignment default | E3 options and schools bullets (the default row id); E4a none |
| 2 | Year-bearer set default | E3 options, schools and payload (`year_bearer` offset of the default); E4a none |
| 3 | Naming a thirteen-day group for Maya dates | E3 payload bullet (`thirteen_day_group` keys and the clause on how a group is named) |
| 4 | Labels for the constants | E3 schools bullet and E4a: the ids `thompson-584285` and `martin-skidmore-584286` carry people's names; "number only" renames them (for example `c584285`) |
| 5 | Key spelling of day signs | No SPEC text (the keys live in the pack, not here) |
| 6 | A name for G9 | No SPEC text; the "no name is stored for any lord" clauses of E3 and E4a hold only under the recommended "no name" |
| 7 | Upper date bound | E3 input bullet and the fixtures bullet (2400-12-31 becomes 2100-12-31 or 4772-10-12) |
| 8 | Licence handling | No SPEC text (12.8 holds no licence line) |
| 9 | Third constant 584286, and where the rows live | E3 options and schools bullets, E4a (the `584286` row, the `martin-skidmore-584286` school, and "rows in `schools.yaml`") |
| 10 | K'iche' names as a column | E3 options bullet (the sentence on the display option for the K'iche' names) and E4a (`day-signs.yaml` clause "and a K'iche' name column") |
| 11 | Long Count after 13.0.0.0.0, and Haab display | E3 payload bullet (`long_count` "a linear count" clause; `haab` "counted from 0") |
| 12 | Aztec year and Aztec nine lords | None while "out of 3a"; "add" would add keys to the E3 payload and a table to E4a |

### Drafting choices (no numbered question; the owner may strike any)

1. The section is numbered **12.9** and goes after 12.8, so no existing section number or cross-reference changes. R-3b and R-4a continue as 12.10 and 12.11.
2. The 12.8 pack text is a **new** bullet (E4a) and the existing "Chart-data packs" bullet is not edited, so a later round that amends that bullet cannot collide with this one.
3. Prompt variables are named by payload key (`{{mesoamerican.long_count}}` and so on): the contract (5.1) fixes "one per payload section plus `footer`", and the template parser accepts underscores in a segment (`SEGMENT` in `packages/core/src/prompts/template.ts:39`).
4. `library` is described as empty: the status file's algorithm is integer arithmetic and uses no library.
5. School, row and set ids are copied exactly from the draft pack in the status file (section 3).
6. E4b exists because the SPEC list in 12.8 omits `OPTION_INVALID`, which `ChartErrorCode` already has and which this section uses. It is a documentation sync, not a change of behaviour.
7. The `id` comment in the 12.1 interface (a list of provider ids inside a code block) is not edited; it is a comment, and R-0's E8 already carries the planned ids.
8. The K'iche' display option (Q10) is named in the options bullet without a key: the status file says only "one display option", so its key, and whether it enters the `options` of the payload, are left to the ADR.

### E3. SPEC section 12: the Mesoamerican provider

**Where:** section 12, directly after the line that starts `- **Privacy.** Charts leave only through the gate of §10.5.` (the last bullet of 12.8; the blank line and the `---` after it stay).

**Insert** (a blank line, then this section):

````text
### 12.9 Mesoamerican calendar provider (`mesoamerican`, v1)

- Output: the Mesoamerican calendar facts of the birth date: the Long Count, the Tzolk'in (the 260-day count), the Haab (the 365-day count), their Calendar Round, the thirteen-day group, the Lord of the Night, the year bearer and the Aztec day. A day is named and nothing says what it means (P2). The 260-day count is still kept today by K'iche' daykeepers in highland Guatemala: the tab is a calendar calculation and says so, and the method's Background (§6.10) gives respectful references.
- Switch and applicability: off until switched on, `charts.mesoamerican.enabled` (§5.13, §12.8); while it is off the provider is not computed, shown, bundled, exported or returned over MCP. It applies to entities only. `requires: ['birth']`; no time of day, gender or place is read, so a birth with any `time_known` is computed and a person with no birth gets `BIRTH_REQUIRED`.
- Input: the civil date of `birth.datetime` read in `birth.tz`. One civil day (midnight to midnight) gives one day count; that is a convention, and the render says "a calendar day". Supported dates: 1582-10-15 to 2400-12-31; a date outside them is refused with `DATE_OUT_OF_RANGE` (there is no Julian-calendar handling and no guess).
- Options (recorded in the snapshot, chosen in Settings, §12.8): `correlation`, an integer that must be the `jdn` of a row of the pack (the built-in rows are `584283`, the default, `584285` and `584286`; any other value is `OPTION_INVALID`); `aztec_alignment`, a row id (`caso`, the default, `caso-1519` and `follows-tzolkin`); and `school`. The year-bearer set (`ik-set`, the default, `akbal-set` and `kan-set`) is a convention of the school and not an option. A display option chooses whether the K'iche' name of a day sign is shown beside the Maya name; its key is fixed in the ADR. A row is named by its number or id and has a `source` note in the pack; this section says nothing about what a row rests on.
- Schools: `default` (`584283`, `caso` and `ik-set`), `thompson-584285`, `martin-skidmore-584286`, `akbal-set` and `kan-set`. A school names one correlation row, one Aztec alignment row, one year-bearer set and the three tables; a value the person set wins over the school (§12.8).
- Payload (keys in this order; names are pack keys, and display names come from the pack and the active locale): `long_count` (`baktun`, `katun`, `tun`, `winal`, `kin`; a linear count, so the baktun is 13 and goes on counting after 13.0.0.0.0), `tzolkin` (`number` 1 to 13, `sign`), `haab` (`day` counted from 0, `month`), `calendar_round` (`tzolkin` and `haab` again, for the render), `thirteen_day_group` (`index` 1 to 20, `first_sign`, `day` 1 to 13: a group is named by its number and the sign it begins with, because no Maya name for it is stored), `lord_of_night` (`g`, 1 to 9, the designation G1 to G9; no name is stored for any lord), `year_bearer` (`offset` 0, 1 or 2 of the set, `number`, `sign`: the Tzolk'in day of the latest day on or before the birth whose Haab position is the offset), `aztec` (`number`, `sign`, `group` with `index` and `first_sign`, and `alignment`, the row id), then `library` (empty: no library is used), `options` and `pack` (`{ id@version, hash, school }`).
- Renderer: Markdown with one section for each payload key from `long_count` to `aztec`, ending with the 12.1 footer, `Computed by mesoamerican v1. This is a calculation, not an interpretation.` The sections are also prompt variables, `{{mesoamerican.<key>}}` for each of those eight keys, and `{{mesoamerican.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Egress (§10.5): the Long Count, the Tzolk'in and Haab pair and the Aztec day each give back the exact date of birth, so **every part of the payload is birth data** and leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. No part depends on the birth place, since none is read, so the place gate has nothing to withhold here.
- Errors (§12.8): `BIRTH_REQUIRED`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN` and `CHART_DATA_INVALID`; no other code, since no time, gender, place or ephemeris is read. A chart that cannot be computed is a typed state, never a guess.
- **Mesoamerican fixtures.** 2012-12-21 is Long Count 13.0.0.0.0 and Calendar Round 4 Ajaw 3 K'ank'in under `584283` (Smithsonian NMAI, *The Maya Calendar System*). Published day counts of the Long Count test the internal functions at the level of the day number. Every other civil-date fixture is computed on two independent paths and is not a published value; the test says so.
````

### E4a. SPEC 12.8: the pack files and schools

**Where:** 12.8, directly after the line that starts `- **Chart-data packs** are YAML`.

**Insert** (one new bullet line):

````text
- **MM chart-data packs: Mesoamerican (§12.9).** `mesoamerican-default` (adapter `mesoamerican`): `day-signs.yaml` (the twenty day signs in Maya and Nahuatl names, each with a glyph key, and a K'iche' name column), `haab-months.yaml` (the eighteen periods of 20 days and the 5-day Wayeb), `lords.yaml` (the designations G1 to G9; no name is stored for any lord) and `schools.yaml` (the `correlations` rows with their day number `jdn`, the `aztec_alignments` rows with their anchor day, the `year_bearers` rows, and the schools `default`, `thompson-584285`, `martin-skidmore-584286`, `akbal-set` and `kan-set`). Names and conventions only: the cycle rules stay in code, meanings go to the guide packs (§6.10), and every table and row has a `source` note. A school names all six references it needs (day signs, Haab periods, lords, correlation, Aztec alignment, year-bearer set); a school that names a table or row the pack lacks, and a correlation `jdn` outside 300000 to 1000000, are refused as `CHART_DATA_INVALID`. An Aztec alignment row stores its anchor as a day number, so the code needs no Julian-calendar arithmetic.
````

### E4b. SPEC 12.8: the error list

**Where:** 12.8, the bullet "Supported dates and errors", the end of its last sentence.

**Old:**

````text
`SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`, `EPHEMERIS_UNAVAILABLE`.
````

**New:**

````text
`SCHOOL_UNKNOWN`, `OPTION_INVALID` (a value that is not one of an option's choices), `CHART_DATA_INVALID`, `EPHEMERIS_UNAVAILABLE`, and, for the chart systems of milestone MM (§16), the codes named in their sections (§12.9 onward).
````

### Validated on a copy

On 2026-11-24, R-0 (six edits) and then E3, E4a and E4b were applied, by a `python -I` script that reads the edit text out of this file, to copies of the then-current SPEC.md and README.md in a new scratchpad directory
(`.../scratchpad/mm-rounds/cum-r3a/`, script `.../mm-rounds/apply_rounds.py`). The originals were not touched (`git status` shows no change to SPEC.md, README.md or `schemas/`).
- Each `old` string occurred exactly once (E4b; R-0's E1b, E8, E9a, E9b) and each anchor matched exactly one line (`- **Privacy.** Charts leave only through the gate of §10.5.`, `- **Chart-data packs** are YAML`, and R-0's two). The check was repeated on the finished copy: every anchor still one line, every inserted or new text once.
- Diff against the originals: SPEC.md 5 lines changed (R-0 four, E4b one) and 15 lines added (R-0's row, the section with its blank line, the E4a bullet); README.md one line added. Nothing else differs.
- `python -I validate_spec_blocks.py` in a throw-away venv (pyyaml, jsonschema, referencing) in the scratchpad: the untouched copy exits 0 with `problems: 0`; the copy with R-0 and R-3a exits 0 with `problems: 0`, with the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown) and the same typed documents. Not run: `schemas:check` (no Appendix A text is touched).
- A word scan of the inserted text with the English list of the P2 lint (`packages/core/src/guides/p2-words.ts`: second person, predictive modals, value words): 0 hits. The scan is a heuristic; the lint proper reads guide packs.

### Authorisation

R-3b and R-4a anchor on lines of this round's text, so the rounds are applied in the order R-0, R-3a, R-3b, R-4a. The owner can paste:

"Round R-3a of docs/handoffs/mm-spec-proposal.md: E3, E4a, E4b, applied exactly as drafted."

## Round R-3b

Status: proposal for the owner, drafted 2026-11-24 from `docs/handoffs/mm-3b-status.md` (the MM.3b evidence step). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
Apply it after R-0 and R-3a: E3 is inserted after the last line of the section R-3a adds, and E4 after the bullet R-3a adds. R-4a anchors on lines of this round's text.
Claims are limited to what the status file marks CONFIRMED. The calendar arithmetic, the omer rule and the derivation of the 72 roots are CONFIRMED there; **no dating rule for a birth is** (status 2.3), so the angel convention is worded as "the pack declares", by id, with what it needs and what it answers, and with no arithmetic.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12, after 12.9 | A new section 12.10 for `hebrew` |
| E4 | SPEC 12.8 | A bullet after R-3a's: the files and schools of `hebrew-default` |
| E8 | SPEC 6.6 | None: R-0's E8 already lists `hebrew` as a planned adapter |

**New code, flagged:** the section names `SUNSET_UNAVAILABLE` (status Q2 (a), the recommended answer). The contract said "existing codes only"; a new code needs `ChartErrorCode`, `ChartReason`, `REASON`, the web strings and a typed-state test. 12.8's list points to "the codes named in their sections" (R-3a's E4b), so no other edit names it. If the owner answers Q2 (b) or (c) the code and its clauses go.

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-3b-status.md` section 6. The text below is drafted on the recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | What starts the Hebrew day for `sunset` | E3 options and `sunset` bullets: (b) adds a `nightfall` value with a stated angle and a threshold-crossing rule; (c) replaces `sunset` by `nightfall`; the polar clause changes with it |
| 2 | A day with no sunset | E3 `sunset` bullet and errors: (a) the new `SUNSET_UNAVAILABLE` as drafted; (b) `OPTION_INVALID` with a plain message and no new code; (c) a fallback to `midnight`, and then the payload must also record which rule began the day (a new key in the payload bullet) |
| 3 | An `approximate` time with `sunset` | E3 `sunset` bullet, the clause "an `approximate` time is computed and flagged" (b: it is refused with `BIRTH_TIME_UNKNOWN`) |
| 4 | Upper date bound | E3 input bullet (9999-12-31; or 2200-12-31) |
| 5 | Lower date bound | E3 input bullet (1582-10-15; or 1583-01-01) |
| 6 | Angel dating | E3: (A) names only drops `angel_dating`, the `quinaries` school, the `angel` rules and its payload clauses, and keeps `angel` as `null` or drops the key; (B) as drafted; (C) as A until a legible source is read; (D) not recommended. E4: the school list |
| 7 | Latin spellings of the 72 names | E3 "72 names" bullet ("the Latin spelling is that of Agrippa's table"); (b) adds an option `angel_names` (`agrippa`, `reuchlin`) to the options bullet; E4 (`angels.yaml` columns) |
| 8 | Omer schools | E3 omer bullet: (b) adds Karaite and Samaritan readings as schools (no neutral source was found for the Sunday rule) |
| 9 | Pack licence | No SPEC text (12.8 holds no licence line) |
| 10 | Tab and zh-CN names | No SPEC text (WORDING-REVIEW) |

### Drafting choices (no numbered question; the owner may strike any)

1. **Own arithmetic, not `Intl`.** The status file (2.1, section 5) and contract 6.2 put the calendar in the provider and use `Intl` as a test oracle only; the plan took `Intl` first. The SPEC states the contract's choice. Striking the calendar bullet's first sentence returns the choice to the plan.
2. **Sunset and angel dating limited to 1000 to 3000.** The status file says the `sunset` path is "not verified outside the ephemeris range (Western uses 1000 to 3000)" and proposes no limit. This round states the Western span for the two parts that read the sky, so that no unverified result is promised. Strike the last sentence of the input bullet if the builder verifies a wider range.
3. **`library`** is described from the status file's payload correction (section 7): the ephemeris backend and its version when an angel was dated, and `astronomy-engine`, which the sun kernel uses, for `sunset`.
4. **The sunset window** (the first sunset after the Sun's upper transit of the civil day) is the status file's rule (section 3), stated in one clause so that the high-latitude cases are defined.
5. **A birth with no known time still gets an angel** when the convention names one angel for the whole civil day (status Q6 (B)); otherwise `reason: 'time_needed'`.
6. `requires: ['birth']`, the place read only for `sunset`: contract 6.2 and the status file's correction of it; `requires` has no runtime reader, so the real checks are in the section's text.
7. Section number **12.10**, and the 12.8 bullet is a new one, as in R-3a.

### E3. SPEC section 12: the Hebrew date provider

**Where:** section 12, directly after the line that starts `- **Mesoamerican fixtures.**` (the last bullet of 12.9, added by R-3a; the blank line and the `---` after it stay).

**Insert** (a blank line, then this section):

````text
### 12.10 Hebrew date provider (`hebrew`, v1)

- Output: the Hebrew calendar date of the birth (year, month, day and whether the year is a leap year), the day of the omer count when the date falls inside it, and, when the person chooses a dating convention, one of the 72 three-letter names. Names and numbers only: nothing says what a date, an omer day or a name means (P2).
- Switch and applicability: off until switched on, `charts.hebrew.enabled` (§5.13, §12.8); while it is off the provider is not computed, shown, bundled, exported or returned over MCP. It applies to entities only. `requires: ['birth']`; a place is read only for `day_begins: sunset`. A person with no birth gets `BIRTH_REQUIRED`.
- Calendar: the provider's own arithmetic of the calendar (the molad, the four postponements and the six year lengths of 353, 354, 355, 383, 384 and 385 days; a year is a leap year when (7 y + 1) mod 19 is below 7), not the platform's `Intl` and no library, so the result does not depend on an engine's ICU data (P3). A test compares it with the Hebrew calendar of `Intl` on every civil day of the supported range. The month key is the year's own: `adar` only in a common year of 12 months, `adar-i` and `adar-ii` only in a leap year of 13.
- Input: the civil date of `birth.datetime` read in `birth.tz`. Supported dates: 1582-10-15 to 9999-12-31; a date outside them is refused with `DATE_OUT_OF_RANGE`. `sunset` and an angel dating read the sky, so for them the supported dates are those of the Western sky (§12.4), the years 1000 to 3000.
- Options (recorded in the snapshot, chosen in Settings, §12.8): `day_begins` (`midnight`, the default, or `sunset`), `angel_dating` (`none`, the default, or `quinaries`) and `school`; any other value is `OPTION_INVALID`.
- `midnight`: the Hebrew date of the civil date of the birth, whatever the time of day; no time and no place is read.
- `sunset`: the date advances at sunset at the birth place, the Sun's upper limb at the horizon with refraction. The sunset that ends a civil day is the first one after the Sun's upper transit of that day; the date of an instant is that of its civil day, advanced by one day from that sunset (an instant at the sunset counts as after it), and, where the previous day's sunset falls after local midnight, taken back by one day before it. It needs `time_known` `exact` or `approximate` (an `approximate` time is computed and flagged), else `BIRTH_TIME_UNKNOWN`, and the latitude and the longitude of the birth place, else `LONGITUDE_REQUIRED`. A day with no sunset, or whose neighbour has none (polar day or night), is `SUNSET_UNAVAILABLE`, new in this section, and is never replaced by the `midnight` date. Nightfall (tzeit) is not offered.
- `angel_dating`: `none` gives `angel: null`. Any other value names one of the 72 names for the birth by a convention that the pack declares by id (the built-in pack declares one, `quinaries`) and labels as the pack's own reading; this section states no rule for it. A convention needs the Sun's position at the instant of birth, so it reads the ephemeris (§12.4) and a time of birth. Where the convention gives one and the same name for the whole civil day, a birth with an unknown time is named; otherwise `angel` is `{ index: null, key: null, reason: 'time_needed' }`, never a guess.
- Schools: `default` (`day_begins: midnight`, `angel_dating: none`) and `quinaries` (`day_begins: midnight`, `angel_dating: quinaries`). A value the person set wins over the school (§12.8).
- Payload (keys in this order): `date` (`year`, the Hebrew year number; `month`, the month key; `day`, 1 to 30; `leap`), `omer` (the day 1 to 49, or `null`), `angel` (`null`; or `{ index, key }`, the index 1 to 72 and the pack key of the row; or the `time_needed` answer above), `library` (the versions of the libraries used: none for `midnight`, `astronomy-engine` for `sunset`, and, when an angel was dated, the ephemeris backend and its version), `options` and `pack` (`{ id@version, hash, school }`).
- Omer: `omer` is the day of the count read from the Hebrew date: 16 Nisan is day 1 and 5 Sivan is day 49; every other date is `null`. With `sunset` it advances at sunset with the date. The render adds the day's pairing from the pack as a name (the inner sefirah *she-be* the outer one), with no gloss.
- The 72 names: each is a three-letter root with an ending (`יה` or `אל`). The roots are derived from Exodus 14:19-21 (letter n of the first verse, letter n of the second counted from the end, letter n of the third, final letters read as medial) as Agrippa describes in *Three Books of Occult Philosophy* III.25. The index is the identity: three roots occur twice (1 and 49, 11 and 17, 14 and 55), so no key is made from a Hebrew name. The Latin spelling is that of Agrippa's table.
- Renderer: Markdown with one section for each of `date`, `omer` and `angel`, ending with the 12.1 footer, `Computed by hebrew v1. This is a calculation, not an interpretation.` The sections are also prompt variables, `{{hebrew.date}}`, `{{hebrew.omer}}`, `{{hebrew.angel}}` and `{{hebrew.footer}}`, missing with the reason shown when the chart gate refuses.
- Egress (§10.5): a Hebrew date gives back the exact date of birth, so **every part is birth data** and leaves only through the chart gate (profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`) at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. With `sunset`, `date` and `omer` also depend on the birth place (the same birth gives another date at another latitude), so they also pass the place gate (profile `none`, or `keep_locations` on); without it they are omitted and the chart says so, never replaced by the `midnight` date. With `midnight` no part depends on the place. `angel` depends on the instant and not on the place: the chart gate only.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `LONGITUDE_REQUIRED`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` and, new in this section, `SUNSET_UNAVAILABLE`. A chart that cannot be computed is a typed state, never a guess.
- **Hebrew fixtures.** 2026-11-18 is 8 Kislev 5787 (a leap year of 385 days); 2024-02-29 is 20 Adar I 5784 and 2024-03-11 is 1 Adar II 5784; 2026-04-03 is 16 Nisan 5786 (omer day 1) and 2026-05-21 is 5 Sivan 5786 (omer day 49); 2027-04-23 is 16 Nisan 5787 (omer day 1 in a leap year). They were read from a public Hebrew calendar converter on 2026-11-24. The `sunset` fixtures are computed and not published; the test says so.
````

### E4. SPEC 12.8: the pack files and schools

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: Mesoamerican (§12.9).**` (the bullet R-3a adds).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: Hebrew (§12.10).** `hebrew-default` (adapter `hebrew`): `months.yaml` (the fourteen month keys with their English and Hebrew names, and the order of the months of a `common` and of a `leap` year; the month lengths are the calendar's rule and stay in code), `omer.yaml` (the first day of the count, the seven sefirot names and the 7 by 7 table of pairings), `angels.yaml` (72 rows in order, each with its three-letter root, its ending and its Latin spelling) and `schools.yaml` (`default` and `quinaries`, each naming the three tables and fixing `day_begins` and `angel_dating`). Names only, each table with a `source` note. The loader refuses an `angels.yaml` that is not 72 rows with row n at position n and Hebrew letters only, and an `omer.yaml` table that is not 7 rows of 7; a test recomputes every root from the three verses.
````

### Validated on a copy

On 2026-11-24, R-0, R-3a and then E3 and E4 of this round were applied in order, by the same `python -I` script, to fresh copies of the then-current SPEC.md and README.md (`.../scratchpad/mm-rounds/cum-r3b/`). The originals were not touched.
- Each anchor matched exactly one line at the moment it was applied (`- **Mesoamerican fixtures.**`, which only R-3a creates, and `- **MM chart-data packs: Mesoamerican (§12.9).**`, likewise), and again on the finished copy; every inserted text occurs once. All earlier `old` strings still occurred once when their edit was applied.
- Diff against the originals: SPEC.md 5 lines changed and 35 lines added (this round adds 20: the section with its blank line, 19 lines, and the E4 bullet); README.md one line added. Nothing else differs.
- `python -I validate_spec_blocks.py` (throw-away venv in the scratchpad): the untouched copy and the copy with R-0, R-3a and R-3b both exit 0 with `problems: 0`, with the same fenced blocks and typed documents as before. The English P2 word list: 0 hits in the inserted text. Not run: `schemas:check` (no Appendix A text is touched).

### Authorisation

E3 and E4 anchor on lines that R-3a inserts, so R-3a must be applied before R-3b, and R-3b before R-4a. The owner can paste:

"Round R-3b of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted."

## Round R-4a

Status: proposal for the owner, drafted 2026-11-24 from `docs/handoffs/mm-4a-status.md` (the MM.4a evidence step). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
Apply it after R-0, R-3a and R-3b: E3 is inserted after the last line of the section R-3b adds, and E4 after the bullet R-3b adds.
`western-timing` is an on-demand **view**: it is not one of the entity chart providers, it is never stored, and in this version it is never in a bundle, a prompt variable, a copy, an export, MCP or the mirror (contract 6.4). Claims are limited to what the status file marks CONFIRMED: the definition of a solar return, a day for a year, the Naibod rate, one sign a year and the traditional rulers; the profection start (the Ascendant), the birthday change and the domicile lord rest on a secondary source only, so they are worded as what the provider computes.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12, after 12.10 | A new section 12.11 for `western-timing` |
| E4 | SPEC 12.8 | A bullet after R-3b's: `rulerships.yaml` and `year-lengths.yaml` in the existing `western-astrology` pack |
| E8 | SPEC 6.6 | None: `western-timing` is a view, not an adapter, and the pack gains files, not a folder |

**New codes, flagged:** the section names `TARGET_REQUIRED` (named new by contract 6.4) and `RETURN_NOT_FOUND` (status Q10, the recommended answer). Each needs `ChartErrorCode`, `ChartReason`, `REASON`, the web strings and a typed-state test. 12.8's list points to "the codes named in their sections" (R-3a's E4b), so no other edit names them.

**R-4b.** This round does not touch the Western parenthetical of the "Chart-data packs" bullet (`aspects.yaml`, `orbs.yaml`, `bodies.yaml`) or section 12.4. R-4b is drafted below and is applied after this round: its E4a anchors on the bullet that this round's E4 adds, and the cumulative copy check of R-4b covers this round.

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-4a-status.md` section 6. The text below is drafted on the recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | Which pass counts for a planetary return; Mercury and Venus | E3 techniques bullet and payload (`passes`): (b) "the first pass of the year" or (c) "first to last" drop the nearest-pass rule and `passes`, and the techniques bullet loses the clause on typing the number of another listed crossing; a refusal of Mercury and Venus changes the list of bodies in the input bullet |
| 2 | What "return of year Y" means | E3 input bullet (a typed year stands for the birthday of that year) and the techniques bullet (the crossing nearest the target; the Moon needs a date); (b) "inside calendar year Y" changes both |
| 3 | Return place default | E3 input bullet (the birth place; a place may be typed) |
| 4 | Progression year length default, and where the rows live | E3 options bullet (`tropical` default, `julian` second); E4 (`year-lengths.yaml`; as code constants it goes, and the options bullet says "a row of the pack" no longer) |
| 5 | `solar_arc` default | E3 options bullet (`true` default; or `naibod`) |
| 6 | Source for the modern rulers | E3 options bullet (`modern`) and E4 (the `modern` set); "leave it out" removes both mentions |
| 7 | Swiss Ephemeris in `compute` | No SPEC text (confirm and close) |
| 8 | Commercial sites and a transcript as pointers | No SPEC text (it limits sources of fixtures, not behaviour) |
| 9 | Ptolemy chapter citation | No SPEC text (citations go to the ADR and `ATTRIBUTION.md`) |
| 10 | A code for "no crossing in the searched span" | E3 errors bullet: (b) reuse `DATE_OUT_OF_RANGE` or (c) an empty `passes` list inside an ok result remove `RETURN_NOT_FOUND` |

### Drafting choices (no numbered question; the owner may strike any)

1. **Section 12.11 and the new 12.8 bullet**, as in R-3a and R-3b; R-4b stays independent (above).
2. **`requires: ['birth']`.** Contract 6.4 does not state `requires`; the code's Western provider has `['datetime']`; `requires` has no runtime reader, and a birth is what the view needs.
3. **The shape of `technique`.** The contract names four members (technique, target, the computed instant, the options) and the status file names `passes` (Q1). The keys `arc` and `profection`, the sub-keys of `profection`, the position of the block after the Western keys, and `instant` being `null` for a solar arc and a profection are this round's proposal; the contract leaves the shape to the ADR (6.4).
4. **What a solar arc and a profection show.** A solar arc is the natal longitudes moved by the arc (status ADR table: "positions are natal plus the arc"). The profection shows the natal chart with the profected house; the status file does not say, and this is the reading that needs no moment.
5. **The chart reads the options of the `western` group** (house system, zodiac, node, orb preset): contract 6.4 says "the usual Western payload shape", which this round takes to include its options.
6. **An `approximate` time is computed and flagged**, as Western does: the status file's decision for the ADR; the contract says "an exact birth".
7. **A typed year stands for the birthday of that year in the birth zone**, for every technique (Q2 (a) for returns; the profection fixtures of the status file are worked this way). A 29 February birthday and a target before the birth are left to the ADR; no source was read.
8. **Every technique needs a place**, because each gives houses or angles (the status file's error column); there is no chart without houses here, unlike 12.4.
9. **No schools:** the three options are presets of the pack, as the orb presets are (status 4).
10. **Settings group `western_timing`:** contract section 4.

### E3. SPEC section 12: the Western timing view

**Where:** section 12, directly after the line that starts `- **Hebrew fixtures.**` (the last bullet of 12.10, added by R-3b; the blank line and the `---` after it stay).

**Insert** (a blank line, then this section):

````text
### 12.11 Western timing view (`western-timing`, v1)

- Output: one timing technique for a natal entity, as a chart: the Western chart of §12.4 (planets, signs, aspects, houses and angles) for a moment that the technique computes from the natal chart and a target the person types, with a `technique` block. A moment and a chart are computed and nothing says what either means (P2). It is a view: it is computed when the person asks and shown on the Western tab, never saved as a snapshot, and in this version never in a bundle, a prompt variable, a copy of a chart, a file export, an MCP tool, the mirror or a backup.
- Switch and applicability: off until switched on, `charts.western_timing.enabled` (§5.13, §12.8); while it is off the view is not computed or shown and its options are hidden. It applies to entities only, and the entity page never computes it by itself. `requires: ['birth']`; no gender is read.
- Input: one technique per request: `solar-return`, `lunar-return`, `planetary-return` (with a body: Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune or Pluto), `secondary-progression`, `solar-arc` or `profection`; a natal birth with `time_known` `exact` (an `approximate` time is computed and flagged, as in §12.4; any other gets `BIRTH_TIME_UNKNOWN`); and a **target typed by the person**, a year or a date (a year stands for the birthday of that year in the birth zone; the Moon needs a date, since a year holds about thirteen returns). There is no default target, no "next year" and no suggestion, and the field is never prefilled: without one the answer is `TARGET_REQUIRED`, new in this section. A place may be typed (decimal latitude and longitude, no geocoding); the default is the birth place. Every technique gives houses and angles, so a place is needed: without one, `LONGITUDE_REQUIRED`. Supported dates: the years 1000 to 3000 for the birth, the target and the computed moment (§12.4), else `DATE_OUT_OF_RANGE`. The typed target and place are not saved.
- Techniques, as the provider computes them. A return is the crossing of the body's natal longitude (in the zodiac set for the Western chart: tropical, of date, unless a sidereal zodiac is set) nearest the target, found by root finding over the ephemeris to the whole millisecond; the chart is cast for that moment at the place. For a planet every crossing in the typed calendar year is listed with its direction (direct or retrograde) and the chart is cast for the one nearest the target, or for another listed crossing when the person types its number; Mercury and Venus are geocentric crossings only and a heliocentric return is not offered. `secondary-progression`: the progressed moment is the birth plus (target minus birth) divided by the year length, so that a day after birth stands for a year, and the chart is cast at that moment at the place. `solar-arc`: an arc added to every natal longitude, planets and angles; `true` is the progressed Sun's longitude minus the natal Sun's, `naibod` is the age in years times 0.9856473 degrees (360 divided by 365.2422). `profection`: the age is the number of completed birthdays at the target date (civil date in the birth zone); the house is the age modulo 12, plus 1, counted in whole signs from the Ascendant's sign; the ruler is the ruler of the sign reached, from the chosen rulership set. This is what the provider computes; the sets name their sources.
- Options (settings group `western_timing`, recorded in the result, §12.8): `solar_arc` (`true`, the default, or `naibod`); `progression_year_length`, the id of a row of the pack (`tropical`, 365.2422 days, the default, or `julian`, 365.25 days); `profection_rulers`, the id of a rulership set of the pack (`traditional`, the default, or `modern`); an id the pack does not hold is `OPTION_INVALID`. The chart itself uses the options set for the Western chart (§12.4: house system, zodiac, node, orb preset); a sidereal zodiac on the fallback backend is refused with `EPHEMERIS_UNAVAILABLE`, never shown as tropical. There are no schools: the three options are rows of the `western-astrology` pack, as its orb presets are, and `pack.school` is null.
- Payload (keys in this order): the keys of the Western payload of §12.4, in their order, for the technique's chart; then `technique`, with the keys `technique` (the id), `target` (as typed), `instant` (the moment the chart is cast for, UTC, to the millisecond: the return or the progressed moment; `null` for a solar arc, whose positions are the natal longitudes moved by the arc, and for a profection, which shows the natal chart), `options` (the resolved options of the technique) and one more key for the technique: `passes` (a planetary return: each crossing of the typed year with its `instant` and `direction`, and the one the chart is cast for), `arc` (a solar arc: the arc in degrees) or `profection` (`age`, `house`, `sign` and `ruler`).
- Renderer: the Western renderer of §12.4 for the chart, with a heading that names the technique, the target and the moment and one line for each pass of a planetary return, ending with the 12.1 footer, `Computed by western-timing v1. This is a calculation, not an interpretation.` There are no prompt variables.
- Egress (§10.5): none in this version. The view is shown to the person and nothing leaves, so no gate is passed and a place-derived part needs no place gate. A later egress of any kind is a new round of this document with its own test; every part would then pass the chart gate, and the houses, angles and Ascendant would also pass the place gate, as in §12.4.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `LONGITUDE_REQUIRED`, `CHART_DATA_INVALID`, `EPHEMERIS_UNAVAILABLE` and, new in this section, `TARGET_REQUIRED` and `RETURN_NOT_FOUND` (no crossing in the searched span). A chart that cannot be computed is a typed state, never a guess.
- **Timing fixtures.** A natal Sun at 0, 90, 180 or 270 degrees gives a solar return at the equinox or solstice of the target year, which the US Naval Observatory publishes to the minute (a test tolerance of one minute on the Swiss backend and two on the fallback). Every other timing fixture is computed on more than one path and is not a published value; the test says so. A profection is worked by hand in its test.
````

### E4. SPEC 12.8: the pack files

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: Hebrew (§12.10).**` (the bullet R-3b adds).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: Western timing (§12.11).** No new pack and no new adapter: the built-in method pack `western-astrology` gains two files of presets, read like `orbs.yaml`. `rulerships.yaml` lists rulership sets, each with an `id`, names, a `source` note and, for each of the twelve signs, one body of `bodies.yaml`; `traditional` is the default set, and `modern` gives Uranus, Neptune and Pluto the signs of Saturn, Jupiter and Mars (its `source` note says that the origin of that set was not traced). `year-lengths.yaml` lists the rows `tropical` (the default) and `julian` with their length in days and a `source` note. The loader refuses a rulership set that lacks one of the twelve signs or names a body the code cannot place, an id that is not a plain id, and a second default; a pack with neither file takes the built-in rows, and a test holds the default year length equal to the constant the progression code uses.
````

### Validated on a copy

On 2026-11-24, R-0, R-3a, R-3b and then E3 and E4 of this round were applied in order, by the same `python -I` script, to fresh copies of the then-current SPEC.md and README.md (`.../scratchpad/mm-rounds/cum-r4a/`). The originals were not touched.
- Each anchor matched exactly one line at the moment it was applied (`- **Hebrew fixtures.**`, which only R-3b creates, and `- **MM chart-data packs: Hebrew (§12.10).**`, likewise), and again on the finished copy with all four rounds applied; every inserted text occurs once and every earlier `old` string occurred once when its edit was applied.
- Diff against the originals, all four rounds: SPEC.md 5 lines changed and 49 lines added (this round adds 14: the section with its blank line, 13 lines, and the E4 bullet); README.md one line added. Nothing else differs.
- `python -I validate_spec_blocks.py` (throw-away venv in the scratchpad): the untouched copy and the copy with all four rounds both exit 0 with `problems: 0`, with the same fenced blocks and typed documents as before. The English P2 word list: 0 hits in the text of the three rounds. Not run: `schemas:check` (no Appendix A text is touched).
- R-4b was drafted after this round and is checked on top of it (its validation below): its anchors do not collide with this round's lines.

### Authorisation

E3 and E4 anchor on lines that R-3b inserts, so the rounds are applied in the order R-0, R-3a, R-3b, R-4a, and R-4b after them. The owner can paste:

"Round R-4a of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted."

## Round R-4b

Status: proposal for the owner, drafted 2026-11-24 from `docs/handoffs/mm-4b-status.md` (the MM.4b evidence step, committed). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
Apply it after R-0, R-3a, R-3b and R-4a: E3a anchors on a line of 12.4 that no earlier round touches, E3b on the last bullet of E3a, E4a on the bullet R-4a adds to 12.8, and E4b on the bullet of E4a.
No sentence of the existing 12.4 or of the existing "Chart-data packs" bullet is edited: the amendments are new bullets, so the old text stays byte-identical.
Claims are limited to what the status file marks CONFIRMED and to its recommended answers. Its corrections are built in: C1 (a block that is missing uses a payload reason, `needs_data_files`, `unsupported`, `ephemeris_not_loaded`, `place_withheld` or `location_required`, and never the thrown code `EPHEMERIS_UNAVAILABLE`, which fails the whole chart), C2 and Q11 (the pack stays at version 1.0.0, the three old sections are hashed as before and a block's table enters the key only while its option is on) and C4 (declination needs no change of the ephemeris interface). **No new `ChartErrorCode` is named.** One new payload reason, `aspect_not_in_use`, is a reason inside `patterns`, not an error code.

**The fixed-star part is separate and can be struck alone.** E3b and E4b hold everything about fixed stars. The licence of `sefstars.txt` (status Q1) and the optional star function on the ephemeris interface (Q2) are open owner questions. E3a and E4a stand without E3b and E4b: E3a names three block options (`lots`, `patterns`, `parallels`) and E3b adds the fourth, `fixed_stars`, so a round that applies E3a and E4a only leaves a consistent SPEC.

| Edit | Where | What |
|---|---|---|
| E3a | SPEC 12.4, after the "Options" bullet | Extra natal blocks: the rules common to the blocks, then lots, aspect patterns and declination parallels, then their fixtures |
| E3b | SPEC 12.4, after E3a | Fixed stars: the fourth block option, the block, its availability, its gates. **Strikable alone, with E4b** |
| E4a | SPEC 12.8 | A bullet after R-4a's: `lots.yaml` and `patterns.yaml` (with the `parallels` data) in the `western-astrology` pack |
| E4b | SPEC 12.8 | A bullet after E4a's: `fixed-stars.yaml`. **Strikable alone, with E3b** |
| E8 | SPEC 6.6 | None: no adapter and no pack folder is added |

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-4b-status.md` section 6. The text below is drafted on the recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | Licence and bundling of `sefstars.txt` (contract 2.3 stop) | Drafted on (b): the block exists and is listed unavailable while the file is absent. (c) strikes E3b and E4b. (a) adds one sentence on shipping the file to the 12.8 "Ephemeris" bullet, a further edit that E3b does not contain |
| 2 | Star function on `EphemerisBackend` | No SPEC text: the interface is not described in the SPEC; the answer changes the code only. E3b stands only if Q1 is not (c) |
| 3 | Declination | E3a parallels bullet: (b) the true obliquity changes "the mean obliquity of date (IAU 2006)" and the 0.01 degree clause; (c) adding declination to the body result removes the clause "so the ephemeris interface does not change" |
| 4 | Star set | E3b `star_set` values and E4b `star_sets`: (b) royal four only drops `behenian` and the option `star_set`; (c) another list changes the names |
| 5 | Which lots | E3a lots bullet and E4a (`lot_set`, the lots and the sets): (b) Fortune only drops the Lot of Spirit; (c) adds two more lots after the Spirit question |
| 6 | Sect rule | E3a lots bullet and E4a (`sect_rule`): (a) only `sun-house` drops the option `sect_rule`; (b) only `sun-horizon` swaps the default |
| 7 | Out-of-bounds boundary | E3a parallels bullet (the mean obliquity of date, the Sun excluded): (b) a fixed 23 deg 26 min or (c) the J2000 value replaces it, and the Sun is no longer excluded |
| 8 | Parallel orb | E3a parallels bullet and E4a (`parallels`: orb 1 degree): (b) holds the block, which removes the option `parallels`, the bullet and the `parallels` clause of E4a |
| 9 | Pattern thresholds | E3a patterns bullet and E4a (`patterns.yaml`): (b) adds `max_orb`, `same` (element or modality) or a span to the pack and the bullet |
| 10 | Star orb | E3b and E4b (`star_orbs`, the row `robson-1923`): (b) adds a tighter preset the owner names |
| 11 | Pack version | E4a (the clause "keeps its version 1.0.0 ... keeps its cache key") and E3a (the byte-identical sentence): (b) a bump to 1.1.0 changes the cache key and the recorded `options.pack`, which moves six existing assertions, a stop (contract 5.9, point 8) |
| 12 | Release in parts | This round already has the two parts (E3a and E4a; E3b and E4b). (b) one release changes no SPEC text and the owner authorises all four ids |

### Drafting choices (no numbered question; the owner may strike any)

1. **Amendment by new bullets.** The existing text of 12.4 and of 12.8 stays as it is; the status file's contract corrections C1 to C4 are corrections of the contract, which the SPEC does not quote.
2. **Option names.** `lots`, `patterns`, `parallels` and `fixed_stars` are named by contract 6.3. `lot_set`, `sect_rule` and `star_set` are the status file's proposal ("only if the owner agrees", section 3); they are drafted because Q4, Q5 and Q6 recommend the answers that need them. A key the person has not set is not passed to the provider (12.8, "Choices"): the status file requires the new keys to have no default.
3. **Where the blocks live.** Each block is a new key of the natal part of the payload, present only while its option is on (absent, not null), as `{ status: 'ok', ... }` or `{ status: 'unavailable', reason }` (status section 3). The names of the keys are in the SPEC text; the labels are the ADR's.
4. **`aspect_not_in_use`.** A pattern that needs an aspect that is not in use is listed as not searched, with this reason inside the patterns block. It is not a `ChartErrorCode`; it needs en, zh-CN and zh-TW strings in the renderer (status 2c).
5. **A fixed-star block in a sidereal zodiac is `unsupported`.** The status file says only that a sidereal star call is not tested; this round states the refusal so that no untested result is promised, as 12.4 does for the fallback backend. Strike the clause if the builder tests it.
6. **A block's table is read only while its option is on**, so a bad table cannot fail a chart with the block off; the install-time check still validates every table. This is the status file's proposal (section 3).
7. **The recorded pack hash.** C2 says the hash recorded with a snapshot changes because the pack has new files; that is an ADR statement and is not made in the SPEC.
8. **Ten bodies for the parallels** and **angles excluded from the patterns** are the status file's recommended defaults (2d, Q9), stated as what the pack declares.
9. **Section numbers.** No new section: the blocks belong to 12.4.

### E3a. SPEC 12.4: the lots, the aspect patterns and the declination parallels

**Where:** 12.4, directly after the line that starts ``- Options (recorded in the snapshot, chosen in Settings, §12.8): `house_system` ``.

**Insert** (six new bullet lines):

````text
- Extra natal blocks (milestone MM, §16): `lots`, `patterns` and `parallels`, each a boolean option that is **off unless the person sets it** (a key the person has not set is not passed to the provider, §12.8). Each block is a new key of the natal part of the payload, present only while its option is on, and is `{ status: 'ok', ... }` or `{ status: 'unavailable', reason }`, the reason being one this provider already uses for what a chart lacks (`place_withheld`, `location_required`, `ephemeris_not_loaded`); a block never throws a code that fails the chart and never guesses. With every block option off, the payload and the Markdown are byte-identical to what this section gave before, and the provider version and the cache key do not change; a block's option and table enter the cache key only while it is on. The tables are chart-data pack files (§12.8). A lot, a pattern or a parallel is named and nothing says what it means (P2).
- Lots (milestone MM): a lot is a point given by a closed formula that the pack declares, `longitude = plus + add - subtract`, the arcs counted in the order of the signs, modulo 360. `plus`, `add` and `subtract` are bodies or angles of the pack, or a lot listed earlier in the file (so there is no circle); at night, for a lot marked as reversing, `add` and `subtract` swap. Day or night is decided by a sect rule that the pack declares and labels as its own: `sun-house` (the default: the Sun is in houses 7 to 12 of the chart's own houses) or `sun-horizon` (the Sun's longitude minus the Ascendant's, modulo 360, is at least 180). The built-in pack declares the Lot of Fortune in two lot sets, `reversed` (the default; reversed at night) and `ptolemy-lilly` (the same arcs by day and by night), and the Lot of Spirit in `reversed`, each with a `source` note; it declares no other lot, because no formula for another was confirmed. Options: `lots`, `lot_set` and `sect_rule`; an id the pack does not hold is `OPTION_INVALID`. Every lot uses the Ascendant, so the block is place-derived: without a place it is `unavailable` with `location_required`, and with the place withheld (§10.5) with `place_withheld`.
- Aspect patterns (milestone MM): a pattern is a set of members, bodies and not angles, and the aspects between them, declared by the pack as data; each aspect between two members is found within the orb of the active orb preset, so a pattern has no orbs of its own. The built-in pack declares the grand trine, the T-square, the grand cross, the yod, the kite (with its two sextiles) and the mystic rectangle, and the stellium (three or more bodies in one sign), and requires no same element or modality. A pattern may suppress a smaller one that lies wholly inside it (a grand cross its four T-squares, a kite its grand trine). A pattern that needs an aspect that is not in use is listed as not searched with the reason `aspect_not_in_use`: the quincunx is a minor aspect, so with `minor_aspects` off the yod is not searched. Geometry only; the pack labels its definitions as such. The block reads no place.
- Declination parallels (milestone MM): for each of the ten planets that the pack lists, the block gives the declination, computed in core from the body's tropical ecliptic longitude and latitude of date (in a sidereal zodiac the chart's ayanamsa is added back to the longitude first) and the mean obliquity of date (IAU 2006), so the ephemeris interface does not change and the value is within 0.01 degree of the library's own equatorial position; it is the same in the tropical and the sidereal zodiac. Two bodies are in parallel when their declinations are equal within the orb on the same side of the equator, and in contraparallel when their magnitudes are equal within the orb on opposite sides (a declination of zero or more is north). The orb is a value of the pack (1 degree in the built-in pack, inclusive, rounded to 0.01 like the aspect orbs) and its `source` note says that it rests on secondary sources only. A body is out of bounds when the magnitude of its declination exceeds the mean obliquity of date; the Sun is left out of that test. Natal only; no place is read.
- Egress of the extra blocks (§10.5): they live inside the Western payload, so they add no site and pass the chart gate with the chart. The lots are place-derived and also pass the place gate: when the place may not leave, the chart is sent without them and says so, as it does for houses and angles. The patterns and the parallels read no place.
- Extra-block fixtures (milestone MM): the Lot of Fortune worked in William Lilly, *Christian Astrology* (1647), pp. 143-144 (Ascendant 23 deg 27 min Leo, Moon 21 deg 18 min Virgo, Sun 4 deg 18 min Aries gives 10 deg 27 min Aquarius) tests the formula. Every other fixture of these blocks is computed (the lots by hand and on the Swiss backend, the patterns by a reference detector, the parallels by hand and on the Swiss backend) and is not a published value; the tests say so.
````

### E3b. SPEC 12.4: the fixed stars (strike this edit and E4b together if the owner rules out fixed stars)

**Where:** 12.4, directly after the line that starts `- Extra-block fixtures (milestone MM):` (the last bullet of E3a).

**Insert** (two new bullet lines):

````text
- Fixed stars (milestone MM): a fourth block with the same rules as the three above (off unless the person sets the boolean option `fixed_stars`, absent while off, no change of the cache key while off) and the option `star_set` (`royal`, the default, or `behenian`; an id the pack does not hold is `OPTION_INVALID`). The block lists each body of the chart that is in conjunction with a star of the chosen set: its longitude lies within the orb of the star's longitude, the orb depending on the star's magnitude class and being a value of the pack (the built-in row `robson-1923` follows Robson, *The Fixed Stars and Constellations in Astrology* (1923), p. 103: 7 deg 30 min, 5 deg 30 min, 3 deg 40 min and 1 deg 30 min for the classes 1 to 4, for the conjunction only; the class of each star is the pack author's assignment from the file's magnitude). The built-in sets are the four stars that Robson names as the royal stars (Aldebaran, Regulus, Antares, Fomalhaut) and the fifteen stars that Agrippa names, *Three Books of Occult Philosophy* II.47 (`behenian`; the pack's `source` note says that the mapping of his names to stars rests on a secondary source). The star positions come from the Swiss star file `sefstars.txt`, which is not part of the pack. The block is `unavailable`, with the payload reason `needs_data_files` while the file is absent (availability is decided by the presence of the file and not by a star's answer, since some stars answer without it), with `unsupported` on the fallback backend and in a sidereal zodiac, and with `ephemeris_not_loaded` when the Swiss module did not load. It reads no place and passes the chart gate with the chart.
- Star fixtures (milestone MM): the library's positions of six stars at 2000-01-01 12:00 UT agree with the star file's own catalogue values to better than 0.3 arcsecond (the J2000 check); no published apparent position of date was compared, and the test says so.
````

### E4a. SPEC 12.8: the pack files of the lots, patterns and parallels

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: Western timing (§12.11).**` (the bullet R-4a adds).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: Western extra blocks (§12.4).** No new pack and no new adapter: the built-in method pack `western-astrology` gains two files and keeps its version 1.0.0, so a chart with every block off keeps its cache key (the three old sections are hashed as before, and a block's table enters the key only while its option is on). `lots.yaml`: the `sect` rules (`sun-house`, the default, and `sun-horizon`), the `lots` (`plus`, `add`, `subtract`, `reverse_at_night` and a `source` note each) and the `lot_sets` (`reversed`, the default, and `ptolemy-lilly`). `patterns.yaml`: the `patterns` (the members, the aspects between them and the smaller patterns each suppresses), the stellium `clusters`, `include_angles` (false) and the `parallels` data (the orb, the bodies and the out-of-bounds boundary). Every table has a `source` note, and the pattern geometry is labelled as definitions, since no textbook was reached. The loader refuses, as `CHART_DATA_INVALID`, a lot operand that does not exist or is a lot listed later, a pattern that names an aspect the pack does not hold, a body that `bodies.yaml` lacks, a table of more than 64 rows, a reserved key and an id that is not a plain id; it checks every table when the pack is installed, and a chart reads a block's table only while its option is on.
````

### E4b. SPEC 12.8: the pack file of the fixed stars (strike with E3b)

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: Western extra blocks (§12.4).**` (the bullet of E4a).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: fixed stars (§12.4).** The same pack gains `fixed-stars.yaml`: the `stars` (an id, the library name string `Name,nomenclature`, the file's V magnitude, the magnitude class and a name; at most 64 rows), the `star_orbs` rows (`robson-1923`, the default) and the `star_sets` (`royal`, the default, and `behenian`), each with a `source` note. A library name string reaches a native library, so the loader refuses as `CHART_DATA_INVALID` one that is not a letter, then up to 31 letters, digits or spaces, a comma and 2 to 8 letters or digits. The star data are in the Swiss star file `sefstars.txt`, which is not part of the pack.
````

### Validated on a copy

On 2026-11-24, R-0, R-3a, R-3b, R-4a and then E3a, E3b, E4a and E4b of this round were applied in order, by the same `python -I` script, to fresh copies of the then-current SPEC.md and README.md (`.../scratchpad/mm-rounds/cum-r4b/`). The originals were not touched.
- Each anchor matched exactly one line at the moment it was applied (`- Options (recorded in the snapshot, chosen in Settings, §12.8): ` followed by `house_system`, which is a line of the existing 12.4; `- Extra-block fixtures (milestone MM):` and the two 12.8 bullets, each created by an earlier edit), and again on the finished copy with all five rounds applied; every inserted text occurs once and every `old` string of the earlier rounds occurred once when its edit was applied.
- Diff against the originals, all five rounds: SPEC.md 5 lines changed and 59 lines added (this round adds 10: six bullets and two bullets in 12.4, two bullets in 12.8); README.md one line added. Nothing else differs: no line of the existing 12.4 or of the existing "Chart-data packs" bullet is edited.
- **Strike test:** the same run with E3b and E4b left out (`SKIP=R-4b:E3b,R-4b:E4b`, copy `cum-r4b-skip/`) applies cleanly, adds 7 lines instead of 10, and the copy contains no mention of `fixed_stars` or of fixed stars in 12.4 or 12.8. Both copies pass the validator.
- `python -I validate_spec_blocks.py` (throw-away venv in the scratchpad): the untouched copy, the copy with all five rounds and the copy with E3b and E4b struck all exit 0 with `problems: 0`, with the same fenced blocks and typed documents as before. The English P2 word list: 0 hits in the text of all rounds. Not run: `schemas:check` (no Appendix A text is touched).

### Authorisation

The rounds are applied in the order R-0, R-3a, R-3b, R-4a, R-4b. E3b and E4b hold all of the fixed-star text and are authorised or struck together. The owner can paste:

"Round R-4b of docs/handoffs/mm-spec-proposal.md: E3a, E3b, E4a, E4b, applied exactly as drafted."

or, to leave fixed stars out until the questions 1 and 2 are answered:

"Round R-4b of docs/handoffs/mm-spec-proposal.md: E3a, E4a, applied exactly as drafted."

## Round R-3a2

An amendment to the applied round R-3a, drafted 2026-11-25 by the MM.3a build. **The build does not wait for it.** It records a difference between SPEC 12.9 as applied and the code, found while building.

**What differs.** SPEC 12.9 lists the payload keys up to `pack` and says "display names come from the pack and the active locale". The provider contract is `render(payload, locale)` (contract 5.1): a render has no pack. Western solves the same problem by carrying its display labels in the payload, so a stored snapshot renders in every locale without the pack. The build therefore adds a twelfth key, `labels`, after `pack`: the names, by pack key, of the signs, the Haab period and the lord that this payload uses (and the K'iche' name of a sign where the pack has one). The eleven keys of 12.9 are an exact prefix of the payload and a test pins that. `labels` holds names only, no meaning, and nothing that the other keys do not already imply.

If the owner would rather not have it, the alternative is that `render` receives the pack (an interface change to every provider, a contract 2.3 question) or that a render shows pack keys instead of names.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12.9, the "Payload" bullet | the end of the bullet names the twelfth key |

### E3. SPEC 12.9: the payload

**Where:** 12.9, the bullet "Payload (keys in this order; ...", its last clause.

**Old:**

````text
then `library` (empty: no library is used), `options` and `pack` (`{ id@version, hash, school }`).
````

**New:**

````text
then `library` (empty: no library is used), `options` and `pack` (`{ id@version, hash, school }`), and last `labels` (the names, by pack key, of the signs, the Haab period and the lord that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning).
````

### Validated on a copy

Applied after R-0 and R-3a by `docs/handoffs/mm-apply-rounds.py` (see `mm-status.md`): the old string occurs exactly once; the validator and the P2 scan are run by the script.

### Authorisation

"Round R-3a2 of docs/handoffs/mm-spec-proposal.md: E3, applied exactly as drafted."

## Round R-3b2

An amendment to the applied round R-3b, drafted 2026-11-25 by the MM.3b build. **The build did not wait for it.** It records two differences between SPEC 12.10 as applied and the code.

1. **`labels`.** Same reason as R-3a2: `render(payload, locale)` has no pack, so the names a render needs travel in the payload (the Hebrew month names by key, the Omer pairing names, the angel's root, ending and Agrippa spelling). It is a seventh key after `pack`; the six keys of 12.10 are an exact prefix and a test pins that. Names only, no meaning.
2. **The shape of a withheld part.** 12.10 says that with `day_begins: sunset` and no place gate, `date` and `omer` "are omitted and the chart says so, never replaced by the `midnight` date", but not what the payload holds. The build stores `{ reason: 'place_withheld' }` in place of each, and does not compute the sunset at all in that case, so that `SUNSET_UNAVAILABLE` cannot leak a latitude. The render says "Not shown: the date turns at sunset, which depends on the birth place, and the birth place is not part of this export".

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12.10, the "Payload" bullet | the end of the bullet: the withheld shape and the seventh key |

### E3. SPEC 12.10: the payload

**Where:** 12.10, the bullet "Payload (keys in this order): `date` ...", its last clause.

**Old:**

````text
and, when an angel was dated, the ephemeris backend and its version), `options` and `pack` (`{ id@version, hash, school }`).
````

**New:**

````text
and, when an angel was dated, the ephemeris backend and its version), `options` and `pack` (`{ id@version, hash, school }`), and last `labels` (the names, by pack key, of the months, the Omer pairing and the angel that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). Where the egress rules below withhold the birth place, `date` and `omer` are each `{ reason: 'place_withheld' }` and nothing is computed from the place.
````

### Validated on a copy

Applied after R-0, R-3a and R-3b by `docs/handoffs/mm-apply-rounds.py` (see `mm-status.md`): the old string occurs exactly once; the validator and the P2 scan are run by the script.

### Authorisation

"Round R-3b2 of docs/handoffs/mm-spec-proposal.md: E3, applied exactly as drafted."

## Round R-3a3

An amendment to the applied round R-3a, drafted 2026-11-25 by the glyph feature that the owner asked for the same day (the Tzolk'in day-sign glyphs, a built-in public-domain set and a person's own sets; the decisions are in ADR-0122 and `docs/GLYPH-SETS.md`). **The build did not wait for it.** SPEC 12.9 as applied says only that the pack has "a glyph key" per sign and that one display option exists (`show_kiche`); it does not describe glyph sets or the `glyph_set` setting.

| Edit | Where | What |
|---|---|---|
| E3a | SPEC 12.9, the "Options" bullet | the display-option sentence names both display options |
| E3b | SPEC 12.9, after the "Renderer" bullet | a new "Glyphs" bullet |

### E3a. SPEC 12.9: the display options

**Where:** 12.9, the bullet "Options (recorded in the snapshot, chosen in Settings, §12.8)", one sentence.

**Old:**

````text
A display option chooses whether the K'iche' name of a day sign is shown beside the Maya name; its key is fixed in the ADR.
````

**New:**

````text
Two display options change what is shown and nothing that is computed: `show_kiche` chooses whether the K'iche' name of a day sign is shown beside the Maya name (it is recorded with the options), and `glyph_set` chooses the pictures of the day signs (see "Glyphs" below; it is not a provider option and is never in the payload or the cache key).
````

### E3b. SPEC 12.9: the glyphs

**Where:** 12.9, directly after the line that starts `- Renderer: Markdown with one section for each payload key from `long_count` to `aztec``.

**Insert** (one new bullet):

````text
- Glyphs (a display option): each Maya day sign can be shown with a picture, its glyph (not the Aztec day, which has other glyphs). A glyph set is a folder with a manifest and one image for each glyph key of the `mesoamerican-default` day-signs table; the manifest names the set's licence and credit, and the credit is shown under the table. The built-in set is public domain and ships with the web build. A person may add sets of their own in the data folder (`glyph-sets/<id>/`); the server lists and serves a set only after it has checked the folder, the manifest and every image by its bytes (a file that fails any check, and a set that fails any check, is not listed and answers as an unknown set would), and the choice is made in Settings (`charts.mesoamerican.glyph_set`: unset for the built-in set, `none` for no glyphs, or the id of a set; an unknown id is refused at save). A picture is a picture of a day sign: nothing says what it means (P2). The format and the checks are in `docs/GLYPH-SETS.md`.
````

### Validated on a copy

Applied after R-0, R-3a and R-3a2 by `docs/handoffs/mm-apply-rounds.py` (see `mm-status.md`): the old string occurs exactly once and the anchor line matches exactly one line; the validator and the P2 scan are run by the script.

### Authorisation

"Round R-3a3 of docs/handoffs/mm-spec-proposal.md: E3a, E3b, applied exactly as drafted."

## Round R-4a2

An amendment to the applied round R-4a, drafted 2026-11-26 after the MM.4a build. **The build did not wait for it.** It records one difference between SPEC 12.11 as applied and the code.

**What differs.** SPEC 12.11 lists the payload keys: the keys of the Western payload, then `technique`. The Western payload already has a `labels` key (the display names a render needs, because `render(payload, locale)` has no pack). The timing view adds two names to it: `labels.rulership_set` (a profection: the name of the rulership set used) and `labels.year_length` (a secondary progression: the name of the year length used). They hold names only, and are present only for the technique that uses them. The Western keys are still an exact prefix of the payload and a test pins that. The alternative is that a render shows the pack key (`traditional`, `tropical`) instead of the name.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12.11, the "Payload" bullet | the end of the bullet names the two `labels` entries |

### E3. SPEC 12.11: the payload

**Where:** 12.11, the bullet "Payload (keys in this order): the keys of the Western payload ...", its last clause.

**Old:**

````text
or `profection` (`age`, `house`, `sign` and `ruler`).
````

**New:**

````text
or `profection` (`age`, `house`, `sign` and `ruler`). The `labels` key that the Western payload already has gains the names of the choices the technique used, by pack key and from the pack, so that the render, which has no pack, can show them: `rulership_set` for a profection and `year_length` for a secondary progression (a label is a name and never a meaning).
````

### Validated on a copy

Applied after R-4b by `docs/handoffs/mm-apply-rounds.py` (see `mm-status.md`): the old string occurs exactly once; the validator and the P2 scan are run by the script.

### Authorisation

"Round R-4a2 of docs/handoffs/mm-spec-proposal.md: E3, applied exactly as drafted."

## Round R-4b2

An amendment to the applied round R-4b, drafted 2026-11-26 with the fixed-star build. The owner authorised the fixed stars (E3b and E4b, 2026-11-26) after ruling that the Swiss Ephemeris licence choice covers `sefstars.txt`. **The build does not wait for this round**, but SPEC 12.8 says that the server ships "the three standard Swiss data files": once the star file is bundled (the same route as ADR-0057: pinned commit, hash-checked, no download at run time) that sentence is out of date. This round adds one sentence.

| Edit | Where | What |
|---|---|---|
| E5 | SPEC 12.8, the "Ephemeris" bullet | the last sentence names the star file and its licence |

### E5. SPEC 12.8: the star file

**Where:** 12.8, the bullet "Ephemeris.", its last sentence.

**Old:**

````text
The Swiss data files fall under the same dual licence as the library (§14.9).
````

**New:**

````text
The server also ships the Swiss fixed-star file `sefstars.txt` (about 137 KB, hash-checked, no download at run time) for the fixed-star block of §12.4: a `sefstars.txt` in `<data dir>/ephemeris/` replaces it, and while neither is present the block is listed unavailable. The Swiss data files and the star file fall under the same dual licence as the library (§14.9); the star file also carries the credit of its sources (S. Moshier, V. Abramov, D. Koch and the SIMBAD database at CDS), which the licence notice repeats.
````

### Validated on a copy

Applied after R-4a2 by `docs/handoffs/mm-apply-rounds.py` (see `mm-status.md`): the old string occurs exactly once; the validator and the P2 scan are run by the script.

### Authorisation

"Round R-4b2 of docs/handoffs/mm-spec-proposal.md: E5, applied exactly as drafted."

## Round R-6

Status: proposal for the owner, drafted 2026-11-26 from `docs/handoffs/mm-6-status.md` (the MM.6 evidence step). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
Apply it after R-0, R-3a, R-3b, R-4a and R-4b (all applied): E3 is inserted after the last line of section 12.11 and E4 after the last pack-files bullet of 12.8 (the fixed-star bullet that R-4b added). R-4a2 and R-4b2 change other lines and do not collide with it.
**The owner answers question 1 of the status file (the licence stop) before this round is authorised.** The text is drafted on its recommended answer (a): ids and numbers only. **The names of gates, channels, centres, types, authorities, profiles, angles and crosses are NOT in the built-in pack of this provider, and neither is any description of them or any strategy, signature, not-self or keynote text.** Every id is a neutral number chosen by this project (`centre-1` to `centre-9`, `type-1` to `type-5`, `authority-1` to `authority-8`, `angle-1` to `angle-3`), not a word of the tradition; the review table of `mm-6-status.md` section 2.4 maps ids to the words the code sources use, for the owner only. If the owner answers (b) or (c) of question 1, or (b) or (c) of question 2, this round is re-cut before anything depends on it.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12, after 12.11 | A new section 12.12 for `human-design` |
| E4 | SPEC 12.8 | A bullet after the last MM pack bullet (fixed stars): the files and schools of `human-design-default` |
| E2 | SPEC 12.1 | None: `requires: ['birth']` already exists |
| E8 | SPEC 6.6 | None: `human-design` is already in the planned adapters list, which says each is added when it ships |

**New codes: none.** Every error of the section is an existing code (`mm-6-status.md` 8.1).

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-6-status.md` section 11. The text below is drafted on the recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | What the pack and the UI may carry (the licence stop) | (b) or (c) re-cut E3 (the sentences that say no name is in the pack and the render shows ids) and E4 (the "no name" clause; a `names.yaml` row is added) |
| 2 | Which ids | (b) plain words for the centres: the Output, schools and payload bullets name them; (c) the type, authority and angle ids become the tradition's words, which this round does not draft |
| 3 | The label "Human Design" | E3 section title and Output bullet (a neutral title) |
| 4 | The wheel start | E3 schools bullet ("one wheel and one start longitude, 302.0 degrees"), fixtures bullet; (b) adds a school and a second `wheel.yaml` row to E4 |
| 5 | The type edge | E3 schools bullet (`default` and `type-narrow`) and the rules bullet; E4 school list |
| 6 | The Heart's authority | E3 schools bullet (`authority-by-channel`); E4 school list |
| 7 | Motor linked to the Throat: any number of centres | E3 rules bullet ("through any number of defined centres") |
| 8 | Simple or wide split, Projector sub-labels | None while "not built"; "built" adds payload keys and a rule table |
| 9 | The cross as an angle id and four gate numbers | E3 rules and payload bullets; E4 (`crosses.yaml` holds the twelve profiles only) |
| 10 | The node | E3 options bullet (`true` default) |
| 11 | The backend | E3 applicability bullet (the whole chart is refused on the fallback) |
| 12 | Supported dates | E3 input bullet (years 1000 to 3000) |
| 13 | Pack licence | No SPEC text (12.8 holds no licence line) |
| 14 | Glossary, (i) button, Background | No SPEC text |

### Drafting choices (no numbered question; the owner may strike any)

1. The section is numbered **12.12** and goes after 12.11; the 12.8 pack text is a **new** bullet after the last MM pack bullet, so no earlier bullet is edited.
2. Prompt variables are named by payload key (`{{human_design.type_id}}` and so on): the contract (5.1) fixes "one per payload section plus `footer`", and the template parser accepts underscores in a segment (`SEGMENT` in `packages/core/src/prompts/template.ts:39`).
3. `library` is the ephemeris backend and its version, as 12.4 records it.
4. The payload keys follow contract 6.5 except three, listed in `mm-6-status.md` section 10: `cross` replaces `cross_id` (a cross needs no id table), `definition_id` holds `definition-` and the number of areas, and the first set of cells is `birth`, not the tradition's word for it (the render says "At birth").
5. **`angle_id` is `null` for a profile that the pack's table lacks**, never an error: such a pair needs a longitude within about 1e-8 degree of a line boundary (about 1 chart in 100 million), and the pack itself is valid.
6. An `approximate` time is computed and flagged, as 12.4 and 12.11 do; the contract says the same.
7. The Western span (years 1000 to 3000) is applied to the design moment as well as to the birth, so a birth before about 30 March 1000 is `DATE_OUT_OF_RANGE`.
8. The section names the kinds of condition that a rule can use, not the YAML keys; the keys are in the status file's draft pack and the parser's closed list.
9. The words "Rave", "bodygraph" and "incarnation" are refused as strings of the provider: they are marks or claimed works of a rights holder (`mm-6-status.md` 2.2). The section says so in one sentence.

### E3. SPEC section 12: the Human Design provider

**Where:** section 12, directly after the line that starts `- **Timing fixtures.**` (the last bullet of 12.11; the blank line and the `---` after it stay).

**Insert** (a blank line, then this section):

````text
### 12.12 Human Design provider (`human-design`, v1)

- Output: the facts of two moments of an entity's life, the birth and the design moment, which is the moment before the birth at which the Sun's apparent longitude stood 88 degrees behind its longitude at birth. For each moment, the cell (gate, line, colour, tone and base) of thirteen bodies on a wheel of 64 gates; then the defined channels and centres, a type, an authority, a profile, a number of areas and a cross, each found by rules that the pack holds as data. **Ids and numbers only (P2).** The built-in pack holds no name of a gate, channel, centre, type, authority, profile, angle or cross, no description of any of them, and no strategy, signature, not-self theme or keynote; every id is a neutral number (`centre-1` to `centre-9`, `type-1` to `type-5`, `authority-1` to `authority-8`, `angle-1` to `angle-3`, `definition-0` to `definition-4`). Names may come only from an optional `names.yaml` that the owner has confirmed and that a person installs; until then every render shows ids and numbers. Nothing says what a cell, a centre, a type or an authority means. The words "Rave", "bodygraph" and "incarnation" appear in no key, id or string of this provider.
- Switch and applicability: off until switched on, `charts.human_design.enabled` (§5.13, §12.8); while it is off the provider is not computed, shown, bundled, exported or returned over MCP. It applies to entities only. `requires: ['birth']`; the time of day is needed, because the design moment and the Moon depend on it: a person with no birth gets `BIRTH_REQUIRED`, a birth with no known time (a date only, or unknown) gets `BIRTH_TIME_UNKNOWN`, and an `approximate` time is computed and flagged, as in §12.4. No gender and no place is read. Two of the thirteen bodies are the lunar nodes, so a backend that does not place them (the astronomy-engine fallback of §12.4) gives `EPHEMERIS_UNAVAILABLE` for the whole chart: there is never a chart without the nodes.
- Input: the instant `birth.datetime`. Supported dates: the years 1000 to 3000 for the birth and for the design moment (§12.4), else `DATE_OUT_OF_RANGE`.
- The design moment: the one instant in the 100 days before the birth at which the Sun's apparent geocentric tropical longitude of date equals its longitude at birth minus 88 degrees, found by root finding over the ephemeris to the whole millisecond (as the returns of §12.11 are). It stands about 86 to 92 days before the birth; the rule is an arc of the Sun's longitude and never a count of days.
- Cells: the pack's wheel gives a start longitude and the order of the 64 gates. A tropical longitude is cut from the start into gates of 5.625 degrees, each gate into 6 lines, each line into 6 colours, each colour into 6 tones and each tone into 5 bases (1080 cells a gate and 69,120 on the wheel; a base is 1/192 degree), and a longitude on a boundary belongs to the later cell. At each moment the thirteen bodies are the Sun, the Earth (the Sun plus 180 degrees), the Moon, the North Node (the true node by default), the South Node (the North Node plus 180 degrees), Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune and Pluto, each by its apparent geocentric longitude of date.
- Rules: a gate is active when one of the 26 cells is in it; a channel of the pack is defined when both its gates are active, whichever moment each comes from; a centre is defined when it ends a defined channel; an area is a set of defined centres joined by defined channels, so there are 0 to 4 areas. The type and the authority are the result of the first rule that holds in an ordered rule table of the pack. A rule is an id and a condition from a closed list that the code knows (no centre defined, a centre defined or not, a centre linked to another through any number of defined centres, a channel that joins two centres directly, and, for an authority, the type), so a school replaces a table and the code only chooses between the rules it has (§12.8). The profile is the line of the Sun's cell at birth and the line of its cell at the design moment (for example 1/3). The cross is an angle id, taken from the pack's table of the twelve profiles, and four gate numbers, those of the Sun and the Earth at birth and at the design moment; it needs no table of its own and has no name.
- Options (recorded in the snapshot, chosen in Settings, §12.8): `node` (`true`, the default, or `mean`) and `school`; any other value is `OPTION_INVALID`. Schools: `default` (`type-3` also holds when `centre-6` is linked to `centre-3`, and `authority-4` and `authority-5` follow the type), `type-narrow` (`type-3` does not hold through a link between `centre-6` and `centre-3`) and `authority-by-channel` (`authority-4` and `authority-5` follow the channel that joins `centre-5` to `centre-3` or to `centre-4`). A school names one table of each kind; a value the person set wins over the school (§12.8). There is one wheel and one start longitude, 302.0 degrees.
- Payload (keys in this order): `design_instant` (the design moment, UTC, to the millisecond), `birth` and `design` (each 13 rows in the order Sun, Earth, Moon, North Node, South Node, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, Pluto, each with `body`, `gate`, `line`, `colour`, `tone` and `base`), `centres` (the ids of the defined centres, `centre-1` to `centre-9`, in pack order), `channels` (the defined channels as `a-b`, the two gate numbers, in pack order), `type_id`, `authority_id`, `profile` (`n/m`), `definition_id` (`definition-` and the number of areas), `cross` (`angle_id` and `gates`, the four numbers), then `library` (the ephemeris backend and its version), `options` and `pack` (`{ id@version, hash, school }`). Every id is a pack key and no name; `angle_id` is `null` for a profile that the pack's table lacks, never an error.
- Renderer: Markdown with one section for each payload key from `design_instant` to `cross`, each activation in its own table cell or line, ending with the 12.1 footer, `Computed by human-design v1. This is a calculation, not an interpretation.` The sections are also prompt variables, `{{human_design.<key>}}` for each of those keys and `{{human_design.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Egress (§10.5): the cells give back the instant of birth to about half a minute (a Moon base is about 34 seconds), so **every part of the payload is birth data** and leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. No place is read, so the place gate has nothing to withhold here.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` and `EPHEMERIS_UNAVAILABLE`; no new code. A chart that cannot be computed is a typed state, never a guess.
- **Human Design fixtures.** No published value of a chart was found. A longitude is cut into a cell by hand in the tests, with the steps written out (302.0 degrees is 41.1.1.1.1, the cell just below it is 60.6.6.6.5, and 0 degrees of Aries is 25.2.6.2.2); the design moment is checked by two methods, with the Sun at the design moment within 1e-6 degree of its birth longitude minus 88 degrees; and five charts of an open-source test file, of unknown provenance, give the expected gate and line of 130 cells, which the tests match as a test vector and not as a published value. Every other fixture is computed on more than one path and is not a published value; the test says so.
````

### E4. SPEC 12.8: the pack files and schools

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: fixed stars (§12.4).**` (the last MM pack bullet, added by R-4b).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: Human Design (§12.12).** `human-design-default` (adapter `human-design`): `wheel.yaml` (the start longitude, the order of the 64 gates and the divisions 6, 6, 6 and 5), `centres.yaml` (the nine centres, each with its gates), `channels.yaml` (the 36 channels as pairs of gate numbers), `rules.yaml` (ordered rule tables for the type and for the authority, each rule an id and a condition from the closed list that the code knows), `crosses.yaml` (the angle of each of the twelve profiles) and `schools.yaml` (`default`, `type-narrow` and `authority-by-channel`, each naming one table of each kind). Ids and numbers only: the built-in pack holds no name and no text of the tradition (no name of a gate, channel, centre, type, authority, angle or cross), and every table has a `source` note. The loader refuses a wheel that is not a permutation of 1 to 64, centres that do not hold each gate exactly once, a channel list that is not 36 distinct pairs of gates of two different centres, a rule table whose last rule is not unconditional, a condition the code does not know, a rule that names a centre or a result the pack lacks, and a type table that reads the type; a school that names a table the pack lacks is `CHART_DATA_INVALID`.
````

### Validated on a copy

On 2026-11-26, `docs/handoffs/mm-apply-rounds.py R-6` applied E3 and E4 of this round to a copy of the current SPEC.md and README.md in a scratchpad directory (a venv with pyyaml and jsonschema; `MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in `mm-status.md`). The edits are parsed out of this file, so what was checked is what the owner reads. R-4a2 and R-4b2, which are drafted and not applied, are applied first in the copy, as the script does; that is expected. The originals were not touched (`git status` shows no change to SPEC.md, README.md or `schemas/`).
- Each anchor matched exactly one line at the moment it was applied (`- **Timing fixtures.**` and `- **MM chart-data packs: fixed stars (§12.4).**`), and again on the finished copy; the inserted text occurs once.
- Diff against the current SPEC.md: 18 lines added or changed and 2 changed: R-4a2 and R-4b2 replace one line each, and this round adds 16 lines (the section with its blank line, 15 lines, and the E4 bullet). README.md is unchanged.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy up to R-6 both exit 0 with `problems: 0`, with the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown) and the same typed documents. The English P2 word list of the script: 0 hits in the text of R-4a2, R-4b2 and R-6.
- Not run: `schemas:check` (no Appendix A text is touched).

### Authorisation

R-6 anchors on lines that R-4a and R-4b insert, which are already applied. After the owner answers question 1 of `mm-6-status.md`, the owner can paste:

"Round R-6 of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted."
