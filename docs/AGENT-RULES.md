# Rules for every agent working on Seshatlas

Short, binding, and the same for everyone. The product brief is `docs/IMPLEMENTATION.md`; the spec is `SPEC.md`.
Be kind to the next person (or agent) who reads your work.

## Files you must not damage
- `SPEC.md` and `README.md` belong to the owner. Never modify them unless your brief says the owner authorised it
  (2026-11-06: one editing round, already done; the original is commit `ebb9cee`). Never run a formatter, linter
  `--write` or search-and-replace over `*.md` or `*.yaml` outside your own area (Biome skips them on purpose).
- No git commits, no state-changing git commands (stash, checkout, reset, rebase, clean), unless your brief makes you
  the committer. The owner asked for commits on 2026-11-06; commits are made only by the committer agent, as
  `Kwong Tung Nan <tungnan5636@gmail.com>`, staging explicit paths only.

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
  `apps/server/src/db/schema.ts`, run `drizzle-kit generate`, check the new migration file, run the server tests,
  and `rmdir apps/server/drizzle/.lock` (also if something fails). Never edit an existing migration.
- UI strings: add them to both `en` and `zh-CN` catalogs. Web tests live beside the code; browser tests in `e2e/tests`.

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
22. The owner runs OrbStack as the Docker replacement: `docker` and `docker compose` work on this Mac; use them to verify
    `deploy/` (image build, `caddy validate`, container smoke tests).
23. (agent defaults, 2026-11-04; the owner has not objected) A returning app that already holds a powerful permission keeps it
    ticked at re-authorization (unticking would silently narrow live tokens). Upgrading widens existing loopback
    clients to any port (decision 17). See ADR-0035 and ADR-0036.
24. (2026-11-05) M11 (optional PostgreSQL) is PARKED by the owner: build nothing, keep the plan and its eight questions in
    `docs/ideas/m11-postgres.md` and `docs/OPEN-QUESTIONS.md`. Method packs are pluggable: several per adapter, the person
    chooses the active one (ADR-0045). A Traditional Chinese UI language (`zh-TW`) is added instead of a Simplified
    rendering of classical I Ching text (ADR-0044). (M6 charts followed and is built.)
25. (2026-11-05, answers to SPEC section 17 and OPEN-QUESTIONS) Licence: the project is AGPL-3.0 (SPDX `AGPL-3.0-only` until the
    owner says "or later"); the Swiss Ephemeris may be used under its AGPL option. Charts: the famous conventional schools are
    implemented and selectable, the 辅星/杂曜/亮度 tables and aspect/orb/body data are YAML-replaceable chart-data packs, like the
    rest of the project (ADR-0051, ADR-0052). Names (`seshatlas`, `seshatctl`, `SESHATLAS_`), SvelteKit, the locale defaults and
    inline overlay editing are confirmed. Horseshoe-7 and cross-6 are confirmed as built-in packs (no "unconfirmed").
    LLM client priority: Claude first-class, then ChatGPT, Gemini, Grok. Hosting target: any container platform (docs/DEPLOY.md).
    Multi-user from day one is preferred (planning in docs/ideas/multi-user.md; not built). Reminder channels: keep in view, not now.
    The permission dialog asks twice for powerful permissions; the "never" list's real rule gets a humorous "not a joke" mark.
    M5 open items take the recommended defaults. SPEC section 17 questions 8, 10, 11, 14: the owner will answer later.
26. (2026-11-06) Milestones renumbered: new M7 chart images and new M8 beginner mode were inserted; old M7/M8/M9 are now
    M9/M10/M11. Decision 21 and 24 refer to the old M8/M9 = now M10/M11. The owner asked for commits and for SPEC/README
    edits on this date; commits are made only by the committer agent.
Not decided yet (keep current behaviour): mirror and trashed readings, deselecting predictions at paste time.

## Sub-agents and models
Use the cheapest model that can do the job: **Haiku 5.5** for simple, well-specified tasks, **Sonnet 5.5** for
moderately hard ones. Do not use Opus unless the orchestrator tells you to. Spawn sub-agents only when they save
real time or context; give them these rules.

## Done means
Tests for the behaviour (unit/integration, plus a browser test for UI flows), `corepack pnpm check` green for your
area, docs/ADR updated for notable decisions, and a final report (under 300 words): what is done, what is deferred,
deviations, risks, what another area must do, and any question that really needs the owner.
