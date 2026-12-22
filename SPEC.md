# Seshatlas — Product and Technical Specification

| | |
|---|---|
| Status | Draft 0.3.0 — 2026-11-06 |
| Revisions | 0.3.0 (2026-11-06): records the owner's answers to §17 and the decisions of 2026-11-04 to 2026-11-05 (MCP off by default, step-up permissions, redaction, AGPL-3.0); describes what M0–M6.1 built (method packs, personal annotations, `zh-TW`, chart choices and chart-data packs, Swiss Ephemeris); adds milestones M6.1, MU, M7 Chart images and M8 Beginner mode, and renumbers the later ones. Later the same day: the licence is AGPL-3.0-or-later, MU comes after M9, and M11 (optional PostgreSQL) is planned with a required, maintained SQLite-to-PostgreSQL migration path. 0.2.0 (2026-11-01): adds P10 (the person is always present), the Pending queue and interpretation status; renames the project to Seshatlas. 0.1.0 (2026-10-31): initial draft. |
| Owner | Kwong Tung Nan (kwongtn) |
| Audience | The implementing agent (Claude Code) and the owner |
| Name | Seshatlas. Repository and package `seshatlas`; CLI `seshatctl`; schema namespace `seshatlas/<kind>/v1`; environment prefix `SESHATLAS_`. The owner confirmed these names on 2026-11-05 (§17 Q1). |

---

## 0. How to read this document

- This document is written for an implementing agent. Sections marked **normative** (§2, §5, §6, Appendix A) define the contract. Anything labelled **Recommendation** may be replaced with an equivalent, provided the reason is recorded as an ADR in `docs/adr/`.
- RFC 2119 keywords apply: MUST, MUST NOT, SHOULD, SHOULD NOT, MAY.
- When something is ambiguous: (1) apply the principles in §2; (2) if the point appears in §17 (Open questions), ask the owner — do not guess; (3) otherwise choose the simplest option that keeps data portable, and document it.
- Chinese terms are used as-is throughout (紫微斗数, 排盘, 命盘, 农历, 干支, 大限, 流年, 流月, 流日, 八字). They MUST appear as-is in the UI (zh locales) and MAY appear in code comments. Code identifiers use ASCII keys (`ziwei`, `natal_chart`, `decadal`, `yearly`, `monthly`, `daily`, `bazi`).
- Examples are illustrative fixtures unless explicitly marked **test fixture**. Numbers in illustrative examples (lunar dates, moon phases, chart positions) MUST NOT be copied into tests; compute them with the libraries in §12 and verify against an authoritative source.
- Every YAML/JSON block in this document parses. Appendix A JSON Schemas are normative; where prose and schema disagree, the schema wins and the prose is a bug to report.

---

## 1. Summary

### 1.1 What this is

**Seshatlas** is a self-hostable, local-first web application that works as a divination diary and context engine. The user records what they physically did (cards drawn, orientation, spread, question, who it was for, photos), the app stores it as structured data, and the app serves that data back as high-quality context — to the user (search, patterns, follow-ups) and to any LLM (copy-paste bundles, MCP). The application **never draws cards and never produces predictions**. Decks, card meanings, spreads, orientation models, prompt blocks and divination-method data are all user-extensible packs (YAML + images).

Tarot is the first-class method. Lenormand, oracle decks, runes, playing cards, I Ching and chart-based systems (Western astrology, 紫微斗数, 八字) are supported through the same core with method adapters.

### 1.2 Three layers

| Layer | Responsibility | Representative features |
|---|---|---|
| **Record** | Capture the physical act faithfully | New-reading wizard, card picker, rotation dial, jumpers/clarifiers, photo attachment, paste-back of LLM interpretations, follow-ups |
| **Structure** | Everything as data | Deck packs, meaning overlays, spread packs, orientation models, entities (people, properties, projects), method packs, prompt packs, guide packs |
| **Serve** | Get context out, with provenance | Context bundle export (Markdown + JSON), structured trailer parsing, prompt composer, MCP server (tools, resources, prompts), skill file, statistics |

### 1.3 What makes it different

- No randomness anywhere in the divination domain (§2 P1). Every existing tarot app and every tarot MCP server is built around a digital shuffle.
- Orientation modelled as degrees with user-defined bands, which makes round decks (Motherpeace-style tilt reading) a first-class case instead of an impossibility.
- Meanings, decks and spreads are layered data, so the default deck can be customised without forking it and a user's own scans can be used privately.
- Entities carry birth data and stories, and chart systems (natal, 紫微斗数 命盘, 八字) are computed as context, never interpreted.
- Every LLM interpretation stores the exact prompt, toggles and reading revision that produced it, and predictions with time horizons become check-ins once their interpretation is accepted. The diary becomes a dataset the owner can evaluate.

---

## 2. Principles (normative)

**P1 — No randomness in the divination domain.** The application MUST NOT shuffle, draw, pick, suggest, or generate any card, hexagram line, rune or other divinatory outcome. There MUST be no code path that selects a divinatory item without the user explicitly naming that item. Cryptographic randomness for IDs, tokens and salts is unrelated and permitted. The MCP server MUST NOT expose any tool that draws; its `instructions` MUST state this.

**P2 — No prediction.** The application computes (calendars, ephemerides, 排盘), records and retrieves. It MUST NOT author interpretations. All interpretation text is written by a human or pasted/received from an LLM and stored as an Interpretation with provenance (§5.10).

**P3 — Observations are immutable facts; interpretations are appended.** Raw observations (card identity, rotation in degrees, timestamps, photos) are stored as entered. Derived labels (orientation band, 农历 date, moon phase) are computed from observations and MUST be recomputable losslessly after configuration changes. Corrections to a reading create a new revision (§5.13); interpretations reference the revision they were produced against.

**P4 — Everything is data.** Decks, cards, meanings, spreads, orientation models, method data, prompt blocks and guide text (§6.10) are packs (§6): directories or zip files of YAML plus assets, validated by JSON Schema (Appendix A). Built-in content is shipped as packs and loaded through the same code path as user packs.

**P5 — Local-first; files are the backup.** The system is self-hostable in a single container. A plain-file mirror (Markdown with YAML front matter + YAML packs + image files, §14.3) MUST be sufficient to rebuild the database from scratch, and `seshatctl import mirror` MUST do so.

**P6 — Provenance everywhere.** Every Interpretation records author (human or LLM provider/model), prompt template id + version, enabled context toggles, redaction profile, a hash of the exact bundle sent, and the reading revision. Every export (clipboard, file, MCP response) is recorded in an audit log (§10.5).

**P7 — Privacy by design.** Nothing leaves the system without an explicit user action or an authenticated, scoped MCP call. All outbound text passes through the redaction layer. Entity consent flags gate what may be exported. Per-entity export and deletion MUST exist.

**P8 — Method-agnostic core, tarot-first.** The core knows about "items placed in positions with an orientation and an optional cast". Tarot is the first adapter. Core code MUST NOT assume 78 cards, four suits, or that orientation exists at all.

**P9 — Layers, never edits.** Base pack content is never modified in place. User customisation is an overlay pack with defined merge semantics (§6.4). Uninstalling an overlay restores the base. A person's own names, notes and review flags on pack content are a further private layer, the personal annotations (§6.4), and they never edit the base either.

**P10 — The person is always present.** Every change to the record has a human origin. The person names each card and its orientation, chooses the spread and question, and decides what is kept. An LLM or other agent may propose text through the API, but nothing it proposes enters the record until the person accepts it. Agent-origin interpretations are created with status `pending` (§5.10). The app MUST NOT write placements, casts, interpretations or follow-ups to the record without a human action or an accepted item, and MUST NOT present an agent's output as the person's own.

Rationale: the app can keep the person present for every write, but it cannot make them think. P10 is a hard requirement, not a default. The name makes the same point: the h in Seshat stands for the person. Without it, the word reads as sesat, astray.

---

## 3. Personas and scope

### 3.1 Personas

| Persona | Needs | Representative stories |
|---|---|---|
| **Hobbyist** (the owner, day one) | Fast logging of physical draws, daily card, patterns over time, rich context for LLM readings, personal meanings | "Log tonight's horseshoe draw with a photo, copy a bundle to Claude, paste the reading back, get reminded in three weeks to note what happened." |
| **Professional reader** | Client records, consent, session mode, reports, confidentiality, audit of what went to which AI | "Record a client session, export a redacted bundle, produce a PDF report, delete the client's data on request." |
| **Agent** (an LLM client over MCP) | Retrieve readings, entities and meanings on demand; propose interpretations, which stay pending until the person accepts them | "Before interpreting, fetch the user's custom meanings for the drawn cards and the last three readings on the same question." |

### 3.2 Scope

**v1 (must ship):** tarot recording with binary and banded orientation; RWS default deck; user deck import; overlays; spreads (built-in + user); entities with mentions; context bundle export; paste-back with trailer parsing; follow-ups; search and basic statistics; plain-file mirror; `seshatctl` pack validation; MCP server read tools + `add_interpretation`; lunar/moon context provider.

**v1.x / v2:** Lenormand, oracle, runes, playing-card, I Ching adapters; prompt composer UI (data model is v1); 紫微斗数 and Western natal context providers; professional tier (clients, sessions, reports, consent, retention); MCP write tools beyond interpretations; photo-based card recognition; multi-user (the owner prefers it from day one, §17 Q7; planned as milestone MU after M9, §16); chart images and a beginner mode (M7, M8); offline write queue; CRDT sync. Built by 2026-11-06: the Lenormand, oracle, runes, playing-card and I Ching adapters, the prompt composer UI, and the 紫微斗数, 八字 and Western astrology providers (§16).

**Never:** digital shuffling or drawing; generated predictions or horoscopes; in-app "AI reading" button that calls a model with the app's own key (the owner uses their own LLM clients; a BYO-key feature MAY be considered later but is not in this spec); a marketplace for commercial decks; payments.

---

## 4. Glossary

| Term | Meaning |
|---|---|
| **Method** | A divination system: `tarot`, `lenormand`, `oracle`, `runes`, `playing-cards`, `iching`, `ziwei`, `bazi`, `western-astrology`, `freeform`. |
| **Deck** | A pack of items (cards/runes) for a method. Has a structure, an orientation model, images, meanings. |
| **Card** | One item in a deck. Has a deck-local `key` and, where the method defines one, a `canonical` key shared across decks. |
| **Canonical key** | Method-level identity of a card (e.g. `tarot:cups:03`) so statistics and overlays work across decks. |
| **Spread** | Named positions with meanings and layout. |
| **Position** | One slot in a spread, identified by `key`. |
| **Reading** | One recorded session: question, querent, deck, spread, placements, extras, notes, attachments. |
| **Placement** | A card put in a position (or as a jumper/clarifier/significator) with a rotation in degrees. |
| **Cast** | Method-specific raw input that is not a card placement (e.g. six I Ching line values). |
| **Orientation model** | Deck-level rule that maps rotation degrees to an orientation key (`upright`, `reversed`, user-defined bands). |
| **Band** | One degree range in a banded orientation model. |
| **Overlay** | A pack that patches meanings (and optionally position-specific meanings) of a target deck. |
| **Pack** | Any installable unit of content: deck, overlay, spread, method, prompts, guide. |
| **Method pack** | The pack of a method (§6.6). Several method packs MAY serve one adapter; the person chooses the active one, and a reading records the pack it was saved with. |
| **Chart-data pack** | A method pack for `ziwei`, `bazi` or `western-astrology` whose YAML files hold calculation tables (亮度, 辅星, 杂曜, 四化, 十神, aspects, orbs, bodies) and named schools (§12.8). |
| **School** | A named combination of tables and conventions in a chart-data pack (e.g. 紫微 `zhongzhou`, 八字 `classic-names`). The person picks one; the chart records it. |
| **Personal annotation** | A private name, note or review flag the person puts on any pack content (card, deck, spread, position, hexagram, trigram, method) without editing the pack (§6.4). |
| **Guide pack** | The pack of words about a tradition (§6.10): glossary terms (what a word is) and background entries (where a thing comes from, with sources). Never interpretation (P2). Several guide packs MAY serve one scope; the person chooses the active one. |
| **Beginner mode** | A setting, off by default, that adds small (i) buttons with a short explanation of a term and a collapsed Background on cards, decks, spreads and methods. The text comes from guide packs (§6.10) and the app's own help (§16, M8). |
| **Entity** | A person, property, project, pet, event or organisation the user keeps context about; may be a querent or a mention. |
| **Querent** | The person the reading is for (`self` or an Entity). |
| **Interpretation** | Text about a reading authored by a human or an LLM, stored with provenance. Agent-written interpretations stay pending until accepted (P10). |
| **Pending queue** | Where agent-written interpretations wait for the person to accept, edit or reject them (§8.6). |
| **Trailer** | Optional machine-readable JSON block at the end of an LLM interpretation (§10.2). |
| **Prediction / Follow-up** | A dated claim extracted from an interpretation and the later record of what happened. |
| **Bundle** | The exportable context package for a reading (Markdown + JSON sidecar). |
| **Context provider** | Deterministic computation that adds context (农历, moon phase, natal chart, 命盘). |
| **Mirror** | Plain-file export of the whole database. |
| **Redaction profile** | Rules applied to outbound text: `none`, `pseudonymize`, `strip`. |

---

## 5. Domain model (normative)

### 5.1 Overview

```text
 Entity ──────────────┐ (querent / mentions / client)
                      ▼
 Deck ─┐          ┌─ Reading ──< Placement >── Card (deck-local key, canonical key)
 Spread ┴─────────┤     │ │
 Method adapter ──┘     │ └──< Cast (method-specific raw input, e.g. I Ching lines)
                        │
                        ├──< Attachment (photo of the spread, exported bundle, report)
                        ├──< Revision (immutable snapshots of the reading's core fields)
                        ├──< Interpretation ──< Prediction ──< FollowUp
                        │        └── provenance: PromptTemplate@version, toggles, bundle hash, revision id
                        └──< ExportRecord / AuditEvent

 Overlay ── patches ──> Deck meanings (and per-spread position meanings)
 ContextProvider ── computes ──> ContextSnapshot (lunar, moon, natal, 命盘) attached to Reading or Entity
 PromptPack ── blocks + templates ──> Bundle assembly
```

### 5.2 Conventions

| Topic | Rule |
|---|---|
| Record IDs | UUIDv7 strings (time-sortable). Generated by the server. |
| Pack IDs | Slug `^[a-z0-9][a-z0-9-]{1,62}$`, optionally prefixed by a publisher namespace and `/` (e.g. `kwongtn/rws-personal`). Built-in packs are unprefixed. |
| Card keys | `^[a-z0-9][a-z0-9-]{0,62}$`, unique within a deck. Fully qualified card reference: `<deck-id>/<card-key>`. |
| Canonical keys | `<method>:<segment>:<segment>` using lowercase ASCII, e.g. `tarot:major:00`, `tarot:cups:03`, `lenormand:14`, `rune:elder:fehu`, `playing:hearts:q`. Registry in §5.5. |
| Timestamps | RFC 3339 with offset (`2026-10-31T17:48:00+08:00`). Stored with the original offset; never normalised to UTC for display. |
| Time zone | IANA zone string (`Asia/Kuala_Lumpur`) stored alongside every timestamp a human entered. Default from the user profile. |
| Location | Optional `{ name, lat, lon }`. Required by chart-based context providers. |
| Locales | BCP 47 (`en`, `zh-CN`, `zh-TW`, `ms`, `ja`). |
| i18n string | Object `{ "<locale>": "text" }`. Resolution uses the user's fallback chain (the proposed default `[zh-CN, zh-TW, en]` — see §17 Q3; how the chain is derived today is in §14.5). A plain string in a pack is shorthand for `{ "<pack default locale>": "text" }`. |
| Degrees | Rotation is a float in `[0, 360)`, clockwise, `0` = the deck's defined upright. |
| Soft delete | All user records carry `deleted_at`; hard deletion happens only through the explicit per-entity/per-reading purge flow (§13) and writes a tombstone for mirror/sync. |
| Versions | Packs use semver. Readings pin the pack version in use at creation (`deck_ref: rws-1909@1.0.0`). |

### 5.3 Reading

| Field | Type | Notes |
|---|---|---|
| `id` | uuidv7 | |
| `kind` | enum `reading` \| `daily_draw` \| `session` | `session` is the professional variant (§13); same structure plus session fields. |
| `method` | method id | Determines adapter and validation. |
| `occurred_at` | timestamp | When the draw was physically done. Defaults to now; editable. |
| `tz` | IANA zone | |
| `location` | Location \| null | |
| `querent` | `{ type: "self" }` \| `{ type: "entity", id }` \| `{ type: "anonymous", label }` | `anonymous` is for one-off client readings without a record. |
| `reader` | `{ type: "self" }` \| `{ type: "entity", id }` | Who performed the draw. Default self. |
| `question` | string | Free text. MAY be empty for daily draws. |
| `question_category` | string \| null | User-defined category (tags are separate). |
| `context_notes` | markdown | The user's situational notes before/at the time of the draw. |
| `deck_ref` | `<deck-id>@<version>` \| null | Null for methods without a deck (I Ching, charts). |
| `spread_ref` | `<spread-id>@<version>` \| null | Null when no spread (single card, freeform layout). |
| `placements` | Placement[] | See §5.4. MAY be empty for cast-based methods. |
| `cast` | object \| null | Method-specific raw input validated by the adapter (e.g. I Ching lines). |
| `method_pack` | `<pack-id>@<version>` \| null | The method pack in use when the reading was saved (§6.6), so the reading keeps its hexagram names, tables and search text if the person later chooses another pack. Null for methods without a method pack. Not a core field. |
| `mentions` | entity id[] | Entities referenced via `@` in question/notes, plus manual adds. |
| `tags` | string[] | Free tags, lowercase, deduplicated. |
| `attachments` | attachment id[] | Photos etc. |
| `context_snapshots` | ContextSnapshot[] | Computed at save time (lunar, moon, optional astro). Recomputable. |
| `privacy` | enum `private` \| `client` \| `shareable` | Controls default redaction and MCP exposure. |
| `revision` | integer | Increments on any change to the core fields. |
| `created_at`, `updated_at`, `deleted_at` | timestamps | |

Core fields (changes create a Revision): `occurred_at`, `tz`, `location`, `querent`, `question`, `deck_ref`, `spread_ref`, `placements`, `cast`. Non-core fields (tags, notes, attachments, mentions, `method_pack`) update in place.

### 5.4 Placement

| Field | Type | Notes |
|---|---|---|
| `id` | uuidv7 | |
| `role` | enum `position` \| `jumper` \| `clarifier` \| `significator` \| `extra` | `position` requires `position_key`; `clarifier` requires `clarifies` (a position key or another placement id). `jumper` = card that fell out while shuffling. `extra` = free additional card. |
| `position_key` | string \| null | Must exist in the spread (or be a generated grid key). |
| `card_ref` | `<deck-id>/<card-key>` | MUST belong to `deck_ref` of the reading unless `deck_override` is set (mixed-deck readings). |
| `deck_override` | `<deck-id>@<version>` \| null | For pulling a clarifier from a different deck. |
| `rotation_deg` | number `[0,360)` | For decks with `orientation_model.type = none` this is stored as `0` and hidden. |
| `orientation_key` | string | Derived cache: result of applying the deck's orientation model (and per-card overrides) to `rotation_deg`. Recomputed when the deck pack version changes; never user-edited directly. |
| `sequence` | integer | Order the cards were laid (1-based). Distinct from position order. |
| `face_down` | boolean | Card was placed face down and revealed later (optional practice). |
| `note` | string \| null | Per-card note at entry time. |

Validation rules: at most one placement per `position_key` with role `position` unless the spread position declares `allow_stack: true`; all required (non-optional) positions SHOULD be filled before "complete" status, but the reading MAY be saved incomplete with `status: incomplete`.

### 5.5 Deck and Card (data lives in packs, §6.2)

The core only needs: deck id + version, card key, card display name (i18n), canonical key (optional), image reference, orientation overrides, and `correspondences` used by statistics (suit, element, arcana, rank, number).

**Canonical key registry (built-in):**

| Method | Pattern | Notes |
|---|---|---|
| tarot | `tarot:major:00` … `tarot:major:21`; `tarot:<suit>:<rank>` with suit ∈ `wands, cups, swords, pentacles`, rank ∈ `01..10, page, knight, queen, king` | Decks that rename suits (coins/disks → `pentacles`, rods/staves → `wands`) or court cards (princess/prince, shaman/priestess) map via `canonical`. Strength/Justice numbering differences are a deck property; `canonical` for Strength is always `tarot:major:08` and Justice `tarot:major:11` (RWS order) regardless of the number printed. |
| lenormand | `lenormand:01` … `lenormand:36` | Extra cards (e.g. second Man/Woman) use `lenormand:28b`, `lenormand:29b`. |
| runes | `rune:elder:<name>` (`fehu` … `othala`), `rune:elder:blank` | Other futharks: `rune:younger:*`, `rune:anglo:*`. |
| playing-cards | `playing:<suit>:<rank>` suit ∈ `hearts, diamonds, clubs, spades`, rank ∈ `a, 2..10, j, q, k`; `playing:joker:red`, `playing:joker:black` | |
| oracle | none by default | An oracle deck MAY declare `canonical_system: <id>` to share keys with sibling decks by the same author. |
| iching | `iching:hex:01` … `iching:hex:64` | Used by the cast adapter, not by placements. |

### 5.6 Orientation (model lives in the deck pack, §6.3)

Derivation of `orientation_key` from `rotation_deg`:

1. If the card has `reversible: false` → `upright`.
2. If the card declares its own `orientation_model`, use it; else the deck's.
3. `type: none` → `upright` (the UI hides rotation).
4. `type: binary` → `upright` if `rotation_deg` is in `[315, 360) ∪ [0, 45)`, else `reversed` if in `[135, 225)`, else the nearer of the two. The UI shows a toggle and stores exactly `0` or `180`.
5. `type: banded` → the band whose `[from, to)` range contains `rotation_deg`, with wrap-around when `from > to`. Bands MUST cover `[0, 360)` exactly once (validator error otherwise).
6. `type: continuous` → `orientation_key = "deg:<rounded integer>"`; bundles expose the raw degree and the deck's `continuous_hint` text.

### 5.7 Meaning resolution

For a given card, orientation key, locale and (optionally) spread position:

1. Base deck meanings for the locale (`meanings/<locale>.yaml`), falling back along the user's locale chain.
2. Installed overlays targeting this deck, in ascending `priority`, then the personal overlay (`user` priority = ∞). Merge semantics in §6.4.
3. Orientation lookup: `by_orientation[<key>]` → if absent and the model is banded, the band's `fallback` (e.g. `right_tilt → upright`) → `upright`.
4. If a spread position is given: overlay `position_meanings[<spread-id>][<position-key>][<card-key>]` is appended as "position-specific note".

The resolved result is a `ResolvedMeaning { keywords[], text, orientation_text, position_text, correspondences, sources[] }` where `sources` lists which layer contributed each field (shown in the UI and included in bundles as provenance).

### 5.8 Spread (data lives in packs, §6.5)

Core needs: id + version, positions (key, order, label, meaning, layout geometry, optional, rotation, allow_stack), layout type, `allow_extra_cards`, applicable methods, and for Lenormand grids the `houses` mapping.

### 5.9 Entity

| Field | Type | Notes |
|---|---|---|
| `id` | uuidv7 | |
| `type` | enum `person` \| `property` \| `project` \| `pet` \| `event` \| `organization` \| `other` | |
| `name` | string | Display name as the user writes it. |
| `aliases` | string[] | Nicknames; used for `@` matching and redaction. |
| `relationship` | string \| null | To the owner ("sister", "landlord", "my condo"). |
| `summary` | markdown | Stable description. |
| `stories` | `{ id, date, text, tags[] }[]` | Dated notes; the narrative the LLM may need. |
| `birth` | `{ datetime, tz, location, time_known: exact\|approximate\|date_only\|unknown, calendar: solar\|lunar, source, reliability? }` \| null | Persons, pets, properties (completion / key handover), projects (kick-off) MAY all have a "birth". The optional `reliability` is a Rodden-style grade of the data, one of `AA`, `A`, `B`, `C`, `DD`, `X`, `XX` (each described in Appendix A.10); a time found by rectification (MRE, §16) is graded `C`. |
| `gender` | enum `female` \| `male` \| `other` \| null | Required only by 紫微斗数 / 八字 providers (iztro requires it); otherwise unused. |
| `spellings` | `{ latin?, hebrew? }` \| null | How the person writes the name for the systems that count letters (numerology, §12.15; gematria, §12.16): `latin` in Latin letters and `hebrew` in Hebrew letters, each typed by the person and never taken from `name`. Each is normalised to NFC, trimmed and 1 to 200 characters with no control character; `hebrew` keeps only Hebrew letters (the 22 letters and the five final forms) and single spaces, and its points, accents and direction marks are removed when it is saved (`SPELLING_INVALID` for anything else). Spellings are name terms for redaction (§10.5) and are in no search index. They are not in the bundle's entity block or in the MCP entity reads; the plain-file mirror, the entity's own export and an entity transfer carry them, and the placeholder that stands for an entity in a transfer does not. |
| `property` | `{ facing_degrees?, period? }` \| null | Only on an entity of type `property`; any other type refuses it (`PROPERTY_NOT_ALLOWED`). `facing_degrees` is a number from 0 up to but not including 360 (`FACING_INVALID` otherwise), as the person measured it with a compass: the app suggests none and applies no correction for magnetic declination. `period` is an integer from 1 to 9 (`PERIOD_INVALID` otherwise). Read only by the Feng Shui provider (§12.14); it leaves only inside that provider's payload, through the chart gate (§10.5), and the bundle's entity block and the MCP entity reads do not carry it. |
| `links` | `{ entity_id, relation, note }[]` | Graph edges ("partner of", "owned by", "part of"). |
| `is_client` | boolean | Enables professional fields (§13). |
| `privacy_class` | enum `private` \| `client` \| `public_figure` | Default `private`. |
| `consent` | `{ llm_export: boolean, redaction_min: none\|pseudonymize\|strip, recorded_at, note }` | For clients: must be captured before any bundle includes their data. Owner-self defaults to `llm_export: true, redaction_min: none`. |
| `pseudonym` | string | Stable alias used by the redaction layer ("Person A", "Property B"). Auto-assigned, editable. |
| `derived_charts` | ContextSnapshot[] | Natal chart, 命盘, 八字 — computed from `birth`, cached with provider version. |
| `created_at`, `updated_at`, `deleted_at` | | |

### 5.10 Interpretation

| Field | Type | Notes |
|---|---|---|
| `id` | uuidv7 | |
| `reading_id`, `reading_revision` | | Which revision of the reading this interprets. |
| `author` | `{ type: human\|llm, name, provider?, model?, client_id? }` | `client_id` when written via MCP. |
| `channel` | enum `manual` \| `paste` \| `mcp` | |
| `status` | enum `pending` \| `accepted` \| `rejected` | `channel: mcp` starts `pending`. `channel: manual` and `channel: paste` start `accepted`, because a person performed the act. |
| `status_changed_at` | timestamp \| null | Set when the person accepts or rejects the item. |
| `body_markdown` | markdown | Full text as pasted/received (trailer removed into `structured`). |
| `structured` | Trailer object \| null | Parsed trailer (§10.2). |
| `prompt_ref` | `{ template_id, template_version, blocks[], toggles{}, redaction_profile, bundle_hash, bundle_variant }` \| null | Null for manual human notes. |
| `language` | BCP 47 | Detected or set. |
| `rating` | integer 1–5 \| null | User's quality rating of this interpretation. |
| `created_at`, `updated_at`, `deleted_at` | | |

A `rejected` interpretation is kept for audit and hidden from reading views, bundles, statistics and open-loop lists. More generally, only `accepted` interpretations are read by any surface, including search and the MCP read tools. Pending items appear only in the Pending queue (§8.6), and rejected items only in the audit log (§5.13).

### 5.11 Prediction and FollowUp

| Prediction field | Type | Notes |
|---|---|---|
| `id`, `interpretation_id`, `reading_id` | | |
| `text` | string | |
| `horizon` | `{ kind: absolute\|relative\|open, from?, to?, relative?: string }` | Relative strings like `"2-3 weeks"` are parsed into `from/to` using `occurred_at`. |
| `confidence` | number 0–1 \| null | As declared by the author. |
| `check_in_at` | timestamp \| null | Scheduled reminder; default = `horizon.to` or `occurred_at + 21 days`. |
| `status` | enum `open` \| `confirmed` \| `partly` \| `missed` \| `unclear` \| `withdrawn` | |

| FollowUp field | Type | Notes |
|---|---|---|
| `id`, `reading_id`, `prediction_id?` | | A follow-up may be general (whole reading) or tied to one prediction. |
| `recorded_at` | timestamp | |
| `outcome` | enum `happened` \| `partly` \| `did_not` \| `unclear` | |
| `text` | markdown | What actually happened. |
| `rating` | integer 1–5 \| null | How useful the reading was in hindsight. |

### 5.12 Prompt blocks and templates

Data model in §10.3; stored as a prompt pack (§6.7) so they are portable.

### 5.13 Supporting records

| Record | Fields |
|---|---|
| **Attachment** | `id, owner_type (reading\|entity\|interpretation), owner_id, kind (photo\|bundle\|report\|other), mime, bytes, sha256, width, height, caption, exif_stripped: boolean, created_at`. Original stored under `attachments/<sha256 prefix>/`, thumbnails generated. EXIF GPS MUST be stripped on import unless the user opts in. |
| **Revision** | `id, reading_id, revision, snapshot (JSON of core fields), reason, created_at`. |
| **Tag** | `name, color?, description?`; many-to-many with readings and entities. |
| **ContextSnapshot** | `id, provider_id, provider_version, input_hash, as_of, location, payload (JSON), rendered_text (per locale), created_at`. |
| **ExportRecord** | `id, reading_id?, entity_ids[], variant, redaction_profile, destination (clipboard\|file\|mcp:<client_id>), bundle_hash, bytes, chart_ref?, created_at`. `chart_ref` marks the copy of a birth chart, or the picture of one that was saved as a file, which is an export like any other (§10.5). It is `{ kind: entity_chart, providers[], as_of, language }` (`language` is `zh-CN`, `zh-TW` or `en`) and, for a picture saved as a file, seven optional fields, all absent from the record of a copy: `format` (`svg` or `png`); `view`, the picture drawn, a built-in picture kind or `pack:<pack id>/<kind>` for a diagram pack (at most 64 characters, §12.18); `pack`, `{ id, version, hash? }`, the diagram pack that drew a `pack:` view, with its checksum (`sha256:` and 64 hexadecimal digits) when it is known; `style`, `default` or the `id@version` of the chart style pack the picture was drawn in; `text_mode` (`live` or `outlined`); `theme` (`light`, `dark` or `print`); and `header` (`minimal`, `label` or `full`). `view` and `pack` are independent: a record may hold either without the other. The record holds no chart text, picture, birth data or name. |
| **AuditEvent** | `id, actor (user\|mcp:<client_id>\|system), action, target_type, target_id, details, created_at`. |
| **PackInstall** | `pack_id, version, kind, source (builtin\|import\|user), installed_at, enabled, checksum`. |
| **PersonalAnnotation** | `id, kind (card\|deck\|spread\|position\|hexagram\|trigram\|method), pack_id, ref, locale (null = every language), name?, note?, review (none\|needs_review\|approved), review_note?, created_at, updated_at, deleted_at`. The person's private marginalia on pack content (§6.4); one per `(kind, pack_id, ref, locale)`. |
| **Settings** | user profile: name, default `tz`, locale chain and card language, default deck/spread, redaction defaults and options (`keep_birth_data`, `keep_locations`, `coarsen_dates`, `redact_unlinked_names`), the active method pack per adapter (`method_packs`, §6.6), chart choices (`charts`, §12.8; each chart system added by milestone MM has a group there with an `enabled` switch, default off), Beginner mode (`beginner_mode`, default off, and `help_asked_at`, the time the first-run question was answered, §6.10), the active guide pack per scope (`guide_packs`, §6.10), the MCP switch (default off, §11.1), MCP clients and their scopes. |

### 5.14 Statistics (definitions)

All statistics are computed over a filter `{ method?, deck?, canonical?, querent?, date range, tags[], include_roles[] }` (default roles: `position` only).

- **Card frequency**: count of placements per canonical key (fallback: per `card_ref` for decks without canonical keys). Expected count under a uniform draw = `total_placements / deck_size`. A card is flagged as a **recurring card** ("stalker") when `observed ≥ 2 × expected` and the binomial two-sided p-value `< 0.05` with `n = total_placements, p = 1/deck_size`. Label this as a heuristic in the UI.
- **Orientation distribution**: share per orientation key, per deck.
- **Suit / element balance** (tarot): minor arcana counts by suit and by element using the deck's `correspondences` (default: wands→fire, cups→water, swords→air, pentacles→earth). Majors ratio and court-card ratio separately.
- **Time series**: counts by ISO week, month, 农历 month, moon-phase octant, weekday.
- **Lenormand**: adjacency pair counts in grid spreads; card-in-house frequency.
- **Question categories and tags** over time.
- **Interpretation quality** (accepted interpretations only): distribution of `rating` and follow-up outcomes grouped by `author.provider/model` and by `prompt_ref.template_id@version`.

---

## 6. Pack formats (normative)

### 6.1 Common rules

- A pack is a directory, or a `.zip` of that directory, with a manifest file at its root named by kind: `deck.yaml`, `overlay.yaml`, `spread.yaml`, `method.yaml`, `prompts.yaml`, `guide.yaml`. A `pack.yaml` MAY wrap several packs (`contents: [ { kind, path } ]`).
- Every manifest starts with `schema: seshatlas/<kind>/v1`, `id`, `version` (semver), `name` (i18n), `license`.
- Optional common fields: `description`, `publisher`, `authors[]`, `homepage`, `locales[]`, `requires[] ({ id, range })`, `private` (boolean), `export_policy`.
- `export_policy` defaults: `{ share_pack: true, images_in_bundle: false, meanings_in_bundle: true }`. Imported commercial decks SHOULD be installed with `share_pack: false`.
- Validation: `seshatctl pack validate <path>` runs JSON Schema validation (Appendix A) plus semantic checks (band coverage, unique keys, image files exist, canonical keys match the method registry, `requires` satisfiable). Validation errors block install; warnings do not.
- Installation pins `(id, version)`. Installing a new version keeps the old one until no reading references it (`seshatctl pack gc`). Readings reference `id@version`.
- Import sources: local path, zip upload in the UI, URL (zip), git repository (later).
- Export: `seshatctl pack export <id>[@version] --zip`. Respects `export_policy.share_pack` (refuses with a message when false). The plain-file mirror (§14.3) respects it too, for a deck and for a diagram pack (§12.18): it does not copy the files of such a pack when `share_pack` is false, and a diagram pack is also not copied when any of its credits has `use: personal`; it leaves a stub in their place. The backup (§14.2) keeps every installed pack.

### 6.2 Deck pack

Directory layout:

```text
rws-1909/
  deck.yaml
  ATTRIBUTION.md              # optional, recommended
  meanings/
    en.yaml
    zh-CN.yaml
  images/
    back.jpg
    major-00.jpg
    cups-03.jpg
  # or, instead of per-card files:
  atlas.webp
  atlas.json
```

`deck.yaml` fields:

| Field | Required | Notes |
|---|---|---|
| `schema` | yes | `seshatlas/deck/v1` |
| `id`, `version`, `name`, `license` | yes | Common rules. |
| `system` | yes | Method id this deck belongs to (`tarot`, `lenormand`, `oracle`, `runes`, `playing-cards`, …). |
| `structure` | yes | `type` ∈ `tarot-78` \| `numbered` \| `suits-ranks` \| `freeform`, plus type-specific fields: `tarot-78 { strength_justice: rws\|marseille, suit_names{}, court_names{} }`, `numbered { count }`, `suits-ranks { suits[], ranks[], extras[] }`, `freeform { count }`. |
| `orientation_model` | yes | See §6.3. |
| `reading_conventions` | no | `{ reversals: boolean, combination_based: boolean, notes: i18n }` — advisory metadata used by bundles and the UI. |
| `images` | no | `{ type: files, path, pattern: "{key}.jpg", back }` or `{ type: atlas, image, map }` where `map` is an atlas JSON (`{ "<key>": { x, y, w, h } }`). Decks without images render a text card. |
| `locales` | yes | Locales that have `meanings/<locale>.yaml`. |
| `default_locale` | no | Used for plain-string shorthand. |
| `canonical_system` | no | For oracle decks that share keys. |
| `cards[]` | yes | Each: `key` (required), `name` (i18n, required), `canonical` (optional, validated against registry), `number`, `arcana`, `suit`, `rank`, `image` (overrides pattern), `reversible` (default true), `orientation_model` (per-card override), `correspondences` (free map: element, planet, zodiac, numerology, inset playing card, aett …), `tags[]`. |

`meanings/<locale>.yaml`:

| Field | Notes |
|---|---|
| `schema` | `seshatlas/meanings/v1` |
| `deck`, `locale` | |
| `cards.<key>` | `{ keywords[], text, by_orientation { <orientation-key>: text }, notes, correspondences{} }`. `text` is the general meaning; `by_orientation.upright` MAY repeat it. For banded models, keys are band keys. |

### 6.3 Orientation models

Four YAML documents (separated by `---`), one per model type:

```yaml
# type: none — no orientation (most Lenormand decks, many oracle decks)
orientation_model:
  type: none
---
# type: binary — upright / reversed toggle
orientation_model:
  type: binary
  labels:
    upright: { en: "Upright", zh-CN: "正位" }
    reversed: { en: "Reversed", zh-CN: "逆位" }
---
# type: banded — user-defined degree bands (round decks, or finer rectangular reading)
orientation_model:
  type: banded
  zero: top                 # where 0 degrees points; only "top" in v1
  direction: clockwise      # only "clockwise" in v1
  bands:
    - key: upright
      from: 345
      to: 15
      label: { en: "Upright", zh-CN: "正位" }
    - key: right_tilt
      from: 15
      to: 165
      label: { en: "Tilted right", zh-CN: "右倾" }
      fallback: upright     # which base text to use when this band has no text
      hint: { en: "Energy moving outward / emerging." }
    - key: reversed
      from: 165
      to: 195
      label: { en: "Reversed", zh-CN: "逆位" }
    - key: left_tilt
      from: 195
      to: 345
      label: { en: "Tilted left", zh-CN: "左倾" }
      fallback: reversed
      hint: { en: "Energy held inward / receding." }
---
# type: continuous — store degrees only, no bands
orientation_model:
  type: continuous
  continuous_hint: { en: "Read the exact angle intuitively; 0 is upright, 180 reversed." }
```

Rules: band `from`/`to` are degrees in `[0, 360)`; a band wraps when `from > to`; bands MUST tile `[0, 360)` exactly (no gaps, no overlaps); `key` matches `^[a-z][a-z0-9_]*$`; `upright` MUST exist as a band key in banded models (so fallbacks terminate). Per-card `orientation_model` overrides the deck's; per-card `reversible: false` forces `upright`.

### 6.4 Overlay pack

```yaml
schema: seshatlas/overlay/v1
id: kwongtn/rws-personal
version: 0.3.0
name: { en: "My RWS notes" }
license: { spdx: "UNLICENSED", note: "Personal, not for redistribution." }
private: true
overlay_for: rws-1909          # deck id; applies to any installed version unless overlay_for_range is set
overlay_for_range: ">=1.0.0 <2.0.0"
locale: en
priority: 100                  # lower applies first; the personal overlay edited in the UI is always last
cards:
  cups-03:
    keywords_add: ["friends who show up"]
    keywords_remove: ["celebration"]
    text: "Replaces the base general meaning entirely."
    by_orientation:
      reversed: "Replaces only the reversed text."
    notes: "Appended as a dated note; never replaces."
  major-13:
    by_orientation:
      right_tilt: "Change that is already in motion."
position_meanings:
  horseshoe-7:
    outcome:
      cups-03: "In the outcome position I read this as a reunion rather than a party."
```

Merge semantics (applied in priority order, personal overlay last):

| Field | Semantics |
|---|---|
| `keywords` | Replace the whole list. |
| `keywords_add` / `keywords_remove` | Append (deduplicated) / remove (case-insensitive). |
| `text` | Replace. |
| `by_orientation.<key>` | Replace only that key. |
| `notes` | Append as a dated note (source = overlay id). |
| `correspondences` | Shallow merge. |
| `position_meanings` | Replace per `(spread, position, card)` triple. |

An overlay MAY target a deck that is not installed; it stays dormant with a warning. Overlays MAY also add `cards.<key>` entries for cards absent from the base deck only when `allow_new_cards: true` (used to extend a deck with extra cards without forking it).

**Personal annotations.** Above the personal overlay sits one more private layer that is not a pack: the person's own **name**, **note** and **review flag** (`none`, `needs_review`, `approved`) on any pack content (a card, deck, spread, position, hexagram, trigram or method; record in §5.13). It lets the owner, or anyone who imports a deck, rename and annotate without editing or forking the pack (P9). Precedence is pack < overlay < personal annotation. A personal name for a locale replaces the pack's name for that locale only (the locale chain is unchanged) in the catalogue, readings, search, bundles and MCP; a note changes no meaning text. Notes and review notes stay private: they go only to the person's own session and to the mirror (§14.3), never into a bundle, an MCP response, an export or a log, and there is no bundle toggle for them. A personal name does appear in bundles, and because the person typed it, it is redacted like other record text (§10.5). Annotations are keyed by pack id, not version, so they survive removing a pack and apply again when it is reinstalled. They belong to the person and are not shared with a pack.

### 6.5 Spread pack

| Field | Notes |
|---|---|
| `schema` | `seshatlas/spread/v1` |
| `id`, `version`, `name`, `license` | |
| `systems` | Method ids this spread is meant for (`["tarot", "oracle"]`). Advisory: the UI warns but does not block. |
| `description`, `instructions` | i18n text (how to lay it, how to read it). |
| `layout` | `{ type: free, aspect }` — positions carry `x, y` in `[0,1]` (centre of card), optional `w` (card width as fraction of layout width, default 0.12), optional `rotation` (degrees, visual only, e.g. the crossing card); `{ type: grid, cols, rows, naming: "r{row}c{col}" }` — positions are generated and MAY be individually overridden; `{ type: none }` — no layout (list view). |
| `allow_extra_cards` | boolean, default true. |
| `min_cards`, `max_cards` | For variable-length lines ("3 to 7 cards in a row"). When set, positions `line-1..line-N` are generated. |
| `positions[]` | `key` (required), `order` (required, 1-based), `label` (i18n), `meaning` (i18n), `x, y, w, rotation`, `optional` (default false), `allow_stack` (default false), `group` (string), `house` (integer, Lenormand). |
| `houses` | For Lenormand grids: `{ source: card_numbers }` means house n = card number n; or an explicit map. |

Generated grid position keys are `r1c1 … r{rows}c{cols}`, `order` row-major, `house = (row-1)*cols + col` when `houses.source = card_numbers`.

### 6.6 Method pack

A method pack carries **data** for a divination system and names the **adapter** (code) that interprets that data. Built-in adapters: `tarot`, `lenormand`, `oracle`, `runes`, `playing-cards`, `iching`, `freeform`, plus chart-based `ziwei`, `bazi`, `western-astrology` (these are context providers rather than placement methods; see §12). The adapters `chart-style` and `chart-diagram` carry data for the chart pictures and calculate nothing; each has `input_kind: chart`. A `chart-style` pack changes how the built-in pictures are drawn (a palette, glyphs, layout numbers and short labels; `docs/CHART-STYLE-PACKS.md`), and a `chart-diagram` pack draws a picture of its own from a template (§12.18). The adapter `rules` is built: it carries a person's own rules that flag readings, calculates nothing and has `input_kind: none` (rule packs, below). A further adapter, `rectification` (birth-time rectification, milestone MRE in §16), is planned and not built yet; its input kind is `questionnaire`. Further chart adapters are planned and not built yet (milestone MM in §16): `mesoamerican`, `hebrew`, `human-design`, `vedic`, `kp`, `numerology`, `gematria` and `feng-shui`. Each is added to this list when it ships.

```yaml
schema: seshatlas/method/v1
id: iching
version: 1.0.0
name: { en: "I Ching", zh-CN: "周易" }
license: { spdx: "CC0-1.0", note: "Hexagram structure and classical 卦辞 are public domain; translations are not included." }
adapter: iching                   # must be a registered adapter id
input_kind: cast                  # cards | cast | chart | freeform | questionnaire | none
cast_schema: ./cast.schema.json   # JSON Schema for Reading.cast
data:
  - ./hexagrams.yaml
  - ./trigrams.yaml
bundle_template: ./bundle.md.hbs  # Handlebars template rendering the method section of a bundle
```

Adapter contract (TypeScript, `packages/core/src/methods/`):

```ts
export interface MethodAdapter<Cast = unknown, Facts = unknown> {
  id: string;
  inputKind: 'cards' | 'cast' | 'chart' | 'freeform' | 'questionnaire' | 'none';
  /** Validate placements and/or cast against deck/spread/method data. */
  validate(reading: ReadingDraft, ctx: AdapterContext): ValidationResult;
  /** Deterministic derived facts: second hexagram, elemental balance, house assignments, adjacency pairs. */
  deriveFacts(reading: Reading, ctx: AdapterContext): Facts;
  /** Markdown section for the bundle; MUST be deterministic for the same inputs. */
  renderBundleSection(reading: Reading, facts: Facts, opts: BundleOptions): string;
  /** Optional statistics hooks (e.g. Lenormand adjacency). */
  stats?: StatsHooks;
}
```

Third-party method packs MAY ship data for an existing adapter (e.g. a Kipper deck for the `lenormand` adapter with `structure.type: numbered`). New adapters require code; the pack loader MUST reject a method pack whose `adapter` is unknown with a clear message.

**Several packs per adapter (pluggable by design).** A method pack with its own `id` installs next to the built-in one and does not replace it; several versions of one id coexist too. The person chooses the **active** pack for each adapter in Settings (`method_packs.active[adapter]`). With no choice, the default is the enabled pack whose id is the adapter (a replacement of the built-in installs under that id), else the first enabled pack of the adapter. Importing, replacing or updating a pack never changes the choice, and no MCP client can change it. A reading records the pack it was saved with in `method_pack` (`<pack-id>@<version>`, §5.3) and keeps being shown, searched and bundled with that pack. A reading saved without one follows the default. If the recorded pack is gone, another version of the same id is used, else the active pack, and the UI says so. The adapter still checks the pack's data: a pack for `iching` whose tables fail the adapter's checks is refused at install. Decks coexist in the same way and need no setting, because a reading pins its deck in `deck_ref`.

**Chart-data packs.** A method pack with `adapter: ziwei`, `bazi` or `western-astrology` and `input_kind: chart` carries the calculation tables of that provider as YAML, so the owner can swap in a table instead of waiting for code (§12.8). The built-in packs `ziwei-default`, `bazi-default` and `western-astrology` write out the common tables.

**Rectification packs.** A method pack with `adapter: rectification` and `input_kind: questionnaire` carries a question bank (`questions.yaml`) and, optionally, the rules of the soft techniques (`techniques.yaml`) and named presets (`schools.yaml`), all listed in `data`. Like chart-data packs they follow the several-packs-per-adapter rule above (the person chooses the active bank), and the loader checks their data in code (unknown predicate kinds, oversize tables and unknown fields refused). A rectification pack holds questions and rules, never interpretation text (P2); a rule table is shown only as "rule of pack X held or not".

**Rule packs.** A method pack with `adapter: rules` and `input_kind: none` carries, in the data files listed in `data`, rules that the person or another author wrote to flag readings: each rule has an id, a label and a condition on the reading, its I Ching cast and its predictions. The pack calculates nothing at import. Its rules are evaluated at read time against the reading that the person has open. Unlike the other method packs there is no active pack and no choice: the newest version of every installed and enabled `rules` pack runs, because rules add up and do not replace each other. The data file is checked in code like that of the other data-only adapters (unknown keys and values refused), with at most 200 rules in a pack, a condition at most 4 levels deep and lists of at most 64 entries; the key tables are in the authors' guide, `docs/RULES-PACKS.md`. A match is a derived fact (P3) and is never stored. A rule label is a name that the author wrote and never a meaning (P2). The built-in set ships no rules. Import is admin-only and instance-wide, as for every pack, so the labels of an imported pack are visible to every account.

### 6.7 Prompt pack

```yaml
schema: seshatlas/prompts/v1
id: default-prompts
version: 1.0.0
name: { en: "Default prompt blocks" }
license: { spdx: "CC0-1.0" }
blocks:
  - id: persona.reflective-reader
    category: persona             # persona | method | context | question | output | guardrail
    title: { en: "Reflective tarot reader" }
    body: |
      You are an experienced tarot reader who treats the cards as a mirror for reflection.
      You speak plainly, avoid fatalism, and connect each card to the position it was laid in.
  - id: context.deck-meanings
    category: context
    title: { en: "Include the user's own card meanings" }
    toggle: deck_meanings         # binds this block to a bundle section toggle
  - id: output.sections-and-trailer
    category: output
    title: { en: "Sectioned answer with JSON trailer" }
    body: |
      Structure your answer as: Overview; Card by card (by position); Synthesis; Advice; Open questions.
      Finish with the JSON trailer described in the Instructions section.
templates:
  - id: tpl.standard-tarot
    version: 1
    name: { en: "Standard tarot reading" }
    blocks:
      - persona.reflective-reader
      - method.tarot-core
      - context.deck-meanings
      - context.spread-meanings
      - context.querent
      - context.history
      - output.sections-and-trailer
      - guardrail.no-invented-cards
    defaults:
      toggles: { deck_meanings: true, spread_meanings: true, querent: true, history: 3, astro: false }
      variant: full
    variables:
      tone: "warm, direct"
```

Variables use double-brace syntax (`{{tone}}`, `{{reading.question}}`, `{{entity.name}}`); the renderer is a restricted Handlebars (no helpers that read files or run code). Block `body` and `title` are i18n-able (`body: { en: ..., zh-CN: ... }`).

### 6.8 Validation, versioning, conflicts

- Schemas live in `schemas/*.json` (generated from Zod in `packages/core`) and are the published contract.
- `seshatctl pack validate` exit codes: `0` ok, `1` warnings only, `2` errors.
- Semantic checks beyond schema: unique `cards[].key`; canonical keys valid for `system`; `tarot-78` decks have exactly 78 cards unless `structure.extras` lists additions; band tiling; image files exist (or `images` absent); spread position keys unique; `requires` satisfiable; overlays reference existing card keys (warning if the target deck is not installed); for guide packs, the checks of §6.10.
- Two packs with the same `id` and different `publisher` are different packs only if namespaced; identical unnamespaced ids conflict and the import MUST ask (replace / keep both by renaming the import with a suffix).
- Minor/patch upgrades of a deck keep card keys stable (validator warns on removed keys; readings referencing removed keys render with a "key missing in vX" badge but never lose data).

### 6.9 Licensing and privacy flags

- `license.spdx` is required; use `UNLICENSED` for personal content and `LicenseRef-Commercial-Personal-Use` for scans of a purchased deck.
- Default built-in deck is Rider–Waite–Smith (1909). Pamela Colman Smith died in 1951, so the imagery is in the public domain in the United States (published 1909) and in life+70 jurisdictions since 2022. Ship it with `export_policy.share_pack: true`.
- For imported commercial decks the UI MUST default `export_policy.share_pack: false` and `images_in_bundle: false`, and explain why in one line. A deck whose `share_pack` is false is not copied into the plain-file mirror (§14.3).
- Bundles never include images unless `images_in_bundle: true` (and then only as attachments the LLM client can read, never embedded base64 in Markdown).

### 6.10 Guide pack

A guide pack carries **words about a tradition**: what a term is, and where a thing comes from. Beginner mode (§16, M8) shows them on request, as a short explanation behind a small (i) button and as a collapsed "Background" with history and sources. A guide is reference content. It never carries interpretation (P2): it says what a word means in the tradition and where a thing came from, never what a card, star or placement means for this person. Meanings stay in deck packs (§6.2) and overlays (§6.4).

Directory layout:

```text
lenormand-background/
  guide.yaml
  ATTRIBUTION.md              # optional, recommended
  terms/
    en.yaml
    zh-CN.yaml
  background/
    en.yaml
    zh-CN.yaml
  lessons/                    # reserved for M8.5; M8 does not read it
```

A guide has `terms/`, `background/` or both, and no images. `lessons/` and `sandbox/` are reserved for the optional lesson and sample-person files of milestone M8.5 (`docs/ideas/m8-5-learners-section.md`); M8 does not read them, and the validator warns that it ignores any file found there. A `pack.yaml` MAY ship a guide with the deck it explains (`contents: [ { kind: deck, path: ./deck }, { kind: guide, path: ./guide } ]`). The pack limits of the loader apply (a text file is at most 4 MiB).

`guide.yaml` fields:

| Field | Required | Notes |
|---|---|---|
| `schema` | yes | `seshatlas/guide/v1` |
| `id`, `version`, `name`, `license` | yes | Common rules (§6.1). `license.spdx` is required (§6.9). |
| `scope` | yes | What the guide is about. Built-in scopes: `app` (the app's own concepts), `tarot`, `lenormand`, `runes`, `playing-cards`, `iching`, `ziwei`, `bazi`, `western-astrology`, `spreads`. Any other lowercase id is a custom scope. The person chooses one active guide per scope (below). |
| `namespaces` | no | The term namespaces this guide defines. Default `[<scope>]`. A built-in guide for a chart scope lists its own (for example `planet`, `sign` and `aspect` for `western-astrology`). |
| `locales` | yes | Locales that have a `terms/<locale>.yaml` or a `background/<locale>.yaml`. |
| `targets[]` | no | `{ kind: deck \| spread \| method, id, range? }`: the packs the backgrounds are about; `range` is a semver range of that pack. Every pack that a background entry names MUST be listed. |
| `description`, `publisher`, `authors[]`, `homepage`, `private`, `export_policy`, `requires[]` | no | Common fields (§6.1). |

`terms/<locale>.yaml`:

| Field | Notes |
|---|---|
| `schema` | `seshatlas/guide-terms/v1` |
| `guide`, `locale` | The guide's `id`, and the locale of this file (it MUST equal the file name). |
| `terms.<id>` | One entry per term id. `term`: the word as printed, 1 to 80 characters. `short`: 1 to 200 characters of plain text on one line. `body`: optional, up to 1,200 characters, Markdown subset. `aliases[]`: other spellings, up to 20, each up to 80 characters. `see[]`: up to 20 term ids of the same guide. `sources[]`, `review`: below. |

`background/<locale>.yaml`:

| Field | Notes |
|---|---|
| `schema` | `seshatlas/guide-background/v1` |
| `guide`, `locale` | As above. |
| `entries[]` | `id` (unique in the file, `^[a-z0-9][a-z0-9-]{0,62}$`, so that locales can be matched), `target`, `title` (1 to 80 characters, plain text), `kind`, `certainty`, `body` (1 to 2,000 characters, Markdown subset), `sources[]` (at least one) and `review`. |

An entry's `target` is `{ kind: deck, id }`, `{ kind: card, deck, key }`, `{ kind: spread, id }`, `{ kind: position, spread, key }`, `{ kind: method, id }` or `{ kind: term, id }` (a background about a glossary term). Its `kind` is one of `history`, `provenance`, `culture`, `iconography` (what is drawn), `etymology` and `method` (how the tradition lays or casts). There is no `meaning` and no `advice`. Its `certainty` is shown to the person with the entry: `documented` (sources show it), `traditional` (told, not shown), `disputed` (sources disagree: the entry states the positions and who holds them, and at least one source has `reports_dispute: true`) or `unknown` (no origin is known, and the entry says so).

**Sources.** `sources[]` items are `cite` (1 to 300 characters), `url` (https only), `accessed` (a date written `"YYYY-MM-DD"`, only with a `url`), `quote` (up to 300 characters, only with `quote_license`, which is `public-domain` or an SPDX identifier) and `reports_dispute`. A cite names the edition and the page or section, or a URL with the date it was read. A quotation is short, and a pack never copies a published text.

**Review.** `review` is `{ status: draft | reviewed, drafted_by: agent | human, checked_by?, date }`. `reviewed` needs `checked_by` (a name) and the date of the sign-off. A term or entry whose status is `draft` is shown with a "Draft, not yet reviewed" badge. A guide without `review` shows no badge; every term and entry of a built-in guide MUST carry it (a repository test, not a validator rule).

**Term ids.** A term id is `<namespace>:<name>`: a lowercase ASCII namespace (`^[a-z][a-z0-9-]*$`) and a name of 1 to 80 characters without white space, `:`, `/`, `?` or `#`, so Chinese names are allowed. Examples: `tarot:arcana`, `planet:mars`, `ziwei-star:紫微`. A guide defines only ids whose namespace is in its `namespaces`. The scope of an id is the scope of the guide that lists its namespace. A YAML key that contains `:` may need quotes.

**Markdown subset.** `body` is Markdown restricted to paragraphs, emphasis, strong, bulleted and numbered lists, blockquotes and links. A link is `https` (a plain `http` link is allowed with a warning). There is no HTML (a `<` that starts a tag is an error), no heading, image, table or code, no `mailto:` or other scheme, and no autolink: a bare URL is plain text. The renderer never inserts raw HTML, and a link opens with `rel="noopener noreferrer"`. `term`, `short`, `title` and `cite` are plain text. Limits count Unicode characters, so a Chinese text of 80 characters is within 80.

**One active guide per scope.** Several guides can serve one scope and install side by side under their own ids. The person chooses the **active** guide of each scope in Settings (`guide_packs.active[scope]`, the same shape as `method_packs`, §6.6). With no choice, the default is the built-in guide of the scope, else the first enabled guide of the scope. Importing, replacing or updating a guide never changes the choice, and no MCP client can change it.

**Which guide answers.** The answer is found per term id and per entry target: the active guide of the scope first, then the built-in guide of the scope; if neither has it, nothing is shown (no (i), no Background). The text names the guide that supplied it. The scope of an entry target is the scope of the pack it names: the `system` of a deck, `spreads` for a spread or position, the `adapter` of a method, the scope of the namespace for a term. For the scope `app`, the interface catalogs come last: explanations of the app itself are interface text and live there, and a guide of that scope MAY replace them. Guide text follows the content chain of §14.5 (the interface language, then `en`, then the first language in `locales`); a Simplified text is converted for `zh-TW`, and a `zh-TW` file, which MAY be partial, wins. A reading does not record a guide: replacing or removing one changes only what is shown.

**What a guide may say (P2).** A **term** says what a word or sign is: the literal gloss of a name (夫妻宫, the "spouse palace"), its place in a structure, how it is counted or placed. A **background entry** says where a thing comes from, who made it and how it was used: a claim about the past or a tradition, with a source. A symbol is explained only as an attributed report ("Waite wrote that the dog stands for ..."), with the citation, never in the app's voice. A guide never says what a card, star, house or placement means for this person, never predicts or advises, and never judges (good, bad, strong, weak, lucky). The traditional subject matter of a house or palace and the "nature" of a star are the tradition's interpretation: they belong to a deck's `meanings` or an overlay, written by a person. A test for each sentence: would it be equally true for anyone who draws or charts this? If it changes with the person, it is interpretation. Guide text is reference content, not the record: it is never added to a bundle, an export, a statistic or any MCP tool or resource response (P7); there is no write path to it from MCP and nothing in it is `pending` (P10); the app does not record which terms or backgrounds a person opens; and it never picks, orders or rotates a term or background to show (P1).

**Validation.** `seshatctl pack validate` checks a guide as follows; errors block install, warnings do not.

- Errors: the schemas (Appendix A.12 to A.14); `guide` equals the manifest `id`, `locale` equals the file name, every file's locale is in `locales` and every listed locale has a `terms` or a `background` file; term and entry ids are unique in a file; the namespace of every term id is in `namespaces`; the limits; the Markdown subset; every `see` id is defined in the same terms file, and every `term` target in the terms file of the same locale; every pack named by a `deck`, `card`, `spread`, `position` or `method` target is in `targets`.
- Warnings (exit code `1`, §6.8): a pack in `targets` that is not installed (the guide stays dormant for it, as an overlay does), an installed pack outside its `range`, a `card` or `position` key the installed pack does not have; locale parity, that is, an id present in one locale and missing in another (a `zh-TW` file is left out, because it MAY be partial); a plain `http` link; a namespace listed by guides of two scopes (the built-in guide wins); a file in `lessons/` or `sandbox/`; and the **P2 lint**.
- The P2 lint is a heuristic, not a proof: it catches a slip, not an intention. It looks in `term`, `short`, `title` and `body` (not in `sources[].quote`) for the second person ("you", "your", 你), predictive modals ("will", "should") and value words ("lucky", "favourable", 吉, 凶), from a word list per locale that the validator holds and can change without a schema change.
- Built-in guides MUST validate with no errors and no warnings.

Examples (illustrative; the history in the second one is the pack author's draft and has not been checked against its sources). A glossary guide:

`packs/guides/tarot-terms/guide.yaml`:

```yaml
schema: seshatlas/guide/v1
id: tarot-terms
version: 1.0.0
name: { en: "Tarot terms" }
description: { en: "What the words of the tarot are. Not what a card means." }
license: { spdx: "CC0-1.0" }
scope: tarot
locales: [en]
```

`packs/guides/tarot-terms/terms/en.yaml`:

```yaml
schema: seshatlas/guide-terms/v1
guide: tarot-terms
locale: en
terms:
  tarot:arcana:
    term: "Arcana"
    short: "The two groups of a tarot deck: the 22 major arcana and the 56 minor arcana. From the Latin arcanum, a secret or mystery."
    body: |
      *Arcana* is the plural of the Latin *arcanum*, a secret or mystery.

      A standard 78-card tarot deck has two groups:

      - the **major arcana**: 22 named cards, numbered 0 to 21;
      - the **minor arcana**: 56 cards in four suits.
    aliases: ["arcanum"]
    see: ["tarot:major-arcana", "tarot:minor-arcana"]
    review: { status: draft, drafted_by: agent, date: "2026-11-08" }
  tarot:major-arcana:
    term: "Major arcana"
    short: "The 22 named and numbered cards of a standard tarot deck, 0 to 21, which belong to no suit."
    see: ["tarot:arcana"]
    review: { status: draft, drafted_by: agent, date: "2026-11-08" }
  tarot:minor-arcana:
    term: "Minor arcana"
    short: "The 56 suit cards of a standard tarot deck: four suits, each with ten numbered cards (ace to ten) and four court cards."
    see: ["tarot:arcana"]
    review: { status: draft, drafted_by: agent, date: "2026-11-08" }
```

A background guide for one deck:

`packs/guides/lenormand-background/guide.yaml`:

```yaml
schema: seshatlas/guide/v1
id: lenormand-background
version: 1.0.0
name: { en: "Petit Lenormand: history and sources" }
license: { spdx: "CC0-1.0", note: "Own words; short quotations only." }
scope: lenormand
locales: [en]
targets:
  - { kind: deck, id: petit-lenormand-36 }
```

`packs/guides/lenormand-background/background/en.yaml`:

```yaml
schema: seshatlas/guide-background/v1
guide: lenormand-background
locale: en
entries:
  - id: name-origin
    target: { kind: deck, id: petit-lenormand-36 }
    title: "Where the deck's name comes from"
    kind: provenance
    certainty: disputed
    body: |
      The 36-card pack now called Petit Lenormand goes back to a card game, *Das Spiel der Hoffnung* (the Game of Hope), published in
      Nuremberg in 1799. Marie Anne Lenormand (1772 to 1843) was a well-known Paris fortune-teller. Her name was attached to the deck
      later; no source known to the pack author shows that she designed it.
    sources:
      - { cite: "Pack ATTRIBUTION.md, petit-lenormand-36 (Hechtel, Nuremberg, 1799)" }
      - { cite: "German Wikipedia, 'Lenormandkarten'", url: "https://de.wikipedia.org/wiki/Lenormandkarten", accessed: "2026-11-05", reports_dispute: true }
    review: { status: draft, drafted_by: agent, date: "2026-11-06" }
```

---

## 7. Example packs

Everything in this section is a worked example of §6. Excerpts show the shape; §7.10 tells the implementing agent what to generate in full and from which sources.

### 7.1 Tarot — Rider–Waite–Smith 1909 (built-in default)

`packs/decks/rws-1909/deck.yaml` (excerpt):

```yaml
schema: seshatlas/deck/v1
id: rws-1909
version: 1.0.0
name: { en: "Rider–Waite–Smith (1909)", zh-CN: "韦特塔罗（1909）" }
description:
  en: "The 1909 Pamela Colman Smith illustrations. Default deck."
publisher: builtin
authors: ["Pamela Colman Smith (illustrations)", "A. E. Waite (design)"]
license:
  spdx: "CC0-1.0 AND MIT"
  note: "Images are public domain (artist died 1951). Card meanings derived from the MIT-licensed Tarotoo dataset; see ATTRIBUTION.md."
export_policy: { share_pack: true, images_in_bundle: false, meanings_in_bundle: true }
system: tarot
locales: [en, zh-CN]
default_locale: en
structure:
  type: tarot-78
  strength_justice: rws        # 8 = Strength, 11 = Justice
  suit_names:
    wands: { en: "Wands", zh-CN: "权杖" }
    cups: { en: "Cups", zh-CN: "圣杯" }
    swords: { en: "Swords", zh-CN: "宝剑" }
    pentacles: { en: "Pentacles", zh-CN: "星币" }
  court_names:
    page: { en: "Page", zh-CN: "侍从" }
    knight: { en: "Knight", zh-CN: "骑士" }
    queen: { en: "Queen", zh-CN: "王后" }
    king: { en: "King", zh-CN: "国王" }
orientation_model:
  type: binary
  labels:
    upright: { en: "Upright", zh-CN: "正位" }
    reversed: { en: "Reversed", zh-CN: "逆位" }
reading_conventions:
  reversals: true
  combination_based: false
images:
  type: files
  path: images/
  pattern: "{key}.jpg"
  back: images/back.jpg
cards:
  - key: major-00
    canonical: tarot:major:00
    name: { en: "The Fool", zh-CN: "愚者" }
    number: 0
    arcana: major
    correspondences: { element: air, planet: uranus, hebrew_letter: aleph }
  - key: major-08
    canonical: tarot:major:08
    name: { en: "Strength", zh-CN: "力量" }
    number: 8
    arcana: major
    correspondences: { element: fire, zodiac: leo }
  - key: major-11
    canonical: tarot:major:11
    name: { en: "Justice", zh-CN: "正义" }
    number: 11
    arcana: major
    correspondences: { element: air, zodiac: libra }
  - key: wands-01
    canonical: tarot:wands:01
    name: { en: "Ace of Wands", zh-CN: "权杖首牌" }
    arcana: minor
    suit: wands
    rank: "01"
    correspondences: { element: fire }
  - key: cups-03
    canonical: tarot:cups:03
    name: { en: "Three of Cups", zh-CN: "圣杯三" }
    arcana: minor
    suit: cups
    rank: "03"
    correspondences: { element: water, decan: "Mercury in Cancer" }
  - key: swords-queen
    canonical: tarot:swords:queen
    name: { en: "Queen of Swords", zh-CN: "宝剑王后" }
    arcana: minor
    suit: swords
    rank: queen
    correspondences: { element: air }
  # (remaining 72 cards follow the same shape; keys: major-00..major-21,
  #  <suit>-01..<suit>-10, <suit>-page, <suit>-knight, <suit>-queen, <suit>-king)
```

`packs/decks/rws-1909/meanings/en.yaml` (excerpt):

```yaml
schema: seshatlas/meanings/v1
deck: rws-1909
locale: en
cards:
  major-00:
    keywords: [beginnings, innocence, spontaneity, leap of faith]
    text: "A step into the unknown taken in good faith; potential before form."
    by_orientation:
      upright: "Fresh starts, openness, trusting the journey."
      reversed: "Recklessness, hesitation at the edge, naivety that needs grounding."
  cups-03:
    keywords: [community, celebration, friendship, shared joy]
    text: "Connection and mutual support; a gathering of people who lift each other."
    by_orientation:
      upright: "Friendship, celebration, collaboration bearing fruit."
      reversed: "Overindulgence, gossip, isolation from one's circle."
  # (remaining cards omitted)
```

`packs/decks/rws-1909/meanings/zh-CN.yaml` (excerpt):

```yaml
schema: seshatlas/meanings/v1
deck: rws-1909
locale: zh-CN
cards:
  major-00:
    keywords: [开始, 纯真, 自发, 信心一跃]
    text: "带着信任踏入未知；尚未成形的潜能。"
    by_orientation:
      upright: "新的开始、开放、信任旅程。"
      reversed: "鲁莽、在边缘犹豫、需要落地的天真。"
  # (remaining cards omitted)
```

### 7.2 Round tarot deck (banded orientation, user-imported scans)

Round decks such as Motherpeace are read by tilt, not just upright/reversed. No round-deck imagery or guidebook text is shipped (copyrighted); the owner imports their own scans. The pack below is the shape such an import produces. The meanings use **band keys** and fall back to the RWS base via `canonical` keys when the user has not written a band-specific text.

```yaml
schema: seshatlas/deck/v1
id: kwongtn/my-round-deck
version: 0.1.0
name: { en: "My round deck (personal scans)" }
publisher: kwongtn
license:
  spdx: "LicenseRef-Commercial-Personal-Use"
  note: "Scans of a purchased deck for personal use only."
private: true
export_policy: { share_pack: false, images_in_bundle: false, meanings_in_bundle: true }
system: tarot
locales: [en]
structure:
  type: tarot-78
  strength_justice: rws
  court_names: # this deck renames the courts; canonical keys keep statistics aligned
    page: { en: "Daughter" }
    knight: { en: "Son" }
    queen: { en: "Priestess" }
    king: { en: "Shaman" }
orientation_model:
  type: banded
  zero: top
  direction: clockwise
  bands:
    - { key: upright, from: 345, to: 15, label: { en: "Upright" } }
    - {
        key: right_tilt,
        from: 15,
        to: 165,
        label: { en: "Tilted right" },
        fallback: upright,
        hint: { en: "Energy emerging, moving outward." },
      }
    - { key: reversed, from: 165, to: 195, label: { en: "Reversed" } }
    - {
        key: left_tilt,
        from: 195,
        to: 345,
        label: { en: "Tilted left" },
        fallback: reversed,
        hint: { en: "Energy held inward, receding." },
      }
images:
  type: atlas
  image: atlas.webp
  map: atlas.json # { "major-00": { "x": 0, "y": 0, "w": 600, "h": 600 }, ... }
cards:
  - key: major-00
    canonical: tarot:major:00
    name: { en: "The Fool" }
    arcana: major
    number: 0
  - key: cups-queen
    canonical: tarot:cups:queen
    name: { en: "Priestess of Cups" }
    arcana: minor
    suit: cups
    rank: queen
  # (remaining cards omitted)
```

`meanings/en.yaml` for the same deck (excerpt showing band keys):

```yaml
schema: seshatlas/meanings/v1
deck: kwongtn/my-round-deck
locale: en
cards:
  cups-queen:
    keywords: [compassion, intuition, emotional depth]
    text: "Emotional wisdom held with care."
    by_orientation:
      upright: "Clear, centred compassion."
      right_tilt: "Compassion turned outward; caretaking that is visible to others."
      left_tilt: "Feelings held privately; processing before sharing."
      reversed: "Emotional flooding or withdrawal."
```

A placement for this deck stores `rotation_deg: 37` and derives `orientation_key: right_tilt`. If the owner later changes the bands to `[330,30)` etc., every past placement re-derives.

### 7.3 Petit Lenormand (36 cards)

Lenormand is read by combination and proximity; most readers do not use reversals. The deck has no canonical images shipped (the user imports their own); card names and numbers are traditional. Playing-card insets follow the standard Game-of-Hope correspondences (verify against a standard reference when generating).

```yaml
schema: seshatlas/deck/v1
id: petit-lenormand-36
version: 1.0.0
name: { en: "Petit Lenormand (36)", zh-CN: "雷诺曼（36张）" }
publisher: builtin
license: { spdx: "CC0-1.0", note: "Names, numbers and insets are traditional; no images shipped." }
system: lenormand
locales: [en, zh-CN]
structure:
  type: numbered
  count: 36
orientation_model:
  type: none
reading_conventions:
  reversals: false
  combination_based: true
  notes:
    en: "Read pairs and lines; the card next to the significator modifies it. Grand Tableau positions carry house meanings."
cards:
  - {
      key: "01",
      canonical: "lenormand:01",
      number: 1,
      name: { en: "Rider", zh-CN: "骑士" },
      correspondences: { inset: "hearts-9" },
    }
  - {
      key: "02",
      canonical: "lenormand:02",
      number: 2,
      name: { en: "Clover", zh-CN: "三叶草" },
      correspondences: { inset: "diamonds-6" },
    }
  - {
      key: "03",
      canonical: "lenormand:03",
      number: 3,
      name: { en: "Ship", zh-CN: "船" },
      correspondences: { inset: "spades-10" },
    }
  - {
      key: "04",
      canonical: "lenormand:04",
      number: 4,
      name: { en: "House", zh-CN: "房屋" },
      correspondences: { inset: "hearts-k" },
    }
  - {
      key: "05",
      canonical: "lenormand:05",
      number: 5,
      name: { en: "Tree", zh-CN: "树" },
      correspondences: { inset: "hearts-7" },
    }
  - {
      key: "06",
      canonical: "lenormand:06",
      number: 6,
      name: { en: "Clouds", zh-CN: "云" },
      correspondences: { inset: "clubs-k" },
    }
  - {
      key: "07",
      canonical: "lenormand:07",
      number: 7,
      name: { en: "Snake", zh-CN: "蛇" },
      correspondences: { inset: "clubs-q" },
    }
  - {
      key: "08",
      canonical: "lenormand:08",
      number: 8,
      name: { en: "Coffin", zh-CN: "棺材" },
      correspondences: { inset: "diamonds-9" },
    }
  - {
      key: "09",
      canonical: "lenormand:09",
      number: 9,
      name: { en: "Bouquet", zh-CN: "花束" },
      correspondences: { inset: "spades-q" },
    }
  - {
      key: "10",
      canonical: "lenormand:10",
      number: 10,
      name: { en: "Scythe", zh-CN: "镰刀" },
      correspondences: { inset: "diamonds-j" },
    }
  - {
      key: "11",
      canonical: "lenormand:11",
      number: 11,
      name: { en: "Whip", zh-CN: "鞭子" },
      correspondences: { inset: "clubs-j" },
    }
  - {
      key: "12",
      canonical: "lenormand:12",
      number: 12,
      name: { en: "Birds", zh-CN: "鸟" },
      correspondences: { inset: "diamonds-7" },
    }
  - {
      key: "13",
      canonical: "lenormand:13",
      number: 13,
      name: { en: "Child", zh-CN: "孩子" },
      correspondences: { inset: "spades-j" },
    }
  - {
      key: "14",
      canonical: "lenormand:14",
      number: 14,
      name: { en: "Fox", zh-CN: "狐狸" },
      correspondences: { inset: "clubs-9" },
    }
  - {
      key: "15",
      canonical: "lenormand:15",
      number: 15,
      name: { en: "Bear", zh-CN: "熊" },
      correspondences: { inset: "clubs-10" },
    }
  - {
      key: "16",
      canonical: "lenormand:16",
      number: 16,
      name: { en: "Stars", zh-CN: "星星" },
      correspondences: { inset: "hearts-6" },
    }
  - {
      key: "17",
      canonical: "lenormand:17",
      number: 17,
      name: { en: "Stork", zh-CN: "鹳" },
      correspondences: { inset: "hearts-q" },
    }
  - {
      key: "18",
      canonical: "lenormand:18",
      number: 18,
      name: { en: "Dog", zh-CN: "狗" },
      correspondences: { inset: "hearts-10" },
    }
  - {
      key: "19",
      canonical: "lenormand:19",
      number: 19,
      name: { en: "Tower", zh-CN: "高塔" },
      correspondences: { inset: "spades-6" },
    }
  - {
      key: "20",
      canonical: "lenormand:20",
      number: 20,
      name: { en: "Garden", zh-CN: "花园" },
      correspondences: { inset: "spades-8" },
    }
  - {
      key: "21",
      canonical: "lenormand:21",
      number: 21,
      name: { en: "Mountain", zh-CN: "山" },
      correspondences: { inset: "clubs-8" },
    }
  - {
      key: "22",
      canonical: "lenormand:22",
      number: 22,
      name: { en: "Crossroads", zh-CN: "十字路口" },
      correspondences: { inset: "diamonds-q" },
    }
  - {
      key: "23",
      canonical: "lenormand:23",
      number: 23,
      name: { en: "Mice", zh-CN: "老鼠" },
      correspondences: { inset: "clubs-7" },
    }
  - {
      key: "24",
      canonical: "lenormand:24",
      number: 24,
      name: { en: "Heart", zh-CN: "心" },
      correspondences: { inset: "hearts-j" },
    }
  - {
      key: "25",
      canonical: "lenormand:25",
      number: 25,
      name: { en: "Ring", zh-CN: "戒指" },
      correspondences: { inset: "clubs-a" },
    }
  - {
      key: "26",
      canonical: "lenormand:26",
      number: 26,
      name: { en: "Book", zh-CN: "书" },
      correspondences: { inset: "diamonds-10" },
    }
  - {
      key: "27",
      canonical: "lenormand:27",
      number: 27,
      name: { en: "Letter", zh-CN: "信" },
      correspondences: { inset: "spades-7" },
    }
  - {
      key: "28",
      canonical: "lenormand:28",
      number: 28,
      name: { en: "Man", zh-CN: "男人" },
      correspondences: { inset: "hearts-a" },
      tags: [significator],
    }
  - {
      key: "29",
      canonical: "lenormand:29",
      number: 29,
      name: { en: "Woman", zh-CN: "女人" },
      correspondences: { inset: "spades-a" },
      tags: [significator],
    }
  - {
      key: "30",
      canonical: "lenormand:30",
      number: 30,
      name: { en: "Lily", zh-CN: "百合" },
      correspondences: { inset: "spades-k" },
    }
  - {
      key: "31",
      canonical: "lenormand:31",
      number: 31,
      name: { en: "Sun", zh-CN: "太阳" },
      correspondences: { inset: "diamonds-a" },
    }
  - {
      key: "32",
      canonical: "lenormand:32",
      number: 32,
      name: { en: "Moon", zh-CN: "月亮" },
      correspondences: { inset: "hearts-8" },
    }
  - {
      key: "33",
      canonical: "lenormand:33",
      number: 33,
      name: { en: "Key", zh-CN: "钥匙" },
      correspondences: { inset: "diamonds-8" },
    }
  - {
      key: "34",
      canonical: "lenormand:34",
      number: 34,
      name: { en: "Fish", zh-CN: "鱼" },
      correspondences: { inset: "diamonds-k" },
    }
  - {
      key: "35",
      canonical: "lenormand:35",
      number: 35,
      name: { en: "Anchor", zh-CN: "锚" },
      correspondences: { inset: "spades-9" },
    }
  - {
      key: "36",
      canonical: "lenormand:36",
      number: 36,
      name: { en: "Cross", zh-CN: "十字架" },
      correspondences: { inset: "clubs-6" },
    }
```

Meanings for Lenormand are short keyword lists plus a `text`; there is no `by_orientation`. The `lenormand` adapter derives facts: significator position, adjacency pairs, mirrored pairs, knighted cards (grid spreads only), and house occupancy (`house` from the spread position vs card number).

### 7.4 Oracle deck (freeform structure)

Oracle decks have arbitrary size, no suits, and often no reversals. This example is a fictional deck to show the shape; it is not shipped.

```yaml
schema: seshatlas/deck/v1
id: kwongtn/tidal-garden-oracle
version: 0.1.0
name: { en: "Tidal Garden Oracle (example)" }
publisher: kwongtn
license: { spdx: "UNLICENSED", note: "Example only." }
private: true
system: oracle
locales: [en]
structure:
  type: freeform
  count: 44
orientation_model:
  type: binary # this author reads reversals; many oracle decks would use type: none
cards:
  - key: "01-low-tide"
    number: 1
    name: { en: "Low Tide" }
    correspondences: { element: water, theme: rest }
  - key: "02-first-shoot"
    number: 2
    name: { en: "First Shoot" }
    correspondences: { element: earth, theme: beginnings }
  - key: "03-salt-wind"
    number: 3
    name: { en: "Salt Wind" }
    correspondences: { element: air, theme: change }
  # (41 more cards)
```

```yaml
schema: seshatlas/meanings/v1
deck: kwongtn/tidal-garden-oracle
locale: en
cards:
  "01-low-tide":
    keywords: [rest, retreat, what is revealed when activity stops]
    text: "Pull back and look at what the receding water leaves behind."
    by_orientation:
      reversed: "Rest refused; exhaustion disguised as momentum."
```

### 7.5 Runes — Elder Futhark (24 + optional blank)

Runes use a binary orientation (upright / merkstave) but nine runes are symmetric and cannot be reversed; this is the canonical use of the per-card `reversible: false` override. Aett membership and glyphs go in `correspondences`.

```yaml
schema: seshatlas/deck/v1
id: elder-futhark
version: 1.0.0
name: { en: "Elder Futhark" }
publisher: builtin
license:
  {
    spdx: "CC0-1.0",
    note: "Historic alphabet; traditional meanings written as brief original keywords.",
  }
system: runes
locales: [en]
structure:
  type: numbered
  count: 24
  extras: [blank]
orientation_model:
  type: binary
  labels:
    upright: { en: "Upright" }
    reversed: { en: "Merkstave" }
cards:
  - {
      key: fehu,
      canonical: "rune:elder:fehu",
      number: 1,
      name: { en: "Fehu" },
      correspondences: { glyph: "ᚠ", aett: freyr },
    }
  - {
      key: uruz,
      canonical: "rune:elder:uruz",
      number: 2,
      name: { en: "Uruz" },
      correspondences: { glyph: "ᚢ", aett: freyr },
    }
  - {
      key: thurisaz,
      canonical: "rune:elder:thurisaz",
      number: 3,
      name: { en: "Thurisaz" },
      correspondences: { glyph: "ᚦ", aett: freyr },
    }
  - {
      key: ansuz,
      canonical: "rune:elder:ansuz",
      number: 4,
      name: { en: "Ansuz" },
      correspondences: { glyph: "ᚨ", aett: freyr },
    }
  - {
      key: raidho,
      canonical: "rune:elder:raidho",
      number: 5,
      name: { en: "Raidho" },
      correspondences: { glyph: "ᚱ", aett: freyr },
    }
  - {
      key: kenaz,
      canonical: "rune:elder:kenaz",
      number: 6,
      name: { en: "Kenaz" },
      correspondences: { glyph: "ᚲ", aett: freyr },
    }
  - {
      key: gebo,
      canonical: "rune:elder:gebo",
      number: 7,
      name: { en: "Gebo" },
      correspondences: { glyph: "ᚷ", aett: freyr },
      reversible: false,
    }
  - {
      key: wunjo,
      canonical: "rune:elder:wunjo",
      number: 8,
      name: { en: "Wunjo" },
      correspondences: { glyph: "ᚹ", aett: freyr },
    }
  - {
      key: hagalaz,
      canonical: "rune:elder:hagalaz",
      number: 9,
      name: { en: "Hagalaz" },
      correspondences: { glyph: "ᚺ", aett: hagal },
      reversible: false,
    }
  - {
      key: nauthiz,
      canonical: "rune:elder:nauthiz",
      number: 10,
      name: { en: "Nauthiz" },
      correspondences: { glyph: "ᚾ", aett: hagal },
      reversible: false,
    }
  - {
      key: isa,
      canonical: "rune:elder:isa",
      number: 11,
      name: { en: "Isa" },
      correspondences: { glyph: "ᛁ", aett: hagal },
      reversible: false,
    }
  - {
      key: jera,
      canonical: "rune:elder:jera",
      number: 12,
      name: { en: "Jera" },
      correspondences: { glyph: "ᛃ", aett: hagal },
      reversible: false,
    }
  - {
      key: eihwaz,
      canonical: "rune:elder:eihwaz",
      number: 13,
      name: { en: "Eihwaz" },
      correspondences: { glyph: "ᛇ", aett: hagal },
      reversible: false,
    }
  - {
      key: perthro,
      canonical: "rune:elder:perthro",
      number: 14,
      name: { en: "Perthro" },
      correspondences: { glyph: "ᛈ", aett: hagal },
    }
  - {
      key: algiz,
      canonical: "rune:elder:algiz",
      number: 15,
      name: { en: "Algiz" },
      correspondences: { glyph: "ᛉ", aett: hagal },
    }
  - {
      key: sowilo,
      canonical: "rune:elder:sowilo",
      number: 16,
      name: { en: "Sowilo" },
      correspondences: { glyph: "ᛊ", aett: hagal },
      reversible: false,
    }
  - {
      key: tiwaz,
      canonical: "rune:elder:tiwaz",
      number: 17,
      name: { en: "Tiwaz" },
      correspondences: { glyph: "ᛏ", aett: tyr },
    }
  - {
      key: berkano,
      canonical: "rune:elder:berkano",
      number: 18,
      name: { en: "Berkano" },
      correspondences: { glyph: "ᛒ", aett: tyr },
    }
  - {
      key: ehwaz,
      canonical: "rune:elder:ehwaz",
      number: 19,
      name: { en: "Ehwaz" },
      correspondences: { glyph: "ᛖ", aett: tyr },
    }
  - {
      key: mannaz,
      canonical: "rune:elder:mannaz",
      number: 20,
      name: { en: "Mannaz" },
      correspondences: { glyph: "ᛗ", aett: tyr },
    }
  - {
      key: laguz,
      canonical: "rune:elder:laguz",
      number: 21,
      name: { en: "Laguz" },
      correspondences: { glyph: "ᛚ", aett: tyr },
    }
  - {
      key: ingwaz,
      canonical: "rune:elder:ingwaz",
      number: 22,
      name: { en: "Ingwaz" },
      correspondences: { glyph: "ᛜ", aett: tyr },
      reversible: false,
    }
  - {
      key: dagaz,
      canonical: "rune:elder:dagaz",
      number: 23,
      name: { en: "Dagaz" },
      correspondences: { glyph: "ᛞ", aett: tyr },
      reversible: false,
    }
  - {
      key: othala,
      canonical: "rune:elder:othala",
      number: 24,
      name: { en: "Othala" },
      correspondences: { glyph: "ᛟ", aett: tyr },
    }
  - {
      key: blank,
      canonical: "rune:elder:blank",
      name: { en: "Blank (Wyrd)" },
      reversible: false,
      tags: [optional],
    }
```

The `runes` adapter treats `reversed` on a non-reversible rune as a validation error (the UI never offers the toggle). Rune "casts" (throwing a handful onto a cloth) are recorded as a `freeform` layout: `spread_ref: null`, placements with role `extra`, `face_down: true` for runes that landed face down, and `rotation_deg` as observed.

### 7.6 Playing cards (52 + 2 jokers)

```yaml
schema: seshatlas/deck/v1
id: playing-cards-52
version: 1.0.0
name: { en: "Playing cards (52 + jokers)", zh-CN: "扑克牌（52 + 鬼牌）" }
publisher: builtin
license: { spdx: "CC0-1.0" }
system: playing-cards
locales: [en, zh-CN]
structure:
  type: suits-ranks
  suits: [hearts, diamonds, clubs, spades]
  ranks: [a, "2", "3", "4", "5", "6", "7", "8", "9", "10", j, q, k]
  extras: [joker-red, joker-black]
orientation_model:
  type: none # most cartomancers do not read reversals; the user may fork with an overlay deck setting
cards:
  - {
      key: hearts-a,
      canonical: "playing:hearts:a",
      suit: hearts,
      rank: a,
      name: { en: "Ace of Hearts", zh-CN: "红心A" },
    }
  - {
      key: hearts-2,
      canonical: "playing:hearts:2",
      suit: hearts,
      rank: "2",
      name: { en: "Two of Hearts", zh-CN: "红心2" },
    }
  - {
      key: joker-red,
      canonical: "playing:joker:red",
      name: { en: "Joker (red)", zh-CN: "鬼牌（红）" },
      tags: [optional],
    }
  # (generated: 52 + 2)
```

Generation rule: cards are generated programmatically from `structure.suits × structure.ranks` plus `extras`; names come from a suit/rank name table per locale. Lenormand insets (`correspondences.inset`) reference these keys.

### 7.7 I Ching (method pack, cast-based)

I Ching has no deck. A reading records the **cast** (six line values bottom to top) and the adapter derives the primary hexagram, changing lines, the relating hexagram, and the trigrams. Line values follow the standard three-coin encoding: `6` old yin (changing), `7` young yang, `8` young yin, `9` old yang (changing).

`packs/methods/iching/method.yaml`:

```yaml
schema: seshatlas/method/v1
id: iching
version: 1.0.0
name: { en: "I Ching", zh-CN: "周易" }
publisher: builtin
license:
  spdx: "CC0-1.0"
  note: "Hexagram structure, names and classical 卦辞 (c. 1000 BCE) are public domain. The Legge translation (1882) is public domain; Wilhelm/Baynes and other modern translations are not shipped."
adapter: iching
input_kind: cast
cast_schema: ./cast.schema.json
data:
  - ./hexagrams.yaml
  - ./trigrams.yaml
bundle_template: ./bundle.md.hbs
```

`cast.schema.json`:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "I Ching cast",
  "type": "object",
  "required": ["lines", "technique"],
  "additionalProperties": false,
  "properties": {
    "technique": { "enum": ["three-coin", "yarrow", "marbles", "dice", "other"] },
    "lines": {
      "description": "Six line values, bottom line first. 6 = old yin (changing), 7 = young yang, 8 = young yin, 9 = old yang (changing).",
      "type": "array",
      "minItems": 6,
      "maxItems": 6,
      "items": { "enum": [6, 7, 8, 9] }
    },
    "note": { "type": "string" }
  }
}
```

`trigrams.yaml` (complete):

```yaml
schema: seshatlas/method-data/v1
method: iching
trigrams:
  - {
      key: qian,
      name: { zh: "乾", en: "Heaven" },
      symbol: "☰",
      lines: [1, 1, 1],
      attribute: { zh: "健", en: "strong" },
      family: { zh: "父", en: "father" },
    }
  - {
      key: dui,
      name: { zh: "兑", en: "Lake" },
      symbol: "☱",
      lines: [1, 1, 0],
      attribute: { zh: "悦", en: "joyous" },
      family: { zh: "少女", en: "youngest daughter" },
    }
  - {
      key: li,
      name: { zh: "离", en: "Fire" },
      symbol: "☲",
      lines: [1, 0, 1],
      attribute: { zh: "丽", en: "clinging" },
      family: { zh: "中女", en: "middle daughter" },
    }
  - {
      key: zhen,
      name: { zh: "震", en: "Thunder" },
      symbol: "☳",
      lines: [1, 0, 0],
      attribute: { zh: "动", en: "arousing" },
      family: { zh: "长男", en: "eldest son" },
    }
  - {
      key: xun,
      name: { zh: "巽", en: "Wind" },
      symbol: "☴",
      lines: [0, 1, 1],
      attribute: { zh: "入", en: "gentle" },
      family: { zh: "长女", en: "eldest daughter" },
    }
  - {
      key: kan,
      name: { zh: "坎", en: "Water" },
      symbol: "☵",
      lines: [0, 1, 0],
      attribute: { zh: "陷", en: "abysmal" },
      family: { zh: "中男", en: "middle son" },
    }
  - {
      key: gen,
      name: { zh: "艮", en: "Mountain" },
      symbol: "☶",
      lines: [0, 0, 1],
      attribute: { zh: "止", en: "still" },
      family: { zh: "少男", en: "youngest son" },
    }
  - {
      key: kun,
      name: { zh: "坤", en: "Earth" },
      symbol: "☷",
      lines: [0, 0, 0],
      attribute: { zh: "顺", en: "receptive" },
      family: { zh: "母", en: "mother" },
    }
```

`hexagrams.yaml` (excerpt; `lines` are bottom to top, `1` yang, `0` yin; `judgment_zh` is the classical 卦辞 text):

```yaml
schema: seshatlas/method-data/v1
method: iching
hexagrams:
  - number: 1
    canonical: "iching:hex:01"
    name: { zh: "乾", en: "The Creative (Heaven)" }
    lines: [1, 1, 1, 1, 1, 1]
    trigrams: { lower: qian, upper: qian }
    judgment_zh: "乾：元亨利贞。"
  - number: 2
    canonical: "iching:hex:02"
    name: { zh: "坤", en: "The Receptive (Earth)" }
    lines: [0, 0, 0, 0, 0, 0]
    trigrams: { lower: kun, upper: kun }
    judgment_zh: "坤：元亨，利牝马之贞。君子有攸往，先迷后得主，利西南得朋，东北丧朋。安贞吉。"
  - number: 44
    canonical: "iching:hex:44"
    name: { zh: "姤", en: "Coming to Meet" }
    lines: [0, 1, 1, 1, 1, 1]
    trigrams: { lower: xun, upper: qian }
    judgment_zh: "姤：女壮，勿用取女。"
  # (remaining 61 hexagrams in King Wen order; see §7.10 for generation and the test fixtures)
```

Example reading record using the cast (illustrative):

```yaml
method: iching
deck_ref: null
spread_ref: null
placements: []
cast:
  technique: three-coin
  lines: [9, 7, 7, 7, 7, 7]
```

Derived facts produced by the `iching` adapter for that cast: primary hexagram 1 乾 (all yang), changing line 1 (bottom), relating hexagram 44 姤 (bottom line flips to yin), lower trigram 乾 → 巽 after change, upper trigram 乾. The adapter also computes the nuclear hexagram (lines 2–4 and 3–5) when `opts.include_nuclear` is set. Line texts (爻辞) MAY be added to `hexagrams.yaml` as `lines_zh: ["初九：潜龙勿用。", ...]`; English line texts are left to the user (overlay) or Legge.

**Regrouping (半相重组).** For a cast with at least one changing line, the reading page shows six further hexagrams made from one half of the lines, the 用卦: the lower half (lines 1 to 3) or the upper half (lines 4 to 6), whichever holds the changing lines. Three trigrams are taken from that same half: T1 of the primary hexagram, T2 of the nuclear hexagram of the primary and T3 of the relating hexagram. They are paired in the order 12, 21, 13, 31, 23, 32, where the first trigram of a pair is the upper one and the second the lower, as a hexagram's name reads. For the cast `[7,7,8,7,7,6]`, bottom line first (primary 58, nuclear 37, relating 10), the six are 28, 61, 43, 10, 9 and 44. When there are changing lines in both halves the app picks neither (P1): the block is unavailable until the person names the half on the reading page, and that choice is not stored. With no changing line there is no block. The hexagrams are given by number and name only (P2), numbered in the order the person chose for display (Settings, I Ching); a rule always reads King Wen numbers.

A rule (§6.6) reads the six through the key `iching.regroup`, a number or a list of numbers: it matches when any of the six is that number or is in the list. It needs a changing line and, when both halves change, the half that the person named on the page.

### 7.8 Kipper, Sibilla, Gypsy/Zigeuner decks

These are numbered, mostly non-reversed decks read by combination, exactly like Lenormand. Model them as `system: lenormand`-adapter decks with `structure.type: numbered` and the correct `count` (Kipper 36, Sibilla 52, Zigeuner 36); the adapter's adjacency and house facts apply unchanged. Do not ship card names for these in v1; the user imports.

### 7.9 Spreads

`packs/spreads/single-card.yaml`:

```yaml
schema: seshatlas/spread/v1
id: single-card
version: 1.0.0
name: { en: "Single card", zh-CN: "单张" }
license: { spdx: "CC0-1.0" }
systems: [tarot, oracle, lenormand, runes, playing-cards]
layout: { type: free, aspect: 1.0 }
allow_extra_cards: true
positions:
  - {
      key: card,
      order: 1,
      label: { en: "The card", zh-CN: "本张" },
      meaning: { en: "Focus for the day or the question." },
      x: 0.5,
      y: 0.5,
      w: 0.3,
    }
```

`packs/spreads/three-card.yaml`:

```yaml
schema: seshatlas/spread/v1
id: three-card
version: 1.0.0
name: { en: "Three cards", zh-CN: "三张" }
license: { spdx: "CC0-1.0" }
systems: [tarot, oracle, lenormand, runes, playing-cards]
description:
  {
    en: "Default labels are Past / Present / Future; alternatives: Situation / Action / Outcome, Mind / Body / Spirit.",
  }
layout: { type: free, aspect: 2.2 }
allow_extra_cards: true
positions:
  - {
      key: p1,
      order: 1,
      label: { en: "Past", zh-CN: "过去" },
      meaning: { en: "What leads here." },
      x: 0.2,
      y: 0.5,
    }
  - {
      key: p2,
      order: 2,
      label: { en: "Present", zh-CN: "现在" },
      meaning: { en: "The situation now." },
      x: 0.5,
      y: 0.5,
    }
  - {
      key: p3,
      order: 3,
      label: { en: "Future", zh-CN: "未来" },
      meaning: { en: "Where this is heading if unchanged." },
      x: 0.8,
      y: 0.5,
    }
```

`packs/spreads/horseshoe-7.yaml` — position semantics below are the common ones; the owner confirmed them on 2026-11-05 as a built-in pack (§17 Q4):

```yaml
schema: seshatlas/spread/v1
id: horseshoe-7
version: 1.0.0
name: { en: "Horseshoe (7)", zh-CN: "马蹄形（7张）" }
license: { spdx: "CC0-1.0" }
systems: [tarot, oracle]
layout: { type: free, aspect: 1.7 }
allow_extra_cards: true
positions:
  - {
      key: past,
      order: 1,
      label: { en: "Past", zh-CN: "过去" },
      meaning: { en: "Influences from the past that shape the question." },
      x: 0.08,
      y: 0.66,
    }
  - {
      key: present,
      order: 2,
      label: { en: "Present", zh-CN: "现在" },
      meaning: { en: "The situation as it stands." },
      x: 0.22,
      y: 0.42,
    }
  - {
      key: hidden,
      order: 3,
      label: { en: "Hidden influences", zh-CN: "隐藏影响" },
      meaning: { en: "What is not yet visible or acknowledged." },
      x: 0.36,
      y: 0.26,
    }
  - {
      key: obstacle,
      order: 4,
      label: { en: "Obstacles", zh-CN: "阻碍" },
      meaning: { en: "What stands in the way." },
      x: 0.50,
      y: 0.20,
    }
  - {
      key: environment,
      order: 5,
      label: { en: "Environment", zh-CN: "外在环境" },
      meaning: { en: "Attitudes of others and external circumstances." },
      x: 0.64,
      y: 0.26,
    }
  - {
      key: advice,
      order: 6,
      label: { en: "Advice", zh-CN: "建议" },
      meaning: { en: "The course of action suggested." },
      x: 0.78,
      y: 0.42,
    }
  - {
      key: outcome,
      order: 7,
      label: { en: "Outcome", zh-CN: "结果" },
      meaning: { en: "Where things are heading on the current path." },
      x: 0.92,
      y: 0.66,
    }
```

`packs/spreads/cross-6.yaml` — this is the 6-card cross (not the Celtic Cross). The owner confirmed the positions below on 2026-11-05 as a built-in pack (§17 Q4):

```yaml
schema: seshatlas/spread/v1
id: cross-6
version: 0.1.0
name: { en: "Cross (6)", zh-CN: "十字（6张）" }
license: { spdx: "CC0-1.0" }
systems: [tarot, oracle]
layout: { type: free, aspect: 1.1 }
allow_extra_cards: true
positions:
  - {
      key: centre,
      order: 1,
      label: { en: "Heart of the matter", zh-CN: "核心" },
      meaning: { en: "The core of the situation." },
      x: 0.42,
      y: 0.50,
    }
  - {
      key: crossing,
      order: 2,
      label: { en: "Crossing", zh-CN: "阻力" },
      meaning: { en: "What crosses or complicates it." },
      x: 0.42,
      y: 0.50,
      rotation: 90,
    }
  - {
      key: above,
      order: 3,
      label: { en: "Above", zh-CN: "上" },
      meaning: { en: "What you are conscious of; the aim." },
      x: 0.42,
      y: 0.16,
    }
  - {
      key: below,
      order: 4,
      label: { en: "Below", zh-CN: "下" },
      meaning: { en: "The root; what is beneath awareness." },
      x: 0.42,
      y: 0.84,
    }
  - {
      key: left,
      order: 5,
      label: { en: "Receding", zh-CN: "过去" },
      meaning: { en: "What is passing out of the situation." },
      x: 0.14,
      y: 0.50,
    }
  - {
      key: right,
      order: 6,
      label: { en: "Approaching", zh-CN: "将至" },
      meaning: { en: "What is coming into the situation." },
      x: 0.70,
      y: 0.50,
    }
```

`packs/spreads/celtic-cross-10.yaml` (position semantics vary by tradition; these are the common modern ones and are editable):

```yaml
schema: seshatlas/spread/v1
id: celtic-cross-10
version: 1.0.0
name: { en: "Celtic Cross (10)", zh-CN: "凯尔特十字（10张）" }
license: { spdx: "CC0-1.0" }
systems: [tarot]
layout: { type: free, aspect: 1.4 }
allow_extra_cards: true
positions:
  - {
      key: present,
      order: 1,
      label: { en: "Present" },
      meaning: { en: "The heart of the matter." },
      x: 0.35,
      y: 0.50,
    }
  - {
      key: challenge,
      order: 2,
      label: { en: "Challenge" },
      meaning: { en: "What crosses the querent." },
      x: 0.35,
      y: 0.50,
      rotation: 90,
    }
  - {
      key: below,
      order: 3,
      label: { en: "Foundation" },
      meaning: { en: "Root of the matter; the unconscious." },
      x: 0.35,
      y: 0.82,
    }
  - {
      key: past,
      order: 4,
      label: { en: "Recent past" },
      meaning: { en: "What is passing away." },
      x: 0.12,
      y: 0.50,
    }
  - {
      key: above,
      order: 5,
      label: { en: "Conscious / goal" },
      meaning: { en: "What the querent aims at or is aware of." },
      x: 0.35,
      y: 0.18,
    }
  - {
      key: future,
      order: 6,
      label: { en: "Near future" },
      meaning: { en: "What is approaching." },
      x: 0.58,
      y: 0.50,
    }
  - {
      key: self,
      order: 7,
      label: { en: "Self / attitude" },
      meaning: { en: "How the querent stands in this." },
      x: 0.85,
      y: 0.86,
    }
  - {
      key: external,
      order: 8,
      label: { en: "External influences" },
      meaning: { en: "People and environment." },
      x: 0.85,
      y: 0.62,
    }
  - {
      key: hopes,
      order: 9,
      label: { en: "Hopes and fears" },
      meaning: { en: "What the querent hopes for or fears." },
      x: 0.85,
      y: 0.38,
    }
  - {
      key: outcome,
      order: 10,
      label: { en: "Outcome" },
      meaning: { en: "Likely result on the current path." },
      x: 0.85,
      y: 0.14,
    }
```

`packs/spreads/lenormand-box-9.yaml` (3×3 box, centre is the focus card):

```yaml
schema: seshatlas/spread/v1
id: lenormand-box-9
version: 1.0.0
name: { en: "Lenormand 3x3 box", zh-CN: "雷诺曼九宫格" }
license: { spdx: "CC0-1.0" }
systems: [lenormand]
instructions:
  {
    en: "Centre card is the theme. Read rows (past→future), columns (mind→action), diagonals, and mirrored pairs around the centre.",
  }
layout: { type: grid, cols: 3, rows: 3, naming: "r{row}c{col}" }
allow_extra_cards: false
positions:
  - {
      key: r2c2,
      order: 5,
      label: { en: "Focus" },
      meaning: { en: "The theme of the reading." },
      group: centre,
    }
```

(All nine grid positions are generated; only the centre carries an explicit override.)

`packs/spreads/grand-tableau-9x4.yaml`:

```yaml
schema: seshatlas/spread/v1
id: grand-tableau-9x4
version: 1.0.0
name: { en: "Grand Tableau (9x4)", zh-CN: "大牌阵（9×4）" }
license: { spdx: "CC0-1.0" }
systems: [lenormand]
instructions:
  en: "All 36 cards laid in four rows of nine. House n is position n. Locate the significator (Man or Woman); read what surrounds it, what it faces, knighting and mirroring."
layout: { type: grid, cols: 9, rows: 4, naming: "r{row}c{col}" }
allow_extra_cards: false
houses: { source: card_numbers }
positions: []
```

A variant `grand-tableau-8x4-4` (four rows of eight plus a bottom row of four) is generated the same way with an explicit `positions` list for the last row (`r5c3..r5c6`, houses 33–36).

`packs/spreads/lenormand-line.yaml` (variable-length line):

```yaml
schema: seshatlas/spread/v1
id: lenormand-line
version: 1.0.0
name: { en: "Line of cards", zh-CN: "一列" }
license: { spdx: "CC0-1.0" }
systems: [lenormand, oracle, tarot]
layout: { type: free, aspect: 4.0 }
min_cards: 3
max_cards: 9
allow_extra_cards: false
positions: []
```

(When `min_cards`/`max_cards` are set, positions `line-1 … line-N` are generated at save time for the N cards actually laid, spaced evenly.)

`packs/spreads/iching-cast.yaml` (no layout; used so every reading has a spread reference when filtering):

```yaml
schema: seshatlas/spread/v1
id: iching-cast
version: 1.0.0
name: { en: "I Ching cast", zh-CN: "起卦" }
license: { spdx: "CC0-1.0" }
systems: [iching]
layout: { type: none }
allow_extra_cards: false
positions: []
```

### 7.10 Generation instructions for the implementing agent

Generate the full built-in packs programmatically with a `scripts/generate-packs/` tool that is committed and re-runnable; commit the generated YAML too so the packs are reviewable.

1. **RWS 1909 deck**
   - Card list: 22 majors (`major-00`…`major-21`) with RWS numbering (8 Strength, 11 Justice) and 56 minors (`<suit>-01`…`<suit>-10`, `-page`, `-knight`, `-queen`, `-king`).
   - English meanings: import from the Tarotoo open dataset (MIT, 78 cards with `keywords_upright`, `keywords_reversed`, `meaning_upright`, `meaning_reversed`, element, planet, zodiac). Map `keywords_upright ∪ keywords_reversed` → `keywords`, `meaning_upright` → `by_orientation.upright`, `meaning_reversed` → `by_orientation.reversed`, first sentence of `meaning_upright` → `text`. Write `ATTRIBUTION.md`. Verify the licence file at build time; if it has changed, stop and report.
   - zh-CN meanings: generate card **names** from a fixed name table (standard 韦特 names). Do not machine-translate the Tarotoo texts; leave `text`/`by_orientation` empty in zh-CN so the locale fallback shows English, and let the owner fill them via overlay. Record this as a known gap.
   - Images: use public-domain RWS scans (e.g. the release attached to metabismuth/tarot-json, or another PD source). Normalise to 600 px on the long edge WebP, strip metadata, generate `back.jpg` as a neutral pattern (do not copy any publisher's modern back design). Verify image licence/source at build time and record it in `ATTRIBUTION.md`.
   - Correspondences: Golden Dawn attributions for majors (element/planet/zodiac) and minors (element, decan) from a fixed table in the generator; mark the table's source in a comment.
2. **Lenormand 36**: generate from the table in §7.3 (names en/zh-CN, inset). No images. Keywords: write 3–5 original traditional keywords per card in English (e.g. Rider: news, arrival, a young man, movement). Do not copy any published book's text.
3. **Elder Futhark**: generate from §7.5; add 3–5 original traditional keywords per rune; `reversible: false` for the nine listed. Include `blank` as optional.
4. **Playing cards**: generate 52 + 2 from suits × ranks with en/zh-CN names (红心, 方块, 梅花, 黑桃; A, 2–10, J, Q, K; 鬼牌). No meanings in v1 beyond empty entries (cartomancy traditions differ; owner overlays).
5. **I Ching**: generate all 64 hexagrams in King Wen order with `lines` (bottom→top), trigram composition, Chinese name (卦名) and classical 卦辞 (`judgment_zh`). Use a vetted public-domain source for the text (e.g. the Chinese Text Project's 周易 or Legge's 1882 bilingual edition). **Test fixtures (must pass):** hex 1 乾 `[1,1,1,1,1,1]`; hex 2 坤 `[0,0,0,0,0,0]`; hex 11 泰 `[1,1,1,0,0,0]`; hex 12 否 `[0,0,0,1,1,1]`; hex 23 剥 `[0,0,0,0,0,1]`; hex 24 复 `[1,0,0,0,0,0]`; hex 43 夬 `[1,1,1,1,1,0]`; hex 44 姤 `[0,1,1,1,1,1]`; hex 63 既济 `[1,0,1,0,1,0]`; hex 64 未济 `[0,1,0,1,0,1]`. The cast `[9,7,7,7,7,7]` MUST derive primary 1 → relating 44.
6. **Spreads**: generate from §7.9 verbatim. `horseshoe-7` and `cross-6` are confirmed built-in packs (owner, 2026-11-05) and carry no review flag; the optional `needs_owner_review` field stays in the spread schema (A.5) for a pack that is still waiting for review.
7. **Prompt pack**: generate `default-prompts` with at least: 2 personas (`persona.reflective-reader`, `persona.traditional-reader`), method blocks for `tarot`, `lenormand`, `iching`, `ziwei` (the 紫微 persona body is a stub that says "paste your 紫微斗数 master prompt here" and declares the placeholders `{{ziwei.natal}}`, `{{ziwei.decadal}}`, `{{ziwei.yearly}}`, `{{ziwei.monthly}}`, `{{ziwei.daily}}`), one context block per bundle toggle, two output blocks (`sections-and-trailer`, `concise-and-trailer`), and guardrails (`no-invented-cards`, `ask-before-assuming`, `no-fatalism`, `sensitive-topics`).
8. Every generated pack MUST pass `seshatctl pack validate` with zero errors in CI, and the example packs in this document (§7.2, §7.4) MUST be used as **validator fixtures** (they are valid by construction and exercise banded orientation and freeform structure).

---

## 8. Recording flow (UX requirements)

### 8.1 New reading

A single page with collapsible steps; every step is skippable and pre-filled from the last reading of the same method. Target: a practised user enters a 7-card tarot reading with notes in under 60 seconds.

1. **Method and deck** — remembered defaults; recently used decks first.
2. **Spread** — remembered default; "no spread" (free layout) and "line of N" available.
3. **Querent and question** — querent chips (Self, recent entities, "anonymous"); question text with `@` mention autocomplete (§9); category; tags.
4. **Card entry** — the spread layout is shown; the next position in `order` is highlighted; the picker (§8.2) assigns a card; orientation is set inline.
5. **Extras** — add jumpers, clarifiers (choose which position they clarify), a significator, extra cards; optional `deck_override` per extra.
6. **Context** — notes (markdown), photo(s), location toggle (off by default), `occurred_at` adjustment.
7. **Save** — adapter validation runs; the reading may be saved as `incomplete`; the context providers enabled in settings run and attach snapshots.

Desktop is keyboard-first (number keys for Lenormand, `/` to search, `r` to flip, arrow keys for degrees in 5° steps); mobile is thumb-first.

### 8.2 Card entry

- **Picker**: grid by arcana/suit (tarot), numeric keypad (numbered decks — typing `14` selects Fox), type-ahead over all locales' names, aliases and canonical keys, "recent" row, and "same deck as last reading".
- **Orientation**: `binary` → tap to flip; `banded` → a dial showing band arcs and labels, optional snapping to band centres, a numeric degree field; `continuous` → dial and degree field only; `none` → nothing shown.
- **Duplicates**: the same `card_ref` twice within one deck raises a warning (allowed, since some practices lay a card twice across sessions).
- **Photo**: camera or file; EXIF stripped (GPS always; other tags unless the user opts in); thumbnail rendered beside the layout. Card recognition from photos is **not** in v1; when added later it MUST only prefill suggestions that the user confirms card by card.
- **Face-down** toggle per placement (for practices that reveal later).

### 8.3 Edit and revision rules

- Editing a core field after the first save creates a Revision (§5.13) with an optional `reason`. The UI shows "interpreted against revision N" on interpretations older than the current revision.
- Non-core fields edit in place.
- Delete is soft. Purge (hard delete) is a separate flow in settings requiring typed confirmation; it cascades to interpretations, follow-ups and attachments and writes tombstones used by the mirror and future sync.

### 8.4 Daily draw mode

One tap from home: `kind: daily_draw`, today's date, default deck, `single-card` spread, optional one-line intention. A daily draw can be upgraded to a full reading later (kind changes, nothing is lost). A calendar heatmap shows days with draws. Streak counters are available but **off by default**.

### 8.5 Search, browse, statistics

- Full-text search (SQLite FTS5) across question, notes, accepted interpretation bodies, entity stories, tags, and card names in all installed locales. CJK is tokenised with the `trigram` tokenizer (or ICU when available) so Chinese queries work.
- Filters: method, deck, spread, canonical card, orientation key, querent, tags, date range, has photo, has follow-up, outcome, author/provider.
- Views: timeline; calendar; by entity; by card (card page = every reading containing the card + the resolved meaning with layer provenance + personal overlay editor); statistics dashboard (§5.14).
- Saved filters are stored in Settings.

### 8.6 Capturing interpretations

- **Paste**: textarea, provider/model pickers (remembered), language detection, trailer detection with a preview of parsed predictions, link to the ExportRecord it answers (the app proposes the most recent export of this reading). Saving never fails because of a malformed trailer. Pasted items are accepted on save.
- **Write**: markdown editor for the user's own interpretation (`author.type = human`). Written items are accepted on save.
- **Pending queue**: agent-written interpretations (`channel: mcp`) appear here, showing the client name and the time received, with their parsed predictions shown before acceptance. The person can accept the item as it is, edit it and then accept it, or reject it. Accepting asks for a confirmation first, because that is the moment an agent's text enters the record. Accepting creates its predictions and check-ins (§10.2, §8.7); rejecting creates nothing. Items in the queue do not appear in readings, bundles, statistics or open loops until accepted.
- **Compare**: interpretations side by side (2–3 columns), predictions highlighted, per-interpretation rating.

### 8.7 Follow-ups and open loops

- Predictions from accepted interpretations (or added manually) create check-ins on `check_in_at`. Pending items create none until accepted.
- "Open loops" view lists due and overdue check-ins; v1 notification channels: in-app list and an ICS feed; push/email later.
- Recording a follow-up sets the prediction status and stores outcome text and rating.

---

## 9. Entities and context

- `@` in any text field opens autocomplete over entity names and aliases; selection inserts `@Name` as text and adds the id to `mentions`. Renaming an entity does not rewrite old text; redaction and linking rely on `mentions` plus alias matching.
- **Entity page**: summary, stories timeline (add dated note), readings where the entity is querent or mentioned, derived charts (with provider/version and "recompute"), consent status, related entities.
- **Birth data entry**: solar or lunar calendar input (lunar → converted with the `lunar` provider and both stored), `time_known` flag, time zone picker, location (manual lat/lon always works; online geocoding is an opt-in setting, off by default).
- **Derived charts** are ContextSnapshots computed by providers (§12) on demand and cached by `input_hash`. The 紫微斗数, 八字 and Western charts are read as of today and recomputed when the day, the birth, the gender or a chart choice (§12.8) changes; a chart for another date is computed on request and not stored. A chart that cannot be computed says why (missing birth time, gender or place, a date out of range) and is never guessed.
- **Consent**: for `is_client` entities the bundle builder refuses to include the entity until `consent.llm_export` is true, and applies at least `consent.redaction_min`. For a person who is not a client, the owner chooses how they appear in exports (real name, pseudonym or removed); that choice is the floor `consent.redaction_min` records.
- **Aliases**: when a person is created, the form suggests aliases: the first name and, for a name of several words, the initials.
- Import/export of an entity as YAML (used by the mirror).

Entity YAML as written by the mirror (fictional example):

```yaml
schema: seshatlas/entity/v1
id: 0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b
type: person
name: "Alex Tan"
aliases: ["Alex", "AT"]
relationship: "colleague"
summary: "Works with me on the platform migration; asks about career moves."
pseudonym: "Person A"
privacy_class: private
is_client: false
consent: { llm_export: true, redaction_min: pseudonymize, recorded_at: "2026-10-20T10:00:00+08:00" }
gender: female
birth:
  datetime: "1995-03-02T09:40:00+08:00"
  tz: Asia/Kuala_Lumpur
  location: { name: "Kuala Lumpur, Malaysia", lat: 3.139, lon: 101.6869 }
  time_known: exact
  calendar: solar
  source: "told me directly"
stories:
  - { id: 0192f3a1-0000-7000-8000-000000000001, date: "2026-09-12", text: "Offered a transfer to the Singapore team; undecided.", tags: [career] }
links:
  - { entity_id: 0192f3a0-aaaa-7bbb-8ccc-ddddeeeeffff, relation: "works on", note: "Project Lighthouse" }
```

---

## 10. LLM integration

### 10.1 Context bundle

A bundle is a deterministic rendering of one reading plus selected context. Same reading revision + same options ⇒ same bytes ⇒ same `bundle_hash` (SHA-256 of the Markdown).

**Variants**

| Variant | Contents |
|---|---|
| `full` | All sections below, subject to toggles and the token budget. |
| `minimal` | Question, draw, position names; no meanings, no history. For models that already know the deck and for quick checks. |
| `continue` | A short recap of the reading, the previous accepted interpretation (summary or full), and a new follow-up question. |
| `history` | Only the history section for a filter (e.g. "all readings about Project Lighthouse this year"). |

**Section order (English headings are fixed and machine-stable; content is in the user's locale)**

1. `# Reading <short id> — <date> (<tz>)` title line.
2. `## Instructions` — persona/method/output/guardrail blocks from the chosen template (§10.3) and the authority clause below.
3. `## Question` — question, category, context notes (redacted).
4. `## Draw` — deck name and orientation model summary; table of positions in `order`: position label, card name (locale + English in brackets if different), orientation key and label, rotation degrees when banded/continuous, sequence; extras listed after the table with their role.
5. `## Spread positions` — each position's meaning (toggle `spread_meanings`).
6. `## Card meanings (user's deck and overlays)` — for the drawn cards only: resolved keywords, general text, orientation text, position-specific note, with a provenance tag per field (`[base]`, `[overlay:kwongtn/rws-personal]`) (toggle `deck_meanings`). Band `hint` texts are included when banded (toggle `orientation_hints`).
7. `## Method facts` — adapter-derived facts (suit balance, hexagram changes, adjacency pairs).
8. `## Querent` — entity summary and relevant stories, redacted per profile (toggle `querent`).
9. `## Mentioned entities` — same for mentions (toggle `entities`).
10. `## Related readings` — N most recent readings sharing querent, tags or entity, each as a compact block: date, question, cards in one line, outcome if known, the user's rating (toggle `history`, default 3, max 20).
11. `## Calendar and sky` — 农历 date, 干支, moon phase; optional planets (toggle `astro`).
12. `## Charts` — natal / 命盘 / 八字 renderings for the querent (toggle `charts`), only where the chart privacy gate of §10.5 allows it.
13. `## Attachments` — list of photo file names and captions (never embedded).
14. `## Output format` — the structured trailer request.

**Authority clause** (included verbatim in `## Instructions` for every variant except `history`):

```text
- The Draw section is the complete and authoritative record of a physical draw made by the user. Do not add, remove, replace, reorder or "draw" cards, and do not propose that a card be drawn.
- Use the card meanings in this bundle as primary. You may add traditional knowledge, but label it as such and never contradict an orientation or position given here.
- If context is insufficient, ask questions instead of guessing; list them under questions_for_querent in the trailer.
- Do not present outcomes as certain. Mark time-bound claims as predictions with a horizon so they can be checked later.
- Do not give medical, legal or financial instructions; flag such topics instead.
- End your answer with the JSON trailer described under Output format.
```

**Token budget**: estimate tokens as `latin_chars / 4 + cjk_chars / 1.5` (documented heuristic; replace with a tokenizer library if one is added). Default budget 8 000 tokens, user-configurable. Trimming order when over budget: history (reduce N), entity stories (keep summaries), card general text (keep keywords and orientation text), spread meanings (keep labels). The bundle header states what was trimmed.

**Outputs**: copy Markdown; copy Markdown + fenced JSON sidecar; download `.md`/`.json`. Every copy/download creates an ExportRecord with destination `clipboard` or `file`.

**JSON sidecar** (`bundle.json`) mirrors the sections as data: `{ schema: "seshatlas/bundle/v1", reading: {...core fields...}, placements: [...resolved: card name, canonical, orientation_key, rotation_deg, position label/meaning...], meanings: {...}, facts: {...}, querent: {...redacted...}, entities: [...], history: [...], calendar: {...}, charts: {...}, instructions: [...block ids...], redaction_profile, bundle_hash }`. Its schema is generated from Zod and published in `schemas/bundle.v1.json`.

### 10.2 Structured trailer

The `## Output format` section asks the model to end with:

````text
```json
{ "seshatlas_trailer": 1, ... }
```
````

Trailer object (normative schema in Appendix A.6): `summary`, `themes[]`, `card_notes[] { position, card, note }`, `advice[]`, `predictions[] { text, horizon { kind, from, to, relative }, confidence, check_in_after_days }`, `questions_for_querent[]`, `cards_referenced[]`, `flags[]` (`sensitive_topic`, `needs_professional_referral`, `insufficient_context`).

Parsing rules:

1. Find the **last** fenced `json` block whose object has the key `seshatlas_trailer`; if no fence, scan for the last balanced `{ … }` containing that key.
2. Validate against the schema; on failure, keep `structured: null`, store `trailer_error`, and save the interpretation anyway.
3. `cards_referenced` are cross-checked against the draw; references to cards not in the draw are flagged in the UI (`invented_card` warning) — this is the practical defence against hallucinated cards.
4. For an accepted interpretation, each prediction becomes a Prediction record; `relative` horizons like `"2-3 weeks"`, `"by end of month"`, `"within a year"` are parsed with a small grammar into `from/to` relative to `occurred_at`; unparsable → `kind: open`, `check_in_at = occurred_at + 21 days`.
5. For a pending interpretation, the trailer is parsed and validated as above, and its predictions and `invented_card` warnings are shown in the Pending queue (§8.6). No Prediction record or check-in is created until the interpretation is accepted.

### 10.3 Prompt composer

- Two panes: left, the categorised pool of blocks from installed prompt packs and the personal pack; right, the ordered list for the current template (drag and drop), plus toggles and variables.
- Templates render blocks in category order (`persona → method → context → question → output → guardrail`) unless `order_mode: manual`.
- Live preview of the assembled bundle with token estimate; "Copy", "Copy + JSON", "Save as template", "Save as new version".
- Editing a saved template bumps `version`; interpretations record `template_id@version` so quality can be compared across versions.
- Variables: restricted Handlebars (`{{reading.question}}`, `{{querent.name}}`, `{{entity "Alex Tan".summary}}`, `{{user.locale}}`, `{{now}}`, `{{ziwei.yearly}}`); no file access, no arbitrary helpers. Unknown variables render as `⟨missing: name⟩` and are flagged. Chart variables are filled for the reading's querent entity as of the reading's instant: `{{ziwei.natal}}`, `{{ziwei.decadal}}`, `{{ziwei.yearly}}`, `{{ziwei.monthly}}`, `{{ziwei.daily}}` (§12.5), `{{bazi.pillars}}`, `{{bazi.dayMaster}}`, `{{bazi.elements}}`, `{{bazi.luck}}`, `{{bazi.yearly}}` (§12.6), `{{western.natal}}`, `{{western.transits}}` (§12.4), and a `.footer` of each provider. A chart variable is missing, with the reason shown in the preview, when the querent is not an entity, the chart cannot be computed, or the chart gate (§10.5) refuses.
- The personal prompt pack (`user-prompts`) is created on first save (nothing is stored before) and exported by the mirror. Built-in blocks and templates are read-only; "duplicate" copies the text. Blocks and templates the person makes get opaque ids (`<category>.my-<8 hex>`, `tpl.my-<8 hex>`), never derived from what was typed, because routes and audit events must not carry names or text. A saved template row is one version: "Save as new version" adds the next one and keeps the earlier rows, so `template_id@version` on an old export or interpretation still resolves. Deleting a block or template is a soft delete. A block is shared by every template version that names it. Each method has a starting template (`tpl.standard-<method>`); a chosen template or a default in Settings wins.

### 10.4 Comparison and evaluation

- Compare view (§8.6) plus the statistics in §5.14 grouped by provider/model and template version.
- Ratings and follow-up outcomes are the only "accuracy" signals the app computes; the UI labels them as the user's own judgement, not as a measure of divinatory truth.

### 10.5 Redaction and audit

| Profile | Behaviour |
|---|---|
| `none` | Text as stored. Default for the owner's own readings copied to the clipboard. |
| `pseudonymize` | Each entity's `name`, `aliases` and `spellings` (§5.9) are replaced by its `pseudonym` in all outbound text (Latin: case-insensitive word-boundary match, except that an alias or a spelling of two or three capital letters in one word, such as `AT` or `JT`, is matched exactly so that "at" does not vanish from every sentence; a person's primary name is never case-sensitive; CJK and Hebrew: exact substring match, with Hebrew points in the text ignored); birth data coarsened to year-month unless `keep_birth_data`; location names removed unless `keep_locations`; emails and phone numbers stripped by regex. Dates of readings are kept (needed for horizons) unless `coarsen_dates: month`. Default for all MCP clients. |
| `strip` | Entity sections removed; mentions replaced by a role word from `relationship` in brackets (`[a colleague]`). Minimum for clients who consented only to anonymous use. |

Resolution: effective profile = max(destination default, per-client setting, every included entity's `consent.redaction_min`). The bundle header records the profile used.

**People the reading does not link.** A name typed into a question, a note or an accepted interpretation is not a link. Under `pseudonymize` and `strip`, the names, aliases and spellings of every other person in the journal (trashed entries and clients included) are redacted as well, so a stranger's name does not survive in the text. For MCP this is always on. For the owner's own clipboard and file exports it is on by default and the owner can switch it off in Settings (`redaction_options.redact_unlinked_names`); under `none` nothing is looked up or replaced. Such people neither block an export nor appear in its ExportRecord. Redaction is exact-text matching: a nickname that is not an alias is not caught, and a name that is also an ordinary word is replaced wherever it stands as a whole word. Over-redacting is the safe failure.

**Charts leave through one gate.** A chart carries the birth date and time, so everything that sends one (the bundle `charts` section, the chart prompt variables, the copy of a chart on the entity page, MCP `get_entity_chart`) passes the same test: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`. `strip` never carries a chart, whatever the options. A Western chart's houses and angles also give away the birth place to about a kilometre, so they leave only under profile `none` or with `keep_locations` on; otherwise the chart is sent without houses and angles and says so. The sky of a reading (planets at that moment, no birth data) is not personal and is not gated. Copying a chart is an export: it writes an ExportRecord with `chart_ref` (§5.13) and an audit event, and if that record cannot be written nothing is copied. A picture drawn from a diagram pack (§12.18) takes the chart gate like every chart, and the place gate as well when the pack declares `reads_place`.

**Numbers derived from a name.** A chart system that reads a name (numerology and gematria, milestone MM, §16) reads a spelling that the person typed on the entity (`spellings`, §5.9) and never the entity's `name`; the spelling reaches the system only as an input and enters its cache key only as a hash. Its payload and its text hold numbers and the school only: no spelling, no count of letters and no value of a single letter or word. Those numbers leave through the chart gate above and through no other, at every site that gate covers. Under `pseudonymize` with `keep_birth_data` on they are computed from the real spelling and travel beside the pseudonym: a number narrows a name to the names that share it, and the person accepts that by switching those options on. The spellings are name terms (the table above), so a spelling typed into a note, a question or an accepted interpretation is replaced under `pseudonymize` and `strip`. The bundle's entity block and the MCP entity reads do not carry `spellings`. The plain-file mirror, a backup, the entity's own export and an entity transfer carry them as the owner's own copies of the data, and the placeholder that stands for an entity in a transfer never does.

**Rule matches stay in the browser.** A match of a rules pack (§6.6) is worked out in the browser from a reading that the person has open. Nothing about a match is stored, exported, copied, bundled, mirrored or returned over MCP. The data of the rules pack itself is served like the data of any pack.

Every export (clipboard, file, MCP tool response that includes reading or entity content) writes an ExportRecord. The entity page shows "what has left the system about this entity", when, to which destination, with which profile.

---

## 11. MCP server

### 11.1 Transports and authentication

- **Off by default.** MCP is off until the owner switches it on in Settings (Connected apps); a fresh install serves no `/mcp` and no OAuth endpoints, and they answer `404`, the same as a path that does not exist. `SESHATLAS_MCP_ENABLED` (§14.8) is an operator override in either direction and locks the switch. Clients, grants and pending interpretations are kept while MCP is off and work again when it is switched on.
- **Streamable HTTP** at `/mcp` for remote clients (Claude custom connectors, ChatGPT custom connectors / developer mode, Gemini CLI and the Gemini app where it supports OAuth MCP servers). **stdio** entry point `seshatlas-mcp` for local clients (Claude Desktop, Claude Code), which talks to the same backend over the local API with a local token.
- **OAuth 2.1** with PKCE. Dynamic Client Registration is enabled (several hosted clients require it), with an allow-list of redirect URI patterns and an admin approval step for first-time clients. Access tokens expire in 1 hour; refresh tokens rotate. The consent screen lists scopes and the redaction profile that will apply to this client. Loopback redirect URIs (`localhost`, `127.0.0.1`, `[::1]`) match on any port (RFC 8252 §7.3), because a native app cannot know which port is free; scheme, loopback host and path stay exact (`SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=false` turns this off). OAuth client ID metadata documents (CIMD) and DPoP sender-constrained tokens are later work (M10); Dynamic Client Registration stays until then.
- **Scopes by step.** A request with no `scope` gets a small non-personal default (`context:read`: moon and lunar facts for a date). More access is asked for step by step: a call with too few scopes is refused with `403 insufficient_scope` (the `WWW-Authenticate` header names every scope the operation needs), the refusal is recorded as a permission request, and the owner sees a dialog to grant or deny it (or to stop being asked for 24 hours). The owner can also grant more than an app asked for, in the consent dialog and in Settings, where each app has a permissions overview. Granting widens the app's live tokens; narrowing takes effect at once. Only the owner's own session can answer a request: an app can neither see nor answer its own.
- **Powerful permissions are never pre-ticked.** Scopes of high risk (§11.2) start unticked on the consent screen and in the permission dialog, even when the app asked for them, and the owner must tick them on purpose. Giving one asks a second time ("Yes, give it this" or "Go back"). The server grants exactly the scopes it is sent and never a powerful one that was not named.
- **Provenance on consent.** The consent screen and the permission dialog show where the app came from and when it was registered and approved, using only a coarse network label (IPv4 /24, IPv6 /48), never a full address.
- Per-client settings: scopes granted (default `context:read` only), redaction profile (default `pseudonymize`), whether `is_client` entities are visible (default no), write permissions (default: none; `interpretations:write` is a powerful permission the owner ticks on purpose). Agent-written interpretations are always pending under P10. This is not configurable in v1, and no client setting, scope or token can bypass it.
- Every tool call writes an AuditEvent with actor `mcp:<client_id>`; tool responses containing reading or entity content write an ExportRecord.
- Rate limit per client (default 60 calls/min).

### 11.2 Scopes

`readings:read`, `readings:write`, `interpretations:write`, `followups:write`, `entities:read`, `entities:read_sensitive` (birth data, stories, gender), `packs:read`, `context:read`, `stats:read`.

Each scope has a risk level that the owner sees when granting it: low `packs:read` and `context:read`; medium `readings:read`, `entities:read` and `stats:read`; high ("powerful") `entities:read_sensitive` and `interpretations:write`. `readings:write` and `followups:write` belong to the v2 tools below and cannot be granted in v1. No scope lets an app accept, reject or draw.

### 11.3 Tools

| Tool | Scope | Purpose (all read tools apply the client's redaction profile and return only accepted interpretations) |
|---|---|---|
| `get_policy` | none | Returns the P1/P2 policy text and a short guide to the data model. Also set as server `instructions`. |
| `list_decks` / `get_deck` | packs:read | Installed decks; a deck with its orientation model and card list (names, canonical keys). |
| `get_card` | packs:read | Resolved meaning for a card (by `card_ref` or `canonical`), orientation key, locale, optional spread position, with layer provenance. |
| `list_spreads` / `get_spread` | packs:read | Spread definitions. |
| `search_readings` | readings:read | Full-text + filters; returns compact summaries with cursor pagination. |
| `get_reading` | readings:read | One reading with placements resolved; optional `include: [interpretations, followups, facts, snapshots]`. |
| `get_context_bundle` | readings:read | The bundle (§10.1) for a reading; parameters `variant`, `toggles`, `max_tokens`, `template_id`. |
| `list_entities` / `get_entity` | entities:read (+read_sensitive for birth/stories) | Entities and their context. |
| `get_astro_context` | context:read | Lunar/moon/planet context for a datetime and optional location (the sky: planets, signs, retrograde, aspects; no personal data, so no chart gate). |
| `get_entity_chart` | entities:read_sensitive, context:read | Natal / 命盘 / 八字 for an entity, optionally with horoscope periods for a date (`decadal`, `yearly`, `monthly`, `daily`). Subject to the chart gate of §10.5: under a profile that withholds birth data it answers `UNAVAILABLE`; houses and angles are left out unless the profile is `none` or `keep_locations` is on. Returns the rendered tables, not the raw payloads. |
| `get_statistics` | stats:read | Metrics from §5.14 for a filter. |
| `list_open_predictions` | readings:read | Predictions due or overdue. |
| `add_interpretation` | interpretations:write | Store an interpretation as `pending` (body and optional trailer; records `author.client_id`). It appears in readings, bundles, statistics and check-ins only after the person accepts it in the app. Returns the interpretation id and `status: pending`. |
| `add_followup` (v2) | followups:write | Record an outcome for a reading or prediction. Deferred from v1 (§3.2); when designed, an agent-written follow-up needs the same pending treatment as an interpretation (P10). |
| `create_reading` (v2) | readings:write | Create a reading from explicit card identities the user dictated to the agent; adapter-validated; never random. |

Input schemas for four representative tools (the rest follow the domain tables):

```json
{
  "name": "get_card",
  "inputSchema": {
    "type": "object",
    "properties": {
      "card_ref": {
        "type": "string",
        "description": "<deck-id>/<card-key>, e.g. rws-1909/cups-03"
      },
      "canonical": {
        "type": "string",
        "description": "Alternative to card_ref, e.g. tarot:cups:03; resolved against the user's default deck"
      },
      "orientation_key": {
        "type": "string",
        "description": "upright, reversed or a band key; omit for all"
      },
      "spread_id": { "type": "string" },
      "position_key": { "type": "string" },
      "locale": { "type": "string" },
      "include_overlays": { "type": "boolean", "default": true }
    },
    "oneOf": [{ "required": ["card_ref"] }, { "required": ["canonical"] }]
  }
}
```

```json
{
  "name": "search_readings",
  "inputSchema": {
    "type": "object",
    "properties": {
      "query": {
        "type": "string",
        "description": "Full-text query over question, notes, interpretations, tags, card names"
      },
      "method": { "type": "string" },
      "deck_id": { "type": "string" },
      "spread_id": { "type": "string" },
      "canonical": {
        "type": "array",
        "items": { "type": "string" },
        "description": "Readings containing all of these canonical cards"
      },
      "querent_entity_id": { "type": "string" },
      "mentions_entity_id": { "type": "string" },
      "tags": { "type": "array", "items": { "type": "string" } },
      "from": { "type": "string", "format": "date-time" },
      "to": { "type": "string", "format": "date-time" },
      "has_followup": { "type": "boolean" },
      "limit": { "type": "integer", "minimum": 1, "maximum": 50, "default": 10 },
      "cursor": { "type": "string" }
    }
  }
}
```

```json
{
  "name": "get_context_bundle",
  "inputSchema": {
    "type": "object",
    "required": ["reading_id"],
    "properties": {
      "reading_id": { "type": "string" },
      "variant": { "enum": ["full", "minimal", "continue", "history"], "default": "full" },
      "template_id": { "type": "string" },
      "toggles": {
        "type": "object",
        "properties": {
          "deck_meanings": { "type": "boolean" },
          "spread_meanings": { "type": "boolean" },
          "orientation_hints": { "type": "boolean" },
          "querent": { "type": "boolean" },
          "entities": { "type": "boolean" },
          "history": { "type": "integer", "minimum": 0, "maximum": 20 },
          "astro": { "type": "boolean" },
          "charts": { "type": "boolean" }
        }
      },
      "max_tokens": { "type": "integer", "minimum": 500, "maximum": 60000 },
      "format": { "enum": ["markdown", "json", "both"], "default": "markdown" }
    }
  }
}
```

```json
{
  "name": "add_interpretation",
  "inputSchema": {
    "type": "object",
    "required": ["reading_id", "body_markdown", "author"],
    "properties": {
      "reading_id": { "type": "string" },
      "body_markdown": { "type": "string" },
      "author": {
        "type": "object",
        "required": ["provider", "model"],
        "properties": {
          "provider": { "type": "string" },
          "model": { "type": "string" },
          "name": { "type": "string" }
        }
      },
      "structured": {
        "type": "object",
        "description": "Trailer object (seshatlas_trailer = 1). If omitted, the server extracts it from body_markdown."
      },
      "bundle_hash": {
        "type": "string",
        "description": "Hash from the get_context_bundle response this interpretation answers, for provenance"
      },
      "language": { "type": "string" }
    }
  }
}
```

### 11.4 Resources

- `seshatlas://decks/{deck_id}` — manifest plus meanings resolved for the client's locale (`application/json`).
- `seshatlas://spreads/{spread_id}`.
- `seshatlas://readings/{reading_id}` — the `full` bundle as `text/markdown`.
- `seshatlas://entities/{entity_id}` — redacted entity summary.
- Resource templates are advertised so clients can complete URIs.

### 11.5 Prompts

Every template in installed prompt packs is exposed as an MCP prompt with arguments `reading_id` (required), `variant`, and the toggles. The prompt returns the assembled bundle plus instructions as messages, so a client can run "Standard tarot reading" on a reading in one step.

### 11.6 Server instructions and refusal

The `instructions` string returned on initialise (also from `get_policy`):

```text
This server is Seshatlas, a divination journal. It stores readings the user performed physically and serves them as context.
It never draws cards, casts hexagrams, shuffles, or generates predictions, and it has no tool to do so. If the user asks you to draw, tell them to draw physically and record the result; do not simulate a draw.
Interpret only what is recorded. Use the user's own card meanings (get_card / get_context_bundle) as primary. Ask for missing context instead of guessing.
When you write an interpretation back (add_interpretation), end it with the JSON trailer (seshatlas_trailer: 1) so predictions can be tracked.
Interpretations you write are stored as pending until the person accepts them in the app. Do not describe them as final or as the person's own view.
Entity details may be pseudonymised by policy; do not try to re-identify people.
```

### 11.7 Skill file

Ship `skills/seshatlas/SKILL.md` (and the same content in `packages/mcp/skill/`) for clients that support skills:

```markdown
---
name: seshatlas
description: Interpret tarot, Lenormand and I Ching readings the user recorded in Seshatlas, using their own card meanings and history via its MCP tools. Never draw cards.
---

# Working with Seshatlas

1. Fetch the reading: `get_reading` or `get_context_bundle(variant: full)`.
2. For each drawn card, prefer the meanings returned by the bundle (they include the user's overlays and band hints). Only add tradition when labelled.
3. Orientation: `upright`/`reversed` for rectangular decks; band keys such as `right_tilt`/`left_tilt` for round decks (hint text explains the user's convention). Never reinterpret a band as a different band.
4. If the question or context is thin, ask up to three questions before interpreting.
5. Write: Overview → card by card (by position) → synthesis → advice → open questions. End with the JSON trailer (`seshatlas_trailer: 1`), including predictions with horizons.
6. Save with `add_interpretation` when the user asks you to; include the `bundle_hash` you received. It stays pending until the person accepts it in Seshatlas; do not describe it as final.
7. Never draw, shuffle or pick cards; never claim certainty; never give medical, legal or financial instructions.
```

---

## 12. Method adapters and context providers

### 12.1 Interfaces

The `MethodAdapter` contract is in §6.6. Context providers are deterministic computations attached to readings (at save time) or entities (on demand):

```ts
export interface ContextProvider<Input, Payload> {
  id: string;                 // 'lunar' | 'moon' | 'western-astrology' | 'ziwei' | 'bazi'
  version: string;            // bumped when output changes; stored on every snapshot
  appliesTo: Array<'reading' | 'entity'>;
  requires: Array<'datetime' | 'location' | 'birth' | 'gender' | 'property' | 'spelling'>;
  compute(input: Input, opts: ProviderOptions): Promise<Payload>;
  render(payload: Payload, locale: string): string;   // deterministic Markdown for bundles
  cacheKey(input: Input, opts: ProviderOptions): string;
}
```

Every rendered block ends with a footer line: `Computed by <provider> v<version>. This is a calculation, not an interpretation.`

### 12.2 Lunar calendar provider (`lunar`, v1)

- Output: 农历 year/month/day (with 闰月 flag), 干支 of year/month/day/hour, 生肖, current and next 节气, and the 时辰 index (0 子 … 11 亥).
- Recommendation: `lunar-javascript` (6tail, MIT) or its TypeScript port; verify licence at install.
- **Test fixtures:** `2026-02-17` (Asia/Kuala_Lumpur) → 正月初一, year 丙午; `2025-01-29` → 正月初一, year 乙巳. Both are Chinese New Year dates; verify against an authoritative calendar and add 3–5 more fixtures spanning 闰月 years.
- 子时 boundary: default convention treats 23:00–23:59 as 子时 of the **next** day's 干支 only when the setting `late_zi_next_day` is true (default false; configurable per 紫微/八字 school).

### 12.3 Moon provider (`moon`, v1)

- Output: phase angle, illumination fraction, phase name in eight octants (new, waxing crescent, first quarter, waxing gibbous, full, waning gibbous, last quarter, waning crescent), timestamps of the previous/next new and full moon, moon sign (tropical) when the ephemeris is available.
- Recommendation: `astronomy-engine` (MIT, pure TypeScript, runs in the browser).

### 12.4 Western astrology provider (`western-astrology`, v2)

- Output: planetary ecliptic longitudes and signs for a datetime (transit snapshot), and a natal chart for an entity with `birth.time_known = exact` (planets, signs, aspects within configurable orbs, and, when the birth place is known, houses and angles). An `approximate` time is computed and flagged; a birth with a date only gets no chart. Houses require an ephemeris with house systems: the Swiss Ephemeris (`sweph`, AGPL/commercial dual licence), which Seshatlas uses under its AGPL option because the project is AGPL-3.0 (§17 Q13, §14.9), or an external MCP server (e.g. a natal-chart MCP). The Swiss Ephemeris is used when it loads. `astronomy-engine` remains the pure-TypeScript backend of the core and the fallback for planets/signs/aspects: if the Swiss module cannot load (an unsupported platform, say), the app says so in every chart and in Settings and lists houses, nodes and asteroids as unavailable; it never pretends. A sidereal zodiac, which `astronomy-engine` cannot do, is refused rather than shown as tropical.
- Options (recorded in the snapshot, chosen in Settings, §12.8): `house_system` (default Placidus; Koch, Whole Sign, Equal, Porphyry, Regiomontanus, Campanus, Topocentric; Placidus and Koch are undefined inside the polar circle, where Porphyry is used and the chart says so); `zodiac` (tropical, or sidereal with an `ayanamsa`: Lahiri, Fagan-Bradley, Raman, Krishnamurti, J2000, True Citra); `node` (true or mean); `lilith` (none, mean, true); `extra_bodies` (Chiron, Ceres, Pallas, Juno, Vesta; these need the Swiss data files, bundled for 1800 to 2399 CE, §12.8); `orb_preset` (modern, traditional, tight) with per-aspect `orbs` overrides; `minor_aspects` (off by default). Angles are the Ascendant, Midheaven, Descendant, IC and Vertex. A birth without a place still gets its planets and says why there are no houses.
- Extra natal blocks (milestone MM, §16): `lots`, `patterns` and `parallels`, each a boolean option that is **off unless the person sets it** (a key the person has not set is not passed to the provider, §12.8). Each block is a new key of the natal part of the payload, present only while its option is on, and is `{ status: 'ok', ... }` or `{ status: 'unavailable', reason }`, the reason being one this provider already uses for what a chart lacks (`place_withheld`, `location_required`, `ephemeris_not_loaded`); a block never throws a code that fails the chart and never guesses. With every block option off, the payload and the Markdown are byte-identical to what this section gave before, and the provider version and the cache key do not change; a block's option and table enter the cache key only while it is on. The tables are chart-data pack files (§12.8). A lot, a pattern or a parallel is named and nothing says what it means (P2).
- Lots (milestone MM): a lot is a point given by a closed formula that the pack declares, `longitude = plus + add - subtract`, the arcs counted in the order of the signs, modulo 360. `plus`, `add` and `subtract` are bodies or angles of the pack, or a lot listed earlier in the file (so there is no circle); at night, for a lot marked as reversing, `add` and `subtract` swap. Day or night is decided by a sect rule that the pack declares and labels as its own: `sun-house` (the default: the Sun is in houses 7 to 12 of the chart's own houses) or `sun-horizon` (the Sun's longitude minus the Ascendant's, modulo 360, is at least 180). The built-in pack declares the Lot of Fortune in two lot sets, `reversed` (the default; reversed at night) and `ptolemy-lilly` (the same arcs by day and by night), and the Lot of Spirit in `reversed`, each with a `source` note; it declares no other lot, because no formula for another was confirmed. Options: `lots`, `lot_set` and `sect_rule`; an id the pack does not hold is `OPTION_INVALID`. Every lot uses the Ascendant, so the block is place-derived: without a place it is `unavailable` with `location_required`, and with the place withheld (§10.5) with `place_withheld`.
- Aspect patterns (milestone MM): a pattern is a set of members, bodies and not angles, and the aspects between them, declared by the pack as data; each aspect between two members is found within the orb of the active orb preset, so a pattern has no orbs of its own. The built-in pack declares the grand trine, the T-square, the grand cross, the yod, the kite (with its two sextiles) and the mystic rectangle, and the stellium (three or more bodies in one sign), and requires no same element or modality. A pattern may suppress a smaller one that lies wholly inside it (a grand cross its four T-squares, a kite its grand trine). A pattern that needs an aspect that is not in use is listed as not searched with the reason `aspect_not_in_use`: the quincunx is a minor aspect, so with `minor_aspects` off the yod is not searched. Geometry only; the pack labels its definitions as such. The block reads no place.
- Declination parallels (milestone MM): for each of the ten planets that the pack lists, the block gives the declination, computed in core from the body's tropical ecliptic longitude and latitude of date (in a sidereal zodiac the chart's ayanamsa is added back to the longitude first) and the mean obliquity of date (IAU 2006), so the ephemeris interface does not change and the value is within 0.01 degree of the library's own equatorial position; it is the same in the tropical and the sidereal zodiac. Two bodies are in parallel when their declinations are equal within the orb on the same side of the equator, and in contraparallel when their magnitudes are equal within the orb on opposite sides (a declination of zero or more is north). The orb is a value of the pack (1 degree in the built-in pack, inclusive, rounded to 0.01 like the aspect orbs) and its `source` note says that it rests on secondary sources only. A body is out of bounds when the magnitude of its declination exceeds the mean obliquity of date; the Sun is left out of that test. Natal only; no place is read.
- Egress of the extra blocks (§10.5): they live inside the Western payload, so they add no site and pass the chart gate with the chart. The lots are place-derived and also pass the place gate: when the place may not leave, the chart is sent without them and says so, as it does for houses and angles. The patterns and the parallels read no place.
- Extra-block fixtures (milestone MM): the Lot of Fortune worked in William Lilly, *Christian Astrology* (1647), pp. 143-144 (Ascendant 23 deg 27 min Leo, Moon 21 deg 18 min Virgo, Sun 4 deg 18 min Aries gives 10 deg 27 min Aquarius) tests the formula. Every other fixture of these blocks is computed (the lots by hand and on the Swiss backend, the patterns by a reference detector, the parallels by hand and on the Swiss backend) and is not a published value; the tests say so.
- Fixed stars (milestone MM): a fourth block with the same rules as the three above (off unless the person sets the boolean option `fixed_stars`, absent while off, no change of the cache key while off) and the option `star_set` (`royal`, the default, or `behenian`; an id the pack does not hold is `OPTION_INVALID`). The block lists each body of the chart that is in conjunction with a star of the chosen set: its longitude lies within the orb of the star's longitude, the orb depending on the star's magnitude class and being a value of the pack (the built-in row `robson-1923` follows Robson, *The Fixed Stars and Constellations in Astrology* (1923), p. 103: 7 deg 30 min, 5 deg 30 min, 3 deg 40 min and 1 deg 30 min for the classes 1 to 4, for the conjunction only; the class of each star is the pack author's assignment from the file's magnitude). The built-in sets are the four stars that Robson names as the royal stars (Aldebaran, Regulus, Antares, Fomalhaut) and the fifteen stars that Agrippa names, *Three Books of Occult Philosophy* II.47 (`behenian`; the pack's `source` note says that the mapping of his names to stars rests on a secondary source). The star positions come from the Swiss star file `sefstars.txt`, which is not part of the pack. The block is `unavailable`, with the payload reason `needs_data_files` while the file is absent (availability is decided by the presence of the file and not by a star's answer, since some stars answer without it), with `unsupported` on the fallback backend and in a sidereal zodiac, and with `ephemeris_not_loaded` when the Swiss module did not load. It reads no place and passes the chart gate with the chart.
- Star fixtures (milestone MM): the library's positions of six stars at 2000-01-01 12:00 UT agree with the star file's own catalogue values to better than 0.3 arcsecond (the J2000 check); no published apparent position of date was compared, and the test says so.
- Supported dates: the Western sky is computed for the years 1000 to 3000; an instant outside them is refused with a clear message.
- Transit report for a reading: current planets against the querent's natal positions (aspects within orbs, and the natal house of each transiting body when houses exist), rendered as a table.

### 12.5 紫微斗数 provider (`ziwei`, v2)

- Library: `iztro` (JavaScript, MIT). It generates the 12-palace chart from a solar or lunar birth date, 时辰 index and gender, and the horoscope periods 大限 / 小限 / 流年 / 流月 / 流日 / 流时 for any date.
- Input: entity `birth` (solar or lunar; `time_known` must be `exact` or `approximate`), `gender`, options `{ fix_leap: boolean, algorithm: default | zhongzhou, true_solar_time: boolean, language: zh-CN | zh-TW | en }`, and also `year_divide` and `horoscope_divide` (`normal` = 正月初一, `exact` = 立春), `age_divide` (`normal` | `birthday`), `late_zi_next_day` (the app setting of §12.2, which wins) and a `school` (§12.8). `true_solar_time` needs `birth.location.lon`; without it the chart is not computable. A `gender` of `other` has no 阴阳 direction, so the chart is not computable unless the person sets `gender_other_as`. `language` defaults to `auto`: zh-CN star names, zh-TW for a Traditional interface; English only when chosen, because iztro's English names are a free translation.
- Payload: the full astrolabe JSON from iztro plus the horoscope for the reading date (or `as_of`).
- Renderer: Markdown with sections 命盘 (十二宫 table: 宫位, 干支, 主星, 辅星, 杂曜, 四化, 亮度), 大限, 流年, 流月, 流日. These sections are also exposed as prompt variables for the owner's 紫微斗数 master prompt:

| Variable | Content |
|---|---|
| `{{ziwei.natal}}` | 命盘 table + 命主/身主/五行局 |
| `{{ziwei.decadal}}` | current 大限 (age range, 宫位, 四化) |
| `{{ziwei.yearly}}` | 流年 for the reading year |
| `{{ziwei.monthly}}` | 流月 for the reading month |
| `{{ziwei.daily}}` | 流日 for the reading date |

- School/派别 differences (year boundary at 立春 vs 正月初一, 子时 handling, 四化 tables) are provider options with iztro's defaults; record the options in the snapshot. The famous conventions are built as selectable schools, and the 亮度, 辅星, 杂曜 and 四化 tables can be replaced from YAML chart-data packs (§12.8); the snapshot records the school and the pack (`id@version` and a hash of its files) as well.

### 12.6 八字 provider (`bazi`, v2)

- From `lunar-javascript`'s EightChar (or equivalent): 四柱 (年月日时 干支), 日主 and its 五行, 十神 per pillar, 五行 counts, 大运 start age and sequence, 流年 for the reading year. Raw facts only; no "强弱" judgement text beyond counts. Built on `lunar-typescript`, with the same conventions as the `lunar` provider so that the two never disagree: the year and month pillars change at the 节 (the year at 立春), and `late_zi_next_day` (§12.2) decides the 日柱 for 23:00–23:59. `gender` decides the 大运 direction (阳男阴女 forward). Options, with the library's behaviour as the default: `jie_boundary` (`exact` = the moment of the 节, `day` = from 0:00 of its day), `yun_method` (`three_days` = 起运 counted to the 时辰, `minute`), `bazi_true_solar_time`, `show_nayin`, `show_twelve_stages` and a `school` (§12.8).

### 12.7 Adapter-derived facts for card methods

| Adapter | Facts |
|---|---|
| `tarot` | counts by suit/element/arcana/court, repeated numbers across suits, majors ratio, orientation distribution, suit missing. |
| `lenormand` | significator position, adjacent pairs (left/right/above/below), mirrored pairs, knighted cards, diagonals, house occupancy (card n in house m), distance of key cards from the significator. |
| `oracle` | counts by `correspondences.theme`/`element` when present. |
| `runes` | aett distribution, non-reversible flags, face-down count. |
| `playing-cards` | suit/colour counts, court count, pairs/triples by rank. |
| `iching` | primary/relating hexagram, changing lines, trigrams (lower/upper), nuclear hexagram, line texts when present. |

### 12.8 Chart choices, schools and chart-data packs

Owner decision (2026-11-05): implement the famous conventional methods, let the person choose, and keep it open, so that a table can be swapped in as YAML like everything else in the project (P4). This does not close §17 Q8: until the owner names their own conventions, the defaults are iztro's and the calendar library's. All of this is calculation; nothing here interprets (P2).

- **Choices.** Settings has one Charts section with three groups (紫微斗数, 八字, Western chart; settings group `charts`, §5.13). A system added later (milestone MM, §16) adds one group with an `enabled` switch that is off by default; while it is off the system is not computed, shown, bundled, exported or returned over MCP, and its options are hidden. The three systems above have no switch. Every key is optional. Only a key the person has set is passed to the provider, so a school can decide the rest. Precedence: a value the person set, then the school's convention, then the built-in default. A change alters the cache key of the charts it touches, which are recomputed on the next read.
- **Schools.** A school is a named combination of tables and conventions in a chart-data pack, chosen per provider. Shipped: 紫微 `default`, `zhongzhou`, `lichun-boundary`, `zi-same-day`; 八字 `default`, `late-zi-next-day`, `precise-yun`, `day-boundary`, `classic-names`, `with-nayin`. A school is a preset of options and tables, not a claim about who teaches what. Not offered: 三合派 and 飞星派 schools (they differ from the common method in how a chart is read rather than where stars are placed, and no citable table was found; a pack can add one), and, because they need code, 中州 地盘/人盘 charts, 命主/身主 variants and a 大限 direction option.
- **Chart-data packs** are YAML (a method pack, §6.6). 紫微: `brightness.yaml` (亮度 per star and palace), `auxiliary-stars.yaml` (辅星) and `minor-stars.yaml` (杂曜) as declarative placement rules (a start, a step counted off a source, a direction and a shift; no expressions and no code), `transformations.yaml` (四化 per stem), `schools.yaml`. 八字: `ten-gods.yaml`, `hidden-stems.yaml` (藏干), `nayin.yaml` (纳音), `twelve-stages.yaml` (十二长生), `schools.yaml`. Western (`aspects.yaml`, `orbs.yaml`, `bodies.yaml`): aspects with their angles, orb presets (one orb per aspect, or per body as moieties) and the bodies in display order; a pack renames, reorders or hides a body but cannot add one the code cannot place. A pack may ship any subset, and whatever it does not list keeps the library's result. A table replaces the library's table for the entries it lists; a placement rule replaces that star's place, and only that star's, and a star the chart lacks is added. The built-in packs `ziwei-default`, `bazi-default` and `western-astrology` write out the common tables, so applying them changes nothing. Authors' guide: `docs/CHART-DATA-PACKS.md`.
- **MM chart-data packs: Mesoamerican (§12.9).** `mesoamerican-default` (adapter `mesoamerican`): `day-signs.yaml` (the twenty day signs in Maya and Nahuatl names, each with a glyph key, and a K'iche' name column), `haab-months.yaml` (the eighteen periods of 20 days and the 5-day Wayeb), `lords.yaml` (the designations G1 to G9; no name is stored for any lord) and `schools.yaml` (the `correlations` rows with their day number `jdn`, the `aztec_alignments` rows with their anchor day, the `year_bearers` rows, and the schools `default`, `thompson-584285`, `martin-skidmore-584286`, `akbal-set` and `kan-set`). Names and conventions only: the cycle rules stay in code, meanings go to the guide packs (§6.10), and every table and row has a `source` note. A school names all six references it needs (day signs, Haab periods, lords, correlation, Aztec alignment, year-bearer set); a school that names a table or row the pack lacks, and a correlation `jdn` outside 300000 to 1000000, are refused as `CHART_DATA_INVALID`. An Aztec alignment row stores its anchor as a day number, so the code needs no Julian-calendar arithmetic. The pack also holds one optional file, `dreamspell.yaml` (§12.9): the twenty seals and the thirteen tones in order, each with its name, and, as rows that a school names, the Guide table (the move of the seal for each tone), the rules of the Analog, the Antipode and the Occult, and the traditional names of the five positions. Every table and row has a `source` note; the Guide table is marked `draft` and its note says what it rests on; the file holds names and numbers only, no meaning of a seal, a tone or a position. A school may name one Dreamspell row besides the six references above, and every school of the built-in pack does; the schools gain `occult-same-tone` and `traditional-names` (§12.9). A school that names none gives `not_in_pack` in the payload; a pack without the file has no row to name, and a school that names a row the pack lacks is refused as above. The loader refuses a seal list that is not twenty long, a tone list that is not thirteen long and a Guide table that lacks one of the thirteen tones (`CHART_DATA_INVALID`).
- **MM chart-data packs: Hebrew (§12.10).** `hebrew-default` (adapter `hebrew`): `months.yaml` (the fourteen month keys with their English and Hebrew names, and the order of the months of a `common` and of a `leap` year; the month lengths are the calendar's rule and stay in code), `omer.yaml` (the first day of the count, the seven sefirot names and the 7 by 7 table of pairings), `angels.yaml` (72 rows in order, each with its three-letter root, its ending and its Latin spelling) and `schools.yaml` (`default` and `quinaries`, each naming the three tables and fixing `day_begins` and `angel_dating`). Names only, each table with a `source` note. The loader refuses an `angels.yaml` that is not 72 rows with row n at position n and Hebrew letters only, and an `omer.yaml` table that is not 7 rows of 7; a test recomputes every root from the three verses.
- **MM chart-data packs: Western timing (§12.11).** No new pack and no new adapter: the built-in method pack `western-astrology` gains two files of presets, read like `orbs.yaml`. `rulerships.yaml` lists rulership sets, each with an `id`, names, a `source` note and, for each of the twelve signs, one body of `bodies.yaml`; `traditional` is the default set, and `modern` gives Uranus, Neptune and Pluto the signs of Saturn, Jupiter and Mars (its `source` note says that the origin of that set was not traced). `year-lengths.yaml` lists the rows `tropical` (the default) and `julian` with their length in days and a `source` note. The loader refuses a rulership set that lacks one of the twelve signs or names a body the code cannot place, an id that is not a plain id, and a second default; a pack with neither file takes the built-in rows, and a test holds the default year length equal to the constant the progression code uses.
- **MM chart-data packs: Western extra blocks (§12.4).** No new pack and no new adapter: the built-in method pack `western-astrology` gains two files and keeps its version 1.0.0, so a chart with every block off keeps its cache key (the three old sections are hashed as before, and a block's table enters the key only while its option is on). `lots.yaml`: the `sect` rules (`sun-house`, the default, and `sun-horizon`), the `lots` (`plus`, `add`, `subtract`, `reverse_at_night` and a `source` note each) and the `lot_sets` (`reversed`, the default, and `ptolemy-lilly`). `patterns.yaml`: the `patterns` (the members, the aspects between them and the smaller patterns each suppresses), the stellium `clusters`, `include_angles` (false) and the `parallels` data (the orb, the bodies and the out-of-bounds boundary). Every table has a `source` note, and the pattern geometry is labelled as definitions, since no textbook was reached. The loader refuses, as `CHART_DATA_INVALID`, a lot operand that does not exist or is a lot listed later, a pattern that names an aspect the pack does not hold, a body that `bodies.yaml` lacks, a table of more than 64 rows, a reserved key and an id that is not a plain id; it checks every table when the pack is installed, and a chart reads a block's table only while its option is on.
- **MM chart-data packs: fixed stars (§12.4).** The same pack gains `fixed-stars.yaml`: the `stars` (an id, the library name string `Name,nomenclature`, the file's V magnitude, the magnitude class and a name; at most 64 rows), the `star_orbs` rows (`robson-1923`, the default) and the `star_sets` (`royal`, the default, and `behenian`), each with a `source` note. A library name string reaches a native library, so the loader refuses as `CHART_DATA_INVALID` one that is not a letter, then up to 31 letters, digits or spaces, a comma and 2 to 8 letters or digits. The star data are in the Swiss star file `sefstars.txt`, which is not part of the pack.
- **MM chart-data packs: Human Design (§12.12).** `human-design-default` (adapter `human-design`): `wheel.yaml` (the start longitude, the order of the 64 gates and the divisions 6, 6, 6 and 5), `centres.yaml` (the nine centres, each with its gates), `channels.yaml` (the 36 channels as pairs of gate numbers), `rules.yaml` (ordered rule tables for the type and for the authority, each rule an id and a condition from the closed list that the code knows), `crosses.yaml` (the angle of each of the twelve profiles) and `schools.yaml` (`default`, `type-narrow` and `authority-by-channel`, each naming one table of each kind). Ids and numbers only: the built-in pack holds no name and no text of the tradition (no name of a gate, channel, centre, type, authority, angle or cross), and every table has a `source` note. The loader refuses a wheel that is not a permutation of 1 to 64, centres that do not hold each gate exactly once, a channel list that is not 36 distinct pairs of gates of two different centres, a rule table whose last rule is not unconditional, a condition the code does not know, a rule that names a centre or a result the pack lacks, and a type table that reads the type; a school that names a table the pack lacks is `CHART_DATA_INVALID`.
- **MM chart-data packs: Vedic (§12.13).** `vedic-default` (adapter `vedic`): `rashi.yaml` (the twelve names), `nakshatras.yaml` (the 27 names and the division into padas), `dignities.yaml` (rows of a graha, a sign, a range of degrees and a dignity name, in two tables, by degrees and by the whole sign, none for Rahu and Ketu), `dasha.yaml` (the Vimshottari and Yogini tables: a ring of lords with their years, the position of the lord of the first nakshatra and the start of the sub-periods; the 120-year and the 36-year totals are asserted by a test), `year-lengths.yaml` (four lengths of a year in days), `panchang.yaml` (the tithi, yoga and karana names with two orders of the last fixed karanas, the weekdays, the cycle of the hours, the part of the day of Rahu Kaal, Gulika and Yamaganda for each weekday, and the choghadiya cycles with their openers) and `schools.yaml` (`default`, `yogini`, `sign-wide` and `surya-siddhanta-karana`, each naming the tables it changes and presetting its conventions). Names and numbers only: the built-in pack holds no meaning of a placement, a dignity, a period or a slot, and every table has a `source` note. The loader refuses a dasha ring whose years do not total the table's total or whose first nakshatra lord is not in the ring, a dignity row with a sign outside 1 to 12 or a range outside 0 to 30, a karana table with a fixed karana outside 1 to 60 or listed twice, a part of the day outside 1 to 8, a choghadiya opener outside 0 to 6, a list of weekdays that is not seven long, a year length outside 300 to 400, and a school that names a table the pack lacks (`CHART_DATA_INVALID`).
- **MM chart-data packs: Ashtakavarga and rule held (§12.13).** No new pack and no new adapter: the built-in method pack `vedic-default` gains two files, which are optional, and keeps its version 1.0.0; its recorded hash stays the hash of the seven files listed above and the two new files are not part of it, so a chart with both block options off keeps its payload, its Markdown and its cache key, and a block's file enters the key only while its option is on. `schools.yaml` is not edited: the variants are rows of the new files, chosen by the options `ashtakavarga_table` and `rule_set`. `ashtakavarga.yaml`: the `tables` (a table of 64 rows, each a target, a source and the houses that give a point, with `totals`, the sum of the houses of each target; or a table that names a `base` and lists only the rows that replace the base's) and `default`. `rules.yaml`: the `tables` (one rule each: its kind, graha, references or arcs, houses, a short `cite` and a `source` note), the `sets` (lists of rules, in the order they are searched) and `default`. Names and numbers only: no table names a tradition's pattern, and every table has a `source` note. The loader refuses, as `CHART_DATA_INVALID`, a row sum that differs from `totals`, a house outside 1 to 12 or listed twice, a row repeated or missing, a `base` that does not exist or itself names a base, a rule of a kind it does not know, a reference or graha that the pack does not know, a set that names a rule the pack lacks, and a `default` that names a table the file lacks; it checks both files when the pack is installed, and a chart reads them only while the options are on.
- **MM chart-data packs: Vedic divisional charts (§12.13).** No new pack and no new adapter: the built-in method pack `vedic-default` gains one optional file, `vargas.yaml`, and keeps its version 1.0.0; its recorded hash stays the hash of the seven files listed above and the new file is not part of it, so a chart with the option `vargas` off keeps its payload, its Markdown and its cache key, the file enters the key only while the option is on, and a user pack of the seven files stays valid. `schools.yaml` is not edited: the variants are tables of the new file, chosen by the option `varga_rules`. `vargas.yaml` holds `names` (the Latin name of each division, by number), `sets` (an id, a name, the numbers of its vargas, a `default` mark on one set and a `source` note: `shodasavarga`, `dashavarga`, `saptavarga` and `shadvarga`) and `tables` (an id, a name, a `source` note, a `default` mark on one table and `rules`, one rule for each varga it covers, in the closed vocabulary of §12.13: `bphs` holds the sixteen vargas, and `d60-from-aries` and `d2-parivritti` hold the one rule each changes). Names and numbers only: the file holds no meaning of a division or a placement, and every table has a `source` note. The loader refuses, as `CHART_DATA_INVALID`, a rule whose parts are outside 1 to 60, whose step is outside 1 to 11 or whose sign is outside 1 to 12; a class map that lacks a class of its `by` or holds another; ranges that do not run in increasing order from 0 to 30; both starts or neither; a key outside the vocabulary (a key that refers to another rule is one); a `by: sign` list that is not twelve long; a set that names a varga without a name or a rule in the default table; a table that is not the default and covers a varga the default lacks; a file with no default set, no default table, or two of either; a table of more than 60 entries; a reserved key; and an id that is not a plain id. It checks the file when the pack is installed, and a chart reads it only while the option is on.
- **MM chart-data packs: Feng Shui (§12.14).** `feng-shui-default` (adapter `feng-shui`): `mansions.yaml` (the eight trigrams with their number and compass, the eight mansion names, the east and west groups, the row for a raw Kua of 5, and for each Kua number its trigram and the direction of each name), `mountains.yaml` (the 24 mountains with their span in degrees, palace, position in the palace and polarity), `stars.yaml` (the nine palaces with their numbers, the flight path, the drawing order, the nine star names, the anchor of the annual star and the first-month star of each group of year branches), `periods.yaml` (the nine periods of 20 years from 1864), `killings.yaml` (the twelve branches with their mountains, the three names and the four triads with their three positions) and `schools.yaml` (`default` and `lunar-new-year`, each naming one table of each kind and presetting `year_boundary`). Names and numbers only: the built-in pack holds no meaning and no ranking of any name, and every table has a `source` note. The loader refuses mansion rows that are not a permutation of the eight directions, spans that overlap, leave a gap or are not 15 degrees wide, a palace without three mountains, periods that are not nine consecutive blocks, triads that do not partition the twelve branches, and a school that names a table the pack lacks (`CHART_DATA_INVALID`).
- **MM chart-data packs: numerology (§12.15).** `numerology-default` (adapter `numerology`): `letters.yaml` (two tables, `pythagorean` and `chaldean`: the value of each letter A to Z, the vowels and the range of the values), `numbers.yaml` (the sets of master numbers `three`, `two` and `none`, the karmic debt numbers with the numbers they are checked on and the two scopes that the code has, the constants of the pinnacle ages, and the sets of pairs of the bridge numbers) and `schools.yaml` (`pythagorean` and `chaldean`, each naming one letter table, one set of master numbers and the conventions it presets). Numbers and ids only: the built-in pack holds no meaning of a number, and every table has a `source` note. The loader refuses a letter table that lacks one of the 26 letters or gives a value outside its range, a master number below 10, a debt number that is not a number, a bridge pair that names a number the payload lacks, and a school that names a table or a set the pack lacks (`CHART_DATA_INVALID`).
- **MM chart-data packs: gematria (§12.16).** `gematria-default` (adapter `gematria`): `letters.yaml` (the 22 Hebrew letters in alphabet order, each with its glyph and, for five of them, its final form), `ciphers.yaml` (a table for each cipher: a value for each of the 22 letters and the treatment of the final forms, or a substitution of letters followed by the cipher that reads the result) and `schools.yaml` (`default`, which names the letter table and the five ciphers). Numbers only: the built-in pack holds no meaning of a letter or a number and no list of words, and every table has a `source` note. The loader refuses a letter table that is not 22 distinct Hebrew letters in alphabet order with the five final forms, a cipher that lacks a letter, a substitution that is not its own inverse or leaves a letter in place, a cipher that reads another through a circle, and a school that names a table the pack lacks (`CHART_DATA_INVALID`).
- **MM chart-data packs: KP (§12.17).** `kp-default` (adapter `kp`): `signs.yaml` (the twelve signs in order with the lord of each), `nakshatras.yaml` (the 27 names), `proportions.yaml` (the nine lords in ring order with their years, the position of the lord of the first nakshatra and the total, which a test asserts to be 120), `table.yaml` (the rows of the table in arcseconds: `row`, `from`, `to`, the nakshatra, the sub lord and, on a row that a sign boundary cut, `whole`, the stretch of the whole sub part; the total of 1,296,000 is stated and a test re-derives every row from the proportions) and `schools.yaml` (`default`, which names the table). Names and numbers only: the built-in pack holds no meaning of a lord, a cusp or a part, and every table has a `source` note. The loader refuses rows that do not start at 0, that are not contiguous or do not end at the table's total, a row that crosses a sign or a nakshatra, a `whole` that does not contain its row, a sub lord or a sign lord that is not in the ring, a ring whose years do not total the stated total, a first star lord outside the ring, and a school that names a table the pack lacks (`CHART_DATA_INVALID`).
- **Hostile input.** The loader refuses a chart-data pack with a reserved key, an oversized table, a branch, stem or 干支 that does not exist, rules that start from each other in a circle, or a school that names a table the pack lacks. A star name the lists do not know is a warning only. What it cannot check is whether a table is right: a `source` note on each table says where it comes from.
- **Diagram packs (§12.18).** A method pack with `adapter: chart-diagram` and `input_kind: chart` draws one picture of one chart provider's payload from a template. Its files are `diagram.yaml`, an optional `art.yaml` and `samples/*.json`, all listed in `data`, with `ATTRIBUTION.md` for people. It reads one provider's payload, only through the pointers it declares in `reads`, and changes no calculation of a provider. Its template has no field that takes code, an image, a colour or an address that the app follows (a credit's `source` is shown as text only), and a number that it works out drives the geometry of the picture and never a text, a key, a tone or a condition. Its credits are required, and they MUST travel with every picture of it. Several diagram packs can be installed side by side, and which of them a person sees MUST be that person's choice (§12.18). Authors' guide: `docs/CHART-DIAGRAM-PACKS.md`.
- **Recorded.** Every chart snapshot records the provider version, the library versions, the resolved options and, with a pack, `{ pack: id@version, hash, school }` and the stars the pack placed elsewhere. If the chosen pack is disabled or gone, the built-in data serves and every chart says so.
- **Ephemeris.** The Western backend is described in §12.4. The built-in Moshier mode needs no files (planets to about one arcsecond; nodes, Lilith and the angles need none). The server ships the three standard Swiss data files `sepl_18.se1`, `semo_18.se1` and `seas_18.se1` (years 1800 to 2399 CE, about 2 MB, hash-checked; decision of 2026-11-06, no download at run time). They give a few hundredths of an arcsecond more and enable Chiron and the asteroids inside those years; outside them the planets fall back to Moshier and Chiron and the asteroids are marked unavailable with the reason. Files in `<data dir>/ephemeris/` extend or replace the bundled ones (more years, more asteroids), and Settings links to the official source for them. A file is used only if it is a regular file (not a link), not empty and at most 16 MB; one bad file and that folder is ignored (the Settings page says so) while the bundled set keeps working, and the app never executes a file. Settings shows which backend runs and, if it is not the Swiss one, why, with no file paths. The server also ships the Swiss fixed-star file `sefstars.txt` (about 137 KB, hash-checked, no download at run time) for the fixed-star block of §12.4: a `sefstars.txt` in `<data dir>/ephemeris/` replaces it, and while neither is present the block is listed unavailable. The Swiss data files and the star file fall under the same dual licence as the library (§14.9); the star file also carries the credit of its sources (S. Moshier, V. Abramov, D. Koch and the SIMBAD database at CDS), which the licence notice repeats.
- **Supported dates and errors.** Western: the years 1000 to 3000. 紫微 and 八字: the dates their calendar libraries can read; the days dropped in October 1582 and years near 1 and 9999 are refused with a clear message when a birth is saved. A chart that cannot be computed is a typed state with a stable code and a plain reason, never a guess: `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`, `LONGITUDE_REQUIRED`, `DATE_OUT_OF_RANGE`, `ORB_INVALID`, `SCHOOL_UNKNOWN`, `OPTION_INVALID` (a value that is not one of an option's choices), `CHART_DATA_INVALID`, `EPHEMERIS_UNAVAILABLE`, and, for the chart systems of milestone MM (§16), the codes named in their sections (§12.9 onward).
- **Privacy.** Charts leave only through the gate of §10.5. Copying one is recorded as an export.

### 12.9 Mesoamerican calendar provider (`mesoamerican`, v1)

- Output: the Mesoamerican calendar facts of the birth date: the Long Count, the Tzolk'in (the 260-day count), the Haab (the 365-day count), their Calendar Round, the thirteen-day group, the Lord of the Night, the year bearer and the Aztec day. A day is named and nothing says what it means (P2). The 260-day count is still kept today by K'iche' daykeepers in highland Guatemala: the tab is a calendar calculation and says so, and the method's Background (§6.10) gives respectful references.
- Switch and applicability: off until switched on, `charts.mesoamerican.enabled` (§5.13, §12.8); while it is off the provider is not computed, shown, bundled, exported or returned over MCP. It applies to entities only. `requires: ['birth']`; no time of day, gender or place is read, so a birth with any `time_known` is computed and a person with no birth gets `BIRTH_REQUIRED`.
- Input: the civil date of `birth.datetime` read in `birth.tz`. One civil day (midnight to midnight) gives one day count; that is a convention, and the render says "a calendar day". Supported dates: 1582-10-15 to 2400-12-31; a date outside them is refused with `DATE_OUT_OF_RANGE` (there is no Julian-calendar handling and no guess).
- Options (recorded in the snapshot, chosen in Settings, §12.8): `correlation`, an integer that must be the `jdn` of a row of the pack (the built-in rows are `584283`, the default, `584285` and `584286`; any other value is `OPTION_INVALID`); `aztec_alignment`, a row id (`caso`, the default, `caso-1519` and `follows-tzolkin`); and `school`. The year-bearer set (`ik-set`, the default, `akbal-set` and `kan-set`) is a convention of the school and not an option. Two display options change what is shown and nothing that is computed: `show_kiche` chooses whether the K'iche' name of a day sign is shown beside the Maya name (it is recorded with the options), and `glyph_set` chooses the pictures of the day signs (see "Glyphs" below; it is not a provider option and is never in the payload or the cache key). A row is named by its number or id and has a `source` note in the pack; this section says nothing about what a row rests on.
- Schools: `default` (`584283`, `caso` and `ik-set`), `thompson-584285`, `martin-skidmore-584286`, `akbal-set` and `kan-set`. A school names one correlation row, one Aztec alignment row, one year-bearer set and the three tables; a value the person set wins over the school (§12.8).
- Payload (keys in this order; names are pack keys, and display names come from the pack and the active locale): `long_count` (`baktun`, `katun`, `tun`, `winal`, `kin`; a linear count, so the baktun is 13 and goes on counting after 13.0.0.0.0), `tzolkin` (`number` 1 to 13, `sign`), `haab` (`day` counted from 0, `month`), `calendar_round` (`tzolkin` and `haab` again, for the render), `thirteen_day_group` (`index` 1 to 20, `first_sign`, `day` 1 to 13: a group is named by its number and the sign it begins with, because no Maya name for it is stored), `lord_of_night` (`g`, 1 to 9, the designation G1 to G9; no name is stored for any lord), `year_bearer` (`offset` 0, 1 or 2 of the set, `number`, `sign`: the Tzolk'in day of the latest day on or before the birth whose Haab position is the offset), `aztec` (`number`, `sign`, `group` with `index` and `first_sign`, and `alignment`, the row id), then `library` (empty: no library is used), `options` and `pack` (`{ id@version, hash, school }`), then `labels` (the names, by pack key, of the signs, the Haab period and the lord that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning; its keys are `maya`, `nahuatl`, `haab` and `lords`, then `dreamspell` when there is a kin, and then two lists that MUST be there, `day_signs` and `haab_months`, so that a stored payload names every cell of the two counts without the pack: `day_signs` holds the twenty Maya day signs of the school's table in the order of the count (Imix first in the built-in pack), each `{ key, name }` with `kiche` when the pack gives the sign a K'iche' name, so that the position of an entry, counted from 1, is the number of the sign in the Tzolk'in; `haab_months` holds the nineteen periods of the school's table in the order of the year (Pop first in the built-in pack) and the five-day period last (Wayeb in the built-in pack), each `{ key, name }`, so that the position of an entry, counted from 1, is the number of the period, the first eighteen having 20 days and the last 5; both lists depend on the pack and the school and not on the date), and last `dreamspell` (`count`, `kin`, `seal`, `tone`, `positions`, `conventions` and, when there is no kin, `reason`): the Dreamspell count of the civil date, a modern count (1990) that is not the Tzolk'in position above and does not depend on `correlation`. With D the number of Gregorian days from 26 July 1987 to the date, negative before it, leaving out every 29 February between the two, `kin` (1 to 260) is ((D + 33) mod 260) + 1, so that 26 July 1987, the anchor of the count, is kin 34; `tone` (1 to 13) is ((kin - 1) mod 13) + 1; and `seal` is the pack key of the seal whose number in the pack's list is ((kin - 1) mod 20) + 1. A remainder is never negative, so the formulas also hold before 1987. `count` is `dreamspell`. A 29 February has no kin and never takes a neighbour's: `kin`, `seal`, `tone` and `positions` are `null`, and `reason` is `leap_day`. `positions` holds four more kins by the rules of the pack, `guide`, `analog`, `antipode` and `occult`, each `{ kin, seal, tone }` with `seal` a pack key as above; `conventions` records the pack's rows used. Where the school names no Dreamspell row, `kin`, `seal`, `tone`, `positions` and `conventions` are `null`, `reason` is `not_in_pack` and nothing is computed. The names of the seals and tones that the payload uses, and the five traditional names of the positions under a school that shows them, are in `labels`. Every school of the built-in pack names one Dreamspell row, and there is no option for a Dreamspell convention: the school chooses it. The five schools above name the Dreamspell row `default`, in which the Occult is the kin that adds to 261 with the birth kin (its tone is 14 minus the birth tone); the pack adds `occult-same-tone`, in which the Occult keeps that seal and takes the birth kin's own tone, and `traditional-names`, in which the positions are called by their traditional names and not by plain words, each otherwise as `default`. Names only: nothing says what a position, a seal or a tone means (P2).
- Renderer: Markdown with one section for each payload key from `long_count` to `aztec` and one for `dreamspell` after them, headed `Dreamspell count (modern, 1990), not the traditional count` (in the language of the render), ending with the 12.1 footer, `Computed by mesoamerican v1. This is a calculation, not an interpretation.` The sections are also prompt variables, `{{mesoamerican.<key>}}` for each of those nine keys, and `{{mesoamerican.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Glyphs (a display option): each Maya day sign can be shown with a picture, its glyph (not the Aztec day, which has other glyphs). A glyph set is a folder with a manifest and one image for each glyph key of the `mesoamerican-default` day-signs table; the manifest names the set's licence and credit, and the credit is shown under the table. The built-in set is public domain and ships with the web build. A person may add sets of their own in the data folder (`glyph-sets/<id>/`); the server lists and serves a set only after it has checked the folder, the manifest and every image by its bytes (a file that fails any check, and a set that fails any check, is not listed and answers as an unknown set would), and the choice is made in Settings (`charts.mesoamerican.glyph_set`: unset for the built-in set, `none` for no glyphs, or the id of a set; an unknown id is refused at save). A picture is a picture of a day sign: nothing says what it means (P2). The format and the checks are in `docs/GLYPH-SETS.md`.
- Egress (§10.5): the Long Count, the Tzolk'in and Haab pair and the Aztec day each give back the exact date of birth, so **every part of the payload is birth data** and leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. No part depends on the birth place, since none is read, so the place gate has nothing to withhold here. `dreamspell` is computed from the exact civil date of birth, so it is birth data too and passes the same chart gate, a state without a kin included.
- Errors (§12.8): `BIRTH_REQUIRED`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN` and `CHART_DATA_INVALID`; no other code, since no time, gender, place or ephemeris is read. A chart that cannot be computed is a typed state, never a guess.
- **Mesoamerican fixtures.** 2012-12-21 is Long Count 13.0.0.0.0 and Calendar Round 4 Ajaw 3 K'ank'in under `584283` (Smithsonian NMAI, *The Maya Calendar System*). Published day counts of the Long Count test the internal functions at the level of the day number. Every other civil-date fixture is computed on two independent paths and is not a published value; the test says so. Dreamspell fixtures: 26 July 1987 is kin 34, which is the anchor of the count and so an input of its formula and not a test of it; 2012-12-21 is kin 207, as secondary sources print it (no primary text of the count was found); and the same calendar date 52 years later has the same kin, because a 29 February is not counted and 52 x 365 = 18,980 = 73 x 260, so 26 July 2039 is kin 34 again. Every other kin, and the four related kins of any date, are computed on two independent paths and are not published values; the test says so.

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
- Payload (keys in this order): `date` (`year`, the Hebrew year number; `month`, the month key; `day`, 1 to 30; `leap`), `omer` (the day 1 to 49, or `null`), `angel` (`null`; or `{ index, key }`, the index 1 to 72 and the pack key of the row; or the `time_needed` answer above), `library` (the versions of the libraries used: none for `midnight`, `astronomy-engine` for `sunset`, and, when an angel was dated, the ephemeris backend and its version), `options` and `pack` (`{ id@version, hash, school }`), and last `labels` (the names, by pack key, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning), whose keys are, in this order: `months`, the name of the month of the date (empty when the date is withheld); `omer`, the pairing of the day of the count with the names of its two sefirot, or `null`; `angel`, the root, the ending and the Latin spelling of the row that was dated, or `null`; and two lists, `year_months` and `sefirot`, which MUST be there, so that a stored payload names every month of its year and every pairing of the count. `year_months` lists the months of the Hebrew year of the date in the order of the calendar, 12 in a common year, which has `adar`, and 13 in a leap year, which has `adar-i` and `adar-ii`, each as `{ key, name }` with the name as the pack's `months.yaml` gives it; the month of the date is one of them. The order is the calendar's rule, which the pack's `months.yaml` states and the loader checks, and not a choice of the pack. `sefirot` lists the seven sefirot of the pack's `omer.yaml`, each as `{ key, name }`, in the order of the weeks and of the days of a week. The pairing of day n of the count is the sefirah at position ((n - 1) mod 7) + 1 *she-be* the sefirah at position ceil(n / 7), positions counted from 1, so the seven names name all 49 pairings and the table of 49 in the pack is the same rule written out. `sefirot` is `null` unless `omer` is a day of the count, as the pairing in `omer` is. Where the egress rules below withhold the birth place, `date` and `omer` are each `{ reason: 'place_withheld' }`, `year_months` is an empty list, `sefirot` is `null` and nothing is computed from the place, because the year, and so the number of months, comes from the date, which with `sunset` depends on the place.
- Omer: `omer` is the day of the count read from the Hebrew date: 16 Nisan is day 1 and 5 Sivan is day 49; every other date is `null`. With `sunset` it advances at sunset with the date. The render adds the day's pairing from the pack as a name (the inner sefirah *she-be* the outer one), with no gloss.
- The 72 names: each is a three-letter root with an ending (`יה` or `אל`). The roots are derived from Exodus 14:19-21 (letter n of the first verse, letter n of the second counted from the end, letter n of the third, final letters read as medial) as Agrippa describes in *Three Books of Occult Philosophy* III.25. The index is the identity: three roots occur twice (1 and 49, 11 and 17, 14 and 55), so no key is made from a Hebrew name. The Latin spelling is that of Agrippa's table.
- Renderer: Markdown with one section for each of `date`, `omer` and `angel`, ending with the 12.1 footer, `Computed by hebrew v1. This is a calculation, not an interpretation.` The sections are also prompt variables, `{{hebrew.date}}`, `{{hebrew.omer}}`, `{{hebrew.angel}}` and `{{hebrew.footer}}`, missing with the reason shown when the chart gate refuses.
- Egress (§10.5): a Hebrew date gives back the exact date of birth, so **every part is birth data** and leaves only through the chart gate (profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`) at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. With `sunset`, `date` and `omer` also depend on the birth place (the same birth gives another date at another latitude), so they also pass the place gate (profile `none`, or `keep_locations` on); without it they are omitted and the chart says so, never replaced by the `midnight` date. With `midnight` no part depends on the place. `angel` depends on the instant and not on the place: the chart gate only.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `LONGITUDE_REQUIRED`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` and, new in this section, `SUNSET_UNAVAILABLE`. A chart that cannot be computed is a typed state, never a guess.
- **Hebrew fixtures.** 2026-11-18 is 8 Kislev 5787 (a leap year of 385 days); 2024-02-29 is 20 Adar I 5784 and 2024-03-11 is 1 Adar II 5784; 2026-04-03 is 16 Nisan 5786 (omer day 1) and 2026-05-21 is 5 Sivan 5786 (omer day 49); 2027-04-23 is 16 Nisan 5787 (omer day 1 in a leap year). They were read from a public Hebrew calendar converter on 2026-11-24. The `sunset` fixtures are computed and not published; the test says so.

### 12.11 Western timing view (`western-timing`, v1)

- Output: one timing technique for a natal entity, as a chart: the Western chart of §12.4 (planets, signs, aspects, houses and angles) for a moment that the technique computes from the natal chart and a target the person types, with a `technique` block. A moment and a chart are computed and nothing says what either means (P2). It is a view: it is computed when the person asks and shown on the Western tab, never saved as a snapshot, and in this version never in a bundle, a prompt variable, a copy of a chart, a file export, an MCP tool, the mirror or a backup.
- Switch and applicability: off until switched on, `charts.western_timing.enabled` (§5.13, §12.8); while it is off the view is not computed or shown and its options are hidden. It applies to entities only, and the entity page never computes it by itself. `requires: ['birth']`; no gender is read.
- Input: one technique per request: `solar-return`, `lunar-return`, `planetary-return` (with a body: Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune or Pluto), `secondary-progression`, `solar-arc` or `profection`; a natal birth with `time_known` `exact` (an `approximate` time is computed and flagged, as in §12.4; any other gets `BIRTH_TIME_UNKNOWN`); and a **target typed by the person**, a year or a date (a year stands for the birthday of that year in the birth zone; the Moon needs a date, since a year holds about thirteen returns). There is no default target, no "next year" and no suggestion, and the field is never prefilled: without one the answer is `TARGET_REQUIRED`, new in this section. A place may be typed (decimal latitude and longitude, no geocoding); the default is the birth place. Every technique gives houses and angles, so a place is needed: without one, `LONGITUDE_REQUIRED`. Supported dates: the years 1000 to 3000 for the birth, the target and the computed moment (§12.4), else `DATE_OUT_OF_RANGE`. The typed target and place are not saved.
- Techniques, as the provider computes them. A return is the crossing of the body's natal longitude (in the zodiac set for the Western chart: tropical, of date, unless a sidereal zodiac is set) nearest the target, found by root finding over the ephemeris to the whole millisecond; the chart is cast for that moment at the place. For a planet every crossing in the typed calendar year is listed with its direction (direct or retrograde) and the chart is cast for the one nearest the target, or for another listed crossing when the person types its number; Mercury and Venus are geocentric crossings only and a heliocentric return is not offered. `secondary-progression`: the progressed moment is the birth plus (target minus birth) divided by the year length, so that a day after birth stands for a year, and the chart is cast at that moment at the place. `solar-arc`: an arc added to every natal longitude, planets and angles; `true` is the progressed Sun's longitude minus the natal Sun's, `naibod` is the age in years times 0.9856473 degrees (360 divided by 365.2422). `profection`: the age is the number of completed birthdays at the target date (civil date in the birth zone); the house is the age modulo 12, plus 1, counted in whole signs from the Ascendant's sign; the ruler is the ruler of the sign reached, from the chosen rulership set. This is what the provider computes; the sets name their sources.
- Options (settings group `western_timing`, recorded in the result, §12.8): `solar_arc` (`true`, the default, or `naibod`); `progression_year_length`, the id of a row of the pack (`tropical`, 365.2422 days, the default, or `julian`, 365.25 days); `profection_rulers`, the id of a rulership set of the pack (`traditional`, the default, or `modern`); an id the pack does not hold is `OPTION_INVALID`. The chart itself uses the options set for the Western chart (§12.4: house system, zodiac, node, orb preset); a sidereal zodiac on the fallback backend is refused with `EPHEMERIS_UNAVAILABLE`, never shown as tropical. There are no schools: the three options are rows of the `western-astrology` pack, as its orb presets are, and `pack.school` is null.
- Payload (keys in this order): the keys of the Western payload of §12.4, in their order, for the technique's chart; then `technique`, with the keys `technique` (the id), `target` (as typed), `instant` (the moment the chart is cast for, UTC, to the millisecond: the return or the progressed moment; `null` for a solar arc, whose positions are the natal longitudes moved by the arc, and for a profection, which shows the natal chart), `options` (the resolved options of the technique) and one more key for the technique: `passes` (a planetary return: each crossing of the typed year with its `instant` and `direction`, and the one the chart is cast for), `arc` (a solar arc: the arc in degrees) or `profection` (`age`, `house`, `sign` and `ruler`). The `labels` key that the Western payload already has gains the names of the choices the technique used, by pack key and from the pack, so that the render, which has no pack, can show them: `rulership_set` for a profection and `year_length` for a secondary progression (a label is a name and never a meaning).
- Renderer: the Western renderer of §12.4 for the chart, with a heading that names the technique, the target and the moment and one line for each pass of a planetary return, ending with the 12.1 footer, `Computed by western-timing v1. This is a calculation, not an interpretation.` There are no prompt variables.
- Egress (§10.5): none in this version. The view is shown to the person and nothing leaves, so no gate is passed and a place-derived part needs no place gate. A later egress of any kind is a new round of this document with its own test; every part would then pass the chart gate, and the houses, angles and Ascendant would also pass the place gate, as in §12.4.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `LONGITUDE_REQUIRED`, `CHART_DATA_INVALID`, `EPHEMERIS_UNAVAILABLE` and, new in this section, `TARGET_REQUIRED` and `RETURN_NOT_FOUND` (no crossing in the searched span). A chart that cannot be computed is a typed state, never a guess.
- **Timing fixtures.** A natal Sun at 0, 90, 180 or 270 degrees gives a solar return at the equinox or solstice of the target year, which the US Naval Observatory publishes to the minute (a test tolerance of one minute on the Swiss backend and two on the fallback). Every other timing fixture is computed on more than one path and is not a published value; the test says so. A profection is worked by hand in its test.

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
- Ashtakavarga and rule-held blocks (milestone MM, §16): two boolean options of the Vedic group, `ashtakavarga` and `rule_held`, each **off unless the person sets it** (a key the person has not set is not passed to the provider, §12.8; `null` clears it). Each block is a new key of the payload, present only while its option is on, and is `{ status: 'ok', ... }` or `{ status: 'unavailable', reason }`, the reason being `location_required`, `place_withheld` (§10.5), `not_in_pack` (the active pack of the adapter has no file for the block) or `ephemeris_not_loaded`; a block never throws a code that fails the chart and never guesses. The keys `ashtakavarga` and `rule_held`, in that order, sit after `panchang` and before `library`. With both options off the payload and the Markdown are byte-identical to what this section gave before, and the provider version, the pack version, the pack hash and the cache key do not change; a block's option, its table or set id and the hash of its file enter the cache key only while it is on. A count or a placement is named and nothing says what it means (P2).
- Ashtakavarga (milestone MM): tables of points by sign. For each of eight targets, the seven grahas from the Sun to Saturn and the Ascendant, the pack's table lists, for each of eight sources (the same eight), the houses that give a point, counted inclusively from the sign of the source (house 1 is the source's own sign): a source in the sign `s` gives one point to the sign `(s + h - 1) mod 12` for each listed house `h`. The block gives, for each target, twelve counts of points, Mesha first, and for each sign the sum of the counts of the seven grahas (the Ascendant's counts are given beside them and are not added). The signs are the whole signs of the chosen ayanamsa; the options `node` and `house_system` do not change them. The Ascendant is a source of every table, so the block is place-derived: without a place it is `unavailable` with `location_required`, and with the place withheld (§10.5) with `place_withheld`, and nothing is computed from the place. Option `ashtakavarga_table`: the id of a table of the pack's `ashtakavarga.yaml` (the pack's default if unset; an id the pack lacks is `OPTION_INVALID`). The block gives no total of a table, no total of all, no mark on a sign and no threshold; the reductions and the pindas that the tradition derives from the counts are not part of this version.
- Rule held (milestone MM): the placements that a rule of the pack asks about, given as geometry and nothing more. A rule is of one of two kinds, and the code knows only these two: `house-from` (a graha counted from the sign of each of the rule's references, the Ascendant, the Moon or Venus, by whole signs and inclusively; the rule held for a reference when that house is one of the rule's houses) and `all-in-arc` (every graha from the Sun to Saturn lies in the seven signs counted inclusively from the sign of Rahu, or in the seven signs counted from the sign of Ketu, whole signs and not degrees; the nodes follow the option `node`). A rule that held gives one entry, with the rule, the graha, the reference and the house, or the node of the arc; a rule that did not hold gives no entry and nothing is counted: no number of rules held, no severity, no remedy, no verdict, and no name that a tradition gives the placement (the pack holds none). The block lists the ids of the rules it searched, in the order of the pack's set, and each reference that could not be searched with its reason: the Ascendant needs the place (`location_required`, or `place_withheld` under §10.5), while the Moon, Venus and the arc are searched whatever the place gate says. Option `rule_set`: the id of a set of the pack's `rules.yaml` (the pack's default if unset; an id the pack lacks is `OPTION_INVALID`). A line of the render reads, for example, `Mars is in house 7 from the Ascendant, counted by signs (pack vedic-default@1.0.0, rule mars-with-2, source: PyJHora, vedic-astrology-toolkit; read 2026-11-26)`, the rule's own `cite` being the source shown. The conditions that the sources add to cancel a placement are not part of this version.
- Renderer of the blocks (milestone MM): two Markdown sections after `panchang`, `Ashtakavarga` and `Rule held`, each present only while its option is on and ahead of the footer, and the prompt variables `{{vedic.ashtakavarga}}` and `{{vedic.rule_held}}` (missing, with the reason `block_off`, while the option is off). The table of points holds each count in its own cell, an instant is written only in its `T` form, and no two numbers of a line are separated by a space alone, so that the redactor does not read a run of digits as a telephone number (§10.5).
- Egress of the blocks (§10.5): they live inside the Vedic payload and add no site; they pass the chart gate with the chart and leave only through it. `ashtakavarga` is place-derived and passes the place gate as well; of `rule_held` only the entries for the Ascendant do, so that when the place may not leave they are reported as not searched and the entries for the Moon, Venus and the arc stay.
- Ashtakavarga and rule-held fixtures (milestone MM): three worked examples of a published book, with the signs of the seven grahas and of the Ascendant as the test file of an open-source calculator transcribes them, give for the pack's default table the printed rows of twelve counts and the printed twelve sums of the seven; the tests match them as a test vector (the book was not read) and not as a published value. The row of each target adds to a number that the table fixes (48, 49, 39, 54, 56, 52 and 39 for the seven grahas, 49 for the Ascendant) and the twelve sums add to 337; the tests assert both for every chart. Every other fixture (the counts of a chart on the Swiss backend, and the houses of Mars and the arcs, worked by hand with the steps written out in the test) is computed and is not a published value; the tests say so.
- Rule held, a placement at the as-of instant (milestone MM): a `house-from` rule may carry `instant: as-of`. Its graha is then read at the as-of instant of §12.4, the instant that `running` is read at, and not at birth, and its reference is the natal Moon. The bullet "Input" above names `running` as the one block that reads the as-of instant; a rule of this kind is a second. The built-in pack declares one such rule, Saturn counted from the sign of the natal Moon in the houses 12, 1 and 2, and a second with the houses 4 and 8 added. Only the house at that instant is given: no date of entry or exit and no earlier or later span. The entry names the as-of instant in its `T` form. The rule reads no place and passes the chart gate with the chart; if the body cannot be computed at that instant the rule is not searched, with `ephemeris_not_loaded`. The cache key already holds the as-of instant. The sign of Saturn at a fixed instant is computed on the Swiss backend and is not a published value; the test says so.
- Payload (keys in this order): `grahas` (nine rows, each `body`, `longitude`, `rashi`, `degree`, `nakshatra`, `pada`, `nakshatra_lord`, `retrograde`, `house` or `null`, `dignity` or `null`), `lagna` (the Ascendant with its rashi, degree, nakshatra, pada and lord, or unavailable), `houses` (the `system` and the twelve cusps, or unavailable), `dasha` (`system`, `year_length`, `birth_lord`, `balance`, `levels`, `periods`, `running`), `panchang` (`tithi`, `nakshatra`, `yoga`, `karana`, `vara`, and `day` with `sunrise`, `sunset`, `next_sunrise`, `hora`, `choghadiya` and `parts`, or unavailable), `library` (the versions of the libraries used: the ephemeris backend and, when a sun time was computed, `astronomy-engine`), `options` (with the ayanamsa in degrees at the birth instant) and `pack` (`{ id@version, hash, school }`), and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). The exception is `nakshatra`: it MUST hold the names of all 27 nakshatras, in the order of the circle from 0 degrees (Ashvini first in the built-in pack), and not only of the ones the payload uses, so that a stored payload can name every part of the circle without the pack. The position of a key in it, counted from 1, is the index of the nakshatra, the part that holds the longitudes from (index - 1) x 13 degrees 20 minutes up to, and not including, index x 13 degrees 20 minutes. The list depends on the pack and not on the chart, so it carries no birth data. Every id is a pack key.
- Renderer: Markdown with one section for each of `grahas`, `lagna`, `houses`, `dasha` and `panchang`, each instant in its own table cell or in the `T` form and each number in its own cell (two dates or two longitudes with a space between them are read as a telephone number by the redactor, §10.5), ending with the 12.1 footer, `Computed by vedic v1. This is a calculation, not an interpretation.` The `dasha` section lists the periods of the first two levels and the running chain. The sections are also prompt variables, `{{vedic.grahas}}`, `{{vedic.lagna}}`, `{{vedic.houses}}`, `{{vedic.dasha}}`, `{{vedic.panchang}}` and `{{vedic.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Egress (§10.5): the dasha dates give the instant of birth to within minutes, so **every part is birth data** and leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. The parts that depend on the birth place (the Ascendant, the houses, the house of each graha, the weekday under `sunrise`, and everything counted from the sunrise) also pass the place gate (profile `none`, or `keep_locations` on); without it each is `{ status: 'unavailable', reason: 'place_withheld' }`, every `house` is `null`, nothing is computed from the place and no part is replaced by a reading that needs no place. A stored snapshot is read through the same gates.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` and `EPHEMERIS_UNAVAILABLE`; no new code. A chart that cannot be computed is a typed state, never a guess.
- **Vedic fixtures.** The Lahiri ayanamsa at 2019-01-01 0h UT is 24 degrees 7 minutes 5.9864 seconds in the Indian Astronomical Ephemeris, as the Swiss Ephemeris documentation prints it; the library of the provider gives it to within 0.2 arcsecond. A longitude is cut into a rashi, a nakshatra and a pada by hand in the tests, with the steps written out (0 degrees is Mesha and the first pada of Ashvini, 120 degrees is Simha and the first pada of Magha); the tithi, yoga and karana of two longitude pairs are worked by hand (a Moon at 14 degrees 43 minutes of Leo and a Sun at 28 degrees 13 minutes of Capricorn give tithi 17, karana 33 and yoga 6); the 27 yoga names and the order of the fixed karanas are those of Burgess's 1860 translation of the Surya-Siddhanta and of Sewell and Dikshit's Indian Calendar of 1896; the periods of a Vimshottari dasha are worked by hand from a Moon longitude, with the balance, under each year length of the pack (a Moon at 140.90938 degrees in the Lahiri zodiac is in Purva Phalguni, pada 3, and its first period is Venus with a balance of 8.6359 years). Every fixture that rests on the ephemeris (a chart, a sunrise, a day division) is computed on more than one path and is not a published value; the test says so.
- Divisional charts (milestone MM, §16): a block of this provider, off unless the person sets the boolean option `vargas` (a key the person has not set is not passed to the provider, §12.8; `null` clears it). It is a new key `vargas` of the payload, present only while the option is on and absent, not null, while it is off; it sits after `panchang` and before `library`, and before any other block key of this section. With the option off the payload, the Markdown, the provider version, the pack version, the pack hash and the cache key are byte-identical to what this section gave before, and `options` and `labels` carry nothing of the block; the option, the two ids below and the hash of the pack's `vargas.yaml` enter the cache key only while it is on. Further options: `varga_set` (the id of a set of the pack, by default the set the pack marks as default, `shodasavarga` in the built-in pack) and `varga_rules` (the id of a table of rules of the pack, by default the table marked as default, `bphs`); an id that the pack's file does not hold is `OPTION_INVALID`. The block is `{ status: 'ok', ... }` or `{ status: 'unavailable', reason }`, the reason being `not_in_pack` when the active pack of the adapter has no `vargas.yaml` (the file is optional, and a pack of the seven files of §12.8 stays valid); it never throws a code that fails the chart and never guesses. A varga is a division of each sign of 30 degrees into parts, each part giving a sign; the chart of a varga lists, for each of the nine grahas and for the Ascendant, the sign of the part that holds its sidereal longitude as the chart holds it (the ayanamsa and node options of this section apply). The pack names sets of varga numbers (built in: `shodasavarga` of 16, `dashavarga` of 10, `saptavarga` of 7 and `shadvarga` of 6); a set and a division have names, shown as names with no added sentence (P2), and nothing says what a division or a placement means.
- Divisional rules (milestone MM): the pack declares each varga as data in a closed vocabulary, and the code only chooses among the rules it has (§12.8). A natal sign is classed by `by`: `all` (one class), `parity` (odd or even, Aries being 1), `modality` (movable, fixed or dual), `element` (fire, earth, air or water) or `sign` (a list of twelve values in the order of the signs). A rule of equal parts has `parts` (1 to 60), `step` (1 to 11) and exactly one start, chosen by the class of the natal sign: `start_from_natal`, the number of the sign counted from the natal sign (1 is the natal sign itself), or `start_sign`, a fixed sign (1 is Aries) whatever the natal sign; the part k, counted from 0, gives the sign `start + k x step` modulo 12. A rule of ranges lists, for each class, ranges with a `to` in degrees and a sign, following one another from 0 to 30. The part of a longitude is `floor(degree in the sign x parts / 30)` on the unrounded longitude; a longitude on the boundary of two parts belongs to the later part, as for the nakshatra and the pada of this section, and in a rule of ranges a range holds its lower end and not its upper end. The built-in table `bphs` holds one rule for each of D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D27, D30, D40, D45 and D60; the built-in tables `d60-from-aries` (the sixty parts counted from Aries) and `d2-parivritti` (a half-sign table) each hold the one rule they change, and a table that is not the default takes every other varga from the default table. No rule refers to another rule and none holds an expression.
- Divisional payload (milestone MM): while it is `ok`, `vargas` holds `set` and `rules` (the ids used), `lagna` (`{ status: 'ok' }`, or `{ status: 'unavailable', reason }` with `location_required` or `place_withheld`, as the Ascendant of this section) and `rows`, one for each varga of the set in the set's order, each with `varga` (the number), `lagna` (the sign key, or `null` when the Ascendant column is unavailable) and `grahas` (the sign key of each of Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu and Ketu, in that order). Every sign key is a pack key of the rashi. While the block is on, `options` carries `vargas`, `varga_set` and `varga_rules` as resolved, and `labels` gains `vargas` (the name of each division of the set).
- Divisional renderer (milestone MM): while the block is on, the Markdown gains one section `vargas` after `panchang` and ahead of the footer: one table with a row for each varga of the set (its number and its name) and a cell for the Ascendant and for each of the nine grahas, each cell one sign name and nothing else, so that the redactor does not read a run of digits as a telephone number (§10.5); a block that is `unavailable` shows its reason. The section is the prompt variable `{{vedic.vargas}}`, which, as the extra blocks of §12.4, is missing with the reason `block_off` while the option is off.
- Egress of the divisional charts (§10.5): the block lives inside the Vedic payload and adds no site; it passes the chart gate with the chart and leaves only through it. The nine grahas read no place. The Ascendant column is place-derived and passes the place gate also: without a place it is `unavailable` with `location_required`, and with the place withheld with `place_withheld`; then `lagna` is `null` in every row, nothing is computed from the place and no column is replaced by a reading that needs no place.
- Divisional-chart fixtures (milestone MM): the Shashtiamsa of Venus at 13 degrees 25 minutes of Capricorn is Pisces when the sixty parts are counted from the natal sign, as the worked note of the Santhanam edition of the Brihat Parashara Hora Shastra counts them. The Shashtiamsa of 26 degrees 31 minutes 54 seconds of Gemini is Scorpio, and the signs of the twelve natal signs at 0.25, 12.75 and 29.75 degrees follow the same count, as the tests of a published library transcribe the table of the Sharma edition (the book was not read). The rule of each division is worked by hand in the tests with the steps written out, the Navamsa first (a movable sign starts at itself, a fixed sign at the ninth sign from it, a dual sign at the fifth); the Chaturthamsa, the Dwadashamsa and the Saptamsa are checked against the signs that the notes of the Santhanam edition print, and the Trimshamsa against its printed table. No published sidereal longitude with its Navamsa sign was found; every fixture that rests on the ephemeris is computed on more than one path and is not a published value, and the test says so.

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
- Payload (keys in this order): `kua` (`status`, `year`, `year_boundary`, `raw`, `number`, `converted`, `trigram`, `group` and `mansions`, eight rows of a name id and a direction in the order N, NE, E, SE, S, SW, W, NW), `flying_stars` (`status`, `facing` with `degrees`, `mountain`, `palace` and `reading`, which is always `compass`, `sitting` with `mountain` and `palace`, `period` with `number` and `source` (`typed` or `date`), `mountain_plate` and `water_plate` each with `centre` and `direction`, and `palaces`, nine rows of `palace`, `base`, `mountain` and `water` in the order SE, S, SW, E, centre, W, NE, N, NW), `annual` (`status`, `target`, `year`, `centre_star`, `palaces` (nine rows of `palace` and `star`), `star_5_palace`, `tai_sui` with `branch`, `mountain` and `palace`, `three_killings` (three rows of `id`, `branch`, `mountain` and `palace`) and, for a date, `month` with `index`, `branch`, `centre_star` and `palaces`), then `library` (the version of the calendar library), `options` and `pack` (`{ id@version, hash, school }`), and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). The exception is `mountain`: when the payload uses any mountain, that is when `flying_stars` or `annual` is computed, it MUST hold the names of all 24 mountains in the order of the circle from North, 子 first, and not only of the ones the payload uses, so that a stored payload can name every place of the compass ring without the pack; when neither block is computed it is empty. The position of a key in it, counted from 1, is the number of the mountain: it spans from (number - 1) x 15 - 7.5 degrees up to, and not including, number x 15 - 7.5 degrees, taken modulo 360, and a pack whose mountains are in any other order is refused when it is loaded. The list depends on the pack and the school and not on the chart. A block that cannot be computed is `{ status: 'unavailable', reason }` with the reason of its code, or `target_required` for `annual` when no target is typed. Every id is a pack key.
- Renderer: Markdown with one section for each of `kua`, `flying_stars` and `annual`, each palace and each number in its own table cell and no run of numbers (a row of digits with spaces, or two numbers joined by a hyphen, is read as a telephone number by the redactor, §10.5), ending with the 12.1 footer, `Computed by feng-shui v1. This is a calculation, not an interpretation.` The facing line says that it is a compass reading with no correction for magnetic declination. The sections are also prompt variables, `{{feng_shui.kua}}`, `{{feng_shui.flying_stars}}`, `{{feng_shui.annual}}` and `{{feng_shui.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Egress (§10.5): every part is birth data or derived from a property fact that the person typed, so it leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. No place is read, so the place gate has nothing to withhold here. The property fact itself is not part of the bundle's entity block or of the MCP entity reads.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`, `TARGET_REQUIRED` and two new codes, `FACING_REQUIRED` (a property with no facing) and `PERIOD_REQUIRED` (a facing and no period). A chart that cannot be computed is a typed state, never a guess.
- **Feng Shui fixtures.** Worked values of the Kua number that pages publish test the formula (a man born in 1981 has 1 and a man born in 2000 has 9; a woman born in 1973 has 6; in 2005 a boy has 4 and a girl has 2). Three Flying Star charts equal to charts published in the Wikibooks book Feng Shui / Flying Star Feng Shui are recomputed by the tests with the steps written out (period 9 with a facing of 75 degrees; period 9 with a facing of 180 degrees, whose mountain plate has the star 5 in the centre; period 8 with a facing of 45 degrees); the comparison with the 216 charts of that book was made once and is recorded in the status file, and no chart of it is copied. In the calendar library the 立春 of 2024 is 2024-02-04 16:27:07 on a UTC+8 clock, and the instant at which the Sun's longitude is 315 degrees is 16:26:49, so a test uses no instant nearer than a minute to a 立春. Every other fixture is computed on more than one path and is not a published value; the test says so.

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

### 12.17 KP provider (`kp`, v1)

- Output: the lords of the points of an entity's birth chart in the system of K. S. Krishnamurti (KP). For nine bodies (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu and Ketu) and, when a place gives them, for the twelve house cusps: the longitude in the sidereal zodiac, the sign (the rashi of 30 degrees) with the degree in it, the nakshatra, and four lords found in the pack's table of 249 parts: the lord of the sign, the lord of the nakshatra (the star lord), the lord of the part of the nakshatra (the sub lord) and the lord of the part of that part (the sub-sub lord). Names and numbers only: nothing says what a lord, a cusp or a body means for a person (P2). Not built: ruling planets, the significators of a house or a body, any rule for an event, horary and its numbers, and a dasha (the Vedic provider has it, §12.13).
- Switch and applicability: off until switched on, `charts.kp.enabled` (§5.13, §12.8); while it is off the provider is not computed, shown, bundled, exported or returned over MCP. It applies to entities only. `requires: ['birth']`; the time of day is needed: a person with no birth gets `BIRTH_REQUIRED`, a birth with no known time (a date only, or unknown) gets `BIRTH_TIME_UNKNOWN`, and an `approximate` time is computed and flagged, as in §12.4. No gender is read. The place is optional: without one the nine bodies still have their lords, and the cusps are `{ status: 'unavailable', reason }` with `location_required` or `place_withheld` (§10.5), and say why, as the houses of §12.4 do. The sidereal zodiac, the lunar nodes and the houses need the Swiss backend: on the astronomy-engine fallback the whole chart is `EPHEMERIS_UNAVAILABLE`, never a chart without Rahu and Ketu.
- Input: the instant `birth.datetime` and, for the cusps, `birth.location`; no as-of instant is read. Supported dates: the years 1000 to 3000 for the birth, else `DATE_OUT_OF_RANGE`.
- Options (recorded in the snapshot, chosen in Settings, §12.8): `node` (`true`, the default, or `mean`), `sub_sub` (`true`, the default, or `false`, which leaves the sub-sub lord `null`) and `school`; any other value is `OPTION_INVALID`. The ayanamsa and the house system are not options: the ayanamsa is the Krishnamurti ayanamsa of the Swiss Ephemeris (`SE_SIDM_KRISHNAMURTI`), recorded in `options` with its value in degrees at the birth instant, and the houses are Placidus.
- Positions: a sidereal longitude is the ecliptic longitude of date minus that ayanamsa at the instant, as §12.4 computes it. Rahu is the chosen lunar node and Ketu is Rahu plus 180 degrees. The cusps are the Placidus cusps of the place in the same sidereal zodiac, cusp 1 first; inside the polar circle, where Placidus is undefined, the backend gives Porphyry cusps and the payload says so (`used` and `fallback`), as §12.4 does for the houses of the Western chart.
- The table: the pack's 249 parts of the zodiac, in order from 0 degrees, each with its first and last position (a number of arcseconds, 1,296,000 round the circle), its nakshatra and its sub lord. It is the 27 nakshatras of 13 degrees 20 minutes cut each into nine sub parts, which follow the ring of the nine lords from the lord of the nakshatra, each part having the share of the nakshatra that the lord's years have of the 120 years of the Vimshottari proportions (§12.13); a sign boundary that falls inside a sub part cuts it in two, six times, which makes 243 and 6, 249 parts. The star lord is the lord at the nakshatra's place in the ring and the lord of a sign is the classical one, both from the pack.
- Lookup: the longitude is turned into thirds of an arcsecond (the longitude times 10,800), rounded to a millionth of a third and taken modulo the circle, and belongs to the part whose first position is not above it and whose last position is above it: a longitude on a boundary belongs to the later part. The sub-sub lord divides the whole sub part, not the piece of it that a sign boundary leaves, into nine parts in the ring from the sub lord, each part having the share of its lord's years of the 120; in thirds of an arcsecond every sub-sub boundary is a whole number, so the rounding changes no lord.
- Schools: `default` only, which names the table of 249 parts. A school names the table it changes (§12.8); a value the person set wins over the school.
- Payload (keys in this order): `planets` (nine rows, each `body`, `longitude`, `rashi`, `degree`, `nakshatra`, `sign_lord`, `star_lord`, `sub_lord` and `sub_sub_lord` or `null`), `cusps` (`status`, `system`, `used`, `fallback` and `rows`, twelve rows each with a `cusp` number from 1 and the same fields as a planet but `body`, or `{ status: 'unavailable', reason }`), `library` (the versions of the libraries used: the ephemeris backend), `options` (with the ayanamsa in degrees at the birth instant), `pack` (`{ id@version, hash, school }`), `approximate_time`, `table` and last `labels` (the names, by pack key, that the payload uses, from the pack, so that a stored payload renders in every locale without the pack; a label is a name and never a meaning). `table` MUST be there: it is the table of the school that was used and the ring that the table divides, so that a stored payload can draw the whole zodiac, and not only the parts that hold a point, without the pack. Its keys are, in this order: `lords`, the lords of the ring in the pack's order (nine in the built-in pack), each `{ id, years }`; `first_star_lord`, the position in that ring, counted from 0, of the lord of the first nakshatra; and `parts`, the parts of the table in order from 0 degrees (249 in the built-in pack), each `[to, sub]`, where `to` is the position at which the part ends, in arcseconds (1,296,000 round the circle), and `sub` is the pack key of its sub lord. The first part starts at 0 and every other part starts where the one before it ends, so the last `to` is 1,296,000. A part lies inside one nakshatra and one sign (the loader refuses a table in which a part crosses either), so the number of its nakshatra is floor(start / 48,000) + 1, the number of its sign, counted from 0, is floor(start / 108,000), and its star lord is the lord at position (`first_star_lord` + the number of its nakshatra - 1) modulo the number of lords. `table` holds no `whole`: the sub-sub lord of a point is in its own row. It depends on the pack and the school and not on the chart. Two lists of `labels` are exceptions to "the names that the payload uses", so that every part can be named: `nakshatra` MUST hold the names of all 27 nakshatras in the order of the circle from 0 degrees, and `lord` MUST hold the names of all the lords of the ring in the order of the ring; the position of a key in either, counted from 1, is the number of the nakshatra or the place of the lord in the ring. Every id is a pack key. The payload carries no row number, no house of a planet and no retrograde flag.
- Renderer: Markdown with one section for each of `planets` and `cusps`, each value in its own table cell (a run of numbers with spaces between them is read as a telephone number by the redactor, §10.5; the arcseconds of the pack are never rendered), ending with the 12.1 footer, `Computed by kp v1. This is a calculation, not an interpretation.` The sections are also prompt variables, `{{kp.planets}}`, `{{kp.cusps}}` and `{{kp.footer}}`; as for the other chart variables, one is missing, with the reason shown, when the chart gate refuses.
- Egress (§10.5): the longitudes give the instant of birth to within minutes, so **every part is birth data** and leaves only through the chart gate: profile `none`, or `pseudonymize` with `keep_birth_data` on and `coarsen_dates` not `month`; never under `strip`. That holds at every site: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. The cusps depend on the birth place and also pass the place gate (profile `none`, or `keep_locations` on); without it they are `{ status: 'unavailable', reason: 'place_withheld' }`, nothing is computed from the place and no part is replaced by a reading that needs no place. A stored snapshot is read through the same gates.
- Errors (§12.8): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` and `EPHEMERIS_UNAVAILABLE`; no new code. A chart that cannot be computed is a typed state, never a guess.
- **KP fixtures.** No published table of a chart with its lords was found. The table is derived from the proportions and re-derived row by row in the tests (249 rows, 1,296,000 arcseconds, six cuts at 30, 90, 150, 210, 270 and 330 degrees, the sub-sub boundaries whole in thirds of an arcsecond); the lookup is worked by hand at boundaries (exactly 3 degrees is the Sun sub part of Ashvini, exactly 30 degrees is the second piece of the Rahu sub part of Krittika with the sub-sub lord Saturn, exactly 14 degrees is the Mars part of the Venus sub part of Bharani). The Krishnamurti ayanamsa is the library's own mode and its values are computed, not published. The chart of 1990-01-15 06:30 UT at 26.7922 N, 82.1998 E (nine bodies and twelve cusps) is computed on more than one path and is not a published value, and the lords of 32 rows printed by an open-source program for two charts equal ours and are recorded once in the status file, not run in the tests; the tests say so.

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
- Sharing: a diagram pack is not shared when its `export_policy.share_pack` is false or when any of its credits has `use: personal`. The plain-file mirror MUST NOT copy the files of a pack that is not shared, and MUST leave a stub in their place that lists its id, its version and its credits (§14.3). The backup keeps every installed pack (§14.2), so a pack that was imported for personal use is kept in the backup and is not handed on in a mirror.
- The importer's responsibility: the importer is responsible for having the right to use and store a pack. The project ships the engine, the format, the authors' guide and neutral example packs of its own geometry, and no third-party art or third-party arrangement of a figure as a diagram pack; it fetches no pack from any address. The program's licence does not change a pack's licence, nor the reverse, and the credits of a pack say what it may be used for. This is a reading and not legal advice (§14.9, `docs/LICENSING.md`).

---

## 13. Professional features (v2; v1 keeps the data-model hooks)

- **Client** = Entity with `is_client: true` plus `client: { contact (encrypted at rest), preferred_language, intake_notes, referral_source }` and a consent history (`consent_records[] { version, text_hash, accepted_at, channel }`).
- **Session** = Reading with `kind: session` and `session: { duration_min, mode: in_person | online | email | recorded, fee, currency, booking_ref, client_visible_summary }`. `context_notes` stay private; `client_visible_summary` and selected interpretation sections feed the report.
- **Report**: Handlebars template → HTML → PDF (headless Chromium in the container, or browser print CSS as fallback). Contains the spread diagram (SVG), card names (images only when the deck's `export_policy.images_in_report` is true — add this field, default true for built-ins, false for imported commercial decks), chosen interpretation text, follow-up plan, and the disclaimer block. Stored as an Attachment with the template version.
- **Consent flow**: before any bundle/MCP export that includes a client, the consent text (versioned, editable) must be accepted and recorded; the minimum redaction profile defaults to `pseudonymize`.
- **Retention**: per-client policy (`purge_after_months`); a monthly job lists clients due for purge; purge requires confirmation; tombstones and AuditEvents remain.
- **Subject access**: one-click export of everything about a client (zip of YAML + Markdown + attachments) and one-click deletion.
- **Audit per client**: every export record and MCP access involving the client.
- **Disclaimers library**: editable texts (entertainment/reflection framing; no medical, legal or financial advice; adults only) appended to reports; the owner MUST review wording for their jurisdiction. In Malaysia the Personal Data Protection Act 2010 governs personal data processed in commercial transactions (consent, purpose limitation, retention, security); GDPR applies if clients are in the EU/EEA. This is a prompt to seek proper advice, not legal advice.
- **Integrations**: ICS feed of sessions and check-ins; booking and payment stay outside the app (link fields only); outbound webhooks later.

---

## 14. Architecture

### 14.1 Recommended stack

One language end to end: **TypeScript**, because iztro, the MCP SDK and the calendar libraries are JavaScript and because the bundle renderer, orientation logic and pack validator should run identically in the browser (previews, offline) and on the server.

| Concern | Recommendation | Acceptable alternative |
|---|---|---|
| Runtime | Node.js 22 LTS | Bun |
| Monorepo | pnpm workspaces (+ Turborepo if build times warrant) | npm workspaces |
| API server | Hono (`@hono/node-server`), Zod validation, OpenAPI via `@hono/zod-openapi` | Fastify |
| Database | SQLite (`better-sqlite3` or `libsql`), Drizzle ORM with migrations, FTS5 virtual tables | PostgreSQL behind the same Drizzle schema if multi-user is prioritised. Optional PostgreSQL is milestone M11, planned (parked on 2026-11-05, planned again on 2026-11-06); SQLite stays the default, and a safe, maintained migration path from SQLite to PostgreSQL is a standing requirement (owner, 2026-11-06) |
| Frontend | SvelteKit (adapter-static) as a PWA; Tailwind; SVG for spread layouts and the rotation dial | React + Vite |
| i18n | ICU MessageFormat via `paraglide-js` or `typesafe-i18n`; content locale chain separate from UI locale | — |
| Validation / schemas | Zod as source of truth in `packages/core`; JSON Schema generated to `schemas/` | — |
| YAML | `yaml` (eemeli) | — |
| MCP | `@modelcontextprotocol/sdk` (TypeScript), Streamable HTTP; stdio wrapper for local clients | — |
| OAuth 2.1 | Embedded authorization server (PKCE, DCR per RFC 7591, token rotation) using the SDK's auth helpers; `jose` for JWTs | External IdP (Authentik/Keycloak) when multi-user |
| Images | `sharp` for re-encoding (WebP), metadata stripping, thumbnails, atlas slicing | — |
| PDF | Print CSS first; optional headless Chromium (Playwright) sidecar for server-side PDF | — |
| CLI | `citty` or `commander` | — |
| Logging / health | `pino`; `/healthz`, `/readyz`; Prometheus `/metrics`; OpenTelemetry optional | — |
| Packaging | Multi-stage Dockerfile (distroless or alpine), `docker-compose.yml` with Caddy for TLS; Helm chart later. Hosting target (owner, 2026-11-05): any container platform. One container, exactly one instance at a time, with a local persistent `/data` volume (never a network file system, because SQLite WAL needs real locks); `deploy/` has Compose with Caddy and Kubernetes manifests, and `docs/DEPLOY.md` states the image contract and recipes | — |
| Remote access for MCP | Public HTTPS behind Caddy, or Cloudflare Tunnel / Tailscale Funnel (hosted MCP clients need a reachable HTTPS URL with OAuth) | — |

Divination libraries (verify licences at install; record in `ATTRIBUTION.md`):

| Need | Library | Notes |
|---|---|---|
| 农历, 干支, 节气, 八字 pillars | `lunar-javascript` (6tail) or `lunar-typescript` | MIT. Runs in browser. |
| Moon phase, planetary longitudes | `astronomy-engine` | MIT, pure TS, browser-safe. No houses. |
| Houses / full natal charts | Swiss Ephemeris bindings: `sweph` (Swiss Ephemeris 2.10.x, native prebuilt binaries) | Dual licence (AGPL or commercial); used under the AGPL option, which the owner allowed with §17 Q13 (the project is AGPL-3.0). Isolated behind an ephemeris interface in the core; if it cannot load, `astronomy-engine` takes over visibly (§12.4). Never pin a release before 2.10.1 (GPL-2.0, not compatible). |
| 紫微斗数 排盘 | `iztro` | MIT. Browser-safe. |

### 14.2 Storage

SQLite tables (one database file under `SESHATLAS_DATA_DIR/db.sqlite`):

`users` (single row in v1), `settings`, `readings`, `placements`, `casts` (or JSON column on readings), `revisions`, `interpretations`, `predictions`, `followups`, `entities`, `entity_stories`, `entity_links`, `attachments`, `context_snapshots`, `packs` (installed packs: id, version, kind, source, checksum, enabled, manifest JSON), `pack_overlays` (resolved personal overlay state), `tags`, `reading_tags`, `entity_tags`, `export_records`, `audit_events`, `oauth_clients`, `oauth_grants`, `oauth_tokens`, `saved_filters`. Added while building: `user_annotations` (personal annotations, §6.4), `user_prompts` (the personal prompt pack, §10.3), `permission_requests` and `client_scope_usage` (step-up permission requests and per-scope use, §11.1). The `settings` row also carries the MCP switch (`mcp_enabled`, default off); the chart choices (`charts`), the active method pack per adapter (`method_packs`), the active guide pack per scope (`guide_packs`) and the redaction options are groups of the settings document (§5.13), and `beginner_mode` and `help_asked_at` are fields of it. `readings.method_pack` records the pack a reading was saved with (§5.3) and `export_records.chart_ref` marks the copy of a chart (§5.13).

- Flexible payloads (`cast`, `structured`, `snapshot.payload`, `correspondences`) are JSON columns with generated columns for indexed fields.
- FTS5 tables: `readings_fts(question, context_notes)`, `interpretations_fts(body)`, `entities_fts(name, aliases, summary, stories)`, `cards_fts(names in all locales, keywords)`; tokenizer `trigram` (CJK-safe) with `unicode61` fallback.
- Attachments are content-addressed on disk: `SESHATLAS_DATA_DIR/attachments/<sha256[0:2]>/<sha256>.<ext>` plus `thumbs/`.
- Installed packs live unpacked under `SESHATLAS_DATA_DIR/packs/<kind>/<id>@<version>/`; the database stores the manifest and checksum.
- Backups: `seshatctl backup` writes `VACUUM INTO` snapshot + attachments + packs as a tarball (every installed pack, whatever its `export_policy`: a restore needs them); nightly by default; mirror export (§14.3) nightly as well. Optional encryption with `age`; Settings shows whether backups are encrypted, and does not nag when they are not.

### 14.3 Plain-file mirror

Layout (`seshatctl export mirror <dir>`):

```text
mirror/
  index.yaml                               # schema version, counts, exported_at, tombstones[]
  settings.yaml                            # settings, tags, personal overlays, personal prompts, personal annotations
  records.yaml                             # export records and audit events not tied to a reading
  journal/
    2026/
      2026-10-31-1748-horseshoe-project-lighthouse.md
  entities/
    alex-tan.md                            # YAML front matter (schema seshatlas/entity/v1) + stories as sections
  packs/
    decks/<id>@<version>/...
    overlays/<id>@<version>/overlay.yaml
    spreads/<id>@<version>/spread.yaml
    prompts/<id>@<version>/prompts.yaml
    methods/<id>@<version>/...
    guides/<id>@<version>/...
  cases/
    2026-11-06-alex-tan-birth-time.md      # one rectification case: YAML front matter + the person's answers
  attachments/<sha256[0:2]>/<sha256>.<ext>
```

Reading files use YAML front matter with the storage form of the reading (Appendix A.7) and a Markdown body with fixed section headings; interpretations and follow-ups are delimited by HTML comment markers carrying their ids so the importer can round-trip them. Interpretation markers also carry `channel` and `status`, so a rebuilt database keeps pending and rejected items. A reading saved with a method pack carries `method_pack` in its front matter (Appendix A.7). The personal annotations (`personal_annotations`; deleted rows are kept so that an undo survives a restore), the personal prompt pack (`personal_prompts`) and the chart settings travel in `settings.yaml`. On import, a chart snapshot carried in an entity file is kept only if it equals a recomputation, because a carried chart is a claim and not a calculation. Rectification cases (milestone MRE, §16) live in `cases/`, one file per case: YAML front matter (case id, optional person link, settings, engine and pack versions, the chosen window) and the person's answers as a fenced YAML list in the body. The answers are the only stored truth, so candidate windows are never written and are recomputed on import; the file round-trips like the others. Entity references are Obsidian-style wikilinks (`[[entities/alex-tan]]`) in addition to ids in front matter. The mirror is one-way (database → files) by default; `seshatctl import mirror` rebuilds a database from a mirror; two-way editing of Markdown bodies is a later milestone (`--prefer-files`). Appendix C has a full example.

**Packs that are not shared.** The mirror MUST leave out the files of a pack that is not shared: a deck whose `export_policy.share_pack` is false, and a diagram pack (§12.18) whose `export_policy.share_pack` is false or any of whose credits has `use: personal`. A pack of any other kind is copied as before. In place of its files the pack's folder under `packs/` holds one file, `NOT-SHARED.yaml`, with the pack's `ref` (`<id>@<version>`), its kind, the reason (`share_pack` when the policy says false, else `personal_use`) and its credits: for a diagram pack its `credits` (`what`, `licence`, `author`, `source`, `attribution` and `use`), for a deck the `license`, `publisher` and `authors` of its manifest, and nothing else of the pack. The pack keeps its entry in `index.yaml`, which counts it in `counts.packs`, with `shared: false` added; an entry without that key is shared. `seshatctl import mirror` MUST read such an entry, install nothing for it and name the packs that it did not install, so a mirror that holds a stub does not rebuild that pack. The backup (§14.2) carries every installed pack, whatever its `export_policy`, and is the copy to restore from.

### 14.4 Security

- Single-user v1: passphrase login (argon2id), HttpOnly/SameSite=Lax session cookie, CSRF tokens on state-changing forms; passkeys later.
- Secrets only via environment or mounted files; OAuth client secrets and refresh tokens hashed at rest.
- Field-level encryption (AES-256-GCM, key from `SESHATLAS_FIELD_KEY`) for client contact details and consent texts; whole-database encryption is left to disk encryption (SQLCipher is an optional build flag).
- Strict CSP, no third-party CDNs, same-origin images; uploads re-encoded with `sharp` (never served as uploaded); size limits.
- MCP: off until the owner switches it on (§11.1), short-lived tokens, scope enforcement server-side, redaction enforced server-side regardless of client claims, audit of every call, per-client rate limits, DCR approval step.
- "No randomness" guard in CI (§15).

### 14.5 i18n

UI locales: `en`, `zh-CN` and `zh-TW` (Traditional characters, Taiwan usage; selectable since M6, added at the owner's request instead of a Simplified rendering of the classical I Ching text, which stays as the pack gives it); prepared: `ms`, `ja`. The browser's language picks `zh-TW` for `zh-TW`, `zh-HK`, `zh-MO` and `zh-Hant*`, and `zh-CN` for other Chinese. A pack's Simplified text is converted to Traditional characters for display in `zh-TW` and is never stored; a pack's own `zh-TW` text wins. Content locale: since the owner's decision of 2026-11-01 (ADR-0020), card names and meanings follow the interface language, then English, then the first language in the deck's locale list, and the person can pick a card language separately; the stored chain `zh-CN, zh-TW, en` of the proposal in §17 Q3 remains a setting but is no longer read. Sorting via `Intl.Collator`; dates via `Intl.DateTimeFormat` in the reading's `tz`, never the browser's.

### 14.6 Performance targets

10 000 readings, 100 000 placements, 200 installed decks: search p95 < 200 ms; bundle generation < 300 ms; first load < 2 s on a mid-range phone; PWA caches the last 90 days of readings for offline reading (offline writes are a later milestone).

### 14.7 Repository layout

```text
.
├── apps/
│   ├── web/                     # SvelteKit PWA
│   └── server/                  # Hono API + MCP endpoint + serves the web build
├── packages/
│   ├── core/                    # domain types, Zod schemas, pack loader/validator, orientation,
│   │                            # meaning resolution, bundle renderer, adapters, providers, redaction
│   ├── packs/                   # built-in packs (generated + hand-written)
│   ├── mcp/                     # tools, resources, prompts, skill, stdio wrapper
│   └── cli/                     # seshatctl
├── schemas/                     # generated JSON Schemas (published contract)
├── scripts/generate-packs/      # pack generators (§7.10)
├── skills/seshatlas/            # SKILL.md
├── fixtures/                    # test packs, readings, bundles (snapshot tests)
├── deploy/                      # Dockerfile, docker-compose.yml, Caddyfile, kubernetes/ (kustomize), helm/ (later)
├── LICENSE                      # AGPL-3.0 (§14.9)
└── docs/
    ├── spec/                    # this document
    └── adr/
```

### 14.8 Configuration

| Variable | Default | Purpose |
|---|---|---|
| `SESHATLAS_DATA_DIR` | `/data` | Database, attachments, packs, backups |
| `SESHATLAS_PUBLIC_URL` | — | External HTTPS URL (OAuth issuer, MCP endpoint) |
| `SESHATLAS_SESSION_SECRET` | — | Session signing |
| `SESHATLAS_FIELD_KEY` | — | Field-level encryption key (base64, 32 bytes) |
| `SESHATLAS_DEFAULT_TZ` | `Asia/Kuala_Lumpur` | Default time zone for new users |
| `SESHATLAS_LOCALE_CHAIN` | `zh-CN,zh-TW,en` | Default content locale chain |
| `SESHATLAS_UI_LOCALE` | `en` | Default UI locale |
| `SESHATLAS_PROVIDERS` | `lunar,moon` | Context providers enabled at save time. Only providers that apply to a reading are accepted (`western-astrology` may be added for a transit snapshot per reading); `ziwei` and `bazi` apply to entities and stop the boot if listed |
| `SESHATLAS_MCP_ENABLED` | unset (MCP off) | Operator override for `/mcp` and the OAuth endpoints. Unset (or empty): the owner's switch in Settings decides, and it is off until the owner turns it on (owner decision, 2026-11-04; this replaces the earlier default `true`). `true` or `false` forces MCP on or off and locks the switch |
| `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT` | `true` | Loopback OAuth redirect URIs match on any port (RFC 8252 §7.3, §11.1); `false` matches the registered port exactly |
| `SESHATLAS_SOURCE_URL` | — | https URL where the source of the version you run can be downloaded; shown on the About page (§14.9) |
| `SESHATLAS_LOG_LEVEL` | `info` | |

### 14.9 Licence and source offer

Owner decision (2026-11-05, completed 2026-11-06): the project is **AGPL-3.0 or later**, that is, either version 3 of the GNU Affero General Public License or any later version. The SPDX identifier used everywhere is `AGPL-3.0-or-later` (it was written `AGPL-3.0-only` on 2026-11-05, until the owner said "or later"). The licence text is `LICENSE` at the repository root, unmodified from gnu.org, and `"license": "AGPL-3.0-or-later"` is in every `package.json`. The Swiss Ephemeris is used under its AGPL option (§12.4). Built-in pack data keeps its own SPDX identifier in its manifest (`CC0-1.0`, and `CC0-1.0 AND MIT` for the deck); an imported pack keeps whatever its manifest declares, and the importer answers for the right to use it (§6.9). Pack data is data: neither licence changes the other, and the journal belongs to the person.

AGPL section 13 asks a server that other people use over a network, if it runs a modified version, to offer them the source of that version. The app supports this for every server, modified or not:

- `SESHATLAS_SOURCE_URL` (§14.8) is the https address of the source of the version that is running (a fork, a tag or a release archive). It is checked at boot (https only, no user name or password) and kept in canonical form.
- The About page shows a "Source code" link to it. With no value it says plainly that the person running this server has not published a link and owes one to its users. The project does not invent a repository address.
- `GET /LICENSE` serves the licence text, and `GET /api/about` (public) reports the licence, the source link, the version, the commit when the build knows it, and the credits (the Swiss Ephemeris, © Astrodienst AG). The image carries the licence in `/app/LICENSE`, the OCI label `org.opencontainers.image.licenses=AGPL-3.0-or-later` and `THIRD-PARTY-NOTICES.txt` for the bundled libraries.
- Before adding a production dependency, check its licence against the AGPL-3.0: GPL-2.0-only, SSPL, BUSL, "non-commercial" or "no derivatives" terms and proprietary code are incompatible. `docs/ATTRIBUTION-deps.md` keeps the inventory.

This is a summary for the implementing agent, not legal advice; `docs/LICENSING.md` has the longer text.

---

## 15. Testing and acceptance criteria

**Unit (packages/core)**
- Orientation derivation: `from` inclusive, `to` exclusive; wrap-around band `[345, 15)` contains `0`, `359.9`, `345` and not `15`; `binary` snapping; `reversible: false`; per-card model override; `continuous` keys.
- Meaning resolution: layer order, locale fallback chain, every overlay merge rule in §6.4, provenance tags.
- Trailer parsing: fenced, unfenced, multiple JSON blocks (last wins), malformed (interpretation still saves), `cards_referenced` cross-check flags.
- Horizon grammar: `"2-3 weeks"`, `"by end of month"`, `"within a year"`, `"next quarter"`, unparsable → open.
- Redaction: CJK substring replacement, Latin word boundaries and case (case-insensitive, except aliases of two or three capitals such as `AT`; a primary name in capitals is still redacted in every spelling), people the reading does not link, email/phone regexes, coarsening, profile resolution (max of defaults, client, consent).
- Lunar fixtures (§12.2), I Ching fixtures (§7.10), grid spread generation and house numbers, variable-length line positions, token estimate.
- Statistics: recurring-card heuristic against a hand-computed example.
- Charts (§12.4–12.8): the same input gives the same bytes; 八字 pillars and the 紫微 palaces against an independent oracle written in the test; Western longitudes against JPL Horizons and houses against published charts and an independent Placidus; the built-in chart-data packs change nothing when applied; the chart privacy gate (§10.5) over every profile and option for the bundle, the variables, the copy and MCP.

**Packs**
- Every built-in pack and the §7 examples validate with zero errors; negative fixtures (overlapping bands, missing `upright`, duplicate card keys, bad canonical key, 77-card `tarot-78` deck, spread with duplicate position keys) fail with specific error codes. Guide packs (§6.10) add negative fixtures for an HTML tag in a body, a source URL that is not https, an unresolved `see` or `target`, a `disputed` entry without a source that reports the dispute, a `reviewed` item without a name and text over its limit, and fixtures for the P2 lint; every built-in guide validates with zero warnings.

**Contract**
- OpenAPI schema tests for the REST API.
- MCP: run the official MCP Inspector in CI — tool list and schemas valid, `get_reading` → `get_context_bundle` → `add_interpretation` round trip, scope rejection, redaction applied for a `pseudonymize` client, ExportRecord written.

**Human presence (P10)**
- An MCP `add_interpretation` call creates an interpretation with status `pending`, and no Prediction or check-in exists for it until acceptance.
- A rejected interpretation never appears in any bundle, statistic, reading view or open-loop list.
- A token with `interpretations:write` cannot change the status of a pending item.
- A review of the write paths (placements, casts, interpretations, follow-ups) confirms that each takes a human action or an accepted item as its origin. Record the review in `docs/adr/`.

**Snapshot**
- Bundles (Markdown and JSON) for fixture readings are byte-stable; a change in output requires updating the snapshot and bumping the bundle renderer version.

**End-to-end (Playwright)**
- Record an RWS horseshoe reading with a jumper and a photo → copy bundle → paste an interpretation with a trailer → prediction created → follow-up recorded → appears in statistics and on the entity page.
- Round-deck flow with the dial (banded), then change bands and verify re-derivation.
- Lenormand Grand Tableau entry via keypad; house facts shown.
- I Ching cast entry and derived hexagrams.
- Mirror: export → wipe → import → identical bundle hashes.

**Guards**
- CI lint rule failing on `Math.random`, `crypto.getRandomValues`, `randomInt`, `randomUUID` outside an allow-list (id generation, auth, salts), and an architecture test asserting no adapter or tool exports a symbol named `draw`, `shuffle`, `pick` or `random`.

---

## 16. Roadmap and milestone acceptance

| Milestone | Scope | Acceptance |
|---|---|---|
| **M0 Foundations** | Monorepo, `packages/core` schemas, pack loader/validator, orientation + meaning resolution, `seshatctl pack validate/import`, RWS pack generator, spreads from §7.9, CI | All §7 fixtures validate; unit tests in §15 for orientation/resolution pass; generated schemas published |
| **M1 Journal core** | Server + PWA: reading wizard, picker, binary and banded orientation, extras, photos, search/filters, daily draw, revisions, mirror export | E2E "record RWS horseshoe" passes; a 7-card reading can be entered in < 60 s by the owner; mirror round-trip passes |
| **M2 LLM loop** | Bundle renderer (all variants), default prompt pack, minimal composer (choose template + toggles), paste-back, trailer parsing, predictions, follow-ups, export records, redaction `none`/`pseudonymize` | Snapshot tests for bundles; paste-back E2E passes; export record visible |
| **M3 Entities and statistics** | Entities, mentions, stories, consent, entity pages, statistics dashboard, lunar + moon providers | Lunar fixtures pass; recurring-card heuristic verified; consent gate blocks export |
| **M4 MCP** | Streamable HTTP + OAuth 2.1 + DCR, stdio wrapper, tools/resources/prompts, skill file, audit, Pending queue (§8.6) | MCP Inspector tests pass and the §15 human-presence tests pass; verified manually with Claude Desktop/claude.ai and one of ChatGPT or Gemini CLI |
| **M5 Methods** (built) | Lenormand (grid, houses, adjacency), oracle, runes, playing cards, I Ching; full prompt composer UI | Method E2E tests pass; adapter facts appear in bundles |
| **M6 Charts** (built) | 紫微斗数 provider + prompt variables, Western astrology (planets/signs/aspects), 八字 | Provider snapshots deterministic; variables render in the owner's 紫微 template |
| **M6.1 Chart choices** (built) | Swiss Ephemeris (AGPL) houses and Western options; 紫微/八字 schools; YAML chart-data packs (§12.8); AGPL-3.0 (§14.9) | Houses and angles agree with published charts; the built-in chart-data packs change nothing when applied and a swapped table changes only what it lists; every chart egress passes the gate of §10.5 |
| **M7 Chart images** | Static and interactive SVG charts (紫微斗数, Western natal, 八字), exports as SVG/PNG/PDF, shown on person profiles, chart style packs | Deterministic SVG snapshots; exports respect the chart privacy gate; axe and keyboard tests pass; export recorded |
| **M8 Beginner mode** | A toggle, off by default and asked once at the end of first-run setup: small (i) buttons that open a short explanation of a term (a toggletip: click, tap, Enter or Space; no hover and no `title`), a glossary page that is always reachable, and a collapsed Background (history and sources, each entry with its certainty) on cards, decks, spreads and methods. Explanations of the app itself stay in the interface catalogs. Terms of a tradition and backstories are content of a new pack kind, the guide pack (§6.10, Appendix A.12 to A.14): several per scope, the person chooses, validated with a P2 lint; the built-in guides are written in `en` and `zh-CN` (`zh-TW` converted) by an agent from cited sources and shown as drafts until the owner signs off each tranche. Built in the slices M8.0 to M8.6 of its plan (`docs/ideas/m8-beginner-mode.md`): switch and (i); guide kind; app help; card-tradition glossaries; chart glossaries; backgrounds in two tranches | Toggle off shows no helper UI and makes no guide request; every (i) is keyboard-reachable, announces its text and keeps focus; at most 8 (i) per route at 1280 px; an invalid guide is refused with a code and the built-in guides validate with zero warnings; every background entry has a source and a certainty; guide text never enters a bundle, an export or an MCP response; no app-written interpretation (P2) |
| **M8.5 Learners' section** | A separate Learn section. A sandbox with fictional sample charts by default (a real person only as an explicit opt-in); sliders for date, time, time zone, latitude and longitude that redraw the Western wheel, with a ghost of the committed chart, aspect fades and a readout that marks what changed; a layered time stack for 紫微斗数 (大限, 小限, 流年, 流月, 流日, 流时) and 八字 (大运, 流年, 流月, 流日, 流时) with 四化 and pillar relations, plus optional finer layers 流分 and 流秒, off by default (an extension by analogy, labelled as not in common use, with a toggle and a granularity selector); the default scene time is now, and the scene follows the real clock live while the detail layers are on; every input optional, the granularity adapts to what is given; optional lesson files in M8's guide pack kind (mechanics only, several per area, the person chooses); saved scenes are not in v1; reuses the M7 renderers and the M8 hints; en, zh-CN, zh-TW. Plan: `docs/ideas/m8-5-learners-section.md` | Interpolated positions agree with the server (Swiss) within 0.001 degrees (bodies) and 0.002 (angles, cusps); deterministic SVG snapshots; every control has a numeric twin, keyboard and screen-reader support, reduced motion honoured; nothing is written to the record or sent out; no app-written interpretation (P2) |
| **MRE Reverse engineer** | Birth-time rectification. A saved, resumable case; every input optional and any combination accepted, even very little. Hard-fact narrowing first (date ranges, 时辰, a remembered time of day, sunrise and sunset from a given place, known pillars or chart facts, 起运 age, gender); soft life-event techniques second, as re-ranking only. The output is a ranked list of time windows with their support, never a single time and never a probability. Location is an input, never an output. An optional adaptive question bank (pack data of the `rectification` adapter, §6.6; several may be installed, the person chooses) with a review screen. It runs in a browser Web Worker where possible, else on the server, with a setting to disable server-side compute, and always shows a warning and a compute-time estimate first. Adopting a result into a person is an explicit act that records provenance and an optional reliability rating (§5.9). MRE can start after M6.1; its place in the order relative to M9 is for the owner to set (the plan, `docs/ideas/mre-reverse-engineer.md`, recommends after M8.5) | Golden synthetic cases: the true time always stays inside the candidate set, adding a true fact never enlarges it, and the order of answers does not change the result; a saved case reloads identically; the browser and server runners give identical candidate sets; no LLM egress except through the gate of §10.5 |
| **MM More methods** (planned, not built) | More chart systems on the entity page, each **off until switched on** in Settings and each a calculation with the 12.1 footer: the Mesoamerican calendars and the Hebrew date from the birth date, extra blocks and timing charts for the Western chart, Human Design facts, Vedic charts with KP, numerology and gematria from a spelling the person types, and Feng Shui. Nothing draws, picks or suggests, and no system produces a score, a verdict or advice. The plan is in `docs/ideas/more-methods.md` and the build contract in `docs/handoffs/mm-contracts.md` | Each new provider is off until switched on; every provider's output is a calculation with the 12.1 footer; nothing draws, picks or suggests; every egress passes the gates of 10.5; the golden fixtures of each slice pass |
| **M9 Professional** | Clients, sessions, reports, consent flow, retention, subject access, audit UI | Report PDF generated; subject export/delete E2E passes |
| **MU Multi-user** (planned, not built) | The owner prefers multi-user (§17 Q7) and decided on 2026-11-06 that it comes after M9. Local accounts invited by an admin, one private journal per person; plan and open questions in `docs/ideas/multi-user.md`. M9's tables and routes carry `user_id` scoping from the start (the data-model hooks of §13), so MU is added without a rewrite | To be set with the owner; the plan proposes a cross-user isolation test over every route before a second account can exist |
| **M10 Hardening** | Offline write queue, Helm chart, encrypted backups, photo recognition as suggestions, OAuth client ID metadata documents (CIMD) and DPoP sender-constrained tokens (§11.1) | Performance targets in §14.6 met |
| **M11 Optional PostgreSQL** (planned, not built) | Parked by the owner on 2026-11-05, planned again on 2026-11-06. SQLite stays the default. A safe migration pathway from SQLite to PostgreSQL is required and is maintained for the life of the project; design and portability rules in `docs/ideas/m11-postgres.md` | To be set with the owner; the plan's slices carry their own checks, and a CI guard keeps the migration pathway working |

Numbering: on 2026-11-06 the milestones after M6 were renumbered. The former M7 Professional is M9 and the former M8 Hardening is M10; M7, M8, M11 and MU are new, and multi-user moved out of hardening into MU. Later on 2026-11-06 the owner put MU after M9 (it had been recommended before M9), accepted all defaults of the M7 and M8 plans (neither is started) and planned M11 again (see its row). Also on 2026-11-06, M8.5 (learners' section) and MRE (reverse engineer) were added; neither is started. On 2026-11-24 MM (more methods) was added as a plan; nothing of it is built. The build slices of M8 are named M8.0 to M8.6 in its plan (`docs/ideas/m8-beginner-mode.md`); they are steps of the M8 milestone, not milestones, and the slice called M8.5 there (backgrounds, tranche 1) is not the Learners' section. Status on the same day: M0 to M6.1 are built (`docs/IMPLEMENTATION.md`); manual acceptance that needs the owner's own hardware or accounts (hosted LLM clients for M4, a real phone, a Linux host) is still to be done.

---

## 17. Open questions for the owner

The owner answered questions 1 to 7, 9, 12 and 13 on 2026-11-05; the answers are recorded below each question, whose text is kept. Questions 8, 10, 11 and 14 are still open: the owner will answer them later.

1. Repository, package and CLI names. The product is Seshatlas. This draft uses `seshatlas` for the repository and package, `seshatctl` for the CLI, `seshatlas/<kind>/v1` for schema namespaces and `SESHATLAS_` for environment variables. Confirm or replace. **Answer (2026-11-05): confirmed.**
2. Frontend framework: SvelteKit (recommended) or React. **Answer (2026-11-05): SvelteKit.**
3. UI locale and content locale chain defaults (proposal: UI `en`; content `zh-CN, zh-TW, en`). **Answer (2026-11-05): good.** (Since the owner's decision of 2026-11-01 the content language follows the interface language, §14.5.)
4. Position semantics of the 7-card horseshoe and the 6-card cross: confirm or replace the placeholders in §7.9; built-in or personal packs? **Answer (2026-11-05): confirmed, as built-in packs.**
5. Which LLM clients to validate first (Claude Desktop/claude.ai, ChatGPT custom connector, Gemini CLI). **Answer (2026-11-05): Claude first-class, then ChatGPT, then Gemini, then Grok.**
6. Hosting target and exposure: home server/NAS, VPS or Kubernetes; public HTTPS vs Tailscale-only (hosted MCP clients need a reachable HTTPS URL). **Answer (2026-11-05): any container platform** (§14.1, `docs/DEPLOY.md`).
7. Multi-user from day one? Default is single-user with `user_id` kept in the schema. **Answer (2026-11-05): yes, multi-user from day one is preferable.** (2026-11-06: scheduled after M9.) Planned as milestone MU (§16), not built yet; `docs/ideas/multi-user.md` has the plan.
8. 紫微斗数 options: algorithm/school, 子时 convention, year boundary (立春 vs 正月初一), output language for 排盘 text. **Open: the owner will answer later.** Meanwhile the common conventions are built as selectable schools with tables that YAML can replace (§12.5, §12.8).
9. Personal overlay editing inline on card pages (default yes) and mirror auto-export on save (default nightly only)? **Answer (2026-11-05): yes.** Both defaults stand: inline editing, and a nightly mirror only.
10. Strength/Justice numbering when importing non-RWS decks: ask per import (default) or assume RWS. **Open: the owner will answer later.**
11. Photo card recognition: desired, and acceptable implementation (local model only)? **Open: the owner will answer later.**
12. Reminder channels: ICS only (v1) or also email/push (ntfy/Gotify)? **Answer (2026-11-05): keep it in view, not now.** ICS only for now.
13. Project licence (MIT / Apache-2.0 / AGPL-3.0); affects whether Swiss Ephemeris can be bundled. **Answer (2026-11-05): AGPL-3.0**; on 2026-11-06 the owner added "or later", so the identifier is `AGPL-3.0-or-later` (§14.9). The Swiss Ephemeris may be used under its AGPL option.
14. Should the owner ever allow a trusted-client mode, in which one named client's interpretations skip the pending queue? v1 says no. Decide before the v2 MCP write tools are designed. **Open: the owner will answer later.**

---

## Appendix A. JSON Schemas (normative)

Schemas are published under `schemas/` and referenced by `$id`. `common.v1.json` holds shared definitions.

### A.1 `common.v1.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/common.v1.json",
  "$defs": {
    "packId": {
      "type": "string",
      "pattern": "^([a-z0-9][a-z0-9-]{1,62}/)?[a-z0-9][a-z0-9-]{1,62}$"
    },
    "cardKey": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]{0,62}$" },
    "positionKey": { "type": "string", "pattern": "^[a-z0-9][a-z0-9_-]{0,62}$" },
    "orientationKey": { "type": "string", "pattern": "^[a-z][a-z0-9_]*$" },
    "canonicalKey": {
      "type": "string",
      "pattern": "^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*(:[a-z0-9][a-z0-9-]*)*$"
    },
    "semver": {
      "type": "string",
      "pattern": "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(-[0-9A-Za-z.-]+)?(\\+[0-9A-Za-z.-]+)?$"
    },
    "locale": { "type": "string", "pattern": "^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$" },
    "i18n": {
      "oneOf": [
        { "type": "string" },
        {
          "type": "object",
          "minProperties": 1,
          "propertyNames": { "$ref": "#/$defs/locale" },
          "additionalProperties": { "type": "string" }
        }
      ]
    },
    "license": {
      "type": "object",
      "required": ["spdx"],
      "properties": {
        "spdx": { "type": "string" },
        "url": { "type": "string", "format": "uri" },
        "note": { "type": "string" }
      },
      "additionalProperties": false
    },
    "exportPolicy": {
      "type": "object",
      "properties": {
        "share_pack": { "type": "boolean", "default": true },
        "images_in_bundle": { "type": "boolean", "default": false },
        "meanings_in_bundle": { "type": "boolean", "default": true },
        "images_in_report": { "type": "boolean", "default": true }
      },
      "additionalProperties": false
    },
    "requires": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "range"],
        "properties": {
          "id": { "$ref": "#/$defs/packId" },
          "range": { "type": "string" }
        },
        "additionalProperties": false
      }
    },
    "degrees": { "type": "number", "minimum": 0, "exclusiveMaximum": 360 },
    "band": {
      "type": "object",
      "required": ["key", "from", "to"],
      "properties": {
        "key": { "$ref": "#/$defs/orientationKey" },
        "from": { "$ref": "#/$defs/degrees" },
        "to": { "$ref": "#/$defs/degrees" },
        "label": { "$ref": "#/$defs/i18n" },
        "fallback": { "$ref": "#/$defs/orientationKey" },
        "hint": { "$ref": "#/$defs/i18n" }
      },
      "additionalProperties": false
    },
    "orientationModel": {
      "type": "object",
      "required": ["type"],
      "properties": {
        "type": { "enum": ["none", "binary", "banded", "continuous"] },
        "labels": {
          "type": "object",
          "propertyNames": { "$ref": "#/$defs/orientationKey" },
          "additionalProperties": { "$ref": "#/$defs/i18n" }
        },
        "zero": { "enum": ["top"], "default": "top" },
        "direction": { "enum": ["clockwise"], "default": "clockwise" },
        "bands": { "type": "array", "minItems": 2, "items": { "$ref": "#/$defs/band" } },
        "continuous_hint": { "$ref": "#/$defs/i18n" }
      },
      "if": { "properties": { "type": { "const": "banded" } } },
      "then": { "required": ["bands"] },
      "additionalProperties": false
    }
  }
}
```

Semantic checks not expressible in JSON Schema (implemented in the validator): band tiling of `[0, 360)`; `upright` present among banded keys; `fallback` targets exist; `cards[].key` unique; `canonical` valid for `system`; `tarot-78` card count; image files exist; spread position keys unique; `min_cards ≤ max_cards`.

### A.2 `deck.v1.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/deck.v1.json",
  "title": "Deck pack manifest (deck.yaml)",
  "type": "object",
  "required": [
    "schema",
    "id",
    "version",
    "name",
    "license",
    "system",
    "structure",
    "orientation_model",
    "locales",
    "cards"
  ],
  "properties": {
    "schema": { "const": "seshatlas/deck/v1" },
    "id": { "$ref": "common.v1.json#/$defs/packId" },
    "version": { "$ref": "common.v1.json#/$defs/semver" },
    "name": { "$ref": "common.v1.json#/$defs/i18n" },
    "description": { "$ref": "common.v1.json#/$defs/i18n" },
    "publisher": { "type": "string" },
    "authors": { "type": "array", "items": { "type": "string" } },
    "homepage": { "type": "string", "format": "uri" },
    "license": { "$ref": "common.v1.json#/$defs/license" },
    "private": { "type": "boolean", "default": false },
    "export_policy": { "$ref": "common.v1.json#/$defs/exportPolicy" },
    "requires": { "$ref": "common.v1.json#/$defs/requires" },
    "system": { "type": "string", "pattern": "^[a-z][a-z0-9-]*$" },
    "canonical_system": { "type": "string" },
    "locales": {
      "type": "array",
      "minItems": 1,
      "items": { "$ref": "common.v1.json#/$defs/locale" }
    },
    "default_locale": { "$ref": "common.v1.json#/$defs/locale" },
    "structure": {
      "type": "object",
      "required": ["type"],
      "properties": {
        "type": { "enum": ["tarot-78", "numbered", "suits-ranks", "freeform"] },
        "strength_justice": { "enum": ["rws", "marseille"] },
        "suit_names": {
          "type": "object",
          "additionalProperties": { "$ref": "common.v1.json#/$defs/i18n" }
        },
        "court_names": {
          "type": "object",
          "additionalProperties": { "$ref": "common.v1.json#/$defs/i18n" }
        },
        "count": { "type": "integer", "minimum": 1 },
        "suits": { "type": "array", "items": { "type": "string" } },
        "ranks": { "type": "array", "items": { "type": "string" } },
        "extras": { "type": "array", "items": { "type": "string" } }
      },
      "additionalProperties": false
    },
    "orientation_model": { "$ref": "common.v1.json#/$defs/orientationModel" },
    "reading_conventions": {
      "type": "object",
      "properties": {
        "reversals": { "type": "boolean" },
        "combination_based": { "type": "boolean" },
        "notes": { "$ref": "common.v1.json#/$defs/i18n" }
      },
      "additionalProperties": false
    },
    "images": {
      "type": "object",
      "required": ["type"],
      "properties": {
        "type": { "enum": ["files", "atlas"] },
        "path": { "type": "string" },
        "pattern": { "type": "string" },
        "back": { "type": "string" },
        "image": { "type": "string" },
        "map": { "type": "string" }
      },
      "additionalProperties": false
    },
    "cards": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "required": ["key", "name"],
        "properties": {
          "key": { "$ref": "common.v1.json#/$defs/cardKey" },
          "canonical": { "$ref": "common.v1.json#/$defs/canonicalKey" },
          "name": { "$ref": "common.v1.json#/$defs/i18n" },
          "number": { "type": "integer" },
          "arcana": { "enum": ["major", "minor"] },
          "suit": { "type": "string" },
          "rank": { "type": "string" },
          "image": { "type": "string" },
          "reversible": { "type": "boolean", "default": true },
          "orientation_model": { "$ref": "common.v1.json#/$defs/orientationModel" },
          "correspondences": { "type": "object" },
          "tags": { "type": "array", "items": { "type": "string" } }
        },
        "additionalProperties": false
      }
    }
  },
  "additionalProperties": false
}
```

### A.3 `meanings.v1.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/meanings.v1.json",
  "title": "Deck meanings file (meanings/<locale>.yaml)",
  "type": "object",
  "required": ["schema", "deck", "locale", "cards"],
  "properties": {
    "schema": { "const": "seshatlas/meanings/v1" },
    "deck": { "$ref": "common.v1.json#/$defs/packId" },
    "locale": { "$ref": "common.v1.json#/$defs/locale" },
    "cards": {
      "type": "object",
      "propertyNames": { "$ref": "common.v1.json#/$defs/cardKey" },
      "additionalProperties": { "$ref": "#/$defs/meaning" }
    }
  },
  "additionalProperties": false,
  "$defs": {
    "meaning": {
      "type": "object",
      "properties": {
        "keywords": { "type": "array", "items": { "type": "string" } },
        "text": { "type": "string" },
        "by_orientation": {
          "type": "object",
          "propertyNames": { "$ref": "common.v1.json#/$defs/orientationKey" },
          "additionalProperties": { "type": "string" }
        },
        "notes": { "type": "string" },
        "correspondences": { "type": "object" }
      },
      "additionalProperties": false
    }
  }
}
```

### A.4 `overlay.v1.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/overlay.v1.json",
  "title": "Meaning overlay pack (overlay.yaml)",
  "type": "object",
  "required": ["schema", "id", "version", "name", "license", "overlay_for", "locale"],
  "properties": {
    "schema": { "const": "seshatlas/overlay/v1" },
    "id": { "$ref": "common.v1.json#/$defs/packId" },
    "version": { "$ref": "common.v1.json#/$defs/semver" },
    "name": { "$ref": "common.v1.json#/$defs/i18n" },
    "description": { "$ref": "common.v1.json#/$defs/i18n" },
    "license": { "$ref": "common.v1.json#/$defs/license" },
    "private": { "type": "boolean", "default": false },
    "export_policy": { "$ref": "common.v1.json#/$defs/exportPolicy" },
    "overlay_for": { "$ref": "common.v1.json#/$defs/packId" },
    "overlay_for_range": { "type": "string" },
    "locale": { "$ref": "common.v1.json#/$defs/locale" },
    "priority": { "type": "integer", "default": 100 },
    "allow_new_cards": { "type": "boolean", "default": false },
    "cards": {
      "type": "object",
      "propertyNames": { "$ref": "common.v1.json#/$defs/cardKey" },
      "additionalProperties": { "$ref": "#/$defs/patch" }
    },
    "position_meanings": {
      "type": "object",
      "propertyNames": { "$ref": "common.v1.json#/$defs/packId" },
      "additionalProperties": {
        "type": "object",
        "propertyNames": { "$ref": "common.v1.json#/$defs/positionKey" },
        "additionalProperties": {
          "type": "object",
          "propertyNames": { "$ref": "common.v1.json#/$defs/cardKey" },
          "additionalProperties": { "type": "string" }
        }
      }
    }
  },
  "additionalProperties": false,
  "$defs": {
    "patch": {
      "type": "object",
      "properties": {
        "keywords": { "type": "array", "items": { "type": "string" } },
        "keywords_add": { "type": "array", "items": { "type": "string" } },
        "keywords_remove": { "type": "array", "items": { "type": "string" } },
        "text": { "type": "string" },
        "by_orientation": {
          "type": "object",
          "propertyNames": { "$ref": "common.v1.json#/$defs/orientationKey" },
          "additionalProperties": { "type": "string" }
        },
        "notes": { "type": "string" },
        "correspondences": { "type": "object" }
      },
      "additionalProperties": false
    }
  }
}
```

### A.5 `spread.v1.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/spread.v1.json",
  "title": "Spread pack (spread.yaml)",
  "type": "object",
  "required": ["schema", "id", "version", "name", "license", "layout", "positions"],
  "properties": {
    "schema": { "const": "seshatlas/spread/v1" },
    "id": { "$ref": "common.v1.json#/$defs/packId" },
    "version": { "$ref": "common.v1.json#/$defs/semver" },
    "name": { "$ref": "common.v1.json#/$defs/i18n" },
    "description": { "$ref": "common.v1.json#/$defs/i18n" },
    "instructions": { "$ref": "common.v1.json#/$defs/i18n" },
    "license": { "$ref": "common.v1.json#/$defs/license" },
    "private": { "type": "boolean", "default": false },
    "systems": { "type": "array", "items": { "type": "string" } },
    "layout": {
      "type": "object",
      "required": ["type"],
      "properties": {
        "type": { "enum": ["free", "grid", "none"] },
        "aspect": { "type": "number", "exclusiveMinimum": 0 },
        "cols": { "type": "integer", "minimum": 1 },
        "rows": { "type": "integer", "minimum": 1 },
        "naming": { "type": "string" }
      },
      "additionalProperties": false
    },
    "allow_extra_cards": { "type": "boolean", "default": true },
    "min_cards": { "type": "integer", "minimum": 1 },
    "max_cards": { "type": "integer", "minimum": 1 },
    "houses": {
      "type": "object",
      "properties": {
        "source": { "enum": ["card_numbers"] },
        "map": { "type": "object", "additionalProperties": { "type": "integer" } }
      },
      "additionalProperties": false
    },
    "needs_owner_review": { "type": "boolean" },
    "positions": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["key", "order"],
        "properties": {
          "key": { "$ref": "common.v1.json#/$defs/positionKey" },
          "order": { "type": "integer", "minimum": 1 },
          "label": { "$ref": "common.v1.json#/$defs/i18n" },
          "meaning": { "$ref": "common.v1.json#/$defs/i18n" },
          "x": { "type": "number", "minimum": 0, "maximum": 1 },
          "y": { "type": "number", "minimum": 0, "maximum": 1 },
          "w": { "type": "number", "exclusiveMinimum": 0, "maximum": 1 },
          "rotation": { "type": "number" },
          "optional": { "type": "boolean", "default": false },
          "allow_stack": { "type": "boolean", "default": false },
          "group": { "type": "string" },
          "house": { "type": "integer", "minimum": 1 }
        },
        "additionalProperties": false
      }
    }
  },
  "additionalProperties": false
}
```

### A.6 `trailer.v1.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/trailer.v1.json",
  "title": "Structured trailer appended to LLM interpretations",
  "type": "object",
  "required": ["seshatlas_trailer"],
  "properties": {
    "seshatlas_trailer": { "const": 1 },
    "summary": { "type": "string", "maxLength": 800 },
    "themes": { "type": "array", "items": { "type": "string" } },
    "card_notes": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["card", "note"],
        "properties": {
          "position": { "type": "string" },
          "card": { "type": "string" },
          "note": { "type": "string" }
        },
        "additionalProperties": false
      }
    },
    "advice": { "type": "array", "items": { "type": "string" } },
    "predictions": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["text"],
        "properties": {
          "text": { "type": "string" },
          "horizon": {
            "type": "object",
            "properties": {
              "kind": { "enum": ["absolute", "relative", "open"] },
              "from": { "type": "string", "format": "date" },
              "to": { "type": "string", "format": "date" },
              "relative": { "type": "string" }
            },
            "additionalProperties": false
          },
          "confidence": { "type": "number", "minimum": 0, "maximum": 1 },
          "check_in_after_days": { "type": "integer", "minimum": 1 }
        },
        "additionalProperties": false
      }
    },
    "questions_for_querent": { "type": "array", "items": { "type": "string" } },
    "cards_referenced": { "type": "array", "items": { "type": "string" } },
    "flags": {
      "type": "array",
      "items": {
        "enum": ["sensitive_topic", "needs_professional_referral", "insufficient_context"]
      }
    }
  },
  "additionalProperties": false
}
```

### A.7 `reading.v1.json` (storage and mirror form)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/reading.v1.json",
  "title": "Reading (storage / mirror front matter)",
  "type": "object",
  "required": [
    "schema",
    "id",
    "kind",
    "method",
    "occurred_at",
    "tz",
    "querent",
    "placements",
    "revision"
  ],
  "properties": {
    "schema": { "const": "seshatlas/reading/v1" },
    "id": { "type": "string", "format": "uuid" },
    "kind": { "enum": ["reading", "daily_draw", "session"] },
    "method": { "type": "string" },
    "status": { "enum": ["complete", "incomplete"], "default": "complete" },
    "occurred_at": { "type": "string", "format": "date-time" },
    "tz": { "type": "string" },
    "location": {
      "type": "object",
      "properties": {
        "name": { "type": "string" },
        "lat": { "type": "number", "minimum": -90, "maximum": 90 },
        "lon": { "type": "number", "minimum": -180, "maximum": 180 }
      },
      "additionalProperties": false
    },
    "querent": {
      "type": "object",
      "required": ["type"],
      "properties": {
        "type": { "enum": ["self", "entity", "anonymous"] },
        "id": { "type": "string", "format": "uuid" },
        "label": { "type": "string" }
      },
      "additionalProperties": false
    },
    "reader": {
      "type": "object",
      "required": ["type"],
      "properties": {
        "type": { "enum": ["self", "entity"] },
        "id": { "type": "string", "format": "uuid" }
      },
      "additionalProperties": false
    },
    "question": { "type": "string" },
    "question_category": { "type": "string" },
    "context_notes": { "type": "string" },
    "deck_ref": {
      "type": ["string", "null"],
      "pattern": "^([a-z0-9][a-z0-9-]{1,62}/)?[a-z0-9][a-z0-9-]{1,62}@.+$"
    },
    "spread_ref": {
      "type": ["string", "null"],
      "pattern": "^([a-z0-9][a-z0-9-]{1,62}/)?[a-z0-9][a-z0-9-]{1,62}@.+$"
    },
    "placements": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "role", "card_ref", "rotation_deg", "sequence"],
        "properties": {
          "id": { "type": "string", "format": "uuid" },
          "role": { "enum": ["position", "jumper", "clarifier", "significator", "extra"] },
          "position_key": { "type": ["string", "null"] },
          "clarifies": { "type": ["string", "null"] },
          "card_ref": {
            "type": "string",
            "pattern": "^([a-z0-9][a-z0-9-]{1,62}/)?[a-z0-9][a-z0-9-]{1,62}/[a-z0-9][a-z0-9-]{0,62}$"
          },
          "deck_override": { "type": ["string", "null"] },
          "rotation_deg": { "type": "number", "minimum": 0, "exclusiveMaximum": 360 },
          "orientation_key": { "type": "string" },
          "sequence": { "type": "integer", "minimum": 1 },
          "face_down": { "type": "boolean", "default": false },
          "note": { "type": ["string", "null"] }
        },
        "additionalProperties": false
      }
    },
    "cast": { "type": ["object", "null"] },
    "method_pack": {
      "type": ["string", "null"],
      "pattern": "^([a-z0-9][a-z0-9-]{1,62}/)?[a-z0-9][a-z0-9-]{1,62}@.+$"
    },
    "mentions": { "type": "array", "items": { "type": "string", "format": "uuid" } },
    "tags": { "type": "array", "items": { "type": "string" } },
    "attachments": { "type": "array", "items": { "type": "string" } },
    "privacy": { "enum": ["private", "client", "shareable"], "default": "private" },
    "session": { "type": ["object", "null"] },
    "revision": { "type": "integer", "minimum": 1 },
    "created_at": { "type": "string", "format": "date-time" },
    "updated_at": { "type": "string", "format": "date-time" }
  },
  "additionalProperties": false
}
```

### A.8 `prompts.v1.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/prompts.v1.json",
  "title": "Prompt pack (prompts.yaml)",
  "type": "object",
  "required": ["schema", "id", "version", "name", "license", "blocks"],
  "properties": {
    "schema": { "const": "seshatlas/prompts/v1" },
    "id": { "$ref": "common.v1.json#/$defs/packId" },
    "version": { "$ref": "common.v1.json#/$defs/semver" },
    "name": { "$ref": "common.v1.json#/$defs/i18n" },
    "description": { "$ref": "common.v1.json#/$defs/i18n" },
    "license": { "$ref": "common.v1.json#/$defs/license" },
    "private": { "type": "boolean", "default": false },
    "blocks": { "type": "array", "minItems": 1, "items": { "$ref": "#/$defs/block" } },
    "templates": { "type": "array", "items": { "$ref": "#/$defs/template" } }
  },
  "additionalProperties": false,
  "$defs": {
    "category": { "enum": ["persona", "method", "context", "question", "output", "guardrail"] },
    "blockId": {
      "type": "string",
      "pattern": "^(persona|method|context|question|output|guardrail)\\.[a-z0-9][a-z0-9-]*$"
    },
    "block": {
      "type": "object",
      "required": ["id", "category", "title"],
      "properties": {
        "id": { "$ref": "#/$defs/blockId" },
        "category": { "$ref": "#/$defs/category" },
        "title": { "$ref": "common.v1.json#/$defs/i18n" },
        "body": { "$ref": "common.v1.json#/$defs/i18n" },
        "toggle": { "type": "string", "pattern": "^[a-z][a-z0-9_]*$" },
        "methods": { "type": "array", "items": { "type": "string" } }
      },
      "anyOf": [{ "required": ["body"] }, { "required": ["toggle"] }],
      "additionalProperties": false
    },
    "template": {
      "type": "object",
      "required": ["id", "version", "name", "blocks"],
      "properties": {
        "id": { "type": "string", "pattern": "^tpl\\.[a-z0-9][a-z0-9-]*$" },
        "version": { "type": "integer", "minimum": 1 },
        "name": { "$ref": "common.v1.json#/$defs/i18n" },
        "description": { "$ref": "common.v1.json#/$defs/i18n" },
        "blocks": { "type": "array", "minItems": 1, "items": { "$ref": "#/$defs/blockId" } },
        "order_mode": { "enum": ["category", "manual"], "default": "category" },
        "defaults": {
          "type": "object",
          "properties": {
            "toggles": { "type": "object" },
            "variant": { "enum": ["full", "minimal", "continue", "history"] }
          },
          "additionalProperties": false
        },
        "variables": { "type": "object", "additionalProperties": { "type": "string" } }
      },
      "additionalProperties": false
    }
  }
}
```

A block's `id` prefix MUST equal its `category` (semantic check). Template `blocks` MAY reference blocks from other installed prompt packs; unresolved references are warnings at install and render as `⟨missing block⟩` in previews.

### A.9 `method.v1.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/method.v1.json",
  "title": "Method pack (method.yaml)",
  "type": "object",
  "required": ["schema", "id", "version", "name", "license", "adapter", "input_kind"],
  "properties": {
    "schema": { "const": "seshatlas/method/v1" },
    "id": { "$ref": "common.v1.json#/$defs/packId" },
    "version": { "$ref": "common.v1.json#/$defs/semver" },
    "name": { "$ref": "common.v1.json#/$defs/i18n" },
    "description": { "$ref": "common.v1.json#/$defs/i18n" },
    "publisher": { "type": "string" },
    "authors": { "type": "array", "items": { "type": "string" } },
    "homepage": { "type": "string", "format": "uri" },
    "license": { "$ref": "common.v1.json#/$defs/license" },
    "private": { "type": "boolean", "default": false },
    "requires": { "$ref": "common.v1.json#/$defs/requires" },
    "adapter": { "type": "string", "pattern": "^[a-z][a-z0-9-]*$" },
    "input_kind": { "enum": ["cards", "cast", "chart", "freeform", "questionnaire", "none"] },
    "cast_schema": { "type": "string" },
    "data": { "type": "array", "items": { "type": "string" } },
    "bundle_template": { "type": "string" }
  },
  "additionalProperties": false
}
```

Data files referenced in `data` use `schema: seshatlas/method-data/v1` with a `method` field and adapter-specific content (the `iching` adapter expects `trigrams[]` and `hexagrams[]` as in §7.7); each adapter publishes a JSON Schema for its data files under `schemas/method-data/<adapter>.v1.json`. The data files of chart-data packs (§12.8) carry their own ids, such as `seshatlas/ziwei-brightness/v1` and `seshatlas/bazi-schools/v1`, and the pack loader checks them in code (reserved keys, sizes, lengths of lists, branches and stems that exist, circular rules). The data files of a rectification pack (`adapter: rectification`, `input_kind: questionnaire`, §6.6) are checked in the same way, and so is the data file of a rules pack (`adapter: rules`, `input_kind: none`, §6.6); `adapter` stays an open pattern, so only the new `input_kind` values are schema changes.

### A.10 `entity.v1.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/entity.v1.json",
  "title": "Entity (storage / mirror front matter)",
  "type": "object",
  "required": ["schema", "id", "type", "name"],
  "properties": {
    "schema": { "const": "seshatlas/entity/v1" },
    "id": { "type": "string", "format": "uuid" },
    "type": { "enum": ["person", "property", "project", "pet", "event", "organization", "other"] },
    "name": { "type": "string", "minLength": 1 },
    "aliases": { "type": "array", "items": { "type": "string" } },
    "relationship": { "type": ["string", "null"] },
    "summary": { "type": "string" },
    "pseudonym": { "type": "string" },
    "privacy_class": { "enum": ["private", "client", "public_figure"], "default": "private" },
    "is_client": { "type": "boolean", "default": false },
    "consent": {
      "type": "object",
      "required": ["llm_export"],
      "properties": {
        "llm_export": { "type": "boolean" },
        "redaction_min": { "enum": ["none", "pseudonymize", "strip"] },
        "recorded_at": { "type": "string", "format": "date-time" },
        "note": { "type": "string" }
      },
      "additionalProperties": false
    },
    "gender": { "enum": ["female", "male", "other", null] },
    "spellings": {
      "type": ["object", "null"],
      "properties": {
        "latin": { "type": "string", "minLength": 1, "maxLength": 200, "description": "A spelling of the name in Latin letters, typed by the person and read by numerology; never the display name." },
        "hebrew": { "type": "string", "minLength": 1, "maxLength": 200, "pattern": "^[א-ת]+( [א-ת]+)*$", "description": "A spelling of the name in Hebrew letters (the 22 letters and the five final forms) and single spaces; points, accents and direction marks are removed when it is saved." }
      },
      "additionalProperties": false
    },
    "birth": {
      "type": ["object", "null"],
      "required": ["datetime", "tz", "time_known"],
      "properties": {
        "datetime": { "type": "string", "format": "date-time" },
        "tz": { "type": "string" },
        "location": {
          "type": "object",
          "properties": {
            "name": { "type": "string" },
            "lat": { "type": "number", "minimum": -90, "maximum": 90 },
            "lon": { "type": "number", "minimum": -180, "maximum": 180 }
          },
          "additionalProperties": false
        },
        "time_known": { "enum": ["exact", "approximate", "date_only", "unknown"] },
        "calendar": { "enum": ["solar", "lunar"], "default": "solar" },
        "source": { "type": "string" },
        "reliability": {
          "enum": ["AA", "A", "B", "C", "DD", "X", "XX"],
          "description": "Rodden-style grade of the birth data (the app's own words, closest grade): AA documented (certificate, hospital or family record); A from the person or a relative, from memory; B from a biography or an unsourced quote; C caution, also a time rectified by MRE; DD conflicting sources; X time unknown; XX date doubtful."
        }
      },
      "additionalProperties": false
    },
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
      "items": {
        "type": "object",
        "required": ["id", "date", "text"],
        "properties": {
          "id": { "type": "string", "format": "uuid" },
          "date": { "type": "string", "format": "date" },
          "text": { "type": "string" },
          "tags": { "type": "array", "items": { "type": "string" } }
        },
        "additionalProperties": false
      }
    },
    "links": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["entity_id", "relation"],
        "properties": {
          "entity_id": { "type": "string", "format": "uuid" },
          "relation": { "type": "string" },
          "note": { "type": "string" }
        },
        "additionalProperties": false
      }
    },
    "client": { "type": ["object", "null"] },
    "derived_charts": { "type": "array" },
    "created_at": { "type": "string", "format": "date-time" },
    "updated_at": { "type": "string", "format": "date-time" },
    "deleted_at": { "type": ["string", "null"], "format": "date-time" }
  },
  "additionalProperties": false
}
```

### A.11 Checking the examples

`validate_spec_blocks.py` (delivered alongside this document; keep it at `docs/spec/validate_spec_blocks.py`) parses every fenced YAML/JSON block in this file, validates each pack example against the schema matching its `schema:` field, and runs the semantic checks (band tiling, unique keys, Lenormand inset uniqueness, I Ching fixtures). The guide examples of §6.10 are checked the same way, against A.12 to A.14; the guide checks that a schema cannot express (unique ids, resolving `see` and `target`, the Markdown subset, locale parity, the P2 lint) belong to `seshatctl pack validate` only. It MUST pass before this document is edited further; the same checks belong in `seshatctl pack validate`.

### A.12 `guide.v1.json` (guide pack manifest, and the definitions the other two guide files share)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/guide.v1.json",
  "title": "Guide pack manifest (guide.yaml); also holds the definitions the terms and background files share",
  "type": "object",
  "required": ["schema", "id", "version", "name", "license", "scope", "locales"],
  "properties": {
    "schema": { "const": "seshatlas/guide/v1" },
    "id": { "$ref": "common.v1.json#/$defs/packId" },
    "version": { "$ref": "common.v1.json#/$defs/semver" },
    "name": { "$ref": "common.v1.json#/$defs/i18n" },
    "description": { "$ref": "common.v1.json#/$defs/i18n" },
    "publisher": { "type": "string" },
    "authors": { "type": "array", "items": { "type": "string" } },
    "homepage": { "type": "string", "format": "uri" },
    "license": { "$ref": "common.v1.json#/$defs/license" },
    "private": { "type": "boolean", "default": false },
    "export_policy": { "$ref": "common.v1.json#/$defs/exportPolicy" },
    "requires": { "$ref": "common.v1.json#/$defs/requires" },
    "scope": { "$ref": "#/$defs/scope" },
    "namespaces": {
      "type": "array",
      "minItems": 1,
      "maxItems": 64,
      "uniqueItems": true,
      "items": { "$ref": "#/$defs/namespace" }
    },
    "locales": {
      "type": "array",
      "minItems": 1,
      "uniqueItems": true,
      "items": { "$ref": "common.v1.json#/$defs/locale" }
    },
    "targets": { "type": "array", "uniqueItems": true, "items": { "$ref": "#/$defs/packTarget" } }
  },
  "additionalProperties": false,
  "$defs": {
    "scope": { "type": "string", "pattern": "^[a-z][a-z0-9-]*$", "maxLength": 63 },
    "namespace": { "type": "string", "pattern": "^[a-z][a-z0-9-]*$", "maxLength": 63 },
    "termId": { "type": "string", "pattern": "^[a-z][a-z0-9-]*:[^\\s:/?#]{1,80}$" },
    "packTarget": {
      "type": "object",
      "required": ["kind", "id"],
      "properties": {
        "kind": { "enum": ["deck", "spread", "method"] },
        "id": { "$ref": "common.v1.json#/$defs/packId" },
        "range": { "type": "string", "minLength": 1, "maxLength": 80 }
      },
      "additionalProperties": false
    },
    "source": {
      "type": "object",
      "required": ["cite"],
      "properties": {
        "cite": { "type": "string", "minLength": 1, "maxLength": 300 },
        "url": { "type": "string", "pattern": "^https://[^\\s]+$", "maxLength": 2048 },
        "accessed": { "type": "string", "format": "date" },
        "quote": { "type": "string", "minLength": 1, "maxLength": 300 },
        "quote_license": { "type": "string", "minLength": 1, "maxLength": 80 },
        "reports_dispute": { "type": "boolean", "default": false }
      },
      "dependentRequired": { "accessed": ["url"], "quote": ["quote_license"] },
      "additionalProperties": false
    },
    "review": {
      "type": "object",
      "required": ["status", "drafted_by", "date"],
      "properties": {
        "status": { "enum": ["draft", "reviewed"] },
        "drafted_by": { "enum": ["agent", "human"] },
        "checked_by": { "type": "string", "minLength": 1, "maxLength": 80 },
        "date": { "type": "string", "format": "date" }
      },
      "if": { "properties": { "status": { "const": "reviewed" } }, "required": ["status"] },
      "then": { "required": ["checked_by"] },
      "additionalProperties": false
    }
  }
}
```

The three guide schemas are A.12 to A.14. The file names have no hyphen because `scripts/extract-schemas.mjs` accepts only `[a-z0-9.]` in them; the document ids keep it (`seshatlas/guide-terms/v1`), as `seshatlas/method-data/v1` does. A.13 and A.14 reference `termId`, `source` and `review` as `guide.v1.json#/$defs/...`. Semantic checks not expressible in JSON Schema (implemented in the validator, §6.10): every locale in `locales` has a file and every file's locale is listed; `namespaces` default to `[scope]`; every pack named by a background target is in `targets`.

### A.13 `guideterms.v1.json` (terms/<locale>.yaml)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/guideterms.v1.json",
  "title": "Guide terms file (terms/<locale>.yaml)",
  "type": "object",
  "required": ["schema", "guide", "locale", "terms"],
  "properties": {
    "schema": { "const": "seshatlas/guide-terms/v1" },
    "guide": { "$ref": "common.v1.json#/$defs/packId" },
    "locale": { "$ref": "common.v1.json#/$defs/locale" },
    "terms": {
      "type": "object",
      "minProperties": 1,
      "propertyNames": { "$ref": "guide.v1.json#/$defs/termId" },
      "additionalProperties": { "$ref": "#/$defs/term" }
    }
  },
  "additionalProperties": false,
  "$defs": {
    "term": {
      "type": "object",
      "required": ["term", "short"],
      "properties": {
        "term": { "type": "string", "minLength": 1, "maxLength": 80 },
        "short": { "type": "string", "minLength": 1, "maxLength": 200, "pattern": "^[^\\r\\n]+$" },
        "body": { "type": "string", "minLength": 1, "maxLength": 1200 },
        "aliases": {
          "type": "array",
          "maxItems": 20,
          "uniqueItems": true,
          "items": { "type": "string", "minLength": 1, "maxLength": 80 }
        },
        "see": {
          "type": "array",
          "maxItems": 20,
          "uniqueItems": true,
          "items": { "$ref": "guide.v1.json#/$defs/termId" }
        },
        "sources": { "type": "array", "maxItems": 12, "items": { "$ref": "guide.v1.json#/$defs/source" } },
        "review": { "$ref": "guide.v1.json#/$defs/review" }
      },
      "additionalProperties": false
    }
  }
}
```

Semantic checks: `guide` equals the manifest `id` and `locale` equals the file name; the namespace of every key of `terms` is in the guide's `namespaces`; every `see` id is a key of the same file; the Markdown subset of `body`; the P2 lint (a warning).

### A.14 `guidebackground.v1.json` (background/<locale>.yaml)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://seshatlas.local/schemas/guidebackground.v1.json",
  "title": "Guide background file (background/<locale>.yaml)",
  "type": "object",
  "required": ["schema", "guide", "locale", "entries"],
  "properties": {
    "schema": { "const": "seshatlas/guide-background/v1" },
    "guide": { "$ref": "common.v1.json#/$defs/packId" },
    "locale": { "$ref": "common.v1.json#/$defs/locale" },
    "entries": { "type": "array", "minItems": 1, "items": { "$ref": "#/$defs/entry" } }
  },
  "additionalProperties": false,
  "$defs": {
    "entryId": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]{0,62}$" },
    "entryKind": { "enum": ["history", "provenance", "culture", "iconography", "etymology", "method"] },
    "certainty": { "enum": ["documented", "traditional", "disputed", "unknown"] },
    "target": {
      "oneOf": [
        {
          "type": "object",
          "required": ["kind", "id"],
          "properties": {
            "kind": { "const": "deck" },
            "id": { "$ref": "common.v1.json#/$defs/packId" }
          },
          "additionalProperties": false
        },
        {
          "type": "object",
          "required": ["kind", "deck", "key"],
          "properties": {
            "kind": { "const": "card" },
            "deck": { "$ref": "common.v1.json#/$defs/packId" },
            "key": { "$ref": "common.v1.json#/$defs/cardKey" }
          },
          "additionalProperties": false
        },
        {
          "type": "object",
          "required": ["kind", "id"],
          "properties": {
            "kind": { "const": "spread" },
            "id": { "$ref": "common.v1.json#/$defs/packId" }
          },
          "additionalProperties": false
        },
        {
          "type": "object",
          "required": ["kind", "spread", "key"],
          "properties": {
            "kind": { "const": "position" },
            "spread": { "$ref": "common.v1.json#/$defs/packId" },
            "key": { "$ref": "common.v1.json#/$defs/positionKey" }
          },
          "additionalProperties": false
        },
        {
          "type": "object",
          "required": ["kind", "id"],
          "properties": {
            "kind": { "const": "method" },
            "id": { "$ref": "common.v1.json#/$defs/packId" }
          },
          "additionalProperties": false
        },
        {
          "type": "object",
          "required": ["kind", "id"],
          "properties": {
            "kind": { "const": "term" },
            "id": { "$ref": "guide.v1.json#/$defs/termId" }
          },
          "additionalProperties": false
        }
      ]
    },
    "entry": {
      "type": "object",
      "required": ["id", "target", "title", "kind", "certainty", "body", "sources"],
      "properties": {
        "id": { "$ref": "#/$defs/entryId" },
        "target": { "$ref": "#/$defs/target" },
        "title": { "type": "string", "minLength": 1, "maxLength": 80, "pattern": "^[^\\r\\n]+$" },
        "kind": { "$ref": "#/$defs/entryKind" },
        "certainty": { "$ref": "#/$defs/certainty" },
        "body": { "type": "string", "minLength": 1, "maxLength": 2000 },
        "sources": {
          "type": "array",
          "minItems": 1,
          "maxItems": 12,
          "items": { "$ref": "guide.v1.json#/$defs/source" }
        },
        "review": { "$ref": "guide.v1.json#/$defs/review" }
      },
      "if": { "properties": { "certainty": { "const": "disputed" } }, "required": ["certainty"] },
      "then": {
        "properties": {
          "sources": {
            "type": "array",
            "contains": {
              "type": "object",
              "required": ["reports_dispute"],
              "properties": { "reports_dispute": { "const": true } }
            }
          }
        }
      },
      "additionalProperties": false
    }
  }
}
```

Semantic checks: `guide` equals the manifest `id` and `locale` equals the file name; entry `id` values are unique in the file; a `term` target is a key of the terms file of the same locale; the pack of a `deck`, `card`, `spread`, `position` or `method` target is in `targets`; the Markdown subset of `body`; locale parity and the P2 lint (warnings). The rule that a `disputed` entry has a source with `reports_dispute: true` is in the schema.

---

## Appendix B. Rendered context bundle (example)

Variant `full`, template `tpl.standard-tarot`, redaction `none` (owner's own reading), locale chain `zh-CN, zh-TW, en` with English fallback for card texts. Card meaning texts below are illustrative originals. Calendar values are illustrative.

````markdown
# Reading 0192f3b2 — 2026-10-31 17:48 (Asia/Kuala_Lumpur)

## Instructions

You are an experienced tarot reader who treats the cards as a mirror for reflection. You speak plainly, avoid fatalism, and connect each card to the position it was laid in.
Method: Rider–Waite–Smith tarot, upright/reversed. Read positions in the order given; treat the jumper as a side note unless it clearly belongs to a position.
- The Draw section is the complete and authoritative record of a physical draw made by the user. Do not add, remove, replace, reorder or "draw" cards, and do not propose that a card be drawn.
- Use the card meanings in this bundle as primary. You may add traditional knowledge, but label it as such and never contradict an orientation or position given here.
- If context is insufficient, ask questions instead of guessing; list them under questions_for_querent in the trailer.
- Do not present outcomes as certain. Mark time-bound claims as predictions with a horizon so they can be checked later.
- Do not give medical, legal or financial instructions; flag such topics instead.
- End your answer with the JSON trailer described under Output format.

## Question

Should I push Project Lighthouse to a public beta before the end of the year, or hold it until the platform migration is done?
Category: work. Tags: project-lighthouse, timing.
Context notes: Team is tired after the migration. Stakeholders are asking for visible progress.

## Draw

Deck: Rider–Waite–Smith (1909) · orientation: upright/reversed · spread: Horseshoe (7)

| # | Position | Card | Orientation | Seq |
|---|---|---|---|---|
| 1 | 过去 (Past) | 星币八 (Eight of Pentacles) | 正位 (upright) | 1 |
| 2 | 现在 (Present) | 宝剑二 (Two of Swords) | 逆位 (reversed) | 2 |
| 3 | 隐藏影响 (Hidden influences) | 月亮 (The Moon) | 正位 (upright) | 3 |
| 4 | 阻碍 (Obstacles) | 权杖五 (Five of Wands) | 正位 (upright) | 4 |
| 5 | 外在环境 (Environment) | 宝剑王后 (Queen of Swords) | 正位 (upright) | 5 |
| 6 | 建议 (Advice) | 节制 (Temperance) | 正位 (upright) | 6 |
| 7 | 结果 (Outcome) | 圣杯三 (Three of Cups) | 正位 (upright) | 7 |

Extras:
- Jumper (fell out while shuffling): 星星 (The Star), upright.

## Spread positions

- Past: influences from the past that shape the question.
- Present: the situation as it stands.
- Hidden influences: what is not yet visible or acknowledged.
- Obstacles: what stands in the way.
- Environment: attitudes of others and external circumstances.
- Advice: the course of action suggested.
- Outcome: where things are heading on the current path.

## Card meanings (user's deck and overlays)

### Eight of Pentacles — upright (Past)

- Keywords: craft, diligence, apprenticeship, steady work [base]
- Upright: skill built through repetition; work done for its own quality. [base]

### Two of Swords — reversed (Present)

- Keywords: stalemate, avoidance, a decision deferred [base]
- Reversed: the blindfold slipping; information arriving that makes the choice unavoidable. [base]
- Personal note: in my readings this reversal usually means "you already know." [overlay:kwongtn/rws-personal]

### The Moon — upright (Hidden influences)

- Keywords: uncertainty, intuition, things not as they seem [base]
- Upright: a path lit only partially; anxieties that may or may not be grounded. [base]

### Five of Wands — upright (Obstacles)

- Keywords: friction, competing agendas, scattered effort [base]
- Upright: energy spent on contest rather than direction. [base]

### Queen of Swords — upright (Environment)

- Keywords: clarity, candour, boundaries [base]
- Upright: someone who will say the unwelcome true thing. [base]

### Temperance — upright (Advice)

- Keywords: balance, pacing, blending, patience [base]
- Upright: mix the two options rather than choosing one whole. [base]

### Three of Cups — upright (Outcome)

- Keywords: community, celebration, shared joy [base]
- Upright: friendship, celebration, collaboration bearing fruit. [base]
- Position note (Horseshoe, Outcome): I read this as reunion rather than party. [overlay:kwongtn/rws-personal]

### The Star — upright (jumper)

- Keywords: hope, renewal, long view [base]

## Method facts

Suits: pentacles 1, swords 2, wands 1, cups 1; majors 2 of 7 (+1 jumper). Elements: earth 1, air 2, fire 1, water 1. Reversed: 1 of 7.

## Querent

Self.

## Mentioned entities

### Project Lighthouse (project)

Internal developer platform rebuild. Kicked off 2026-06. Summary: replaces the legacy deploy pipeline; beta blocked on the migration finishing.
- 2026-09-12: Stakeholders asked for a demo before the year ends.

## Related readings

- 2026-10-12 · "Is the migration going to land on time?" · Horseshoe · Eight of Wands, The Tower R, Knight of Pentacles, Four of Cups, Ace of Swords, The Hermit, Ten of Pentacles · outcome: partly (migration slipped two weeks) · rating 4/5
- 2026-09-20 · "What does the team need from me this month?" · Three cards · Queen of Pentacles, Four of Swords, Six of Wands · no follow-up yet

## Calendar and sky

农历 丙午年九月廿二 · 日干支 (illustrative) · Moon: waning gibbous, 82% illuminated (illustrative).
Computed by lunar v1.0 and moon v1.0. This is a calculation, not an interpretation.

## Attachments

- photo-2026-10-31-1748.webp — the spread on the desk.

## Output format

Structure your answer as: Overview; Card by card (by position); Synthesis; Advice; Open questions.
Finish with a fenced JSON block exactly like this, filled in:

```json
{
  "seshatlas_trailer": 1,
  "summary": "",
  "themes": [],
  "card_notes": [{ "position": "", "card": "", "note": "" }],
  "advice": [],
  "predictions": [{ "text": "", "horizon": { "kind": "relative", "relative": "" }, "confidence": 0.5, "check_in_after_days": 21 }],
  "questions_for_querent": [],
  "cards_referenced": [],
  "flags": []
}
```
````

---

## Appendix C. Mirror file for the same reading (example)

`mirror/journal/2026/2026-10-31-1748-horseshoe-project-lighthouse.md`:

````markdown
---
schema: seshatlas/reading/v1
id: 0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e
kind: reading
method: tarot
status: complete
occurred_at: "2026-10-31T17:48:00+08:00"
tz: Asia/Kuala_Lumpur
querent: { type: self }
reader: { type: self }
question: "Should I push Project Lighthouse to a public beta before the end of the year, or hold it until the platform migration is done?"
question_category: work
context_notes: "Team is tired after the migration. Stakeholders are asking for visible progress."
deck_ref: "rws-1909@1.0.0"
spread_ref: "horseshoe-7@1.0.0"
placements:
  - { id: 0192f3b2-0001-7000-8000-000000000001, role: position, position_key: past, card_ref: rws-1909/pentacles-08, rotation_deg: 0, orientation_key: upright, sequence: 1 }
  - { id: 0192f3b2-0001-7000-8000-000000000002, role: position, position_key: present, card_ref: rws-1909/swords-02, rotation_deg: 180, orientation_key: reversed, sequence: 2 }
  - { id: 0192f3b2-0001-7000-8000-000000000003, role: position, position_key: hidden, card_ref: rws-1909/major-18, rotation_deg: 0, orientation_key: upright, sequence: 3 }
  - { id: 0192f3b2-0001-7000-8000-000000000004, role: position, position_key: obstacle, card_ref: rws-1909/wands-05, rotation_deg: 0, orientation_key: upright, sequence: 4 }
  - { id: 0192f3b2-0001-7000-8000-000000000005, role: position, position_key: environment, card_ref: rws-1909/swords-queen, rotation_deg: 0, orientation_key: upright, sequence: 5 }
  - { id: 0192f3b2-0001-7000-8000-000000000006, role: position, position_key: advice, card_ref: rws-1909/major-14, rotation_deg: 0, orientation_key: upright, sequence: 6 }
  - { id: 0192f3b2-0001-7000-8000-000000000007, role: position, position_key: outcome, card_ref: rws-1909/cups-03, rotation_deg: 0, orientation_key: upright, sequence: 7 }
  - { id: 0192f3b2-0001-7000-8000-000000000008, role: jumper, position_key: null, card_ref: rws-1909/major-17, rotation_deg: 0, orientation_key: upright, sequence: 8 }
cast: null
mentions: [0192f3a0-aaaa-7bbb-8ccc-ddddeeeeffff]
tags: [project-lighthouse, timing]
attachments: ["sha256:9f2c…"]
privacy: private
revision: 1
created_at: "2026-10-31T17:52:10+08:00"
updated_at: "2026-10-31T17:52:10+08:00"
---

# Horseshoe — Project Lighthouse beta timing

Querent: self · Mentions: [[entities/project-lighthouse]]

## Question

Should I push Project Lighthouse to a public beta before the end of the year, or hold it until the platform migration is done?

## Notes

Team is tired after the migration. Stakeholders are asking for visible progress.

## Interpretations

<!-- interpretation id=0192f3b3-0000-7000-8000-000000000001 author=llm provider=anthropic model=claude-fable-5-1 template=tpl.standard-tarot@1 bundle=sha256:3a7d… revision=1 channel=paste status=accepted created=2026-10-31T18:05:00+08:00 -->
(Pasted interpretation body in Markdown, exactly as received, trailer removed.)

```json
{
  "seshatlas_trailer": 1,
  "summary": "A partial, staged beta is favoured over an all-or-nothing launch.",
  "themes": ["pacing", "visibility", "team fatigue"],
  "card_notes": [{ "position": "advice", "card": "Temperance", "note": "Blend the two options: a limited beta." }],
  "advice": ["Run a closed beta with two friendly teams before year end; keep the public date open."],
  "predictions": [{ "text": "Stakeholder pressure eases once something visible ships.", "horizon": { "kind": "relative", "relative": "4-6 weeks" }, "confidence": 0.6, "check_in_after_days": 35 }],
  "questions_for_querent": ["Who are the stakeholders asking for a demo, and what do they actually need to see?"],
  "cards_referenced": ["Eight of Pentacles", "Two of Swords", "The Moon", "Five of Wands", "Queen of Swords", "Temperance", "Three of Cups", "The Star"],
  "flags": []
}
```
<!-- /interpretation -->

## Follow-ups

<!-- followup id=0192f3c0-0000-7000-8000-000000000001 prediction=0192f3b4-0000-7000-8000-000000000001 recorded=2026-12-05T09:00:00+08:00 outcome=partly rating=4 -->
Closed beta went to two teams on 2026-11-28; pressure eased for the platform team but product still wants a public date.
<!-- /followup -->
````

---

## Appendix D. Terms used in this document (for the implementing agent)

These terms appear as-is in UI text and this spec. Meanings are given here so the agent models them correctly; do not transliterate or translate them in the product.

| Term | What it denotes in this system |
|---|---|
| 紫微斗数 | A Chinese astrology system producing a 12-palace chart from birth data. Provider id `ziwei`. |
| 排盘 | Computing a chart (the act the `ziwei`/`bazi` providers perform). |
| 命盘 | The natal chart produced by 排盘. |
| 十二宫 / 主星 / 辅星 / 杂曜 / 四化 | The twelve palaces and the star/transformation data in a 命盘; rendered as a table. |
| 命主 / 身主 / 五行局 | Chart-level attributes output by iztro. |
| 大限 / 流年 / 流月 / 流日 / 流时 | Decadal / yearly / monthly / daily / hourly periods; prompt variables `ziwei.decadal`, `ziwei.yearly`, `ziwei.monthly`, `ziwei.daily`. |
| 八字 | Four Pillars system; provider id `bazi`. 四柱 = the four pillars, 日主 = day master, 十神 = ten relations, 大运 = major luck periods. |
| 农历 | Chinese lunisolar calendar date (provider `lunar`). 闰月 = leap month. |
| 干支 | Stem-branch cycle label for year/month/day/hour. |
| 时辰 | Two-hour period index 0–11 (子 … 亥) required by `ziwei`/`bazi`. |
| 真太阳时 | True solar time correction (longitude-based) option for charts. |
| 节气 / 立春 | Solar terms; 立春 is one possible year boundary for charts. |
| 生肖 | Zodiac animal of the year. |
| 卦 / 卦辞 / 爻辞 | Hexagram / hexagram text / line text (I Ching). 周易 = the classic itself. |
| 正位 / 逆位 | Upright / reversed labels in zh locales. |
| 韦特塔罗 | The Rider–Waite(–Smith) tarot in zh-CN naming. |
| 牌阵 | Spread. |
| 亮度 / 庙旺得利平不陷 | Brightness grade of a star in a palace, one of seven labels; a table in a 紫微 chart-data pack (§12.8). |
| 藏干 / 纳音 / 十二长生 | Hidden stems of a branch, the sound-element name of a 干支 pair, and the twelve life stages against the 日主; tables in a 八字 chart-data pack (§12.8). |
| 派别 / school | A named combination of tables and conventions in a chart-data pack (§12.8). |

---

_End of specification._
