# Open questions for the owner

Collected 2026-11-05 from the repo as it stood that day. Answered items stay in the list, with the answer and where it is recorded,
so this page does not go stale. Wording questions are in `docs/WORDING-REVIEW.md`, not here.

Sources: the owner-question lists in `docs/security-review.md`, section 10 of `docs/ideas/m11-postgres.md`, `docs/AGENT-RULES.md`,
the handoff status files with owner asks, and section 5 of `docs/TRYING-IT-OUT.md`. Also read, because they hold owner questions:
`SPEC.md` section 17 and the README "Licence" section (both read only).

**M11 was parked by the owner on 2026-11-05 and planned again on 2026-11-06.** The owner now requires a safe migration pathway
from SQLite to PostgreSQL and wants it maintained long-term (AGENT-RULES decision 27 e). The plan and its questions are kept below.
Milestone order since 2026-11-06: ... M9 Professional, MU Multi-user, M10 Hardening, M11 Optional PostgreSQL.

Status words: **open** means no answer yet. **Default in force** means the agent default stands and the owner has not objected.
**Answered** means the owner has answered, and the place is given.

## M4, M4.1 and M4.2

| # | Question | Recommended default | Status | Source |
|---|---|---|---|---|
| M4.2-1 | Keep existing loopback clients widening to any port on upgrade (K11)? The alternative is for the operator to set `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=false` on old installs. | Keep widening, which is what decision 17 says. No code either way. | Default in force (decision 23; not objected). Open for a yes or no. | security-review.md, "Questions for the owner (M4.2)" 1 |
| M4-1 | Should owner exports (clipboard, file) also redact unlinked names under `pseudonymize`? | Yes, with a Settings toggle; always on for MCP apps. | Answered: decision 13 (ADR-0031, 2026-11-04). | security-review.md, M4 review, residual risk 3 |
| M4.1-1 | Should high-risk scopes start unticked in the permission dialog and on the consent screen, even when the app asked for them? | Unticked. | Answered: yes (decision 18, ADR-0035, 2026-11-04). | security-review.md, "Questions for the owner" (M4.1) 1 |
| M4.1-2 | Should the dialog and consent screen show where an app connected from, and when it was approved? | Yes, with a coarse network only. | Answered: yes (decision 19, ADR-0035, 2026-11-04). | same, 2 |
| M4.1-3 | J4: are all-caps names acronyms? | No. Only an alias of two or three capitals is case-sensitive. | Answered: no (decision 20, ADR-0034, 2026-11-04). | same, 3 |
| M4.1-4 | A returning app that holds a powerful permission: keep it ticked at re-authorization, or start unticked? | Keep ticked, so that unticking does not silently narrow live tokens. | Default in force (decision 23; agent default 2026-11-04; not objected). | ADR-0035, "Consequences and risks"; AGENT-RULES 23 |
| M4-2 | "Accept as it is" with no confirmation: is that right? | A confirm step. | Answered: decision 15 (AGENT-RULES; undated). | web-m4-status.md, "For the owner" |
| M4.1w-1 | "Draw or pick a card for you" is last in the never-permissions list. Should it lead, or carry a visible "not a joke" mark? | A "not a joke" mark. | Answered 2026-11-05: a "not a joke" mark, written humorously too (decision 25). | web-m41-status.md, "For the owner" |
| M4.1w-2 | Should Allow in the permission dialog ask a second time for high-risk scopes? | None given. | Answered 2026-11-05: yes (decision 25). | web-m41-status.md, "For the owner" |

## M5

| # | Question | Recommended default | Status | Source |
|---|---|---|---|---|
| M5-1 | Pin block text per template version (a hash per block in `prompt_ref`), or keep "a block is shared" and rely on `bundle_hash` (L14)? | Keep `bundle_hash`. Pinning needs a schema change. | Answered 2026-11-05: use the recommended default (keep `bundle_hash`). | security-review.md, "Questions for the owner (M5)" 1; ADR-0042, "Not changed" |
| M5-2 | Send only technique and lines in `ReadingSummary.cast`, and fetch the note separately (L15)? | Keep as is: L15 is accepted (owner session and offline cache only). | Answered 2026-11-05: recommended default (accepted as is). | same, 2 |
| M5-3 | Should the owner choose among several method packs for one adapter, instead of the built-in id with "replace"? | Keep: the pack whose id is the method serves it. | Answered 2026-11-05: several packs per adapter, the person chooses (ADR-0045, built). | same, 3; ADR-0042 decision 1 |
| M5-4 | Simplified rendering of the classical text (ADR-0038 asks), and the flagged Chinese terms in `m5-web-status.md`, including 組/氏族 for aett. | None given. Current: traditional text; terms pending. | Partly answered 2026-11-05: no Simplified rendering; zh-TW UI added (ADR-0044); the Chinese terms are still open (WORDING-REVIEW.md). | same, 4; ADR-0038, "For the owner's review"; WORDING-REVIEW.md |

## M6 (placeholder: 紫微斗数, Western and 八字 charts; not built)

| # | Question | Recommended default | Status | Source |
|---|---|---|---|---|
| M6-1 | 紫微斗数 options: algorithm or school, 子时 convention, year boundary, and output language. | None given in SPEC. | Answered 2026-11-05: implement the famous conventions and let the person choose; make it open so tables can be swapped in YAML (decision 25, ADR-0052). | SPEC.md section 17, question 8; TRYING-IT-OUT.md section 5 |

No other owner question for M6 appears in the sources.

## M10

| # | Question | Recommended default | Status | Source |
|---|---|---|---|---|
| M10-1 | Multi-user from day one? | Single user, with `user_id` kept in the schema. | Answered 2026-11-05: yes, preferably from day one. Being planned: docs/ideas/multi-user.md (not built). **Timing answered 2026-11-06: multi-user (MU) comes AFTER M9 (professional), not before; M9's tables and routes carry `user_id` scoping from the start (decision 27 d).** | SPEC.md section 17, question 7; TRYING-IT-OUT.md section 5 |
| M10-2 | Not a question, but open: J5, MCP read tools past about 1,000 people (LOW). | Fix as M10 hardening (decision 21). | Open finding. | security-review.md, M4.1 review, J5; AGENT-RULES 21 |

## M11 (parked by the owner on 2026-11-05; planned again on 2026-11-06)

**Answered 2026-11-06: a safe migration pathway from SQLite to PostgreSQL is REQUIRED and must be MAINTAINED long-term, so M11 is
planned, not parked** (decision 27 e; the design and portability rules are in `docs/ideas/m11-postgres.md`, and a CI guard keeps
the pathway working). SQLite stays the default. The eight questions are copied in full from that document, section 10, with their
defaults. Status for each is **open** unless that document says otherwise: the owner has not yet answered them one by one. Question 4
(portable dump and migrate command) is the one the new requirement bears on most.

*Update 2026-12-12.* The owner approved the plan on 2026-12-09 ("According to the specs, please do M11", decision 31) and Tier 4 built it
(2026-12-10 to 2026-12-12). Questions 2 and 3 are answered (below). Questions 4 to 8 were never answered one by one: the defaults went
ahead and were not objected to (`docs/handoffs/m11-status.md`, decision 3), and what each one became is in that file. Question 1 (the spike)
was overtaken by the decision to build. What is still open for the owner is listed in the same file, section "Open at the end of Tier 4".

1. Is the motive NAS/Kubernetes volumes or a shared database host, rather than "managed backups"? **Default: run the 2-3 day spike, then decide.** (yes = spike / no = do only the smaller things in 1.3 and park M11)
2. Support Postgres 16, 17 and 18 only (tested on 16 and 18)? **Default: yes.** **Answered 2026-12-09 (AGENT-RULES decision 31a, ADR-0142): no. PostgreSQL 19 is the only supported version; there is no code for older ones and no version matrix in CI.**
3. Is it acceptable that purge on Postgres is a logical delete plus a table rewrite, with a plain warning, instead of the forensic guarantee SQLite gives? **Default: yes** (a); or block purge on Postgres (b). **Answered 2026-12-09: (a) (`docs/handoffs/m11-status.md`, decision 2). Built in Tier 4 as a plain `REPACK`, not `VACUUM (FULL)`: ADR-0157.**
4. Migration: build the portable dump (`db export/import/migrate`; lossless, sessions dropped) or rely on the mirror only (lossy: passphrase reset, apps reconnect)? **Default: dump (a).**
5. Is a simpler relevance sort on Postgres (occurrence-count rank, not `bm25`) acceptable? **Default: yes.**
6. Backup on Postgres: portable dump plus files in our tarball, operators use their own `pg_dump`/PITR, no `pg_dump` in the image? **Default: yes** (a); or ship the Postgres client (b).
7. Compose: a separate `docker-compose.postgres.yml` override rather than a profile in the main file? **Default: override (a).**
8. May M11 add exactly one runtime dependency (`pg`), and no Kysely, testcontainers or PGlite? **Default: yes.**

Decided by default, tell me if wrong (default in force; not objected): one server instance per database; no automatic migration; no
silent fallback; `json` not `jsonb`; a Postgres baseline migration instead of replaying SQLite history; SPEC and README untouched (a
SPEC 14.2/14.8 update for `SESHATLAS_DATABASE_*` and "Postgres optional" is the owner's to make).

## General

| # | Question | Recommended default | Status | Source |
|---|---|---|---|---|
| G-1 | Mirror and trashed readings: what should happen? | Keep current behaviour (as the source says). | Open. | AGENT-RULES.md, "Not decided yet" |
| G-2 | Deselecting predictions at paste time: what should happen? | Keep current behaviour. | Open. | AGENT-RULES.md, "Not decided yet" |
| G-3 | Drafts on session expiry: keep them, or clear them on a shared device? | Keep. Explicit logout still deletes them. | Open ("kept as is pending your call"). | docs/handoffs/e2e-findings.md, "For the owner" |
| G-4 | Project licence: MIT, Apache-2.0 or AGPL-3.0? | None given. | Answered 2026-11-05: AGPL-3.0 (written as `AGPL-3.0-only`; say if you want "or later"). **2026-11-06: the owner chose "or later", `AGPL-3.0-or-later`, ADR-0059.** The Swiss Ephemeris is allowed. The README licence text was updated in 2026-11-06 round 2 (either version 3 or any later version). | README.md, "Licence"; SPEC.md section 17, question 13 |
| G-5 | Which LLM clients to validate first? | None given. | Answered 2026-11-05: Claude first-class, then ChatGPT, Gemini, Grok. Still not verified against real clients. | SPEC.md section 17, question 5; TRYING-IT-OUT.md section 5 |
| G-6 | Hosting target and exposure: home server/NAS, VPS or Kubernetes; public HTTPS or Tailscale only? | None given. | Answered 2026-11-05: any container platform (docs/DEPLOY.md). Also: `deploy/` (Caddy) validates and the image runs on OrbStack (2026-11-04). The full stack with a real domain has not run. | SPEC.md section 17, question 6; TRYING-IT-OUT.md section 5 |
| G-7 | Names: repo `seshatlas`, CLI `seshatctl`, env prefix `SESHATLAS_` (confirm or replace)? | As the SPEC proposal. | Answered in practice (in use); no written sign-off. | SPEC.md section 17, question 1 |
| G-8 | Frontend: SvelteKit (recommended) or React? | SvelteKit. | Answered in practice: `apps/web` is SvelteKit. | SPEC.md section 17, question 2 |
| G-9 | UI and content locale defaults. | UI `en`; content `zh-CN, zh-TW, en`. | Answered: ADR-0020 (2026-11-01). | SPEC.md section 17, question 3 |
| G-10 | Horseshoe-7 and cross-6: confirm or replace the position placeholders; built-in or personal packs? | None given. | Answered 2026-11-05: confirmed, as built-in packs ("unconfirmed" removed). | SPEC.md section 17, question 4; AGENT-RULES decision 2 |
| G-11 | Personal overlay editing inline on card pages. | Yes. | Answered 2026-11-05: yes. | SPEC.md section 17, question 9 |
| G-12 | Mirror auto-export on save, or nightly only? | Nightly only. | Answered: owner decision Q9, "mirror nightly only" (ADR-0025, 2026-11-01). | SPEC.md section 17, question 9; ADR-0025 |
| G-13 | Strength/Justice numbering when importing non-RWS decks: ask per import, or assume RWS? | Ask per import. | Open: the owner will respond later. | SPEC.md section 17, question 10 |
| G-14 | Photo card recognition: wanted, and only with a local model? | None given. | Open: the owner will respond later. Not built. | SPEC.md section 17, question 11 |
| G-15 | Reminder channels: ICS only, or email and push too? | None stated. | Answered 2026-11-05: keep in view, not now (ICS only for now). | SPEC.md section 17, question 12; ADR-0007 |
| G-16 | Trusted-client mode: may one named client's interpretations skip the pending queue? | No (v1 says no). | Open: the owner will respond later. | SPEC.md section 17, question 14 |
| G-17 | Not verified, and it needs your hardware or accounts: a real phone, a Linux host, real hosted LLM clients, and a hosted client doing the step-up flow. | None given. | Open. | TRYING-IT-OUT.md section 5; security-review.md, M4.1 residual risk 8 |
| G-18 | Sidebar language toggle: three fixed options (English, 简体中文, 繁體中文). **Revisit when UI language options expand**: a three-segment control will not fit more, so a menu or select is then needed, and the phone gap too. | Keep the three fixed options. | Answered 2026-11-10 (owner): three fixed options are the design for now, with no plan for more UI languages. | ADR-0088, "Revisit when"; `AppShell.svelte` `shortcut:` comment |

## M6 (charts) and the SPEC edits that are yours to make (2026-11-05)

`SPEC.md` is yours: agents never edit it. These code changes need a matching SPEC line when you next edit it
(sources: ADR-0043..0049, `docs/security-review.md` "M6 independent review").

| # | Item | Suggested SPEC change | Status |
|---|---|---|---|
| M6-1 | `method_pack` on readings (ADR-0045) | Add an optional `method_pack` (id@version) to `reading.v1.json` (Appendix A); today `additionalProperties: false` makes a strict external validator reject mirror files that carry it. | Open (yours) |
| M6-2 | Personal annotations (ADR-0043) | Add `personal_annotations` to the mirror format (section 9) and mention the layer in section 6.4 / P9. | Open (yours) |
| M6-3 | `charts` settings group (ADR-0047) | Document it in section 14.2 settings and section 12.5 options. | Open (yours) |
| M6-4 | `zh-TW` as a UI language (ADR-0044) | Section 14.5 still calls it "prepared"; now selectable. | Open (yours) |
| M6-5 | Supported years for charts (Western 1000-3000, others per ADR-0046/0049) and new error codes | Add to section 12.4-12.6. | Open (yours) |
| M6-6 | Charts under `coarsen_dates: month` (ADR-0049, M2): charts are now withheld when both it and the birth-data option are on. Withhold, or show the natal chart only? | Default in force: withhold. | Open |
| M6-7 | Western span 1000-3000 enough? | Yes. | Open |
| M6-8 | Mirror import trusts carried reading snapshots (lunar, moon, transits) (M12): recompute at import? | Recommend yes, later. | Open |
| M6-9 | Keep 亮度 and 十神 labels in the tables (classical labels, not app-written sentences)? | Yes. | Open |
| M6-10 | Houses: needs the Swiss Ephemeris. | Use it under its AGPL option. | Answered 2026-11-05: yes (G-4 is AGPL); being built (ADR-0051). |
| M6-11 | zh-CN wording of the new `charts.*`, method-pack and annotation strings; Taiwan-vs-Mainland choices in zh-TW (令牌 vs 權杖, 脫敏→遮蔽, 回收站→垃圾桶, 星幣). | See `docs/WORDING-REVIEW.md`. | Open |
| M6-12 | Should annotation notes get an opt-in bundle toggle? Should hexagram wording follow to a second I Ching pack? | Defaults: no, no. | Open |

## SPEC edits from the 2026-11-05 answers (yours to make)

Done: S-1, S-2, S-3 and S-4 were applied in round 1 (commit `f3ef9d3`; see `docs/handoffs/spec-edit-log.md` and
`docs/handoffs/readme-edit-log.md`). Round 2 (2026-11-06, decision 27) changed the licence wording to "or later" and the milestone
order; the same logs list those edits.

| # | Where | Change |
|---|---|---|
| S-1 | SPEC.md lines 1649, 1719, 1969, 2643 (ADR-0053) | Horseshoe-7 and cross-6 are confirmed built-in packs: drop the "unconfirmed" / placeholder wording. |
| S-2 | SPEC.md section 17 | Record the 2026-11-05 answers (questions 1-7, 9, 12, 13), and that 8, 10, 11, 14 are answered later. |
| S-3 | README.md lines 136-138 ("## Licence", "To be decided...") | Replace with "AGPL-3.0-only, see `LICENSE` and `docs/LICENSING.md`". The repo now has the `LICENSE` file and `"license": "AGPL-3.0-only"` in every package.json; say if you want "or later". (2026-11-06: the owner chose "or later"; the fields now say `AGPL-3.0-or-later`, ADR-0059.) |
| S-4 | SPEC.md lines 2652 (section 17, question 13) and 2406 (Swiss Ephemeris "flag the licence in the ADR") | Mark answered: AGPL-3.0, Swiss Ephemeris allowed under its AGPL option. |

## M7 and M8 (answered 2026-11-06: every default accepted; neither is started, the owner said to wait)

Questions are in `docs/ideas/m7-chart-svgs.md` section 13 and `docs/ideas/m8-beginner-mode.md` section 9, each marked [x] there.
Recorded in AGENT-RULES decision 27 b.

| # | Question | Default | Status |
|---|---|---|---|
| M7-1 | Order and cut | Build in the order of section 11, stop after M7.5 for a first release, then PNG, outlines, style packs. | Answered: default a. |
| M7-2 | What "interactive SVG" means | Interactive in the app; downloaded SVG/PNG static with no script; an interactive HTML file later. | Answered: default a. |
| M7-3 | Text in exported SVG | Outlined by default, live text as an option. | Answered: default a. |
| M7-4 | Header on exports | Minimal (chart type, options, as-of date); no name, birth data or place unless chosen and the gates allow. | Answered: default a. |
| M7-5 | Without permission to share the place | Export the planets-only wheel with a visible note. | Answered: default a. |
| M7-6 | Glyph source | Our own CC0 glyph set; CJK outlines from an OFL font after a licence check. | Answered: default a. |
| M7-7 | Style packs | Yes, in M7.7: palette, glyph paths, layout parameters, labels; no code or SVG in packs. | Answered: default a. |
| M7-8 | PDF | Print view and the browser's "Save as PDF"; no PDF library. | Answered: default a. |
| M7-9 | Which LATER item first | Transit ring on the natal wheel, then 紫微 period overlay, then synastry. | Answered: default a. |
| M7-10 | Name of the older "M7" | Renamed: the older milestone is now M9; M7 means chart images. | Answered: default a. |
| M8-1 | Architecture | A new `guide` pack kind; existing manifests unchanged; the owner adds its schema to SPEC Appendix A. | Answered: default a. The Appendix A schema is still the owner's to add before the pack kind is built. |
| M8-2 | Default and first run | Off for everyone; ask once at the end of first-run setup; no change for existing installs. | Answered: default a. |
| M8-3 | Tooltip behaviour | Toggletip only (click, tap, Enter, Space; Esc closes); no hover-open, no `title`. | Answered: default a. |
| M8-4 | Two tiers | App explanations in the UI catalogs; tradition terms and backstories in swappable guide packs. | Answered: default a. |
| M8-5 | Draft policy | An agent may draft built-in glossary and backstories; they ship with a "Draft, not yet reviewed" badge until each tranche is signed off. | Answered: default a. |
| M8-6 | zh-CN wording | Written from sources, flagged draft, added to WORDING-REVIEW; zh-TW converted. | Answered: default a. |
| M8-7 | Glossary limits | Literal name glosses and structure only; no traditional subject matter of houses/palaces, no star "natures". | Answered: default a. |
| M8-8 | Order and sensitive history | M8.0 (toggletip component) before M7; charts glossary (M8.4) after M7; sensitive history as one short, sourced, neutral line; the owner may strike any entry. | Answered: default a. |

## Decided 2026-11-06 (second message; AGENT-RULES decision 27)

| # | Item | Status |
|---|---|---|
| D-1 | Commit as you go, with the safe procedure in AGENT-RULES ("Commit as you go"). | Decided. |
| D-2 | Licence is AGPL-3.0-or-later (G-4). | Decided (ADR-0059). |
| D-3 | Multi-user (MU) comes after M9; M9 carries `user_id` scoping from the start (M10-1). | Decided. |
| D-4 | A safe SQLite-to-PostgreSQL migration pathway is required and maintained; M11 is planned (M11 section above). | Decided; the eight M11 questions stay open. |
| D-5 | The Swiss Ephemeris data files are bundled in the server, with a link for more years; no download at runtime. | Decided (with the owner's request). |
| D-6 | The consent status line lives inside the person page with inline Change and History buttons; no separate section. | Decided (with the owner's request). |
| D-7 | Birth charts have their own language setting, independent of the interface language. | Decided (with the owner's request). |
| D-8 | The About page carries a "vibe-coded, may contain discrepancies, pull requests and issues welcome" disclaimer. | Decided. |
| D-9 | The GitHub address in that disclaimer is a placeholder. | Open: the owner gives the real address. |

## MRE (Reverse engineer), 2026-11-12

Collected by brief DOC from `docs/handoffs/mre-contracts.md` section 12 (MRE-1 to MRE-13) and from the owner questions the MRE status files raise (MRE-14 to MRE-20). Brief Z4 (closing, 2026-11-12) added MRE-21 to MRE-31 from the Z1, Z2, Z2b, Z3, F2, F5 and F6 status files, the X1 and DS1 files, and the README roadmap. Brief DOC2 (2026-11-12) added MRE-32 to MRE-35 from the SW, EF and RG status files and annotated MRE-27 and MRE-29. This list is final for the build; a new question is appended, not renumbered. Each line gives the source. "Default in force" means the build follows the default until the owner objects. The feature is built through the W10 and W11 waves (security, accessibility, numbers, close); the owner's pilot and the manual checks (MRE-5, MRE-6) are the open work. The plan is `docs/ideas/mre-reverse-engineer.md`, the contract `docs/handoffs/mre-contracts.md`, the index `docs/handoffs/mre-status.md`. Wording questions are in `docs/WORDING-REVIEW.md` (MRE section), not here. Brief INT (2026-11-12) added MRE-36 to MRE-42 after the owner's life-events decision (PK, B1, B2, B3, D).

| # | Item | Status |
|---|---|---|
| MRE-1 | SPEC edits SE1 to SE6 (`docs/handoffs/mre-spec-proposal.md`): the five compute variables, the person switch, the two case records, the 14.2 list, the 14.3 clause. Also: may the capabilities report stay its own route, or move into the session response (SE2)? ADR-0101 records the deviation from SPEC 14.8 and 5.13 until then. | Open, waiting for the owner. SPEC.md is not edited. |
| MRE-2 | D-OFFLINE: `/api/rectify/*` is not cached by the service worker, so life events stay off the device. Reverse it if "open my case offline" matters more. | Default in force (ADR-0101). |
| MRE-3 | Wording: zh-CN and zh-TW of the whole section, and the pack question wording, go to `docs/WORDING-REVIEW.md`. zh-TW is machine converted and nobody has read it. | Open: the owner reads. |
| MRE-4 | Sources of the soft tables: each significator rule needs a citable source. The owner, or a practitioner the owner trusts, approves the technique rows of `rectification-default` (the soft pack was folded into it, ADR-0114) before soft techniques are offered in a release. The research of plan 3.5 says they may be noise; the UI says "techniques not validated". | Open: blocks any release that offers soft techniques. |
| MRE-5 | Hardware and engines: Firefox is not installed here (B1 tried; "not run"). A real phone (slowdown, battery, a killed worker) and real WebKit or Firefox screen-reader checks are manual; `docs/handoffs/m85-screen-reader-checklist.md` is the pattern. | Open: manual. |
| MRE-6 | Pilot case: the plan asks for a pilot on the owner's own case before UI polish (plan section 12). The steps (two runs, counts only) are in `docs/handoffs/mre-Z3-status.md`, section "Pilot". | Open: the owner runs it and sends the counts. |
| MRE-7 | Defaults the architect chose: `jobs_per_day` 50, server `max_job_seconds` 60, estimate band 0.6 to 2.5, `COMPUTE_DISABLED` as HTTP 403, auto-run threshold 1 s at the high end, window cap 500, no revision per keystroke (five-deep history), last write wins on autosave. | Default in force. |
| MRE-8 | Legal prompt, not advice: storing other people's birth and life-event data (family, clients) is a normal use here. Whether a hosted service needs anything more is the owner's call before any hosting. | Open: before any hosting. |
| MRE-9 | Order: the plan's question 12 default was "after M7 and M8". Both are built, so MRE ships before M9 and MU, as the plan recommends. Say if it should wait. | Default in force; the owner may change it. |
| MRE-10 | The soft pack was a full second pack, because the engine takes one pack: `rectification-soft` carried a copy of the default questions plus the event questions and the technique table. The alternative folds `techniques.yaml` into `rectification-default`, which changes that pack's hash and makes every case stale. Which do you prefer? | Answered 2026-11-12: fold (life events first-class, still rank-only). One pack, `rectification-default`; `rectification-soft` is gone; every case shows `stale: pack` once (ADR-0114). |
| MRE-11 | Operator variables live in `docs/DEPLOY.md` until SPEC 14.8 is edited (S4). The SPEC row of section 16 still says "a date range". | Default in force. |
| MRE-12 | Reliability after a manual edit: editing the birth form after an Adopt keeps `reliability: C` and the `rectified (...)` source. Clearing them on a manual edit is a one-line change in `BirthDataField.svelte`. | Default in force (U7). |
| MRE-13 | No place means UTC+8 clocks: a case with no place shows and searches civil clocks as UTC+8, the clock the year and month pillars use. The alternative requires a time zone in the set-up even with no place. | Default in force (contract 4.2). |
| MRE-14 | Second person and predictive words in app mechanics: strict (the P2 test as built) or allowed where the text speaks about the app. This decides the 会 strings in WORDING-REVIEW item 4 (X1 status, U7 status). | Open. |
| MRE-15 | Approve or reword `rectify.soft.caveat.test`, which states a study's result as fact on screen (SO6 status; WORDING-REVIEW item 2). | Open. |
| MRE-16 | Default confidence for a remembered fact: "I think so" (as built, for every question but a record) or "certain". A wrong "certain" can remove the true time (U4 status). One line in `defaultsOf`. | Default in force. |
| MRE-17 | Soft rule labels that pair an event with a condition (Western and 八字 labels), and the 11 bazi source rows that are still unchecked (SO4 status). Approve, reword or drop them. | Open, with MRE-4 (WORDING-REVIEW item 3). |
| MRE-18 | A date answer of "I think so" alone gives no bounding range (`no_range`), because only certain answers bound the search (E2b status). Should a "think so" date use the pack margin to bound it (`effectiveRange` would take a margin)? | Open. |
| MRE-19 | Charts in the compare view follow the person's chart settings (school, house system), not the school variant a search tried; the view says so (C1 status). Keep this, or draw the variant the search tried? | Open. |
| MRE-20 | Name: "Reverse engineer" in the nav (en), 反推出生时间 (zh-CN, unverified). Plan question 13 default (a). | Default in force; zh-CN name to confirm (WORDING-REVIEW item 1). |
| MRE-21 | Purge of a person (D4) keeps the detached case's places and answers, which hold the person's birthplace and life events. Delete those cases too, or offer the choice? The purge preview already counts them (`cases_detached`). | Open. Source: Z1 status, question 1. |
| MRE-22 | Does the compare view follow the server-compute switch? It sends candidate instants and coordinates to the learners' routes whatever the setting. Z1 also found that the learners' route keeps a 32-entry in-memory cache of the answer, while ADR-0111 says compare leaves no cache entry. | Open. Source: Z1 status, question 2 and finding 5. |
| MRE-23 | Adopt: refuse Restore when the person's birth was edited by hand since the Adopt? And should a second Adopt keep the original value? Today a second Adopt makes Restore return the first adoption's value, and Restore overwrites a hand edit made since (pinned by `adopt.test.ts`). | Open. Source: Z1 status, question 3 and finding 3. |
| MRE-24 | The small buttons of the kit (`size="sm"`) are 36 px tall. They pass WCAG 2.5.8 (24 px) but not the 44 px of the learn pages. Want 44 px on the MRE screens? | Open. Source: Z2 status (unchanged by Z2b). |
| MRE-25 | Question-phase ceiling: `QUESTION_BUDGET_MS` is 8 s of modelled question phase. A 60-year, 24-group case measured 5.9 to 8.2 s. Is 8 s right, or 5 s (the worst case then stays near 5 s and more questions are dropped)? | Open. Source: F5 status. |
| MRE-26 | Shared components changed by Z2b: `Dialog.svelte` gives 12 px side padding below 30 rem (24 px before) to every dialog; `ScrollRegion.svelte` runs its check in the next animation frame; the e2e `animationsDone` skips finished animations. Keep all three? | Open: the owner checks the look on a phone. Source: Z2b status. |
| MRE-27 | Auto-start: a search starts by itself when the high end of its estimate is under 1 s (`ESTIMATE_THRESHOLDS`, frozen in `types.ts`). On a busy device a tiny case then waits for Run. Should `auto` look at the point estimate instead? That changes a frozen constant (contract 11.11). | Open. Source: Z3 status, finding 1. EF (`103b690`, `3c91ba3`): 98.6% of 1,440 benchmarks of 72 narrow cases start by themselves at load 3.7 (EF status). The question stands. |
| MRE-28 | The whole span (1900 to 2030) with no answers measured 8 to 17 s (the plan aimed under 10 s). The confirm level and its warning already apply. Accept that, or set another target? | Open. Source: Z3 status, finding 3. |
| MRE-29 | Commit trailer: the contract (11.13, 15.3) says `Co-Authored-By: Claude Code`; AGENT-RULES says the trailer of the agent's own attribution line. Most MRE commits carry Claude Code; some carry Claude Haiku 5.5 or Claude Sonnet 5.5. Commits are not amended. Which rule for the next work? | Open. Source: X1, U8, Z4, EF and RG status. SW (`49c06c6`) carries Claude Code; EF and RG carry Claude Sonnet 5.5; DOC2 carries Claude Haiku 5.5 (its attribution line, against the brief's Claude Code line). |
| MRE-30 | README roadmap: line 116 says "M0 to M6.1 are built. The rest is planned", and the M8.5 and MRE rows say "planned, not built". The records say M7, M8 and M8.5 are built (contract 1.1 and 12.9; decisions 29 and 30) and MRE is built through its close. Only the owner edits `README.md`. | Open: the owner edits the README. Source: Z4 close. |
| MRE-31 | Zone data fallback: when the server refuses zone data, the browser computes its own and the case records `tz_source: browser` (a note shows only when the hash differs). Should a refused request stop the search and say so instead? | Open. Source: F2 status ("for the owner"); `apps/web/src/lib/rectify/runner/tz-source.ts`. |
| MRE-32 | A dated event answer is part of the hard `input_hash` (contract 4.9 lists every answered key), so adding one reruns the hard search, though its windows come out identical. Keep it so, or leave soft-only answers out of the hard hash? Either choice is an edit to contract 4.9 and to `deriveInputHash`. | Open. Source: SW status, "Deviations and notes". |
| MRE-33 | Soft techniques that the runner plan puts on different runners run as one soft run each, and the results are merged: held, tried and the shifted copies add up, but the hold-out does not, so a merged window reads "Not tested". Accept this (SW decision 1, for contract 7.4), or should the server run all of a case's soft techniques so the hold-out stays? | Default in force (as built by SW; the contract 7.4 wording is pending). Source: SW status, "Decisions to add to the contract (7.4)". |
| MRE-34 | Soft stage checks not run: the soft e2e (`e2e/tests/mre-soft.spec.ts`) runs in Chromium only. Not run: WebKit, Firefox, a real 紫微 count in a browser (the e2e uses Western and 八字 techniques), and the soft stage at phone width. Add these to the manual list of MRE-5, or does the owner want an automated run first? | Open. Source: SW status, "Not run". |
| MRE-35 | Not an MRE question: the Learn Western wheel's 50 fps bar (`m85-perf`, ghost test) is missed on this laptop with or without MRE, so that e2e test fails here. This is the owner question of `m85-l8b`, which still stands. Listed so the MRE sweep is complete. | Open, owner. Source: RG status, "Failures" and "Open". |
| MRE-36 | Life events are first-class (owner decision 2026-11-12, ADR-0114) and the technique rule sources are still named from memory and unchecked (MRE-4, MRE-17), but they are now on the DEFAULT path: a person who enters a dated event sees windows ranked by those rules without choosing a pack or ticking anything. Approve the 51 rule rows and their sources, or strike the ones you do not accept, before any release. The screens say "Techniques not validated" and name the pack on every line, and events only re-order windows. | Open: the owner approves or strikes. Source: PK, B2, INT status. |
| MRE-37 | An event entered as "a guess" counts as entered (the "N events entered" line, the dated-event count) but is not scored (contract 5, `softEvents`). The Life events page says so in two places. Keep it, or let a guess count with a lower weight? With only guesses the run panel can say "5 techniques ranking the windows" while nothing is scored. | Default in force. Source: B1, B2 status. |
| MRE-38 | A person who unticks every technique and then switches the ranking off leaves the soft setting looking untouched (off, no technique ids), so the next saved copy of the case switches it on again. The setting has no spare field to tell "never touched" from "switched off on purpose". Add one (a settings field, so an edit of `types.ts` and the contract), or accept it? | Open. Source: B2 status, "Notes for the orchestrator". |
| MRE-39 | Opening an old case that already holds a dated event and an untouched switch sends one settings PATCH by itself (the ranking turns on), with no human action at that moment. It is the same rule as for a new event, and it writes the case (and its updated time). Keep it, or turn it on only when an event is entered in this visit? | Default in force. Source: B2 status. |
| MRE-40 | Wording and layout seen when reading the screenshots (INT): (1) a rule line ends in its outcome (`Rule of pack "X" (source Y, ... Named from memory, not checked.): held`), so the word that matters is last and sometimes alone on a wrapped line, and the "named from memory" note repeats on every line of every window; shorter sources, or the outcome first, would scan better (the line format is fixed by D and its tests). (2) The Candidates lead still says the windows "are not ranked by likelihood" above a list that is now ordered by support; it is true (support is not a likelihood) but may read as a contradiction. (3) `Life events` uses the narrow page width like Questions and Set-up, so on a wide screen it sits indented against the wider Candidates list; kept for readability. | Open: wording, the owner decides. Source: INT status. |
| MRE-41 | The retired pack `rectification-soft@1.0.0` stays installed in a data folder made before the fold (no uninstall path exists), and the generic `/api/packs` list still shows it; nothing in the Reverse engineer reads it. Add an uninstall path for built-ins that no longer ship, or leave it? | Open. Source: PK status, "Left to others". |
| MRE-42 | Not run for the new steps (Life events, Candidates by support, the rule lines): WebKit, Firefox, a real phone, a screen reader, and the zh-CN and zh-TW screens by eye (their strings are in `docs/WORDING-REVIEW.md`; the axe matrix of `mre-a11y.spec.ts` does not list the Life events step, `mre-events.spec.ts` covers it at 390 px). Add them to the manual list of MRE-5. | Open: manual. Source: INT status. |

## M9 (Professional)

Written 2026-11-18. The owner said "implement M9 and MU respectively, but in sequence"; every default below is in force until the owner answers (contract: `docs/handoffs/m9-contracts.md`, ADR-0115). MU's questions 1 to 8 of `docs/ideas/multi-user.md` section 7 take their recommended defaults the same way.

| # | Question | Default in force | State |
|---|---|---|---|
| M9-1 | PDF: the print view and the browser's "Save as PDF", or a server-made PDF (Chromium or a PDF library in the image)? | Print view; no new image weight. | Default in force; the owner may change it. |
| M9-2 | Handlebars templates (SPEC 13) or a fixed template with editable disclaimers only? | Fixed template. | Default in force. |
| M9-3 | Without `SESHATLAS_FIELD_KEY`, a contact cannot be saved (409). Or store it in plain text with a warning, or generate a key file in the data folder? | Refuse; say what to set. | Default in force. |
| M9-4 | Consent texts are stored plain (policy, no personal data), although SPEC 14.4 lists them for encryption. Encrypt them anyway? | Plain. | Default in force. |
| M9-5 | `professional.enabled` (off by default) turns on the client consent fields; with it off, today's consent works unchanged. Should the switch be on for everyone? | Off. | Default in force. |
| M9-6 | Reports are not in the plain-file mirror. Add a `reports/` area? | No. | Default in force. |
| M9-7 | The ICS feed lists sessions as "Seshatlas session" with a link, with no name or fee. Add the client's initials, or the mode, to the event text? | No (P7). | Default in force. |
| M9-8 | Wording of the built-in starter disclaimers and of the consent-text prompts is not legal advice; the owner reviews it for their jurisdiction (SPEC 13). | Starter wording in `docs/WORDING-REVIEW.md`. | Open: needs the owner. |
| M9-9 | The subject-access zip (`GET /api/entities/:id/subject-export`) includes every interpretation of the client's readings, pending and rejected ones too (source: B3 status). Limit it to accepted ones, or keep it and label each by status? | Everything, each marked by its status (the person asked for "everything about them"). | Default in force; the owner may change it. |
| M9-10 | A session's `session` object (fee, booking reference, summary) is NOT in the reading's revision snapshot, so a fee edit adds no revision and undo does not restore it (B2). Add it to `ReadingCore`? That bumps `revision` on every fee edit and makes accepted interpretations look stale. | Not in the snapshot. | Default in force; the owner may change it. |
| M9-11 | The subject-access zip text (README, audit phrases) is English only; the web UI is en, zh-CN, zh-TW. Localise the zip to the interface language? | English. | Default in force. |
| M9-12 | Emails and phone numbers typed in a client's reading text are not stripped from the subject-access zip (they may be the client's own). Strip them, as the pseudonymized export does for others? | Keep (it is the client's own data). | Default in force. |
| M9-13 | Mention-only readings are included in a client's subject-access zip without session data and photos. Include the reading text at all? (Pending, rejected and trashed interpretations are the separate question M9-9, unchanged.) | Keep it (the owner's note about the client, other people's names replaced); the alternative is to drop mention-only readings or keep only the lines that name the client. | Default in force; the owner may change it. |
| M9-14 | Keep `GET /api/entities/:id` (decrypted contact) and `GET /api/readings/:id` (a session's fee, booking reference, summary) in the 90-day offline cache like all diary text, or leave them out for clients and sessions? | Keep (the diary rule). | Default in force. |
| M9-15 | The per-entity export (`entity.yaml`, `entity.md`) carries the `client` block (ciphertext contact, plain intake notes). Keep, or drop it there because the subject export is the client's copy? | Keep. | Default in force. |
| M9-16 | Run the monthly retention check when backups are off? Today it follows the backup switch, time and zone. | No. | Default in force. |
| M9-17 | A `v2` field envelope that binds the ciphertext to its entity id (AAD) and a `seshatctl` re-key command? Today: no rotation, no AAD. | Not now. | Default in force. |

## MU (Multi-user)

Written 2026-11-19. The owner said "implement M9 and MU respectively, but in sequence"; the defaults of `docs/ideas/multi-user.md` section 7 are in force until the owner answers (contract: `docs/handoffs/mu-contracts.md`, ADR-0116). Everything ships behind `SESHATLAS_MAX_USERS`, default 1, until MU.6.

| # | Question | Default in force | State |
|---|---|---|---|
| MU-1 | Target: a few trusted people with private journals (a), or staff sharing one client book (b)? | a | Default in force; (b) is a separate workspace design. |
| MU-2 | Admin passphrase reset: a reset link (the admin could take the account over) or the member's recovery code (a lost code locks the data)? | Reset link. | Default in force. |
| MU-3 | May members import packs themselves? | No, admin only. | Default in force. |
| MU-4 | Login by username or by email address? | Username. | Default in force. |
| MU-5 | Default `SESHATLAS_MAX_USERS` after MU.6: 10 with the People section visible, or 1 until the operator raises it? | 10 after MU.6 passes. | **Applied 2026-11-19** (MU.6 left no HIGH or MEDIUM open); `SESHATLAS_MAX_USERS=1` restores the one-person diary. The owner may change it. |
| MU-6 | Per-person storage quota default? | None, with a free-disk guard (refuse uploads under 1 GiB free). | Default in force. |
| MU-7 | Removing a person: disable first, then an explicit purge, or one step? | Two steps. | Default in force. |
| MU-8 | Confirm P7 as designed: the admin sees only metadata, and the UI says the operator can still read the files. | Yes. | Default in force. |
| MU-9 | The operator's `SESHATLAS_MCP_ENABLED` (true or false) decides MCP for EVERY account and locks both switches (MU.4 deviation: otherwise every existing deployment and test would go quiet at upgrade). Unset, an administrator allows MCP for the instance and each person turns it on for themselves. Should `true` leave each person's own switch in force? | Operator value decides both levels. | Default in force; the owner may change it. |
| MU-10 | The per-account MCP cap is 1200 calls a minute over all of a person's apps; it never lowers one app's own limit. The contract names the cap, not the number. | 1200. | Default in force. |
| MU-11 | The login throttle's global counter applies only to unknown usernames (contract 3.4, plan T4). After 20 failures on unknown names, unknown names answer 429 while known names do not: a small existence oracle for usernames, accepted for a handful of trusted people. Remove the global counter, or accept? | Accept; reviewed in MU.6. | Default in force. |
| MU-12 | The reset link makes an administrator able to take over an account (plan 3.3). The UI says so in the invite dialog and DEPLOY.md will. Any further control wanted (for example a delay, or the member's confirmation)? | None. | Default in force. |
| MU-13 | MU6-1: a reset link now needs the administrator's passphrase (contract 3.6 and MU-12 said none). Keep? Cost: one more field in the People dialog and a body in the API. | Keep: it closes the one way a stolen administrator cookie reached another person's journal. | Applied 2026-11-19; the owner may change it (the MU6-1-only hunks are listed in `docs/handoffs/mu-6b-status.md`). |
| MU-14 | MU6-11: the cookie API's per-account soft bucket of contract 3.16 (600 a minute) and a tighter one for routes that spend Argon2 (`POST /api/session/passphrase`) are not built. Build them as a follow-up? | Yes, small follow-up; it does not block 10 (trusted people). | Open (LOW). |
| MU-15 | "Download my data" streams now; the 512 MiB cap existed because the zip lived in memory. Keep the cap (the operator exports bigger ones with `seshatctl users export`) or raise it? The download also leaves out the packs. | Keep the cap; no packs. | Default in force. |
| MU-16 | With the default of 10 a sole administrator sees "Delete my account", which always answers `LAST_ADMIN`. Hide the button while the account is the only active administrator? | Leave it (the refusal is clear). | Default in force. |
| MU-17 | M9-14 (offline cache of the person page): multi-user adds no exposure (a user switch clears the caches); what is left is the old same-person, same-device question. | Keep the offline person page. | Default in force. |
| MU-18 | After 20 failures at unknown names a new name can be told apart from a real one, and failed logins at a known name also hold that account's step-up for the back-off (extends MU-11). Accept both, or give step-up its own throttle key and drop the global counter? | Accept (a few trusted people; usernames are not secrets). | Default in force. |
| MU-19 | The first sign-in on a browser with no `last-user` record inherits the un-namespaced keys a previous person left there before MU.3 and clears no cache (needs a shared browser and the second account signing in first). Accept for the one-time upgrade, or clear unless the signing-in account is the instance's sole account? | Accept (LOW, one-time). | Default in force. |
| MU-20 | The quota is API only (`PATCH /api/people/:id`, `PUT /api/instance-settings`); no screen sets it. Add one? And the delete dialog says "the last 7 backups are kept by default" even if `backup_keep` was changed: make it read the setting? | No screen yet; fix the wording to name the setting. | Open (LOW). |

## MM (More methods)

Written 2026-11-24. The plan is `docs/ideas/more-methods.md` (section 11 has each question in full). Nothing is built and the owner has not answered, so the defaults below are recommendations, not "in force". MM-1 was answered on 2026-11-18.

| # | Question | Recommended default | State |
|---|---|---|---|
| MM-1 | The RoxyAPI SDK as a menu of methods, never an API. | Catalogue only; the API is never called. | **Answered 2026-11-18.** |
| MM-2 | Scope and order. | MM.0, then MM.1 and MM.2, MM.3, MM.4, MM.5, then MM.6 and MM.7; or only the thinnest cut (MM.0 to MM.3b, about 23 to 30 agent-days) first. | Open. |
| MM-3 | SPEC edits (yours). | I draft the exact text in `docs/handoffs/mm-spec-proposal.md`, you authorise the round; MM.1 needs none except E10 (I Ching English text). | Open. |
| MM-4 | Biorhythm, Vastu, Ayurveda. | Parked. | Open. |
| MM-5 | Chinese almanac block (建除, 二十八宿, 冲, 九星, 太岁). | Facts only, off by default; 宜忌 and 彭祖百忌 not shown. | Open. |
| MM-6 | Date finders (择日, "best day for X"). | Never built (P1: it would suggest a date). | Open. |
| MM-7 | New systems on or off by default. | Every new provider off until switched on in Settings (a reading provider also needs the operator's list); built-in packs install like any pack. | Open. |
| MM-8 | Names for numerology and gematria. | A Latin spelling the person types; no automatic romanisation; numbers travel whenever `keep_birth_data` lets a chart travel; 五格 outside the plan. | Open. |
| MM-9 | Human Design wording and licence. | Numbers and ids; names and the type, authority, profile and definition labels only if their licence is confirmed; no keynotes or strategy text. | Open. |
| MM-10 | Dream dictionary source. | A small curated neutral set with a cited source each. | Open. |
| MM-11 | Crystal wording. | Associations with a certainty label; no health claim. | Open. |
| MM-12 | Vedic scope. | MM.5a to 5e; Shadbala and the yoga catalogue later. | Open. |
| MM-13 | Vedic and bodygraph pictures. | Square layouts right after MM.5a; bodygraph later. | Open. |
| MM-14 | Places data: a bundled asset or a `places` pack kind. | A bundled asset first (no SPEC edit); a pack kind (several gazetteers, a SPEC edit, 4 to 6 more days) if you want it. | Open. |
| MM-15 | Place in the order. | MM.0 to MM.3b any time (they do not touch the entity domain); MM.3c and MM.7 after the entity-transfer work lands; the rest at your pace beside M10 and M11. | Open. |
| MM-16 | Name of the milestone. | "More methods", `MM`. | Open. |
| MM-17 | KP horary (a typed number 1 to 249). | Parked until the owner chooses where the number lives and the no-prefill rule is designed. | Open. |
| MM-18 | Feng Shui facing and magnetic declination. | Taken as measured; no declination model. | Open. |
| MM-19 | Bundle the Swiss fixed-star file `sefstars.txt`. | Yes, after its licence and use are confirmed (a decision like ADR-0057). | Open. |
| MM-20 | Release shape. | Each slice ships alone behind its Settings switch. | Open. |
| MM-21 | Verdict-adjacent facts (dosha names, koota totals). | Geometry as rule-held lines without the pattern name; points per koota with no total. | Open. |
| MM-22 | The dated event list (a window the person names, no score). | Built. | Open. |
| MM-23 | The tradition's value-laden names (建除 破 and 危, Rahu Kaal, choghadiya, Eight Mansions, three killings, karmic debt). | Shown as plain names with no added sentence; the owner draws the line system by system. | Open. |
| MM-24 | Optional `source` and `certainty` on a deck meaning (Appendix A.3). | No (keep them in the guide pack and `ATTRIBUTION.md`). | Open. |

## ET (Entity transfer)

Written 2026-11-24. The owner asked for the transfer of one entry on 2026-11-23 and answered five design questions; the answers and every decision are in ADR-0117 (contract: `docs/handoffs/et-contracts.md`, index: `docs/handoffs/et-status.md`, review: `docs/security-review.md` section "ET Entity transfer"). Everything below is built as the default in force. Each row says what would change if the owner decides otherwise. The wording of the screens is in `docs/WORDING-REVIEW.md`.

| # | Question | Default in force | State |
|---|---|---|---|
| ET-1 | A merge is not remembered. When a person merges an incoming entry (usually a placeholder) into one of their own entries, the next import of a fresh export of the same entry proposes "create" for it again, because its id is free here. A mapping table would make that import merge by itself. | Not remembered: the person decides again. A story already merged is not added twice (same date and text), aliases and links are unions, and a reading already here is never imported twice, so what a repeat can duplicate is an entry created under a new id. | Default in force. If remembered: a new table with `user_id` (migration, cross-user recipe, a way to forget a mapping, a rule for a mapped entry that was deleted since). |
| ET-2 | Revision history does not travel (an earlier snapshot holds an earlier querent and old text, so someone who left the reading would still be named). Should an import of one's own file carry it? | No. An imported reading starts from its current state; its `revision` counter is kept, with no rows behind it, and the next edit is the next number. | Default in force. If carried: the placeholder scrub must walk every snapshot (the leak test grows), and an import of a hostile file could plant history. |
| ET-3 | Text an agent wrote arrives `pending` whatever the file says (P10), so a person must accept it again. Relax this for an import of one's own file? | Pending (contract 4.5 said "carried as it is"; the review ET4-3 changed it). A text whose author type is `human` keeps its status, and the app cannot tell a file that lies about the author: the downgrade trusts `author.type` as the file states it, so a file that labels model text `human` keeps its status, and the person sees the count of agent texts only for those labelled as agents. | Default in force. If relaxed: the file's word on status would have to be believed, which lets a crafted file plant accepted text; the safe version needs a signature from this instance, which is not designed. |
| ET-4 | Consent: a refusal is kept, a grant is reset to "not recorded". This narrows your answer 5 ("reset"), because `null` means "not required" for an entry that is not a client, so resetting a refusal would let a person who said no be sent to a model. Keep? | Refusals kept (`CONSENT_REFUSAL_KEPT`), grants reset (`CONSENT_RESET`), the history comes along either way. | Default in force; **the owner has not been asked**. If everything is reset: an imported entry that refused becomes exportable until someone notices; a safe version would need a new "not recorded" state that blocks exports, which touches the consent gate. |
| ET-5 | Client sessions (`kind: session`) never travel: export leaves them out, import skips them. A practitioner who moves a client to another instance gets the client entry (with Professional on and the same key for the contact) and none of the sessions. | No sessions. | Default in force. If moving a client is wanted: a separate path with its own consent step and its own warnings (fees, booking references and what the client was told are in a session), probably built from the subject-access zip. Not designed. |
| ET-6 | A retry of an account-to-account move on one instance, or a second import of the same file, is warned (`ALREADY_IMPORTED`, keyed on the zip's SHA-256 in this account's audit rows), not prevented. A fresh export has a new hash (`exported_at` is in the manifest), so a re-export is not recognised. | Warn only; never block. | Default in force. If prevented: block on the hash (a person may want to import it again on purpose), or key the check on the root id and the reading ids instead of the file's bytes; ET-1's table would solve it as well. |
| ET-7 | Photos are decoded and re-encoded on every transfer, like an upload: lossy, new hashes, metadata gone. After several moves a photo can look worse. | Always re-encode (nothing a file says about a photo is believed). | Default in force. If a photo this app already made could pass unchanged: the importer would have to trust it or prove it, and it cannot prove it without decoding; not designed. |
| ET-8 | **Found on the way, older than ET:** the entity purge does not scrub `location.name`, tags, an interpretation author's name or `trailer_error` (the transfer export does). The purge now also scrubs a prediction's `horizon.relative` (shared walker). Widen the purge to the four others? | Not widened; purge behaves as before apart from the horizon. | Default in force. If widened: a change to a destructive action, so the purge dialog's warnings (decision 8) and tests change with it. |
| ET-9 | CLI commands for transfer (`seshatctl`) are not built; the API and the web cover it. | None. | Default in force. If built: the instance-wide import slot lives in the server process, so a CLI run on the data folder would not see it and needs its own rule; an `--as` account as in `import mirror --as`. |
| ET-10 | `prefer: theirs` replaces the person's own values and cannot be undone except by editing them back, because an entry has no revision history in this app. The dialog says so before the import. Add an undo? | No undo; the warning stands. | Default in force. If added: a copy of the replaced values has to be kept somewhere (the audit rows hold counts only, by rule), so it needs an entry revision store of its own. |
| ET-11 | zh-CN wording for a placeholder: 占位条目 (an entry that stands in; the ET.3 writer's choice, and distinct from the purge dialog's 占位代码, which is a code) or 替身 (shorter, used in the explanatory sentences, but it reads as a person's double and a placeholder can stand for an organisation or a place). | 占位条目 as the term, 替身 in running text. | Open: needs the owner (the strings are in `docs/WORDING-REVIEW.md`). |
