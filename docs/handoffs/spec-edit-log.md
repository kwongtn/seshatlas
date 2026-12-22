# SPEC.md edit log (2026-11-06)

Authorised by the owner for this one pass (SPEC.md only, by this agent only). The owner's original is commit `ebb9cee`; `git diff -- SPEC.md`
shows exactly what changed (51 hunks, +134 / -61 lines). Edits were made one at a time with targeted replacements, no formatter, no
search-and-replace tool. Nothing outside SPEC.md was changed except this log.

## Checks

| Check | Before the first edit | After the last edit |
|---|---|---|
| `python3 validate_spec_blocks.py SPEC.md` | The system Python lacks pyyaml, so it exits 3 ("missing dependency"). In a throw-away venv (pyyaml, jsonschema 4.25, referencing 0.36) in the scratchpad: exit 0, `problems: 0` | Same venv: exit 0, `problems: 0`; the same 28 YAML and 15 JSON blocks and the same typed documents validated |
| `node scripts/extract-schemas.mjs --check` (`pnpm schemas:check`, part of `pnpm check`) | clean | **stale: `schemas/reading.v1.json`**, on purpose, see "Follow-ups" |
| Tests that read SPEC.md (`appendix-b.test.ts`, `spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`) | not run | 3 files, 42 tests pass |
| Cross-references | | every `§N.M` in the file resolves to a heading; every table row has its column count |

## Edits

Line ranges are in the edited file.

| SPEC lines | What changed | Why / source |
|---|---|---|
| 5-6 | Status "Draft 0.3.0 - 2026-11-06"; new revision entry listing what this pass records | Judgement call: a dated, versioned record of the pass. Rename or drop if you prefer |
| 9 | Name row: "await confirmation in Q1" becomes "The owner confirmed these names on 2026-11-05" | Task item 2 (Q1); OPEN-QUESTIONS G-7 |
| 68 | P9 gains one sentence: personal annotations are a further private layer and never edit the base | OPEN-QUESTIONS M6-2; ADR-0043 |
| 90 | Scope list: multi-user "preferred from day one, planned as MU"; chart images and beginner mode; what is already built | Q7; ADR/IMPLEMENTATION milestones |
| 113-116 | Glossary: Method pack, Chart-data pack, School, Personal annotation | ADR-0045, 0052, 0043 |
| 164 | i18n-string row points to Q3 and to 14.5 | Q3 answer; ADR-0020 |
| 188, 197 | `method_pack` field on Reading (5.3); listed as a non-core field | M6-1; ADR-0045 |
| 328, 331-332 | ExportRecord gains `chart_ref?`; new PersonalAnnotation record; Settings row lists card language, redaction options, `method_packs`, `charts`, MCP switch | ADR-0050, 0043, 0020, 0031, 0045, 0047, 0029; M6-2, M6-3 |
| 500-501 | New "Personal annotations" paragraph in 6.4 (name/note/review flag, precedence, privacy, keyed by pack id) | M6-2; ADR-0043 |
| 556-559 | 6.6: several method packs per adapter, the person picks the active one, `readings.method_pack` records `id@version`, fallback rules; chart-data packs introduced | Q "method packs: yes definitely"; ADR-0045; task item 4 |
| 642, 657 | Example RWS deck: licence `CC0-1.0 AND MIT`; zh-CN Page is 侍从 (was 侍者) | AGENT-RULES decisions 3 and 1 (owner, 2026-11-01); matches `packages/packs/decks/rws-1909/deck.yaml` |
| 1661, 1731, 1981 | Horseshoe-7 and cross-6: "unconfirmed" / "placeholder" / "MUST be confirmed" removed; 7.10 item 6 no longer asks for `needs_owner_review: true` (the optional schema field stays) | S-1; ADR-0053 |
| 2032 | 8.6 Pending queue: accepting asks for a confirmation | AGENT-RULES decision 15 |
| 2048-2050 | 9: charts are read as of today and recomputed on change; people who are not clients get an "in exports" choice; alias suggestions on creating a person | ADR-0047 (2, 3); decisions 9 and 6 (ADR-0024) |
| 2111 | 10.1 `## Charts` section: only where the chart gate allows | ADR-0049 |
| 2158-2159 | 10.3: chart variables (`ziwei.*`, `bazi.*`, `western.*`, `.footer`, missing reasons); personal prompt pack as built (created on first save, opaque ids, versions, read-only built-ins, method starting template) | ADR-0047 (7), ADR-0041 |
| 2171 | 10.5 pseudonymize row: case-insensitive, except aliases of 2-3 capitals; primary names never case-sensitive | Decision 20; ADR-0034 |
| 2176-2179 | 10.5: "People the reading does not link" (redacted in owner exports by default, Settings toggle, always on for MCP); "Charts leave through one gate" (none or keep_birth_data and not month-coarsened; strip never; houses and angles also need keep_locations; copy is a recorded export) | Decision 13, ADR-0031; ADR-0049, 0050, 0056; task item 4 |
| 2188 | 11.1: MCP off by default (404 when off; env var is an override and locks the switch) | Decision 11; ADR-0029 (deviation from the old 14.8 default `true`) |
| 2190-2194 | 11.1: loopback any port; CIMD and DPoP later (M10); scopes by step (default `context:read`, 403 insufficient_scope, permission request, grant more); powerful permissions never pre-ticked and asked twice; provenance on consent (coarse network only); per-client defaults now none for write | Decisions 12, 14, 17, 18, 19; ADR-0030, 0035, 0053 |
| 2202-2203 | 11.2: risk levels; `readings:write` and `followups:write` not grantable in v1 | ADR-0030 (2) |
| 2216-2217 | 11.3: `get_astro_context` is the sky only; `get_entity_chart` is gated and returns tables | ADR-0047 (8), ADR-0049, ADR-0056 |
| 2429-2432 | 12.4: Swiss Ephemeris under its AGPL option, fallback to astronomy-engine shown not hidden; sidereal refused without Swiss; house systems, ayanamsas, node, Lilith, extra bodies, orb presets, minor aspects, angles; years 1000-3000; natal house in transits | S-4; ADR-0051; M6-5 |
| 2437 | 12.5: ziwei options as built (year/horoscope divide, age divide, late-zi, school, `gender_other_as`, `language: auto`) | ADR-0046, 0047 (4), 0054; M6-3 |
| 2449 | 12.5 last bullet: schools and replaceable tables; snapshot records school and pack | ADR-0052 |
| 2453 | 12.6: 八字 conventions and options (jie boundary, yun method, true solar time, nayin, twelve stages, school) | ADR-0046, 0052 |
| 2466-2478 | New 12.8 Chart choices, schools and chart-data packs (precedence, shipped schools, YAML files, merge rules, hostile-input checks, recording, ephemeris data files, supported dates, error codes, privacy) | Decision 25; ADR-0052, 0051, 0054; docs/CHART-DATA-PACKS.md; M6-5 |
| 2506 | 14.1 Database row: optional PostgreSQL is M11, parked | Decision 24; docs/ideas/m11-postgres.md |
| 2517 | 14.1 Packaging row: any container platform, one instance, local volume, `deploy/` contents | Q6; docs/DEPLOY.md |
| 2526 | 14.1 Libraries row for houses: `sweph`, AGPL option, isolated, fallback, never before 2.10.1 | S-4; ADR-0051; docs/LICENSING.md |
| 2533 | 14.2: tables added while building (`user_annotations`, `user_prompts`, `permission_requests`, `client_scope_usage`), the MCP switch, settings groups, `method_pack`, `chart_ref` | ADR-0043, 0041, 0030, 0029, 0045, 0050 |
| 2539 | 14.2 Backups: Settings shows whether backups are encrypted, no nagging | Decision 16 |
| 2548-2549, 2564 | 14.3 mirror: `settings.yaml` and `records.yaml` in the tree; `method_pack` in front matter; personal annotations, personal prompts and chart settings in `settings.yaml`; carried chart snapshots are recomputed and compared | M6-2 (the proposal said "section 9"; the mirror is 14.3); ADR-0009, 0043, 0041, 0049 (6) |
| 2572 | 14.4 MCP bullet: off until switched on | Decision 11 |
| 2577 | 14.5: `zh-TW` is a UI language (was "prepared"); negotiation; Simplified pack text converted for display, never stored; content language follows the interface language | M6-4; ADR-0044, ADR-0020 (decision 4) |
| 2600-2601 | 14.7 layout: `kubernetes/`, `LICENSE` | docs/DEPLOY.md; docs/LICENSING.md |
| 2618-2621 | 14.8 config: `SESHATLAS_MCP_ENABLED` default unset (off), new `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT`, `SESHATLAS_SOURCE_URL`; `SESHATLAS_PROVIDERS` note | Decisions 11, 17; ADR-0029, 0035, 0046; docs/LICENSING.md |
| 2624-2636 | New 14.9 Licence and source offer (AGPL-3.0-only, `LICENSE`, `GET /LICENSE`, `GET /api/about`, `SESHATLAS_SOURCE_URL`, credits, dependency check) | Q13; decision 25; docs/LICENSING.md; ADR-0054 (12), 0056 |
| 2646, 2649 | 15: redaction test bullet extended; new Charts test bullet | Decision 20; ADR-0046, 0051, 0052, 0049 |
| 2688-2698 | 16: M5 and M6 marked built; new M6.1 row; MU row; M7 Chart images and M8 Beginner mode (your wording); old M7 is M9 and old M8 is M10 (multi-user moved out, CIMD and DPoP added); M11 Optional PostgreSQL; a note under the table on the renumbering and on manual acceptance still open | Task item 5; IMPLEMENTATION section 1; decisions 14, 24 |
| 2704-2719 | 17: answers recorded beside questions 1-7, 9, 12, 13 (question text kept); 8, 10, 11, 14 marked open ("the owner will answer later"); one-line intro | Task item 2; S-2, S-4; OPEN-QUESTIONS G-5..G-16 |
| 3274-3277 | A.7 `reading.v1.json`: optional `method_pack` (same pattern as `deck_ref`) | M6-1; `packages/core/src/domain/reading-file.ts` line 57 shows the code writes it |
| 3391 | A.9 prose: chart-data pack files carry their own schema ids and are checked in code | ADR-0052 (7); packs/methods/*/ files |
| 3737-3739 | Appendix D: 亮度, 藏干/纳音/十二长生, 派别 | ADR-0052 |

Milestone numbers: `grep -nE '\bM(7|8|9|10|11)\b'` finds only the new table rows and the places I wrote them (lines 6, 90, 2190, 2506, 2691-2698).
Old M7 became M9 and old M8 became M10 in the table; there were no other references to those numbers in the file.

## Not applied

| What | Why I left it alone |
|---|---|
| Reader `anonymous` in Appendix A.7 and 5.3 (ADR-0024: a purge writes `reader: { type: anonymous, label }`) | ADR-0024 itself leaves it to you ("if the owner wants strict conformance"), and `parity.test.ts` pins the difference on purpose. The change would be: add `"anonymous"` to `reader.type` and a `"label": {"type": "string"}` property in A.7, and the same in the `reader` row of 5.3; then the "Zod is looser" test must be rewritten |
| Purge replacement and `@Name` scrub (decisions 7 and 8) in section 9 | Same reader issue; I did not describe a behaviour the schema forbids. Only decisions 6 and 9 (aliases, "in exports") went in |
| Agent defaults that are not owner decisions: decision 23 (a returning app keeps a powerful permission ticked; upgrade widens loopback clients) and "ask the second time only for permissions the app does not hold yet" | "Default in force, not objected" is not your decision. 11.1 states the rule you gave (never pre-ticked, asked twice) without these refinements |
| Joke permissions ("Cook your lunch") and the "Not a joke. Really." mark | UI only, never scopes (ADR-0030 7, ADR-0053 1). They do not belong in a contract |
| J5 (MCP read tools past about 1,000 people), decision 21 | A review finding scheduled for hardening, not specified behaviour |
| ADR-0043 "what the owner may add later": `name`/`description` in the overlay schema, `annotations:*` scopes, a bundle toggle for annotation notes | Not built, not decided. 6.4 says there is no bundle toggle, which is the default in force |
| 11.4 resource `seshatlas://decks/{id}` carries manifest and cards, not every resolved meaning (ADR-0022, security-review) | An implementer's shortcut, not an owner decision; the SPEC stays the contract |
| Recommendation rows replaced through ADRs (for example Tailwind in 14.1 against ADR-0010 on scoped CSS, and "schemas generated from Zod" in 14.7 against ADR-0002) | §0 already lets an ADR replace a Recommendation. I did not read ADR-0010 closely and did not want to guess |
| M6-6, M6-7, M6-8, M6-9, M6-11, M6-12 as decisions | Open in OPEN-QUESTIONS. 10.5 and 12.4 state the behaviour as built (see Questions); no wording changes for M6-9 (亮度 and 十神 labels are already in 12.5 and 12.6), M6-11 (zh wording is not SPEC text), M6-12 |
| S-3 (README licence section) | README is not part of this authorisation; `git status` shows another agent already modified it |
| Marking M0 to M4 "built" row by row | Your instruction named M5 and M6; the note under the table says M0 to M6.1 are built and that the manual acceptance of M4 (hosted clients) is still open |
| "v2" in the headings of 12.4 to 12.6 and 13 | They are roadmap tiers (3.2), not version numbers; left as they were |
| Other files that still use the old numbering | `docs/AGENT-RULES.md` decisions 14, 21, 24 ("M8", "M9"), `apps/server/README.md` line 56 ("M7" for `SESHATLAS_FIELD_KEY`), `docs/ideas/m9-postgres.md` references. Not mine to edit |

## Follow-ups for others

1. Run `corepack pnpm schemas:sync` (it writes `schemas/reading.v1.json` from Appendix A.7). Until then `pnpm check` fails at its first step (`schemas:check`). The only difference is the new optional `method_pack`. I did not run it because only SPEC.md was authorised.
2. After the sync, the comment on `method_pack` in `packages/core/src/domain/reading-file.ts` ("Not in SPEC Appendix A") is out of date.
3. A.9 says each adapter publishes a JSON Schema under `schemas/method-data/<adapter>.v1.json`; no such folder exists. This was already so before this pass.

## Questions for the owner

1. Q8 (紫微 conventions): your brief says it stays open, OPEN-QUESTIONS M6-1 says answered by "implement the famous conventions". I kept it open and pointed to the schools (12.5, 12.8). Which is right?
2. Q3 "good" against decision 4 (content language follows the interface language, the stored `zh-CN, zh-TW, en` chain is no longer read). 14.5 and Q3 now say both. Is that what you meant?
3. AGPL-3.0: keep `AGPL-3.0-only`, or "or later"? (14.9 says "only until the owner says or later".)
4. Charts under `coarsen_dates: month` are withheld (ADR-0049, M6-6, default in force). Written into 10.5. Keep, or show the natal chart only?
5. Western years 1000 to 3000 (M6-7) are written into 12.4 and 12.8. Enough?
6. Mirror import trusts carried reading snapshots (lunar, moon, transits) (M6-8). 14.3 only says entity chart snapshots are recomputed. Recompute reading snapshots too, later?
7. Reader `anonymous` after a purge (see Not applied): make Appendix A allow it, or keep the file stricter than the code?
8. Annotation notes: opt-in bundle toggle, and should hexagram wording follow to a second I Ching pack (M6-12)? 6.4 says no and no.
9. Version label "Draft 0.3.0" and the revision text: keep, rename, or drop?
10. MU needs an acceptance line; I wrote "to be set with the owner" and quoted the plan's cross-user test. Also confirm MU sits before M9 in the table.
11. Is `needs_owner_review` still wanted in the spread schema now that both spreads are confirmed? I kept it.

## Round 2, 2026-11-06

A second authorised pass, after the owner's decisions of the same day (`docs/AGENT-RULES.md` decision 27). Targeted edits only, one at a
time, no formatter and no search-and-replace tool; `git diff 3c314b2 -- SPEC.md` shows exactly this round (11 hunks, 10 lines added, 10
removed). Line numbers are after the edit. No Appendix A schema text changed.

| Line | What changed | Why |
|---|---|---|
| 6 | Revision text: one added sentence (licence AGPL-3.0-or-later, MU after M9, M11 planned with a required, maintained SQLite-to-PostgreSQL migration path). | Decision 27 c, d, e. |
| 90 | v1.x / v2 list: "planned as milestone MU" now "MU after M9". | Decision 27 d. |
| 2506 | 14.1 Database row: M11 is planned (parked on 2026-11-05, planned again on 2026-11-06); SQLite stays the default; a safe, maintained migration path from SQLite to PostgreSQL is a standing requirement. No PostgreSQL feature is described. | Decision 27 e. |
| 2626 | 14.9: "AGPL-3.0 or later" (either version 3 or any later version); SPDX `AGPL-3.0-or-later`; `"license"` field value. The earlier `AGPL-3.0-only` is mentioned once, as history. | Decision 27 c; ADR-0059; `apps/server/src/about.ts`. |
| 2632 | 14.9: OCI label `org.opencontainers.image.licenses=AGPL-3.0-or-later`. | `deploy/Dockerfile` line 41 now says so. |
| 2690-2696 | 16 table: MU row moved after M9 (was before M7) and reworded ("comes after M9"; M9's tables and routes carry `user_id` scoping from the start, the hooks of 13); M11 row: planned, not built, required and maintained migration pathway, a CI guard keeps it working, acceptance "to be set with the owner". Row order is now M7, M8, M9, MU, M10, M11. | Decision 27 d, e. |
| 2698 | Numbering note: one added sentence (MU put after M9; M7 and M8 defaults accepted, not started; M11 planned again). | Decision 27 b, d, e. |
| 2712 | 17 Q7: "(2026-11-06: scheduled after M9.)" added beside the owner's answer; his words kept. | Decision 27 d. |
| 2718 | 17 Q13: the 2026-11-05 answer kept; added that on 2026-11-06 the owner added "or later" (`AGPL-3.0-or-later`). Replaces "written `AGPL-3.0-only` until the owner says or later". | Decision 27 c. |

Checks: `validate_spec_blocks.py` in the throw-away venv: `problems: 0` before and after (same 28 YAML and 15 JSON blocks, same typed
documents). `node scripts/extract-schemas.mjs --check`: clean before and after, so `schemas:sync` was not needed.

Not applied: M7 and M8 rows in 16 keep their text (the owner's accepted defaults are recorded in the numbering note and in the plan
documents); the decisions of 27 f (bundled ephemeris data, consent line, chart language, About disclaimer) are product details recorded in
AGENT-RULES and are not SPEC contract text yet. Line 2475 (12.8) still says the Swiss data files are "optional" and live in
`<data dir>/ephemeris/`; decision 27 f bundles them in the server, so that sentence will be outdated once the code lands. It was outside
the authorised list and is untouched.

Questions for the owner (round 2): (1) the M11 acceptance cell says "to be set with the owner"; give it one measurable line (for example
"a SQLite database round-trips through PostgreSQL with every verification row green") once the design is accepted. (2) Should 12.8 (line 2475)
say that the Swiss Ephemeris data files are bundled with the server, with a link for more years and no download at runtime?

## Round 3, 2026-11-06

A third authorised pass, after the owner's fourth message of the same day (`docs/AGENT-RULES.md` decision 28): exactly four points, targeted
Edit-tool edits, no formatter. `git diff -- SPEC.md` of the round-3 commit shows them (+19 / -9 lines). Line numbers are after the edit.

| Line | What changed | Why |
|---|---|---|
| 268 | 5.9 `birth` row: `reliability?` added to the field list, with a note (grades `AA`, `A`, `B`, `C`, `DD`, `X`, `XX`; a rectified time is `C`). | Point 4; MRE plan sections 2, 5 and 13 (question 4) |
| 520 | 6.6: one sentence saying a planned adapter `rectification` exists (input kind `questionnaire`), not built yet. | Point 2 |
| 529, 542 | 6.6: the `input_kind` comment and the `MethodAdapter.inputKind` union gain `questionnaire`. | Point 2; mirrors how `cast`, `chart` and `freeform` are listed |
| 560 | 6.6: new paragraph "Rectification packs" (`questions.yaml`, optional `techniques.yaml` and `schools.yaml` in `data`; several per adapter, the person chooses; loader checks data in code; P2: rule shown only as "rule held"). | Point 2; MRE plan section 7 |
| 2563-2564, 2568 | 14.3: `cases/` in the layout tree (one file per case); one paragraph: front matter plus answers, answers are the only stored truth, candidates recomputed on import, round-trips like the other files. | Point 3; MRE plan sections 1 and 6.8 |
| 2697-2698 | 16 table: new rows M8.5 Learners' section and MRE Reverse engineer, after M8, with the owner's answers applied (sandbox fictional by default, real person opt-in, 流分/流秒 off by default and labelled, live "now", no saved scenes, optional lessons in M8's guide kind; MRE: any input, hard facts first, windows never a point, location input only, Web Worker else server, warning and estimate first, explicit adopt with optional reliability). MRE row says it can start after M6.1 and that its place relative to M9 is the owner's to set. Acceptance cells as asked. | Point 1; M8.5 plan section 15; MRE plan sections 6, 7, 11 |
| 2704 | Numbering note: one sentence (M8.5 and MRE added on 2026-11-06; neither is started). | Point 1 |
| 3388 | A.9 `method.v1.json`: `input_kind` enum gains `questionnaire`. `adapter` is an open pattern (`^[a-z][a-z0-9-]*$`), so `rectification` needed no schema change. | Point 2 |
| 3397 | A.9 prose: one sentence (rectification pack data files are checked in code; only `input_kind` changed in the schema). | Point 2 |
| 3449-3452 | A.10 `entity.v1.json`: optional `reliability` on `birth`, enum `AA`, `A`, `B`, `C`, `DD`, `X`, `XX`, one `description` line that explains each value. The schema stays closed (`additionalProperties: false`); property only. | Point 4 |

Other files in the same commit: `schemas/method.v1.json` and `schemas/entity.v1.json` (`corepack pnpm schemas:sync`), `packages/core/src/packs/types.generated.ts`
and `validators.generated.ts` (`corepack pnpm --filter @seshatlas/core gen`; the `input_kind` union and the Ajv check), and one code line,
`packages/core/src/api/views/packs.ts` (the `MethodSummary.input_kind` Zod enum gains `questionnaire`; without it `apps/server/src/packs/views.ts`
no longer typechecks). `docs/AGENT-RULES.md` gets decision 28.

Checks: `python3 -I validate_spec_blocks.py SPEC.md` in the throw-away venv (pyyaml, jsonschema, referencing) in the scratchpad: `problems: 0` after the
edits (same 28 YAML and 15 JSON blocks, same typed documents; every existing example pack and fixture still validates). `node scripts/extract-schemas.mjs
--check`: stale for `schemas/method.v1.json` and `schemas/entity.v1.json` before the sync, "checked 10 schemas" after it; `gen-types.mjs --check` current
after `gen`. Typecheck clean: `@seshatlas/core`, `@seshatlas/server`, `@seshatlas/packs`, `@seshatlas/web` (svelte-check). Tests: `packages/core` whole
package (1853 pass; the only failures were timing ones under a machine load of about 50: the 100 ms deck-validation budget, a zip timeout and the 120 s
ziwei-data test, and all of them pass when re-run alone), `parity.test.ts`, `src/packs/*`, `appendix-b.test.ts`, `packages/mcp` `skill.test.ts`,
`packages/packs` (85), server `entities/birth`, `entities/entities`, `mirror/*` (43) and `packs/packs`. I did **not** run the full `corepack pnpm check`,
the web unit tests or the e2e suite. The Zod `EntityBirth` in `packages/core/src/domain/entity.ts` is `strictObject` and does NOT have `reliability` yet: no test
failed, so I left it; a person cannot carry the field until MRE.5 adds that one line (and mirror import of a file with it would be refused).

Not applied (outside the four points): a 14.8 config key for the compute toggle ("disable server-side compute"; the 16 row says only that a setting exists); a new
`guide` pack kind in section 6 and Appendix A (the M8.5 row only names "M8's guide pack kind", which is still not defined in SPEC); `relations.yaml` among the 八字 files
in 12.8; section 17 (no new open questions added); 12.1 (it holds the `ContextProvider` interface, not a table of adapters, so there was nothing to correct);
the `v1.x / v2` list in section 1; a JSON Schema for the case file (14.3 does not name a schema id); `methods/types.ts` (`inputKind` union in code) because the adapter is
not built.

Questions for the owner (round 3): (1) MRE order: the plan's question 12 default says "beside M7 for the engine, release before M9", while the brief for this round says the plan
recommends after M8.5; the table row says only that you set it. Which is it? (2) The `reliability` descriptions are my own words for `XX` ("date doubtful") and for the rest, because
Rodden definitions differ between sites (plan section 5); confirm or give the wording you want. (3) 14.3 names no schema id for a case file; add a `rectification-case` schema to Appendix A when MRE.0 starts?

## Round 4 (2026-11-08): the guide pack kind for M8

Authorised by the owner (answer "Apply all 15 edits", 2026-11-08). The text is `docs/handoffs/m8-spec-guide-proposal.md`, edits E1 to E15, applied
to SPEC.md by copying the copy that the drafting agent had validated (no retyping): 11 lines changed, 428 added, nothing else touched. The header
`Revisions` line was NOT changed (the version and date are the owner's to set). `validate_spec_blocks.py` (not an owner file) got the 3-line change
from the proposal so that it validates the guide examples.

Checks: `validate_spec_blocks.py SPEC.md` in the scratchpad venv: `problems: 0`, with the guide, guide-terms and guide-background examples validated.
`corepack pnpm schemas:sync` wrote 13 schemas (the 10 existing ones byte-identical, three new: `guide.v1.json`, `guideterms.v1.json`,
`guidebackground.v1.json`); `schemas:check` clean. The guide validator in code, the generated types and `PACK_KINDS` come with M8.1.

## Round MM R-0 and R-3a (2026-11-25): the MM milestone, the per-system switch, the Mesoamerican provider

Authorised by the owner, by name, in answers given in the session of 2026-11-25: "Round R-0 of docs/handoffs/mm-spec-proposal.md (E1a, E1b, E1c, E8, E9a, E9b) ... applied exactly as drafted" (answer: Yes, as drafted);
the switch at `charts.<group>.enabled` and not at the plan's `methods.<id>.enabled` (answer: `charts.<group>.enabled`); "Round R-3a ... (E3, E4a, E4b) as drafted" with the status
file's recommended answers (Aztec alignment Caso, year-bearer set Ik', a 584286 row with the rows in `schemas.yaml`, dates 1582-10-15 to 2400-12-31, names only) (answer: Yes, as drafted);
and that this session may apply exactly those two rounds (answer: This session may apply them). Nothing else in SPEC.md, README.md or `schemas/` is authorised. The later rounds
R-3b, R-4a and R-4b are drafted in the same file and are NOT applied.

The text is `docs/handoffs/mm-spec-proposal.md`. It was applied by copying the copy that `docs/handoffs/mm-apply-rounds.py R-3a` builds from the current SPEC.md and README.md (no retyping):
SPEC.md 20 lines added and 5 changed (4171 to 4186 lines), README.md 1 line added. The header `Revisions` line was NOT changed (the version and date are the owner's to set).
The decision line of `docs/AGENT-RULES.md` was NOT added: that file holds another agent's uncommitted hunk.

| Edit | Where | What |
|---|---|---|
| R-0 E1a, E1b | SPEC section 16 | a row for MM after the MRE row; one sentence at the end of the numbering note |
| R-0 E1c | README, Roadmap | a bullet after the MRE bullet |
| R-0 E8 | SPEC 6.6 | the planned chart adapter ids |
| R-0 E9a, E9b | SPEC 5.13 and 12.8 | the per-system switch `charts.<group>.enabled`, off until switched on |
| R-3a E3 | SPEC section 12 | the Mesoamerican provider (12.9) |
| R-3a E4a, E4b | SPEC 12.8 | the pack files and schools of `mesoamerican-default`; `OPTION_INVALID` added to the error list |

Checks: `validate_spec_blocks.py SPEC.md` in the scratchpad venv: `problems: 0` on the real file; the P2 word scan of the inserted text: 0 hits; `corepack pnpm schemas:check`: clean (13 schemas,
no schema file touched); the three test files that read SPEC.md (`appendix-b.test.ts`, `spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`): 44 tests pass.

## Rounds R-3b, R-4a and R-4b without fixed stars (2026-11-25): the Hebrew date, the Western timing view, the extra Western blocks

Authorised by the owner, by name, in answers given in the session of 2026-11-25 (the same session that authorised R-0 and R-3a, which also allowed this session to apply exactly the rounds the owner names):
"Round R-3b of docs/handoffs/mm-spec-proposal.md (E3 and E4) as drafted" (answer: Yes, as drafted: `day_begins` midnight or sunset, the new code `SUNSET_UNAVAILABLE`, 1582-10-15 to 9999-12-31,
the angel dating as the pack's declared `quinaries` reading with the option defaulting to `none`, Agrippa's spellings, CC0-1.0); "Round R-4a (E3 and E4) as drafted" (answer: Yes, as drafted: the new codes
`TARGET_REQUIRED` and `RETURN_NOT_FOUND`, and the status file's recommended answers); and "Round R-4b ... as drafted, without fixed stars" (answer: As drafted, without fixed stars: edits **E3a and E4a only**;
**E3b and E4b (fixed stars) are NOT applied** and stay drafted). **Round R-3a2 (the `labels` key) is NOT authorised and NOT applied.** Nothing else in SPEC.md, README.md or `schemas/` is authorised.

The text is `docs/handoffs/mm-spec-proposal.md`. Applied by copying the copy that `docs/handoffs/mm-apply-rounds.py` builds from the current SPEC.md (`MM_ROUNDS_APPLIED=R-0,R-3a,R-3a2 SKIP=R-4b:E3b,R-4b:E4b`, up to R-4b), no retyping:
SPEC.md 41 lines added, none changed or removed (4186 to 4227 lines); README.md unchanged. The header `Revisions` line was NOT changed. The decision line of `docs/AGENT-RULES.md` was NOT added.

| Edit | Where | What |
|---|---|---|
| R-3b E3 | SPEC section 12 | the Hebrew date provider (12.10) |
| R-3b E4 | SPEC 12.8 | the pack files and schools of `hebrew-default` |
| R-4a E3 | SPEC section 12 | the Western timing view (12.11): an on-demand view, never stored, bundled, exported, copied or sent over MCP |
| R-4a E4 | SPEC 12.8 | the pack files (`rulerships.yaml`, `year-lengths.yaml` in the existing Western pack) |
| R-4b E3a | SPEC 12.4 | the extra natal blocks: lots, aspect patterns, declination parallels (options `lots`, `patterns`, `parallels`, off by default) |
| R-4b E4a | SPEC 12.8 | the pack files of the lots, patterns and parallels |

Checks: `validate_spec_blocks.py SPEC.md` (scratchpad venv): `problems: 0` on the real file; P2 word scan of the inserted text: 0 hits; `corepack pnpm schemas:check`: clean (no schema file touched); the three test files that read
SPEC.md (`appendix-b.test.ts`, `spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`): 44 tests pass; the copy contains no mention of fixed stars.

## Rounds R-3a2, R-3a3, R-3b2 and the fixed stars of R-4b, E3b and E4b (2026-11-26)

Authorised by the owner, by name, in answers given in the session of 2026-11-26 (AskUserQuestion): "Apply all three as drafted" for the question that named R-3a2 (the `labels` key of 12.9), R-3b2 (the `labels` key and the `place_withheld` shape of 12.10) and R-3a3 (the glyph-set display option and the "Glyphs" bullet of 12.9), and "Go ahead" for the question that named the fixed stars of R-4b (E3b and E4b: "you accept that the AGPL option you already allowed covers `sefstars.txt`, and you accept an optional star function on `EphemerisBackend`; I build E3b and E4b with positions and orbs only"). The same session allowed this session to apply exactly the rounds the owner names. Nothing else in SPEC.md, README.md or `schemas/` is authorised. In particular the sentence that the server ships `sefstars.txt` (12.8, "Ephemeris") and the 12.11 `labels` keys are NOT applied: they are drafted separately and wait for the owner.

The text is `docs/handoffs/mm-spec-proposal.md`. Applied by copying the copy that `docs/handoffs/mm-apply-rounds.py` builds from the current SPEC.md (`MM_ROUNDS_APPLIED=R-0,R-3a,R-3b,R-4a`, `SKIP=R-4b:E3a,R-4b:E4a`, up to R-4b), no retyping: SPEC.md 7 lines added and 3 removed (4226 to 4230 lines; the 3 removed lines are rewritten in place: two payload bullets, 12.9 and 12.10, and the 12.9 options sentence), README.md unchanged. The header `Revisions` line was NOT changed. The decision line of `docs/AGENT-RULES.md` was NOT added.

| Edit | Where | What |
|---|---|---|
| R-3a2 E3 | SPEC 12.9, "Payload" | the twelfth key `labels` |
| R-3a3 E3a, E3b | SPEC 12.9, "Options" and a new "Glyphs" bullet | the `glyph_set` display option and glyph sets |
| R-3b2 E3 | SPEC 12.10, "Payload" | the seventh key `labels` and the `place_withheld` shape |
| R-4b E3b | SPEC 12.4 | the fixed-star block: option `fixed_stars`, `star_set` (royal, behenian), the conjunction orb by magnitude class, the star fixtures |
| R-4b E4b | SPEC 12.8 | the pack file `fixed-stars.yaml` |

Checks: `validate_spec_blocks.py SPEC.md` (a throw-away venv in the scratchpad): `problems: 0`; P2 word scan of the inserted text: 0 hits; `corepack pnpm schemas:check`: clean (13 schemas, no schema file touched); the three test files that read SPEC.md (`appendix-b.test.ts`, `spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`): 44 tests pass.

## Rounds R-6 and R-5a (2026-11-26): Human Design (12.12) and the Vedic core (12.13); R-7 and R-3c authorised, applied later

Authorised by the owner, by name, in answers given in the session of 2026-11-26 (AskUserQuestion, option text as offered): "Round R-6 of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted" (answer: "Authorise R-6, all recommended"; ids and numbers only, the recommended answers to the 15 questions of `mm-6-status.md` section 11, including the type edge default and the wheel start 302.0); "Round R-5a of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted" (answer: "Authorise R-5a, all recommended"; the recommended answers to the 21 questions of `mm-5a-status.md` section 11, including both licence stops: ship the dignity/dasha tables and the day-part and choghadiya tables with their sources noted). The same answers also authorised "Rounds R-7 and R-3c of docs/handoffs/mm-spec-proposal.md applied exactly as drafted" ("Authorise both, all recommended") and chose where a typed target date is entered for a stored provider ("Panel for numerology, Settings for Feng Shui": the numerology personal year, month and day in a browser panel, the Feng Shui annual stars in a Settings field `charts.feng_shui.target`, empty until typed). **R-7 and R-3c are NOT applied in this step**: both edit Appendix A.10 (the entity schema, `additionalProperties: false`), so each is applied in the commit of its own build together with `corepack pnpm schemas:sync` and `schemas/entity.v1.json` (the authorisation of the owner names that regeneration). **R-4a2 and R-4b2 are NOT authorised and NOT applied** (the apply script was run with them marked as already applied, and the copy contains neither text). Nothing else in SPEC.md, README.md or `schemas/` is authorised.

The text is `docs/handoffs/mm-spec-proposal.md`. Applied by copying the copy that `docs/handoffs/mm-apply-rounds.py` builds from the current SPEC.md (`MM_ROUNDS_APPLIED=R-0,R-3a,R-3a2,R-3a3,R-3b,R-3b2,R-4a,R-4b,R-4a2,R-4b2`, up to R-5a), no retyping: SPEC.md 34 lines added, none changed or removed (4230 to 4264 lines); README.md and `schemas/` unchanged. The header `Revisions` line was NOT changed. The decision line of `docs/AGENT-RULES.md` was NOT added.

| Edit | Where | What |
|---|---|---|
| R-6 E3 | SPEC section 12 | the Human Design provider (12.12): ids and numbers only |
| R-6 E4 | SPEC 12.8 | the pack files of `human-design-default` |
| R-5a E3 | SPEC section 12 | the Vedic provider (12.13) |
| R-5a E4 | SPEC 12.8 | the pack files of `vedic-default` |

Checks: `validate_spec_blocks.py SPEC.md` (a throw-away venv in the scratchpad): `problems: 0`; P2 word scan of the inserted text: 0 hits; `corepack pnpm schemas:check`: clean (13 schemas, no schema file touched); the three test files that read SPEC.md: 44 tests pass.

## Rounds R-4a2 and R-4b2 (2026-11-26)

Authorised by the owner, by name, in the answer of 2026-11-26 after the pause ("R-4a2, R-4b2 is good to go"), as drafted in `docs/handoffs/mm-spec-proposal.md`: R-4a2 E3 (SPEC 12.11, the payload bullet: the two names `rulership_set` and `year_length` in the `labels` key the Western payload already has) and R-4b2 E5 (SPEC 12.8, the "Ephemeris" bullet: the server also ships the Swiss fixed-star file `sefstars.txt`, a file in `<data dir>/ephemeris/` replaces it, and its licence and credit). Applied by copying the copy that `docs/handoffs/mm-apply-rounds.py R-4b2` builds from the current SPEC.md, no retyping: SPEC.md 2 lines rewritten in place (4264 lines before and after); README.md and `schemas/` unchanged. R-7 and R-3c (authorised the same day) are still applied only with their builds (Appendix A.10). The header `Revisions` line was NOT changed.

Checks: `validate_spec_blocks.py SPEC.md`: `problems: 0`; P2 word scan of the inserted text: 0 hits; `corepack pnpm schemas:check`: clean; the three test files that read SPEC.md: 44 tests pass.

## Round R-7 (2026-11-26): Feng Shui (12.14) and the entity `property` (Appendix A.10)

Authorised by the owner, by name, in the answer of 2026-11-26 ("Authorise both, all recommended": "Rounds R-7 and R-3c of docs/handoffs/mm-spec-proposal.md applied exactly as drafted"; the target date of the annual stars is a Settings field `charts.feng_shui.target`, empty until typed), as drafted in `docs/handoffs/mm-spec-proposal.md`: E2 (the `requires` list gains `'property'`), E3 (the new section 12.14), E4 (the 12.8 pack-files bullet), E5a (the 5.9 row) and E5b (Appendix A.10: `property`). Applied by copying the copy that `docs/handoffs/mm-apply-rounds.py R-7` builds from the current SPEC.md, no retyping: SPEC.md 29 lines added and 1 changed (4264 to 4292 lines); README.md unchanged. **`corepack pnpm schemas:sync` was run in the same step** and wrote `schemas/entity.v1.json` (20 lines added: `property` with `facing_degrees` and `period`; no other schema file changed), as the owner's authorisation names. R-3c (authorised the same day) is applied with its own build. The header `Revisions` line was NOT changed.

Checks: `validate_spec_blocks.py SPEC.md`: `problems: 0`; P2 word scan of the inserted text: 0 hits; `corepack pnpm schemas:check`: clean; the three test files that read SPEC.md and `packages/core/src/domain/parity.test.ts` (entity schema against `Entity`): pass.

## Round R-3c (2026-11-26): numerology and gematria (12.15, 12.16), the entity `spellings` (Appendix A.10) and the name-derived egress rule (10.5)

Authorised by the owner, by name, in the answer of 2026-11-26 ("Authorise both, all recommended": "Rounds R-7 and R-3c of docs/handoffs/mm-spec-proposal.md applied exactly as drafted"; the personal year, month and day of the numerology are entered in a browser panel, nothing stored or sent), as drafted in `docs/handoffs/mm-spec-proposal.md`: E2 (`requires` gains `'spelling'`), E3a and E3b (the two sections), E4a and E4b (the 12.8 pack-files bullets), E5a and E5b (the 5.9 row and Appendix A.10 `spellings`), E6a, E6b and E6c (the 10.5 name-derived rule; **E6a also changes the matching of an existing Hebrew `name` term**, as the drafting said). Applied by copying the copy that `docs/handoffs/mm-apply-rounds.py R-3c` builds from the current SPEC.md, no retyping: SPEC.md 49 lines added and 3 changed (4292 to 4338 lines); README.md unchanged. **`corepack pnpm schemas:sync` was run in the same step** and wrote `schemas/entity.v1.json` (22 lines added: `spellings` with `latin` and `hebrew`; no other schema file changed), as the owner's authorisation names. The header `Revisions` line was NOT changed.

Checks: `validate_spec_blocks.py SPEC.md`: `problems: 0`; P2 word scan of the inserted text: 0 hits; `corepack pnpm schemas:check`: clean; the three test files that read SPEC.md and `packages/core/src/domain/parity.test.ts`: 140 tests pass.

## Rounds R-5b, R-5d and R-5c (2026-11-26): divisional charts and Ashtakavarga inside 12.13, and the KP provider 12.17

Authorised by the owner, by name, in answers given in the session of 2026-11-26 (AskUserQuestion, option text as offered): "Round R-5b of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted" (answer: "Authorise R-5b, all recommended": the 16 divisions, D5, D6, D8 and D11 held back, D60 counted from the natal sign, alternatives as options, no vargottama flag; licence stop answered: ship as facts with sources noted); "Round R-5d of docs/handoffs/mm-spec-proposal.md: E3a, E3b, E4, applied exactly as drafted" (answer: "Authorise R-5d, all recommended": the point tables and the rule-held lines both; the 64 lists shipped as facts with sources noted; the tradition's pattern names never shown; a rule that does not hold shows no line; reductions and pindas not built); "Round R-5c of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted" (answer: "Authorise R-5c, all recommended": ruling planets NOT built, Swiss mode 45 NOT added, true node by default, Placidus, sub-sub level an option). The same answers authorised the build of MM.5f (the North and South Indian pictures), which needs no SPEC edit, with its two stops answered: rename the two chart-style probes that a style family `vedic` flips, and widen `ChartRef.view`. Applied by copying the copy that `docs/handoffs/mm-apply-rounds.py R-5c` builds from the current SPEC.md, no retyping: SPEC.md 32 lines added, none changed or removed (4338 to 4370 lines); README.md and `schemas/` unchanged (no Appendix A edit). The header `Revisions` line was NOT changed.

| Edit | Where | What |
|---|---|---|
| R-5b E3, E4 | SPEC 12.13 and 12.8 | the divisional-chart block of `vedic` and its pack file |
| R-5d E3a, E3b, E4 | SPEC 12.13 and 12.8 | the Ashtakavarga point tables (E3a), the rule-held lines (E3b, strikable alone), their pack files |
| R-5c E3, E4 | SPEC 12.17 and 12.8 | the KP provider and its pack files |

Checks: `validate_spec_blocks.py SPEC.md`: `problems: 0`; P2 word scan of the inserted text: 0 hits; `corepack pnpm schemas:check`: clean; the three test files that read SPEC.md and the schema parity test: 161 tests pass.


## Round R-3a4 (2026-11-29): the Dreamspell count in the Mesoamerican payload (12.9) and its pack file (12.8)

Authorised by the owner, by name, in chat on 2026-11-29, in the exact words "Authorise R-3a4, named Dreamspell", the answer to the question "Authorise Round R-3a4 of the diagrams status 5.6: E3a, E3b, E3c, E4 to be drafted into mm-spec-proposal.md and applied" (the owner's other answers of that day, all as recommended, are the table at the top of `docs/handoffs/mm-diagrams-status.md`). The owner authorised edits E3a, E3b, E3c and E4 of that file's section 5.6. They are drafted into `docs/handoffs/mm-spec-proposal.md` as "Round R-3a4", and the writer's brief allowed tightenings that the arithmetic and the existing SPEC text demanded, each listed there under "What this draft changes from status 5.6". **The owner has not yet read that list**; some items go beyond a tightening (the two school names, the content of `labels`, the `not_in_pack` state, the loader refusals of `dreamspell.yaml`, the section heading), and the owner can strike any of them. Nothing else in SPEC.md, README.md or `schemas/` is authorised.

The text is `docs/handoffs/mm-spec-proposal.md`. Applied by copying the copy that `docs/handoffs/mm-apply-rounds.py R-3a4` builds from the current SPEC.md (`MM_ROUNDS_APPLIED` = every earlier round), no retyping: SPEC.md 5 lines changed in place and none added or removed (4370 lines before and after); README.md and `schemas/` unchanged. The script gained numbered replacement pairs (`Old 2`, `New 2`) for E3b, which changes two bullets. The header `Revisions` line was NOT changed. The decision line of `docs/AGENT-RULES.md` was NOT added (that file holds another agent's uncommitted hunk).

| Edit | Where | What |
|---|---|---|
| R-3a4 E3a | SPEC 12.9, "Payload" | `labels` is no longer the last key; the new last key `dreamspell` (kin, seal, tone, the four related kins, the conventions); the formula, the two typed states `leap_day` and `not_in_pack`, the schools `occult-same-tone` and `traditional-names` |
| R-3a4 E3b | SPEC 12.9, "Renderer" and "Egress" | a ninth Markdown section and prompt variable, headed "Dreamspell count (modern, 1990), not the traditional count"; one egress sentence |
| R-3a4 E3c | SPEC 12.9, "Mesoamerican fixtures" | the Dreamspell fixtures and what each rests on |
| R-3a4 E4 | SPEC 12.8, the Mesoamerican pack bullet | the optional `dreamspell.yaml`, the Guide table marked `draft`, the new schools |

**Arithmetic verified before drafting** (a throw-away script outside the repository: Python for the kin, and the repository's own `packages/core/src/providers/mesoamerican-calendar.ts` run with tsx for the traditional position `13 * (index - 1) + day` of `thirteenDayGroup`; 31 checks, all pass). Recomputed here:
- the formula kin = ((D + 33) mod 260) + 1, with D the Gregorian days from 26 July 1987 with every 29 February removed (negative before it), seal = ((kin - 1) mod 20) + 1, tone = ((kin - 1) mod 13) + 1, over every day from 1582-10-15 to 2400-12-31 (298,847 days, 199 of them 29 Februaries): every kin is in 1 to 260 and each day is one more than the day before (29 February skipped); the remainder must be taken as never negative (dates before 1987).
- 26 July 1987 = kin 34 (seal 14, tone 8); 2012-12-21 = kin 207 (seal 7, tone 12; n = 1,872,000, traditional position 160, 29 Februaries since the anchor c = 7, so 160 + 54 - 7); 2026-11-29 = kin 95 and 1992-10-24 = kin 129 (traditional positions 51 and 77); 2026-07-26 = kin 229.
- the 52-year closure: 18,980 = 73 x 260 = 52 x 365. 26 July 1987 to 26 July 2039 is 18,993 civil days of which 13 are 29 Februaries; the same calendar date 52 years later has D + 18,980 and the same kin for all 279,668 dates of the range that have a partner 52 years on (also across 2100, which is not a leap year: 1 March 2099 and 1 March 2151 are 18,992 civil days apart and both kin 207). **18,980 counts days of the count, not civil days**: the draft's "repeats after 18,980 days" was tightened for that reason, and the draft's "gives back the exact date within a 52-year cycle" was dropped (a kin falls on 73 dates in 52 years).
- the offset law of status 5.2 against the repository's traditional count, on every day of the range (298,648 dates: every day of the range except the 199 29 Februaries): (kin - position) mod 260 = 54 - c at correlation 584283, 56 - c at 584285 and 57 - c at 584286, with c the signed count of 29 Februaries since 26 July 1987. So the Dreamspell kin does not depend on the correlation, and the text says so.
- the Occult of kin sum 261: for all 260 kins, 261 minus the kin has seal 21 minus the seal and tone 14 minus the tone, so "the kin that adds to 261" and "that seal with the other tone" are the same statement.

**Rests on sources, not re-fetched here** (carried from status 5.2 and 5.3 and labelled in the SPEC text): 26 July 1987 = kin 34 is the anchor, an input of the formula and not a test of it; 2026-07-26 = 229 agrees with the Foundation for the Law of Time's banner year and is the one independent published check; 2012-12-21 = 207 is printed by one site and two search snippets (secondary; no primary text of the count was found); **2026-11-29 = 95 and 1992-10-24 = 129 rest on one site (one-source)** and are not in the SPEC text; the Guide table rests on one README with two point checks; the Analog sum 19 (three sources, against one site for 21), the Occult flip (three sources and one worked example, against two) and "29 February has no kin" (four sources, against one site) are conventions with disagreeing sources, which the schools make visible. The name "Dreamspell": no trademark record found, TSDR, TMview and WIPO not queried; the owner's answer asks for that search before release.

Checks: `validate_spec_blocks.py SPEC.md` (the scratchpad venv): `problems: 0` on the real file; P2 word scan of the inserted text: 0 hits; `node scripts/extract-schemas.mjs --check`: clean before and after (13 schemas). **No schema sync was needed:** Appendix A describes the pack manifest (`method.v1.json`, whose `data` is a plain list of file names), the entity and the other documents, not the Mesoamerican payload or its pack files, and `schemas/` has no mention of `mesoamerican`. The test files that read SPEC.md (`packages/core/src/bundle/appendix-b.test.ts`, `packages/core/src/packs/spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`) and the schema parity test `packages/core/src/domain/parity.test.ts`: 161 tests pass. `scripts/extract-schemas.mjs` is the only other file that names SPEC.md.

## Round R-CD1 (2026-11-30): diagram packs, the adapters (6.6), the pack bullet (12.8), a new section 12.18, the `chart_ref` field list (5.13) and one gate sentence (10.5)

**Authorisation, and how much it says.** On 2026-11-30 the orchestrator reported the full e2e result and asked the owner, in chat: "Round R-CD1. Do you authorise it by name? The proposed text is in docs/adr/0134-cp-diagram-packs.md.", together with three other decisions in the same message. The owner replied, verbatim: "Yes I authorize all works". **The question named R-CD1, and the reply is a blanket yes to the whole message: it names no round and no edit.** The orchestrator's brief to the SPEC writer lists what it takes that to authorise: **6.6** (`chart-style` and `chart-diagram` join the adapter list), **12.8** (one bullet beside the chart-data packs), a **new 12.18** (diagram packs), **5.13** (the `ExportRecord.chart_ref` field list) and **10.5** (one sentence). **Not authorised and not done:** A.15 (no schema), any mirror or `share_pack` text (a separate round, R-CD2, which was not authorised at that time), anything in README.md or `schemas/`. The header `Revisions` line of SPEC.md was NOT changed. The decision line of `docs/AGENT-RULES.md` was NOT added (that file holds another agent's uncommitted hunk).

The text is `docs/handoffs/mm-spec-proposal.md`, "Round R-CD1" (E1 to E5, "What this draft changes from ADR-0134's proposed round", the checks against the code). Applied by copying the copy that `docs/handoffs/mm-apply-rounds.py R-CD1` builds from the current SPEC.md (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set to a scratchpad directory and the scratchpad venv with pyyaml and jsonschema; `MM_ROUNDS_APPLIED` = every earlier round), no retyping: SPEC.md 18 lines added and 3 changed in place (4370 to 4388 lines); README.md and `schemas/` unchanged. The script gained `'R-CD1'` at the end of `ORDER`, five rows in `SPEC` and `R-CD1` in its default `APPLIED` list.

| Edit | Where | What |
|---|---|---|
| R-CD1 E1 | SPEC 6.6 | the adapters `chart-style` and `chart-diagram` (data for the chart pictures, `input_kind: chart`) |
| R-CD1 E2 | SPEC 12.8 | one bullet: a diagram pack, its files, what its template has no field for, credits |
| R-CD1 E3 | SPEC 12, after 12.17 | the new section 12.18: format and grammar release 1, closed lists (6 node types, 25 layers, 22 roles, 25 tones), the 23 functions, the typing rule, the limits, the art budget, the credits and the footer line, `reads` and `reads_place`, the kind id, the export refusal `DIAGRAM_PACK_UNKNOWN`, the record, the import review and the importer's responsibility |
| R-CD1 E4 | SPEC 5.13 | the eleven fields of `chart_ref` (four required, seven optional) |
| R-CD1 E5 | SPEC 10.5 | one sentence: a diagram pack's picture takes the chart gate, and the place gate when the pack declares `reads_place` |

**How the text is held to "true of the code, or a requirement".** At drafting time the diagram pack engine of phase 2 was built and committed, and the export route branch, the saved-file footer, the record, the import review and the picker were not. The text of 12.18 states what is built in the present tense and states each of the other things with MUST, and carries no "planned" or "not built" sentence; the proposal has a table of which bullet is which. **The writer re-read the numbers against the code and not the ADR:** `ChartRef` has **eleven** fields (the ADR and chart-plugins.md say ten); a few claims were narrowed or dropped (the pack reader refuses SVG but not raster images in general; the outlined set holds some accented letters; a pack is also installed at boot, by the mirror import and by `seshatctl`, not only by an administrator's import).

**For the owner (not done, not authorised):** SPEC 6.6 still says `rectification` and the eight MM chart adapters (`mesoamerican`, `hebrew`, `human-design`, `vedic`, `kp`, `numerology`, `gematria`, `feng-shui`) are "planned and not built yet" although all nine are in the code's `BUILTIN_ADAPTERS`; the 5.13 Settings row lists neither `chart_styles` nor `chart_diagrams`; the 5.13 ExportRecord row omits `reading_revision` and `prompt_ref`. The group name `chart_diagrams` in 12.18 is ADR-0134's and is the name that the phase-3 core writer's uncommitted hunk of `packages/core/src/domain/settings.ts` uses; if that name changes, 12.18 changes with it.

Checks: `validate_spec_blocks.py SPEC.md` (the scratchpad venv): `problems: 0`; P2 word scan of the inserted text: 0 hits of the script's list (the widened scan has 21 hits, all the keyword MUST, one "must lie", and "legal advice" in a disclaimer, each explained in the proposal); `corepack pnpm schemas:check`: clean (13 schemas, no schema file touched); the three test files that read SPEC.md (`packages/core/src/bundle/appendix-b.test.ts`, `packages/core/src/packs/spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`) and `packages/core/src/domain/parity.test.ts`: 161 tests pass; `mm-apply-rounds.py` run again after the application finds nothing to apply (0 lines differ).

## Round R-CD2 (2026-11-30): the mirror leaves out the files of a deck or a diagram pack that is not shared (6.1, 6.9, 12.18, 14.2, 14.3): APPLIED by the coordinator the same day (see below)

**Status: drafted and validated on a copy; the real SPEC.md was NOT changed for this round.** The authorisation reached the SPEC writer only as a relayed message, and the writer holds the application until the coordinator or the owner confirms it.

**Authorisation, as relayed.** A message from the coordinator to the SPEC writer (2026-11-30, while R-CD1 was being applied) says the owner answered in chat (AskUserQuestion, option text verbatim) **"Authorise R-CD2, packs and decks (Recommended)"** to the question "Round R-CD2 (not yet authorised by name): the mirror rule of your licence flow. It would make the mirror export skip the files of any diagram pack that says `share_pack: false` or carries a personal-use credit, leaving a stub that lists the credits (the backup still keeps them). It would also make the existing deck rule real: SPEC 6.1/6.9 already say export refuses when `share_pack` is false, but the code only reads it. Effect on an existing install: a deck imported with `share_pack: false` would stop being copied into the mirror. Authorise R-CD2 by name?", and **"No schema (Recommended)"** to "Optional A.15 ... Add it?" (so A.15 stays out). **The writer saw the coordinator's message, not the owner's reply.** A first attempt to record the round in the proposal as already authorised and applied was refused by the permission layer; the text now says what is true: drafted, relayed, not applied.

The text is `docs/handoffs/mm-spec-proposal.md`, "Round R-CD2": E1 (6.1 Export bullet), E2 (6.9, one sentence), E3 (12.18, a Sharing bullet), E4 (14.2, the backup keeps every pack), E5 (14.3, the paragraph "Packs that are not shared"). Built on a copy by `docs/handoffs/mm-apply-rounds.py R-CD2` (the script has `'R-CD2'` in `ORDER` and five rows in `SPEC`; it is **not** in the default `APPLIED` list): SPEC.md would gain 3 lines and change 3 (4388 to 4391); README.md and `schemas/` unchanged; `validate_spec_blocks.py` on the copy `problems: 0`; the script's P2 list 0 hits. To apply it, run the script as for R-CD1 (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set, default `APPLIED`), copy `<work>/cum-rcd2/SPEC.md` over SPEC.md without retyping, add `R-CD2` to the default `APPLIED` list, then run the checks of R-CD1 (validator, `corepack pnpm schemas:check`, the three test files that read SPEC.md and `parity.test.ts`) and the script again (0 lines differ). The header `Revisions` line is not touched; the decision line of `docs/AGENT-RULES.md` is not added.

**Contradictions found in SPEC (reported, not edited):** P5 ("a mirror MUST be sufficient to rebuild the database from scratch"), the Glossary row "Mirror" ("export of the whole database") and the test line "Mirror: export → wipe → import → identical bundle hashes" are false of a database that holds a pack that is not shared; 6.9 has no export sentence (only 6.1 does) and the `seshatctl pack export` of 6.1 does not exist (the command line has `pack validate` only); 6.1 gives every pack kind `export_policy.share_pack` while this round, as the question says, covers decks and diagram packs only (an overlay, spread, prompt, guide or other method pack with `share_pack: false` is still copied); and `IndexFile` in `mirror/import.ts` is a non-strict `z.object`, so a build from before the round drops `shared: false` and stops at the stub folder. The proposal has the one-line amendments for P5, the Glossary and the test line, as text only.

**What the later code writer must change** (the functions found, all outside this writer's paths):
- `apps/server/src/mirror/export.ts` `renderMirror`, the loop over `app.packs.all()` (lines 429 to 441): for a pack that is not shared, do not add its folder to `copies`; write `NOT-SHARED.yaml` into `files` under the pack's `path`, and add `shared: false` to the entry in `packList`. A pack is not shared when it is a deck with `manifest.export_policy.share_pack === false`, or a method pack with `adapter: chart-diagram` whose `share_pack` is false or whose parsed credits fail `diagramShareable` (`packages/core/src/chartviz/diagram-pack/credits.ts`). `counts.packs` stays the length of the list. `me/export.ts` `accountFiles` needs no change (it copies no pack).
- `apps/server/src/mirror/import.ts`: `IndexFile.packs[]` (line 92) gains `shared: z.boolean().optional()`; the install loop (lines 461 to 488) skips an entry with `shared === false` before `readPackDir` and before the checksum comparison; the result type (line 212) and its callers (the `seshatctl import mirror` output in `packages/cli/src/data.ts`, the mirror route in `apps/server/src/mirror/routes.ts`) report the packs that were not installed; the row update loop (line 910) must not select a stubbed entry.
- `apps/server/src/mirror/mirror.test.ts` and `import.test.ts`: a deck with `share_pack: false`, a diagram pack with a `personal` credit and one with `share_pack: false` (stub written, files absent, entry marked, import installs nothing and names them, the backup still holds the files); the existing round-trip test must stay green for an all-shared database. `backup/backup.ts` (line 117) needs no change.
- `apps/server/src/packs/views.ts` line 134 already reads `share_pack`; the Settings screen may show it. The mirror slice's ADR records the compatibility effect (an older importer cannot read a mirror that holds a stub) and the effect on an existing install that the owner named.

**R-CD2 applied (2026-11-30, by the coordinator).** The coordinator asked the owner directly (AskUserQuestion) and read the answer in the tool result: **"Authorise R-CD2, packs and decks (Recommended)"** to the R-CD2 question quoted above, and **"No schema (Recommended)"** to the A.15 question. The SPEC writer's hold (it had only a relayed message) was correct for it; the coordinator is the session that received the owner's answer. Applied by copying the copy that `docs/handoffs/mm-apply-rounds.py R-CD2` builds from the current SPEC.md (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` set to a scratchpad directory and the scratchpad venv; `MM_ROUNDS_APPLIED` = every earlier round including R-CD1), no retyping: SPEC.md 3 lines added and 3 changed in place (4389 to 4392 lines); README.md and `schemas/` unchanged; `R-CD2` added to the script's default `APPLIED` list. The header `Revisions` line was NOT changed. **The owner has not yet read the six items of "What this draft changes from the coordinator's description" (the `NOT-SHARED.yaml` name, `shared: false`, the importer reading the stub, the deck credit fields, the deck-and-diagram-pack-only scope, MUST in E3 and E5, the one sentence in 6.9); each is strikable.**

## Rounds R-5a2 and R-3b3 (2026-11-30): `labels` of the Vedic payload (12.13) and of the Hebrew payload (12.10): DRAFTED, validated on a copy, AWAITING APPLICATION (nothing in SPEC.md changed)

**Authorisation, as relayed.** The orchestrator's brief to the drafter (Wave 2 of the diagrams plan) says the owner answered in chat on 2026-11-30, and the orchestrator received it directly: "Authorise R-5a2 and R-3b3 (Recommended)", to the question "Authorise R-5a2 (SPEC 12.13: `labels.nakshatra` carries all 27 nakshatra names in their order, from the CC0 vedic pack, so the ring can name them) and R-3b3 (SPEC 12.10: `labels` carries the Hebrew month order and the 49-day Omer pairing names, from the hebrew pack)?" The drafter saw the brief and not the reply and cannot verify it. **The real SPEC.md, README.md and `schemas/` were not touched.**

The text is `docs/handoffs/mm-spec-proposal.md`, "Round R-5a2" (E3: the last clause of the 12.13 Payload bullet; `labels.nakshatra` MUST hold all 27 names in the order of the circle from 0 degrees, the index is the position of the key) and "Round R-3b3" (E3: the last clause of the 12.10 Payload bullet; `labels` keeps `months`, `omer` and `angel` and gains `year_months`, the months of the date's year in the calendar's order with their names, and `sefirot`, the seven sefirot, from which the 49 pairings are read). Both are replacements (2 lines changed, none added: 4391 lines before and after). The script `docs/handoffs/mm-apply-rounds.py` gained `'R-5a2'` and `'R-3b3'` at the end of `ORDER` and one `SPEC` row each; **neither is in the default `APPLIED` list.** Checks on the copy (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` in the scratchpad, `MM_ROUNDS_APPLIED` = every earlier round including R-CD1 and R-CD2): each old string occurs once, each new string once; `validate_spec_blocks.py`: `problems: 0` on the untouched and the cumulative copy; the script's P2 word list: 0 hits; `node scripts/extract-schemas.mjs --check`: 13 schemas, clean. No Appendix A text, no schema, no pack file is edited by either round.

**To apply (the orchestrator):** run the script as for R-CD2 (`R-3b3` applies R-5a2 then R-3b3), copy `<work>/cum-r3b3/SPEC.md` over SPEC.md without retyping, add `R-5a2,R-3b3` to the default `APPLIED` list, then run `corepack pnpm schemas:check`, the three test files that read SPEC.md (`packages/core/src/bundle/appendix-b.test.ts`, `packages/core/src/packs/spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`), `packages/core/src/domain/parity.test.ts`, and the script again (0 lines differ); log the application here. The header `Revisions` line and the decision line of `docs/AGENT-RULES.md` are not touched by the drafts.

**Open for the owner (in the proposal):** (1) R-5a2 flips the 11 recorded payloads of `fixtures/providers/golden/vedic-blocks-off/` (their header forbids re-recording): approve the flip, or the route that edits no recorded file (the test takes `labels.nakshatra` out and asserts the 27 names apart); (2) for both rounds, whether a snapshot written before the change is left (recommended; the picture draws a typed state), recomputed through a new constant in the cache key (flips the 11 cache keys of the Vedic golden file), or recomputed through a provider version bump (changes the footer); (3) R-3b3 names the 49 pairings by the seven sefirot and the rule, not by 49 written keys. Licence readings (not legal advice): the 27 nakshatra names are in the CC0 `vedic-default` pack with their sources; the Hebrew month and sefirot names are in the CC0 `hebrew-default` pack (Hebcal CC BY 4.0 output read as facts, credited in its `ATTRIBUTION.md`); **Agrippa's table (the 72 names) is not used and no grid of 72 names is drafted.**

## Rounds R-5a2 (12.13) and R-3b3 (12.10), 2026-11-30: APPLIED by the coordinator

**Authorisation.** The coordinator asked the owner directly (AskUserQuestion) and read the answer in the tool result: **"Authorise R-5a2 and R-3b3 (Recommended)"** to the question "Authorise R-5a2 (SPEC 12.13: `labels.nakshatra` carries all 27 nakshatra names in their order, from the CC0 vedic pack, so the ring can name them) and R-3b3 (SPEC 12.10: `labels` carries the Hebrew month order and the 49-day Omer pairing names, from the hebrew pack)?". The SPEC drafter of Wave 2 (which could not verify the relayed answer) drafted both rounds into `docs/handoffs/mm-spec-proposal.md` and checked them on a copy; the coordinator applied them by copying the copy that `docs/handoffs/mm-apply-rounds.py R-3b3` builds from the current SPEC.md (`MM_ROUNDS_APPLIED` = every earlier round), no retyping: SPEC.md two bullets changed in place (4392 lines before and after); README.md and `schemas/` unchanged; `R-5a2` and `R-3b3` added to the script's default `APPLIED` list. The header `Revisions` line was NOT changed. **The owner has not yet read the "What this draft changes" lists of the two rounds: the 27 names as the SPEC text `labels.nakshatra` with the index as the key's position (R-5a2); two lists `year_months` and `sefirot` (seven names and a pairing rule instead of 49 written pairing keys) after `angel` (R-3b3); the choice of a typed state for a stored snapshot with the old labels; each is strikable.** Still to be decided by the owner (asked in chat after this application): the 11 recorded Vedic golden payloads that the first round changes, whose test header says never to re-record them.


## Rounds R-5c2 (12.17), R-7.2 (12.14) and R-3a5 (12.9), 2026-11-30: DRAFTED, validated on a copy, AWAITING APPLICATION (nothing in SPEC.md changed)

**Authorisation, as relayed.** The orchestrator's brief to the drafter (Wave 3 of the diagrams plan) says the owner answered directly to the orchestrator on 2026-11-30: **"Authorise R-5c2 and R-7.2 (Recommended)"** to the question "Authorise R-5c2 (SPEC 12.17: the KP payload carries the 249-part table so the sub-lord bar can be drawn, from the CC0 `kp-default/table.yaml`) and R-7.2 (SPEC 12.14: `labels.mountain` carries all 24 mountain names in their order, from the CC0 Feng Shui pack)?"; and, in a later message, **"Authorise R-3a5 and the two test updates (Recommended)"** to the question about two ordered lists, `day_signs` and `haab_months`, appended to the Mesoamerican `labels` (12.9, an amendment of R-3a4) and the two test expectations of `mesoamerican.test.ts` (line 216 and the check near lines 331 to 340). The drafter saw the brief and the message and not the replies and cannot verify them. **The real SPEC.md, README.md and `schemas/` were not touched.**

The text is `docs/handoffs/mm-spec-proposal.md`, "Round R-5c2", "Round R-7.2" and "Round R-3a5", each one edit E3, a replacement of one bullet clause (3 lines changed in place together: 4392 lines before and after):
- **R-5c2** (12.17 Payload): a new key `table` before `labels`, `{ lords, first_star_lord, parts }`, the school's table in pairs `[to, sub]` and the ring (4,508 bytes; the probe payload grows from 4,847 to 9,578 bytes with the labels widened); `labels.nakshatra` MUST hold all 27 names and `labels.lord` all the lords of the ring. Evidence: the 249 rows of `table.yaml` equal `deriveKpRows` on `proportions.yaml` (249 of 249), the compact form rebuilds every part exactly (249 of 249), but the table is **not** a rule that every pack obeys, so the ring alone is rejected.
- **R-7.2** (12.14 Payload): `labels.mountain` MUST hold all 24 names in the order of the circle **when `flying_stars` or `annual` is computed**, empty otherwise (so `feng-shui.test.ts` line 637 stays true); the position of a key fixes its span (the loader enforces it). 1,036 bytes for the 24 names.
- **R-3a5** (12.9 Payload): `labels` gains `day_signs` (the 20 Maya signs, `{ key, name }` and `kiche`, no `glyph`) and `haab_months` (the 19 periods, Wayeb last, `{ key, name }`) after its present keys; about 1,480 bytes.

`docs/handoffs/mm-apply-rounds.py` gained `'R-5c2'`, `'R-7.2'` and `'R-3a5'` at the end of `ORDER` and one `SPEC` row each; **none is in the default `APPLIED` list.** Two corrections of the script: its round-heading pattern is `R-[\w.]+` (it was `R-\w+`, which cannot parse `R-7.2`: the 22 earlier rounds split identically under both), and the header comment that called R-5a2 and R-3b3 "NOT in the default APPLIED list" (they are in it, applied 2026-11-30) was replaced by one for the three new rounds. Checks on the copy (`MM_ROUNDS_WORK` and `MM_ROUNDS_PYTHON` in the scratchpad, `MM_ROUNDS_APPLIED` = every earlier round including R-CD1, R-CD2, R-5a2 and R-3b3): each old string occurs once, each new string once; `validate_spec_blocks.py`: `problems: 0` on the untouched and the cumulative copy; the script's P2 list: 0 hits (the widened scan: five hits, all the keyword MUST); `node scripts/extract-schemas.mjs --check`: 13 schemas, clean. No Appendix A text, no schema, no pack file is edited by any of them, so no `pack.hash` moves.

**To apply (the orchestrator):** run the script as for R-3b3 (`R-3a5` applies the three in order), copy `<work>/cum-r3a5/SPEC.md` over SPEC.md without retyping, add `R-5c2,R-7.2,R-3a5` to the default `APPLIED` list, then run `corepack pnpm schemas:check`, the three test files that read SPEC.md (`packages/core/src/bundle/appendix-b.test.ts`, `packages/core/src/packs/spec-blocks.test.ts`, `packages/mcp/src/skill.test.ts`), `packages/core/src/domain/parity.test.ts`, and the script again (0 lines differ); log the application here. The header `Revisions` line and the decision line of `docs/AGENT-RULES.md` are not touched by the drafts.

**Open for the owner (in the proposal):** (1) **three payload key lists of KP gain `table`** (`apps/server/src/context/kp-vectors.test.ts:153`, `kp-switch.test.ts:584`, `e2e/tests/mm-kp.spec.ts:355`) and **one list of the Mesoamerican payload gains the two keys** (`apps/server/src/context/mesoamerican-web-contract.test.ts:91`, a third pin that the owner's "two test updates" do not name): the code writers MUST NOT edit them before the owner approves (each is an addition); (2) R-5c2: pairs `[to, sub]` (recommended, smallest) or `{ to, sub }` objects (house style, 2,739 bytes more); `labels.nakshatra` widened to 27 is strikable; the pack's data view (`/api/methods/:ref/data`) still serves neither table nor ring, the entity's chart payload now does behind the chart gate; (3) R-7.2: all 24 names only when a mountain is used (recommended), or in every payload with one test line flipped; (4) for all three, whether a snapshot stored before the change is left (recommended; the picture draws a typed state), recomputed through a new constant in the cache key, or recomputed through a provider version bump (changes the footer); (5) R-3a5: the Nahuatl signs are not drafted (the wheel needs only the Maya ones). A search of the negative assertions (`not.toMatch`, `not.toContain`, `not.toHaveProperty`) in the KP, Feng Shui and Mesoamerican tests (read, not run) found **no further expected value that flips**: those that inspect a payload match none of the new keys or names, and the ones that read the packs' data routes (`kp-switch.test.ts:627`, `feng-shui-switch.test.ts:630`, `mesoamerican-web-contract.test.ts:224`, `vedic-switch.test.ts:905`) are untouched. **`mesoamerican.test.ts` lines 331 to 341 passes unchanged** (both sides are computed by the new code): the update the owner approved there is an optional tightening (strip the two keys from both sides), not a repair. Also reported, not edited: `kp-default/ATTRIBUTION.md` says six rows carry `whole`, twelve do (six cuts, two rows each); `PLACE_FREE.kp` in `chartviz/diagram-pack/place.ts` needs `/table` (a code writer's item). **Licence readings (not legal advice, no stop):** each round shows more of a list that the CC0 pack already holds and the payload already partly shows, and adds no source and no file; the Mesoamerican pack's own standing note is that its sources' terms were "not checked" and only facts are used.

## Rounds R-5c2 (12.17), R-7.2 (12.14) and R-3a5 (12.9), 2026-11-30: APPLIED by the coordinator

**Authorisation.** The coordinator asked the owner directly (AskUserQuestion) and read the answers in the tool results. For R-5c2 and R-7.2: **"Authorise R-5c2 and R-7.2 (Recommended)"** to "Authorise R-5c2 (SPEC 12.17: the KP payload carries the 249-part table so the sub-lord bar can be drawn, from the CC0 `kp-default/table.yaml`) and R-7.2 (SPEC 12.14: `labels.mountain` carries all 24 mountain names in their order, from the CC0 Feng Shui pack)?". For R-3a5: **"Authorise R-3a5 and the two test updates (Recommended)"** to "The Mesoamerican cycles wheel ... cannot name its cells from today's payload ... A new SPEC round, which I would call R-3a5 (SPEC 12.9, an amendment of R-3a4), would append two ordered lists to the Mesoamerican `labels`: `day_signs` ... and `haab_months` ... It also changes two existing test expectations that pin the labels keys (`mesoamerican.test.ts` line 216 and the old-payload checks near lines 331 to 340): they gain the two keys, and nothing else changes. Authorise R-3a5 by name?". The SPEC drafter of Wave 3 (which could not verify the relayed answers) drafted the three rounds into `docs/handoffs/mm-spec-proposal.md` and checked them on a copy; the coordinator applied them by copying the copy that `docs/handoffs/mm-apply-rounds.py R-3a5` builds from the current SPEC.md (no retyping): SPEC.md three bullets changed in place (4392 lines before and after); README.md and `schemas/` unchanged; the three keys added to the script's default `APPLIED` list. The `Revisions` line was NOT changed. **Key-list pins that gain exactly the new key because of these rounds (not asked one by one; each only adds the key): `kp-vectors.test.ts:153`, `kp-switch.test.ts:584`, `e2e/tests/mm-kp.spec.ts:355` (`table`), `mesoamerican.test.ts:216` (the owner approved it by name) and `mesoamerican-web-contract.test.ts:91` (`day_signs`, `haab_months`), `feng-shui.test.ts:637` only if the "always 24" reading is taken (the draft keeps it true: `labels.mountain` is empty when no mountain block is computed).** Choices of the drafter for the owner to strike: the `table` parts as `[to, sub]` pairs; `labels.nakshatra` and `labels.lord` complete in the KP payload; `labels.mountain` empty when neither block is computed.


## Round RP (2026-12-22): rule packs and I Ching regrouping (6.6, A.9, 10.5, 7.7): APPLIED

**Authorisation, as relayed.** The orchestrator's brief to the SPEC writer says the owner wrote in chat on 2026-12-22 "go, commit the regroup code as part of the app" after the plan in `docs/ideas/rules-packs.md`, and that this authorises exactly E1 to E4. The quoted words are the owner's; they do not name SPEC.md, and the writer saw the brief and not the chat.

The text is `docs/handoffs/rules-spec-proposal.md`: E1 (6.6, the adapter `rules`, `none` in the two lists of input kinds there, the "Rule packs." paragraph), E2 (A.9, `"none"` in the `input_kind` enum and the sentence below), E3 (10.5, rule matches stay in the browser), E4 (7.7, regrouping and the `iching.regroup` key). Each old string occurred once and was replaced by a script that reads the proposal (no retyping). `schemas/method.v1.json` and the two generated core files were regenerated (`schemas:sync`, core `gen`); README.md unchanged; the `Revisions` line was not changed. Not included: the `rule:` filter key and statistics over matches.

Checks: `corepack pnpm schemas:check` clean (13 schemas); `meta`, `spec-blocks`, `appendix-b` and `parity` tests in core (164 tests) and `skill.test.ts` in mcp (3) pass; core typecheck clean.

**Contradiction left in SPEC (not edited):** 6.6 still calls `rectification` and the MM chart adapters "planned and not built yet".

**Amendment to E1 (2026-12-22, orchestrator, within the same authorisation).** The sentence "every installed and enabled `rules` pack runs" now reads "the newest version of every installed and enabled `rules` pack runs": the SPEC writer asked what happens when two versions of one pack id are installed, and the web reads the packs through `GET /api/methods`, which lists the newest enabled version of each id. No other word changed.

**Amendment to E1 and E4 (2026-12-22, orchestrator, within the same authorisation).** E1 said the rules sit "in one data file"; the loader reads every data file of the pack (at most 200 rules across them, ids unique across them), so it now says "in the data files listed in `data`". E4 said the six regrouped hexagrams are given by King Wen number; the reading page numbers every hexagram in the order the person chose for display, as it does everywhere else, and only rules read King Wen numbers, so the sentence now says so. No other word changed.
