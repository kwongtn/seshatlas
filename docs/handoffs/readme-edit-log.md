# README.md edit log (2026-11-06)

The owner authorised one editing pass over `README.md` (docs/AGENT-RULES.md normally forbids it). The original is commit
`abd80c2`, so `git diff -- README.md` shows exactly this pass: 13 targeted edits, 47 lines added, 15 removed, file now 174 lines
(was 142). No formatter was run. The owner's wording and structure were kept; sections were extended, not rewritten.

## What changed

Line ranges are in the README after the edit.

| Lines | What changed | Why / source |
|---|---|---|
| 5 | Status: "Nothing is implemented yet" and the pointer to `docs/spec/` replaced by: work in progress, not released, M0 to M6.1 built and tested, not yet checked on a real phone, a Linux host or a hosted LLM service, `SPEC.md` is the source of truth and an ADR records any deviation. | IMPLEMENTATION.md section 1 (milestone table); TRYING-IT-OUT.md section 5 (what is not verified); `docs/spec/` is an empty directory and the spec is `SPEC.md`. |
| 36 | Principle 2: added "Charts are calculations, and the app writes no interpretation text." | P2 in AGENT-RULES and SPEC (the app never authors interpretation); charts now exist and say "a calculation, not an interpretation" (TRYING-IT-OUT item 22). |
| 38 | Principle 4: built-in content includes the method packs and the chart-data tables for 紫微斗数, 八字 and Western astrology; several packs can serve one method and the person chooses the active one. | Decision 24/25 (ADR-0045, ADR-0052); memory note "pluggable by design"; CHART-DATA-PACKS.md. |
| 73 | MCP: "MCP is off until you switch it on in Settings." | Decision 11 (off by default, ADR-0029); MCP-CLIENTS.md. |
| 90 | Architecture, calendars and charts: `lunar-javascript` corrected to `lunar-typescript`; iztro no longer "(planned)"; Swiss Ephemeris (sweph) added for Western houses. | `packages/core/package.json`, `apps/server/package.json`; LICENSING.md "Swiss Ephemeris". |
| 92 | Architecture, deployment: Compose "with" Caddy, plus Kubernetes manifests. | `deploy/kubernetes/`, DEPLOY.md recipe 3 (dry-run checked only). |
| 94-110 | Repository layout: removed "(planned)", added `e2e/`, Kubernetes manifests under `deploy/`, `SPEC.md`, `docs/`; replaced `docs/spec/` with `SPEC.md`. | The tree exists; `docs/spec/` is empty; `e2e/` exists. |
| 114-131 | Roadmap: one intro line (M0 to M6.1 built, rest planned, M11 parked); added M6.1; MU placed after M6.1; new numbering M7 Chart images, M8 Beginner mode, M9 Professional (old M7 text kept), M10 Hardening (offline writes, Helm chart, CIMD and DPoP), M11 Optional PostgreSQL (parked, `docs/ideas/m11-postgres.md`). | The brief's new numbering; IMPLEMENTATION.md section 1; AGENT-RULES decisions 14, 21, 24, 25; `docs/ideas/multi-user.md`. |
| 133-142 | New "Running it": Node 22+, `corepack pnpm install`, `SESHATLAS_DEV_PASSPHRASE=... corepack pnpm dev`, http://localhost:5173, then pointers to `docs/TRYING-IT-OUT.md` and `docs/DEPLOY.md` (Docker, Compose with Caddy, Kubernetes manifests; exactly one instance on a local disk). | package.json `dev` script; apps/server/README.md (dev passphrase is development only); TRYING-IT-OUT section 1; DEPLOY.md "contract of the image". |
| 146 | Configuration: added a pointer to `apps/server/README.md` (the variables the server reads today). | apps/server/README.md "Environment". |
| 150 | Languages: UI now English, 简体中文 and 繁體中文; Malay and Japanese still "prepared"; Traditional Chinese is machine converted and not yet read by a native reader. | Decision 24 (ADR-0044); TRYING-IT-OUT item 19; WORDING-REVIEW.md. |
| 152-162 | New "Documentation" link list (the README had none). All 9 targets checked to exist. | Brief item 5. |
| 166 | Attribution: "`ATTRIBUTION.md`" made specific: the deck's file, `packages/packs/decks/rws-1909/`. There is no root `ATTRIBUTION.md`. | `find . -name 'ATTRIBUTION*'`. |
| 170 | Licence: "To be decided" replaced. AGPL-3.0 (`AGPL-3.0-only` for now), full text in `LICENSE`, `docs/LICENSING.md`, a modified server run for others must offer its source, `SESHATLAS_SOURCE_URL`, packs keep their own licence, Swiss Ephemeris used under its AGPL option. | OPEN-QUESTIONS S-3 and G-4; decision 25; LICENSING.md. |

## Not applied

- Features (v1) list left alone: no new bullet for charts, packs or backups. The Roadmap and Principle 4 already say it, and the owner wrote that list.
- "One write tool" in the MCP feature bullet (line 59) was not re-verified against the current tool list. Left as is.
- Architecture "Node.js 22 LTS": the repo needs Node 22 or newer and the Docker image uses Node 24, so the row is not wrong. Left.
- "Both are verified at build time" (Attribution) is not something I could confirm. Left.
- Privacy section: not extended with decision 13 (redaction of unlinked names in your own exports, with a toggle) or the encrypted-backup indicator. Details, not front-door material.
- Roadmap M10: J5 (MCP read tools past about 1,000 people) is left out as too small for a README line.
- M7 and M8 are described in the brief's words only. No document defines them yet, so I added no detail.
- Encrypted backups were removed from the old "Hardening" line because they are built (optional `age` encryption, TRYING-IT-OUT section 4). That is a correction, not a decision; say if you disagree.
- SPEC.md edits (OPEN-QUESTIONS S-1, S-2, S-4 and the M6-x rows) are not README work and were not touched.

## Questions for the owner

1. Licence: `AGPL-3.0-only` or `AGPL-3.0-or-later`? The README says "only, for now". Switching means the `package.json` fields, the About text, the OCI label and `AboutInfo.license` (LICENSING.md, last section).
2. MU is placed between M6.1 and M7, as in IMPLEMENTATION.md. With the new numbering, should it come before M9 Professional (the multi-user plan recommends that) or somewhere else?
3. M7 Chart images: a Western chart wheel is already drawn on the natal tab (TRYING-IT-OUT item 31). Is M7 the wheel for all charts plus interactivity and exports? Say so and I will reword the line.
4. M8 "backstories": backstories of what (cards, methods, terms)? Used as given.
5. Old numbering is still in other documents and now conflicts with the README: IMPLEMENTATION.md section 1 (M7 Professional, M8, M9), AGENT-RULES decisions 14, 21, 24 ("M8", "M9"), DEPLOY.md ("Helm chart: not built (M8)", "PostgreSQL storage (M9)"), TRYING-IT-OUT section 5, OPEN-QUESTIONS headings, and the title of `docs/ideas/m11-postgres.md` ("M9 ideas", though the file is already renamed). I did not edit them (not my files).
6. OPEN-QUESTIONS S-3 (README licence) is now done and can be marked so.
7. The empty directory `docs/spec/` is still there. Delete it, or move `SPEC.md` into it? The README points at the root `SPEC.md`.
8. Is the new "Running it" section (two commands) wanted? The README had no run instructions. The commands match package.json and TRYING-IT-OUT section 1; remove the section and keep the pointers if you prefer a shorter front door.
9. Status says "not released". Version is 0.0.0 and `private: true`, but it is your word to use.

## Round 2, 2026-11-06

A second authorised pass after the owner's decisions of the same day (`docs/AGENT-RULES.md` decision 27). Targeted edits only, no
formatter and no search-and-replace tool; `git diff f3ef9d3 -- README.md` shows exactly this round (5 hunks, 4 lines added, 4 removed).
Line numbers are after the edit; the file is still 174 lines.

| Lines | What changed | Why |
|---|---|---|
| 116 | Roadmap intro: "The rest is planned, and M11 is parked" is now "The rest is planned, in the order below." | M11 is planned again (decision 27 e). |
| 125-129 | MU Multi-user moved from after M6.1 to after M9 Professional, worded "planned, not built, and it comes after M9"; "Preferred from day one" dropped from the bullet (the plan page still says it). Order is now M7, M8, M9, MU, M10, M11. | Decision 27 d; SPEC 16. |
| 131 | M11 Optional PostgreSQL: "parked ... nothing is built" is now "planned, not built"; SQLite stays the default; a safe way to move from SQLite to PostgreSQL is a standing requirement that will be maintained over time. | Decision 27 e. |
| 170 | Licence: "version 3 (SPDX `AGPL-3.0-only` for now)" is now "either version 3 or any later version (SPDX `AGPL-3.0-or-later`)". The rest of the paragraph is unchanged. | Decision 27 c; ADR-0059; OPEN-QUESTIONS G-4. |

Answers to round 1 questions: 1 (licence) is "or later"; 2 (MU before or after M9) is after M9.

Not applied: the Features list and Status are unchanged. The 27 f decisions (bundled ephemeris data, consent line inside the person page,
chart language, About disclaimer) are details, not front-door text. M7 and M8 stay in the brief's words; their plans are linked from
the docs, not from the roadmap.

## Round 3 (2026-11-06, the owner asked for the new milestones in the README)

| Line | Change | Reason |
|---|---|---|
| 128-129 | Roadmap: two bullets added after M8, **M8.5 Learners' section** and **MRE Reverse engineer**, each "planned, not built" with a link to its plan in `docs/ideas/`. MRE says its place in the order is not set. | Decision 28; SPEC 16 rows added in `docs/handoffs/spec-edit-log.md` round 3. |

Not applied: Features, Status and Documentation are unchanged.
