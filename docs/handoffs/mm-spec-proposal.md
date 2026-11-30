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
| **R-4a2** | E3 (one amendment of the 12.11 payload: the two names in `labels` that the build needed) | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`) | MM.4a (did not block it) |
| **R-4b2** | E5 (one sentence in the 12.8 "Ephemeris" bullet: the server ships the Swiss star file `sefstars.txt`) | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`) | MM.4b fixed stars (the code ships the file; this is the SPEC text for it) |
| **R-4a** | E3 (a section for `western-timing`), E4 (`rulerships.yaml` and `year-lengths.yaml` in the existing Western pack); names the new codes `TARGET_REQUIRED` and `RETURN_NOT_FOUND` | **drafted 2026-11-24, below** | MM.4a |
| **R-6** | E3 (a section 12.12 for `human-design`), E4 (its pack files and schools in 12.8); no E2 (`requires: ['birth']` exists), no new code | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`); the licence stop was answered: ids and numbers only | MM.6 |
| **R-5a** | E3 (a section 12.13 for `vedic`), E4 (its pack files and schools in 12.8); no E2 (`requires: ['birth']` exists), no new code | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`), after R-6; both licence stops answered: ship with sources noted | MM.5a |
| **R-5d** | E3a (12.13: the `ashtakavarga` and `rule_held` blocks, their four options and fixtures), E3b (12.13: the rule read at the as-of instant, **strikable alone**), E4 (the 12.8 bullet: the optional `ashtakavarga.yaml` and `rules.yaml` of `vedic-default`, the pack stays 1.0.0 and its hash stays that of the seven old files); no E2, no new code; one new payload reason, `not_in_pack` | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`); the stops were answered (facts with sources noted; pattern names never shown; no line when a rule does not hold) | MM.5d |
| **R-5c** | E3 (a new section 12.17 for `kp`), E4 (its pack files and schools in 12.8); no E2 (`requires: ['birth']` exists), no new code; **ruling planets are not built** (a departure from contract 6.6, owner question 1) | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`); ruling planets and Swiss mode 45 stay out | MM.5c |
| **R-5b** | E3 (12.13: the divisional-charts block, `vargas`, with its options, the closed vocabulary of rules, the payload, the render, the egress and the fixtures), E4 (the 12.8 bullet: the optional `vargas.yaml` of `vedic-default`, the pack stays 1.0.0 and its hash stays that of the seven old files); no E2, no new code; one new payload reason, `not_in_pack` (shared with R-5d) | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`); the licence stop was answered: ship as facts with sources noted | MM.5b |
| R-5b, R-5c, R-5d, R-5f | E3 (one amendment of 12.13 and, for `kp`, a section of its own, per sub-slice that adds options), E4, E2 only if `requires` needs a value | after their evidence steps | MM.5b to MM.5d, MM.5f |
| **R-3c** | E2 (`requires` gains `'spelling'`), E3a and E3b (sections 12.15 for `numerology` and 12.16 for `gematria`), E4a and E4b (their pack files and schools in 12.8), **E5a (the `spellings` row of the 5.9 entity table), E5b (Appendix A.10 `spellings`)**, **E6a, E6b, E6c (the 10.5 name-derived rule)**; new codes `SPELLING_REQUIRED` and `SPELLING_UNSUPPORTED` (provider) and, at save, `SPELLING_INVALID` | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`), with `corepack pnpm schemas:sync` in the same step; the personal year, month and day are entered in a browser panel | MM.3c |
| **R-7** | E2 (`requires` gains `'property'`), E3 (a section 12.14 for `feng-shui`), E4 (its pack files and schools in 12.8), **E5a (the `property` row of the 5.9 entity table), E5b (Appendix A.10 `property`)**; new codes `FACING_REQUIRED` and `PERIOD_REQUIRED` (provider) and, at save, `FACING_INVALID`, `PERIOD_INVALID` and `PROPERTY_NOT_ALLOWED` | **applied 2026-11-26** on the owner's authorisation (`spec-edit-log.md`), with `corepack pnpm schemas:sync` in the same step; the target date of the annual stars is a Settings field `charts.feng_shui.target` | MM.7 |
| **R-3a4** | E3a (12.9 payload: `labels` no longer last, the new last key `dreamspell`), E3b (12.9 renderer: a ninth section and prompt variable headed with the owner's label; the egress sentence), E3c (12.9 fixtures), E4 (the 12.8 Mesoamerican bullet: the optional `dreamspell.yaml`, the `draft` Guide table, the schools `occult-same-tone` and `traditional-names`); no E2, no new code, no schema; the payload reasons `leap_day` and `not_in_pack` | **applied 2026-11-29** on the owner's authorisation by name ("Authorise R-3a4, named Dreamspell"; `spec-edit-log.md`) | the Dreamspell cross of the diagrams plan (`mm-diagrams-status.md`, build slice D-2) |
| **R-CD1** | E1 (6.6: the adapters `chart-style` and `chart-diagram`), E2 (12.8: one bullet on diagram packs), E3 (a new section 12.18 for diagram packs), E4 (5.13: the `chart_ref` field list), E5 (10.5: one sentence); no A.15 and no schema, no mirror or `share_pack` text (a separate round R-CD2 that the owner has not authorised), no new provider code; the export refusal `DIAGRAM_PACK_UNKNOWN` is named in 12.18 | **applied 2026-11-30** on the owner's authorisation, a blanket reply to a question that named R-CD1 ("Yes I authorize all works"; `spec-edit-log.md`) | CP phase 3 of the chart plugins (`docs/adr/0134-cp-diagram-packs.md`: the export route, the record and footer, the import review, the picker) |
| **R-CD2** | E1 (6.1: the Export bullet), E2 (6.9: one sentence on a deck), E3 (12.18: the Sharing bullet), E4 (14.2: the backup keeps every pack), E5 (14.3: a paragraph on packs that are not shared); the mirror skips the files of a deck whose `share_pack` is false and of a diagram pack whose `share_pack` is false or that has a `personal` credit, and leaves a stub; no schema, nothing in README.md | **drafted 2026-11-30, not applied.** The coordinator's message relays the owner's answer "Authorise R-CD2, packs and decks (Recommended)"; this writer saw the relay and not the owner's reply (see the round) | the mirror writer of CP phase 3 (`apps/server/src/mirror/export.ts` and `import.ts`) |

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

## Round R-5a

Status: proposal for the owner, drafted 2026-11-26 from `docs/handoffs/mm-5a-status.md` (the MM.5a evidence step). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
**Apply it after R-6** (and so after R-0, R-3a, R-3b, R-4a and R-4b, which are applied, and after R-4a2, R-4b2 and R-6, which are drafted): E3 is inserted after the last line of section 12.12, the section that R-6 adds (the line that starts `- **Human Design fixtures.**`), and E4 after the bullet that R-6 adds to 12.8 (the line that starts `- **MM chart-data packs: Human Design (§12.12).**`). The chain is R-6, then R-5a; R-5a cannot be applied alone, and if the owner strikes R-6 the two anchors move (to `- **Timing fixtures.**` and `- **MM chart-data packs: fixed stars (§12.4).**`) and the section is numbered 12.12.
**The two licence stops of the status file (questions 1 and 2) are answered before this round is authorised.** The text is drafted on their recommended answers (a): the dignity, dasha and nakshatra tables are shipped as facts with their sources named, and so are the day-part and choghadiya tables. Section 12.13 asserts a rule only where the status file marks a source CONFIRMED, and otherwise names the choice as the pack's.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12, after 12.12 | A new section 12.13 for `vedic` |
| E4 | SPEC 12.8 | A bullet after the last MM pack bullet (Human Design): the files and schools of `vedic-default` |
| E2 | SPEC 12.1 | None: `requires: ['birth']` already exists |
| E8 | SPEC 6.6 | None: `vedic` is already in the planned adapters list, which says each is added when it ships |

**New codes: none.** Every error of the section is an existing code (`mm-5a-status.md` 8.1). Three part-level reason strings, one of them new (`location_required` and `place_withheld` exist in 12.4; `no_sunrise` is new), live inside the payload and are not error codes.

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-5a-status.md` section 11. The text below is drafted on the recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | Licence: the dignity, dasha and nakshatra tables | (b) removes the dignity rows, the `dignity` key, the `sign-wide` school and the Yogini table from E3 and E4; (c) removes the numeric dasha as well |
| 2 | Licence: day parts and choghadiya | the panchang bullet and the `day` part of the payload bullet in E3 (`parts`, `choghadiya`); the day-part and choghadiya words of E4 |
| 3 | The dignity of Rahu and Ketu | E3 positions bullet ("Rahu and Ketu have no row"); E4 (a node table) |
| 4 | The dignity reading | E3 schools bullet (`sign-wide`) and E4 (two tables) |
| 5 | The node | E3 options bullet (`node`, default `true`) |
| 6 | Abhijit | none while "not built"; (b) adds a nakshatra table, a school and a payload clause |
| 7 | The order of the last two fixed karanas | E3 schools bullet (`surya-siddhanta-karana`) and panchang bullet; E4 |
| 8 | The Yamaganda table | E4 only (the pack's table) |
| 9 | The weekday boundary and a chart with no place | E3 options (`day_begins`), applicability and panchang bullets |
| 10 | The sunrise convention | E3 panchang bullet ("the Sun's upper limb at the horizon with refraction"); (b) adds an option and a kernel change |
| 11 | Houses | E3 options and houses bullets |
| 12 | The ayanamsa modes | E3 options bullet |
| 13 | The length of a dasha year | E3 options bullet (`year_length`, default `sidereal`); E4 |
| 14 | Dasha systems and the Yogini horizon | E3 options, dasha and schools bullets; E4; (b) adds Ashtottari |
| 15 | The finer dasha levels and the as-of instant | E3 input, options, dasha and payload bullets (`dasha_levels`, `running`); (b) removes `running` and the as-of input |
| 16 | The instant of the panchang | E3 panchang bullet ("read at the instant of birth") |
| 17 | Which bodies | E3 output bullet (the nine grahas) |
| 18 | A glossary, an (i) button | none |
| 19 | The pack licence | none (12.8 holds no licence line) |
| 20 | Names with value in the tradition's sense | E3 output bullet (the last sentence) |

### Drafting choices (no numbered question; the owner may strike any)

1. The section is numbered **12.13** and goes after 12.12; the 12.8 pack text is a **new** bullet after the last MM pack bullet, so no earlier bullet is edited.
2. Prompt variables are named by payload key (`{{vedic.grahas}}` and so on) for the five sections of the render plus `footer`: the contract (5.1) fixes "one per payload section plus `footer`", and `library`, `options`, `pack` and `labels` have no section of their own; the template parser accepts the prefix `vedic` (`SEGMENT` in `packages/core/src/prompts/template.ts:39`).
3. `library` is a record of library name to version, as 12.10 words it: the ephemeris backend and `astronomy-engine` when a sun time was computed.
4. **Departures from contract 6.6, each recorded in `mm-5a-status.md` section 10:** (a) the `running` chain of periods at the as-of instant, which makes the payload depend on the as-of instant as the Western transit does and the stored tree stop at level 3; (b) the option `day_begins`; (c) two schools beyond `dasha_system`, `sign-wide` and `surya-siddhanta-karana`, each from a difference between texts; (d) two pack files beyond the contract's list, `rashi.yaml` and `year-lengths.yaml`; (e) the place-derived panchang parts grouped under `day`.
5. The last key, `labels`, is in the payload bullet from the start, as R-3a2 and R-3b2 amend 12.9 and 12.10 afterwards: `render(payload, locale)` has no pack, so the names it shows travel in the payload.
6. The section names no rule where no source was read to state it: the choice of the pack's dignity reading, of the node and of the house system are options and schools, not statements that one of them is the convention.
7. An `approximate` time is computed and flagged, as 12.4 and 12.12 do; a date-only birth is `BIRTH_TIME_UNKNOWN`.
8. The panchang is read at the instant of birth, not at sunrise (status question 16).
9. The span 1000 to 3000 applies to the birth only; a dasha runs past it by arithmetic.
10. The kinds of rows and the closed values (the four dignity names, the one sub-period start `parent`, the two conventions) are named in the pack bullet and not as YAML keys in 12.13.

### E3. SPEC section 12: the Vedic provider

**Where:** section 12, directly after the line that starts `- **Human Design fixtures.**` (the last bullet of 12.12, added by R-6; the blank line and the `---` after it stay).

**Insert** (a blank line, then this section):

````text
### 12.13 Vedic provider (`vedic`, v1)

- Output: the sidereal facts of an entity's birth. For nine grahas (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu and Ketu): the longitude in the sidereal zodiac, the rashi (the sign of 30 degrees) and the degree in it, the nakshatra (one of 27 parts of 13 degrees 20 minutes) with its pada (a quarter of it, 3 degrees 20 minutes) and the lord of the nakshatra, a retrograde flag, the house and a dignity name; the Ascendant (the lagna) and the twelve houses; a dasha, the periods that the lords of a table rule in turn; and the panchang of the birth moment (tithi, nakshatra, yoga, karana, weekday, sunrise and sunset, hora, choghadiya, and the windows of Rahu Kaal, Gulika and Yamaganda). Names and numbers only: nothing says what a placement, a dignity, a period or a panchang element means (P2). A dignity is a name from the pack (`exalted`, `debilitated`, `moolatrikona` or `own`), shown with no added sentence; a slot or a window has the tradition's own name and no gloss.
- Switch and applicability: off until switched on, `charts.vedic.enabled` (§5.13, §12.8); while it is off the provider is not computed, shown, bundled, exported or returned over MCP. It applies to entities only. `requires: ['birth']`; the time of day is needed: a person with no birth gets `BIRTH_REQUIRED`, a birth with no known time (a date only, or unknown) gets `BIRTH_TIME_UNKNOWN`, and an `approximate` time is computed and flagged, as in §12.4. No gender is read. The place is optional: without one the chart still has the positions, the nakshatras, the dasha and the panchang of the moment, and each part that needs a place (the Ascendant, the houses, the house of each graha, the weekday under `sunrise`, the sunrise and sunset, and what is counted from them) is `{ status: 'unavailable', reason }` with `location_required`, `place_withheld` (§10.5) or `no_sunrise` (no sunrise that day at that place, polar day or night), and says why, as the houses of §12.4 do. The sidereal zodiac, the lunar nodes and the houses need the Swiss backend: on the astronomy-engine fallback the whole chart is `EPHEMERIS_UNAVAILABLE`, never a chart without Rahu and Ketu.
- Input: the instant `birth.datetime` and, for the parts that need a place, `birth.location`; the as-of instant of §12.4 for one block, `running`. Supported dates: the years 1000 to 3000 for the birth, else `DATE_OUT_OF_RANGE`; the dates of a dasha are arithmetic and may fall later.
- Options (recorded in the snapshot, chosen in Settings, §12.8): `ayanamsa` (`lahiri`, the default, `fagan-bradley`, `raman`, `krishnamurti`, `j2000` or `true-citra`), `node` (`true`, the default, or `mean`), `house_system` (`whole-sign`, the default, or `equal`), `dasha_system` (the id of a dasha table of the pack: `vimshottari`, the default, or `yogini`), `dasha_levels` (1 to 5, the default 3; levels 4 and 5 are marked "not in common use"), `year_length` (a row of the pack: `sidereal`, the default, `julian`, `tropical` or `savana`), `day_begins` (`sunrise`, the default, or `midnight`; it decides only the weekday) and `school`; any other value is `OPTION_INVALID`.
- Positions: a sidereal longitude is the ecliptic longitude of date minus the ayanamsa of the chosen mode at the instant, as §12.4 computes it. Rahu is the chosen lunar node and Ketu is Rahu plus 180 degrees; a graha is retrograde when its speed is below 0, as in §12.4. The rashi is the sign of 30 degrees counted from 0 degrees; the nakshatra and the pada are the parts of a circle divided into 27 parts of 13 degrees 20 minutes, each into 4 padas; a longitude on a boundary belongs to the later part. The lord of a nakshatra is the lord at its position in the ring of the chosen dasha table. The dignity of a graha is the name of the first row of its table in the pack that holds for its rashi and degree, and is `null` if none holds; Rahu and Ketu have no row.
- Houses (they need the place): with `whole-sign` the first house is the whole sign of the Ascendant and each house is a sign; with `equal` the houses are of 30 degrees from the Ascendant degree. The house of a graha is the house that holds its longitude. Any other system is `OPTION_INVALID`.
- Dasha: the pack's table is a ring of lords with their years. The first period belongs to the lord of the Moon's nakshatra and began before the birth, by the part of the nakshatra that the Moon had crossed times the lord's years, so that the part of its years not yet passed is the balance at birth; the other lords follow in ring order, one pass through the ring. A year is the `year_length` in days. A period of the next level is the length of its parent times the sub-lord's years over the table's total, the sub-lords in ring order from the parent's own lord. The payload keeps the tree to the level `min(dasha_levels, 3)` and, in `running`, the chain of the periods that hold the as-of instant, one for each level up to `dasha_levels` (`null` when the instant lies outside the pass); a tree to level 4 or 5 is never stored. Instants are UTC to the second.
- Panchang, read at the instant of birth: the tithi is the Moon's elongation from the Sun in parts of 12 degrees (1 to 30, a bright half and a dark half), the karana is half a tithi (1 to 60; the pack's table names them and declares the order of the last two fixed ones), the yoga is the sum of the sidereal longitudes of the Sun and the Moon in parts of 13 degrees 20 minutes (1 to 27) and the nakshatra is the Moon's. The Hindu day begins at sunrise, the Sun's upper limb at the horizon with refraction (§12.10), taken as the first rise after the Sun's lower transit of the civil day; the weekday is that of the Vedic day that holds the birth, or of the civil date under `day_begins: midnight`. From the sunrise, the sunset and the next sunrise the pack's tables give the hora (24 planetary hours, twelve unequal hours of the day and twelve of the night, the first ruled by the lord of the day and the others in the pack's order), the choghadiya slot (eight equal slots of the day and of the night, named by the pack's cycle and by the opener of the weekday) and the windows of Rahu Kaal, Gulika and Yamaganda (the part of the eight equal parts of the day that the pack gives for the weekday). The payload gives the windows and says nothing about whether the birth lies inside one.
- Schools: `default` (Vimshottari; the dignity ranges as the text divides a sign; the last two fixed karanas as in present practice; `day_begins: sunrise`), `yogini` (the Yogini dasha), `sign-wide` (the exaltation of the Moon in Taurus and of Mercury in Virgo taken for the whole sign) and `surya-siddhanta-karana` (the last two fixed karanas the other way round). A school names the tables it changes and presets the conventions it lists; a value the person set wins over the school (§12.8).
- Payload (keys in this order): `grahas` (nine rows, each `body`, `longitude`, `rashi`, `degree`, `nakshatra`, `pada`, `nakshatra_lord`, `retrograde`, `house` or `null`, `dignity` or `null`), `lagna` (the Ascendant with its rashi, degree, nakshatra, pada and lord, or unavailable), `houses` (the `system` and the twelve cusps, or unavailable), `dasha` (`system`, `year_length`, `birth_lord`, `balance`, `levels`, `periods`, `running`), `panchang` (`tithi`, `nakshatra`, `yoga`, `karana`, `vara`, and `day` with `sunrise`, `sunset`, `next_sunrise`, `hora`, `choghadiya` and `parts`, or unavailable), `library` (the versions of the libraries used: the ephemeris backend and, when a sun time was computed, `astronomy-engine`), `options` (with the ayanamsa in degrees at the birth instant) and `pack` (`{ id@version, hash, school }`), and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). Every id is a pack key.
- Renderer: Markdown with one section for each of `grahas`, `lagna`, `houses`, `dasha` and `panchang`, each instant in its own table cell or in the `T` form and each number in its own cell (two dates or two longitudes with a space between them are read as a telephone number by the redactor, §10.5), ending with the 12.1 footer, `Computed by vedic v1. This is a calculation, not an interpretation.` The `dasha` section lists the periods of the first two levels and the running chain. The sections are also prompt variables, `{{vedic.grahas}}`, `{{vedic.lagna}}`, `{{vedic.houses}}`, `{{vedic.dasha}}`, `{{vedic.panchang}}` and `{{vedic.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Egress (§10.5): the dasha dates give the instant of birth to within minutes, so **every part is birth data** and leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. The parts that depend on the birth place (the Ascendant, the houses, the house of each graha, the weekday under `sunrise`, and everything counted from the sunrise) also pass the place gate (profile `none`, or `keep_locations` on); without it each is `{ status: 'unavailable', reason: 'place_withheld' }`, every `house` is `null`, nothing is computed from the place and no part is replaced by a reading that needs no place. A stored snapshot is read through the same gates.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` and `EPHEMERIS_UNAVAILABLE`; no new code. A chart that cannot be computed is a typed state, never a guess.
- **Vedic fixtures.** The Lahiri ayanamsa at 2019-01-01 0h UT is 24 degrees 7 minutes 5.9864 seconds in the Indian Astronomical Ephemeris, as the Swiss Ephemeris documentation prints it; the library of the provider gives it to within 0.2 arcsecond. A longitude is cut into a rashi, a nakshatra and a pada by hand in the tests, with the steps written out (0 degrees is Mesha and the first pada of Ashvini, 120 degrees is Simha and the first pada of Magha); the tithi, yoga and karana of two longitude pairs are worked by hand (a Moon at 14 degrees 43 minutes of Leo and a Sun at 28 degrees 13 minutes of Capricorn give tithi 17, karana 33 and yoga 6); the 27 yoga names and the order of the fixed karanas are those of Burgess's 1860 translation of the Surya-Siddhanta and of Sewell and Dikshit's Indian Calendar of 1896; the periods of a Vimshottari dasha are worked by hand from a Moon longitude, with the balance, under each year length of the pack (a Moon at 140.90938 degrees in the Lahiri zodiac is in Purva Phalguni, pada 3, and its first period is Venus with a balance of 8.6359 years). Every fixture that rests on the ephemeris (a chart, a sunrise, a day division) is computed on more than one path and is not a published value; the test says so.
````

### E4. SPEC 12.8: the pack files and schools

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: Human Design (§12.12).**` (the last MM pack bullet, added by R-6).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: Vedic (§12.13).** `vedic-default` (adapter `vedic`): `rashi.yaml` (the twelve names), `nakshatras.yaml` (the 27 names and the division into padas), `dignities.yaml` (rows of a graha, a sign, a range of degrees and a dignity name, in two tables, by degrees and by the whole sign, none for Rahu and Ketu), `dasha.yaml` (the Vimshottari and Yogini tables: a ring of lords with their years, the position of the lord of the first nakshatra and the start of the sub-periods; the 120-year and the 36-year totals are asserted by a test), `year-lengths.yaml` (four lengths of a year in days), `panchang.yaml` (the tithi, yoga and karana names with two orders of the last fixed karanas, the weekdays, the cycle of the hours, the part of the day of Rahu Kaal, Gulika and Yamaganda for each weekday, and the choghadiya cycles with their openers) and `schools.yaml` (`default`, `yogini`, `sign-wide` and `surya-siddhanta-karana`, each naming the tables it changes and presetting its conventions). Names and numbers only: the built-in pack holds no meaning of a placement, a dignity, a period or a slot, and every table has a `source` note. The loader refuses a dasha ring whose years do not total the table's total or whose first nakshatra lord is not in the ring, a dignity row with a sign outside 1 to 12 or a range outside 0 to 30, a karana table with a fixed karana outside 1 to 60 or listed twice, a part of the day outside 1 to 8, a choghadiya opener outside 0 to 6, a list of weekdays that is not seven long, a year length outside 300 to 400, and a school that names a table the pack lacks (`CHART_DATA_INVALID`).
````

### Validated on a copy

On 2026-11-26, `docs/handoffs/mm-apply-rounds.py R-5a` applied E3 and E4 of this round to a copy of the current SPEC.md and README.md in a scratchpad directory (a venv with pyyaml and jsonschema; `MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in `mm-status.md`; the script gained `'R-5a'` after `'R-6'` in `ORDER` and the two anchors of this round in `SPEC`). The edits are parsed out of this file, so what was checked is what the owner reads. R-4a2, R-4b2 and R-6, which are drafted and not applied, are applied first in the copy, as the script does; that is expected. The originals were not touched (`git status` shows no change to SPEC.md, README.md or `schemas/`).
- Each anchor matched exactly one line at the moment it was applied (`- **Human Design fixtures.**`, which only R-6 creates, and `- **MM chart-data packs: Human Design (§12.12).**`, likewise), and again on the finished copy; the inserted text occurs once. In the copy 12.13 stands after 12.12 and before the `---` that precedes section 13, and the Vedic pack bullet is the last of the MM pack bullets of 12.8.
- Diff against the current SPEC.md: 36 lines added or changed and 2 changed. R-4a2 and R-4b2 replace one line each, R-6 adds 16 lines and this round adds 18 (the section with its blank line, 17 lines, and the E4 bullet). README.md is unchanged.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy up to R-5a both exit 0 with `problems: 0`, with the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown) and the same typed documents. The English P2 word list of the script: 0 hits in the text of R-4a2, R-4b2, R-6 and R-5a. A second scan of 12.13 alone for you, will, shall, should, going to, ought to, lucky, good, bad, strong, weak, auspicious, benefic, malefic, favour, fortun, best and must found none.
- Not run: `schemas:check` (no Appendix A text is touched).

### Authorisation

R-5a anchors on lines that R-6 inserts, so **R-6 must be applied before R-5a**. After the owner answers questions 1 and 2 of `mm-5a-status.md`, the owner can paste:

"Round R-5a of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted."

## Round R-7

Status: proposal for the owner, drafted 2026-11-26 from `docs/handoffs/mm-7-status.md` (the MM.7 evidence step). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
**The chain is R-6, R-5a, R-7.** E3 is inserted after the last line of section 12.13, the section that R-5a adds (the line that starts `- **Vedic fixtures.**`), and E4 after the bullet that R-5a adds to 12.8 (the line that starts `- **MM chart-data packs: Vedic (§12.13).**`); the section is numbered 12.14. R-7 cannot be applied before R-6 and R-5a. If the owner strikes R-5a, the two anchors move (to `- **Human Design fixtures.**` and `- **MM chart-data packs: Human Design (§12.12).**`) and the section is numbered 12.13; if R-6 is struck as well they move to `- **Timing fixtures.**` and `- **MM chart-data packs: fixed stars (§12.4).**` and the section is 12.12. E2, E5a and E5b anchor on text that no other drafted round touches, with one exception: **R-3c, when it is drafted, replaces the same `requires` line as E2** (its Old text then carries both `'spelling'` and `'property'`), so the second of the two to be applied is re-cut.
**Unlike the rounds before it, R-7 edits normative text: a row of the entity table in 5.9 (E5a) and the JSON Schema of Appendix A.10 (E5b).** `schemas/entity.v1.json` is generated from A.10 (`corepack pnpm schemas:sync`, ADR-0002) and has `additionalProperties: false`: applying E5b needs the sync and a commit of the regenerated `schemas/entity.v1.json` **in the same step**, or `corepack pnpm schemas:check` (part of `check`) is red for everyone. The build of MM.7.1 (`property` facts) cannot go green before that (contract 2.2).
**Two stops of the status file come before this round is authorised:** owner question 10 (where the annual date is typed, an interface the plan did not foresee) and questions 5 and 6 (value-laden names, plan Q23). The text is drafted on their recommended answers.

| Edit | Where | What |
|---|---|---|
| E2 | SPEC 12.1 | The `requires` list of the interface gains `'property'` |
| E3 | SPEC 12, after 12.13 | A new section 12.14 for `feng-shui` |
| E4 | SPEC 12.8 | A bullet after the last MM pack bullet (Vedic): the files and schools of `feng-shui-default` |
| E5a | SPEC 5.9 | A row `property` after the `gender` row of the entity table |
| E5b | SPEC Appendix A.10 | A `property` object in the `properties` of `entity.v1.json` |
| E8 | SPEC 6.6 | None: `feng-shui` is already in the planned adapters list, which says each is added when it ships |

**New codes:** `FACING_REQUIRED` and `PERIOD_REQUIRED` (provider, named in E3); at save, `FACING_INVALID`, `PERIOD_INVALID` and `PROPERTY_NOT_ALLOWED` (named in E5a). Every other error of the section is an existing code (`mm-7-status.md` 9.1).

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-7-status.md` section 12. The text below is drafted on the recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | Fixtures checked against CC BY-SA text | E3 fixtures bullet (the sentences on the recomputed charts and the whole comparison); (b) or (c) rewords them |
| 2 | The Kua formula | E3 Kua bullet |
| 3 | The year boundary | E3 year, options and schools bullets; E4 (the school `lunar-new-year`); a third value adds a word to each |
| 4 | The rule for a raw 5 | E3 Kua bullet; E4 (the `five` row of `mansions.yaml`) |
| 5 | The names of the eight mansions | E3 output and payload bullets (`mansions` rows carry name ids); (b) removes the names |
| 6 | Tai Sui, Three Killings, Five Yellow | E3 annual and payload bullets; E4 (`killings.yaml`); (b) removes the names and keeps positions; (c) removes the Tai Sui, the Three Killings and `star_5_palace` |
| 7 | The replacement star | E3 plates, schools and fixtures bullets (the sentences "no replacement star is applied"); (b) adds a school and a table to E4 |
| 8 | The flight-direction and star-5 rules (fitted) | E3 plates bullet; (b) removes `flying_stars` from E3 and E4 (`mountains.yaml`, `stars.yaml`, `periods.yaml`) |
| 9 | Periods | E3 period bullet |
| 10 | **Where the annual date is typed (stop)** | E3 input, options, annual, payload and renderer bullets; (b) moves `annual` out of the provider into a view of its own (a section like 12.11); (c) reads the as-of date |
| 11 | Annual and monthly stars by arithmetic | E3 annual bullet |
| 12 | New codes and the type of the entity | E3 applicability and errors bullets; E5a (`PROPERTY_NOT_ALLOWED`) |
| 13 | The facing and the spans | E3 input and plates bullets; E4 (`mountains.yaml`); E5a and E5b (360 is refused) |
| 14 | Where `property` may leave | E3 egress bullet; the last sentence of E5a |
| 15 | Supported dates | E3 input bullet |
| 16 | Glossary; the pack licence | None (12.8 holds no licence line) |

### Drafting choices (no numbered question; the owner may strike any)

1. The section is numbered **12.14** and goes after 12.13; the 12.8 pack text is a **new** bullet after the last MM pack bullet, so no earlier bullet is edited.
2. E2 changes the one line of the interface's code block that lists `requires`; the comment on `id` in the same block is not edited (R-0's E8 carries the planned ids).
3. E5a inserts one row after `gender`; E5b adds one key before `stories` in A.10. The cross-field rule (the object only on an entity of type `property`) is **not** in the JSON Schema: the Zod schema is stricter, as for `client`, and the parity test lists the case as Zod-stricter.
4. `property` is optional and nullable in the schema, like `birth`; `property: null` and an absent key mean the same.
5. Prompt variables are named by payload block (`{{feng_shui.kua}}` and so on): the contract (5.1) fixes "one per payload section plus `footer`", and the template parser accepts underscores in a segment (`SEGMENT` in `packages/core/src/prompts/template.ts:39`).
6. `library` is a record of library name to version, as 12.10 and 12.13 word it (here only the calendar library).
7. The last key, `labels`, is in the payload bullet from the start, as R-5a words it.
8. The supported dates (1582-10-15 to 2400-12-31) are those of §12.9; the calendar library counts earlier dates in the Julian calendar.
9. A facing of exactly 360 is refused, so each compass reading has one value; a typed facing is never rounded or wrapped.
10. The `target` is a string typed in Settings and is validated there (`YYYY` or a real `YYYY-MM-DD`); an empty field is the same as no `target`.
11. The original chart is the only chart: the section says that no replacement star is applied and names no school for it.

### E2. SPEC 12.1: the `requires` list

**Where:** section 12.1, the code block of the `ContextProvider` interface, the line that starts `  requires: Array<'datetime'`.

**Old:**

````text
  requires: Array<'datetime' | 'location' | 'birth' | 'gender'>;
````

**New:**

````text
  requires: Array<'datetime' | 'location' | 'birth' | 'gender' | 'property'>;
````

### E3. SPEC section 12: the Feng Shui provider

**Where:** section 12, directly after the line that starts `- **Vedic fixtures.**` (the last bullet of 12.13, added by R-5a; the blank line and the `---` after it stay).

**Insert** (a blank line, then this section):

````text
### 12.14 Feng Shui provider (`feng-shui`, v1)

- Output: the Feng Shui facts of an entity, in up to three blocks. `kua`, for an entity with a birth date and a gender: the Kua number from the year of birth and the gender, its trigram and group (east or west), and the compass direction of each of the eight mansions. `flying_stars`, for an entity of type `property` with a facing: the base plate, the mountain plate and the water plate of the Flying Stars, from a period and a facing in degrees as measured with a compass, over the 24 mountains. `annual`, for a year or a date that the person types: the annual star in the centre with its plate, the palace that holds the star 5, the Tai Sui, the three positions of the Three Killings and, for a date, the star of the month. Names and numbers only (P2): nothing says what a direction, a mansion, a star, a mountain, a period or a year means; the names of the mansions, the Tai Sui, the Three Killings and the star 5 are the tradition's own and are shown as names with no added sentence; the pack stores no ranking of any name.
- Switch and applicability: off until switched on, `charts.feng_shui.enabled` (§5.13, §12.8); while it is off the provider is not computed, shown, bundled, exported or returned over MCP. It applies to entities only. `requires: ['birth', 'gender', 'property']` documents the inputs; the check is made for each block. `kua` needs a birth date and a gender (`other` follows the setting `gender_other_as` of §12.5, which this provider reads too, else `GENDER_UNSUPPORTED`); `flying_stars` needs `property.facing_degrees` and a period, from `property.period` or else from the date in `birth.datetime`; `annual` needs the `target`. A block that cannot be computed is `{ status: 'unavailable', reason }` in the payload. The chart is computed when `kua` or `flying_stars` can be; otherwise it is a typed state with the code of the missing input: for an entity of type `property`, `FACING_REQUIRED` (no facing) or `PERIOD_REQUIRED` (a facing, and neither a typed period nor a birth); for any other type, `GENDER_REQUIRED` or `BIRTH_REQUIRED`. No place is read.
- Input: `birth.datetime`, read on a UTC+8 clock, for the year and the period; `property.facing_degrees`, a number from 0 up to but not including 360, taken as the person measured it with a compass, with no correction for magnetic declination (the render says so); `property.period`, 1 to 9; and the `target`, a year (`YYYY`) or a date (`YYYY-MM-DD`) typed in Settings, with no default. Supported dates: 1582-10-15 to 2400-12-31, for the birth and for the target, else `DATE_OUT_OF_RANGE`.
- Options (recorded in the snapshot, chosen in Settings, §12.8): `year_boundary` (`lichun`, the default, or `lunar_new_year`), `target` and `school`; any other value is `OPTION_INVALID`.
- The year: the Kua year and the period turn at the instant of 立春, when the Sun's apparent ecliptic longitude reaches 315 degrees; `lunar_new_year` turns the Kua year at the first day of the first lunar month. The instants are those of the calendar library of §12.2, on a UTC+8 clock. A birth whose civil date, in its own time zone as typed, is the date of 立春 in that zone and whose time of day is not known (a date only, or unknown) has no Kua year, so `kua` is `unavailable` with `birth_time_unknown`; the period is `unavailable` for it only when the periods before and after the instant differ. An `approximate` time is computed and flagged, as in §12.4. A `target` has no time of day, so its year and its month turn at 00:00 of the date of 立春 and of the date of each 節 (the first term of each month).
- Kua: for a man the number is 11 minus the year, for a woman the year plus 4, each taken modulo 9 into 1 to 9 (a multiple of 9 is 9), which is the same as adding the digits of the year until one digit is left. A raw 5 is replaced by the row of the pack (2 for a man, 8 for a woman) and the payload says it was converted. The row of the number gives the trigram, the group (1, 3, 4 and 9 east; 2, 6, 7 and 8 west) and the eight directions.
- Mountains and plates: the 24 mountains are 15 degrees wide, clockwise from North, with 子 centred on 0 degrees; a span includes its first edge, so a facing on an edge belongs to the later mountain. The sitting mountain is the opposite one. The base plate of a period has the period in the centre and the next numbers (9 is followed by 1) along the path NW, W, NE, S, N, SW, E, SE. The mountain star is the base star of the palace of the sitting mountain and the water star the base star of the palace of the facing mountain; each is the centre of a plate of its own, flown along the same path forward (increasing) or in reverse (decreasing). A plate with the star `s` in its centre flies forward when the mountain in the palace numbered `s` that stands at the same position (first, second or third in its palace) as the sitting mountain, for the mountain plate, or as the facing mountain, for the water plate, is yang, and in reverse when it is yin; for `s` = 5 the palace is the one numbered like the period. The polarity of each mountain is data of the pack. This is the original chart: no replacement star is applied, and no table of one was found.
- The period: `property.period`, or else the period of the 立春 year `Y` of `birth.datetime`, which is `floor((Y - 1864) / 20)` modulo 9, plus 1: the instant 2024-02-04 16:27 on a UTC+8 clock begins period 9 and 2044-02-04 12:44 begins the next period 1. The date that counts, completion or move-in, is the date the person typed.
- Annual: for the 立春 year `Y` of the `target`, the centre star is 3 minus `Y - 2024`, taken into 1 to 9 modulo 9, and its plate is flown forward along the path; the palace that holds the star 5 is given. The Tai Sui stands on the mountain of the year's own branch (the branch is `Y - 4` modulo 12, 子 first). The Three Killings are three branches, named 劫煞, 災煞 and 歲煞, which are the branch opposite the cardinal branch of the year's triad (申子辰, 寅午戌, 巳酉丑 or 亥卯未) and the branch on each side of it; each is given with its mountain and its palace. For a date, the centre star of the month is, in the first month (寅), 8 for a year of 子, 午, 卯 or 酉, 5 for a year of 辰, 戌, 丑 or 未 and 2 for a year of 寅, 申, 巳 or 亥, and one less in each later month, taken into 1 to 9, and its plate is flown forward.
- Schools: `default` (the year turns at 立春) and `lunar-new-year` (the Kua year turns at the lunar new year). A school names one table of each kind and presets `year_boundary`; a value the person set wins over the school (§12.8). There is no school for the replacement star.
- Payload (keys in this order): `kua` (`status`, `year`, `year_boundary`, `raw`, `number`, `converted`, `trigram`, `group` and `mansions`, eight rows of a name id and a direction in the order N, NE, E, SE, S, SW, W, NW), `flying_stars` (`status`, `facing` with `degrees`, `mountain`, `palace` and `reading`, which is always `compass`, `sitting` with `mountain` and `palace`, `period` with `number` and `source` (`typed` or `date`), `mountain_plate` and `water_plate` each with `centre` and `direction`, and `palaces`, nine rows of `palace`, `base`, `mountain` and `water` in the order SE, S, SW, E, centre, W, NE, N, NW), `annual` (`status`, `target`, `year`, `centre_star`, `palaces` (nine rows of `palace` and `star`), `star_5_palace`, `tai_sui` with `branch`, `mountain` and `palace`, `three_killings` (three rows of `id`, `branch`, `mountain` and `palace`) and, for a date, `month` with `index`, `branch`, `centre_star` and `palaces`), then `library` (the version of the calendar library), `options` and `pack` (`{ id@version, hash, school }`), and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). A block that cannot be computed is `{ status: 'unavailable', reason }` with the reason of its code, or `target_required` for `annual` when no target is typed. Every id is a pack key.
- Renderer: Markdown with one section for each of `kua`, `flying_stars` and `annual`, each palace and each number in its own table cell and no run of numbers (a row of digits with spaces, or two numbers joined by a hyphen, is read as a telephone number by the redactor, §10.5), ending with the 12.1 footer, `Computed by feng-shui v1. This is a calculation, not an interpretation.` The facing line says that it is a compass reading with no correction for magnetic declination. The sections are also prompt variables, `{{feng_shui.kua}}`, `{{feng_shui.flying_stars}}`, `{{feng_shui.annual}}` and `{{feng_shui.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Egress (§10.5): every part is birth data or derived from a property fact that the person typed, so it leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. No place is read, so the place gate has nothing to withhold here. The property fact itself is not part of the bundle's entity block or of the MCP entity reads.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`, `TARGET_REQUIRED` and two new codes, `FACING_REQUIRED` (a property with no facing) and `PERIOD_REQUIRED` (a facing and no period). A chart that cannot be computed is a typed state, never a guess.
- **Feng Shui fixtures.** Worked values of the Kua number that pages publish test the formula (a man born in 1981 has 1 and a man born in 2000 has 9; a woman born in 1973 has 6; in 2005 a boy has 4 and a girl has 2). Three Flying Star charts equal to charts published in the Wikibooks book Feng Shui / Flying Star Feng Shui are recomputed by the tests with the steps written out (period 9 with a facing of 75 degrees; period 9 with a facing of 180 degrees, whose mountain plate has the star 5 in the centre; period 8 with a facing of 45 degrees); the comparison with the 216 charts of that book was made once and is recorded in the status file, and no chart of it is copied. In the calendar library the 立春 of 2024 is 2024-02-04 16:27:07 on a UTC+8 clock, and the instant at which the Sun's longitude is 315 degrees is 16:26:49, so a test uses no instant nearer than a minute to a 立春. Every other fixture is computed on more than one path and is not a published value; the test says so.
````

### E4. SPEC 12.8: the pack files and schools

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: Vedic (§12.13).**` (the last MM pack bullet, added by R-5a).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: Feng Shui (§12.14).** `feng-shui-default` (adapter `feng-shui`): `mansions.yaml` (the eight trigrams with their number and compass, the eight mansion names, the east and west groups, the row for a raw Kua of 5, and for each Kua number its trigram and the direction of each name), `mountains.yaml` (the 24 mountains with their span in degrees, palace, position in the palace and polarity), `stars.yaml` (the nine palaces with their numbers, the flight path, the drawing order, the nine star names, the anchor of the annual star and the first-month star of each group of year branches), `periods.yaml` (the nine periods of 20 years from 1864), `killings.yaml` (the twelve branches with their mountains, the three names and the four triads with their three positions) and `schools.yaml` (`default` and `lunar-new-year`, each naming one table of each kind and presetting `year_boundary`). Names and numbers only: the built-in pack holds no meaning and no ranking of any name, and every table has a `source` note. The loader refuses mansion rows that are not a permutation of the eight directions, spans that overlap, leave a gap or are not 15 degrees wide, a palace without three mountains, periods that are not nine consecutive blocks, triads that do not partition the twelve branches, and a school that names a table the pack lacks (`CHART_DATA_INVALID`).
````

### E5a. SPEC 5.9: the `property` row of the entity table

**Where:** 5.9, the entity table, directly after the row that starts ``| `gender` | enum `female` ``.

**Insert** (one new table row):

````text
| `property` | `{ facing_degrees?, period? }` \| null | Only on an entity of type `property`; any other type refuses it (`PROPERTY_NOT_ALLOWED`). `facing_degrees` is a number from 0 up to but not including 360 (`FACING_INVALID` otherwise), as the person measured it with a compass: the app suggests none and applies no correction for magnetic declination. `period` is an integer from 1 to 9 (`PERIOD_INVALID` otherwise). Read only by the Feng Shui provider (§12.14); it leaves only inside that provider's payload, through the chart gate (§10.5), and the bundle's entity block and the MCP entity reads do not carry it. |
````

### E5b. SPEC Appendix A.10: the `property` object

**Where:** Appendix A.10, in the `properties` of `entity.v1.json`, directly before the key `"stories"`.

**Old:**

````text
    "stories": {
      "type": "array",
````

**New:**

````text
    "property": {
      "type": ["object", "null"],
      "properties": {
        "facing_degrees": { "type": "number", "minimum": 0, "exclusiveMaximum": 360, "description": "As measured with a compass, in degrees clockwise from North; the app corrects nothing for magnetic declination." },
        "period": { "type": "integer", "minimum": 1, "maximum": 9 }
      },
      "additionalProperties": false
    },
    "stories": {
      "type": "array",
````

### Validated on a copy

On 2026-11-26, `docs/handoffs/mm-apply-rounds.py R-7` applied E2, E3, E4, E5a and E5b of this round to a copy of the current SPEC.md and README.md in a scratchpad directory (a venv with pyyaml and jsonschema; `MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in `mm-status.md`; the script gained `'R-7'` after `'R-5a'` in `ORDER` and the five edits of this round in `SPEC`). The edits are parsed out of this file, so what was checked is what the owner reads. R-4a2, R-4b2, R-6 and R-5a, which are drafted and not applied, are applied first in the copy, as the script does; that is expected. The originals were not touched (`git status` shows no change to SPEC.md, README.md or `schemas/`).
- Each anchor matched exactly one line at the moment it was applied (`- **Vedic fixtures.**`, which only R-5a creates, `- **MM chart-data packs: Vedic (§12.13).**`, likewise, and the `gender` row of 5.9), each Old string occurred exactly once (E2 and E5b), and again on the finished copy; the inserted text occurs once. In the copy 12.14 stands after 12.13 and before the `---` that precedes section 13, and the Feng Shui pack bullet is the last of the MM pack bullets of 12.8.
- Diff against the current SPEC.md: 65 lines added or changed and 3 changed (R-4a2, R-4b2 and E2 replace one line each). R-6 adds 16 lines, R-5a adds 18 and this round adds 28 (the section with its blank line, 18 lines, the E4 bullet, the E5a row and the 8 lines of E5b) and changes one. README.md is unchanged.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy up to R-7 both exit 0 with `problems: 0`, with the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown) and the same typed documents; the schema of A.10 still parses and is a valid schema. The English P2 word list of the script: 0 hits in the text of R-4a2, R-4b2, R-6, R-5a and R-7.
- **`schemas:sync` and `schemas:check` on a copy.** In a scratchpad directory that holds the cumulative copy of SPEC.md, a copy of `schemas/` and a copy of `scripts/extract-schemas.mjs` (the script reads `SPEC.md` and writes `schemas/` relative to the working directory, so nothing in the repository was written): `--check` before the sync fails with `stale: schemas/entity.v1.json` and nothing else; the sync writes 13 schemas; `--check` after it passes; only `schemas/entity.v1.json` differs from the repository's file (20 lines added: the `property` object with its description) and the other 12 files are byte-identical. **In the repository, `corepack pnpm schemas:check` fails as soon as E5b is applied and passes after `corepack pnpm schemas:sync`**; the generated file is committed with the SPEC edit. Twelve cases checked with Ajv (draft 2020-12, the repository's version) against the generated schema: no `property`, `null`, `{}`, a facing of 0, 165 and 359.99 with a period are accepted; a facing of 360 and of -1, a period of 0, 10 and 2.5, and an unknown key are refused (12 of 12 as expected).
- Not run: the repository's own `corepack pnpm schemas:check` (it passes today, 13 schemas checked) after the edit, and the repository's tests.

### Authorisation

R-7 anchors on lines that R-5a inserts, which anchors on lines that R-6 inserts, so **R-6 and R-5a must be applied before R-7**. After the owner answers the stops of `mm-7-status.md` (questions 5, 6 and 10), the owner can paste:

"Round R-7 of docs/handoffs/mm-spec-proposal.md: E2, E3, E4, E5a, E5b, applied exactly as drafted."

Applying E5b must be followed, in the same step, by `corepack pnpm schemas:sync` and a commit of `schemas/entity.v1.json` together with the SPEC edit (and the line in `docs/handoffs/spec-edit-log.md`), or `corepack pnpm check` is red.

## Round R-3c

Status: proposal for the owner, drafted 2026-11-26 from `docs/handoffs/mm-3c-status.md` (the MM.3c evidence step). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
**The chain is R-6, R-5a, R-7, R-3c.** E3a is inserted after the last line of section 12.14, the section that R-7 adds (the line that starts `- **Feng Shui fixtures.**`), and E4a after the bullet that R-7 adds to 12.8 (the line that starts `- **MM chart-data packs: Feng Shui (§12.14).**`); the sections are numbered 12.15 and 12.16. **E2 is cut on the line that R-7's E2 writes** (its Old text carries `'property'`), so R-3c cannot be applied before R-7; if the owner strikes R-7, E2's Old text loses `| 'property'` and the sections anchor on the end of 12.13, then 12.12, then 12.11 (the lines `- **Vedic fixtures.**`, `- **Human Design fixtures.**` and `- **Timing fixtures.**`, and the pack bullets of Vedic, Human Design and fixed stars) and are numbered 12.14 and 12.15, or 12.13 and 12.14, or 12.12 and 12.13. R-7's E5a (a row after `gender`) and E5b (a key before `stories`) and this round's E5a (a row after `gender`) and E5b (a key after `gender`) touch different lines and do not collide; after both, the table has the rows `gender`, `spellings`, `property`.
**Unlike R-0 to R-5a, R-3c edits normative text:** a row of the entity table in 5.9 (E5a), the JSON Schema of Appendix A.10 (E5b) and the redaction rules of 10.5 (E6a to E6c). `schemas/entity.v1.json` is generated from A.10 (`corepack pnpm schemas:sync`, ADR-0002) and has `additionalProperties: false`: applying E5b needs the sync and a commit of the regenerated `schemas/entity.v1.json` **in the same step**, or `corepack pnpm schemas:check` (part of `check`) is red for everyone. The build of MM.3c.1 (`spellings`) cannot go green before that (contract 2.2). **An older build cannot read a mirror that holds `spellings`** (its strict `Entity` and the schema refuse the key); the ADR says so.
**Two stops of the status file come before this round is authorised:** owner question 1 (the licence and the trademarks of the tables and names) and question 3 (where the typed date of the personal cycles lives, an interface the plan did not foresee). The text is drafted on their recommended answers: both letter tables are shipped as facts, and the personal cycles are computed in the browser and are no part of the payload.

| Edit | Where | What |
|---|---|---|
| E2 | SPEC 12.1 | The `requires` list of the interface gains `'spelling'` |
| E3a | SPEC 12, after 12.14 | A new section 12.15 for `numerology` |
| E3b | SPEC 12, after 12.15 | A new section 12.16 for `gematria` |
| E4a | SPEC 12.8 | A bullet after the last MM pack bullet (Feng Shui): the files and schools of `numerology-default` |
| E4b | SPEC 12.8 | A bullet after E4a's: the files and schools of `gematria-default` |
| E5a | SPEC 5.9 | A row `spellings` after the `gender` row of the entity table |
| E5b | SPEC Appendix A.10 | A `spellings` object in the `properties` of `entity.v1.json`, after `gender` |
| E6a | SPEC 10.5 | The `pseudonymize` row names `spellings` among the name terms |
| E6b | SPEC 10.5 | A paragraph on numbers derived from a name, after "Charts leave through one gate" |
| E6c | SPEC 10.5 | The paragraph "People the reading does not link" names `spellings` |
| E8 | SPEC 6.6 | None: `numerology` and `gematria` are already in the planned adapters list, which says each is added when it ships |

E3a and E3b, and E4a and E4b, are separate edits so that the owner can strike gematria without touching numerology; E5a, E5b and E6a to E6c are needed by both.
**New codes, flagged:** `SPELLING_REQUIRED` (named new by contract 5.7) and `SPELLING_UNSUPPORTED` (the status file's question 19) as chart states, named in E3b and E3a; and, at save, `SPELLING_INVALID` (named in E5a). Each chart state needs `ChartErrorCode`, `ChartReason`, `REASON`, the web strings and a typed-state test. 12.8's list points to "the codes named in their sections" (R-3a's E4b), so no other edit names them. The part-level reasons (`birth_required`, `spelling_required`, `spelling_unsupported`, `no_letters`) are strings inside the payload, not codes.

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-3c-status.md` section 12. The text below is drafted on the recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | Licence and trademarks of the tables and the names (a stop) | (b) removes the `chaldean` table, school and clauses from E3a and E4a; (c) no round |
| 2 | The names shown for the numbers | E3a output and renderer bullets; (b) adds second names; (c) numbers only |
| 3 | Where the date of the personal cycles lives (a stop; the same question as owner question 10 of `mm-7-status.md`, so the owner decides once for both) | E3a "Personal cycles" bullet: (a) removes it; (b) rewrites it as a section like 12.11 with a route and a second registered id; a Settings field as R-7 drafts would rewrite it as an option and a payload key |
| 4 | Master numbers | E3a options and schools bullets; E4a (`three`, `two`, `none`) |
| 5 | The life path method | E3a options and date-numbers bullets |
| 6 | Y and W | E3a options and name-numbers bullets; (b) adds a value |
| 7 | The scope of a karmic debt | E3a karmic-debt bullet; E4a (`scopes`) |
| 8 | Bridge numbers | E3a bridge bullet and payload bullet; E4a (the pair sets) |
| 9 | Pinnacles, challenges, personal month and day | E3a pinnacles bullet, payload and cycles bullets; (b) and (c) remove them |
| 10 | The Chaldean name rule | none for (a); (b) changes E5a and E5b (two spellings) |
| 11 | What a Latin spelling may hold | E3a input bullet |
| 12 | A name total: all letters or word by word | E3a name-numbers bullet |
| 13 | The Hebrew input rule | E5a, E5b (the `pattern`) and E3b input bullet; (b) changes the three |
| 14 | The gematria ciphers | E3b ciphers bullet; E4b |
| 15 | Latin input and the transliteration tables | E3b applicability and input bullets; E4b; (b) and (c) add an option, a pack file and a code reason |
| 16, 17 | English ciphers, Greek | none while not built |
| 18 | The egress rule and the residual leak | E6a (which also changes the matching of an existing Hebrew `name`: substring, marks ignored), E6b; (b) E3a and E3b renderer bullets (reduced numbers only) and E6b |
| 19 | The new codes | E3a and E3b errors bullets; E5a (`SPELLING_INVALID`) |
| 20, 21 | Glossary and pack licence; not built | none (12.8 holds no licence line) |

### Drafting choices (no numbered question; the owner may strike any)

1. The sections are numbered **12.15** and **12.16** and go after 12.14; the 12.8 pack texts are **new** bullets after the last MM pack bullet, so no earlier bullet is edited.
2. Prompt variables are named by payload key (`{{numerology.life_path}}` and so on): the contract (5.1) fixes "one per payload section plus `footer`", and the template parser accepts the prefixes `numerology` and `gematria` (`SEGMENT` in `packages/core/src/prompts/template.ts:39`).
3. `library` is empty for both providers: no library is used, as in 12.9.
4. The last key, `labels`, is in each payload bullet from the start, as R-5a and R-7 word it: `render(payload, locale)` has no pack, so the names it shows travel in the payload; a label is a name and never a meaning.
5. **Departures from contract 6.7, each recorded in `mm-3c-status.md` section 11:** (a) the personal year, month and day are not in the payload; (b) `y_rule` has no by-position value; (c) three conventions that are not options are fixed by the school (the debt scope, the master numbers of the cycles, the pairs of the bridges); (d) gematria reads Hebrew only; (e) `SPELLING_UNSUPPORTED` and `SPELLING_INVALID` are new; (f) `CHART_NEEDS` gains `time: 'none'` and a `spelling` column (a build note, not SPEC text).
6. `spellings` is optional and nullable in the schema, like `birth`; `spellings: null` and an absent key mean the same. The schema holds the lengths and the Hebrew alphabet; **the Zod schema is stricter** (NFC, trimming, control characters, collapsing and removing marks), as for `client`, and the parity test lists the cases as Zod-stricter.
7. The supported dates of numerology (1582-10-15 to 9999-12-31) are those of §12.10; no Julian-calendar handling.
8. E6a changes the redactor's behaviour for a Hebrew term (a substring, with points in the text ignored) because a Hebrew letter is a word character for the Latin whole-word rule and a prefixed word would not match; this affects a Hebrew `name` too, which is the only edit of this round that changes how an existing field is matched.
9. E6c extends the unlinked-people sentence because the redactor builds the same terms for every person.
10. The section names no tradition's rule where no source was read to state it: the choices of 33, of the scope of a debt and of the pairs of a bridge are options and conventions of a school, and each formula that rests on one lineage says so in the pack's `source` note, not in the SPEC.
11. A number carries the compound it was reduced from; the egress bullets say that every part is derived from the birth date or a typed name, so the compounds leave only through the chart gate (question 18).

### E2. SPEC 12.1: the `requires` list

**Where:** section 12.1, the code block of the `ContextProvider` interface, the line that starts `  requires: Array<'datetime'`.

**Old:**

````text
  requires: Array<'datetime' | 'location' | 'birth' | 'gender' | 'property'>;
````

**New:**

````text
  requires: Array<'datetime' | 'location' | 'birth' | 'gender' | 'property' | 'spelling'>;
````

### E3a. SPEC section 12: the numerology provider

**Where:** section 12, directly after the line that starts `- **Feng Shui fixtures.**` (the last bullet of 12.14, added by R-7; the blank line and the `---` after it stay).

**Insert** (a blank line, then this section):

````text
### 12.15 Numerology provider (`numerology`, v1)

- Output: the numbers of the numerology tradition, found by arithmetic from the date of birth and from a spelling of a name that the person typed on the entity: the life path, the birthday, the expression, the soul urge, the personality, the maturity, the karmic debt numbers, the karmic lessons, four pinnacles, four challenges and the bridge numbers. Each number comes with the compound it was reduced from. The names are the tradition's own and are shown as names (P2): nothing says what a number means, and the pack stores no meaning. There is no compatibility score and no number of the day, and nothing is drawn, picked or suggested.
- Switch and applicability: off until switched on, `charts.numerology.enabled` (§5.13, §12.8); while it is off the provider is not computed, shown, bundled, exported or returned over MCP. It applies to entities only. `requires: ['birth', 'spelling']` documents the inputs; the check is made for each part. The date parts need a birth, with any `time_known` (no time of day, gender or place is read); the name parts need `spellings.latin` (§5.9). A part without its input is `{ status: 'unavailable', reason }` with the reason `birth_required`, `spelling_required`, `spelling_unsupported` (the spelling holds a character that the table has no value for) or `no_letters` (a group of the name has no letter, such as the vowels of a name with no vowel while Y is a consonant). The chart is a typed state only when no part can be computed: `BIRTH_REQUIRED` for an entity with neither a birth nor a spelling, and `SPELLING_UNSUPPORTED`, new in this section, for an entity with no birth whose spelling cannot be read.
- Input: the civil date of `birth.datetime` read in `birth.tz` (supported dates: 1582-10-15 to 9999-12-31, else `DATE_OUT_OF_RANGE`; there is no Julian-calendar handling) and the spelling `spellings.latin`, read after Unicode normalisation to NFD with every combining mark removed and then upper-cased, so that é counts as E. Only the letters A to Z count; spaces, hyphens, apostrophes and full stops are ignored; any other character (a letter with no base letter such as ß, æ, ø or ł, a digit, a letter of another script) makes the name parts unavailable with `spelling_unsupported`. The entity's `name` is never read, and the provider changes and saves nothing.
- Reduction: to reduce a number is to add its digits again and again until one digit is left, stopping at once at a master number of the chosen set; a number under 10, or already in the set, is not reduced. The compound of a number is the sum it was reduced from.
- Options (recorded in the snapshot, chosen in Settings, §12.8): `master_numbers`, the id of a set of the pack (`three`: 11, 22 and 33, the default of the Pythagorean school; `two`: 11 and 22; `none`); `y_rule` (`consonant`, the default, or `vowel`); `life_path_method` (`reduce-parts`, the default, or `sum-digits`); and `school`; any other value is `OPTION_INVALID`.
- Date numbers: with `reduce-parts` the life path is the sum of the day, the month and the year, each reduced, itself reduced; with `sum-digits` it is the sum of all the digits of the date, reduced. The two give different numbers for about 14 percent of dates, always where a master number survives on one side. The birthday is the day of the month, reduced; its compound is the day.
- Name numbers: the school's letter table gives each letter a value. The expression is the sum of all the letters, the soul urge the sum of the vowels (A, E, I, O and U, and Y under `y_rule: vowel`) and the personality the sum of the other letters (W is always one of them); each is reduced. A group with no letter is unavailable with `no_letters`, never 0. The maturity is the life path plus the expression, reduced. The karmic lessons are the values of the table (1 to 9, or 1 to 8 in the Chaldean table, which has no letter worth 9) that no letter of the spelling has.
- Karmic debt: the numbers 13, 14, 16 and 19 (the pack). A debt is listed for the life path, the birthday and the expression when the compound of that number is one of them (the school's `debt_scope`, `compound`; the pack also holds `any-step`, which counts any total on the way to the single digit).
- Pinnacles and challenges: with m, d and y the month, the day and the year of birth, each reduced (master numbers kept as chosen), the four pinnacles are m plus d, d plus y, the sum of those two, and m plus y, each reduced. The first pinnacle ends at age 36 minus the life path reduced to one digit, the second and the third last nine years each, and the fourth begins after the third and has no end. The four challenges use m, d and y each reduced to one digit: the difference of m and d, of d and y, of those two challenges, and of m and y, taken without sign (a zero stays 0). The formulas rest on one lineage of sources, and the `source` note of the pack says so.
- Bridge numbers: the difference, taken without sign, of two numbers each reduced to one digit; the pairs are those of the school's set, the life path with the expression and the soul urge with the personality.
- Personal cycles: not in the payload. The tab has a field in which the person types a date, with no default, and computes in the browser the personal year (the birth month, the birth day and the year of the typed date, each reduced to one digit, added and reduced to one digit), the personal month (the personal year plus the month of the typed date) and the personal day (the personal month plus the day of the typed date), each reduced to one digit. Nothing typed is saved, sent, bundled or exported.
- Schools: `pythagorean` (the default: the Pythagorean letter table, master numbers `three`, Y a consonant, `reduce-parts`) and `chaldean` (the Chaldean letter table, which has no letter worth 9, and master numbers `none`, the compound being shown beside each number). A school names one letter table and presets the options and three conventions that are not options (the debt scope, the master numbers of the personal cycles and the pairs of the bridge numbers); a value the person set wins over the school (§12.8).
- Payload (keys in this order): `life_path`, `birthday`, `expression`, `soul_urge`, `personality` and `maturity` (each `{ number, compound }` or unavailable), `karmic_debt` (a list of `{ from, number }`), `karmic_lessons` (a list of numbers), `pinnacles` (four rows of `number`, `compound`, `first_age` and `last_age`, the last `last_age` being null), `challenges` (four numbers) and `bridges` (rows of `between` and `number`), then `library` (empty: no library is used), `options`, `pack` (`{ id@version, hash, school }`) and last `labels` (the name of the school by locale, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). No spelling, no count of letters and no value of a single letter is in the payload or in any text derived from it.
- Renderer: Markdown with one section for each payload key from `life_path` to `bridges`, each number and each compound in its own table cell (a row of numbers with spaces or hyphens between them is read as a telephone number by the redactor, §10.5), ending with the 12.1 footer, `Computed by numerology v1. This is a calculation, not an interpretation.` The sections are also prompt variables, `{{numerology.<key>}}` for each of those keys and `{{numerology.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Egress (§10.5): every part is derived from the birth date or from a name that the person typed, so it leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. No place is read, so the place gate has nothing to withhold here. The rule for numbers derived from a name is in §10.5.
- Errors (§12.8): `BIRTH_REQUIRED`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` and, new in this section, `SPELLING_UNSUPPORTED`. A chart that cannot be computed is a typed state, never a guess.
- **Numerology fixtures.** Worked examples printed in L. Dow Balliett's *The Philosophy of Numbers* (1908, public domain) give the totals of the words Henry, Elder, Mary, Patterson, CREAM and WHITE and the birth number of a person born on 17 January 1872; the tests recompute them with the steps written out. Other fixtures are worked by hand in the tests with the steps written out, among them a master number inside a sum (born on 29 January 1993: the day gives 11, the year 22, the sum is 34 and the life path 7) and the difference of the two life path methods (born on 3 November 1988: 22 and 4). A fixture that is not printed in the 1908 book is computed, or taken from the test file of an open-source calculator, and is not a published value; the test says so.
````

### E3b. SPEC section 12: the gematria provider

**Where:** section 12, directly after the line that starts `- **Numerology fixtures.**` (the last bullet of 12.15, added by E3a; the blank line and the `---` after it stay).

**Insert** (a blank line, then this section):

````text
### 12.16 Gematria provider (`gematria`, v1)

- Output: the numerical values of a spelling in Hebrew letters that the person typed on the entity, in five ciphers of the pack: the standard value, the value with final letters, the ordinal value, the small value and the Atbash value. Numbers only (P2): no word with a matching value is listed, nothing says what a letter or a number means, and no value of a single letter or word is given.
- Switch and applicability: off until switched on, `charts.gematria.enabled` (§5.13, §12.8); while it is off the provider is not computed, shown, bundled, exported or returned over MCP. It applies to entities only. `requires: ['spelling']`; the spelling is `spellings.hebrew` (§5.9). No birth, gender or place is read, so an entity of any type that has a spelling has a chart. Without one the chart is `SPELLING_REQUIRED`, new in this section. There is no Latin input in this version: `spellings.latin` is not read.
- Input: `spellings.hebrew` as saved, Hebrew letters, final forms and single spaces with the points and accents already removed (§5.9). A space has no value. The provider removes points and accents again, so a spelling that was carried in from elsewhere with points is read the same.
- Ciphers: each is a table of the pack. In the standard cipher the letters are worth 1 to 9, 10 to 90 and 100 to 400, and a final form is worth its base letter. The cipher with final letters is the standard cipher except that a final form counts 500 (kaf), 600 (mem), 700 (nun), 800 (pe) or 900 (tsadi), by the form as typed and not by its place in the word. The ordinal cipher gives each letter its place in the alphabet, 1 to 22, and a final form the place of its base letter. The small cipher is the standard value of each letter with its zeros removed, letter by letter. The Atbash cipher replaces each letter by the letter at the same distance from the other end of the alphabet (aleph and tav, bet and shin, and so on; a final form by the partner of its base letter) and reads the result with the standard cipher; the replaced spelling is never stored or shown.
- Options (recorded in the snapshot, chosen in Settings, §12.8): `school` only; any other value is `OPTION_INVALID`. Schools: `default`, which names the five ciphers. A school names the letter table and the ciphers; a value the person set wins over the school (§12.8).
- Payload (keys in this order): `values` (a number for each cipher id of the school, in pack order: `standard`, `with-finals`, `ordinal`, `small` and `atbash`), then `library` (empty: no library is used), `options`, `pack` (`{ id@version, hash, school }`) and last `labels` (the names of the school and of the ciphers by locale, from the pack). No spelling, no count of letters and no value of a single letter or word is in the payload or in any text derived from it.
- Renderer: Markdown with one section, `values`, a table of cipher names and numbers, ending with the 12.1 footer, `Computed by gematria v1. This is a calculation, not an interpretation.` The section is also a prompt variable, `{{gematria.values}}`, with `{{gematria.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Egress (§10.5): every part is derived from a name that the person typed, so it leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. No place and no birth is read, so the place gate has nothing to withhold here. The rule for numbers derived from a name is in §10.5.
- Errors (§12.8): `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` and, new in this section, `SPELLING_REQUIRED`. A chart that cannot be computed is a typed state, never a guess.
- **Gematria fixtures.** Totals printed in the 1906 Jewish Encyclopedia (the name Eliezer, 318) and in articles and source sheets that quote the tradition (Torah 611, chai 18, the Name 26, Adam 45, hesed 72) test the standard cipher. The values of a spelling in the other ciphers are computed on two paths, the code and a table worked by hand in the test, and are not published values; the test says so. A spelling typed with points is saved without them and gives the same values.
````

### E4a. SPEC 12.8: the numerology pack files and schools

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: Feng Shui (§12.14).**` (the last MM pack bullet, added by R-7).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: numerology (§12.15).** `numerology-default` (adapter `numerology`): `letters.yaml` (two tables, `pythagorean` and `chaldean`: the value of each letter A to Z, the vowels and the range of the values), `numbers.yaml` (the sets of master numbers `three`, `two` and `none`, the karmic debt numbers with the numbers they are checked on and the two scopes that the code has, the constants of the pinnacle ages, and the sets of pairs of the bridge numbers) and `schools.yaml` (`pythagorean` and `chaldean`, each naming one letter table, one set of master numbers and the conventions it presets). Numbers and ids only: the built-in pack holds no meaning of a number, and every table has a `source` note. The loader refuses a letter table that lacks one of the 26 letters or gives a value outside its range, a master number below 10, a debt number that is not a number, a bridge pair that names a number the payload lacks, and a school that names a table or a set the pack lacks (`CHART_DATA_INVALID`).
````

### E4b. SPEC 12.8: the gematria pack files and schools

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: numerology (§12.15).**` (the bullet that E4a adds).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: gematria (§12.16).** `gematria-default` (adapter `gematria`): `letters.yaml` (the 22 Hebrew letters in alphabet order, each with its glyph and, for five of them, its final form), `ciphers.yaml` (a table for each cipher: a value for each of the 22 letters and the treatment of the final forms, or a substitution of letters followed by the cipher that reads the result) and `schools.yaml` (`default`, which names the letter table and the five ciphers). Numbers only: the built-in pack holds no meaning of a letter or a number and no list of words, and every table has a `source` note. The loader refuses a letter table that is not 22 distinct Hebrew letters in alphabet order with the five final forms, a cipher that lacks a letter, a substitution that is not its own inverse or leaves a letter in place, a cipher that reads another through a circle, and a school that names a table the pack lacks (`CHART_DATA_INVALID`).
````

### E5a. SPEC 5.9: the `spellings` row of the entity table

**Where:** 5.9, the entity table, directly after the row that starts ``| `gender` | enum `female` ``.

**Insert** (one new table row):

````text
| `spellings` | `{ latin?, hebrew? }` \| null | How the person writes the name for the systems that count letters (numerology, §12.15; gematria, §12.16): `latin` in Latin letters and `hebrew` in Hebrew letters, each typed by the person and never taken from `name`. Each is normalised to NFC, trimmed and 1 to 200 characters with no control character; `hebrew` keeps only Hebrew letters (the 22 letters and the five final forms) and single spaces, and its points, accents and direction marks are removed when it is saved (`SPELLING_INVALID` for anything else). Spellings are name terms for redaction (§10.5) and are in no search index. They are not in the bundle's entity block or in the MCP entity reads; the plain-file mirror, the entity's own export and an entity transfer carry them, and the placeholder that stands for an entity in a transfer does not. |
````

### E5b. SPEC Appendix A.10: the `spellings` object

**Where:** Appendix A.10, in the `properties` of `entity.v1.json`, directly after the key `"gender"`.

**Old:**

````text
    "gender": { "enum": ["female", "male", "other", null] },
````

**New:**

````text
    "gender": { "enum": ["female", "male", "other", null] },
    "spellings": {
      "type": ["object", "null"],
      "properties": {
        "latin": { "type": "string", "minLength": 1, "maxLength": 200, "description": "A spelling of the name in Latin letters, typed by the person and read by numerology; never the display name." },
        "hebrew": { "type": "string", "minLength": 1, "maxLength": 200, "pattern": "^[א-ת]+( [א-ת]+)*$", "description": "A spelling of the name in Hebrew letters (the 22 letters and the five final forms) and single spaces; points, accents and direction marks are removed when it is saved." }
      },
      "additionalProperties": false
    },
````

### E6a. SPEC 10.5: the name terms of `pseudonymize`

**Where:** 10.5, the table, the `pseudonymize` row, the start of its text.

**Old:**

````text
Each entity's `name` and `aliases` are replaced by its `pseudonym` in all outbound text (Latin: case-insensitive word-boundary match, except that an alias of two or three capital letters in one word, such as `AT` or `JT`, is matched exactly so that "at" does not vanish from every sentence; a person's primary name is never case-sensitive; CJK: exact substring match);
````

**New:**

````text
Each entity's `name`, `aliases` and `spellings` (§5.9) are replaced by its `pseudonym` in all outbound text (Latin: case-insensitive word-boundary match, except that an alias or a spelling of two or three capital letters in one word, such as `AT` or `JT`, is matched exactly so that "at" does not vanish from every sentence; a person's primary name is never case-sensitive; CJK and Hebrew: exact substring match, with Hebrew points in the text ignored);
````

### E6b. SPEC 10.5: numbers derived from a name

**Where:** 10.5, directly after the paragraph that starts `**Charts leave through one gate.**`.

**Insert** (a blank line, then this paragraph):

````text
**Numbers derived from a name.** A chart system that reads a name (numerology and gematria, milestone MM, §16) reads a spelling that the person typed on the entity (`spellings`, §5.9) and never the entity's `name`; the spelling reaches the system only as an input and enters its cache key only as a hash. Its payload and its text hold numbers and the school only: no spelling, no count of letters and no value of a single letter or word. Those numbers leave through the chart gate above and through no other, at every site that gate covers. Under `pseudonymize` with `keep_birth_data` on they are computed from the real spelling and travel beside the pseudonym: a number narrows a name to the names that share it, and the person accepts that by switching those options on. The spellings are name terms (the table above), so a spelling typed into a note, a question or an accepted interpretation is replaced under `pseudonymize` and `strip`. The bundle's entity block and the MCP entity reads do not carry `spellings`. The plain-file mirror, a backup, the entity's own export and an entity transfer carry them as the owner's own copies of the data, and the placeholder that stands for an entity in a transfer never does.
````

### E6c. SPEC 10.5: the people the reading does not link

**Where:** 10.5, the paragraph `**People the reading does not link.**`, its second sentence.

**Old:**

````text
the names and aliases of every other person in the journal
````

**New:**

````text
the names, aliases and spellings of every other person in the journal
````

### Validated on a copy

On 2026-11-26, `docs/handoffs/mm-apply-rounds.py R-3c` applied the ten edits of this round to a copy of the current SPEC.md and README.md in a scratchpad directory (a venv with pyyaml and jsonschema; `MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in `mm-status.md`; the script gained `'R-3c'` after `'R-7'` in `ORDER` and the ten edits of this round in `SPEC`; its final check also gained one clause, which accepts that a later replace edit rewrites the New text of an earlier one, as R-3c's E2 does to R-7's E2). The edits are parsed out of this file, so what was checked is what the owner reads. R-4a2, R-4b2, R-6, R-5a and R-7, which are drafted and not applied, are applied first in the copy, as the script does; that is expected. The originals were not touched (`git status` shows no change to SPEC.md, README.md or `schemas/`).
- Each anchor matched exactly one line at the moment it was applied (`- **Feng Shui fixtures.**`, which only R-7 creates, `- **Numerology fixtures.**`, which only E3a creates, `- **MM chart-data packs: Feng Shui (§12.14).**`, `- **MM chart-data packs: numerology (§12.15).**`, the `gender` row of 5.9 and `**Charts leave through one gate.**`), each Old string occurred exactly once (E2, E5b, E6a, E6c), and again on the finished copy; the inserted text occurs once. In the copy 12.15 and 12.16 stand after 12.14 and before the `---` that precedes section 13, the numerology and gematria pack bullets are the last of the MM pack bullets of 12.8, the 5.9 table has the rows `gender`, `spellings`, `property` in that order, and the new 10.5 paragraph stands between "Charts leave through one gate" and "Every export".
- Diff against the cumulative copy up to R-7: 46 lines added and 3 changed (E2, E6a and E6c each replace one line); against the current SPEC.md the copy has 113 lines added or changed and 5 changed (R-4a2, R-4b2, R-7's E2, and this round's E6a and E6c, with E2 counted once). README.md is unchanged.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy up to R-3c both exit 0 with `problems: 0`, with the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown) and the same typed documents (the Appendix C entity example still validates; the schema of A.10 still parses and is a valid schema). The English P2 word list of the script: 0 hits in the text of R-4a2, R-4b2, R-6, R-5a, R-7 and R-3c. A second scan of the text blocks of this round for you, will, shall, should, going to, ought to, lucky, good, bad, strong, weak, auspicious, benefic, malefic, favour, fortun, best and must found none.
- **`schemas:sync` and `schemas:check` on a copy.** In a scratchpad directory that holds the cumulative copy of SPEC.md, a copy of `schemas/` and a copy of `scripts/extract-schemas.mjs` (the script reads `SPEC.md` and writes `schemas/` relative to the working directory, so nothing in the repository was written): `--check` before the sync fails with `stale: schemas/entity.v1.json` and nothing else; the sync writes 13 schemas; `--check` after it passes; only `schemas/entity.v1.json` differs from the repository's file (this round adds the 22 lines of the `spellings` object, R-7 the 20 of `property`) and the other 12 files are byte-identical. **In the repository, `corepack pnpm schemas:check` fails as soon as E5b is applied and passes after `corepack pnpm schemas:sync`**; the generated file is committed with the SPEC edit. Sixteen cases checked with Ajv (draft 2020-12 with formats, the repository's version) against the generated schema: no `spellings`, `null`, `{}`, a Latin spelling, a Hebrew spelling, both, a Hebrew spelling of the five final forms and a Latin spelling of 200 characters are accepted; an empty Latin spelling, one of 201 characters, a Hebrew spelling with points, with a Latin letter, with a double space or with a leading space, an unknown key and a string are refused (16 of 16 as expected). The Hebrew `pattern` is the range U+05D0 to U+05EA, so the schema refuses a spelling with points and the Zod schema removes them at save.
- Not run: the repository's own `corepack pnpm schemas:check` (it passes today) after the edit, its tests, and the parity test `domain/parity.test.ts` that compares the Zod `Entity` with the schema; they need the build, which the evidence step does not start.

### Authorisation

R-3c anchors on lines that R-7 inserts (and on the `requires` line that R-7's E2 writes), which anchor on lines that R-5a and R-6 insert, so **R-6, R-5a and R-7 must be applied before R-3c**. After the owner answers the stops of `mm-3c-status.md` (questions 1 and 3), the owner can paste:

"Round R-3c of docs/handoffs/mm-spec-proposal.md: E2, E3a, E3b, E4a, E4b, E5a, E5b, E6a, E6b, E6c, applied exactly as drafted."

Applying E5b must be followed, in the same step, by `corepack pnpm schemas:sync` and a commit of `schemas/entity.v1.json` together with the SPEC edit (and the line in `docs/handoffs/spec-edit-log.md`), or `corepack pnpm check` is red.

## Round R-5d

Status: proposal for the owner, drafted 2026-11-26 from `docs/handoffs/mm-5d-status.md` (the MM.5d evidence step). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
**Apply it after R-5a** (applied 2026-11-26): E3a is inserted after the line of 12.13 that starts ``- Schools: `default` (Vimshottari``, E3b after the last bullet of E3a, and E4 after the Vedic bullet of 12.8 that R-5a added. R-5d needs no other round (it does not touch the `kp` section, R-5b's divisional charts or R-5f's pictures) and no earlier edit is replaced: the amendments are new bullets, so the old text of 12.13 and 12.8 stays byte-identical, as R-4b did for 12.4. If another round also inserts after one of these anchors, the later edit is read first, and the order of the new bullets is not binding.
**E3b holds everything about the rule that reads a second instant and can be struck alone.** The SPEC text of E3a and E4 stands without it: E3a does not mention the `instant` field of a rule and E4 does not name the as-of rule. The pack and the build follow the strike (`mm-5d-status.md` 6.3): both `saturn-moon-*` tables leave `rules.yaml` and the three sets, and the parser drops `instant`.
**Three stops of the status file are answered before this round is authorised:** question 1 (the licence of the 64 lists), question 13 (whether the tradition's names for the placements may ever be shown; the text is drafted on the answer "never") and question 15 (what the block shows for a rule that did not hold; the text is drafted on the answer "no entry"). The text is drafted on the recommended answers; a claim is made only where the status file marks a source CONFIRMED, and a choice that is not a convention is named as the pack's.

| Edit | Where | What |
|---|---|---|
| E3a | SPEC 12.13, after the "Schools" bullet | The two blocks, the four options, the Ashtakavarga tables of points, the rule-held lines (the Mars placement and the arc of the nodes), the render and the variables, the egress, the fixtures |
| E3b | SPEC 12.13, after E3a | The rule read at the as-of instant (Saturn from the natal Moon). **Strikable alone** |
| E4 | SPEC 12.8 | A bullet after the Vedic bullet: the two optional files of `vedic-default`, its version and its hash |
| E2 | SPEC 12.1 | None: `requires: ['birth']` already exists |
| E8 | SPEC 6.6 | None: `vedic` is already in the planned adapters list and no pack folder is added |

**New codes: none.** Every error is an existing code (`mm-5d-status.md` 8.1). One reason string inside a block is new, `not_in_pack`; `ephemeris_not_loaded` already exists in the Western payload.

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-5d-status.md` section 11. The text below is drafted on the recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | Licence of the 64 lists (contract 2.3 stop) | (b) or (c) strikes the Ashtakavarga bullet of E3a, the fixtures sentence about the tables, and the `ashtakavarga.yaml` words of E4 |
| 2 | The default table | E4 (`default`) and nothing in E3a: the text says "the pack's default" |
| 3 | The two Mars cells | none in the SPEC: a note of the pack |
| 4 | The word for the mark | E3a Ashtakavarga bullet ("points"): (b) or (c) names "bindu" |
| 5 | The Lagna | E3a Ashtakavarga bullet ("given beside them and are not added"): (b) adds an option and a sentence, (c) removes the Ascendant's counts |
| 6 | No place | E3a Ashtakavarga bullet (place-derived): (b) removes the clause and adds a seven-source table |
| 7 | What the table shows | E3a Ashtakavarga bullet ("no total of a table ..."): (b) removes the clause |
| 8 | Reductions, pindas, the prastara | E3a Ashtakavarga bullet (the last clause): (b) adds a section |
| 9 | The Mars house set | none in the SPEC (the sets are rows of the pack); the example line names a rule id |
| 10 | The references of Mars | E3a rule-held bullet ("the Ascendant, the Moon or Venus"): (b) names the Ascendant only |
| 11 | The arc of the nodes | E3a rule-held bullet (`all-in-arc`): (b) removes the kind and its clause |
| 12 | Saturn from the Moon | E3b: (b) strikes it |
| 13 | The tradition's names (contract 2.3 stop) | E3a rule-held bullet ("the pack holds none"): (b) adds the optional file, (c) names the placements |
| 14 | Exceptions and cancellations | E3a rule-held bullet (the last sentence): (b) adds geometry lines and rounds |
| 15 | A rule that did not hold | E3a rule-held bullet ("gives no entry"): (b) adds a clause |
| 16 | The line | E3a rule-held bullet (the example): (b) shortens it |
| 17 | The pack version and hash | E4 (the clause on the version and the hash): (b) bumps the version and strikes the byte-identity clause of E3a: a **contract 2.3 stop** |
| 18 | Options or schools | E3a (the two id options) and E4 (`schools.yaml` is not edited): (b) edits `schools.yaml` |
| 20 | The option names | E3a, E3b and E4 |

### Drafting choices (no numbered question; the owner may strike any)

1. **Amendment by new bullets.** No sentence of 12.13 or of 12.8 is edited, because other rounds of the same milestone amend the same section (a stacked replacement fails when its old string was already replaced).
2. **No new section and no new chart id.** The blocks belong to 12.13, as MM.4b's belong to 12.4.
3. **Option names** `ashtakavarga`, `rule_held`, `ashtakavarga_table` and `rule_set` are proposals. A key the person has not set is not passed to the provider (12.8, "Choices"); the two ids are rows of the pack's new files.
4. **Variants as rows of the new files chosen by an option, not as schools.** A school is a row of `schools.yaml`, which is hashed with the six other old files; editing it would change `pack.hash`, the payload and the cache key of every Vedic chart. ADR-0121 chose `lot_set` and `sect_rule` for the same reason.
5. **The pack stays 1.0.0 and its hash stays that of the seven old files** (status 8.3). This is a build requirement stated in E4, not a new rule of the provider. One existing assertion changes by design: `packages/packs/vedic-pack.test.ts` (line 69) lists the pack's data files and its folder as "seven data files and nothing else" and gains the two new names, as the pack-folder count does when a pack is added (contract 5.9 point 8 is read as allowing that one list; status question 17).
6. **"Points", not "bindu"** (status 3.4 and question 4): two translations of the BPHS use the word for opposite marks.
7. **The Ashtakavarga block is place-derived** (the Ascendant is a source of every table); **`rule_held` is gated by reference**, not by block (status 8.5).
8. **A rule that did not hold has no entry, the block counts nothing and shows no row total** (status questions 7 and 15).
9. **The tradition's names are not in the pack** (question 13). The SPEC text says "the pack holds none" and names none.
10. **"Counted by signs" in the example line**: the Houses row of the tab can give another number under `house_system: equal` (status question 16).
11. **The key order**: `ashtakavarga` then `rule_held`, after `panchang` and before `library`; `approximate_time` and `labels` keep their places.
12. **The provider version stays 1.** With both options off the output is the 5a output byte for byte; a block is an option and not a new output of the old call, as 12.4's block options leave the version.
13. **The sets and the references are the pack's.** The SPEC names the two kinds of rule the code knows, the three references and the four option names, and no table id except in the example line.

### E3a. SPEC 12.13: the Ashtakavarga and rule-held blocks

**Where:** 12.13, directly after the line that starts ``- Schools: `default` (Vimshottari``.

**Insert** (six new bullet lines):

````text
- Ashtakavarga and rule-held blocks (milestone MM, §16): two boolean options of the Vedic group, `ashtakavarga` and `rule_held`, each **off unless the person sets it** (a key the person has not set is not passed to the provider, §12.8; `null` clears it). Each block is a new key of the payload, present only while its option is on, and is `{ status: 'ok', ... }` or `{ status: 'unavailable', reason }`, the reason being `location_required`, `place_withheld` (§10.5), `not_in_pack` (the active pack of the adapter has no file for the block) or `ephemeris_not_loaded`; a block never throws a code that fails the chart and never guesses. The keys `ashtakavarga` and `rule_held`, in that order, sit after `panchang` and before `library`. With both options off the payload and the Markdown are byte-identical to what this section gave before, and the provider version, the pack version, the pack hash and the cache key do not change; a block's option, its table or set id and the hash of its file enter the cache key only while it is on. A count or a placement is named and nothing says what it means (P2).
- Ashtakavarga (milestone MM): tables of points by sign. For each of eight targets, the seven grahas from the Sun to Saturn and the Ascendant, the pack's table lists, for each of eight sources (the same eight), the houses that give a point, counted inclusively from the sign of the source (house 1 is the source's own sign): a source in the sign `s` gives one point to the sign `(s + h - 1) mod 12` for each listed house `h`. The block gives, for each target, twelve counts of points, Mesha first, and for each sign the sum of the counts of the seven grahas (the Ascendant's counts are given beside them and are not added). The signs are the whole signs of the chosen ayanamsa; the options `node` and `house_system` do not change them. The Ascendant is a source of every table, so the block is place-derived: without a place it is `unavailable` with `location_required`, and with the place withheld (§10.5) with `place_withheld`, and nothing is computed from the place. Option `ashtakavarga_table`: the id of a table of the pack's `ashtakavarga.yaml` (the pack's default if unset; an id the pack lacks is `OPTION_INVALID`). The block gives no total of a table, no total of all, no mark on a sign and no threshold; the reductions and the pindas that the tradition derives from the counts are not part of this version.
- Rule held (milestone MM): the placements that a rule of the pack asks about, given as geometry and nothing more. A rule is of one of two kinds, and the code knows only these two: `house-from` (a graha counted from the sign of each of the rule's references, the Ascendant, the Moon or Venus, by whole signs and inclusively; the rule held for a reference when that house is one of the rule's houses) and `all-in-arc` (every graha from the Sun to Saturn lies in the seven signs counted inclusively from the sign of Rahu, or in the seven signs counted from the sign of Ketu, whole signs and not degrees; the nodes follow the option `node`). A rule that held gives one entry, with the rule, the graha, the reference and the house, or the node of the arc; a rule that did not hold gives no entry and nothing is counted: no number of rules held, no severity, no remedy, no verdict, and no name that a tradition gives the placement (the pack holds none). The block lists the ids of the rules it searched, in the order of the pack's set, and each reference that could not be searched with its reason: the Ascendant needs the place (`location_required`, or `place_withheld` under §10.5), while the Moon, Venus and the arc are searched whatever the place gate says. Option `rule_set`: the id of a set of the pack's `rules.yaml` (the pack's default if unset; an id the pack lacks is `OPTION_INVALID`). A line of the render reads, for example, `Mars is in house 7 from the Ascendant, counted by signs (pack vedic-default@1.0.0, rule mars-with-2, source: PyJHora, vedic-astrology-toolkit; read 2026-11-26)`, the rule's own `cite` being the source shown. The conditions that the sources add to cancel a placement are not part of this version.
- Renderer of the blocks (milestone MM): two Markdown sections after `panchang`, `Ashtakavarga` and `Rule held`, each present only while its option is on and ahead of the footer, and the prompt variables `{{vedic.ashtakavarga}}` and `{{vedic.rule_held}}` (missing, with the reason `block_off`, while the option is off). The table of points holds each count in its own cell, an instant is written only in its `T` form, and no two numbers of a line are separated by a space alone, so that the redactor does not read a run of digits as a telephone number (§10.5).
- Egress of the blocks (§10.5): they live inside the Vedic payload and add no site; they pass the chart gate with the chart and leave only through it. `ashtakavarga` is place-derived and passes the place gate as well; of `rule_held` only the entries for the Ascendant do, so that when the place may not leave they are reported as not searched and the entries for the Moon, Venus and the arc stay.
- Ashtakavarga and rule-held fixtures (milestone MM): three worked examples of a published book, with the signs of the seven grahas and of the Ascendant as the test file of an open-source calculator transcribes them, give for the pack's default table the printed rows of twelve counts and the printed twelve sums of the seven; the tests match them as a test vector (the book was not read) and not as a published value. The row of each target adds to a number that the table fixes (48, 49, 39, 54, 56, 52 and 39 for the seven grahas, 49 for the Ascendant) and the twelve sums add to 337; the tests assert both for every chart. Every other fixture (the counts of a chart on the Swiss backend, and the houses of Mars and the arcs, worked by hand with the steps written out in the test) is computed and is not a published value; the tests say so.
````

### E3b. SPEC 12.13: the rule read at the as-of instant (strike this edit alone if the owner rules it out)

**Where:** 12.13, directly after the line that starts `- Ashtakavarga and rule-held fixtures (milestone MM):` (the last bullet of E3a).

**Insert** (one new bullet line):

````text
- Rule held, a placement at the as-of instant (milestone MM): a `house-from` rule may carry `instant: as-of`. Its graha is then read at the as-of instant of §12.4, the instant that `running` is read at, and not at birth, and its reference is the natal Moon. The bullet "Input" above names `running` as the one block that reads the as-of instant; a rule of this kind is a second. The built-in pack declares one such rule, Saturn counted from the sign of the natal Moon in the houses 12, 1 and 2, and a second with the houses 4 and 8 added. Only the house at that instant is given: no date of entry or exit and no earlier or later span. The entry names the as-of instant in its `T` form. The rule reads no place and passes the chart gate with the chart; if the body cannot be computed at that instant the rule is not searched, with `ephemeris_not_loaded`. The cache key already holds the as-of instant. The sign of Saturn at a fixed instant is computed on the Swiss backend and is not a published value; the test says so.
````

### E4. SPEC 12.8: the pack files of the Ashtakavarga and rule-held blocks

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: Vedic (§12.13).**` (the Vedic pack bullet, added by R-5a).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: Ashtakavarga and rule held (§12.13).** No new pack and no new adapter: the built-in method pack `vedic-default` gains two files, which are optional, and keeps its version 1.0.0; its recorded hash stays the hash of the seven files listed above and the two new files are not part of it, so a chart with both block options off keeps its payload, its Markdown and its cache key, and a block's file enters the key only while its option is on. `schools.yaml` is not edited: the variants are rows of the new files, chosen by the options `ashtakavarga_table` and `rule_set`. `ashtakavarga.yaml`: the `tables` (a table of 64 rows, each a target, a source and the houses that give a point, with `totals`, the sum of the houses of each target; or a table that names a `base` and lists only the rows that replace the base's) and `default`. `rules.yaml`: the `tables` (one rule each: its kind, graha, references or arcs, houses, a short `cite` and a `source` note), the `sets` (lists of rules, in the order they are searched) and `default`. Names and numbers only: no table names a tradition's pattern, and every table has a `source` note. The loader refuses, as `CHART_DATA_INVALID`, a row sum that differs from `totals`, a house outside 1 to 12 or listed twice, a row repeated or missing, a `base` that does not exist or itself names a base, a rule of a kind it does not know, a reference or graha that the pack does not know, a set that names a rule the pack lacks, and a `default` that names a table the file lacks; it checks both files when the pack is installed, and a chart reads them only while the options are on.
````

### Validated on a copy

On 2026-11-26, `docs/handoffs/mm-apply-rounds.py R-5d` applied E3a, E3b and E4 of this round to a copy of the current SPEC.md and README.md in a scratchpad directory (a venv with pyyaml and jsonschema; `MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in `mm-status.md`; every earlier round listed in `MM_ROUNDS_APPLIED`, since all are applied; the script gained `'R-5d'` after `'R-5a'` in `ORDER` and the three anchors of this round in `SPEC`). The edits are parsed out of this file, so what was checked is what the owner reads. The originals were not touched (this step changed no line of SPEC.md, README.md or `schemas/`).
- Each anchor matched exactly one line at the moment it was applied (the Schools line of the current 12.13; the fixtures line that E3a creates; the Vedic bullet of 12.8) and again on the finished copy; each inserted text occurs once. In the copy the six bullets of E3a stand after the Schools bullet of 12.13 and before its Payload bullet, the E3b bullet follows the fixtures bullet of E3a, and the E4 bullet stands between the Vedic and the Feng Shui bullets of 12.8.
- Diff against the current SPEC.md: 8 lines added (six, one and one) and none changed or removed. README.md is unchanged.
- **Strike test:** the same run with E3b left out (`SKIP=R-5d:E3b`, copy `cum-r5d-skip/`) applies cleanly, adds 7 lines instead of 8, and the copy has no `instant: as-of` and no mention of an as-of rule of this round. Both copies pass the validator.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy both exit 0 with `problems: 0`, with the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown) and the same typed documents. The English P2 word list of the script: 0 hits in the text of this round. A second scan of the copy for the tradition's names for the three placements (and for the word `dosha`) found none.
- Not run: `schemas:check` (no Appendix A text is touched).

### Authorisation

R-5d anchors on lines that R-5a created in 12.13 and 12.8 (R-5a is applied). After the owner answers the stops of `mm-5d-status.md` (questions 1, 13 and 15), the owner can paste:

"Round R-5d of docs/handoffs/mm-spec-proposal.md: E3a, E3b, E4, applied exactly as drafted."

or, to leave the rule read at the as-of instant out until it is decided:

"Round R-5d of docs/handoffs/mm-spec-proposal.md: E3a, E4, applied exactly as drafted."

## Round R-5c

Status: proposal for the owner, drafted 2026-11-26 from `docs/handoffs/mm-5c-status.md` (the MM.5c evidence step). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
**Every round it follows is applied** (R-0, R-3a, R-3b, R-4a, R-4b, R-6, R-5a, R-7 and R-3c, with their amendments), so R-5c needs no other round first: E3 is inserted after the last line of section 12.16, the section that R-3c adds (the line that starts `- **Gematria fixtures.**`), and E4 after the bullet that R-3c adds to 12.8 (the line that starts `- **MM chart-data packs: gematria (§12.16).**`); the section is numbered 12.17. R-5b, R-5d and R-5f amend 12.13 and its pack bullet and anchor on other lines, so they do not collide with it. If the owner strikes R-3c the two anchors move (to `- **Feng Shui fixtures.**` and `- **MM chart-data packs: Feng Shui (§12.14).**`) and the section is numbered 12.15.
**Two stops of the status file are answered before this round is authorised:** question 1 (ruling planets, significators and anything that ranks are **not built**: a departure from contract 6.6, no source read confirms the list or the Rahu and Ketu rule) and question 2 (the ayanamsa is Swiss mode 5 only; mode 45 needs an interface change). The text is drafted on their recommended answers and on the recommended answers of the other questions.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12, after 12.16 | A new section 12.17 for `kp` |
| E4 | SPEC 12.8 | A bullet after the last MM pack bullet (gematria): the files and schools of `kp-default` |
| E2 | SPEC 12.1 | None: `requires: ['birth']` already exists |
| E8 | SPEC 6.6 | None: `kp` is already in the planned adapters list, which says each is added when it ships |

**New codes: none.** Every error of the section is an existing code (`mm-5c-status.md` 8.1); the part-level reasons of the cusps (`location_required`, `place_withheld`) already exist in 12.4 and 12.13.

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-5c-status.md` section 11. The text below is drafted on the recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | Ruling planets, significators | E3 output bullet (the "Not built" sentence); (b) adds an on-demand view, its egress bullet and a round of its own |
| 2 | The ayanamsa | E3 options and positions bullets; (b) adds an option or school and an interface change (a seventh mode of `AYANAMSAS`), (c) adds the `ayanamsa` option |
| 3 | The node | E3 options bullet (`node`, default `true`) |
| 4 | Houses and the polar fallback | E3 positions bullet; (b) replaces the fallback by a refusal and a new code, (c) adds a `house_system` option |
| 5 | The sub-sub level and the arithmetic of a boundary | E3 options, table and lookup bullets (`sub_sub`, the thirds of an arcsecond, the rounding) |
| 6 | What a row carries | E3 payload bullet (no row number, no house of a planet, no retrograde flag) |
| 7 | The pack and its licence | E4; (b) holds E3 and E4 until a KP text is read |
| 8 | The tab's label | none (the SPEC names the provider `kp`) |
| 9 | A glossary, an (i) button | none |
| 10 | The round | the authorisation sentence below |

### Drafting choices (no numbered question; the owner may strike any)

1. The section is numbered **12.17** and goes after 12.16, although it belongs beside 12.13: renumbering applied sections would change applied text. The 12.8 pack text is a **new** bullet after the last MM pack bullet, so no earlier bullet is edited.
2. Prompt variables are named by payload key (`{{kp.planets}}`, `{{kp.cusps}}`, `{{kp.footer}}`): the contract (5.1) fixes "one per payload section plus `footer`", and `library`, `options`, `pack`, `approximate_time` and `labels` have no section of their own; the template parser accepts the prefix `kp`.
3. `library` is a record of library name to version (the ephemeris backend), as 12.13 words it.
4. `approximate_time` is in the payload list from the start (the Vedic build had to add it to the list of 12.13) and `labels` is last, as R-3a2 and R-3b2 amend 12.9 and 12.10 afterwards.
5. The option `sub_sub` is a proposal (status question 5); the contract names the sub-sub lord, so it is on by default.
6. There is **one school**: no source read gives a second table, so none is invented.
7. The section states the arithmetic of the lookup (thirds of an arcsecond, rounding to a millionth of a third, a boundary belongs to the later part) because a test pins it; it states no rule about what a lord means.
8. The section does not say that Placidus, the mean node or the Krishnamurti ayanamsa is the KP convention: they are the provider's choices (the status file marks each as not confirmed against a KP primary text).
9. An `approximate` time is computed and flagged, as 12.4, 12.12 and 12.13 do; a date-only birth is `BIRTH_TIME_UNKNOWN`. The span 1000 to 3000 applies to the birth.

### E3. SPEC section 12: the KP provider

**Where:** section 12, directly after the line that starts `- **Gematria fixtures.**` (the last bullet of 12.16, added by R-3c; the blank line and the `---` after it stay).

**Insert** (a blank line, then this section):

````text
### 12.17 KP provider (`kp`, v1)

- Output: the lords of the points of an entity's birth chart in the system of K. S. Krishnamurti (KP). For nine bodies (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu and Ketu) and, when a place gives them, for the twelve house cusps: the longitude in the sidereal zodiac, the sign (the rashi of 30 degrees) with the degree in it, the nakshatra, and four lords found in the pack's table of 249 parts: the lord of the sign, the lord of the nakshatra (the star lord), the lord of the part of the nakshatra (the sub lord) and the lord of the part of that part (the sub-sub lord). Names and numbers only: nothing says what a lord, a cusp or a body means for a person (P2). Not built: ruling planets, the significators of a house or a body, any rule for an event, horary and its numbers, and a dasha (the Vedic provider has it, §12.13).
- Switch and applicability: off until switched on, `charts.kp.enabled` (§5.13, §12.8); while it is off the provider is not computed, shown, bundled, exported or returned over MCP. It applies to entities only. `requires: ['birth']`; the time of day is needed: a person with no birth gets `BIRTH_REQUIRED`, a birth with no known time (a date only, or unknown) gets `BIRTH_TIME_UNKNOWN`, and an `approximate` time is computed and flagged, as in §12.4. No gender is read. The place is optional: without one the nine bodies still have their lords, and the cusps are `{ status: 'unavailable', reason }` with `location_required` or `place_withheld` (§10.5), and say why, as the houses of §12.4 do. The sidereal zodiac, the lunar nodes and the houses need the Swiss backend: on the astronomy-engine fallback the whole chart is `EPHEMERIS_UNAVAILABLE`, never a chart without Rahu and Ketu.
- Input: the instant `birth.datetime` and, for the cusps, `birth.location`; no as-of instant is read. Supported dates: the years 1000 to 3000 for the birth, else `DATE_OUT_OF_RANGE`.
- Options (recorded in the snapshot, chosen in Settings, §12.8): `node` (`true`, the default, or `mean`), `sub_sub` (`true`, the default, or `false`, which leaves the sub-sub lord `null`) and `school`; any other value is `OPTION_INVALID`. The ayanamsa and the house system are not options: the ayanamsa is the Krishnamurti ayanamsa of the Swiss Ephemeris (`SE_SIDM_KRISHNAMURTI`), recorded in `options` with its value in degrees at the birth instant, and the houses are Placidus.
- Positions: a sidereal longitude is the ecliptic longitude of date minus that ayanamsa at the instant, as §12.4 computes it. Rahu is the chosen lunar node and Ketu is Rahu plus 180 degrees. The cusps are the Placidus cusps of the place in the same sidereal zodiac, cusp 1 first; inside the polar circle, where Placidus is undefined, the backend gives Porphyry cusps and the payload says so (`used` and `fallback`), as §12.4 does for the houses of the Western chart.
- The table: the pack's 249 parts of the zodiac, in order from 0 degrees, each with its first and last position (a number of arcseconds, 1,296,000 round the circle), its nakshatra and its sub lord. It is the 27 nakshatras of 13 degrees 20 minutes cut each into nine sub parts, which follow the ring of the nine lords from the lord of the nakshatra, each part having the share of the nakshatra that the lord's years have of the 120 years of the Vimshottari proportions (§12.13); a sign boundary that falls inside a sub part cuts it in two, six times, which makes 243 and 6, 249 parts. The star lord is the lord at the nakshatra's place in the ring and the lord of a sign is the classical one, both from the pack.
- Lookup: the longitude is turned into thirds of an arcsecond (the longitude times 10,800), rounded to a millionth of a third and taken modulo the circle, and belongs to the part whose first position is not above it and whose last position is above it: a longitude on a boundary belongs to the later part. The sub-sub lord divides the whole sub part, not the piece of it that a sign boundary leaves, into nine parts in the ring from the sub lord, each part having the share of its lord's years of the 120; in thirds of an arcsecond every sub-sub boundary is a whole number, so the rounding changes no lord.
- Schools: `default` only, which names the table of 249 parts. A school names the table it changes (§12.8); a value the person set wins over the school.
- Payload (keys in this order): `planets` (nine rows, each `body`, `longitude`, `rashi`, `degree`, `nakshatra`, `sign_lord`, `star_lord`, `sub_lord` and `sub_sub_lord` or `null`), `cusps` (`status`, `system`, `used`, `fallback` and `rows`, twelve rows each with a `cusp` number from 1 and the same fields as a planet but `body`, or `{ status: 'unavailable', reason }`), `library` (the versions of the libraries used: the ephemeris backend), `options` (with the ayanamsa in degrees at the birth instant), `pack` (`{ id@version, hash, school }`), `approximate_time` and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). Every id is a pack key. The payload carries no row number, no house of a planet and no retrograde flag.
- Renderer: Markdown with one section for each of `planets` and `cusps`, each value in its own table cell (a run of numbers with spaces between them is read as a telephone number by the redactor, §10.5; the arcseconds of the pack are never rendered), ending with the 12.1 footer, `Computed by kp v1. This is a calculation, not an interpretation.` The sections are also prompt variables, `{{kp.planets}}`, `{{kp.cusps}}` and `{{kp.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Egress (§10.5): the longitudes give the instant of birth to within minutes, so **every part is birth data** and leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. The cusps depend on the birth place and also pass the place gate (profile `none`, or `keep_locations` on); without it they are `{ status: 'unavailable', reason: 'place_withheld' }`, nothing is computed from the place and no part is replaced by a reading that needs no place. A stored snapshot is read through the same gates.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` and `EPHEMERIS_UNAVAILABLE`; no new code. A chart that cannot be computed is a typed state, never a guess.
- **KP fixtures.** No published table of a chart with its lords was found. The table is derived from the proportions and re-derived row by row in the tests (249 rows, 1,296,000 arcseconds, six cuts at 30, 90, 150, 210, 270 and 330 degrees, the sub-sub boundaries whole in thirds of an arcsecond); the lookup is worked by hand at boundaries (exactly 3 degrees is the Sun sub part of Ashvini, exactly 30 degrees is the second piece of the Rahu sub part of Krittika with the sub-sub lord Saturn, exactly 14 degrees is the Mars part of the Venus sub part of Bharani). The Krishnamurti ayanamsa is the library's own mode and its values are computed, not published. The chart of 1990-01-15 06:30 UT at 26.7922 N, 82.1998 E (nine bodies and twelve cusps) is computed on more than one path and is not a published value, and the lords of 32 rows printed by an open-source program for two charts equal ours and are recorded once in the status file, not run in the tests; the tests say so.
````

### E4. SPEC 12.8: the pack files and schools

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: gematria (§12.16).**` (the last MM pack bullet, added by R-3c).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: KP (§12.17).** `kp-default` (adapter `kp`): `signs.yaml` (the twelve signs in order with the lord of each), `nakshatras.yaml` (the 27 names), `proportions.yaml` (the nine lords in ring order with their years, the position of the lord of the first nakshatra and the total, which a test asserts to be 120), `table.yaml` (the rows of the table in arcseconds: `row`, `from`, `to`, the nakshatra, the sub lord and, on a row that a sign boundary cut, `whole`, the stretch of the whole sub part; the total of 1,296,000 is stated and a test re-derives every row from the proportions) and `schools.yaml` (`default`, which names the table). Names and numbers only: the built-in pack holds no meaning of a lord, a cusp or a part, and every table has a `source` note. The loader refuses rows that do not start at 0, that are not contiguous or do not end at the table's total, a row that crosses a sign or a nakshatra, a `whole` that does not contain its row, a sub lord or a sign lord that is not in the ring, a ring whose years do not total the stated total, a first star lord outside the ring, and a school that names a table the pack lacks (`CHART_DATA_INVALID`).
````

### Validated on a copy

On 2026-11-26, `docs/handoffs/mm-apply-rounds.py R-5c` applied E3 and E4 of this round to a copy of the current SPEC.md and README.md in a scratchpad directory (a venv with pyyaml and jsonschema; `MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in `mm-status.md`; the script gained `'R-5c'` at the end of `ORDER` and the two anchors of this round in `SPEC`). The edits are parsed out of this file, so what was checked is what the owner reads. R-5d, which is drafted, not applied, and sits before R-5c in `ORDER`, is applied first in the copy, as the script does; that is expected (a second run with R-5d listed in `MM_ROUNDS_APPLIED` isolates this round). The originals were not touched (`git status` shows no change to SPEC.md, README.md or `schemas/`).
- Each anchor matched exactly one line at the moment it was applied (`- **Gematria fixtures.**` and `- **MM chart-data packs: gematria (§12.16).**`, both in the current SPEC.md) and again on the finished copy; the inserted text occurs once. In the copy 12.17 stands after 12.16 and before the `## 13.` heading, and the KP pack bullet directly follows the gematria bullet of 12.8.
- Diff against the current SPEC.md: with R-5d listed as applied, 17 lines added and none changed (the section with its blank line, 16 lines, and the E4 bullet); with R-5d applied first in the copy, 25 lines added and none changed (R-5d adds 8). README.md is unchanged.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy up to R-5c both exit 0 with `problems: 0`, with the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown) and the same typed documents. The English P2 word list of the script: 0 hits in the inserted text. A second scan of 12.17 and the E4 bullet for you, your, will, shall, should, going to, ought to, lucky, good, bad, strong, weak, auspicious, benefic, malefic, favour, fortun, best, must, predict and advice found none; the words significator and ruling occur only in the sentence that says those things are not built; the text holds no Chinese character.
- Not run: `schemas:check` (no Appendix A text is touched).

### Authorisation

R-5c anchors on lines that R-3c inserts, which is already applied. After the owner answers questions 1 and 2 of `mm-5c-status.md`, the owner can paste:

"Round R-5c of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted."

## Round R-5b

Status: proposal for the owner, drafted 2026-11-26 from `docs/handoffs/mm-5b-status.md` (the MM.5b evidence step). **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched.
**Apply it after R-5a** (applied 2026-11-26): E3 is inserted after the last line of section 12.13, the line that starts `- **Vedic fixtures.**` (R-5a's), and E4 after the Vedic bullet of 12.8 that R-5a added, the line that starts `- **MM chart-data packs: Vedic (§12.13).**`. R-5b needs no other round (it does not touch the `kp` section, R-5d's blocks or R-5f's pictures) and no earlier text is replaced: the amendments are new bullets, so the old text of 12.13 and 12.8 stays byte-identical, as R-4b did for 12.4 and R-5d does for 12.13. If another round also inserts after one of these anchors (R-5d's E4 does, after the same Vedic bullet), the later edit is read first and the order of the new bullets is not binding; the order of the **payload keys** is fixed by the text (`vargas` first among the block keys).
**One stop of the status file is answered before this round is authorised:** question 1 (the licence of the varga rules and tables; the text is drafted on the answer (a), which is the answer the owner gave to the same question for the dignity and dasha tables of 5a).

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12.13, after the last bullet | The divisional-charts block: its options and byte identity, the closed vocabulary of rules, the payload, the render and variable, the egress, the fixtures |
| E4 | SPEC 12.8 | A bullet after the Vedic bullet: the optional `vargas.yaml` of `vedic-default`, its version and its hash |
| E2 | SPEC 12.1 | None: `requires: ['birth']` already exists |
| E8 | SPEC 6.6 | None: `vedic` is already in the planned adapters list and no pack folder is added |

**New codes: none.** Every error is an existing code (`mm-5b-status.md` 8.1). One reason string inside the block is new, `not_in_pack` (the active pack has no `vargas.yaml`); R-5d's blocks use the same string, so one string and one web text serve both rounds.

### Owner questions that change this text

The numbers are those of `docs/handoffs/mm-5b-status.md` section 11. The text below is drafted on the recommended answer.

| Q | Question | Edit and what changes if the answer differs |
|---|---|---|
| 1 | Licence of the varga rules and tables (contract 2.3 stop) | (b) removes D30 and D60 from the list of the built-in table in E3 and the fixtures sentence about the Shashtiamsa; (c) removes E3 and E4 |
| 2 | Options and tables, or schools | (b) replaces the options `varga_rules` and the word "tables" of E3 and E4 by schools and edits `schools.yaml` (a contract 2.3 stop: the recorded pack hash of every Vedic payload moves) |
| 3 | Which divisions ship | (b) or (c) adds D5, D6, D8 or D11 to the built-in table in E3 and E4 |
| 4 | D60 default | E3 (the built-in tables and the first fixtures sentence): (b) swaps the two tables' roles |
| 5 | D2 and the class `sign` | (b) strikes `sign` from the vocabulary bullet of E3, the table `d2-parivritti` from E3 and E4 |
| 6 | Single-library variants | none while "not shipped"; (b) adds tables to E3 and E4 |
| 7 | D30 on a cut point | E3 vocabulary bullet ("a range holds its lower end and not its upper end"): (b) reverses the clause for ranges |
| 8 | D27 | none (a rule of the pack) |
| 9 | The sets and the default | E3 (the built-in sets and the default) and E4: (b) and (c) change the default |
| 10 | Which bodies | E3 first bullet (the nine grahas and the Ascendant): (b) adds the outer planets |
| 11 | What the block does not say | none while "no flag"; (b) adds a flag to the payload bullet |
| 12 | An approximate time | none (5a's line stays); (b) adds a clause |
| 13 | The pack file | E4 (the clause on the version and the hash): (b) bumps the version and strikes the byte-identity clause of E3: a **contract 2.3 stop** |
| 14 | Names and spellings | E3 first bullet and E4 (`names`) |
| 15 | A glossary | none |

### Drafting choices (no numbered question; the owner may strike any)

1. **Amendment by new bullets.** No sentence of 12.13 or 12.8 is edited, because other rounds of the same milestone amend the same section (a stacked replacement fails when its old string was already replaced).
2. **No new section and no new chart id.** The block belongs to 12.13, as MM.4b's belong to 12.4.
3. **Option names** `vargas`, `varga_set` and `varga_rules` are proposals. A key the person has not set is not passed to the provider (12.8, "Choices"); the two ids are a set and a table of the pack's new file.
4. **Variants as tables of the new file chosen by an option, not as schools.** A school is a row of `schools.yaml`, which is hashed with the six other old files; editing it would change `pack.hash`, the payload and the cache key of every Vedic chart. ADR-0121 chose `lot_set` and `sect_rule` for the same reason (status 5, row 1).
5. **The pack stays 1.0.0 and its hash stays that of the seven old files** (status 8.7). One existing assertion changes by design: `packages/packs/vedic-pack.test.ts` (lines 69 to 80) lists the pack's data files as "seven data files and nothing else" (status 6.3 and question 13).
6. **`vargas` is `{ status: 'ok', ... }` or `{ status: 'unavailable', reason }`**, the shape of R-5d's blocks and of 12.4's; `not_in_pack` is that round's reason too.
7. **The key order.** `vargas` is the first of the block keys, after `panchang` and before `library`, so the order does not depend on which other blocks are on; `approximate_time` and `labels` keep their places.
8. **Sign keys, not numbers, in the render and the payload.** A run of sign numbers separated by spaces is read as a telephone number by the redactor (status 7.7).
9. **The Ascendant column is gated as a column.** The nine grahas leave with the chart; the Ascendant of every division is place-derived (status 8.5).
10. **The provider version stays 1.** With the option off the output is the 5a output byte for byte.
11. **The names of the divisions and of the sets** (Navamsa, Shodasavarga and the others) are pack data shown as names; the SPEC text names the four sets and the two tables of the built-in file and no rule except in the fixtures sentence.
12. **The class `sign`** (a list of twelve values) is in the vocabulary bullet on the recommended answer to question 5.

### E3. SPEC 12.13: the divisional charts

**Where:** 12.13, directly after the line that starts `- **Vedic fixtures.**` (the last bullet of 12.13, added by R-5a; the blank line and the `---` after it stay).

**Insert** (six new bullet lines):

````text
- Divisional charts (milestone MM, §16): a block of this provider, off unless the person sets the boolean option `vargas` (a key the person has not set is not passed to the provider, §12.8; `null` clears it). It is a new key `vargas` of the payload, present only while the option is on and absent, not null, while it is off; it sits after `panchang` and before `library`, and before any other block key of this section. With the option off the payload, the Markdown, the provider version, the pack version, the pack hash and the cache key are byte-identical to what this section gave before, and `options` and `labels` carry nothing of the block; the option, the two ids below and the hash of the pack's `vargas.yaml` enter the cache key only while it is on. Further options: `varga_set` (the id of a set of the pack, by default the set the pack marks as default, `shodasavarga` in the built-in pack) and `varga_rules` (the id of a table of rules of the pack, by default the table marked as default, `bphs`); an id that the pack's file does not hold is `OPTION_INVALID`. The block is `{ status: 'ok', ... }` or `{ status: 'unavailable', reason }`, the reason being `not_in_pack` when the active pack of the adapter has no `vargas.yaml` (the file is optional, and a pack of the seven files of §12.8 stays valid); it never throws a code that fails the chart and never guesses. A varga is a division of each sign of 30 degrees into parts, each part giving a sign; the chart of a varga lists, for each of the nine grahas and for the Ascendant, the sign of the part that holds its sidereal longitude as the chart holds it (the ayanamsa and node options of this section apply). The pack names sets of varga numbers (built in: `shodasavarga` of 16, `dashavarga` of 10, `saptavarga` of 7 and `shadvarga` of 6); a set and a division have names, shown as names with no added sentence (P2), and nothing says what a division or a placement means.
- Divisional rules (milestone MM): the pack declares each varga as data in a closed vocabulary, and the code only chooses among the rules it has (§12.8). A natal sign is classed by `by`: `all` (one class), `parity` (odd or even, Aries being 1), `modality` (movable, fixed or dual), `element` (fire, earth, air or water) or `sign` (a list of twelve values in the order of the signs). A rule of equal parts has `parts` (1 to 60), `step` (1 to 11) and exactly one start, chosen by the class of the natal sign: `start_from_natal`, the number of the sign counted from the natal sign (1 is the natal sign itself), or `start_sign`, a fixed sign (1 is Aries) whatever the natal sign; the part k, counted from 0, gives the sign `start + k x step` modulo 12. A rule of ranges lists, for each class, ranges with a `to` in degrees and a sign, following one another from 0 to 30. The part of a longitude is `floor(degree in the sign x parts / 30)` on the unrounded longitude; a longitude on the boundary of two parts belongs to the later part, as for the nakshatra and the pada of this section, and in a rule of ranges a range holds its lower end and not its upper end. The built-in table `bphs` holds one rule for each of D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D27, D30, D40, D45 and D60; the built-in tables `d60-from-aries` (the sixty parts counted from Aries) and `d2-parivritti` (a half-sign table) each hold the one rule they change, and a table that is not the default takes every other varga from the default table. No rule refers to another rule and none holds an expression.
- Divisional payload (milestone MM): while it is `ok`, `vargas` holds `set` and `rules` (the ids used), `lagna` (`{ status: 'ok' }`, or `{ status: 'unavailable', reason }` with `location_required` or `place_withheld`, as the Ascendant of this section) and `rows`, one for each varga of the set in the set's order, each with `varga` (the number), `lagna` (the sign key, or `null` when the Ascendant column is unavailable) and `grahas` (the sign key of each of Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu and Ketu, in that order). Every sign key is a pack key of the rashi. While the block is on, `options` carries `vargas`, `varga_set` and `varga_rules` as resolved, and `labels` gains `vargas` (the name of each division of the set).
- Divisional renderer (milestone MM): while the block is on, the Markdown gains one section `vargas` after `panchang` and ahead of the footer: one table with a row for each varga of the set (its number and its name) and a cell for the Ascendant and for each of the nine grahas, each cell one sign name and nothing else, so that the redactor does not read a run of digits as a telephone number (§10.5); a block that is `unavailable` shows its reason. The section is the prompt variable `{{vedic.vargas}}`, which, as the extra blocks of §12.4, is missing with the reason `block_off` while the option is off.
- Egress of the divisional charts (§10.5): the block lives inside the Vedic payload and adds no site; it passes the chart gate with the chart and leaves only through it. The nine grahas read no place. The Ascendant column is place-derived and passes the place gate also: without a place it is `unavailable` with `location_required`, and with the place withheld with `place_withheld`; then `lagna` is `null` in every row, nothing is computed from the place and no column is replaced by a reading that needs no place.
- Divisional-chart fixtures (milestone MM): the Shashtiamsa of Venus at 13 degrees 25 minutes of Capricorn is Pisces when the sixty parts are counted from the natal sign, as the worked note of the Santhanam edition of the Brihat Parashara Hora Shastra counts them. The Shashtiamsa of 26 degrees 31 minutes 54 seconds of Gemini is Scorpio, and the signs of the twelve natal signs at 0.25, 12.75 and 29.75 degrees follow the same count, as the tests of a published library transcribe the table of the Sharma edition (the book was not read). The rule of each division is worked by hand in the tests with the steps written out, the Navamsa first (a movable sign starts at itself, a fixed sign at the ninth sign from it, a dual sign at the fifth); the Chaturthamsa, the Dwadashamsa and the Saptamsa are checked against the signs that the notes of the Santhanam edition print, and the Trimshamsa against its printed table. No published sidereal longitude with its Navamsa sign was found; every fixture that rests on the ephemeris is computed on more than one path and is not a published value, and the test says so.
````

### E4. SPEC 12.8: the pack file of the divisional charts

**Where:** 12.8, directly after the line that starts `- **MM chart-data packs: Vedic (§12.13).**` (the Vedic pack bullet, added by R-5a).

**Insert** (one new bullet line):

````text
- **MM chart-data packs: Vedic divisional charts (§12.13).** No new pack and no new adapter: the built-in method pack `vedic-default` gains one optional file, `vargas.yaml`, and keeps its version 1.0.0; its recorded hash stays the hash of the seven files listed above and the new file is not part of it, so a chart with the option `vargas` off keeps its payload, its Markdown and its cache key, the file enters the key only while the option is on, and a user pack of the seven files stays valid. `schools.yaml` is not edited: the variants are tables of the new file, chosen by the option `varga_rules`. `vargas.yaml` holds `names` (the Latin name of each division, by number), `sets` (an id, a name, the numbers of its vargas, a `default` mark on one set and a `source` note: `shodasavarga`, `dashavarga`, `saptavarga` and `shadvarga`) and `tables` (an id, a name, a `source` note, a `default` mark on one table and `rules`, one rule for each varga it covers, in the closed vocabulary of §12.13: `bphs` holds the sixteen vargas, and `d60-from-aries` and `d2-parivritti` hold the one rule each changes). Names and numbers only: the file holds no meaning of a division or a placement, and every table has a `source` note. The loader refuses, as `CHART_DATA_INVALID`, a rule whose parts are outside 1 to 60, whose step is outside 1 to 11 or whose sign is outside 1 to 12; a class map that lacks a class of its `by` or holds another; ranges that do not run in increasing order from 0 to 30; both starts or neither; a key outside the vocabulary (a key that refers to another rule is one); a `by: sign` list that is not twelve long; a set that names a varga without a name or a rule in the default table; a table that is not the default and covers a varga the default lacks; a file with no default set, no default table, or two of either; a table of more than 60 entries; a reserved key; and an id that is not a plain id. It checks the file when the pack is installed, and a chart reads it only while the option is on.
````

### Validated on a copy

On 2026-11-26, `docs/handoffs/mm-apply-rounds.py R-5b` applied E3 and E4 of this round to a copy of the current SPEC.md and README.md in a scratchpad directory (a venv with pyyaml and jsonschema; `MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in `mm-status.md`; every earlier round listed in `MM_ROUNDS_APPLIED`, since all are applied; the script gained `'R-5b'` after `'R-5a'` in `ORDER` and the two anchors of this round in `SPEC`). The edits are parsed out of this file, so what was checked is what the owner reads. The originals were not touched (this step changed no line of SPEC.md, README.md or `schemas/`).
- Each anchor matched exactly one line at the moment it was applied (`- **Vedic fixtures.**`, the last bullet of the current 12.13, and `- **MM chart-data packs: Vedic (§12.13).**`, the Vedic bullet of 12.8) and again on the finished copy; each inserted text occurs once. In the copy the six bullets of E3 stand after the fixtures bullet of 12.13 and before the `---` that precedes 12.14, and the E4 bullet stands between the Vedic and the Feng Shui bullets of 12.8.
- Diff against the current SPEC.md: 7 lines added (six and one) and none changed or removed. README.md is unchanged.
- **Together with R-5d and R-5c:** the same script run up to `R-5c` (R-5b, R-5d and R-5c applied in the order of `ORDER`, in another copy) applies all three without a problem, adds 32 lines and removes none; R-5b's and R-5d's E4 both insert after the Vedic bullet of 12.8 and the order of the two new bullets there is not binding.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy both exit 0 with `problems: 0`, with the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown) and the same typed documents. The English P2 word list of the script: 0 hits in the text of this round. A second scan of the inserted text for you, will, shall, should, going to, ought to, lucky, good, bad, strong, weak, auspicious, benefic, malefic, favour, fortun and best found none.
- Not run: `schemas:check` (no Appendix A text is touched).

### Authorisation

R-5b anchors on lines that R-5a created in 12.13 and 12.8 (R-5a is applied). After the owner answers question 1 of `mm-5b-status.md`, the owner can paste:

"Round R-5b of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted."

## Round R-3a4

Status: proposal for the owner, drafted 2026-11-29 from `docs/handoffs/mm-diagrams-status.md` sections 5.2 to 5.6 (the diagrams evidence step) and the owner's answers at the top of that file. **The owner authorised this round by name on 2026-11-29, in chat: "Authorise R-3a4, named Dreamspell"**, to the question "Authorise Round R-3a4 of the diagrams status 5.6: E3a, E3b, E3c, E4 to be drafted into mm-spec-proposal.md and applied". An amendment of the applied round R-3a (12.9) and of its pack bullet (12.8), in the sequence R-3a2, R-3a3.
**It adds the Dreamspell count to the Mesoamerican payload**, so that the "oracle of birth" cross (the modern count of 1990, drawn beside the traditional birth-day page) has a kin to draw. SPEC.md, README.md and `schemas/` were untouched until the owner's authorisation was given; the edits are applied by `docs/handoffs/mm-apply-rounds.py` from the text below, as every earlier round was.
**The owner has authorised the edits E3a to E4 of status 5.6; the tightenings listed under "What this draft changes from status 5.6" were made by the writer under the orchestrator's brief, which allowed them, and the owner has not yet read them (some go beyond a tightening: the two school names, the content of `labels`, `not_in_pack`, the loader refusals and the section heading). The owner can strike any of them.**
**Apply it after R-3a, R-3a2 and R-3a3** (all applied): the old strings below are the text of 12.9 and 12.8 as those rounds left them. No other round is needed.

| Edit | Where | What |
|---|---|---|
| E3a | SPEC 12.9, the "Payload" bullet | `labels` stops being last; the new last key `dreamspell`: the formula, the typed states, the four related kins, the schools |
| E3b | SPEC 12.9, the "Renderer" and "Egress" bullets | one more Markdown section and prompt variable (nine, not eight), headed with the owner's label; the egress sentence |
| E3c | SPEC 12.9, the "Mesoamerican fixtures" bullet | the Dreamspell fixtures and what each rests on |
| E4 | SPEC 12.8, the Mesoamerican pack bullet | the optional file `dreamspell.yaml`, the two new schools, the `draft` mark |
| E2 | SPEC 12.1 | None: `requires: ['birth']` already exists |
| E5 | SPEC 5.9 and Appendix A.10 | None: nothing is stored on the entity |

**New codes: none.** One payload reason is new to this provider, `leap_day`, and one is shared with R-5b and R-5d, `not_in_pack`. **Schema: none.** Appendix A (`schemas/*.json`) describes the packs' manifest (`method.v1.json`, whose `data` is a plain list of file names) and the entity, the bundle and the guides, and **not** the Mesoamerican payload or the data files of a pack (those are checked by code, `seshatlas/mesoamerican-schools/v1` and the like); `grep` of `schemas/` for `mesoamerican` finds nothing. So no `schemas:sync` is needed, and `node scripts/extract-schemas.mjs --check` is run before and after as the check.

### The owner's answers that fix this text

Given in chat on 2026-11-29 (status file, the table at its top); the text is drafted on them.

| Answer | Where it is in the text |
|---|---|
| The cross is the true Dreamspell count, named Dreamspell, labelled "Dreamspell count (modern, 1990), not the traditional count" | E3a (what the key is), E3b (the section heading) |
| 29 February has no kin (a typed state) | E3a |
| The Guide table ships marked `draft` with its sources | E4 |
| The Occult flips the tone (kin sum 261) by default; `occult-same-tone` is a second school | E3a |
| The Analog is the seal sum 19; plain position words by default, the five traditional names as a school; every school names a Dreamspell row | E3a (the schools), E4 (the rows) |
| One picture with two panels | none: a web matter, no SPEC text |

### What this draft changes from status 5.6 (strikable; each is a tightening the arithmetic or the existing SPEC text demanded)

1. **E3a, one old string.** 5.6 gave two old strings in the one bullet (`and last labels (the names, by pack key,` and the end of the bullet). The second ends with a clause that occurs in seven bullets of section 12, so a replacement of it would not be unique. This draft replaces the one clause that is unique, from `and last labels` to its closing bracket.
2. **E3a, `seal` is a pack key, the formula gives a number.** 5.6 called `seal` both "a pack key" and the value of a formula that gives 1 to 20. The text now says that `seal` is the pack key of the seal with that number in the pack's list; `tone` stays the number.
3. **E3a, negative D.** A date before 26 July 1987 gives a negative D. The text says so and that a remainder is never negative (a JavaScript `%` is; the build uses the `mod` helper of `mesoamerican-calendar.ts`). Checked: the formula holds for every date from 1582-10-15 to 2400-12-31 (`spec-edit-log.md`).
4. **E3a, the typed states.** 5.6 defined only `kin: null` and `reason: leap_day`. Now `seal`, `tone` and `positions` are `null` too on a 29 February, and a school that names no Dreamspell row (every school of a user pack made before this round) gives the same shape with `reason: not_in_pack`, R-5b's and R-5d's reason; a pack without the file has no row to name, and a school that names a row the pack lacks stays `CHART_DATA_INVALID`, as the existing text of 12.8 says.
5. **E3a, the schools and the labels.** 5.6 left the owner's answers "every school names a Dreamspell row", `occult-same-tone` and the traditional names out of the text, and the Schools bullet directly above would read as complete with five schools. The text names the two new schools, says the five name `default`, and says that there is no option for a Dreamspell convention. `labels` carries the seal and tone names and, under a school that shows them, the five traditional position names, so that a stored payload renders without the pack (R-3a2's reason).
6. **E3b, the label.** The owner's label is the heading of the Markdown section, so a copy of it cannot be read as the Tzolk'in position.
7. **E3b, egress.** 5.6 said the kin "gives back the exact date within a 52-year cycle". That is false: one kin falls on 73 dates in 52 years (it repeats every 260 counted days). The sentence now says what holds: `dreamspell` is computed from the exact civil date, so it is birth data and passes the same chart gate.
8. **E3c, "repeats after 18,980 days".** True only for counted days (29 February left out); in civil days 52 years are 18,993 or 18,992. The text says what was verified: the same calendar date 52 years later has the same kin, because 52 x 365 = 18,980 = 73 x 260. 26 July 1987 is named as the anchor (an input of the formula, not a test of it), 2012-12-21 as printed by secondary sources, and "computed, not published" is kept for the four related kins and every other date.
9. **E4, the file.** The file is listed, as the other pack bullets do. The anchor is **not** listed as a pack row: E3a states the anchor and the formula, and a second place could disagree with the first. The `draft` mark of the Guide table and the two new schools are stated. **No statement about the pack's version or hash**: see the note below.
10. **Not edited:** the "Output" bullet of 12.9 still lists the eight calendar facts and does not name the Dreamspell count; it is not wrong, only shorter than the payload, and none of the four authorised edits reaches it.

**Note for the build (not SPEC text):** 5.6 said the pack keeps its version and its hash. A Dreamspell row in every school, and two new schools, edit `schools.yaml`, which is one of the four hashed files, so every stored payload's `pack.hash` moves and R-5b's reading of the same move was a contract 2.3 stop. The SPEC text above is silent on version and hash on purpose; the build slice records the choice in its ADR (put the schools in `dreamspell.yaml`, or accept the new hash).

### E3a. SPEC 12.9: the payload

**Where:** 12.9, the bullet "Payload (keys in this order; names are pack keys, ...", its last clause.

**Old:**

````text
and last `labels` (the names, by pack key, of the signs, the Haab period and the lord that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning).
````

**New:**

````text
then `labels` (the names, by pack key, of the signs, the Haab period and the lord that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning), and last `dreamspell` (`count`, `kin`, `seal`, `tone`, `positions`, `conventions` and, when there is no kin, `reason`): the Dreamspell count of the civil date, a modern count (1990) that is not the Tzolk'in position above and does not depend on `correlation`. With D the number of Gregorian days from 26 July 1987 to the date, negative before it, leaving out every 29 February between the two, `kin` (1 to 260) is ((D + 33) mod 260) + 1, so that 26 July 1987, the anchor of the count, is kin 34; `tone` (1 to 13) is ((kin - 1) mod 13) + 1; and `seal` is the pack key of the seal whose number in the pack's list is ((kin - 1) mod 20) + 1. A remainder is never negative, so the formulas also hold before 1987. `count` is `dreamspell`. A 29 February has no kin and never takes a neighbour's: `kin`, `seal`, `tone` and `positions` are `null`, and `reason` is `leap_day`. `positions` holds four more kins by the rules of the pack, `guide`, `analog`, `antipode` and `occult`, each `{ kin, seal, tone }` with `seal` a pack key as above; `conventions` records the pack's rows used. Where the school names no Dreamspell row, `kin`, `seal`, `tone`, `positions` and `conventions` are `null`, `reason` is `not_in_pack` and nothing is computed. The names of the seals and tones that the payload uses, and the five traditional names of the positions under a school that shows them, are in `labels`. Every school of the built-in pack names one Dreamspell row, and there is no option for a Dreamspell convention: the school chooses it. The five schools above name the Dreamspell row `default`, in which the Occult is the kin that adds to 261 with the birth kin (its tone is 14 minus the birth tone); the pack adds `occult-same-tone`, in which the Occult keeps that seal and takes the birth kin's own tone, and `traditional-names`, in which the positions are called by their traditional names and not by plain words, each otherwise as `default`. Names only: nothing says what a position, a seal or a tone means (P2).
````

### E3b. SPEC 12.9: the renderer and the egress

**Where:** 12.9, two bullets: the bullet "Renderer: Markdown with one section for each payload key ..." (part 1) and, two bullets below it, directly after the "Glyphs" bullet, the bullet "Egress (§10.5): the Long Count, ..." (part 2). The two old strings are in different bullets, so the edit has two old and new blocks, `Old` and `New`, then `Old 2` and `New 2`.

Part 1, the renderer.

**Old:**

````text
Markdown with one section for each payload key from `long_count` to `aztec`, ending with the 12.1 footer, `Computed by mesoamerican v1. This is a calculation, not an interpretation.` The sections are also prompt variables, `{{mesoamerican.<key>}}` for each of those eight keys,
````

**New:**

````text
Markdown with one section for each payload key from `long_count` to `aztec` and one for `dreamspell` after them, headed `Dreamspell count (modern, 1990), not the traditional count` (in the language of the render), ending with the 12.1 footer, `Computed by mesoamerican v1. This is a calculation, not an interpretation.` The sections are also prompt variables, `{{mesoamerican.<key>}}` for each of those nine keys,
````

Part 2, the egress.

**Old 2:**

````text
No part depends on the birth place, since none is read, so the place gate has nothing to withhold here.
````

**New 2:**

````text
No part depends on the birth place, since none is read, so the place gate has nothing to withhold here. `dreamspell` is computed from the exact civil date of birth, so it is birth data too and passes the same chart gate, a state without a kin included.
````

### E3c. SPEC 12.9: the Dreamspell fixtures

**Where:** 12.9, the last bullet, "Mesoamerican fixtures", its last sentence.

**Old:**

````text
Every other civil-date fixture is computed on two independent paths and is not a published value; the test says so.
````

**New:**

````text
Every other civil-date fixture is computed on two independent paths and is not a published value; the test says so. Dreamspell fixtures: 26 July 1987 is kin 34, which is the anchor of the count and so an input of its formula and not a test of it; 2012-12-21 is kin 207, as secondary sources print it (no primary text of the count was found); and the same calendar date 52 years later has the same kin, because a 29 February is not counted and 52 x 365 = 18,980 = 73 x 260, so 26 July 2039 is kin 34 again. Every other kin, and the four related kins of any date, are computed on two independent paths and are not published values; the test says so.
````

### E4. SPEC 12.8: the pack file

**Where:** 12.8, the bullet "MM chart-data packs: Mesoamerican (§12.9).", its last sentence.

**Old:**

````text
An Aztec alignment row stores its anchor as a day number, so the code needs no Julian-calendar arithmetic.
````

**New:**

````text
An Aztec alignment row stores its anchor as a day number, so the code needs no Julian-calendar arithmetic. The pack also holds one optional file, `dreamspell.yaml` (§12.9): the twenty seals and the thirteen tones in order, each with its name, and, as rows that a school names, the Guide table (the move of the seal for each tone), the rules of the Analog, the Antipode and the Occult, and the traditional names of the five positions. Every table and row has a `source` note; the Guide table is marked `draft` and its note says what it rests on; the file holds names and numbers only, no meaning of a seal, a tone or a position. A school may name one Dreamspell row besides the six references above, and every school of the built-in pack does; the schools gain `occult-same-tone` and `traditional-names` (§12.9). A school that names none gives `not_in_pack` in the payload; a pack without the file has no row to name, and a school that names a row the pack lacks is refused as above. The loader refuses a seal list that is not twenty long, a tone list that is not thirteen long and a Guide table that lacks one of the thirteen tones (`CHART_DATA_INVALID`).
````

### Validated on a copy

On 2026-11-29, `docs/handoffs/mm-apply-rounds.py R-3a4` applied E3a, E3b, E3c and E4 of this round to a copy of the current SPEC.md and README.md in a scratchpad directory (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in the script's header; `MM_ROUNDS_APPLIED` listing every earlier round, since all are applied; the script gained `'R-3a4'` after `'R-3a3'` in `ORDER` and the four edits in `SPEC`). The edits are parsed out of this file, so what was checked is what the owner reads. The originals were not touched by the copy.
- Each old string occurs exactly once in the SPEC.md of that moment (the script asserts it; E3b has two old strings, in two bullets), and each new string occurs once in the finished copy.
- Diff against SPEC.md: 5 lines changed in place (the 12.8 Mesoamerican bullet, the 12.9 Payload, Renderer, Egress and Fixtures bullets), none added or removed (4370 lines before and after). README.md and `schemas/` are unchanged (no Appendix A text is touched).
- **The script gained numbered replacement pairs** (`Old 2` and `New 2`) because E3b changes two bullets that the "Glyphs" bullet separates. Single-pair edits behave as before: the old and the new parser give identical results on the previous proposal file (17 rounds), and the new one reads this round as four edits (E3b with two pairs). A clean run reads every round of this file, so the earlier rounds still parse.
- `python -I validate_spec_blocks.py`: the untouched copy, the cumulative copy and the real SPEC.md after the application all exit 0 with `problems: 0` and the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown). The English P2 word list of the script: 0 hits in the text of this round. `node scripts/extract-schemas.mjs --check`: 13 schemas, clean before and after.
- Run again after the application, with `R-3a4` in the script's default `APPLIED` list, the script finds nothing to apply (0 lines differ).
- The arithmetic of E3a and E3c was recomputed before the text was drafted (a throw-away script, not in the repository, against the repository's own `mesoamerican-calendar.ts`); the values checked and the values that rest on one source are listed in `spec-edit-log.md`.

### Authorisation

The owner authorised the round by name on 2026-11-29, in chat: "Authorise R-3a4, named Dreamspell", to the question "Authorise Round R-3a4 of the diagrams status 5.6: E3a, E3b, E3c, E4 to be drafted into mm-spec-proposal.md and applied". The words that name it for the log: "Round R-3a4 of docs/handoffs/mm-spec-proposal.md: E3a, E3b, E3c, E4, applied exactly as drafted." **Applied 2026-11-29** with the script's copy, no retyping (`spec-edit-log.md`).

## Round R-CD1

Status: proposal drafted 2026-11-30 by the SPEC writer of plugin phase 3 (CP-3), from ADR-0134 ("Proposed round R-CD1"), `docs/CHART-DIAGRAM-PACKS.md`, `docs/ideas/chart-plugins.md` sections 8 and 10 and the code of phase 2 (`packages/core/src/chartviz/diagram-pack/`), with every number re-read against the code at drafting time (see "What was checked against the code"). **The owner authorised the round on 2026-11-30, in chat, as a blanket reply.** The orchestrator reported the full e2e result and asked "Round R-CD1. Do you authorise it by name? The proposed text is in docs/adr/0134-cp-diagram-packs.md.", together with three other decisions; the owner replied, verbatim: "Yes I authorize all works". **The question named R-CD1; the reply names nothing and is a yes to the whole message.** The orchestrator's brief to the writer lists the authorised edits: **6.6, 12.8, a new 12.18, 5.13 and one sentence of 10.5**. **Not authorised, and not drafted: A.15 (no schema, so `schemas/` and `corepack pnpm schemas:sync` are not involved), any mirror or `share_pack` text (a separate round, R-CD2, which the owner has not authorised), anything in README.md.** SPEC.md and `schemas/` were untouched until the application; the edits are applied by `docs/handoffs/mm-apply-rounds.py` from the text below, as every earlier round was.
**Apply it after every earlier round** (all applied): the old strings below are the text of 6.6, 5.13 and 10.5 as the rounds left them, and the two anchors of E2 and E3 are the lines that start `- **Hostile input.**` (12.8) and `- **KP fixtures.**` (the last bullet of 12.17). No other round is needed. The header `Revisions` line of SPEC.md is not changed.

| Edit | Where | What |
|---|---|---|
| E1 | SPEC 6.6, the adapter sentence | `chart-style` and `chart-diagram` join the adapter list, each with `input_kind: chart` |
| E2 | SPEC 12.8, after the "Hostile input" bullet | one bullet: a diagram pack, beside the chart-data packs |
| E3 | SPEC 12, after 12.17 | a new section 12.18 for diagram packs |
| E4 | SPEC 5.13, the ExportRecord row | the field list of `chart_ref` |
| E5 | SPEC 10.5, "Charts leave through one gate" | one sentence: a diagram pack's picture takes the chart gate, and the place gate when the pack declares `reads_place` |
| A.15 | Appendix A | **None: not authorised** (a JSON schema for `diagram.yaml` is not drafted) |
| 12.1 | SPEC 12.1 (`requires`) | None: a diagram pack is not a provider |
| mirror, `share_pack`, backup | SPEC 6.1, 6.9, 5.7 | **None: R-CD2, not authorised.** 12.18 states the `use` field and says nothing about what a mirror does with it |

**New codes: none for a provider.** One refusal of the export route is named in 12.18, `DIAGRAM_PACK_UNKNOWN` (with the reasons `not_installed`, `disabled`, `invalid` and `incompatible`), and one existing code of that route, `CHART_NEEDS_PLACE`. **Schema: none.** Appendix A has no entry for `diagram.yaml`, for the diagram pack or for `chart_ref` (`grep` of `schemas/` for `chart_ref` and `ExportRecord` finds nothing), so `node scripts/extract-schemas.mjs --check` is run before and after as the check.

### What was checked against the code (2026-11-30; the ADR's numbers were not trusted)

| Statement | Read in | Result |
|---|---|---|
| `ChartRef` has 11 fields: four required (`kind`, `providers`, `as_of`, `language`) and seven optional (`format`, `view`, `pack`, `style`, `text_mode`, `theme`, `header`); `view` is a built-in kind or a pack kind id, `pack` is `{ id, version, hash? }` with `hash` of the form `sha256:` and 64 hexadecimal digits | `packages/core/src/domain/export.ts` lines 93 to 127, `domain/common.ts` (`BundleHash`) | **ADR-0134 and chart-plugins.md section 8 say "ten"; the code has eleven** (the ADR's own list of names has eleven). The text counts eleven. |
| the adapter list of the code | `packages/core/src/packs/context.ts` `BUILTIN_ADAPTERS` | the SPEC's seven placement adapters, `ziwei`, `bazi`, `western-astrology`, the eight MM chart adapters, `kp`, `chart-style`, `chart-diagram` and `rectification` all exist. SPEC 6.6 still calls `rectification` and the eight MM adapters "planned and not built yet" (see "Not edited") |
| closed lists: six node types; 25 layer names; 23 roles, of which a pack may use 22 (not `background`); 25 tones | `chartviz/scene.ts` (`LAYER_NAMES`, `Role`, node types), `chartviz/tones.ts` (`TONES`), `diagram-pack/types.ts` (`DIAGRAM_ROLES`, `RESERVED_LAYERS`, `PLACE_LAYERS`), `diagram-pack/consistency.test.ts` | counted by script: 25, 23 (22 usable) and 25; a test holds each equal to the model's |
| limits: expression depth 6 calls, `for` nesting 3, 64 iterations, `g` and `for` nested 8, 4900 nodes, 20,000 evaluations, 200-character text; art: 128 items, 64 paths and 16 KiB per item, 256 KiB and 8192 segments per pack | `diagram-pack/types.ts` (`DIAGRAM_LIMITS`, `ART_LIMITS`) and the places that read them in `expr.ts`, `load.ts`, `build.ts`, `art.ts` | all match. The serializer's own cap is 5000 nodes; the pack's share is 4900 |
| the 23 library names | `diagram-pack/types.ts` `FUNCTIONS` | 23, as listed |
| credit rules and the footer line | `diagram-pack/credits.ts` (`readCredits`, `diagramCreditLine`) | `attribution` is 1 to 200 printable ASCII characters with no phone-like digit run, no address and no vertical bar; the line is `diagram <id>@<version> ` and then `<what> <licence> <attribution>` for each credit, joined by `; `, with ` (personal use)` after a personal credit |
| the outlined character set | `chartviz/outlines/sc.generated.ts`, `tc.generated.ts` (`TC_SAME_AS_SC`) | all 95 printable ASCII characters are present in both variants (the Traditional variant reads them through `TC_SAME_AS_SC`). The copyright sign and `é` are absent, but a few accented or marked letters are present (`ǒ`, for one), so the text does **not** say that accented letters are absent |
| the place check | `diagram-pack/place.ts`, `load.ts` lines 776 to 785 | four gated providers (`western-astrology`, `hebrew`, `vedic`, `kp`), an allow-list that fails closed, `reads_place` always written and a pack that says `false` but can reach a place-derived field is refused |
| pack import is admin-only and a pack is instance-wide | `packages/core/src/api/routes.ts` (`POST /api/packs/import`, `access: 'admin'`); ADR-0116 decision 6 | true of the code today |
| the person's choice of diagram packs | `packages/core/src/domain/settings.ts` (an uncommitted hunk of the phase-3 core writer: `chart_diagrams`, `{ kinds: [...] }`) | the group name `chart_diagrams` is ADR-0134's and is the one the code is being built with; the text names the group and not its inner shape |
| `DIAGRAM_PACK_UNKNOWN`, the footer line in a saved file, the record's `view` and `pack` being written, the import review, the picker | `grep` of `apps/` and `packages/` for `DIAGRAM_PACK_UNKNOWN` finds only documents | **not built at drafting time.** The text states them as requirements (MUST), never as facts; see the next table |

### Which sentences of 12.18 are true of the code and which are required of the later slices of phase 3

The SPEC text carries no "planned" or "not built" statement. A sentence that is true of the code of phase 2 is in the present tense. A sentence about the export route, the saved file, the record, the import review or the picker uses MUST (or "must"), as the SPEC does for a requirement, so it does not claim that anything is built.

| Bullet of 12.18 | Status at drafting |
|---|---|
| Output, Files and release, What a pack names, The template, Expressions, The typing rule, Limits, Art, Reads and the place | **built** (phase 2: the loader, the evaluator, the closed lists; committed) |
| Credits: the fields, the licence shapes, the line's format | **built** (`credits.ts`) |
| Credits: shown wherever a pack is listed or drawn; the line in the footer and the `<desc>` of every saved file; an outlined export that cannot draw it is refused | **required** (phase 3: the export route and the web) |
| Export | **required** (phase 3, export route and the pack branches of ADR-0132) |
| Record | **required** (phase 3; the two fields of `ChartRef` exist since ADR-0132) |
| Import and choice: admin-only and instance-wide | **built** (existing import route) |
| Import and choice: the review, the acknowledgement, the P2 warnings, the labelled tone, the `chart_diagrams` group and the picker | **required** (phase 3: import review, picker, settings) |
| The importer's responsibility | a statement of the licence stance, **not a feature** |

### What this draft changes from ADR-0134's proposed round (strikable; each is a correction the code or the owner's decisions demanded)

1. **E4, eleven fields, not ten.** The ADR says "ten" and lists eleven names. The code has eleven (four required, seven optional). The text lists all eleven and says which are optional and which values each takes.
2. **E2, no "never carries an address" and no "calculates nothing a provider does not give".** A credit's `source` **is** an https address (shown as text only), so "never carries an address" is false as written; the text says that no field is followed as an address. A pack **does** do arithmetic (`add`, `mul`, `polar`, `scale`); what the rule says is where a computed value may go. The text says that.
3. **E3, the typing rule is stated in full, including what it does not do.** ADR decision 3 adds that a `for` whose count is computed repeats shapes only, and that the rule does not stop computed geometry from showing or hiding a literal text. Both are in the text, because the second is the reason the import lints a pack's words.
4. **E3, two requirements beyond the ADR's list, from the owner's decisions of 2026-11-29 and 2026-11-30 (COMMON-CP3.md): the P2 warnings at import with the pack's own tone choices labelled as the pack's, and the group `chart_diagrams`.** The ADR's list for 12.18 names neither. Without the first, the typing-rule bullet would state the limit of the rule and say nothing about what protects P2 for an imported pack. They are in the one "Import and choice" bullet and are easy to strike.
5. **E3, the paper.** The engine draws the background rectangle, which a pack may not use as a role; this is why the footer of a saved file always lands on a background. One sentence.
6. **E3, no mirror text.** The credit field `use` (`shared` or `personal`) is stated as a field and as something the picker and the review show. The text does not say that a pack with a `personal` credit is not shareable, since that is the mirror rule of R-CD2. Likewise nothing is said about `share_pack` or the backup.
7. **E3, the place gate has two layers of text, as the code has.** The static check of what a pack can read (built) and the gate at export (required). `CHART_NEEDS_PLACE` is an existing code of the export route; it was not in the ADR's proposed text and is named once because a pack without a branch for a payload without a place needs it.
8. **E5, one sentence only,** the one the ADR proposes; it does not repeat the gate's rules.
9. **E1, only the two names are added.** SPEC 6.6 says `rectification` and the eight MM chart adapters are "planned and not built yet"; that is stale (all nine are in `BUILTIN_ADAPTERS`), and it is **not** one of the authorised edits, so it is not touched. The owner can authorise a correction by name.
10. **Not edited:** the 5.13 Settings row does not list `chart_diagrams` (it does not list `chart_styles` either; only the 12.18 bullet names it), 5.13's ExportRecord row still omits `reading_revision` and `prompt_ref` (not part of `chart_ref`), and the section 16 table has no row for the chart plugins.
11. **E3, four sentences of the ADR and the guide were narrowed or dropped after a check against the code.** (a) "An SVG or a raster image cannot be in a pack": a pack may hold PNG, JPEG and WebP images (deck art), so only the true part is kept: the data files of a diagram pack are YAML and JSON, the pack reader refuses an SVG file, and the template has no field that takes an image or an address. (b) "Neither the copyright sign nor an accented letter" is dropped: the outlined set holds `ǒ` and other marked letters, and the clause would go stale whenever `chart:outlines` adds characters; the text says only that all 95 printable ASCII characters are in the set. (c) "A pack arrives only by an administrator's import" is dropped: `installPackFiles` is also called at boot (built-in packs), by the mirror import and by `seshatctl`. (d) "Nothing in a pack says what a placement means" is replaced: the typing rule keeps computed numbers out of a text, but an author can write a literal word, so the text says the app adds no interpretation and that the author's words are checked at import.
12. **Tense.** Every sentence about the export route, a saved file, the record, the import review, the picker, the `chart_diagrams` group and the (i) text of a term uses MUST (or says "MUST" of the thing it requires), including the 12.8 bullet, which says that credits "MUST travel" with a picture. **E5 stays in the present tense on purpose:** it is the ADR's authorised wording, it states a rule of what may leave (as the other sentences of that paragraph do), and it cannot be false while no picture of a pack can leave.

### E1. SPEC 6.6: the adapters

**Where:** section 6.6 "Method pack", the first paragraph, the parenthesis that ends the list of the chart-based built-in adapters.

**Old:**

````text
(these are context providers rather than placement methods; see §12).
````

**New:**

````text
(these are context providers rather than placement methods; see §12). The adapters `chart-style` and `chart-diagram` carry data for the chart pictures and calculate nothing; each has `input_kind: chart`. A `chart-style` pack changes how the built-in pictures are drawn (a palette, glyphs, layout numbers and short labels; `docs/CHART-STYLE-PACKS.md`), and a `chart-diagram` pack draws a picture of its own from a template (§12.18).
````

### E2. SPEC 12.8: one bullet on diagram packs

**Where:** 12.8, directly after the line that starts `- **Hostile input.**` (the bullet that follows the chart-data pack bullets).

**Insert** (one new bullet line):

````text
- **Diagram packs (§12.18).** A method pack with `adapter: chart-diagram` and `input_kind: chart` draws one picture of one chart provider's payload from a template. Its files are `diagram.yaml`, an optional `art.yaml` and `samples/*.json`, all listed in `data`, with `ATTRIBUTION.md` for people. It reads one provider's payload, only through the pointers it declares in `reads`, and changes no calculation of a provider. Its template has no field that takes code, an image, a colour or an address that the app follows (a credit's `source` is shown as text only), and a number that it works out drives the geometry of the picture and never a text, a key, a tone or a condition. Its credits are required, and they MUST travel with every picture of it. Several diagram packs can be installed side by side, and which of them a person sees MUST be that person's choice (§12.18). Authors' guide: `docs/CHART-DIAGRAM-PACKS.md`.
````

### E3. SPEC section 12: diagram packs

**Where:** section 12, directly after the line that starts `- **KP fixtures.**` (the last bullet of 12.17, added by R-5c; the blank line and the `---` after it stay).

**Insert** (a blank line, then this section):

````text
### 12.18 Diagram packs (`chart-diagram`, grammar release 1)

- Output: a diagram pack draws one picture of one chart provider's payload from a template (a numeral, a compass, a diagram of centres and channels). It is a method pack (§6.6, §12.8) with `adapter: chart-diagram` and `input_kind: chart`, not a new kind of pack. It draws what a payload holds and calculates no chart of its own, and the app adds no interpretation to a picture (P2); the words that an author writes in a pack are checked when it is imported (below). Several diagram packs can be installed side by side. The authors' guide, which is the public contract of the format, is `docs/CHART-DIAGRAM-PACKS.md`.
- Files and release: `diagram.yaml` (the template), `art.yaml` (optional: path data), `samples/<name>.json` (at most eight fictional or computed payloads of the provider, which are the pack's own tests) and, for people, `ATTRIBUTION.md`; the first three are listed in `data`. The data files of a pack are YAML and JSON only (a `data` entry of another type is refused), the pack reader refuses an SVG file wherever it is, and the template has no field that takes an image or an address. `diagram.yaml` starts `schema: seshatlas/diagram/v1`, which is grammar release 1 (`art.yaml` starts `schema: seshatlas/diagram-art/v1`). A new function or form is a new release. A key that a release does not know is refused, not ignored, at every level, and a pack written for a release that the build does not know is refused with a finding, never half-read.
- What a pack names: the `provider` it draws, one of the eleven chart providers (`ziwei`, `bazi`, `western-astrology`, `mesoamerican`, `hebrew`, `human-design`, `vedic`, `feng-shui`, `numerology`, `gematria` and `kp`; the sky providers `lunar` and `moon` are never drawn); `requires.provider_version`, the version of that provider's payload that the pack was written for, an exact match; `kind`, a word of the form `^[a-z][a-z0-9-]{0,39}$` that names the picture; `family`, one of `western`, `ziwei`, `bazi`, `vedic` and `cycles`, the style family whose palette colours the pack's tones (a pack cannot make a family); `canvas`, a width and a height of 50 to 2000 each; at most four options of its own, each with two to eight words and a default (`density` is built in); at most sixteen named literal tables; `reads` and `reads_place`; `credits`; and `table`, the table twin, a caption and one to eight column names. The kind id of the picture is `pack:<pack id>/<kind>` and is at most 64 characters in all; a pack for which it would be longer is refused when it is installed.
- The template: a list of entries, each a node or a `for` that repeats nodes, and either may carry a `when` condition. A node is one of six types and nothing else: `g`, `path`, `line`, `circle`, `rect` and `text`, the closed scene model of the chart pictures. A pack cannot add a node type, a layer, a role or a tone. A layer is one of the 25 layer names of the scene model other than `header` and `footer`, which are the engine's own, and, unless the pack declares `reads_place: true`, other than `houses` and `angles`. A role is one of the 22 roles of the scene model other than `background`. A tone, a fill or a halo is one of the 25 tones of the scene model: a name and never a colour, which the person's chart style for the pack's family turns into a colour. The engine draws the paper itself, a background rectangle the size of the canvas, so that the credit line of a saved file always lands on a background, and a pack may not draw one. A node may be a mark of the figure, and each mark has one row, in drawing order, in the table twin, so that the picture and its table cannot differ. A node may carry a glossary term id, written out; the text of its (i) MUST come from a guide pack (§6.10) and never from the pack.
- Expressions: a value is a literal, a list of scalars, `{ ptr }` (a pointer into the payload), `{ var }` or `{ fn, args }`. The library of release 1 is exactly 23 functions: `ptr`, `lit`, `add`, `sub`, `mul`, `div`, `mod`, `min`, `max`, `round`, `index`, `len`, `lookup`, `eq`, `in`, `not`, `and`, `or`, `if`, `fmt`, `label`, `polar` and `scale`; there is no `lt` and no `gt`. A pointer reads own properties of the payload only, at most eight segments, and must lie inside `reads`; a field that is missing reads as null. There is no string building from data, no regular expression, no user function, no assignment and no loop but the bounded `for`. Every result is a finite number within 100,000 or a typed error, never a guess.
- The typing rule: every expression is literal (written in the template), payload (read from it, or a `label`, `fmt`, `lookup`, `index`, `len`, `eq`, `in` or `if` of payload things) or computed (arithmetic, `polar`, `scale` or `round` over anything that is not literal). A computed value drives coordinates, sizes, widths, rotations and repeat counts only. It never reaches a text, a table cell, a `label` or `lookup` key, `fmt`, a tone, a `term` or a condition (`when`, `if`, `eq`, `in`, `not`, `and`, `or`), and a `for` whose count is computed repeats shapes only, with no text, no mark, no term and no tone chosen from the payload inside it; the loader refuses a pack that breaks the rule. A text is a literal written in the template, a `label` (a name that the payload itself carries, in the language of the picture) or one number written by `fmt`. The rule keeps a number that the pack worked out away from anything a reader takes for a statement; it does not stop computed geometry from showing or hiding a text that the pack wrote, which is why the words of an imported pack are checked at import (below).
- Limits, all checked when a pack is loaded and the run-time ones again when it is drawn: nested calls in one expression 6; `for` inside `for` 3; iterations of one `for` 64; `g` and `for` nested 8; pointer segments 8; nodes that a template can draw 4900, a static bound in which the declared maxima of its loops multiply and a group counts itself and its children (the scene's own cap is 5000, and the layer groups take the rest); evaluations in one build 20,000; and a text of at most 200 characters with no control or bidirectional character and no run of 8 or more digits, which the redactor would read as a telephone number (§10.5). The evaluator is a pure function of the pack, the payload and the options, with no clock and no randomness, so the same inputs give the same bytes, and its refusals are typed errors that never carry payload content. A pack is judged whole: with any finding no pack is loaded, and a pack that cannot draw its own samples, at every density and every value of its options, is refused.
- Art: `art.yaml` holds path data and nothing else, items of the form `{ box, paths }` with each path `{ d, fill?, stroke?, width? }`, where a fill and a stroke are tones. There is no raster image, no `href`, no gradient, no clip, no `fill-rule`, no transform and no colour, and any other key is refused by name. Each `d` is in the closed path grammar of the scene (the commands `M L H V C S Q T A Z` and plain decimals, at most 400 segments and 4 KB), every number lies between minus the larger side of the item's box and twice that side, and the loader writes the path out again from its parsed form, with two decimals, and never copies the text through. The art budget of a pack is 128 items, 64 paths and 16 KiB of path text in an item, 256 KiB of path text in all (a `d` written in the template counts) and 8192 segments.
- Credits: `credits` is a list of 1 to 16 entries `{ what, licence, author, source?, attribution, use }`. `what` is `art`, `layout` or `text`, and the list has an entry for the `layout` always and an entry for the `art` when the pack has an `art.yaml`. `licence` is an SPDX identifier or expression or `LicenseRef-...`; only its shape is checked, never whether it is true. `author` is one plain line, `source` an https address that is shown as text and never followed, and `attribution` one plain line of 1 to 200 printable ASCII characters with no run of 8 or more digits, no address and no vertical bar. `use` is `shared` or `personal`. The credits are data that the app MUST show wherever a pack is listed or drawn: in the import review, in the picker, under the picture, in the export dialog and in the print view. Every saved file, SVG or PNG, MUST carry one line, in its footer and in its `<desc>`, that nothing can switch off: `diagram <id>@<version>` followed by `<what> <licence> <attribution>` for each credit, the credits joined by `; `, and ` (personal use)` after a credit whose `use` is `personal`. In outlined text the line MUST be drawn from the closed character set of the outlined pictures, which holds all 95 printable ASCII characters; an outlined export that cannot draw the line MUST be refused with a typed reason that points to editable text, and never saved without it. The line is the only carrier of the credits in a PNG.
- Reads and the place: `reads` is the whole list of fields that the template can read, 1 to 200 pointer patterns in which `*` stands for one segment, and a pointer outside it is refused. `reads_place` is `true` or `false` and is always written; it says whether the template can read a field that depends on the birth place. For `western-astrology`, `hebrew`, `vedic` and `kp`, the providers whose payload can hold the place, the loader counts a pattern as place-derived unless it lies inside a short list of fields known not to depend on the place (the bodies' longitudes and signs, the names, the options), so that a field added to a payload later counts as place-derived until it has been read and added to the list; the payload of every other provider never holds the place. A pack that declares `reads_place: false` and can reach a place-derived field is refused, and the layers `houses` and `angles` need `reads_place: true`.
- Export: a picture of a diagram pack MUST go through the export route of the built-in pictures, whose request names the kind id `pack:<pack id>/<kind>`, with the order of its gates unchanged: consent, the chart gate, then the place gate when the pack declares `reads_place` (§10.5). Its options are the pack's declared options and `density`, and its picture family is the pack's `family`. A pack that reads the place and has no branch for a payload without it MUST be refused as `CHART_NEEDS_PLACE` when the place is withheld. A request that names a pack that is not installed, is disabled, is invalid or no longer fits the version of its provider's payload MUST be refused with `DIAGRAM_PACK_UNKNOWN` and one reason, `not_installed`, `disabled`, `invalid` or `incompatible`, and MUST never be answered with another picture: a saved file is the picture that was asked for.
- Record: a saved file MUST write the ExportRecord of §5.13 with `chart_ref.view` set to the kind id and `chart_ref.pack` set to the pack's `{ id, version, hash }`, and MUST put both in the audit event.
- Import and choice: import of a pack is admin-only and instance-wide, as for every pack, so that a pack an administrator imports is on the instance for every account. The import MUST first show a review with the credits of the pack (`what`, licence, author, source, attribution and `use`) and the sentence "the importer is responsible for having the right to use and store it", and MUST store the importer's acknowledgement in the audit event. The strings of the pack MUST be checked against the P2 lint of §6.10 and each finding shown as a warning at import, and a tone that a pack chooses from the payload MUST be shown as the pack's own choice. A person's choice of diagram packs MUST be a group of the settings document, `chart_diagrams`, which lists the pack kinds that the person chose; installing a pack MUST never add one to anybody's tabs or picker (§6.6), only the person chooses, and the picker MUST show each pack's `use` and licence.
- The importer's responsibility: the importer is responsible for having the right to use and store a pack. The project ships the engine, the format, the authors' guide and neutral example packs of its own geometry, and no third-party art or third-party arrangement of a figure as a diagram pack; it fetches no pack from any address. The program's licence does not change a pack's licence, nor the reverse, and the credits of a pack say what it may be used for. This is a reading and not legal advice (§14.9, `docs/LICENSING.md`).
````

### E4. SPEC 5.13: the `chart_ref` field list

**Where:** 5.13, the ExportRecord row, the sentence that describes `chart_ref`.

**Old:**

````text
`chart_ref` (`{ kind: entity_chart, providers[], as_of, language }`) marks the copy of a birth chart, which is an export like any other (§10.5); the record holds no chart text, birth data or name.
````

**New:**

````text
`chart_ref` marks the copy of a birth chart, or the picture of one that was saved as a file, which is an export like any other (§10.5). It is `{ kind: entity_chart, providers[], as_of, language }` (`language` is `zh-CN`, `zh-TW` or `en`) and, for a picture saved as a file, seven optional fields, all absent from the record of a copy: `format` (`svg` or `png`); `view`, the picture drawn, a built-in picture kind or `pack:<pack id>/<kind>` for a diagram pack (at most 64 characters, §12.18); `pack`, `{ id, version, hash? }`, the diagram pack that drew a `pack:` view, with its checksum (`sha256:` and 64 hexadecimal digits) when it is known; `style`, `default` or the `id@version` of the chart style pack the picture was drawn in; `text_mode` (`live` or `outlined`); `theme` (`light`, `dark` or `print`); and `header` (`minimal`, `label` or `full`). `view` and `pack` are independent: a record may hold either without the other. The record holds no chart text, picture, birth data or name.
````

### E5. SPEC 10.5: the gates of a diagram pack's picture

**Where:** 10.5, the paragraph "Charts leave through one gate.", its last sentence.

**Old:**

````text
and if that record cannot be written nothing is copied.
````

**New:**

````text
and if that record cannot be written nothing is copied. A picture drawn from a diagram pack (§12.18) takes the chart gate like every chart, and the place gate as well when the pack declares `reads_place`.
````

### Validated on a copy

On 2026-11-30, `docs/handoffs/mm-apply-rounds.py R-CD1` applied E1 to E5 of this round to a copy of the current SPEC.md and README.md in a scratchpad directory (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in the script's header; `MM_ROUNDS_APPLIED` listing every earlier round, since all are applied; the script gained `'R-CD1'` at the end of `ORDER` and the five edits in `SPEC`: E1, E4 and E5 are replacements, E2 an insert after the line that starts `- **Hostile input.**`, E3 a section after the line that starts `- **KP fixtures.**`). The edits are parsed out of this file, so what was checked is what the owner reads. The originals were not touched by the copy.
- Each old string occurs exactly once in the SPEC.md of that moment (the script asserts it), each anchor matched exactly one line, and each new or inserted text occurs once in the finished copy.
- Diff against SPEC.md: 3 lines changed in place (the first paragraph of 6.6, the ExportRecord row of 5.13, the paragraph "Charts leave through one gate" of 10.5) and 18 added (one bullet in 12.8; section 12.18, 17 lines with its blank lines); 4370 lines before and 4388 after. README.md and `schemas/` are unchanged.
- `python -I validate_spec_blocks.py`: the untouched copy, the cumulative copy and the real SPEC.md after the application all exit 0 with `problems: 0` and the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown); the inserted text has no fenced block. `node scripts/extract-schemas.mjs --check` and `corepack pnpm schemas:check`: 13 schemas, clean before and after (no schema file written).
- **P2 word scan.** The script's English list (you, your, will, shall, should, going to, ought to, lucky, favourable, auspicious, fortunate, ominous and the rest): **0 hits** in the inserted text. A second scan with the list of R-5c's check, widened (good, bad, strong, weak, benefic, malefic, favour, fortun, best, predict, forecast, verdict, score, omen, harm, destiny, fate, advice, must): **21 hits, all explained.** Twenty are the requirement keyword MUST of the bullets that state what the later slices of phase 3 do, one is "must lie inside `reads`" (the pointer rule), and one hit is "advice" in "a reading and not legal advice" (a licence disclaimer, not an interpretation). There is none of the other words.
- The test files that read SPEC.md (`packages/core/src/bundle/appendix-b.test.ts`, `packages/core/src/packs/spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`) and the schema parity test `packages/core/src/domain/parity.test.ts`: 161 tests pass.
- Run again after the application, with `R-CD1` in the script's default `APPLIED` list, the script finds nothing to apply (0 lines differ).
- Checked against the code, not the ADR (the table "What was checked against the code" above): the count of `ChartRef` (11, not 10), the closed lists, the limits, the 23 names, the credit rules and the credit line, the place check, the outlined set, the admin-only import, and that `charts-copy.ts` writes only the four required fields of `chart_ref` (so "absent from the record of a copy" is true).

### Authorisation

The owner authorised the round on 2026-11-30, in chat, in a **blanket reply**. The orchestrator reported the full e2e result and asked "Round R-CD1. Do you authorise it by name? The proposed text is in docs/adr/0134-cp-diagram-packs.md.", with three other decisions in the same message; the owner replied, verbatim, "Yes I authorize all works". The question named R-CD1, and the reply is a yes to the whole message and names nothing. The orchestrator's brief to the SPEC writer lists the authorised edits: 6.6, 12.8, the new 12.18, 5.13 and one sentence of 10.5. The formula that the log uses for the application (it is the writer's, not the owner's words): "Round R-CD1 of docs/handoffs/mm-spec-proposal.md: E1, E2, E3, E4, E5, applied exactly as drafted." Not authorised and not done: A.15 (a schema), any mirror or `share_pack` text (round R-CD2), README.md. **Applied 2026-11-30** with the script's copy, no retyping (`spec-edit-log.md`).

## Round R-CD2

Status: proposal drafted 2026-11-30 by the SPEC writer of plugin phase 3 (CP-3), from ADR-0134 ("What phase 3 must do", item 8), `docs/ideas/chart-plugins.md` sections 7 and 10 (question 1), the mirror and pack code read for this round (`apps/server/src/mirror/export.ts`, `mirror/import.ts`, `packs/views.ts`, `backup/backup.ts`, `packages/core/src/chartviz/diagram-pack/credits.ts`) and SPEC 6.1, 6.9, 14.2 and 14.3. **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched by this round.
**Authorisation, as relayed.** A message from the coordinator to this writer, sent while R-CD1 was being applied (2026-11-30), says that the owner answered in chat (AskUserQuestion, option text verbatim) "Authorise R-CD2, packs and decks (Recommended)" to the question "Round R-CD2 (not yet authorised by name): the mirror rule of your licence flow. It would make the mirror export skip the files of any diagram pack that says `share_pack: false` or carries a personal-use credit, leaving a stub that lists the credits (the backup still keeps them). It would also make the existing deck rule real: SPEC 6.1/6.9 already say export refuses when `share_pack` is false, but the code only reads it. Effect on an existing install: a deck imported with `share_pack: false` would stop being copied into the mirror. Authorise R-CD2 by name?", and "No schema (Recommended)" to the question "Optional A.15 ... Add it?" (so A.15 stays out and no schema is drafted). **This writer saw the coordinator's message and not the owner's reply.** The edits below are drafted on that message and are not applied, because a record of the owner's authorisation that rests on a relayed message is for the coordinator or the owner to confirm before SPEC.md, which is the owner's file, is changed. **The effect on an existing install is the owner's own description: a deck imported with `share_pack: false` stops being copied into the mirror.**
**Confirmed by the coordinator, 2026-11-30, before the application.** The coordinator (the orchestrating session) put that question to the owner itself in chat (AskUserQuestion) and read the owner's answer in the tool result, not through a relay: the answer to the R-CD2 question was **"Authorise R-CD2, packs and decks (Recommended)"**, and the answer to the A.15 question was **"No schema (Recommended)"**. The SPEC writer, which saw only the coordinator's message, held the application; the coordinator applied the round from the copy the script builds. The owner has not yet read the six "What this draft changes from the coordinator's description" items below; each is strikable.
**Apply it after R-CD1** (applied 2026-11-30): E3 is inserted after the bullet of 12.18 that starts `- Import and choice:`, which R-CD1 adds. No other round is needed. The header `Revisions` line of SPEC.md is not changed.

| Edit | Where | What |
|---|---|---|
| E1 | SPEC 6.1, the Export bullet | the mirror respects `share_pack` for a deck and for a diagram pack; the backup keeps every pack |
| E2 | SPEC 6.9, the bullet on imported commercial decks | one sentence: such a deck is not copied into the mirror |
| E3 | SPEC 12.18, after "Import and choice" | a "Sharing" bullet: when a diagram pack is not shared, and what the mirror does |
| E4 | SPEC 14.2, the Backups bullet | the backup carries every installed pack, whatever its `export_policy` |
| E5 | SPEC 14.3, a new paragraph at the end | the rule: which packs the mirror leaves out, the stub, the index entry, the import |
| P5, Glossary "Mirror", Testing "Mirror: export, wipe, import" | SPEC 2, 3, 15 | **None: reported, not edited** (see "Contradictions found") |
| A.15, README.md, `schemas/` | | None |

**New codes: none. Schema: none.** `export_policy.share_pack` already exists in Appendix A (`common.v1.json`, `exportPolicy`) and the stub is a mirror file, not a pack; `grep` of `schemas/` for the mirror's `index.yaml` finds nothing, so `node scripts/extract-schemas.mjs --check` is run before and after as the check.

### What was read, and what the code does today (2026-11-30)

| Fact | Read in | Result |
|---|---|---|
| `share_pack` is read and never enforced | `apps/server/src/packs/views.ts` line 134 (`share_pack: m.export_policy?.share_pack ?? true` in `deckSummary`); `grep` of `apps/`, `packages/` and `scripts/` for `share_pack` | the one reader is that summary; the `seshatctl` command line has `pack validate` and **no `pack export`** (`packages/cli/src/main.ts`), so the 6.1 sentence "Export: `seshatctl pack export` ... refuses" describes a command that does not exist |
| the mirror copies every installed pack, with no filter | `apps/server/src/mirror/export.ts` `renderMirror`, the loop over `app.packs.all()` (lines 429 to 441): `copies.set(path, <the pack's folder>)` for each, and an entry `{ ref, kind, source, enabled, installed_at, checksum, path }` in `index.yaml` | confirmed; `counts.packs` is the length of that list |
| who calls `renderMirror` | `mirror/export.ts` `exportNow` (the `seshatctl export mirror` command and the nightly job) and `apps/server/src/me/export.ts` `accountFiles` | `accountFiles` copies only `attachments/` ("the packs are the instance's"), so the account export holds no pack and is not affected |
| the importer installs every pack of `index.yaml` from its folder | `mirror/import.ts`: `IndexFile` (line 92, `packs[]`), the loop `for (const kind of INSTALL_ORDER)` (lines 461 to 488: `readPackDir`, `installPackFiles`, then a checksum comparison that throws `MirrorError`), the result type (line 212, `packs: { installed, unchanged }`) and the row update (line 910) | a folder with no pack files would fail at `readPackDir` or at the checksum check: the importer has to know a stub |
| the backup holds every pack | `apps/server/src/backup/backup.ts` line 117 (`filesUnder(app.paths.packs, 'packs')`) | confirmed; nothing there reads `export_policy` |
| a diagram pack's shareability | `packages/core/src/chartviz/diagram-pack/credits.ts` `diagramShareable(credits)` (true when no credit has `use: personal`) | exists since phase 2; nothing calls it yet |
| what a deck manifest can list as credits | SPEC 6.1 and Appendix A (`common.v1.json`: `license` with `spdx`, `url`, `note`; `publisher`; `authors[]`; `ATTRIBUTION.md` is a pack file, not a field) | a deck has no `credits` list; the stub lists its `license`, `publisher` and `authors` |
| which kinds carry `export_policy` | SPEC 6.1 ("optional common fields") | every kind; this round covers decks and diagram packs only, as the question quoted above says |

### Contradictions found (reported; not edited, because the relayed authorisation names the mirror rule and not these sentences)

1. **P5 (SPEC section 2): "A plain-file mirror ... MUST be sufficient to rebuild the database from scratch, and `seshatctl import mirror` MUST do so."** After this round that is true of everything except the packs that are not shared. The backup (§14.2) is the copy that rebuilds them.
2. **Glossary, row "Mirror": "Plain-file export of the whole database."** The same.
3. **Section 15, tests: "Mirror: export → wipe → import → identical bundle hashes."** True for a database whose packs are all shared; a reading that pins a deck that the mirror did not carry cannot give the same bundle after an import.
4. **6.1 and 6.9.** Only 6.1 says export "refuses when false"; 6.9 says the UI MUST default `share_pack: false` for an imported commercial deck and says nothing of export. The `seshatctl pack export` of 6.1 is not built. After this round the mirror is the one export of a pack that respects the flag, and E1 says so.
5. **Other kinds.** 6.1 gives every kind `export_policy.share_pack`; this round enforces it for decks and diagram packs only. An overlay, a spread, a prompt pack, a guide pack or a method pack of another adapter with `share_pack: false` is still copied by the mirror. If the owner wants all kinds, E1 and E5 change from "a deck and a diagram pack" to "any pack".
6. **A one-way compatibility effect of `shared: false`.** `IndexFile` is a non-strict `z.object`, so an importer built before this round drops the new key, tries to install the stub folder and stops with a `MirrorError`. A mirror that holds a stub is not importable by an older build; the ADR of the mirror slice should say so.

If the owner wants P5, the Glossary row and the test line brought into line, the text is, for P5, "A plain-file mirror ... MUST be sufficient to rebuild the database from scratch, except for the files of a pack that is not shared (§14.3), which the backup holds, and `seshatctl import mirror` MUST do so", for the Glossary, "Plain-file export of the whole database, without the files of a pack that is not shared", and for the test line, "Mirror: export → wipe → import → identical bundle hashes (every pack shared)". That would be one more round; it is not drafted as an edit here.

### What this draft changes from the coordinator's description (strikable; each is a choice the SPEC text needed that the description did not make)

1. **E5, the stub is `NOT-SHARED.yaml`, in the pack's own folder, and the index entry gains `shared: false`.** The description says only "a stub that lists the pack id, version and credits". The file name, the key, the two reasons (`share_pack` and `personal_use`) and the statement that `counts.packs` still counts the pack are choices of this draft. The writer of the mirror may rename them if the owner prefers; the text then changes.
2. **E5, the importer reads the stub and installs nothing.** The description is about the export. Without this sentence a mirror with a stub cannot be imported (see "What was read"), so it is part of the rule. It also says that the import names the packs it did not install.
3. **E5 and E3, the stub of a deck lists its `license`, `publisher` and `authors`.** A deck has no `credits`; these are its credit fields (6.1).
4. **E1 and E2 name a deck and a diagram pack only, as the question does** (item 5 of "Contradictions found").
5. **E3 and E5 use MUST.** Nothing of the mirror rule is built at drafting time, so each sentence about what the mirror does uses MUST, as R-CD1 did for the export route. E4 is true of the code today (the backup holds `packs/` whole).
6. **E2 is one sentence, in 6.9, where the description named "6.1/6.9".** 6.9 has no export sentence to make true; the sentence points to 14.3. It is the most strikable edit.

### E1. SPEC 6.1: the Export bullet

**Where:** section 6.1 "Common rules", the last bullet, the one that starts `- Export:`.

**Old:**

````text
- Export: `seshatctl pack export <id>[@version] --zip`. Respects `export_policy.share_pack` (refuses with a message when false).
````

**New:**

````text
- Export: `seshatctl pack export <id>[@version] --zip`. Respects `export_policy.share_pack` (refuses with a message when false). The plain-file mirror (§14.3) respects it too, for a deck and for a diagram pack (§12.18): it does not copy the files of such a pack when `share_pack` is false, and a diagram pack is also not copied when any of its credits has `use: personal`; it leaves a stub in their place. The backup (§14.2) keeps every installed pack.
````

### E2. SPEC 6.9: one sentence on a deck

**Where:** section 6.9 "Licensing and privacy flags", the third bullet, the one that starts `- For imported commercial decks`.

**Old:**

````text
- For imported commercial decks the UI MUST default `export_policy.share_pack: false` and `images_in_bundle: false`, and explain why in one line.
````

**New:**

````text
- For imported commercial decks the UI MUST default `export_policy.share_pack: false` and `images_in_bundle: false`, and explain why in one line. A deck whose `share_pack` is false is not copied into the plain-file mirror (§14.3).
````

### E3. SPEC 12.18: the Sharing bullet

**Where:** section 12.18, directly after the line that starts `- Import and choice:` (the bullet that R-CD1 adds).

**Insert** (one new bullet line):

````text
- Sharing: a diagram pack is not shared when its `export_policy.share_pack` is false or when any of its credits has `use: personal`. The plain-file mirror MUST NOT copy the files of a pack that is not shared, and MUST leave a stub in their place that lists its id, its version and its credits (§14.3). The backup keeps every installed pack (§14.2), so a pack that was imported for personal use is kept in the backup and is not handed on in a mirror.
````

### E4. SPEC 14.2: the backup keeps every pack

**Where:** section 14.2, the bullet that starts `- Backups:`, the clause that lists what the tarball holds.

**Old:**

````text
+ attachments + packs as a tarball;
````

**New:**

````text
+ attachments + packs as a tarball (every installed pack, whatever its `export_policy`: a restore needs them);
````

### E5. SPEC 14.3: packs that are not shared

**Where:** section 14.3 "Plain-file mirror", directly after the line that starts `Reading files use YAML front matter with the storage form of the reading` (the last paragraph of the section; the blank line and the heading 14.4 after it stay).

**Insert** (a blank line, then this paragraph):

````text
**Packs that are not shared.** The mirror MUST leave out the files of a pack that is not shared: a deck whose `export_policy.share_pack` is false, and a diagram pack (§12.18) whose `export_policy.share_pack` is false or any of whose credits has `use: personal`. A pack of any other kind is copied as before. In place of its files the pack's folder under `packs/` holds one file, `NOT-SHARED.yaml`, with the pack's `ref` (`<id>@<version>`), its kind, the reason (`share_pack` when the policy says false, else `personal_use`) and its credits: for a diagram pack its `credits` (`what`, `licence`, `author`, `source`, `attribution` and `use`), for a deck the `license`, `publisher` and `authors` of its manifest, and nothing else of the pack. The pack keeps its entry in `index.yaml`, which counts it in `counts.packs`, with `shared: false` added; an entry without that key is shared. `seshatctl import mirror` MUST read such an entry, install nothing for it and name the packs that it did not install, so a mirror that holds a stub does not rebuild that pack. The backup (§14.2) carries every installed pack, whatever its `export_policy`, and is the copy to restore from.
````

### Validated on a copy

On 2026-11-30, `docs/handoffs/mm-apply-rounds.py R-CD2` applied E1 to E5 of this round to a copy of the current SPEC.md (which already holds R-CD1) and README.md in a scratchpad directory (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in the script's header; the script gained `'R-CD2'` after `'R-CD1'` in `ORDER` and five rows in `SPEC`: E1, E2 and E4 are replacements, E3 an insert after the line that starts `- Import and choice:`, E5 a section after the line that starts `Reading files use YAML front matter with the storage form of the reading`; `R-CD2` is **not** in the default `APPLIED` list). **Only the copy was built. The real SPEC.md, README.md and `schemas/` were not touched by this round.**
- Each old string occurs exactly once in the SPEC.md of that moment (the script asserts it), each anchor matched exactly one line, and each new or inserted text occurs once in the finished copy.
- Diff against SPEC.md: 3 lines changed in place (the Export bullet of 6.1, the third bullet of 6.9, the Backups bullet of 14.2) and 3 added (the Sharing bullet of 12.18; the blank line and the paragraph of 14.3); 4388 lines before and 4391 after (the script's own count, which includes the final newline, is 4389 and 4392). README.md and `schemas/` are unchanged.
- `python -I validate_spec_blocks.py` on the cumulative copy: exit 0, `problems: 0`, the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown); the inserted text has no fenced block. The English P2 word list of the script: 0 hits. The widened scan used for R-CD1 (good, bad, strong, weak, best, predict, forecast, verdict, score, advice, favour, fortun and the rest): 5 hits, all the requirement keyword MUST (one of them is the existing 6.9 text that E2 extends). No schema is touched, so `corepack pnpm schemas:check` is unaffected.
- Not yet run, because the round is not applied: the test files that read SPEC.md and the script's "0 lines differ" run with `R-CD2` in `APPLIED`.

## Round R-5a2

Status: proposal drafted 2026-11-30 by the SPEC drafter of Wave 2 of the diagrams plan, from `docs/handoffs/mm-diagrams-status.md` (sections 3.3 and 7, question 11), `docs/handoffs/mm-contracts.md` (2.2 and 2.3), the Vedic provider (`packages/core/src/providers/vedic.ts`, `vedic-render.ts`, `chart-data-vedic.ts`), the pack `packages/packs/methods/vedic-default/` and the golden files that pin the payload. An amendment of 12.13 (the Vedic payload), in the sequence R-5a, R-5b, R-5d. **The orchestrator's brief to this drafter says that the owner answered in chat on 2026-11-30, and that the orchestrator received the answer directly: "Authorise R-5a2 and R-3b3 (Recommended)", to the question "Authorise R-5a2 (SPEC 12.13: `labels.nakshatra` carries all 27 nakshatra names in their order, from the CC0 vedic pack, so the ring can name them) and R-3b3 (SPEC 12.10: `labels` carries the Hebrew month order and the 49-day Omer pairing names, from the hebrew pack)?"** This drafter saw the brief and not the owner's reply and cannot verify it, so the edit below is drafted and checked on a copy and **nothing is applied**: the orchestrator applies it after reading the report, as R-CD2 was. SPEC.md, README.md and `schemas/` are untouched by this round.
**It lets a stored Vedic payload name all 27 nakshatras**, so that a ring of the 27 parts of the circle (the picture `vedic-nakshatra` of the diagrams plan) can write the name of every part, not only of the parts that hold a graha. It is names and numbers only (P2). **The owner has not read the choices listed under "What this draft changes" (each is strikable).**
**Apply it after R-5d** (applied): the old string below is the text of 12.13 as R-5a, R-5b and R-5d left it. No other round is needed, and R-3b3 does not depend on it (they edit two different sections).

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12.13, the "Payload" bullet, its last clause | `labels.nakshatra` MUST hold all 27 names, in the order of the circle from 0 degrees; the index is the position |
| E4 | SPEC 12.8, the Vedic pack bullet | **None:** no pack file changes (`nakshatras.yaml` already holds the 27 names in order); the bullet's "the 27 names" stays true |
| Output, Renderer, Egress, Fixtures of 12.13 | | **None:** the render and the variables read one name at a time and are byte-identical; the egress sentence already covers every part of the payload |
| 12.17 (KP) | | **None:** KP has its own `labels`; its round is R-5c2 and is not drafted |
| Appendix A, README.md, `schemas/` | | **None** (see below) |

**New codes: none. Schema: none.** Appendix A (`schemas/*.json`) has no entry for the Vedic payload or for the pack's data files (`grep -rli "nakshatra" schemas/` finds nothing), so `node scripts/extract-schemas.mjs --check` is run before and after as the check. **Only the provider changes: no pack file is edited**, so `pack.hash` in every payload and in every cache key stays what it is.

### The owner's answer that fixes this text

2026-11-30, in chat, relayed by the orchestrator (see the status paragraph): "Authorise R-5a2 and R-3b3 (Recommended)". The question names R-5a2 and says what it is: `labels.nakshatra` carries all 27 names in their order, from the CC0 vedic pack. The text below says exactly that, and adds only what the code needs to be unambiguous (the index, the 0 degree start, the tense).

### What was checked against the code (2026-11-30)

| Statement | Read in | Result |
|---|---|---|
| `labels.nakshatra` holds only the nakshatras the payload uses | `vedic.ts` lines 527 to 541 (`named(used.nakshatra, ...)`); the recorded payloads in `fixtures/providers/golden/vedic-blocks-off/` | true: 7 keys (`probe-no-place`, `probe-withhold-place`) or 8 keys (the other nine), in the order they were met, not in the order of the circle |
| `labels.rashi` already holds all twelve, in the zodiac's order | `vedic.ts` lines 531 to 532 (a comment says why), `vedic.test.ts` lines 276 to 281 | true. SPEC 12.13 still says every list holds "the names that the payload uses" (reported, not edited: see "Not edited") |
| the pack holds all 27, with ids and Latin names, in order from 0 degrees | `vedic-default/nakshatras.yaml` (27 rows `{ id, latin }`, `ashvini` first and `revati` last; `count: 27`, `padas: 4`); `chart-data-vedic.ts` lines 254 to 271 (27 different nakshatras "in order from 0 degrees") | true; the parsed list is `data.nakshatras.nakshatras`, which `vedic.ts` already holds as `naks` (line 353) |
| the nakshatra of a graha is the pack key of its part | `vedic.ts` line 368 (`naks[c.nakshatra].id`) | true: so a key of `labels.nakshatra` is the `nakshatra` of a row, and its position is the part's number |
| the render, the prompt variables and the web read single names | `vedic-render.ts` line 200 (`nak = label(L.nakshatra, id)`, the one use of `L.nakshatra`); the enumerations, at lines 202, 398 and 451, are of `L.rashi` only; the web (`grep -rn nakshatra apps/web/src/lib`, tests and fixtures left out) reads it only in `VedicChart.svelte` line 92 (`named(L.nakshatra, id)`), and `KpChart.svelte` reads KP's own labels; no consumer in `apps/server`, `packages/mcp` or `packages/core/src/chartviz` | nothing enumerates `labels.nakshatra`: the Markdown in en, zh-CN and zh-TW, the variables and the tab are byte-identical |
| no other key of `labels` changes | `vedic-blocks.test.ts` line 89, `e2e/tests/mm-vedic-blocks.spec.ts` line 530 (the list of `labels` keys) | the key list is the same, because the list is widened in place (no new key) |

### The licence reading (a reading, not legal advice; no stop)

The 27 names and their order are already in the built-in pack and the payload already shows the ones it uses. R-5a2 shows the rest of the same list and adds no source and no file. What the pack says: `ATTRIBUTION.md` of `vedic-default` (version 1.0.0, licence `CC0-1.0`, owner decision of 2026-11-26, questions 1 and 2 of `mm-5a-status.md`, answer a): the figures ship as facts with a `source` note, "names and numbers only", "no code, comment or sentence of any of them or of any translation is copied"; the Sanskrit names "are words of a classical language; no claim on any of them was found". The `source` note of `nakshatras.yaml`: the 27 names from Ashvini to Revati and the equal width of 13 degrees 20 minutes are given by two English editions of the Brihat Parashara Hora Shastra (read 2026-11-26) and by Sewell and Dikshit, *The Indian Calendar* (1896, public domain), and agree with the tables of three open-source calculators (PyJHora, AGPL-3.0; dashaflow and MoonDasha, MIT), none of them copied; the Latin spellings are "the common Latin letters". The pack's own caveat, that a table of numbers read in a copyrighted translation is not settled by anything read, is about the dignity and dasha figures and not about a list of names in an order that the circle fixes. The licence is clear enough for this round to proceed.

### What this draft changes from the orchestrator's description (strikable; each is a choice the text needed that the description did not make)

1. **In place, not a new key.** The description says "the 27 names in the Ashwini-first order the pack holds, each with its index". `labels.nakshatra` stays a map from the pack key to the name, as it is today, and now holds 27 entries in the order of the circle from 0 degrees; **the index is the position of the key, counted from 1**, which is how `labels.rashi` already works (its twelve keys are read in order, `apps/server/src/context/vedic-blocks-vectors.test.ts` line 142 and `packages/core/src/chartviz/vedic-square.ts` line 738). A list of `{ index, key, name }` was rejected: it is a new key (the list of `labels` keys is pinned in two tests), it duplicates the names, and it changes the type that `vedic.ts` and its tests read. The index is also defined by the circle (the part that holds the longitudes from (index - 1) x 13 degrees 20 minutes), so it cannot differ from the position. If the owner wants an explicit index, the text changes to a list.
2. **MUST for the 27, present tense for the rest.** The code does not hold the 27 yet; the new sentence uses MUST, as R-CD1 did for what is not built. The sentence "the list depends on the pack and not on the chart" is true because the pack has one nakshatra table that no school can swap (`chart-data-vedic.ts` reads `nakshatras.yaml` through `sole(...)` at line 594, and a school names only `dignities`, `karana` and `dasha`, lines 626 to 631); it says why no birth data travels in the list.
3. **Only `nakshatra`.** The clause "the names that the payload uses" is kept for every other list. This text does not say that `rashi` already holds all twelve, although it does.
4. **The text says nothing about the cache key, the provider version or the stored snapshots.** That is a build matter (see "Fixtures, the cache key and what the later code writer must change").

### Not edited (reported)

- SPEC 12.13 says that `labels` holds "the names, by pack key, that the payload uses", and the code puts all twelve `rashi` in it; the one old clause is not wrong for the other lists, and R-5a2 is the owner's authorisation for `nakshatra` only. If the owner wants the text to say it, the sentence is "`rashi` holds all twelve names, in the order of the zodiac".
- KP (12.17) has its own `labels.nakshatra`, which holds only the nakshatras of the payload. The bar of 249 parts (`kp-sublords`) needs the 27 and the part table: that is **R-5c2**, which the owner has not named yet and which is not drafted here.
- The Output bullet of 12.13 ("one of 27 parts of 13 degrees 20 minutes") is not changed.

### Fixtures, the cache key and what the later code writer must change

**Owner decisions that block the code slice** (contract 2.3: an existing expected value changes):

1. **The golden files of "every block off".** `packages/core/src/providers/vedic-blocks-off.test.ts` holds the payload of 11 cases against files that were recorded before the blocks existed, and its header says "never re-record them with `-u`". Each of these 11 files carries `labels.nakshatra` with 7 or 8 keys, and each changes to 27 keys: `fixtures/providers/golden/vedic-blocks-off/{polar-no-sunrise, probe, probe-approximate-time, probe-fagan-bradley-julian-year, probe-later-as-of, probe-mean-node-equal-houses, probe-no-place, probe-withhold-place, probe-yogini-midnight-level-5, summer-day, summer-other-pack-ref}.payload.txt`, and 11 of the 23 lines of `SHA256SUMS` with them. In the `probe` file the block grows from about 266 to about 854 bytes (19 more entries) in a file of 139,488 bytes. **Unchanged:** the 11 `.md` files (the render and the variables read single names), `cache-keys.payload.txt` (no key part changes under route (a) below), `pack.hash` in every payload (no pack file is edited), the order of the payload's keys and of the `labels` keys, and the third group of that test (the pack with its three block files). **A route that edits no recorded file:** the test reads each recorded payload, takes `labels.nakshatra` out of it and out of the computed payload, compares the rest as it does today, and asserts separately that `labels.nakshatra` is the 27 names of the pack in order and holds every key and name of the recorded one; the recorded files and `SHA256SUMS` then stay as they are, and the proof they give (that the blocks add nothing) keeps its value. Either way the owner approves the flip; the drafter recommends the route that edits no recorded file.
2. **Stored snapshots and the cache key.** A stored snapshot is reused while its provider version and its input hash (the cache key) equal the new ones (`apps/server/src/context/charts.ts` lines 365 to 368). A mirror import is not affected: it recomputes and keeps a carried snapshot only when it equals the recomputation (`verifiedEntitySnapshots`, `charts.ts` line 451), so it never restores an old payload. With no pack edit and no option, the key does not move, so a snapshot written before this round keeps its used-only `labels.nakshatra` until it is computed again; the entity page reads at noon of the current day (`charts.ts` line 432), so its own snapshots are replaced within a day. Options: **(a)** leave the key (recommended): the ring's builder draws a typed state, never a ring with some parts unnamed, for a payload whose `labels.nakshatra` does not hold 27 keys, as the Dreamspell panel draws `not_in_pack`; **(b)** add a constant part to `vedicKeyParts` (`vedic.ts` line 622 onwards), which recomputes every stored Vedic snapshot on its next read and also flips the 11 keys of `cache-keys.payload.txt` and the title of its test ("unchanged"); **(c)** raise `VEDIC.version` (`vedic.ts` line 70) from `1` to `2`, which changes the footer `Computed by vedic v1.` and the heading of 12.13 and every render test: not recommended. Editing a pack file only to move the hash was also rejected: it would change the pack for a reason that has nothing to do with its data.

**Functions and files that the later code writer must change** (all outside this drafter's paths):
- `packages/core/src/providers/vedic.ts`: the `labels` object (lines 530 to 541): `nakshatra: named(used.nakshatra, ...)` becomes the whole of `naks` in table order, built the way `rashi` is built on the line above it (`Object.fromEntries(naks.map((x) => [x.id, x.latin]))`); the comment at line 154 ("for the keys the payload uses") and the `used.nakshatra` set, which the labels no longer need; `vedicKeyParts` only under option (b).
- `packages/core/src/providers/vedic.test.ts` (a test of the 27 names, their order, the index of three of them against the longitudes, and that the list is the same for every chart; the test at line 276 stays true), `vedic-blocks-off.test.ts` and the 11 golden payloads and `SHA256SUMS` (decision 1).
- `apps/web/src/lib/charts/test-fixtures.ts` (`vedicPayloadFixture`, the `labels.nakshatra` at line 409 holds a few names: a picture test needs all 27).
- The ring itself (`packages/core/src/chartviz/vedic-nakshatra.ts` and the rows of the kinds registry) belongs to the picture slice and reads `Object.keys(labels.nakshatra)`.
- **Pack files: none.** `packages/packs/methods/vedic-default/nakshatras.yaml` and `ATTRIBUTION.md` are not edited, so the pack's hash does not change. `packages/packs/vedic-pack.test.ts` already checks the 27 rows.

### E3. SPEC 12.13: the payload, the last clause of `labels`

**Where:** 12.13, the bullet "Payload (keys in this order): `grahas` ...", its last clause (the one that starts `and last `labels``).

**Old:**

````text
and `pack` (`{ id@version, hash, school }`), and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). Every id is a pack key.
````

**New:**

````text
and `pack` (`{ id@version, hash, school }`), and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). The exception is `nakshatra`: it MUST hold the names of all 27 nakshatras, in the order of the circle from 0 degrees (Ashvini first in the built-in pack), and not only of the ones the payload uses, so that a stored payload can name every part of the circle without the pack. The position of a key in it, counted from 1, is the index of the nakshatra, the part that holds the longitudes from (index - 1) x 13 degrees 20 minutes up to, and not including, index x 13 degrees 20 minutes. The list depends on the pack and not on the chart, so it carries no birth data. Every id is a pack key.
````

### Validated on a copy

On 2026-11-30, `docs/handoffs/mm-apply-rounds.py R-5a2` applied E3 of this round to a copy of the current SPEC.md and README.md in a scratchpad directory (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in the script's header; `MM_ROUNDS_APPLIED` listing every earlier round including R-CD1 and R-CD2; the script gained `'R-5a2'` and `'R-3b3'` at the end of `ORDER` and one row each in `SPEC`, both replacements; neither is in the default `APPLIED` list). The edit is parsed out of this file, so what was checked is what the owner reads. **Only the copy was built. The real SPEC.md, README.md and `schemas/` were not touched** (`cmp` of the real SPEC.md and the script's untouched baseline copy: identical).
- The old string occurs exactly once in the SPEC.md of that moment (the script asserts it; the KP bullet of 12.17 has a near-identical clause, which is why the old string starts at `and `pack``), and the new string occurs once in the finished copy.
- Diff against SPEC.md: 1 line changed in place (the Payload bullet of 12.13), none added or removed (4391 lines before and after; the script's own count, with the final newline, is 4392). README.md and `schemas/` are unchanged.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy both exit 0 with `problems: 0` and the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown); the inserted text has no fenced block. `node scripts/extract-schemas.mjs --check`: 13 schemas, clean (no schema file is touched, so `corepack pnpm schemas:check` is unaffected).
- **P2 word scan.** The script's English list: **0 hits** in the new text. The widened scan of R-CD1 (good, bad, strong, weak, benefic, malefic, favour, fortun, best, predict, forecast, verdict, score, omen, harm, destiny, fate, advice, must, will, should, shall, you, lucky): **1 hit, the requirement keyword MUST** of the one new sentence.
- Not run, because the round is not applied: the test files that read the real SPEC.md (`packages/core/src/bundle/appendix-b.test.ts`, `packages/core/src/packs/spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`), `packages/core/src/domain/parity.test.ts`, and the script's "0 lines differ" run with `R-5a2` in `APPLIED`. The orchestrator runs them after applying, as for R-CD1.

### Authorisation

The owner answered "Authorise R-5a2 and R-3b3 (Recommended)" on 2026-11-30, in chat; the orchestrator received it directly and relayed it to this drafter in the brief (quoted in the status paragraph above). The words that name it for the log: "Round R-5a2 of docs/handoffs/mm-spec-proposal.md: E3, applied exactly as drafted." **Not applied by this drafter.** The orchestrator applies it from the copy the script builds, adds `R-5a2` to the script's default `APPLIED` list and logs it in `spec-edit-log.md`.

## Round R-3b3

Status: proposal drafted 2026-11-30 by the SPEC drafter of Wave 2 of the diagrams plan, from `docs/handoffs/mm-diagrams-status.md` (sections 3.5 and 7, question 11), `docs/handoffs/mm-contracts.md` (2.2 and 2.3), the Hebrew provider (`packages/core/src/providers/hebrew.ts`, `hebrew-calendar.ts`, `chart-data-hebrew.ts`) and the pack `packages/packs/methods/hebrew-default/`. An amendment of 12.10 (the Hebrew payload), in the sequence R-3b, R-3b2. **Authorisation, as relayed: the same message as R-5a2.** The orchestrator's brief says the owner answered in chat on 2026-11-30, received directly by the orchestrator: "Authorise R-5a2 and R-3b3 (Recommended)", the question naming R-3b3 as "SPEC 12.10: `labels` carries the Hebrew month order and the 49-day Omer pairing names, from the hebrew pack". This drafter saw the brief and not the reply, so **nothing is applied**. SPEC.md, README.md and `schemas/` are untouched by this round.
**It lets a stored Hebrew payload name every month of its year, in order, and every pairing of the Omer count**, so that a ring of the year's 12 or 13 months and a grid of the 49 days (the picture `hebrew-year` of the diagrams plan) can be drawn from a stored payload. Names and numbers only (P2). **The owner has not read the choices listed under "What this draft changes" (each is strikable).**
**Apply it after R-3b2** (applied): the old string below is the text of 12.10 as R-3b2 left it. No other round is needed.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12.10, the "Payload" bullet, its last clause | `labels` keeps `months`, `omer` and `angel` and gains `year_months` and `sefirot`; what the two hold, and what they are when the place is withheld |
| E4 | SPEC 12.8, the Hebrew pack bullet | **None:** no pack file changes; `months.yaml` already holds the names and the two orders, `omer.yaml` the seven sefirot and the table |
| Omer, Calendar, Renderer, Egress of 12.10 | | **None:** the render and the variables read one entry at a time and are byte-identical; the egress sentence covers every part, and E3 says what the new lists are when the place is withheld |
| The 72 names (`angel`, `angels.yaml`) | | **Not touched and not drafted:** see the licence reading |
| Appendix A, README.md, `schemas/` | | **None** (see below) |

**New codes: none. Schema: none.** `grep -rli "omer\|sefirot" schemas/` finds nothing (the one hit for "hebrew" is the entity's `spellings`), so `node scripts/extract-schemas.mjs --check` is run before and after. **Only the provider changes: no pack file is edited**, so `pack.hash` stays what it is.

### The owner's answer that fixes this text

2026-11-30, in chat, relayed by the orchestrator: "Authorise R-5a2 and R-3b3 (Recommended)", to a question that describes R-3b3 as "`labels` carries the Hebrew month order and the 49-day Omer pairing names, from the hebrew pack". The text below gives the month order and names every one of the 49 pairings; **how it names them is a choice (the seven names and the rule, not 49 written keys): item 2 of "What this draft changes"**.

### What was checked against the code (2026-11-30)

| Statement | Read in | Result |
|---|---|---|
| `labels.months` holds only the month of the date, and `{}` when the date is withheld | `hebrew.ts` lines 270 to 276 | true |
| `labels.omer` holds `{ key, inner, outer }` of the day, `null` outside the count | `hebrew.ts` lines 227 to 237 | true |
| `labels.angel` holds `{ root, suffix, latin }` or `null` | `hebrew.ts` lines 239 to 258 | true; not touched |
| the order of the months is the calendar's rule, in code | `hebrew-calendar.ts` lines 30 and 44 (`COMMON_MONTHS`, 12 keys; `LEAP_MONTHS`, 13 keys, both exported); `chart-data-hebrew.ts` lines 175 to 183 (the loader refuses an `order` in `months.yaml` that differs from them, and the parsed `MonthTable` keeps only `names`) | true: the pack **states** the order and the loader **checks** it; the pack does not drive it |
| the names of the 14 months | `chart-data-hebrew.ts` line 38 (`MonthTable.names`), `months.yaml` | true: English and Hebrew for each of the 14 keys |
| the seven sefirot, in the order of the weeks and of the days of a week | `chart-data-hebrew.ts` lines 46 to 51 (`OmerTable.sefirot`, exactly 7 different keys: lines 199 to 203); `omer.yaml` | true: `hesed`, `gevurah`, `tiferet`, `netzach`, `hod`, `yesod`, `malkhut`, each with English and Hebrew |
| the table of 49 pairings is the seven names taken two at a time | `chart-data-hebrew.ts` lines 205 to 227 (each cell must be `<inner>-she-be-<outer>`, the row the week, the column the day of the week); `hebrew.ts` lines 227 to 237 (day n: inner at index n - 7 x (week - 1) - 1, outer at index week - 1, week = ceil(n / 7)) | true: the 49 keys carry no information that the seven keys and the rule do not |
| the render and the variables read single entries | `hebrew.ts` lines 380, 426 and 468 | they do not enumerate `labels`: the Markdown in en, zh-CN and zh-TW and the variables are byte-identical |
| what the tests pin | `hebrew.test.ts` lines 132 to 134 and 513 to 514 (`months`, `omer`, `angel` one by one), line 525 to 529 (the payload with and without the flag is the same); `apps/server/src/context/hebrew-web-contract.test.ts` line 82 (`Object.keys(p.labels)` equals `['months', 'omer', 'angel']`) and line 83 (`months` holds exactly the date's month) | the new keys leave every assertion true **except the list of `labels` keys at line 82** |
| golden files for Hebrew | `fixtures/providers/golden/` has none for Hebrew (it holds Western, Zi Wei, 八字, and the Vedic and Western "blocks off" sets) | no recorded Hebrew payload exists |
| the web reads `labels` defensively | `apps/web/src/lib/charts/payload.ts` lines 71 to 74 ("`labels` may be missing (a name then shows as its key)") | an older stored payload without the two keys still displays |

### The licence reading (a reading, not legal advice; no stop)

**Agrippa's table is not used by this round.** It backs only `angels.yaml` (the endings and Latin spellings of the 72 names; its `ATTRIBUTION.md` row says the 1651 translation is public domain by date but was read in a web transcription that carries a 2000 notice, so only facts are used, and `mm-diagrams-status.md` 3.5 records the status as not sourced). R-3b3 does not touch `angel`, `angels.yaml` or any of the 72 names, and **the grid of 72 names is not drafted**. The Omer pairing names do not come from Agrippa: they are the seven sefirot names of `omer.yaml` and a rule. What the pack says (`ATTRIBUTION.md` and `method.yaml` of `hebrew-default`, version 1.0.0, licence `CC0-1.0`): "Month names and sefirah names are common knowledge"; "No passage, table or figure of any source is copied"; the Omer count and its first day are the rabbinic reading of Leviticus 23:15-16 (Westminster Leningrad Codex, public domain) as counted in Shulchan Arukh, Orach Chayim 489 (Hebrew text, public domain); the order of the months is the calendar's rule, read in Maimonides, Mishneh Torah, Laws of the Sanctification of the Month, chapters 6 to 8 (Hebrew, public domain); the Hebrew spellings of the months and sefirot are facts read from the output of Hebcal.com (Creative Commons Attribution 4.0; its software, GPL-2.0, is not used), credited in the pack's source table, and the English names are the keys in title case. The 49 pairings were "checked against the 49 events of a public Hebrew calendar" (Hebcal.com), not copied. R-3b3 adds no source and no file: it shows the whole of two lists of which the payload already shows one entry each. The licence is clear enough for this round to proceed; the one thing the owner may want to know is that the Hebrew spellings rest on Hebcal's CC BY 4.0 output read as facts, which the pack already credits.

### What this draft changes from the orchestrator's description (strikable; each is a choice the text needed that the description did not make)

1. **Two new keys after `angel`; `months` and `omer` stay as they are.** The description says `labels` carries the month order and the pairing names. Widening `labels.months` to the whole year would change `hebrew.test.ts` lines 132 and 513 and the web contract test line 83; widening `labels.omer` would change its shape (`{ key, inner, outer }` or `null`) and three tests. Two new keys, `year_months` and `sefirot`, are appended, so that every existing assertion stays true except the list of the `labels` keys (`hebrew-web-contract.test.ts` line 82). The cost is that the date's month is named twice (in `months` and in `year_months`).
2. **Seven names and a rule, not 49 written keys.** "The 49-day Omer pairing names" is read as: every one of the 49 pairings can be named from the payload. The text holds the seven sefirot (`sefirot`, 391 bytes) and the rule that the existing Omer bullet already states in words (the inner sefirah *she-be* the outer one), with the arithmetic written out; the loader already refuses a pack whose 49 cells are not that rule, so a list of 49 strings (1,128 bytes in compact JSON) would add no information and could only disagree with the seven. **If the owner wants the 49 keys written out, say so and the text changes to a list of 49 strings in the order of the days.**
3. **The order of the months is the calendar's, not the pack's.** The description says "in the Hebrew calendar order the pack holds". The pack holds it and the loader checks it equals the calendar's rule, and then discards it; the code takes the order from `COMMON_MONTHS` and `LEAP_MONTHS`, and the names from the pack. The text says so, so that nobody reads a pack as able to reorder the months. No parser change is needed.
4. **`year_months` is a list of `{ key, name }`, and `sefirot` too.** The order is the point, so each is an array and not a map whose key order carries the meaning (the Vedic `labels.rashi` does that because the key existed before the rule).
5. **When the place is withheld, `year_months` is empty and `sefirot` is `null`.** Under `sunset` the Hebrew year, and so whether the year has 12 or 13 months, comes from the date, which depends on the place; a list of 13 months beside a withheld date would tell the reader that the year is a leap year. `sefirot` follows `omer`: it is `null` unless `omer` is a day of the count, as `labels.omer` is. Under `midnight` nothing depends on the place and both lists are as for any date.
6. **MUST for the two new keys, present tense for `months`, `omer` and `angel`.** The code holds the last three and does not hold the first two.

### Not edited (reported)

- The Omer bullet of 12.10 states the pairing in words and is not changed; E3 gives the arithmetic beside the key that uses it.
- The 12.8 Hebrew pack bullet is not changed: no file changes. Its sentence "and the order of the months of a `common` and of a `leap` year" is true, and does not say that the loader checks it against the calendar (the code does).
- The test comment at `hebrew-web-contract.test.ts` line 69 ("`labels` carries the names of exactly the month, the pairing and the name the payload uses") becomes stale.

### Fixtures, the cache key and what the later code writer must change

**There is no recorded Hebrew payload, so no golden file changes. What changes in tests:** `hebrew-web-contract.test.ts` line 82 (the list of `labels` keys becomes `months, omer, angel, year_months, sefirot`) and its comment at line 69; **no other expected value changes** (lines 83 to 86 of that file and `hebrew.test.ts` lines 132 to 134, 513 to 514 and 525 to 529 stay true: the payload with and without `withhold_place` under `midnight` is still the same string). Every stored Hebrew payload grows by about 640 bytes (`year_months`, 12 months) or 710 bytes (13 months), and by 391 bytes more when `omer` is a day of the count (computed from the pack, compact JSON). `pack.hash` in every payload is unchanged: no pack file is edited.
**The cache key and stored snapshots:** the same question as in R-5a2, with the same options. A snapshot is reused while its provider version and cache key are equal; with no pack edit and no option the key does not move, so a snapshot written before this round has no `year_months` and no `sefirot` until it is computed again (the entity page reads at noon of the current day, so within a day). **(a) leave the key (recommended):** the picture draws a typed state for a payload without the two lists, as the Dreamspell panel draws `not_in_pack`; **(b)** add a constant part to `hebrewKeyParts` (`hebrew.ts` line 287 onwards): every stored Hebrew snapshot is recomputed on its next read; **(c)** raise `HEBREW.version`: changes the footer `Computed by hebrew v1.` and every render test: not recommended.

**Functions and files that the later code writer must change** (all outside this drafter's paths):
- `packages/core/src/providers/hebrew.ts`: the type `HebrewPayload['labels']` (lines 66 to 74: two new members, `year_months: { key: string; name: I18nName }[]` and `sefirot: { key: string; name: I18nName }[] | null`), the `labels` object of `hebrewFacts` (lines 270 to 276: `year_months` is `[]` when the date is withheld, else `(date.leap ? LEAP_MONTHS : COMMON_MONTHS).map((k) => ({ key: k, name: names(months, k) }))`; `sefirot` is `omers.sefirot` mapped to `{ key, name }` when `omer` is a number, else `null`), and the import from `./hebrew-calendar.js` (lines 23 to 33: add `COMMON_MONTHS` and `LEAP_MONTHS`); `hebrewKeyParts` only under option (b).
- `packages/core/src/providers/hebrew.test.ts` (new tests: 12 months in a common year and 13 in a leap year in the calendar's order, one date of each, the names equal the pack's, the date's month is among them; the seven sefirot in order and the pairing of the 49 days rebuilt from them equals `labels.omer.key` on each day, as the test at line 159 does; `null` and `[]` outside the count and when withheld), `apps/server/src/context/hebrew-web-contract.test.ts` (line 82 and the comment at line 69).
- **Pack files: none.** `months.yaml`, `omer.yaml`, `angels.yaml`, `schools.yaml`, `ATTRIBUTION.md` and `method.yaml` are not edited. **`chart-data-hebrew.ts`: none** (`MonthTable.names`, `OmerTable.sefirot` and the type `Sefirah` are already parsed and exported).
- The picture (`hebrew-year`, with its kind in the registry) belongs to the picture slice and reads the two lists.

### E3. SPEC 12.10: the payload, the last clause of `labels`

**Where:** 12.10, the bullet "Payload (keys in this order): `date` ...", its last clause (the one that starts `and last `labels``) and the sentence that follows it.

**Old:**

````text
and last `labels` (the names, by pack key, of the months, the Omer pairing and the angel that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). Where the egress rules below withhold the birth place, `date` and `omer` are each `{ reason: 'place_withheld' }` and nothing is computed from the place.
````

**New:**

````text
and last `labels` (the names, by pack key, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning), whose keys are, in this order: `months`, the name of the month of the date (empty when the date is withheld); `omer`, the pairing of the day of the count with the names of its two sefirot, or `null`; `angel`, the root, the ending and the Latin spelling of the row that was dated, or `null`; and two lists, `year_months` and `sefirot`, which MUST be there, so that a stored payload names every month of its year and every pairing of the count. `year_months` lists the months of the Hebrew year of the date in the order of the calendar, 12 in a common year, which has `adar`, and 13 in a leap year, which has `adar-i` and `adar-ii`, each as `{ key, name }` with the name as the pack's `months.yaml` gives it; the month of the date is one of them. The order is the calendar's rule, which the pack's `months.yaml` states and the loader checks, and not a choice of the pack. `sefirot` lists the seven sefirot of the pack's `omer.yaml`, each as `{ key, name }`, in the order of the weeks and of the days of a week. The pairing of day n of the count is the sefirah at position ((n - 1) mod 7) + 1 *she-be* the sefirah at position ceil(n / 7), positions counted from 1, so the seven names name all 49 pairings and the table of 49 in the pack is the same rule written out. `sefirot` is `null` unless `omer` is a day of the count, as the pairing in `omer` is. Where the egress rules below withhold the birth place, `date` and `omer` are each `{ reason: 'place_withheld' }`, `year_months` is an empty list, `sefirot` is `null` and nothing is computed from the place, because the year, and so the number of months, comes from the date, which with `sunset` depends on the place.
````

### Validated on a copy

On 2026-11-30, `docs/handoffs/mm-apply-rounds.py R-3b3` applied E3 of this round (after R-5a2, which sits before it in `ORDER`) to a copy of the current SPEC.md and README.md in the same scratchpad directory, under the same settings as R-5a2. **Only the copy was built; the real SPEC.md, README.md and `schemas/` were not touched.**
- The old string occurs exactly once in the SPEC.md of that moment, and the new string occurs once in the finished copy (the script asserts both).
- Diff against SPEC.md, both rounds together: 2 lines changed in place (the Payload bullets of 12.10 and 12.13), none added or removed (4391 lines before and after). README.md and `schemas/` are unchanged.
- `python -I validate_spec_blocks.py` on the cumulative copy up to R-3b3: exit 0, `problems: 0`, the same fenced blocks as the untouched copy (8 text, 32 yaml, 2 ts, 18 json, 3 markdown). `node scripts/extract-schemas.mjs --check`: 13 schemas, clean.
- **P2 word scan.** The script's English list: **0 hits** in the new text. The widened scan: **1 hit in this round, the requirement keyword MUST** (one sentence says it of the two new lists).
- Not run, because the round is not applied: the SPEC-reading test files and `parity.test.ts` (see R-5a2), and the "0 lines differ" run with both rounds in `APPLIED`.

### Authorisation

The owner answered "Authorise R-5a2 and R-3b3 (Recommended)" on 2026-11-30, in chat; the orchestrator received it directly and relayed it to this drafter in the brief (quoted in the status paragraph above). The words that name it for the log: "Round R-3b3 of docs/handoffs/mm-spec-proposal.md: E3, applied exactly as drafted." **Not applied by this drafter.** The orchestrator applies it from the copy the script builds, adds `R-3b3` to the script's default `APPLIED` list and logs it in `spec-edit-log.md`.

## Round R-5c2

Status: proposal drafted 2026-11-30 by the SPEC drafter of Wave 3 of the diagrams plan, from `docs/handoffs/mm-diagrams-status.md` (sections 3.3 and 7, question 11), `docs/handoffs/mm-contracts.md` (2.2 and 2.3), the KP provider (`packages/core/src/providers/kp.ts`, `kp-kernel.ts`, `chart-data-kp.ts`, `kp-render.ts`), the pack `packages/packs/methods/kp-default/` and the tests that pin the payload. An amendment of 12.17 (the KP payload), in the sequence R-5c. **The orchestrator's brief to this drafter says that the owner answered in chat on 2026-11-30, and that the orchestrator received the answer directly: "Authorise R-5c2 and R-7.2 (Recommended)", to the question "Authorise R-5c2 (SPEC 12.17: the KP payload carries the 249-part table so the sub-lord bar can be drawn, from the CC0 `kp-default/table.yaml`) and R-7.2 (SPEC 12.14: `labels.mountain` carries all 24 mountain names in their order, from the CC0 Feng Shui pack)?"** This drafter saw the brief and not the owner's reply and cannot verify it, so the edit below is drafted and checked on a copy and **nothing is applied**: the orchestrator applies it after reading the report. SPEC.md, README.md and `schemas/` are untouched by this round.
**It lets a stored KP payload draw the whole zodiac as the pack's 249 parts** (the picture `kp-sublords` of the diagrams plan), not only the 21 parts that hold a point, and name every sub lord, star and nakshatra of the bar, without the pack. It is names and numbers only (P2). **The owner has not read the choices listed under "What this draft changes" (each is strikable).**
**Apply it after R-5c** (applied): the old string below is the text of 12.17 as R-5c left it. R-5a2 (12.13, the Vedic `labels.nakshatra`) is separate: the two edit different sections.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12.17, the "Payload" bullet, from `pack` to its end | a new key `table` (the ring and the parts of the school's table, in a compact form), before `labels`; `labels.nakshatra` MUST hold all 27 names and `labels.lord` all the lords of the ring |
| E4 | SPEC 12.8, the KP pack bullet | **None:** no pack file changes; the bullet already says what `table.yaml` and `proportions.yaml` hold |
| Output, Table, Lookup, Renderer, Egress, Fixtures of 12.17 | | **None:** the render and the variables read one name at a time and are byte-identical; the egress sentence already covers the payload as a whole (see "Not edited") |
| Appendix A, README.md, `schemas/` | | **None** (see below) |

**New codes: none. Schema: none.** `grep -rli "sub_lord\|krishnamurti\|nakshatra" schemas/` finds nothing, so `node scripts/extract-schemas.mjs --check` is run before and after as the check. **Only the provider changes: no pack file is edited**, so `pack.hash` in every payload and in every cache key stays what it is.

### The owner's answer that fixes this text

2026-11-30, in chat, relayed by the orchestrator (see the status paragraph): "Authorise R-5c2 and R-7.2 (Recommended)". The question names R-5c2 and says what it is: the KP payload carries the 249-part table so the sub-lord bar can be drawn, from the CC0 `kp-default/table.yaml`. The text below says that, and adds what the code needs for the picture to name every part (the ring, the names of all the lords, and, strikably, of all 27 nakshatras).

### What was checked against the code (2026-11-30)

| Statement | Read in | Result |
|---|---|---|
| the payload holds no part of the table but the lords of its 21 points | `kp.ts` `kpFacts` (line 212 onwards): the local `table` (line 222) is read only by `kpLookup`; the return value (lines 291 to 306) has `planets`, `cusps`, `library`, `options`, `pack`, `approximate_time` and `labels` | true: a stored payload cannot say what the other 228 parts are |
| `labels.nakshatra` and `labels.lord` hold only the keys the payload uses; `labels.rashi` all twelve | `kp.ts` lines 239 to 246 (`used`), 286 to 287 (`named`) and 301 to 306 | true. The probe chart (21 points; computed, not a published value) holds 17 nakshatra keys and 9 lord keys; a chart with fewer points holds fewer. SPEC 12.17 still says that every list holds "the names that the payload uses" (reported, as R-5a2 reported it for `rashi`) |
| the pack holds the table, the ring and the 27 names | `kp-default/table.yaml` (249 rows `{ row, from, to, nak, sub }`, and `whole` on 12 of them), `proportions.yaml` (nine lords with their years, 120 in all, `first_star_lord: 0`), `nakshatras.yaml` | true; the loader's parsed form is `data.tables[school.table].rows` and `data.proportions` |
| every row starts where the one before it ends, lies inside one nakshatra and one sign, and the first starts at 0 and the last ends at 1,296,000 | `chart-data-kp.ts` `rowProblem` and `parseKpData` (the rows are refused otherwise); the scratch script re-checked all 249 rows of the built-in pack | true: so `from`, `nak` (floor(from / 48,000) + 1) and the sign (floor(from / 108,000)) are determined by the list of `to` values, for **every** pack that loads |
| the 249 rows of the built-in pack are the division of its ring | `deriveKpRows` (`kp-kernel.ts` lines 22 to 55) run on the pack's own `proportions.yaml` and compared with `table.yaml` row by row (`row`, `from`, `to`, `nak`, `sub`, `whole`) | **249 of 249 equal, 0 differences** (a scratch script in the scratchpad, not in the repository). But the loader checks only the shape of a table (`chart-data-kp.ts` header: "a wrong but valid table cannot be caught here"), a school names the table it uses (`schools.yaml`), and the pack format is open to another pack: so the equality is a fact of `kp-default`, not a rule that every pack obeys |
| the compact form is lossless for the picture | the scratch script rebuilt each part from `[to, sub]`, `lords` and `first_star_lord` (start, nakshatra, sign, star lord, sub lord) and compared it with `kpLookup` at the first position of the part | **249 of 249 equal** |
| the sizes | the probe chart on the real pack, computed with the scripted backend of `kp-test-util.ts`: the payload today is 4,847 bytes | the pairs `[to, sub]` and the ring: `table` alone **4,508 bytes**; with the two lists of `labels` widened the payload is **9,578 bytes (+4,731, 1.98 times)**. The same table as `{ to, sub }` objects: 7,247 bytes (+2,739 more). The pack's own rows (`from`, `to`, `nak`, `sub`, and `whole` on 12 rows): 12,944 bytes. The ring alone (the proportions): 279 bytes |
| the widths of the parts | the pack | the narrowest part is 2,000 arcseconds (0.56 degree), the widest 8,000 (2.22 degrees). The nine lords hold 27 sub parts each, except the Moon and Rahu with 30 each: 7 x 27 + 2 x 30 = 249 |
| the render, the prompt variables and the web read single names | `kp-render.ts` lines 100 to 110 (`label(L.lord, id)`, `label(L.rashi, ...)`, `label(L.nakshatra, ...)`); `KpChart.svelte` lines 39 to 42 (`own(L.lord, id)` and the two others) | nothing enumerates `labels` or the payload keys: the Markdown in en, zh-CN and zh-TW, the variables and the tab are byte-identical |
| an older stored payload still displays | `apps/web/src/lib/charts/payload.ts` `kpPayload` (lines 373 to 390) returns the payload as it is after checking `planets`, `cusps`, `options` and `pack.hash` | true: a payload without `table` is read; the picture slice draws a typed state for it |
| the data view of the pack answers the school and the hash only | `apps/server/src/context/kp-switch.test.ts` lines 611 to 628: "no row of the 249-part table, no ring, no name list" | true, and **unchanged by this round**: that route is the pack's data view, not the entity's chart; the table now also travels in the entity's chart payload, behind the chart gate |
| the key lists of the payload that tests pin | `apps/server/src/context/kp-vectors.test.ts` line 153; `apps/server/src/context/kp-switch.test.ts` line 584; `e2e/tests/mm-kp.spec.ts` line 355 (each: `planets, cusps, library, options, pack, approximate_time, labels`) | **each gains `table` between `approximate_time` and `labels`: an existing expected value changes (contract 2.3), see "Owner decisions"**. `kp.test.ts` line 262 (`Object.keys(p.labels)` is `rashi, nakshatra, lord`) and the loop after it stay true |
| recorded files | `fixtures/providers/golden/` and `fixtures/charts/golden/` hold no KP file; `apps/web/src/lib/charts/__snapshots__/` holds none for KP | none changes |
| tests that say a payload or a response must NOT hold something | a search of `not.toMatch`, `not.toContain` and `not.toHaveProperty` in the KP tests of core, server, web and e2e (read, not run) | **none flips.** The ones that inspect the payload (`kp.test.ts` lines 128, 281, 308 to 309; `kp-vectors.test.ts` line 196; `e2e/tests/mm-kp.spec.ts` lines 412 and 788 to 789, the second against the refused-word list `EN_REFUSED`) match none of the new keys (`table`, `lords`, `first_star_lord`, `parts`, `years`) or of the 27 and the nine names; the gate and state tests (`kp-gate.test.ts`, `kp-states.test.ts`) look for rendered rows and place values in texts, which this round does not change; `kp-switch.test.ts` line 627 reads the pack's data route, which it does not touch (and `vedic-switch.test.ts` line 905 likewise, for R-5a2) |
| the diagram-pack place list | `chartviz/diagram-pack/place.ts` `PLACE_FREE.kp` (lines 47 to 55): `/table` is not in it, so a pack that reads `/table/...` would count as reading the place; `consistency.test.ts` lines 99 and 100 test two pointers of `kp` only | a code writer's item (below); no SPEC text |
| a diagram pack can address the pairs | `docs/CHART-DIAGRAM-PACKS.md` line 120: an array is read "by canonical index", so `/table/parts/*/0` is a pointer | read in the docs, not run |

### The licence reading (a reading, not legal advice; no stop)

The table, the ring and the 27 names are already in the built-in pack, and the payload already shows the lords of 21 points taken from them. R-5c2 adds no source and no file: it shows the pack's own table inside the payload. What the pack says (`ATTRIBUTION.md` of `kp-default`, version 1.0.0, licence `CC0-1.0`): "The figures of this pack are facts"; the order and the years of the nine lords are given by Brihat Parashara Hora Shastra (chapter 46) and by four open-source calculators (PyJHora, AGPL-3.0; dashaflow, jyotishganit and jyotishyamitra, MIT), read as text and compared as numbers; **the 249 rows "were derived here by arithmetic in whole arcseconds ... and checked against the proportions row by row by a test"**; an open table of the same division (VedicAstro `KP_SL_Divisions.csv`, "MIT claimed in `setup.py`, no LICENSE file in the tree") was compared by its numbers only, differs at four boundaries that the arithmetic settles, and "is not copied"; no book of K. S. Krishnamurti was read. The pack's own caveat stands, that no KP primary text was read and that the choice of ayanamsa, houses and node rests on code and notebooks (owner questions 2 to 4 of `mm-5c-status.md`); none of it is a part of this round. The licence is clear enough for this round to proceed.

### What this draft changes from the orchestrator's description (strikable; each is a choice the text needed that the description did not make)

1. **A new key `table`, not a widening of `labels`.** A table of numbers is not a name, and the key list of `labels` is pinned (`kp.test.ts` line 262). The cost is that three pinned key lists of the payload gain a key (see "Owner decisions"). `table` stands after `approximate_time` and before `labels`, so that `labels` stays last and the first six keys stay an exact prefix.
2. **A compact form, not the pack's rows.** Of four forms measured above, the draft takes the pairs `[to, sub]` plus the ring: it is the smallest that is **true for every pack**, because the start, the nakshatra, the sign and the star lord of a part are determined by the list of `to` values and the ring (the loader enforces it). Rejected: **(a) the pack's rows** (12,944 bytes, 16,025 with the nulls of the parsed form): the extra fields carry nothing that the others do not; **(b) the ring alone, with the picture computing the table by the rule** (279 bytes): it would draw a wrong bar for any pack whose table is not the division of its ring, which the loader cannot tell, and the owner's decision that packs are pluggable makes that a real case; a picture must show the table that the provider used (`pack.hash` identifies it), never a table it rebuilt. **The pairs against `{ to, sub }` objects is a taste:** every other list of the payloads is an array of objects, and a pointer to an element of an object is easier to read; the objects cost 2,739 bytes more per stored KP payload. If the owner wants objects, the text changes to "each `{ to, sub }`" and the pointer is `/table/parts/*/to`.
3. **The ring rides along** (`lords`, `first_star_lord`, 279 bytes): the picture needs the order of the lords to name the star lord of each of the 27 nakshatras, and the years if a later round draws the sub-sub parts. They are the pack's proportions, copied as they are.
4. **`labels.lord` and `labels.nakshatra` are widened; the first is not a choice, the second is.** A part of the bar has any of the nine lords as its sub lord, so the bar cannot be named from the lords of 21 points: `labels.lord` holds all the lords of the ring, in the ring's order. `labels.nakshatra` holds all 27 names in the order of the circle: **strikable**, because the question names the table and not the names, but the 27 blocks of the bar cannot be named otherwise, and R-5a2 recorded under "Not edited" that "the bar of 249 parts needs the 27 and the part table: that is R-5c2". The position of a key is its number, as in R-5a2.
5. **No `whole` and no sub-sub parts.** The bar does not draw the nine sub-sub parts of a part (2,187 of them); the sub-sub lord of a point is in its own row. The 12 rows with `whole` (six sign cuts, each in two rows) are not carried; a round that draws sub-sub parts amends this text.
6. **MUST for what is not built, present tense for the rest.** The code holds none of `table`, the 27 and the nine yet; the new sentences use MUST, as R-CD1 did. "The loader refuses a table in which a part crosses a sign or a nakshatra" is true of the code (`rowProblem`) and of 12.8's list of refusals.
7. **The text says nothing about the cache key, the provider version or the stored snapshots.** That is a build matter (see below).

### Not edited (reported)

- The Egress bullet of 12.17 says "every part is birth data". `table`, `labels.nakshatra` and `labels.lord` depend on the pack and the school and not on the chart (as `labels.rashi` already does); they travel inside the payload, which passes the chart gate whole, so no gate changes and the bullet is left as it is. If the owner wants it to say so, the words are "every part that depends on the chart is birth data".
- The Table bullet ("the pack's 249 parts of the zodiac, in order from 0 degrees, each with its first and last position ... its nakshatra and its sub lord") and the Renderer bullet ("the arcseconds of the pack are never rendered") stay true: the Markdown still shows no arcsecond and no row of the table. The picture slice writes one number to a text node and no run of numbers to a `desc` (the redaction trap of 8 to 15 digits).
- `kp-default/ATTRIBUTION.md` and the comment of `table.yaml` say that "the six rows that a sign boundary cut in two carry `whole`"; 12 rows carry it (six cuts, each in two rows). Not edited, not in this drafter's paths.
- 12.18 (diagram packs) says that a payload field of `kp` counts as place-derived unless it lies inside a short list of fields known not to depend on the place: that is a list in the code (`place.ts`), not in the SPEC.

### Owner decisions that block the code slice (contract 2.3: an existing expected value changes)

1. **Three pinned key lists of the KP payload each gain `'table'`** (between `'approximate_time'` and `'labels'`): `apps/server/src/context/kp-vectors.test.ts` line 153, `apps/server/src/context/kp-switch.test.ts` line 584 and `e2e/tests/mm-kp.spec.ts` line 355. Nothing else in those tests changes. The relayed authorisation names the round and not these updates: **the code writer MUST NOT edit them until the owner approves** (the drafter recommends approval: each is an addition).
2. **Stored snapshots and the cache key.** As in R-5a2, a stored snapshot is reused while its provider version and its input hash (the cache key) equal the new ones (`apps/server/src/context/charts.ts` lines 365 to 368); a mirror import recomputes (`verifiedEntitySnapshots`, line 451); the entity page reads at noon of the current day (line 432). With no pack edit and no option the key does not move, so a snapshot written before this round has no `table` until it is computed again. **(a) leave the key (recommended):** the picture draws a typed state for a payload whose `table` is missing or does not end at 1,296,000, or whose `labels.lord` lacks a lord of the ring, never a bar with parts unnamed and never a bar rebuilt from the ring; **(b)** add a constant part to `kpKeyParts` (`kp.ts` line 315): every stored KP snapshot is recomputed on its next read, and a test that compares the key parts by value (`kp.test.ts` lines 468 to 482) needs the new element; **(c)** raise `KP.version`: changes the footer `Computed by kp v1.` and every render test: not recommended.
3. **The payload now carries the table and the ring, which the pack's data view deliberately does not serve** (`kp-switch.test.ts` lines 611 to 628). It is the pack's own table and leaves only through the chart gate, like the rest of the payload; the drafter sees no conflict, and says it so that the owner can.

**Functions and files that the later code writer must change** (all outside this drafter's paths):
- `packages/core/src/providers/kp.ts`: the type `KpPayload` (a new member `table: { lords: { id: string; years: number }[]; first_star_lord: number; parts: [number, string][] }`, after `approximate_time`) and the comment above it (the key order); `KpLabels` and its comment; in `kpFacts` the returned object (lines 291 to 306): `table: { lords: data.proportions.lords.map(...), first_star_lord: data.proportions.first_star_lord, parts: table.rows.map((r) => [r.to, r.sub]) }` after `approximate_time` (`table` is the school's table already resolved at line 222), `nakshatra: Object.fromEntries(naks.map((x) => [x.id, x.latin]))` and `lord: Object.fromEntries(data.proportions.lords.map((l) => [l.id, titled(l.id)]))` in the `labels` object (lines 304 and 305); the `used` sets, `named` and their uses at lines 239 to 246 and 286 to 287, which the labels no longer need (`used.nakshatra` and `used.lord` can go); `kpKeyParts` only under option (b).
- `packages/core/src/providers/kp.test.ts`: new tests (249 parts, ending at 1,296,000; each part's start, nakshatra, sign, star lord and sub lord equal to `kpLookup` at its first position; the ring equals the pack's; 27 nakshatras in the order of the circle and nine lords in the order of the ring; the table is the same for every chart and the same with `sub_sub` off and with the place withheld; a school that names another table gives that table); the test at line 262 stays true.
- `apps/server/src/context/kp-vectors.test.ts` line 153, `apps/server/src/context/kp-switch.test.ts` line 584, `e2e/tests/mm-kp.spec.ts` line 355: **decision 1 above**.
- `apps/web/src/lib/charts/test-fixtures.ts` (`kpPayloadFixture`, line 1308: `labels.nakshatra` and `labels.lord` hold the used keys only, and there is no `table`): a picture test needs all 27, all nine and the 249 parts; build them from the real pack, not by hand.
- `packages/core/src/chartviz/diagram-pack/place.ts` `PLACE_FREE.kp`: add `'/table'` (the table and the ring depend on the pack and not on the place), and a line in `consistency.test.ts` that `kp` with `/table/parts/*/0` does not need `reads_place`.
- The bar itself (`packages/core/src/chartviz/kp-sublords.ts`, its strings, the rows of the kinds registry and the tab's print view) belongs to the picture slice and reads `payload.table`.
- **Pack files: none.** `packages/packs/methods/kp-default/` is not edited, so its hash does not change; `packages/packs/kp-pack.test.ts` already re-derives the 249 rows.

### E3. SPEC 12.17: the payload, from `pack` to the end of the bullet

**Where:** 12.17, the bullet "Payload (keys in this order): `planets` ...", from `pack` (the one that follows `options`) to the end of the bullet (the one that ends `no retrograde flag.`).

**Old:**

````text
`pack` (`{ id@version, hash, school }`), `approximate_time` and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). Every id is a pack key. The payload carries no row number, no house of a planet and no retrograde flag.
````

**New:**

````text
`pack` (`{ id@version, hash, school }`), `approximate_time`, `table` and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). `table` MUST be there: it is the table of the school that was used and the ring that the table divides, so that a stored payload can draw the whole zodiac, and not only the parts that hold a point, without the pack. Its keys are, in this order: `lords`, the lords of the ring in the pack's order (nine in the built-in pack), each `{ id, years }`; `first_star_lord`, the position in that ring, counted from 0, of the lord of the first nakshatra; and `parts`, the parts of the table in order from 0 degrees (249 in the built-in pack), each `[to, sub]`, where `to` is the position at which the part ends, in arcseconds (1,296,000 round the circle), and `sub` is the pack key of its sub lord. The first part starts at 0 and every other part starts where the one before it ends, so the last `to` is 1,296,000. A part lies inside one nakshatra and one sign (the loader refuses a table in which a part crosses either), so the number of its nakshatra is floor(start / 48,000) + 1, the number of its sign, counted from 0, is floor(start / 108,000), and its star lord is the lord at position (`first_star_lord` + the number of its nakshatra - 1) modulo the number of lords. `table` holds no `whole`: the sub-sub lord of a point is in its own row. It depends on the pack and the school and not on the chart. Two lists of `labels` are exceptions to "the names that the payload uses", so that every part can be named: `nakshatra` MUST hold the names of all 27 nakshatras in the order of the circle from 0 degrees, and `lord` MUST hold the names of all the lords of the ring in the order of the ring; the position of a key in either, counted from 1, is the number of the nakshatra or the place of the lord in the ring. Every id is a pack key. The payload carries no row number, no house of a planet and no retrograde flag.
````

### Validated on a copy

On 2026-11-30, `docs/handoffs/mm-apply-rounds.py R-5c2` applied E3 of this round (after R-3b3, which is applied) to a copy of the current SPEC.md and README.md in a scratchpad directory (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in the script's header; `MM_ROUNDS_APPLIED` listing every earlier round including R-CD1, R-CD2, R-5a2 and R-3b3; the script gained `'R-5c2'`, `'R-7.2'` and `'R-3a5'` at the end of `ORDER` and one row each in `SPEC`, all replacements; none is in the default `APPLIED` list). The edit is parsed out of this file, so what was checked is what the owner reads. **Only the copy was built. The real SPEC.md, README.md and `schemas/` were not touched** (`cmp` of the real SPEC.md and the script's untouched baseline copy: identical; `git status` shows no change to SPEC.md, README.md or `schemas/`).
- The old string occurs exactly once in the SPEC.md of that moment (the script asserts it), and the new string occurs once in the finished copy.
- Diff against SPEC.md for this round alone: 1 line changed in place (the Payload bullet of 12.17), none added or removed (4392 lines before and after by the script's own count, which includes the final newline). README.md and `schemas/` are unchanged.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy both exit 0 with `problems: 0` and the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown); the inserted text has no fenced block. `node scripts/extract-schemas.mjs --check`: 13 schemas, clean (no schema file is touched, so `corepack pnpm schemas:check` is unaffected).
- **P2 word scan.** The script's English list: **0 hits** in the new text. The widened scan of R-CD1 (good, bad, strong, weak, benefic, malefic, favour, fortun, best, predict, forecast, verdict, score, omen, harm, destiny, fate, advice, must, will, should, shall, you, lucky): **3 hits, all the requirement keyword MUST** (the new key, the 27 names, the lords). The new text has no run of 8 or more digits (1,296,000 has 7).
- Not run, because the round is not applied: the test files that read the real SPEC.md (`packages/core/src/bundle/appendix-b.test.ts`, `packages/core/src/packs/spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`), `packages/core/src/domain/parity.test.ts`, and the script's "0 lines differ" run with `R-5c2` in `APPLIED`. The orchestrator runs them after applying, as for R-CD1.

### Authorisation

The owner answered "Authorise R-5c2 and R-7.2 (Recommended)" on 2026-11-30, in chat; the orchestrator received it directly and relayed it to this drafter in the brief (quoted in the status paragraph above). The words that name it for the log: "Round R-5c2 of docs/handoffs/mm-spec-proposal.md: E3, applied exactly as drafted." **Not applied by this drafter.** The orchestrator applies it from the copy the script builds, adds `R-5c2` to the script's default `APPLIED` list and logs it in `spec-edit-log.md`. Three things need the owner before the code slice: the three pinned key lists that gain `table`, the stored-snapshot option, and the choice of pairs against `{ to, sub }` objects (all above).

## Round R-7.2

Status: proposal drafted 2026-11-30 by the SPEC drafter of Wave 3 of the diagrams plan, from `docs/handoffs/mm-diagrams-status.md` (sections 3.2b and 7, question 11), `docs/handoffs/mm-contracts.md` (2.2 and 2.3), the Feng Shui provider (`packages/core/src/providers/feng-shui.ts`, `feng-shui-render.ts`, `chart-data-feng-shui.ts`) and the pack `packages/packs/methods/feng-shui-default/`. An amendment of 12.14 (the Feng Shui payload), in the sequence R-7. **Authorisation, as relayed: the same message as R-5c2** ("Authorise R-5c2 and R-7.2 (Recommended)", received directly by the orchestrator on 2026-11-30; the question names R-7.2 as "SPEC 12.14: `labels.mountain` carries all 24 mountain names in their order, from the CC0 Feng Shui pack"). This drafter saw the brief and not the reply, so **nothing is applied**. SPEC.md, README.md and `schemas/` are untouched by this round.
**It lets a stored Feng Shui payload name all 24 mountains in their order**, so that a ring of the 24 mountains with the facing and sitting mountains marked (the picture `fengshui-facing` of the diagrams plan) can write the name of every place of the ring, not only of the two that the chart uses. Names and numbers only (P2). **The owner has not read the choices listed under "What this draft changes" (each is strikable).**
**Apply it after R-7** (applied): the old string below is the text of 12.14 as R-7 left it. No other round is needed.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12.14, the "Payload" bullet, its last clause | `labels.mountain` MUST hold all 24 names in the order of the circle whenever the payload uses a mountain; the position of a key is its number and fixes its span |
| E4 | SPEC 12.8, the Feng Shui pack bullet | **None:** no pack file changes; `mountains.yaml` already holds the 24 in order |
| Output, Mountains and plates, Renderer, Egress, Fixtures of 12.14 | | **None:** the render and the variables read one name at a time and are byte-identical; the egress sentence covers the payload as a whole |
| Appendix A, README.md, `schemas/` | | **None** (`grep -rli "mountain\|flying" schemas/` finds nothing; `node scripts/extract-schemas.mjs --check` is run before and after) |

**New codes: none. Schema: none.** **Only the provider changes: no pack file is edited**, so `pack.hash` in every payload and in every cache key stays what it is.

### The owner's answer that fixes this text

2026-11-30, in chat, relayed by the orchestrator: "Authorise R-5c2 and R-7.2 (Recommended)", to a question that describes R-7.2 as "`labels.mountain` carries all 24 mountain names in their order, from the CC0 Feng Shui pack". The text below says that, with one condition (item 1 of "What this draft changes").

### What was checked against the code (2026-11-30)

| Statement | Read in | Result |
|---|---|---|
| `labels.mountain` holds only the mountains the payload uses, in the pack's order | `feng-shui.ts` `labelsOf` (line 523; line 530: `pick(t.mountains.mountains, used.mountain)`, which walks the pack's rows and keeps the used ones); `used.mountain` is filled at lines 411 (facing and sitting) and 471 (the Tai Sui and the three killings) | true: a chart with a facing and no target holds 2 keys (`bing`, `ren` for 165 degrees), one with a facing and a typed date holds 6, a Kua-only chart holds none (computed on the real pack with the scratch script, not a published value) |
| the pack holds the 24 in the order of the circle and the position fixes the span | `mountains.yaml` (`width: 15`, `zi` first, `from` 352.5); `chart-data-feng-shui.ts` lines 398 to 405: a mountain at index `i` must have `from` = (15 i - 7.5) mod 360 and `to` = (15 (i + 1) - 7.5) mod 360, or the pack is refused (`CHART_DATA_INVALID`) | true for **every** pack that loads; checked on the built-in pack: 24 of 24 |
| the names are in the pack and in the payload's shape already | `FengShuiName = { en, 'zh-CN'?, 'zh-TW'? }` (`feng-shui.ts` line 118), `nameOf` | true: the 24 names are 1,036 bytes of JSON. A facing chart today holds 89 bytes of them, so its payload (1,441 bytes) grows by about 950 bytes; a facing with a typed date (2,894 bytes) grows by about 780 |
| the render and the web read single names | `feng-shui-render.ts` line 170 (`nameIn(lab.mountain[id], id)`); `FengShuiChart.svelte` line 76 (`L`) and its words test (the names are read from the payload by key) | nothing enumerates `labels.mountain`: the Markdown in en, zh-CN and zh-TW, the variables and the tab are byte-identical |
| the pictures that exist read single names | `chartviz/feng-shui-plate.ts` and `feng-shui-mansions.ts` have no `Object.keys`, `entries` or `values` over `labels`; `feng-shui-test-payloads.ts` builds its payloads from the real provider on the real pack | the golden SVGs of `fixtures/charts/golden/fengshui-*` are expected to stay byte-identical (proved by running them without `-u` after the code change) |
| the tests that read `labels.mountain` | `feng-shui.test.ts` line 624 (`mountain.bing` is `{ en: 'Bing', 'zh-CN': '丙', 'zh-TW': '丙' }`), lines 635 to 640 (a Kua-only chart: `labels.mountain` equals `{}`; the chart is a person with a birth and a gender and no target), `feng-shui-render.test.ts` line 151 (a hostile name is put in) | all three stay true with the rule of E3 |
| the key lists of the payload that tests pin | `feng-shui.test.ts` line 568 and `feng-shui-switch.test.ts` line 578 list the payload's own keys, which do not change | no pinned key list changes: `labels` keeps its eight keys |
| recorded files | `fixtures/providers/golden/` holds no Feng Shui file, and there is no `__snapshots__` of Feng Shui; the reference pack `packages/packs/examples/diagram/feng-shui-compass/` reads `/labels/mansion` only and its samples are fixed JSON | **no golden, no recorded payload and no pinned value changes**; the earlier owner decision that a recorded golden whose header forbids re-recording is not re-recorded is not needed here |
| tests that say a payload or a response must NOT hold something | a search of `not.toMatch`, `not.toContain` and `not.toHaveProperty` in the Feng Shui tests of core, server, web and e2e (read, not run) | **none flips.** `feng-shui-switch.test.ts` line 630 reads the pack's data route; the gate tests (`feng-shui-gate.test.ts`) look for rendered rows, a facing and place values; the refused-word lists (`EN_REFUSED`, `ZH_REFUSED`, `GLOSS` in `e2e/tests/mm-feng-shui.spec.ts` and `feng-shui-words.test.ts`) match none of the 24 names or characters |
| the outlined character set | `chartviz/outlines/sc.generated.ts` and `tc.generated.ts`, searched for the 24 characters (子 癸 丑 艮 寅 甲 卯 乙 辰 巽 巳 丙 午 丁 未 坤 申 庚 酉 辛 戌 乾 亥 壬) and for `ǒ` (the English name of 酉 in the pack is `Yǒu`) | all 24 characters are in both sets; `ǒ` occurs in the Simplified set (a text search, not a test of the drawing path): the picture slice still runs `corepack pnpm chart:outlines --check` |

### The licence reading (a reading, not legal advice; no stop)

The 24 names are already in the built-in pack and the payload already shows the ones it uses. R-7.2 adds no source and no file. What the pack says (`ATTRIBUTION.md` of `feng-shui-default`, version 1.0.0, licence `CC0-1.0`): "names and numbers only"; the order and polarity of the 24 mountains were written from tables on which two or more sources agree (the Wikibooks book Feng Shui / Flying Star Feng Shui, CC BY-SA, "numbers checked as text ... no text and no layout copied"; the MIT repository sunnyportal/xuan-kong-flying-stars, "numbers only"; the Wikipedia table as a pointer); the spans are arithmetic (360 / 24 = 15 degrees with 子 centred on 0). The 24 characters are the traditional names of the points of the compass ring. The licence is clear enough for this round to proceed.

### What this draft changes from the orchestrator's description (strikable; each is a choice the text needed that the description did not make)

1. **All 24 when a mountain is used, none otherwise.** The description says `labels.mountain` carries all 24 names. The text makes it unconditional **when `flying_stars` or `annual` is computed**, and leaves it empty for a chart that uses no mountain (a Kua-only chart), as it is today. The reason is that `feng-shui.test.ts` lines 635 to 640 pin a Kua-only chart's `labels.mountain` as `{}` ("holds only the labels of a block it computed"); the unconditional form flips that expected value (contract 2.3), the conditional one does not, and a Kua-only chart has no ring to draw. **If the owner wants the 24 names in every payload, the sentence loses its condition and that one test line flips (`expect(a.labels.mountain).toEqual({})` becomes the 24 keys).**
2. **In place, not a new key.** `labels.mountain` stays a map from the pack key to the name, in the order of the circle; **the index is the position of the key, counted from 1**, as R-5a2 did for `labels.nakshatra`. No list of `{ index, key, name }`: it would be a new key and a new type, and the position already fixes the span (the loader enforces `from` = (15 i - 7.5) mod 360), so a stored payload can place every name without the pack.
3. **No polarity, no palace, no span in the payload.** The ring needs the names and the 15 degrees; the facing and sitting mountains and their palaces are already in `flying_stars`. The polarity of a mountain is not carried (it is not drawn, and a picture that marked it would sit near a reading).
4. **MUST for the 24, present tense for the rest.** The code holds only the used names; the new sentence uses MUST, as R-CD1 did.
5. **The text says nothing about the cache key, the provider version or the stored snapshots.** That is a build matter (see below).

### Not edited (reported)

- 12.14 says that `labels` holds "the names, by pack key, that the payload uses"; the one old clause is unchanged and stays right for every other list.
- The Egress bullet says "every part is birth data or derived from a property fact that the person typed". The 24 names depend on the pack and the school and not on the chart, and travel inside the payload, which passes the chart gate whole: no gate changes and the bullet is left as it is.

### Fixtures, the cache key and what the later code writer must change

**No recorded file changes** (see the table above). What changes in tests: **none of the existing expected values, with the conditional rule of E3**; with the unconditional rule one line flips (item 1). New tests are additions.
**Stored snapshots and the cache key:** the same question as in R-5a2 and R-5c2, with the same options. With no pack edit and no option the key does not move, so a snapshot written before this round keeps its used-only `labels.mountain` until it is computed again (the entity page reads at noon of the current day: `apps/server/src/context/charts.ts` line 432; a mirror import recomputes, line 451). **(a) leave the key (recommended):** the ring's builder draws a typed state, never a ring with some places unnamed, for a payload in which `flying_stars` is computed and `labels.mountain` holds fewer than 24 keys; a Kua-only payload, whose `labels.mountain` is `{}` by the rule, is not that case and has no ring; **(b)** add a constant part to `fengShuiKeyParts` (`feng-shui.ts` line 586): every stored Feng Shui snapshot is recomputed on its next read; **(c)** raise `FENG_SHUI.version`: changes the footer `Computed by feng-shui v1.` and every render test: not recommended.

**Functions and files that the later code writer must change** (all outside this drafter's paths):
- `packages/core/src/providers/feng-shui.ts`: `labelsOf` (line 523): `mountain` becomes `used.mountain.size > 0 ? Object.fromEntries(t.mountains.mountains.map((m) => [m.id, nameOf(m.name)])) : {}` (the `pick` helper stays for the other lists); the comment above the type `FengShuiLabels` (line 115) and the one at line 129; the set `used.mountain` stays as the condition; `fengShuiKeyParts` only under option (b).
- `packages/core/src/providers/feng-shui.test.ts` (new tests: 24 keys in the pack's order and equal to the pack's names for a chart with a facing, for one with only an annual block (a person with a typed date) and for one with both; the position of three keys against their spans; the list is the same for every chart; a Kua-only chart still `{}`: the test at line 635 stays true; the test at line 624 stays true).
- `packages/core/src/chartviz/feng-shui-test-payloads.ts` needs no edit (it takes the real provider output); a hand-written web fixture that a picture test uses (`apps/web/src/lib/charts/test-fixtures.ts`, `fengShuiPayloadFixture` line 441 and `fengShuiPropertyPayloadFixture` line 858) holds a few names only and needs all 24 if the ring is tested from it.
- The ring itself (`packages/core/src/chartviz/feng-shui-facing.ts`, its strings, the kinds registry row and the (i) id) belongs to the picture slice and reads `Object.keys(labels.mountain)`; **the English name of 酉 is `Yǒu`** (the pack's own spelling, chosen to avoid the word "You" of the P2 list), which the outlined set must draw.
- **Pack files: none.** `mountains.yaml` and `ATTRIBUTION.md` are not edited, so the pack's hash does not change; `packages/packs/feng-shui-pack.test.ts` already checks the 24 spans.

### E3. SPEC 12.14: the payload, the last clause of `labels`

**Where:** 12.14, the bullet "Payload (keys in this order): `kua` ...", its last clause (the one that starts `and last `labels``) and the two sentences that follow it.

**Old:**

````text
and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). A block that cannot be computed is `{ status: 'unavailable', reason }` with the reason of its code, or `target_required` for `annual` when no target is typed. Every id is a pack key.
````

**New:**

````text
and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). The exception is `mountain`: when the payload uses any mountain, that is when `flying_stars` or `annual` is computed, it MUST hold the names of all 24 mountains in the order of the circle from North, 子 first, and not only of the ones the payload uses, so that a stored payload can name every place of the compass ring without the pack; when neither block is computed it is empty. The position of a key in it, counted from 1, is the number of the mountain: it spans from (number - 1) x 15 - 7.5 degrees up to, and not including, number x 15 - 7.5 degrees, taken modulo 360, and a pack whose mountains are in any other order is refused when it is loaded. The list depends on the pack and the school and not on the chart. A block that cannot be computed is `{ status: 'unavailable', reason }` with the reason of its code, or `target_required` for `annual` when no target is typed. Every id is a pack key.
````

### Validated on a copy

On 2026-11-30, `docs/handoffs/mm-apply-rounds.py R-7.2` applied E3 of this round (after R-5c2 in `ORDER`, so the copy holds both) to a copy of the current SPEC.md and README.md in a scratchpad directory (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in the script's header; `MM_ROUNDS_APPLIED` listing every earlier round including R-CD1, R-CD2, R-5a2 and R-3b3; the script gained `'R-5c2'`, `'R-7.2'` and `'R-3a5'` at the end of `ORDER` and one row each in `SPEC`, all replacements; none is in the default `APPLIED` list). The edit is parsed out of this file, so what was checked is what the owner reads. **Only the copy was built. The real SPEC.md, README.md and `schemas/` were not touched** (`cmp` of the real SPEC.md and the script's untouched baseline copy: identical; `git status` shows no change to SPEC.md, README.md or `schemas/`).
- The old string occurs exactly once in the SPEC.md of that moment (the script asserts it), and the new string occurs once in the finished copy.
- Diff against SPEC.md, R-5c2 and R-7.2 together: 2 lines changed in place (the Payload bullets of 12.17 and 12.14), none added or removed (4392 lines before and after). README.md and `schemas/` are unchanged.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy both exit 0 with `problems: 0` and the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown); the inserted text has no fenced block. `node scripts/extract-schemas.mjs --check`: 13 schemas, clean (no schema file is touched, so `corepack pnpm schemas:check` is unaffected).
- **P2 word scan.** The script's English list: **0 hits**. The widened scan: **1 hit, the requirement keyword MUST** (one sentence). The script's own round-heading pattern is widened from `R-\w+` to `R-[\w.]+` so that this round, whose name the owner used, parses; the 22 earlier rounds were checked to split identically under the two patterns.
- Not run, because the round is not applied: the SPEC-reading test files and `parity.test.ts` (see R-5c2), and the "0 lines differ" run with `R-7.2` in `APPLIED`.

### Authorisation

The owner answered "Authorise R-5c2 and R-7.2 (Recommended)" on 2026-11-30, in chat; the orchestrator received it directly and relayed it to this drafter in the brief (quoted in the status paragraph above). The words that name it for the log: "Round R-7.2 of docs/handoffs/mm-spec-proposal.md: E3, applied exactly as drafted." **Not applied by this drafter.** The orchestrator applies it from the copy the script builds, adds `R-7.2` to the script's default `APPLIED` list and logs it in `spec-edit-log.md`. Two things need the owner: the condition of item 1 (all 24 when a mountain is used, or in every payload with one test line flipped) and the stored-snapshot option.

## Round R-3a5

Status: proposal drafted 2026-11-30 by the SPEC drafter of Wave 3 of the diagrams plan, from the coordinator's message to this drafter, `docs/handoffs/mm-diagrams-status.md` (section 3.1, the kind `mesoamerican-cycles`, and section 7), `docs/handoffs/mm-contracts.md` (2.2 and 2.3), the Mesoamerican provider (`packages/core/src/providers/mesoamerican.ts`, `chart-data-mesoamerican.ts`, `registry.ts`) and the pack `packages/packs/methods/mesoamerican-default/`. An amendment of 12.9 (the Mesoamerican payload) and of R-3a4, which is applied. **The coordinator's message says that the owner answered on 2026-11-30, and that the orchestrator received the answer directly: "Authorise R-3a5 and the two test updates (Recommended)", to the question "The Mesoamerican cycles wheel ... cannot name its cells from today's payload: `labels.maya` holds only the 1 to 3 day signs the chart uses and `labels.haab` only the birth period. The pack has all 20 day-sign names and all 19 Haab period names in order. A new SPEC round, which I would call R-3a5 (SPEC 12.9, an amendment of R-3a4), would append two ordered lists to the Mesoamerican `labels`: `day_signs` (the 20 signs in the count's order) and `haab_months` (the 19 periods in year order, Wayeb last), as R-5a2 and R-3b3 did for Vedic and Hebrew. It also changes two existing test expectations that pin the labels keys (`mesoamerican.test.ts` line 216 and the old-payload checks near lines 331 to 340): they gain the two keys, and nothing else changes. Authorise R-3a5 by name?"** This drafter saw the message and not the owner's reply and cannot verify it, so the edit below is drafted and checked on a copy and **nothing is applied**: the orchestrator applies it after reading the report. SPEC.md, README.md and `schemas/` are untouched by this round.
**It lets a stored Mesoamerican payload name every day sign of the Tzolk'in and every period of the Haab**, so that the cycles wheel (the picture `mesoamerican-cycles` of the diagrams plan: 20 signs by 13 numbers, a ring of 19 periods) can write the name of every cell. Names only (P2). **The owner has not read the choices listed under "What this draft changes" (each is strikable).**
**Apply it after R-3a4** (applied): the old string below is the text of 12.9 as R-3a4 and R-3a2 left it. No other round is needed, and R-5c2 and R-7.2 edit other sections.

| Edit | Where | What |
|---|---|---|
| E3 | SPEC 12.9, the "Payload" bullet, the clause on `labels` | `labels` keeps its keys and gains `day_signs` and `haab_months` after them; what each list holds and in what order |
| E4 | SPEC 12.8, the Mesoamerican pack bullet | **None:** no pack file changes; `day-signs.yaml` and `haab-months.yaml` already hold the lists in order |
| Output, Renderer, Glyphs, Egress, Fixtures of 12.9 | | **None:** the render and the variables read one name at a time and are byte-identical; the egress sentence covers every part |
| Appendix A, README.md, `schemas/` | | **None** (`grep -rli "haab\|tzolkin\|day_signs" schemas/` finds nothing; `node scripts/extract-schemas.mjs --check` is run before and after) |

**New codes: none. Schema: none.** **Only the provider changes: no pack file is edited**, so `pack.hash` in every payload and in every cache key stays what it is.

### The owner's answer that fixes this text

2026-11-30, in chat, relayed by the coordinator: "Authorise R-3a5 and the two test updates (Recommended)". The question names the round and what it does: two ordered lists appended to the Mesoamerican `labels`, `day_signs` (the 20 signs in the count's order) and `haab_months` (the 19 periods in year order, Wayeb last), and two test updates. The text below says that. **A third test that pins the labels keys is not named by the answer** (see "Owner decisions").

### What was checked against the code (2026-11-30)

| Statement | Read in | Result |
|---|---|---|
| `labels.maya` and `labels.nahuatl` hold only the signs the payload uses, `labels.haab` the period of the birth, `labels.lords` one lord, `labels.dreamspell` only with a kin | `mesoamerican.ts` lines 332 to 362 (`used`, `monthKey`, the `labels` object) | true: the key list of a payload is `maya, nahuatl, haab, lords` and `dreamspell` with a kin |
| the order of the signs and of the periods is the table's | `mesoamerican.ts` lines 292 to 330 (`signs = data.day_signs[school.day_signs]`, `months = data.haab_months[school.haab_months]`, `mayaKey(i) = signs.maya[i].key`, `monthKey(i) = months.months[i].key`); `chart-data-mesoamerican.ts` lines 47 to 70 and 456 to 470 (20 Maya signs, "Imix first"; **the loader enforces 18 periods of 20 days and a last of 5, "the cycle rule is code"**) | true: the index of a sign in the table is the index the count uses, so the position of an entry is its number; the days of a period follow from its position |
| the pack holds the lists in order | `day-signs.yaml` (the 20 Maya signs `imix` to `ajaw`, each with a `kiche` name and a `glyph` key; the 20 Nahuatl signs), `haab-months.yaml` (19 periods `pop` to `wayeb`, `days` 20 and 5) | true. In the sample payload of 2012-12-21 the sign `ajaw` is entry 20 of `day_signs` and the period `kankin` is entry 14 of `haab_months` |
| the sizes | the real pack and the real provider on 2012-12-21 (computed with a scratch script, not a published value): the payload today is 1,688 bytes, of which `labels` 590 | `day_signs` (`{ key, name }` and `kiche`): 896 bytes; `haab_months`: 551 bytes; the payload grows by about **1,480 bytes** (to about 3,170) |
| the render, the variables and the tab read single names | `mesoamerican.ts` lines 454 to 463 (`labels?.maya[key]`, `labels?.nahuatl[key]`, `labels?.haab[key]`); `MesoamericanChart.svelte` lines 67 and 78 (`own(labels?.maya, key)`) | nothing enumerates `labels`: the Markdown in en, zh-CN and zh-TW, the variables and the tab are byte-identical. `mesoamerican-birth.ts` (line 907) enumerates `labels.dreamspell` tables only |
| the tests that pin the keys of `labels` | `mesoamerican.test.ts` line 216 (`['maya', 'nahuatl', 'haab', 'lords', 'dreamspell']`); `apps/server/src/context/mesoamerican-web-contract.test.ts` line 91 (the same list) | **both gain `'day_signs', 'haab_months'`** (the first is the owner's; the second is not named by the answer: see "Owner decisions") |
| the check of a payload "as it was" | `mesoamerican.test.ts` lines 331 to 341: it removes `dreamspell` and `labels.dreamspell` from a payload and from a payload computed by the same code with the file stripped, and compares the rest | **passes unchanged by value**, because both sides are computed by the new code and both gain the two lists. What goes stale is its title ("only `dreamspell` and `labels.dreamspell` are new"). It is the owner's second named update: **recommended: remove the two keys from both sides there too, so that the test keeps proving that the nine older blocks are what they were** |
| the top-level keys and the first twelve | `mesoamerican.test.ts` lines 55 to 66 (`Object.keys(p)[11]` is `labels`, `[12]` is `dreamspell`, 13 keys) | unchanged: the two lists are inside `labels` |
| tests that say a payload or a response must NOT hold something | a search of `not.toMatch`, `not.toContain` and `not.toHaveProperty` in the Mesoamerican tests of core, server, web and e2e (read, not run) | **none flips.** `mesoamerican-gate.test.ts` looks for rendered rows in refused responses (a refused response holds no payload); `mesoamerican-web-contract.test.ts` line 224 reads the pack's data route (keys of the data view, not of the payload); `mesoamerican-dreamspell.test.ts` lines 80, 104 and 109 test `dreamspell` only |
| recorded files | `fixtures/providers/golden/` holds no Mesoamerican file; `fixtures/charts/golden/mesoamerican-birth*.svg` are built from the real provider's output by builders that read single names; `apps/web/src/lib/charts/__snapshots__/mesoamerican-no-glyphs.html` is the tab | **none is expected to change** (proved by running them without `-u` after the code change); no recorded file is re-recorded |

### The licence reading (a reading, not legal advice; no stop)

The 20 day-sign names and the 19 period names are already in the built-in pack, and the tab already shows each one that a chart uses. R-3a5 adds no source and no file: it shows the whole of two lists of which the payload already shows some entries. What the pack says (`ATTRIBUTION.md` of `mesoamerican-default`, version 1.0.0, licence `CC0-1.0`): "names, numbers and conventions of the calendars; nothing is interpreted by the app", "no passage, table or figure of any source is copied"; the day-sign and Haab names are read from Kettunen and Helmke 2020 (*Introduction to Maya Hieroglyphs*; "terms not checked; names and numbers only") and the K'iche' names from the Smithsonian NMAI's *The Maya Calendar System*, Table 2; "terms not checked" is the pack's own reading, which is why only facts (names and numbers) are used. The names of the days and periods of a calendar are facts and the round changes nothing of that reading. The licence is clear enough for this round to proceed; what the owner may want to know is that the sources' own terms were not checked, and that this is the pack's standing position (R-3a and R-3a4), not new.

### What this draft changes from the coordinator's description (strikable; each is a choice the text needed that the description did not make)

1. **Entries are `{ key, name }` with `kiche` when the pack has one, and no `glyph`.** The coordinator's message says "each `{ key, name, kiche? }` as the pack holds them". A sign's `glyph` key (which `labels.maya[key]` carries for the tab's picture) is left out: a scene has no image node, so the wheel cannot use it, and the tab already has it. `kiche` is carried whenever the pack has it, as `labels.maya` does, and the display option `show_kiche` (recorded in `options`) still decides whether it is shown.
2. **The Maya signs only.** The wheel is a table of 20 signs by 13 numbers (the Tzolk'in) and a ring of 19 periods: it needs no list of the 20 Nahuatl signs, and none is drafted. If the picture also names every Aztec day sign, that is a third list and a question for the owner.
3. **Where the keys stand.** After the keys that `labels` has today (`maya`, `nahuatl`, `haab`, `lords` and, with a kin, `dreamspell`), so that those stay an exact prefix; the two are present in every payload, with or without a kin.
4. **The periods carry no `days`.** The loader enforces 18 periods of 20 days and a last of 5 (the cycle rule is code), so the number of days of a period follows from its position; a list of `{ key, name, days }` would say what the code already says.
5. **MUST for the two lists, present tense for the rest.** The code holds neither list yet; the new sentence uses MUST, as R-CD1 did.
6. **The text says nothing about the cache key, the provider version or the stored snapshots.** That is a build matter (see below).

### Not edited (reported)

- The old text says that `labels` holds "the names, by pack key, of the signs, the Haab period and the lord that the payload uses". That stays right for the first four keys; the one new sentence says what the two lists are.
- 12.9 says nothing of the inner keys of `labels` today (`dreamspell`'s own labels are described in the sentence on the Dreamspell block); E3 names them all once, in order, because the order is the point.

### Owner decisions that block the code slice (contract 2.3: an existing expected value changes)

1. **A third key list, not named by the answer:** `apps/server/src/context/mesoamerican-web-contract.test.ts` line 91 (`expect(Object.keys(p.labels)).toEqual(['maya', 'nahuatl', 'haab', 'lords', 'dreamspell'])`) gains `'day_signs', 'haab_months'` and nothing else in that test changes. The owner approved "the two test updates" of `mesoamerican.test.ts`; **the code writer MUST NOT edit this one until the owner approves** (the drafter recommends approval: it is an addition).
2. **Stored snapshots and the cache key.** The same question as in R-5a2, with the same options. A stored snapshot is reused while its provider version and its input hash equal the new ones (`apps/server/src/context/charts.ts` lines 365 to 368); with no pack edit and no option the key does not move, so a snapshot written before this round has no `day_signs` and no `haab_months` until it is computed again (the entity page reads at noon of the current day, line 432; a mirror import recomputes, line 451). **(a) leave the key (recommended):** the wheel draws a typed state for a payload without the two lists, as the Dreamspell panel draws `not_in_pack` for a payload from before R-3a4; **(b)** add a constant part to the key of the provider (the array in `mesoamericanProvider.cacheKey`, `packages/core/src/providers/registry.ts` lines 179 to 189): every stored Mesoamerican snapshot is recomputed on its next read, and the test "the cache key moves with the file" (`mesoamerican.test.ts` line 319 onwards) is unaffected only if it compares keys with each other, as it does; **(c)** raise the provider version: changes the footer `Computed by mesoamerican v1.` and every render test: not recommended.

**Functions and files that the later code writer must change** (all outside this drafter's paths):
- `packages/core/src/providers/mesoamerican.ts`: the type `MesoamericanPayload['labels']` (lines 114 to 121: `day_signs: { key: string; name: I18nName; kiche?: I18nName }[]` and `haab_months: { key: string; name: I18nName }[]`, after `dreamspell?`), the comment at line 93 and the one at line 113, and the `labels` object of `mesoamericanFacts` (lines 356 to 362): after `...(dream.labels && { dreamspell: dream.labels })`, `day_signs: signs.maya.map((s) => ({ key: s.key, name: s.name, ...(s.kiche !== undefined && { kiche: s.kiche }) }))` and `haab_months: months.months.map((m) => ({ key: m.key, name: m.name }))` (`signs` and `months` are the school's tables, resolved at lines 296 and 297); `registry.ts` only under option (b).
- `packages/core/src/providers/mesoamerican.test.ts`: **line 216** gains the two keys; **lines 331 to 341** (remove the two lists from both sides, as above, and correct the title); new tests (20 signs and 19 periods in the pack's order and equal to the pack's names; `ajaw` is entry 20 and `kankin` entry 14 for 2012-12-21; the lists are the same for every date and for every school of the built-in pack; `kiche` is carried and `glyph` is not; an old stored payload without the lists is read by the render as before).
- `apps/server/src/context/mesoamerican-web-contract.test.ts` line 91: **decision 1 above**.
- The hand-written Mesoamerican payloads of the web tests (for example `apps/web/src/lib/charts/EntityCharts.mesoamerican.glyphs.svelte.test.ts`) need no edit for the tab; a picture test of the wheel needs the two lists, built from the real provider and not by hand (`packages/core/src/chartviz/mesoamerican-birth-test-util.ts` already takes the real provider's output).
- The wheel itself (`packages/core/src/chartviz/mesoamerican-cycles.ts`, its strings, the kinds registry row, the (i) ids) belongs to the picture slice and reads `payload.labels.day_signs` and `payload.labels.haab_months`.
- **Pack files: none.** `day-signs.yaml`, `haab-months.yaml` and `ATTRIBUTION.md` are not edited, so the pack's hash does not change; `packages/packs/mesoamerican-pack.test.ts` already checks the lists.

### E3. SPEC 12.9: the payload, the clause on `labels`

**Where:** 12.9, the bullet "Payload (keys in this order; names are pack keys, and display names come from the pack and the active locale): `long_count` ...", the clause that starts `then `labels``, up to and including `and last `dreamspell``.

**Old:**

````text
then `labels` (the names, by pack key, of the signs, the Haab period and the lord that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning), and last `dreamspell`
````

**New:**

````text
then `labels` (the names, by pack key, of the signs, the Haab period and the lord that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning; its keys are `maya`, `nahuatl`, `haab` and `lords`, then `dreamspell` when there is a kin, and then two lists that MUST be there, `day_signs` and `haab_months`, so that a stored payload names every cell of the two counts without the pack: `day_signs` holds the twenty Maya day signs of the school's table in the order of the count (Imix first in the built-in pack), each `{ key, name }` with `kiche` when the pack gives the sign a K'iche' name, so that the position of an entry, counted from 1, is the number of the sign in the Tzolk'in; `haab_months` holds the nineteen periods of the school's table in the order of the year (Pop first in the built-in pack) and the five-day period last (Wayeb in the built-in pack), each `{ key, name }`, so that the position of an entry, counted from 1, is the number of the period, the first eighteen having 20 days and the last 5; both lists depend on the pack and the school and not on the date), and last `dreamspell`
````

### Validated on a copy

On 2026-11-30, `docs/handoffs/mm-apply-rounds.py R-3a5` applied E3 of this round (after R-5c2 and R-7.2 in `ORDER`, so the copy holds all three rounds of Wave 3) to a copy of the current SPEC.md and README.md in a scratchpad directory (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set as in the script's header; `MM_ROUNDS_APPLIED` listing every earlier round including R-CD1, R-CD2, R-5a2 and R-3b3; the script gained `'R-5c2'`, `'R-7.2'` and `'R-3a5'` at the end of `ORDER` and one row each in `SPEC`, all replacements; none is in the default `APPLIED` list). The edit is parsed out of this file, so what was checked is what the owner reads. **Only the copy was built. The real SPEC.md, README.md and `schemas/` were not touched** (`cmp` of the real SPEC.md and the script's untouched baseline copy: identical; `git status` shows no change to SPEC.md, README.md or `schemas/`).
- The old string occurs exactly once in the SPEC.md of that moment (the script asserts it), and the new string occurs once in the finished copy.
- Diff against SPEC.md, the three rounds together: 3 lines changed in place (the Payload bullets of 12.17, 12.14 and 12.9), none added or removed (4392 lines before and after). README.md and `schemas/` are unchanged. The cumulative copy is `<work>/cum-r3a5/SPEC.md`.
- `python -I validate_spec_blocks.py`: the untouched copy and the cumulative copy both exit 0 with `problems: 0` and the same fenced blocks (8 text, 32 yaml, 2 ts, 18 json, 3 markdown); the inserted text has no fenced block. `node scripts/extract-schemas.mjs --check`: 13 schemas, clean (no schema file is touched, so `corepack pnpm schemas:check` is unaffected).
- **P2 word scan.** The script's English list: **0 hits**. The widened scan: **1 hit, the requirement keyword MUST** (one sentence).
- Not run, because the round is not applied: the SPEC-reading test files and `parity.test.ts` (see R-5c2), and the "0 lines differ" run with `R-3a5` in `APPLIED`.

### Authorisation

The owner answered "Authorise R-3a5 and the two test updates (Recommended)" on 2026-11-30, in chat; the orchestrator received it directly and relayed it to this drafter in a message (quoted in the status paragraph above). The words that name it for the log: "Round R-3a5 of docs/handoffs/mm-spec-proposal.md: E3, applied exactly as drafted, with the two test updates of mesoamerican.test.ts (line 216 and the check at lines 331 to 341)." **Not applied by this drafter.** The orchestrator applies it from the copy the script builds, adds `R-3a5` to the script's default `APPLIED` list and logs it in `spec-edit-log.md`. Two things need the owner: the third pinned key list (`mesoamerican-web-contract.test.ts` line 91) and the stored-snapshot option.
