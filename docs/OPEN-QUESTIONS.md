# Open questions for the owner

Collected 2026-11-05 from the repo as it stood that day. Answered items stay in the list, with the answer and where it is recorded,
so this page does not go stale. Wording questions are in `docs/WORDING-REVIEW.md`, not here.

Sources: the owner-question lists in `docs/security-review.md`, section 10 of `docs/ideas/m11-postgres.md`, `docs/AGENT-RULES.md`,
the handoff status files with owner asks, and section 5 of `docs/TRYING-IT-OUT.md`. Also read, because they hold owner questions:
`SPEC.md` section 17 and the README "Licence" section (both read only).

**M11 is parked by the owner on 2026-11-05.** The plan and its questions are kept below. Nothing needs answering until M11 is
unparked. This comes from the brief for this page; `docs/ideas/m11-postgres.md` and AGENT-RULES decision 21 do not say so yet.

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
| M10-1 | Multi-user from day one? | Single user, with `user_id` kept in the schema. | Answered 2026-11-05: yes, preferably from day one. Being planned: docs/ideas/multi-user.md (not built). | SPEC.md section 17, question 7; TRYING-IT-OUT.md section 5 |
| M10-2 | Not a question, but open: J5, MCP read tools past about 1,000 people (LOW). | Fix as M10 hardening (decision 21). | Open finding. | security-review.md, M4.1 review, J5; AGENT-RULES 21 |

## M11 (parked by the owner on 2026-11-05)

The eight questions are copied in full from `docs/ideas/m11-postgres.md`, section 10, with their defaults. Status for each: **open**
(parked; no answer needed until M11 is unparked).

1. Is the motive NAS/Kubernetes volumes or a shared database host, rather than "managed backups"? **Default: run the 2-3 day spike, then decide.** (yes = spike / no = do only the smaller things in 1.3 and park M11)
2. Support Postgres 16, 17 and 18 only (tested on 16 and 18)? **Default: yes.**
3. Is it acceptable that purge on Postgres is a logical delete plus a table rewrite, with a plain warning, instead of the forensic guarantee SQLite gives? **Default: yes** (a); or block purge on Postgres (b).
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
| G-4 | Project licence: MIT, Apache-2.0 or AGPL-3.0? | None given. | Answered 2026-11-05: AGPL-3.0 (written as `AGPL-3.0-only`; say if you want "or later"). **2026-11-06: the owner chose "or later", `AGPL-3.0-or-later`, ADR-0059.** The Swiss Ephemeris is allowed. README still says "To be decided": yours to edit. | README.md, "Licence"; SPEC.md section 17, question 13 |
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

| # | Where | Change |
|---|---|---|
| S-1 | SPEC.md lines 1649, 1719, 1969, 2643 (ADR-0053) | Horseshoe-7 and cross-6 are confirmed built-in packs: drop the "unconfirmed" / placeholder wording. |
| S-2 | SPEC.md section 17 | Record the 2026-11-05 answers (questions 1-7, 9, 12, 13), and that 8, 10, 11, 14 are answered later. |
| S-3 | README.md lines 136-138 ("## Licence", "To be decided...") | Replace with "AGPL-3.0-only, see `LICENSE` and `docs/LICENSING.md`". The repo now has the `LICENSE` file and `"license": "AGPL-3.0-only"` in every package.json; say if you want "or later". (2026-11-06: the owner chose "or later"; the fields now say `AGPL-3.0-or-later`, ADR-0059.) |
| S-4 | SPEC.md lines 2652 (section 17, question 13) and 2406 (Swiss Ephemeris "flag the licence in the ADR") | Mark answered: AGPL-3.0, Swiss Ephemeris allowed under its AGPL option. |
