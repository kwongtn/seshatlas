# Seshatlas

A local-first divination diary and context engine. It records what you physically did at the table, keeps it as structured data, and serves it back as context to you and to any LLM. It never draws cards and never predicts.

**Status:** work in progress, not released. Milestones M0 to M6.1 are built and tested (see the Roadmap). It has not yet been checked on a real phone, on a Linux host or with a hosted LLM service. The specification, `SPEC.md`, is the source of truth; where the code differs, an ADR in `docs/adr/` says why.

## How the name came to be

The name went through three stages: a stone, a goddess, and a book of charts.

It started with **Cairn**, a stack of stones that marks a trail. Each reading adds a stone to a record that stays put. Cairn was already taken by a Steam game and a GitHub repository, so the next candidate was **cairnshu**, which blended cairn with the *shu* of 紫微斗数 (Zi Wei Dou Shu).

A search for ancient record-keepers led to **Seshat**. She was the Egyptian goddess of writing, measurement and record-keeping, often translated as "female scribe". She tallied a king's years on a notched palm rib, helped the pharaoh with the "stretching of the cord" ritual that preceded building a temple, and was believed to be skilled at sighting stars and planets.

On its own, Seshat was crowded. A research databank of world history and several software projects already use the name. Adding **atlas**, a book of charts named after the Titan who holds up the sky, made the name distinctive and described the project: a record-keeper's book of charts for sky data, calendars and spread layouts.

The spelling carries a rule too. Take the h out of Seshat and you get sesat, the Malay word for astray. The h stands for the person. Without a person in the loop, the app drifts, which is why principle 10 is a hard requirement.

Seshatlas is not affiliated with the Seshat Global History Databank or any other project named Seshat.

## What it is

Seshatlas is a self-hostable web app with three layers:

- **Record** captures the physical act faithfully: cards, orientation, spread, question, querent and photos.
- **Structure** stores everything as data. Decks, meanings, spreads, orientation models, entities and prompts are installable packs.
- **Serve** returns context with provenance, through LLM-ready bundles, an MCP server, search, statistics and follow-ups.

Tarot is the first-class method. Lenormand, oracle decks, runes, playing cards, the I Ching and chart systems (Western astrology, 紫微斗数, 八字) share the same core through method adapters.

The person stays in the loop at every step. You draw, you name the cards, and you decide what is kept. The app records, structures and serves. It never does the reading for you.

## Principles

1. **No randomness in the divination domain.** Nothing shuffles, draws, picks or suggests a card, line or rune. A CI check blocks random-number calls outside an allow-list for IDs, tokens and salts.
2. **No prediction.** Seshatlas computes calendars and charts, and records and retrieves. Charts are calculations, and the app writes no interpretation text. Predictions appear only when you or an LLM write them into an interpretation. Seshatlas then stores them, schedules a check-in and records what happened.
3. **Observations are immutable; interpretations are appended.** Corrections create revisions, and each interpretation points at the revision it answered.
4. **Everything is data.** Built-in content loads through the same pack system as yours, including the method packs and the chart-data tables for 紫微斗数, 八字 and Western astrology. Several packs can serve one method, and you choose which one is active.
5. **Local-first; files are the backup.** A plain-file mirror can rebuild the whole database.
6. **Provenance everywhere.** Each interpretation records its author, prompt template and version, context toggles, redaction profile, a hash of the exact bundle sent, and the reading revision.
7. **Privacy by design.** Nothing leaves the system without an explicit action or a scoped MCP call.
8. **Method-agnostic core, tarot first.** The core knows about items placed in positions with an orientation. It does not assume 78 cards or suits.
9. **Layers, never edits.** Base packs are never modified in place. Personal changes are overlays that can be removed.
10. **The person is always present.** Every card, orientation and kept record comes from a human action. An LLM can propose text, but nothing from an agent enters the journal until you accept it. Agent-written interpretations stay pending until then. The name makes the same point: the h in Seshat is the person.

## Features (v1)

- Tarot recording with upright/reversed or banded orientation. Banded orientation handles round decks, read by tilt.
- The Rider–Waite–Smith (1909) deck as default, plus importing your own scans as a personal pack.
- Overlays for personal meanings, with defined merge rules.
- Built-in and personal spread layouts.
- Entities (people, properties, projects) with birth data, dated stories and `@` mentions.
- Context bundles: deterministic Markdown and JSON for an LLM, with toggles and a token budget.
- Paste-back: store a reply under the draw, parse its trailer for predictions and card references, and flag any card that was not in the draw.
- Follow-ups: check-ins on predictions, with recorded outcomes and ratings.
- Full-text search with CJK support, plus statistics such as card frequency, orientation and suit balance.
- A plain-file mirror in Markdown and YAML.
- Pack validation against published JSON Schemas.
- An MCP server with read tools and one write tool, for interpretations. It exposes no tool that draws.
- Lunar and moon context: 农历, 干支, 节气 and moon phase.

## Never

- Digital shuffling or drawing of any kind.
- Generated predictions or horoscopes.
- An "AI reading" button that calls a model with the app's own key.
- A marketplace for commercial decks, or payments.

## Working with LLMs

Export a bundle, paste it into any LLM client, and paste the reply back under the same reading. Each bundle states that the draw is authoritative, so the model must not add, remove or redraw cards. Replies end with a structured trailer that carries predictions and card references, which Seshatlas checks against the draw.

Or connect an MCP client. MCP is off until you switch it on in Settings. The server uses OAuth 2.1 with per-client scopes and redaction profiles. Interpretations written through MCP are held as pending until you accept them, and no predictions from them are scheduled before then.

## Privacy

- Outbound text passes through a redaction layer with three profiles: none, pseudonymize and strip.
- Entities marked as clients cannot appear in a bundle until their consent is recorded.
- Every export and every MCP call is written to an audit log.

## Architecture

| Concern | Choice |
|---|---|
| Runtime | Node.js 22 LTS, TypeScript throughout |
| API | Hono, with Zod validation |
| Storage | SQLite with Drizzle ORM and FTS5 search |
| Web | SvelteKit, installable as a PWA |
| LLM integration | Model Context Protocol SDK, Streamable HTTP and stdio |
| Calendars and charts | lunar-typescript, astronomy-engine, iztro for 紫微斗数, and the Swiss Ephemeris (sweph) for Western houses |
| Images | sharp, for re-encoding, metadata stripping and thumbnails |
| Deployment | Multi-stage Docker image, Compose with Caddy for TLS, Kubernetes manifests |

## Repository layout

```
apps/web/          SvelteKit PWA
apps/server/       API, MCP endpoint, serves the web build
packages/core/     domain types, schemas, pack loader, orientation, meanings, bundles, adapters, redaction
packages/packs/    built-in packs
packages/mcp/      MCP tools, resources, prompts and the stdio wrapper
packages/cli/      command-line tool
schemas/           published JSON Schemas
scripts/           pack generators
skills/            skill file for MCP clients
fixtures/          test packs, readings and snapshot bundles
e2e/               browser tests
deploy/            Dockerfile, Compose file, Caddyfile, Kubernetes manifests
SPEC.md            the specification
docs/              guides and notes, see Documentation below
docs/adr/          architecture decision records
```

## Roadmap

M0 to M6.1 are built. The rest is planned, in the order below.

- **M0 Foundations:** monorepo, schemas, pack validator, orientation and meaning resolution, default deck.
- **M1 Journal core:** web app, reading wizard, orientation dial, photos, search, daily draw, mirror export.
- **M2 LLM loop:** bundle renderer, default prompts, paste-back, trailers, predictions and follow-ups.
- **M3 Entities and statistics:** entities, consent, statistics, lunar and moon providers.
- **M4 MCP:** Streamable HTTP, OAuth 2.1, tools, resources, prompts, skill file and audit.
- **M5 Methods:** Lenormand, oracle, runes, playing cards and the I Ching, plus the prompt composer.
- **M6 Charts:** 紫微斗数, Western astrology and 八字.
- **M6.1 Chart choices:** Swiss Ephemeris houses and options for Western charts, selectable schools for 紫微斗数 and 八字, and chart-data packs you can swap.
- **M7 Chart images:** static and interactive SVG charts, exports, shown on profiles.
- **M8 Beginner mode:** info icons with tooltips, and backstories.
- **M8.5 Learners' section:** planned, not built. A separate Learn section where sliders for date, time and place redraw a sandbox Western chart, and a layered time stack for 紫微斗数 and 八字 steps from 大限 down to 流时. Finer layers (流分, 流秒) are optional, off by default and marked as not in common use. The plan is in `docs/ideas/m8-5-learners-section.md`.
- **MRE Reverse engineer:** planned, not built. Birth-time rectification: a saved case you can resume, with optional questions that narrow a date range to ranked time windows. Place is an input, not a result, and an exact minute needs a document. It runs in the browser where it can, and its place in the order is not set yet. The plan is in `docs/ideas/mre-reverse-engineer.md`.
- **MM More methods:** planned, not built. More chart systems on the entity page, each off until you switch it on in Settings: the Mesoamerican calendars and the Hebrew date from the birth date, extra blocks and timing charts for the Western chart, Human Design facts, Vedic charts with KP, numerology and gematria from a spelling you type, and Feng Shui. Every one is a calculation; none draws, scores or advises. The plan is in `docs/ideas/more-methods.md`.
- **M9 Professional:** clients, sessions, reports, consent flows, retention and subject access.
- **MU Multi-user:** planned, not built, and it comes after M9. The plan is in `docs/ideas/multi-user.md`.
- **M10 Hardening:** offline writes, Helm chart, OAuth client ID metadata documents and DPoP tokens.
- **M11 Optional PostgreSQL:** planned, not built. SQLite stays the default, and a safe way to move from SQLite to PostgreSQL is a standing requirement that will be maintained over time. The plan is in `docs/ideas/m11-postgres.md`.

## Running it

To try it on a laptop you need Node.js 22 or newer:

```sh
corepack pnpm install
SESHATLAS_DEV_PASSPHRASE='pick a long passphrase' corepack pnpm dev
```

Then open <http://localhost:5173>. The passphrase variable is for development only. `docs/TRYING-IT-OUT.md` has a tour, a build that is closer to a real install, and the backup and test commands. To run it for real, `docs/DEPLOY.md` covers any container platform: Docker, Compose with Caddy, and the Kubernetes manifests in `deploy/kubernetes`. Run exactly one instance, on a local disk.

## Configuration

Configuration comes from environment variables and mounted secret files. The full list is in the specification, section 14.8. The variables the server reads today are in `apps/server/README.md`.

## Languages

The UI is available in English, 简体中文 and 繁體中文. Malay and Japanese are prepared. The Traditional Chinese text is machine converted from the Simplified and has not yet been read by a native reader (`docs/WORDING-REVIEW.md`). Chinese terms of art, such as 排盘, 大限 and 流年, appear as written.

## Documentation

- [SPEC.md](SPEC.md): the specification.
- [docs/TRYING-IT-OUT.md](docs/TRYING-IT-OUT.md): run it on a laptop and take the tour.
- [docs/DEPLOY.md](docs/DEPLOY.md): run it on any container platform.
- [docs/MCP-CLIENTS.md](docs/MCP-CLIENTS.md): connect Claude and other LLM clients.
- [docs/CHART-DATA-PACKS.md](docs/CHART-DATA-PACKS.md): write your own 紫微斗数 or 八字 tables.
- [docs/LICENSING.md](docs/LICENSING.md): what is under which licence, and what the AGPL asks of you.
- [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md): build decisions and security baseline.
- [docs/security-review.md](docs/security-review.md): what was attacked and fixed.
- [docs/adr/](docs/adr/): every deviation from the specification.

## Attribution

The default deck is the Rider–Waite–Smith deck (1909), with illustrations by Pamela Colman Smith and design by A. E. Waite. Card meanings derive from an MIT-licensed open dataset, and images are public-domain scans. Both are verified at build time, and sources are recorded in the deck's `ATTRIBUTION.md` (`packages/packs/decks/rws-1909/`).

## Licence

Seshatlas is licensed under the GNU Affero General Public License, either version 3 or any later version (SPDX `AGPL-3.0-or-later`). The full text is in `LICENSE`, and `docs/LICENSING.md` explains what is under which licence. Running it for yourself asks nothing extra. If you run a modified version for other people, the AGPL requires you to offer them the source of your version. Set `SESHATLAS_SOURCE_URL` to an https address and the About page links to it; the project asks the same of any server that other people use. Packs keep the licence their manifest declares. The Swiss Ephemeris, used for Western houses, is used under its AGPL option.

## Disclaimer

Seshatlas is a tool for recording and reflection. It gives no medical, legal or financial advice, and it does not draw cards or predict outcomes. What a reading means is for you to weigh.
