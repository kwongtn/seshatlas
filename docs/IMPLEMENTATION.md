# Seshatlas implementation brief

Shared by every agent building Seshatlas. Read `SPEC.md` (repo root) for the contract and `README.md` for the product. This file records the **decisions** that SPEC leaves open or recommends. Where this file and SPEC disagree, SPEC wins unless an ADR in `docs/adr/` says otherwise.

## 1. What we are building now

| Milestone                  | In this build     | Notes                                                                                                                                                            |
| -------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0 Foundations             | yes               | core schemas, pack validator, orientation, meaning resolution, `seshatctl pack validate`, RWS pack + spreads + default prompts                                   |
| M1 Journal core            | yes               | server + PWA, reading wizard, picker, dial, extras, photos, search, daily draw, revisions, mirror export                                                         |
| M2 LLM loop                | yes               | bundle renderer, paste-back, trailer, predictions, follow-ups, export records, redaction `none`/`pseudonymize`                                                   |
| M3 Entities and statistics | yes (built)       | entities, mentions, consent gate, stats, lunar + moon providers                                                                                                  |
| M4 MCP                     | yes (built)       | OAuth 2.1 server, MCP server (off by default, toggled in Settings), Pending queue, connected apps, audit log                                                     |
| M5 Methods                 | yes (built, 2026-11-05) | Lenormand (grid, houses, adjacency), oracle, runes, playing cards, I Ching; method adapters (SPEC 6.6, 12.7) and the full prompt composer UI. Plan: `docs/handoffs/m5-plan.md`. |
| M6 Charts                  | yes (built, 2026-11-05) | 紫微斗数 (iztro), 八字, Western natal and transits (houses not calculated), chart settings, composer variables, MCP chart tools; ADR-0046..0050. |
| M6.1 Chart choices         | yes (built, 2026-11-06) | Swiss Ephemeris (AGPL) houses and Western options, 紫微/八字 schools, YAML-swappable chart-data packs (ADR-0051..0056). |
| M7 Chart images            | yes (built, 2026-11-07; owner go 2026-11-06) | A pure scene core in `packages/core/src/chartviz/` drawn by the app and exported as SVG (outlined or live text) and PNG for 紫微斗数, Western natal and 八字; interactive pictures on the person page, a summary card, a print view, a gated export dialog, chart style packs (ADR-0064..0077). Still LATER: self-contained HTML export, server PDF, synastry and Vedic layouts. Plan: `docs/ideas/m7-chart-svgs.md`. |
| M8 Beginner mode           | **built, 2026-11-10, except the owner's sign-off tooling** (owner go 2026-11-08; all plan defaults confirmed 2026-11-06) | A toggle: info icons that open a short explanation, a Glossary page, and backgrounds (history and sources) for cards, decks, spreads and methods, as swappable guide packs. M8.0 switch and `<Hint>` toggletip (ADR-0078); M8.1 the `guide` pack kind (SPEC 6.10, Appendix A.12 to A.14, owner-authorised edit round 4; ADR-0079, ADR-0081, authors' guide `docs/GUIDE-PACKS.md`); M8.2 35 app terms with 45 placements on 27 routes (ADR-0080); M8.3 and M8.4: nine built-in guides with 269 glossary terms in `en` and `zh-CN` (tarot 31, Lenormand 12, playing cards 6, runes 13, spreads 10, I Ching 27, Western 73, 紫微 62, 八字 35), 31 tradition terms placed on screens (ADR-0082, 0084), the chart pictures explain their symbols with a group fallback (ADR-0083, 0085, `docs/CHART-TERMS.md`); the Background section, the first batch of 62 background entries in the nine guides and the second batch of 46 (the 22 major arcana and the 24 runes: names, numbering, Waite's own picture descriptions, attested rune names; 108 entries in all) (ADR-0086, `docs/handoffs/m86-bg2-*-status.md`); the reflow and accessibility sweep (ADR-0087); a web UI round after the sweep (ADR-0088). EVERY guide item is an agent draft (`review.status: draft`, `checked_by` empty) shown with a "Draft, not yet reviewed" badge; the citation check (`scripts/check-guide-citations.mjs`, `docs/handoffs/m8-citation-check.md`) found no broken URL and every quotation on its page, but no person has judged whether a source supports its sentence. NOT done: sign-off tooling (a person signs an item off by editing its `review` mark); the owner's review of both batches (`docs/WORDING-REVIEW.md`); a screen-reader pass (VoiceOver, NVDA, TalkBack), WebKit and Firefox, a real phone, a native read of the Chinese (`docs/WORDING-REVIEW.md`). Checked at the end: `corepack pnpm check` (312 files, 5427 tests), the full e2e (379 passed, 23 skipped), the Docker image rebuilt on OrbStack and booted read-only with the guide, chart PNG and chart style smoke scripts. Plan: `docs/ideas/m8-beginner-mode.md`. |
| M8.5 Learners' section     | **built, 2026-11-11, except the three slices that wait on a SPEC edit round** (owner go 2026-11-10; plan defaults confirmed 2026-11-06) | A separate Learn section (`/learn`): a Western lab (sandbox wheel with sliders, a ghost of the committed chart, a readout that is a second tab on a phone), 紫微斗数 and 八字 time stacks (大限 down to 流时, optional 流分/流秒 off by default, marked as an extension by analogy), live follow of the clock, a shell with a person flow that is memory-only, and a reduced-motion switch. Slices of `docs/ideas/m8-5-learners-section.md` built: L0 spike and budgets (ADR-0089), L1 window and flow routes (ADR-0094), L2a 八字 flow (ADR-0090), L3a 紫微 flow (ADR-0091), L4 controls kit (ADR-0092), A1 the ghost layer of the Western wheel (ADR-0093), L5 Western lab (ADR-0095), L6 spike and L6a/L6b stacks (ADR-0096..0098), L8a shell (ADR-0099), L8b accessibility, motion and performance sweep (ADR-0100). Decision 30 in `docs/AGENT-RULES.md` records which M7 amendments were adopted. NOT built (owner go and a SPEC edit round needed): L2b `relations.yaml` and L3b `slices.yaml` (12.8), L7 lessons and sandbox files of the guide kind. NOT done: a screen-reader pass (VoiceOver, NVDA, TalkBack; checklist `docs/handoffs/m85-screen-reader-checklist.md`), WebKit and Firefox, a real phone, a native read of the zh-CN and zh-TW strings (`docs/WORDING-REVIEW.md`), and the frame-rate bars on a quiet machine (the wheel and stack frame-budget tests at 4x CPU throttle miss their bars on a busy machine, equally on the code from before L8b; the request counts pass). Checked at the end: `corepack pnpm check` (367 files, 6341 tests), the full Chromium e2e (685 passed, 23 skipped; the 5 frame-budget tests failed under load, the one connection reset passed alone), the Docker image rebuilt on OrbStack (`seshatlas:m85`) and booted read-only with the guide, chart PNG and chart style smoke scripts. |
| M9 Professional            | **built, 2026-11-19** (owner: "implement M9 and MU respectively, but in sequence"; defaults in force, OPEN-QUESTIONS M9-1 to M9-17) | Off until switched on in Settings (Professional). Clients (`entities.client`: contact encrypted with `SESHATLAS_FIELD_KEY`, intake notes, retention policy), sessions (`kind: session`), versioned consent texts and the consent flow on the existing gate, a disclaimers library, reports as a frozen snapshot with a print view and the browser's Save as PDF (no PDF library, ADR-0115), a monthly retention list that never deletes, subject-access zip and typed-confirmation delete, a per-client audit timeline, sessions in the ICS feed, `images_in_report`. Every table and route is scoped by `user_id`. Index: `docs/handoffs/m9-status.md`; contract: `docs/handoffs/m9-contracts.md`. |
| MU Multi-user              | **built, 2026-11-19** (owner: "implement M9 and MU respectively, but in sequence"; defaults in force, OPEN-QUESTIONS MU-1 to MU-20) | Local accounts that an administrator invites (username and passphrase; roles admin and member), one private journal per person, even from the administrator inside the app. Static user-scope guard, a route-table cross-user matrix and a mutation proof (MU.0); per-request status and role, instance settings (MU.1); invitations, reset links and the People screen (MU.2); admin-only pack import with a replace guard, per-user time zones, per-user device storage (MU.3); OAuth and MCP bound to one account with a two-level switch (MU.4); per-user mirror, `import mirror --as`, Download my data, account deletion, quota and disk guard, `seshatctl users` (MU.5); independent review and two-user e2e (MU.6). `SESHATLAS_MAX_USERS` defaults to 10 (`1` keeps the one-person diary). Index: `docs/handoffs/mu-status.md`; contract: `docs/handoffs/mu-contracts.md`; ADR-0116. |
| ET Entity transfer         | **built, 2026-11-24** (owner's five answers of 2026-11-23; defaults in force, OPEN-QUESTIONS ET-1 to ET-11) | Moves ONE People-and-things entry, with the readings it is in and their photos, to another instance or account, in either direction. Export for another instance: for each connected entry the person brings it along or replaces it with a named placeholder (a stub with a synthetic id; the scrub works by known names only, and the dialog says it is not anonymisation); no revision history, no client sessions. Import: a dry run first (the default of the route, writes nothing), then per entry create, create with a new id, merge into one of one's own, or skip; a grant of consent is reset and a refusal kept; a text an agent wrote arrives pending (P10); photos are decoded and re-encoded like an upload; a file already imported is warned about. One import at a time on the instance; text capped at 1 MiB a file and 16 MiB in all. Independent review: one HIGH (a crafted zip) and five MEDIUM, all fixed (`docs/security-review.md`, ET4-1 to ET4-8). **SPEC.md and README.md were NOT edited** (not authorised for this work), so SPEC's mirror and export sections do not mention the transfer zip. NOT built: CLI commands, MCP exposure, a remembered merge. NOT done: WebKit and Firefox, a real phone, a screen reader, a Docker image boot, and a move between two real instances; the result of the final `corepack pnpm check` is pending (orchestrator). Index: `docs/handoffs/et-status.md`; contract: `docs/handoffs/et-contracts.md`; ADR-0117. |
| M10 Hardening              | later             | OAuth client ID metadata documents (CIMD) and DPoP sender-constrained tokens (owner decision, 2026-11-04). Dynamic client registration stays until then. Also J5: MCP read tools past ~1,000 people (docs/security-review.md), the offline write queue, a Helm chart and encrypted backups. |
| M11 Optional PostgreSQL    | **built, 2026-12-09 to 2026-12-12** (owner go 2026-12-09, decision 31; before M10). Final verification by the orchestrator: pending. Not tried on the owner's own diary for four weeks. | Run on PostgreSQL 19 instead of the default SQLite file, for those who want it (owner decision, 2026-11-04). SQLite stays the default and the zero-setup path; PostgreSQL 19 is the only supported version, and the container runtime is kiri. Built: the async `Db` facade, a PostgreSQL twin of the schema and its migrations, the boot and its refusals, the search tables (`pg_trgm`) and a relevance order in TypeScript, `seshatctl db export, import, verify and migrate` in both directions, a backup through the portable dump, TLS modes and a least-privilege app role, an input rule for U+0000 and unpaired surrogates (both backends), a purge that deletes and then rewrites the touched tables (`REPACK`) with a dialog that says what is not erased, a `check-pg` CI job, a Playwright smoke and Docker smokes. Not done, and open for the owner: `docs/handoffs/m11-status.md`, "Open at the end of Tier 4". Do not read "built" as "ready for a diary you cannot lose". Operator guide: `docs/POSTGRES.md`. Plan: `docs/ideas/m11-postgres.md` (the plan as written; its banner lists what later decisions replaced). ADR-0138 to ADR-0157. |

Not in scope for any milestone: anything under SPEC §3.2 "Never".

## 2. Non-negotiables

1. **P1** No randomness in the divination domain. Nothing draws, shuffles, picks or suggests a card. No "random card" affordance in the UI either. `pnpm guard` enforces the code side.
2. **P2** The app never writes interpretation text or predictions. Interpretations come from a person (typed or pasted).
3. **P10** Every write to the record has a human origin. `channel: manual|paste` interpretations start `accepted`; `channel: mcp` starts `pending` (M4, but the column, enum and "only accepted is read" rule exist from day one: search, bundles, stats and open loops filter on `status = 'accepted'`).
4. **P3** Observations are immutable; core-field edits create a Revision; interpretations record the revision they answer.
5. **P7** Nothing leaves the system without an explicit user action; every export writes an ExportRecord; outbound text passes through redaction.
6. **Security** (section 6) is part of "done", not a follow-up.
7. **Accessibility:** WCAG 2.2 AA, keyboard-complete, screen-reader labels, `prefers-reduced-motion`, `prefers-color-scheme`.

## 3. Repository ownership

Each workstream owns its directories. Do not edit outside them; if you need a change elsewhere, write it in `docs/handoffs/<your-area>.md` and say so in your final report.

| Path             | Package             | Purpose                                                                                                |
| ---------------- | ------------------- | ------------------------------------------------------------------------------------------------------ |
| `packages/core`  | `@seshatlas/core`   | Isomorphic (browser + Node) domain code. Subpath `@seshatlas/core/node` holds the filesystem/zip bits. |
| `packages/packs` | `@seshatlas/packs`  | Built-in packs as committed YAML + images. Generated by `scripts/generate-packs/`.                     |
| `packages/cli`   | `@seshatlas/cli`    | `seshatctl`.                                                                                           |
| `apps/server`    | `@seshatlas/server` | Hono API, SQLite, auth, attachments, mirror. Serves the web build.                                     |
| `apps/web`       | `@seshatlas/web`    | SvelteKit PWA (adapter-static).                                                                        |
| `e2e`            | `@seshatlas/e2e`    | Playwright tests across server + web.                                                                  |
| `schemas/`       |                     | Extracted from SPEC Appendix A (ADR-0002). Never hand-edit.                                            |
| `fixtures/`      |                     | `fixtures/packs/{valid,invalid}/...`, `fixtures/readings/...`, bundle snapshots.                       |
| `docs/adr/`      |                     | One short ADR per deviation or significant decision.                                                   |

`packages/core/src` is split so several agents can work in it without colliding. Each folder has its own `index.ts`; `src/index.ts` re-exports them.

| Folder                                                                   | Content                                                                                                                            | Owner          |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `ids.ts`, `time.ts`, `errors.ts`, `domain/`, `api/`                      | UUIDv7, time helpers, Problem type, Zod domain records (SPEC §5), **API route contract**                                           | contract agent |
| `packs/`, `orientation/`, `meanings/`, `i18n/`, `spreads/`               | pack types + Ajv validator + semantic checks, orientation derivation, meaning resolution, locale chain, grid/line spread expansion | engine agent   |
| `trailer/`, `horizon/`, `redaction/`, `bundle/`, `prompts/`, `tokens.ts` | M2 pure logic                                                                                                                      | LLM-core agent |
| `providers/`, `stats/`                                                   | M3 pure logic                                                                                                                      | stats agent    |

Core is **pure**: no I/O, no clock, no `process`. Pass time, ids and configuration in. The same code runs in the browser (previews, dial, offline) and on the server.

## 4. Conventions

- **Fields:** `snake_case` end to end (ADR-0001). Ids are UUIDv7 strings from `newId()` in `packages/core/src/ids.ts` (the only place besides auth that touches the CSPRNG).
- **Timestamps:** RFC 3339 with the offset the human used, plus an IANA `tz` beside every human-entered timestamp. Never normalise to UTC for display. Format with `Intl.DateTimeFormat` in the reading's `tz`, not the browser's.
- **Locales:** UI locales `en`, `zh-CN`. Pack text (card names, meanings, spreads, bundles) follows the card language, else the interface language, then English, then the deck's first locale (`effectiveLocaleChain`, ADR-0020). Chinese terms of art appear as written in SPEC §0.
- **Pack refs:** `<id>@<version>` for packs, `<deck-id>/<card-key>` for cards. Pack ids may contain `/` (publisher namespace), so a ref travels in URLs as one `encodeURIComponent`-encoded path segment. Test this end to end.
- **Errors:** `application/problem+json` (`type`, `title`, `status`, `detail`, `code`, optional `errors[]` with JSON pointers). Codes are stable, `UPPER_SNAKE`.
- **Pagination:** opaque cursor, `limit` (default 30, max 100), response `{ items, next_cursor }`.
- **Soft delete** everywhere via `deleted_at`; hard purge is a separate, typed-confirmation flow (M1 builds the purge for readings).
- **Dependencies:** each one needs a reason. Prefer platform and stdlib. Check the current stable version with `npm view <pkg> version` and read the current docs before using an API, because our training data may be stale (SvelteKit, Svelte, Vitest, Zod, Hono and TypeScript have all had major releases). Add with `corepack pnpm --filter <pkg> add ...`. Native modules need approval in `pnpm-workspace.yaml` (`corepack pnpm approve-builds <pkg>`). If another agent holds the pnpm lock, wait and retry.
- **Commit as you go, never push.** The owner asked for continuous commits on 2026-11-06. The exact procedure is "Commit as you go" in `docs/AGENT-RULES.md`; no pushes unless the owner asks.
- **Comments:** only the why. A deliberate shortcut with a known limit gets `// shortcut: <limit>, <when to upgrade>`.
- **Tests live beside the code** (`*.test.ts`), plus `fixtures/`. Run `corepack pnpm check` before you report. It must pass for your area.

## 5. Shared contracts

### 5.1 API route contract (`packages/core/src/api/`)

The contract agent defines every HTTP endpoint once, as data:

```ts
// shape, not final code
export const routes = {
  'POST /api/readings': { body: CreateReading, response: Reading },
  'GET /api/readings/:id': { params: z.object({ id: Id }), response: ReadingDetail },
  // ...
} as const satisfies Record<string, RouteSpec>;
```

The server implements each entry with the request and response validated by those Zod schemas. The web app calls through one typed `api(route, args)` helper generic over `routes`. A route not in `routes` does not exist. Changing a schema means changing it in one place, and both sides fail to compile until they agree.

Intended surface (names indicative; the contract agent finalises). All under `/api`, JSON, cookie-session auth except `/session`, `/setup`, `/login`.

| Area              | Endpoints                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session           | `GET /session` (state: needs_setup, logged_out, logged_in; CSRF token), `POST /setup` (only while no user exists), `POST /login`, `POST /logout`                                                                                                                                                                                                                                                               |
| Settings          | `GET/PUT /settings` (name, tz, locale chain, UI locale, default deck/spread, redaction defaults, ICS feed token rotate)                                                                                                                                                                                                                                                                                        |
| Packs             | `GET /decks`, `GET /decks/:ref` (deck + orientation model + cards with image URLs), `GET /decks/:ref/meanings/:card_key` (resolved meaning; query: orientation, locale chain, spread, position), `GET /spreads`, `GET /spreads/:ref`, `POST /packs/import` (zip upload, validate, install), `GET /prompts` (blocks, templates), personal overlay `GET/PUT /overlays/personal/:deck_id`                         |
| Readings          | `GET /readings` (filters: method, deck, spread, canonical, orientation, querent, tags, date range, has_photo, has_followup, outcome, q), `POST /readings`, `GET /readings/:id`, `PATCH /readings/:id` (core field change creates a revision, optional `reason`), `DELETE /readings/:id` (soft) and `POST /readings/:id/restore`, `GET /readings/:id/revisions`, `POST /readings/:id/purge`                     |
| Attachments       | `POST /readings/:id/attachments` (multipart), `GET /attachments/:id`, `GET /attachments/:id/thumb`, `DELETE /attachments/:id`                                                                                                                                                                                                                                                                                  |
| Search and browse | `GET /search`, `GET /tags`, `GET /cards/:canonical` (card page data: readings containing it, resolved meaning with provenance)                                                                                                                                                                                                                                                                                 |
| LLM loop (M2)     | `POST /readings/:id/bundle-preview` (no export record), `POST /readings/:id/exports` (renders **and** records the ExportRecord; destination clipboard or file), `GET/POST /readings/:id/interpretations`, `PATCH/DELETE /interpretations/:id`, `POST /interpretations/:id/predictions` (manual), `PATCH /predictions/:id`, `POST /readings/:id/followups`, `GET /open-loops`, `GET /feeds/checkins.ics?token=` |
| Mirror            | `POST /mirror/export` (writes the mirror under the data dir and returns a summary), plus the `seshatctl export mirror <dir>` / `import mirror` commands                                                                                                                                                                                                                                                        |
| Ops               | `GET /healthz`, `GET /readyz` (outside `/api`)                                                                                                                                                                                                                                                                                                                                                                 |
| M3                | `/entities...`, `/stats`, `/context/...`                                                                                                                                                                                                                                                                                                                                                                       |

### 5.2 Core engine public surface (engine agent; browser-safe unless noted)

The server and web code against these. The engine agent may refine names and must document the final surface in `packages/core/README.md`.

- `resolveI18n(value, chain, defaultLocale?) -> string | undefined`
- `deriveOrientation(model, rotationDeg) -> { key, fallback? }` (SPEC §5.6, `from` inclusive, `to` exclusive, wrap-around), `orientationModelFor(deck, card)` (honours per-card model and `reversible: false`), `bandCenter(model, key)` for dial snapping
- `resolveMeaning({ deck, meanings, overlays, personal, cardKey, orientationKey, localeChain, spread? }) -> ResolvedMeaning` with per-field `sources[]` (SPEC §5.7, §6.4 merge rules)
- `expandSpread(spread) -> Position[]` (grid keys `r1c1`, `line-1..N`, `house`)
- `validatePack(files: ReadonlyMap<string, Uint8Array|string>, ctx?) -> { errors: Issue[]; warnings: Issue[] }` with stable issue codes; `isValidCanonicalKey(method, key)`
- `@seshatlas/core/node`: `readPackDir(path)`, `readPackZip(bytes, limits)` (zip-slip, entry count, size and ratio limits) producing the same file map

### 5.3 Reading write path (server)

One code path creates and revises readings, whatever the caller: validate through the method adapter (tarot only for now) -> derive `orientation_key` from `rotation_deg` -> persist reading, placements and, for core-field changes, a Revision, in one transaction -> attach context snapshots (M3) -> update FTS. `orientation_key` is a cache and is recomputed when a pack version changes (P3). Placement `card_ref` must belong to the reading's deck unless `deck_override` is set.

## 6. Security baseline (applies to server, web and CLI)

- **Auth:** single user, passphrase (min 12 chars) hashed with Argon2id (`@node-rs/argon2` or equivalent, OWASP parameters). First-run setup only while no user exists. Login throttling with exponential back-off per IP and global, constant-time comparison, generic failure messages.
- **Sessions:** 256-bit random token, only its SHA-256 stored server-side; cookie `HttpOnly; SameSite=Lax; Path=/`, `Secure` (and `__Host-` prefix) whenever the request is HTTPS or `SESHATLAS_PUBLIC_URL` is https; idle and absolute expiry; rotate on login; revoke on logout.
- **CSRF:** every state-changing request needs the per-session CSRF token in a header and a matching `Origin`/`Sec-Fetch-Site`. Reject cross-site. The ICS feed token is a separate, read-only, rotatable secret.
- **Headers:** strict CSP (`default-src 'self'`; no inline script; SvelteKit hash mode for its bootstrap script; `img-src 'self' blob: data:`; `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (camera allowed for self only, for photo capture), `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy: same-origin`, HSTS when HTTPS. No third-party origins, fonts or CDNs.
- **Input:** validate everything at the boundary with Zod; reject unknown keys on writes; size limits on bodies; parameterised queries only (Drizzle); FTS `MATCH` expressions built from escaped tokens, never from raw user text.
- **Uploads:** magic-byte sniffing, `sharp` re-encode (never serve uploaded bytes), apply EXIF orientation then strip all metadata (GPS always), `limitInputPixels`, size caps, content-addressed storage with a path-traversal-safe join, `Content-Disposition` and `nosniff` on download.
- **Pack import:** zip-slip protection, entry count, total size and compression-ratio limits, allowed file types only, `yaml` parsed with the core schema (no custom tags, bounded alias count), validation before install, install is atomic (temp dir then rename).
- **Markdown from users or LLMs:** render with HTML disabled and sanitised output; only `http`, `https`, `mailto` links with `rel="noopener noreferrer"`; no remote images. Never `{@html}` unsanitised text.
- **Secrets and logs:** secrets from env or mounted files; fail closed in production when missing; log with pino and redact cookies, tokens, passphrases, bodies. No PII in logs.
- **Data dir:** database and attachments created with `0600/0700` permissions; SQLite in WAL mode with `foreign_keys=ON`; backups via `VACUUM INTO`.
- **Supply chain:** lockfile committed; no `postinstall` approvals beyond the native modules we need; `pnpm audit` in CI.

## 7. UI and UX direction (web agent)

Goal: a calm, tactile, reading-focused diary that feels like a well-made paper journal and is faster than one. The cards are the visual centre.

- **Feel:** warm paper and ink. Light theme on parchment tones, dark theme on deep ink; one restrained accent. Serif display type for headings and card names (system serif stack with CJK fallbacks such as `"Songti SC"`, `"Noto Serif CJK SC"`), a clean system sans for UI. No web-font downloads. Generous spacing, soft elevation, subtle motion that respects `prefers-reduced-motion`.
- **Speed is the feature:** a practised user enters a 7-card reading with notes in under 60 seconds (SPEC §8.1). Type-ahead card picker with Enter to assign and auto-advance to the next position; recent cards first; inline orientation; keyboard shortcuts on desktop (`/` search, `r` flip, arrows rotate 5 degrees, number keys for numbered decks later) with a `?` help sheet; large thumb-first targets (>= 44 px) on mobile.
- **Layout:** mobile-first; one main column on phones with a bottom action bar; two-pane on desktop (spread layout on one side, entry on the other). Spread layouts and the rotation dial are SVG, keyboard-operable and announced to screen readers.
- **Every screen has:** a loading skeleton, an empty state that says what to do next, an error state with retry, and optimistic updates only where reversible. Deletes are soft with an "Undo" toast. Unsaved drafts survive reload (local storage, per-viewer convenience only).
- **P10 in the UI:** the app never suggests, highlights or auto-fills a card. Anything a model wrote is labelled as such. Interpretation status is visible. Ratings and follow-up outcomes are labelled "your own judgement".
- **Honest copy:** the disclaimer from README appears in About and on first run. No fortune-telling language in the app's own voice.
- **i18n:** all UI strings externalised, `en` and `zh-CN` complete at launch.
- **PWA:** installable, offline read of the last 90 days of readings (offline writes are M10).
- **Design system first:** tokens (colour, type scale, spacing, radius, shadow, motion) as CSS custom properties, then small accessible components, then screens.

## 8. Definition of done (every workstream)

1. `corepack pnpm check` passes (schemas check, P1 guard, Biome, typecheck, tests).
2. Tests cover the behaviours listed for the area in SPEC §15, plus the security items above that apply.
3. A short `README.md` in the package explains its public surface and how to run its tests.
4. Deviations and notable decisions have an ADR (3 to 10 lines is fine).
5. Final report to the orchestrator (under 300 words): done, deferred, deviations, risks, anything another area must do.

## 9. How to run (kept current by the server and web agents)

`corepack pnpm dev` starts the server (port 8731) and the web dev server (port 5173, proxies `/api`). `corepack pnpm build` produces `apps/server/dist` and `apps/web/build`. Data lives under `SESHATLAS_DATA_DIR` (dev default `./.data`).
