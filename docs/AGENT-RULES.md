# Rules for every agent working on Seshatlas

Short, binding, and the same for everyone. The product brief is `docs/IMPLEMENTATION.md`; the spec is `SPEC.md`.
Be kind to the next person (or agent) who reads your work.

## Files you must not damage
- `SPEC.md` and `README.md` belong to the owner. Never modify them unless your brief says the owner authorised it.
  Authorisation is per round and lists the exact edits (2026-11-06, round 1: the build catch-up, commit `f3ef9d3`; round 2:
  the edits listed in decision 27; round 3: the edits listed in decision 28; round 4: decision 29; the rules round: decision 32; the original is commit `abd80c2`). Never run a formatter, linter `--write` or
  search-and-replace over `*.md` or `*.yaml` outside your own area (Biome skips them on purpose).
- Commits: work is committed as you go, with the procedure in "Commit as you go" below and nothing else. No other
  state-changing git commands (stash, checkout, reset, rebase, clean, `--amend`), and no push unless the owner asks.

## Commit as you go
The owner decided on 2026-11-06 that work is committed continuously, not left for a final batch. Every agent commits its
own finished area. The exact safe procedure (several agents share one working tree and one index):

1. Commit when your area's focused tests, Biome (on your paths) and typecheck pass. Not before, and not a half-done hunk.
2. Identity, on every git command that writes: `GIT_AUTHOR_NAME="Kwong Tung Nan" GIT_AUTHOR_EMAIL="tungnan5636@gmail.com"
   GIT_COMMITTER_NAME="Kwong Tung Nan" GIT_COMMITTER_EMAIL="tungnan5636@gmail.com" git commit ...` (env vars, not `git config`).
3. Stage and commit explicit paths, twice: `git add -- <path> <path>` then `git commit -m "<subject>" -m "<body>" -- <same paths>`.
   The trailing paths commit only those paths, even if another agent staged something else in the meantime.
4. Message: a Conventional Commit subject (`feat(web): ...`, `fix(server): ...`, `docs: ...`, `test(e2e): ...`), then a body of
   2 to 4 lines saying what and why, then the `Co-Authored-By` trailer from your own attribution instructions (the line your
   system reminder gives you; do not copy another agent's).
5. Never `git add -A`, `git add .` or `git add -u`. Never `--amend`, `--no-verify`, `reset`, `stash`, `checkout` or `clean`.
   Never push unless the owner asks.
6. If `.git/index.lock` exists, another git command is running: wait a few seconds and retry. Never delete the lock.
7. Do not commit a shared file that holds another agent's unfinished hunks (check `git diff -- <file>` first). Leave it for
   the orchestrator and say so in your report.
8. Never commit `.codex/` or `.mcp.json`, and never commit secrets, tokens, passphrases, `.data/` or `.env*` files.
9. After `corepack pnpm check` is green, the orchestrator sweeps up whatever is left uncommitted.

## Working in a shared tree
- Several agents edit the repository at the same time. Edit only what your brief says you own. Everything else:
  additive, minimal edits only, and **read the file again right before you edit it**.
- Run Biome only on your own paths: `corepack pnpm exec biome check --write <paths>`. Never `biome --write .`.
- Use `corepack pnpm ...` (pnpm 12 via Corepack). Add dependencies with `corepack pnpm --filter <pkg> add <dep>`;
  if the lockfile is busy, wait and retry. Native modules need `corepack pnpm approve-builds <pkg>`. Check versions
  with `npm view <pkg> version` and read the CURRENT docs: your training data is older than the libraries.
- `corepack pnpm check` must pass for your area when you finish. If it fails only in a file that is clearly
  another agent's work in progress, ignore that and say so in your report.
- Database schema changes (Drizzle) go through a lock, because two concurrent `drizzle-kit generate` runs corrupt
  the numbering: `mkdir apps/server/drizzle/.lock` (it fails if someone holds it: wait 30 s and retry), then edit
  `apps/server/src/db/schema.sqlite.ts` (the hand-written schema), run `drizzle-kit generate`, check the new migration file, run the server tests,
  and `rmdir apps/server/drizzle/.lock` (also if something fails). Never edit an existing migration.
  Since M11 (ADR-0139) the same change, under the same `.lock`, also regenerates `apps/server/src/db/schema.pg.ts` (generated
  from `schema.sqlite.ts`, never edited by hand) and the backend switch `apps/server/src/db/schema.ts` (ADR-0146, also generated), and writes the matching PostgreSQL migration in `apps/server/drizzle-pg` with the
  same tag suffix: `corepack pnpm db:generate --have-lock --name <what>` does all of it while you hold the lock
  (`corepack pnpm db:generate` alone takes and releases the lock itself). `corepack pnpm check` fails when they drift.
- UI strings: add them to both `en` and `zh-CN` catalogs. Web tests live beside the code; browser tests in `e2e/tests`.

## Database portability (standing, 2026-11-06)
A safe move from SQLite to PostgreSQL must stay possible for the life of the project (decision 27 e, ADR-0060). It is
enforced by `corepack pnpm portability` (`scripts/check-sql-portability.mjs`, part of `corepack pnpm check`). The portable
subset and the reasons are in `docs/ideas/m11-postgres.md` section 4; the short form:
- New migrations and queries use only the portable subset: the Drizzle builder, text ids, RFC 3339 text or `*_ms` integer
  times, JSON as text parsed in TypeScript, `onConflict*` instead of `INSERT OR`, explicit `NULLS FIRST/LAST`, folding in
  TypeScript instead of `COLLATE` or case-insensitive `LIKE`. No `json_extract`/`json_each`, `rowid`, `strftime`/`datetime`,
  `PRAGMA`, `GLOB`, FTS5 SQL, virtual tables, triggers, views or generated columns.
- SQLite-only constructs are allowed only inside the named adapters (`db/open.ts` PRAGMA setup and driver, `db/schema.sqlite.ts`,
  `search/fts.ts` for FTS). Any other use needs an entry in `scripts/sql-portability-baseline.json` with a `reason` (why, and
  what replaces it in M11). The guard prints the exact line to add; a reviewer reads a new entry like a security exception.
  When you remove a use, lower its `max`. Never raise a `max` just to turn the build green.
- A schema change keeps `corepack pnpm check` green including the guard, and a new table or column uses only the column kinds
  in `schema.sqlite.ts` today (`text`, `integer`, `real`, `bool()`, `json()`). New data access is `async` and goes through the
  aggregate's repository module where one exists (stage 1 of `docs/ideas/m11-postgres.md` section 5.5).
- Postgres storage (driver, `schema.pg.ts`, `seshatctl db migrate`) is built in M11, which the owner started on 2026-12-09
  (decision 31). The only supported PostgreSQL version is 19.

## Product rules (from the spec; non-negotiable)
- P1 nothing draws, shuffles or picks; P2 the app never writes interpretation text; P10 every write to the record
  has a human origin, and an agent's text stays `pending` until the person accepts it. Every read surface returns
  only `status = 'accepted' AND deleted_at IS NULL` interpretations. `corepack pnpm guard` must pass.
- Security baseline: `docs/IMPLEMENTATION.md` section 6, `docs/security-review.md`, ADR-0014. Do not regress any
  of it. Privacy: never log names, text, tokens, passphrases or cookies.
- UI: calm, accessible (WCAG 2.2 AA, keyboard complete), en and zh-CN complete, honest copy, warn before anything
  irreversible and say what exactly will happen.

## Decisions already made by the owner (2026-11-01; do not re-ask)
1. zh-CN: Page is 侍从 (not 侍者); the Hermit is 隐士 (not 隐者).
2. horseshoe-7 and cross-6 stay "unconfirmed". 3. Deck licence `CC0-1.0 AND MIT` is fine.
4. Card names and meanings follow the interface language; if the deck has nothing in it, English; if not English,
   the first language in the deck's locale list. The user can also pick a card language separately.
5. A new reading defaults to the spread of the previous reading (per method). A user-set default comes later.
6. When creating a person, suggest aliases: the first name and, for several words, the initials.
7. Purging a person who is a querent/reader: the user chooses to replace them with a placeholder (first 8 hex
   characters of a sha256) or with "anonymous"; the UI warns what each choice implies.
8. Purge may also scrub `@Name` text in readings, with warnings about what that changes.
9. People who are not clients: the user chooses how they appear in exports.
10. Docker base image is not pinned by digest (follow patch releases).
11. (2026-11-04) MCP is OFF by default everywhere (server default, docker-compose) and is switched on/off in
    Settings (Connected apps). An explicit `SESHATLAS_MCP_ENABLED` env var is an operator override in either
    direction and locks the toggle. This deviates from SPEC §14.8 (default true): record it in an ADR.
12. OAuth with no `scope` defaults to a small non-personal set. More access is requested step by step: the app is
    refused with insufficient_scope, the owner sees a permission-request dialog (grant / deny), and the owner can
    also grant extra permissions proactively in the consent dialog and in Settings. Settings shows a permissions
    overview per app, plus a few joke permissions that are always denied ("Cook your lunch", "Mow your lawn").
    The jokes are UI only and are never real scopes.
13. Redaction of names of people who are NOT linked to a reading also applies to the owner's own pseudonymized
    exports by default, with a Settings toggle. It stays always-on for MCP apps.
14. Client ID metadata documents (CIMD) and DPoP sender-constrained tokens move to M10 or later. Dynamic client
    registration stays.
15. Accepting a pending interpretation needs a confirm step.
16. Backups: no nagging, but Settings shows an indicator whether backups are encrypted.
17. (2026-11-04, second round) OAuth loopback redirect URIs match on ANY port (RFC 8252 §7.3); scheme, loopback host and
    path stay exact. This is the default; `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=false` turns it off.
18. Powerful ("high" risk) permissions are NEVER pre-ticked: in the OAuth consent screen and in the permission-request
    dialog the owner must tick them on purpose. Low-risk ones may stay pre-ticked.
19. The consent screen and the permission dialog show where the app came from and when (registered / approved), using
    only a coarse network label, never a full IP address.
20. Redaction of names is case-insensitive. The only case-sensitive terms are ALIASES of 2-3 capital letters in one word
    ("AT", "JT"), because "at" would otherwise vanish from every sentence. A person's primary name is never case-sensitive.
21. J5 (MCP read tools past ~1,000 people) is an M10 hardening task. M11 (optional PostgreSQL storage) is planned; the
    ideation lives in `docs/ideas/m11-postgres.md`. Nothing of M11 is built before the owner approves the plan.
22. The owner runs a Docker replacement on this Mac: `docker` and `docker compose` work; use them to verify `deploy/` (image
    build, `caddy validate`, container smoke tests). It was OrbStack until 2026-12-09; since then it is **kiri** (decision 31).
23. (agent defaults, 2026-11-04; the owner has not objected) A returning app that already holds a powerful permission keeps it
    ticked at re-authorization (unticking would silently narrow live tokens). Upgrading widens existing loopback
    clients to any port (decision 17). See ADR-0035 and ADR-0036.
24. (2026-11-05) M11 (optional PostgreSQL) was PARKED by the owner, then planned again on 2026-11-06 (decision 27 e): the
    plan and its eight questions are in `docs/ideas/m11-postgres.md` and `docs/OPEN-QUESTIONS.md`. Method packs are pluggable: several per adapter, the person
    chooses the active one (ADR-0045). A Traditional Chinese UI language (`zh-TW`) is added instead of a Simplified
    rendering of classical I Ching text (ADR-0044). (M6 charts followed and is built.)
25. (2026-11-05, answers to SPEC section 17 and OPEN-QUESTIONS) Licence: the project is AGPL-3.0 (SPDX `AGPL-3.0-or-later` since
    2026-11-06, decision 27 c; first written `AGPL-3.0-only`); the Swiss Ephemeris may be used under its AGPL option. Charts: the famous conventional schools are
    implemented and selectable, the 辅星/杂曜/亮度 tables and aspect/orb/body data are YAML-replaceable chart-data packs, like the
    rest of the project (ADR-0051, ADR-0052). Names (`seshatlas`, `seshatctl`, `SESHATLAS_`), SvelteKit, the locale defaults and
    inline overlay editing are confirmed. Horseshoe-7 and cross-6 are confirmed as built-in packs (no "unconfirmed").
    LLM client priority: Claude first-class, then ChatGPT, Gemini, Grok. Hosting target: any container platform (docs/DEPLOY.md).
    Multi-user from day one is preferred (planning in docs/ideas/multi-user.md; not built). Reminder channels: keep in view, not now.
    The permission dialog asks twice for powerful permissions; the "never" list's real rule gets a humorous "not a joke" mark.
    M5 open items take the recommended defaults. SPEC section 17 questions 8, 10, 11, 14: the owner will answer later.
26. (2026-11-06) Milestones renumbered: new M7 chart images and new M8 beginner mode were inserted; old M7/M8/M9 are now
    M9/M10/M11. Decision 21 and 24 refer to the old M8/M9 = now M10/M11. The owner asked for commits and for SPEC/README
    edits on this date (the "only the committer agent commits" part is replaced by decision 27 a).
27. (2026-11-06, second message from the owner)
    a. Commit as you go: work is committed continuously by whoever did it, with the procedure in "Commit as you go" above.
    b. M7 (chart images) and M8 (beginner mode): every default in `docs/ideas/m7-chart-svgs.md` section 13 and
       `docs/ideas/m8-beginner-mode.md` section 9 is accepted. Neither is started; the owner said not to start M7 or later yet.
       The M8 plan's order stands: M8.0 (the toggletip component) before M7, the charts glossary (M8.4) after M7.
    c. Licence: AGPL-3.0 OR LATER, SPDX `AGPL-3.0-or-later`, replacing `AGPL-3.0-only` (code and `docs/LICENSING.md` follow).
    d. Multi-user (MU) comes AFTER M9 (professional), no longer "recommended before M9". Consequence: M9's tables and routes
       carry `user_id` scoping from the start (the hooks SPEC already asks for: `user_id`, `channel`, `status`, `deleted_at`)
       so MU is added without a rewrite. See `docs/ideas/multi-user.md`, "Consequences of building MU after M9".
    e. A safe migration pathway from SQLite to PostgreSQL is REQUIRED and is MAINTAINED for the life of the project. M11
       (optional PostgreSQL) is therefore planned, not parked; the design and the portability rules are in
       `docs/ideas/m11-postgres.md`. SQLite stays the default. Milestone order: ... M9 Professional, MU Multi-user, M10
       Hardening, M11 Optional PostgreSQL.
    f. Product decisions made with the owner's requests of the same round: the Swiss Ephemeris data files are bundled in the
       server (plus a link for more years; no download at runtime); the person's consent status line lives inside the person
       page with inline Change and History buttons (no separate section); birth charts have their own language setting,
       independent of the interface language; the About page carries a disclaimer that the app is vibe-coded, may contain
       discrepancies, and that pull requests and issues are welcome at the GitHub page (the address is a placeholder).
    SPEC.md and README.md edits for this decision are authorised for exactly these points: the licence wording, milestone
    order and the MU and M11 rows, the section 17 note on question 7, one sentence on the PostgreSQL migration path in 14.1.
28. (2026-11-06, fourth message from the owner)
    a. Plans exist for two new milestones, M8.5 Learners' section (`docs/ideas/m8-5-learners-section.md`) and MRE Reverse
       engineer (`docs/ideas/mre-reverse-engineer.md`). Nothing of either is started, and the owner still says not to start M7
       or later until told.
    b. Answers: M8.5 has a sandbox with fictional sample charts by default, a real person only as an explicit opt-in; saved
       scenes come after v1. The finer time layers 流时, 流分 and 流秒 are optional and off by default, with a "not in common use"
       label for 流分 and 流秒 (an extension by analogy). The default scene time is now, and the scene follows the real clock live
       while the detail layers are on. Lessons are an optional file in M8's guide pack kind. At the very END of the project users
       will be able to generate their own YAML files (pack authoring; not a numbered milestone). The M7 amendments A1-A10 asked
       for in the M8.5 plan are NOT requested now: the orchestrator must raise them once M7 is finished. MRE: location is input
       only; any input is accepted as a start; slice 1 is hard-fact narrowing, then soft techniques; the significator tables are
       P2-safe pack data shown as "rule held"; it computes in a browser Web Worker if possible, else on the server, with a setting
       to disable server-side compute (preparation for a hosted service), and always shows a warning and a compute-time estimate
       first.
    c. SPEC.md edits for this decision are authorised for exactly four points: the M8.5 and MRE rows in section 16 with a
       sentence in the numbering note; the `rectification` adapter and `questionnaire` input kind in 6.6 and Appendix A.9; the
       `cases/` area in 14.3; an optional `reliability` enum on `EntityBirth` (5.9 and Appendix A.10). MRE's place in the order
       relative to M9 is still open (the owner sets it).
29. (2026-11-08) The owner said "proceed with M8" (all plan defaults stand, see decision 28 for the numbering of its slices) and
    authorised the guide pack kind edit round: all fifteen edits E1 to E15 of `docs/handoffs/m8-spec-guide-proposal.md`, applied exactly
    as drafted (new SPEC section 6.10, Appendix A.12 to A.14, settings fields, the mirror `guides/` line, the M8 row and numbering note,
    vocabulary), logged in `docs/handoffs/spec-edit-log.md`. Nothing else in SPEC.md or README.md is authorised. The M7 amendments A1
    to A10 asked for in the M8.5 plan were raised with the owner: decided later, when M8.5 starts.
30. (2026-11-10) The owner said "proceed with M8.5" and, after the L0 measurements (ADR-0089), "defaults ok" to the orchestrator's
    table for the M7 amendments: ADOPT A1 (the wheel takes a reference layer drawn as a ghost; additive, keys prefixed); do NOT adopt
    A2 (numeric nodes and rotate group), A3 (`diffScenes`), A4 (payload from samples) or A5 (stable label layout; revisit if label
    swaps bother the owner); A6 is done lab-side (a bare `SceneSvg` while scrubbing), not as an M7 amendment; A7 to A10 are decided when
    L6 (the time stack) starts, with its own numbers. The plan's open questions take their recommended defaults. The SPEC edit round for
    `relations.yaml` and `slices.yaml` (12.8) and the `lessons` and `sandbox` files of the guide kind is NOT authorised yet.
31. (2026-12-09) The owner said "According to the specs, please do M11" and approved the plan in `docs/ideas/m11-postgres.md`
    (decisions 21 and 24 held M11 back until then; M10 is not built, and M11 starts anyway at the owner's word).
    a. PostgreSQL **19** is the only supported PostgreSQL version: tests, CI, compose, docs and the migration tool. Older
       versions only if something we need exists only there (none found; checked in `docs/handoffs/m11-status.md`). In
       general only the latest and greatest version of everything we add is supported, where possible. This answers plan
       question 2 (it said 16, 17 and 18) and drops the two-version CI matrix.
    b. The container runtime is **kiri** (the `docker` CLI on the `kiri` context), not OrbStack.
    c. Accuracy and speed matter. Sub-agents nest to any depth; the model follows section "Sub-agents and models" (Sonnet
       with the advisor by default, Opus only for difficult work: the owner's later word of 2026-12-09, after the usage
       limit was hit). The owner may be asked anything that is genuinely unsure.
32. (2026-12-22) The owner said "go, commit the regroup code as part of the app" after the plan in `docs/ideas/rules-packs.md` and
    authorised the SPEC edit round of `docs/handoffs/rules-spec-proposal.md`: exactly E1 to E4, applied as drafted (the `rules`
    adapter in 6.6, `input_kind: none` in Appendix A.9, rule matches in 10.5, regrouping in 7.7). Nothing else in SPEC.md or
    README.md is authorised; the `rule:` filter key and statistics over matches are NOT authorised yet.
Not decided yet (keep current behaviour): mirror and trashed readings, deselecting predictions at paste time.

## Sub-agents and models
Accuracy and speed matter, and so does the usage limit (owner, 2026-12-09, the same day the limit was hit with Opus agents
running in parallel). **Default to Sonnet 5.5 and have the sub-agent use the `advisor` tool** (a stronger reviewer model:
before substantive work, when stuck, before declaring done). **Opus 5.5 or Fable 5.2 only for difficult work:** design,
concurrency- or security-sensitive code, and independent review of someone else's work. **Haiku 5.5** for data
collection (search, reading, inventories, running commands). Sub-agents may spawn sub-agents of their own, to any depth;
give each these rules and `AGENTS.md`, section "Subagents". After a usage limit, resume interrupted agents a few at a
time. This replaces the 2026-11-01 rule (cheapest model) and the first 2026-12-09 rule (any model by difficulty, tokens
no concern).

## Done means
Tests for the behaviour (unit/integration, plus a browser test for UI flows), `corepack pnpm check` green for your
area, docs/ADR updated for notable decisions, and a final report (under 300 words): what is done, what is deferred,
deviations, risks, what another area must do, and any question that really needs the owner.
