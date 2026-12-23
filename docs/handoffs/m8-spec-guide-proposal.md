# M8 proposal for SPEC.md: the guide pack kind

Status: proposal for the owner, drafted 2026-11-08. **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched
(AGENT-RULES, "Files you must not damage"). Source plan: `docs/ideas/m8-beginner-mode.md` (the owner accepted every default on 2026-11-06,
question 1 = a: a new `guide` pack kind), and `docs/ideas/m8-5-learners-section.md` for the reserved `lessons/` place.

How to use this file: each edit below says **where** it goes and gives the **exact text**. Every "replace" has an `old` string that occurs
exactly once in the current SPEC.md; every "insert" names the one line it follows. The edits are independent of each other, so they can be
applied in any order. The last section ("Validation") shows that the whole set was applied to a **copy** of SPEC.md and checked.
The code fences below use four backticks because the pasted text contains three-backtick blocks. Paste only what is inside them.

## Summary

| Edit | Where | What | Needed? |
|---|---|---|---|
| E1, E2 | §4 Glossary | `guide` in the Pack row; rows "Guide pack" and "Beginner mode" | Vocabulary; optional |
| E3, E4 | §1.2 and P4 | Guide packs and guide text join the lists of what is data | Optional |
| E5 | §5.13 Settings | `beginner_mode`, `help_asked_at`, `guide_packs` | Needed once the new section exists |
| E6 | §6.1 | `guide.yaml` among the manifest names | Needed |
| E7 | §6.8 | Pointer to the guide checks | Needed |
| **E8** | **§6.10 (new)** | **The guide pack: layout, fields, P2 rule, validation, four example files** | **The core** |
| E9 | §14.2 | Where the new settings live | Needed with E5 |
| E10 | §14.3 | `guides/` in the mirror layout | Needed (it is the only change the mirror needs) |
| E11 | §15 | Negative and lint fixtures for guides | Optional |
| **E12** | **§16** | **The new text of the M8 row** | **Needed** |
| E13 | §16 | One sentence in the numbering note about the slice names | Recommended |
| E14 | Appendix A.11 | The checking script also checks the guide examples | Needed |
| **E15** | **Appendix A.12 to A.14** | **The three JSON Schemas** | **The core** |

Also, outside SPEC.md and not owner files: a 3-line change to `validate_spec_blocks.py` (section "Script change") so that the
checker validates the guide examples. The orchestrator can apply it. Without it the script still passes but skips the guide examples.

Not changed, on purpose: §17 (no new open question: every question of the plan is already answered); the M8.5 row (not renumbered);
§11 MCP (nothing is exposed, §6.10 says so); §12 (providers); A.1 `common.v1.json` (see open point 3).

## The edits, in SPEC order

### E1. Section 4 Glossary: the Pack row

**Where:** §4 Glossary, the row `| **Pack** |`.

**Replace** (this text occurs once in SPEC.md):

````text
| **Pack** | Any installable unit of content: deck, overlay, spread, method, prompts. |
````

**with:**

````text
| **Pack** | Any installable unit of content: deck, overlay, spread, method, prompts, guide. |
````

### E2. Section 4 Glossary: two new rows

**Where:** §4 Glossary, directly after the row that starts `| **Personal annotation** |`.

**Insert after** the one line that starts `| **Personal annotation** |`. Insert directly below it, with no blank line.

````markdown
| **Guide pack** | The pack of words about a tradition (§6.10): glossary terms (what a word is) and background entries (where a thing comes from, with sources). Never interpretation (P2). Several guide packs MAY serve one scope; the person chooses the active one. |
| **Beginner mode** | A setting, off by default, that adds small (i) buttons with a short explanation of a term and a collapsed Background on cards, decks, spreads and methods. The text comes from guide packs (§6.10) and the app's own help (§16, M8). |
````

### E3. Section 1.2: the Structure row

**Where:** §1.2 table, row `| **Structure** |`, last cell.

**Replace** (this text occurs once in SPEC.md):

````text
method packs, prompt packs |
````

**with:**

````text
method packs, prompt packs, guide packs |
````

### E4. Principle P4

**Where:** §2, P4, first sentence.

**Replace** (this text occurs once in SPEC.md):

````text
Decks, cards, meanings, spreads, orientation models, method data and prompt blocks are packs (§6)
````

**with:**

````text
Decks, cards, meanings, spreads, orientation models, method data, prompt blocks and guide text (§6.10) are packs (§6)
````

### E5. Section 5.13: the Settings row

**Where:** §5.13 table, row `| **Settings** |`, between "chart choices" and "the MCP switch".

**Replace** (this text occurs once in SPEC.md):

````text
chart choices (`charts`, §12.8), the MCP switch (default off, §11.1)
````

**with:**

````text
chart choices (`charts`, §12.8), Beginner mode (`beginner_mode`, default off, and `help_asked_at`, the time the first-run question was answered, §6.10), the active guide pack per scope (`guide_packs`, §6.10), the MCP switch (default off, §11.1)
````

### E6. Section 6.1: manifest names

**Where:** §6.1, first bullet, the list of manifest names.

**Replace** (this text occurs once in SPEC.md):

````text
`method.yaml`, `prompts.yaml`. A `pack.yaml` MAY wrap
````

**with:**

````text
`method.yaml`, `prompts.yaml`, `guide.yaml`. A `pack.yaml` MAY wrap
````

### E7. Section 6.8: semantic checks

**Where:** §6.8, second bullet ("Semantic checks beyond schema"), end of the sentence.

**Replace** (this text occurs once in SPEC.md):

````text
overlays reference existing card keys (warning if the target deck is not installed).
````

**with:**

````text
overlays reference existing card keys (warning if the target deck is not installed); for guide packs, the checks of §6.10.
````

### E8. New section 6.10 Guide pack (with the example files)

**Where:** §6, after the last bullet of §6.9 (the line that starts `- Bundles never include images unless`) and before the `---` that precedes `## 7. Example packs`.

**Insert after** the one line that starts `- Bundles never include images unless`. Leave one blank line between it and the inserted text, and one after.

````markdown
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
````

### E9. Section 14.2: where the settings are

**Where:** §14.2, in the paragraph that lists the SQLite tables (it starts "users (single row in v1)"), the sentence "The settings row also carries the MCP switch ...".

**Replace** (this text occurs once in SPEC.md):

````text
the active method pack per adapter (`method_packs`) and the redaction options are groups of the settings document (§5.13).
````

**with:**

````text
the active method pack per adapter (`method_packs`), the active guide pack per scope (`guide_packs`) and the redaction options are groups of the settings document (§5.13), and `beginner_mode` and `help_asked_at` are fields of it.
````

### E10. Section 14.3: the mirror layout

**Where:** §14.3, the layout block, directly after the line `    methods/<id>@<version>/...`.

**Insert after** the one line that starts `    methods/<id>@<version>/...`. Insert directly below it, with no blank line.

````markdown
    guides/<id>@<version>/...
````

### E11. Section 15: Packs tests

**Where:** §15, the **Packs** bullet.

**Replace** (this text occurs once in SPEC.md):

````text
77-card `tarot-78` deck, spread with duplicate position keys) fail with specific error codes.
````

**with:**

````text
77-card `tarot-78` deck, spread with duplicate position keys) fail with specific error codes. Guide packs (§6.10) add negative fixtures for an HTML tag in a body, a source URL that is not https, an unresolved `see` or `target`, a `disputed` entry without a source that reports the dispute, a `reviewed` item without a name and text over its limit, and fixtures for the P2 lint; every built-in guide validates with zero warnings.
````

### E12. Section 16: the M8 row

**Where:** §16 table, the whole row that starts `| **M8 Beginner mode** |` (one line; replace it, keep the rows around it).

**Current line (replace all of it):**

````text
| **M8 Beginner mode** | A toggle: info icons with accessible tooltips throughout; backstories for cards, spreads and methods as pack content (glossary packs); en, zh-CN, zh-TW | Toggle off shows no helper UI; tooltips keyboard-reachable; no app-written interpretation (P2) |
````

**New line:**

````text
| **M8 Beginner mode** | A toggle, off by default and asked once at the end of first-run setup: small (i) buttons that open a short explanation of a term (a toggletip: click, tap, Enter or Space; no hover and no `title`), a glossary page that is always reachable, and a collapsed Background (history and sources, each entry with its certainty) on cards, decks, spreads and methods. Explanations of the app itself stay in the interface catalogs. Terms of a tradition and backstories are content of a new pack kind, the guide pack (§6.10, Appendix A.12 to A.14): several per scope, the person chooses, validated with a P2 lint; the built-in guides are written in `en` and `zh-CN` (`zh-TW` converted) by an agent from cited sources and shown as drafts until the owner signs off each tranche. Built in the slices M8.0 to M8.6 of its plan (`docs/ideas/m8-beginner-mode.md`): switch and (i); guide kind; app help; card-tradition glossaries; chart glossaries; backgrounds in two tranches | Toggle off shows no helper UI and makes no guide request; every (i) is keyboard-reachable, announces its text and keeps focus; at most 8 (i) per route at 1280 px; an invalid guide is refused with a code and the built-in guides validate with zero warnings; every background entry has a source and a certainty; guide text never enters a bundle, an export or an MCP response; no app-written interpretation (P2) |
````

### E13. Section 16: the numbering note

**Where:** §16, the paragraph that starts `Numbering:`, after the sentence about M8.5 and MRE.

**Replace** (this text occurs once in SPEC.md):

````text
Also on 2026-11-06, M8.5 (learners' section) and MRE (reverse engineer) were added; neither is started.
````

**with:**

````text
Also on 2026-11-06, M8.5 (learners' section) and MRE (reverse engineer) were added; neither is started. The build slices of M8 are named M8.0 to M8.6 in its plan (`docs/ideas/m8-beginner-mode.md`); they are steps of the M8 milestone, not milestones, and the slice called M8.5 there (backgrounds, tranche 1) is not the Learners' section.
````

### E14. Appendix A.11: checking the examples

**Where:** Appendix A.11, the one paragraph, inside the sentence that ends `...Lenormand inset uniqueness, I Ching fixtures).`

**Replace** (this text occurs once in SPEC.md):

````text
I Ching fixtures). It MUST pass before this document is edited further;
````

**with:**

````text
I Ching fixtures). The guide examples of §6.10 are checked the same way, against A.12 to A.14; the guide checks that a schema cannot express (unique ids, resolving `see` and `target`, the Markdown subset, locale parity, the P2 lint) belong to `seshatctl pack validate` only. It MUST pass before this document is edited further;
````

### E15. Appendix A.12 to A.14: the three guide schemas

**Where:** Appendix A, after the A.11 paragraph (its last line starts `` `validate_spec_blocks.py` ``) and before the `---` that precedes `## Appendix B`.

**Insert after** the one line that starts `` `validate_spec_blocks.py` (delivered alongside ``. Leave one blank line between it and the inserted text, and one after.

````markdown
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
````

## Script change (not an owner file)

`validate_spec_blocks.py` has a fixed table of schema ids. Without these lines it ignores the new documents (it still passes). Diff against the
current file, tested on the copy (`problems: 0`, and it then validates 2 guide, 1 guide-terms and 1 guide-background document):

````diff
@@ docstring, check 3 @@
-     the matching Appendix A schema (deck, meanings, overlay, spread, prompts, method, entity);
+     the matching Appendix A schema (deck, meanings, overlay, spread, prompts, method, entity,
+     guide, guide-terms, guide-background);
@@ KIND_TO_SCHEMA @@
     "seshatlas/entity/v1": "entity.v1.json",
+    "seshatlas/guide/v1": "guide.v1.json",
+    "seshatlas/guide-terms/v1": "guideterms.v1.json",
+    "seshatlas/guide-background/v1": "guidebackground.v1.json",
     "seshatlas/reading/v1": "reading.v1.json",
````

## Open points for the owner

Things I had to decide where the plan was silent or not machine-checkable. Each has my recommendation; the text above already follows it.

1. **Section number.** 6.10, after 6.9 Licensing. Putting it after 6.7 (beside the other pack kinds) would renumber 6.8 and 6.9, which other
   documents cite. Recommend 6.10.
2. **Schema file names.** `guide.v1.json`, `guideterms.v1.json`, `guidebackground.v1.json`: the extractor's regex allows only `[a-z0-9.]` in a
   file name, so no hyphen. The document ids keep the hyphen (`seshatlas/guide-terms/v1`, like `seshatlas/method-data/v1`). If you prefer
   `guide-terms.v1.json`, the fix is one character class in `scripts/extract-schemas.mjs` (not an owner file); the SPEC text would change in two headings (A.13, A.14), two `$id`s and one prose sentence, and the three lines of the script table below.
   Recommend keeping the names.
3. **Where the shared definitions live.** `source`, `review`, `termId`, `scope`, `namespace` and `packTarget` are defined once, in A.12
   (`guide.v1.json`), and A.13 and A.14 `$ref` them. The alternative is to add them to A.1 `common.v1.json`. I kept A.1 untouched so that the
   ten existing schemas stay byte-identical and the edit is purely additive. If the M8.5 lessons file (which will reuse `source` and `review`)
   makes them truly common, they can move to A.1 then. Recommend A.12.
4. **`namespaces` and how a term id finds its scope** (not in the plan). The plan has namespaced ids (`planet:mars`, `ziwei-star:紫微`,
   `tarot:arcana`) and "the chosen guide for the scope", but no rule that says which scope owns `planet:`. Options: (a) a table in code;
   (b) the guide says which namespaces it defines (optional `namespaces`, default `[scope]`), and the scope of an id is the scope of the guide that
   lists it. I wrote (b): it needs no hidden table and a custom-scope guide just works. Cost: one optional field and one validator rule.
   Recommend (b).
5. **Entry `id`.** The plan's example entry has none. Locale parity ("an id in `en` missing in `zh-CN`") and a stable deep link need one for
   entries, so `entries[].id` is required (`^[a-z0-9][a-z0-9-]{0,62}$`, unique in the file). Recommend keeping it.
6. **Sources, made checkable.**
   - `disputed` "has a source that names the dispute": a validator cannot read prose, so a source carries `reports_dispute: true` and the schema
     requires at least one such source on a `disputed` entry.
   - `quote`: the plan says "public domain or `quote_licence` given". I made `quote_license` required with `quote` (value `public-domain` or an
     SPDX id), and spelled it `license` like the rest of the SPEC (the plan wrote `licence`).
   - `accessed` needs a `url`; `url` matches `^https://`. Dates are quoted strings in YAML (`"2026-11-05"`), so that every YAML reader gets a string.
   Recommend keeping all three.
7. **`review`.** Optional (the plan's table does not say). No `review` means no badge, so a hand-written third-party guide is not branded a
   draft; built-in guides MUST carry it (a repository test, not a validator rule). `reviewed` needs `checked_by` and `date`. The plan has one name
   field (`checked_by`), which has to serve both the independent citation pass (plan 5.2 rule 6) and your sign-off. If you want both recorded, add a
   `reviewed_by` field (one more property in A.12). Recommend the single field until M8.6.
8. **`targets`: warning or error?** The plan says a missing target is a warning. I kept that for a pack that is not installed, a pack outside
   its `range`, and a card or position key the installed pack lacks (decks drift between versions and a guide must still install). I made one
   thing an error: a background entry that names a pack not listed in the guide's own `targets` (an inconsistency inside the guide, trivial for
   the author to fix). Recommend as written.
9. **Links.** The plan's Markdown subset says `http` and `https`, its validator list says "https only". I allowed `https`, and a plain `http`
   link in a body gives a warning (built-ins therefore use https). A source `url` must be https (schema). If you want `http` forbidden in bodies
   too, change that one warning to an error.
10. **Which guide answers.** The plan gives the chain (chosen guide, built-in guide, app catalogs) for terms. I applied it per term id and per
    entry target, and said how an entry target finds its scope: the `system` of a deck, `spreads` for a spread or position, the `adapter` of a
    method, the namespace's scope for a term. Consequence to know: a guide for a third-party deck (a Kipper deck, say) shows its backgrounds only
    while it is the active guide of its scope (`lenormand`); the built-in guide still answers every item the active one lacks. The alternative is
    to consult every enabled guide whose `targets` name the pack. Recommend the plan's chain; revisit if it proves awkward.
11. **Reserved folders.** The plan asked for `lessons/`. The M8.5 plan also names a `sandbox` file (sample people), so `sandbox/` is reserved in
    the same sentence. M8 ignores both and the validator warns about any file there. Their content is not specified.
12. **P2 lint.** Fields linted: `term`, `short`, `title`, `body`. Not linted: `sources[].quote` (it is a quotation, not the app's voice). There
    is no way to silence a hit, because built-ins must have zero warnings: a classical quotation inside a body blockquote that contains "you" or
    "will" has to be rephrased or moved to `sources[].quote`. Recommend this; it keeps the rule simple and the lint honest.
13. **Slice names.** The plan's slices M8.5 (backgrounds, tranche 1) and M8.6 collide in name with the roadmap row "M8.5 Learners' section".
    E12 and E13 handle it inside SPEC: the row says "the slices M8.0 to M8.6 of its plan", and the numbering note says they are steps, not milestones.
    Cleaner: rename the **slices only** when the plan is next edited, to **M8-S0 to M8-S6** (S0 switch and (i), S1 guide kind, S2 app help,
    S3 card-tradition glossaries, S4 chart glossaries, S5 backgrounds tranche 1, S6 backgrounds tranche 2 and sign-off). Then in E12 replace
    "Built in the slices M8.0 to M8.6 of its plan" with "Built in the slices M8-S0 to M8-S6 of its plan", and E13 shrinks to nothing (drop it).
    The roadmap row M8.5 is not renumbered either way.
14. **Optional extras not in the edits.** The header `Revisions` line could get a sentence such as "0.3.1 (date): adds the guide pack kind (§6.10,
    Appendix A.12 to A.14) for M8"; the version and date are yours to set. E1 to E4 and E11 are vocabulary and test notes and can be skipped without
    breaking anything else.
15. **Names already in the code.** `beginner_mode` (optional boolean) and `help_asked_at` (optional timestamp) already exist in
    `packages/core/src/domain/settings.ts` (commit 0a6f17b; M8.0 is being built), and E5 uses those names. `guide_packs` does not exist yet.

## What M8.1 must do once the SPEC is applied (code, not SPEC)

For the implementer, so nothing here is a surprise:
- `corepack pnpm schemas:sync` writes the three new files; `schemas:check` is stale until it is run.
- `packages/core/scripts/gen-types.mjs`: add the three kinds to `KINDS` and **add `date` to `addFormats(ajv, ['uri'])`**. With `strict: true`
  Ajv refuses `format: "date"` until it is registered (checked: `unknown format "date" ignored in schema ... guide.v1.json#/$defs/source/properties/accessed`).
- `PACK_KINDS`, `PACK_FOLDERS` (`guide: 'guides'`, to match E10), the mirror `INSTALL_ORDER`, and the `guide_packs` settings group.
- When `guide` joins `PACK_KINDS`, `packages/core/src/packs/spec-blocks.test.ts` starts validating the §6.10 `guide.yaml` examples as whole packs;
  they are excerpts (no `terms/` files next to them), so the test needs the same tolerance it already has for `FILE_MISSING`.
- The guide validator in code (Markdown subset, `see` and `target` resolution, parity, P2 lint) does not exist yet; §6.10 and A.12 to A.14 are its contract.

## Validation (done on a copy; nothing written to the repository)

Scratch directory: `$S` = `/private/tmp/claude-501/-Users-kwongtn-seshatlas/ffb0d3ec-9d66-46e2-81b9-ba8e2df2748f/scratchpad/specdraft/`
(it holds `work/` with the copies, `apply.py` + `edits.py` that apply E1 to E15 and write this file's text from the same strings, a Python
venv with pyyaml, jsonschema 4.25.1 and referencing, and `ajvcheck.mjs`). Repository files written: this proposal only.
After the run, `cmp` shows `/Users/kwongtn/seshatlas/SPEC.md` identical to the copy taken at the start.

| # | Command (run in `$S` unless noted) | Result |
|---|---|---|
| 1 | Baseline: `cp` SPEC.md, `scripts/extract-schemas.mjs`, `validate_spec_blocks.py`, `package.json` to `work/`; in `work/`: `node scripts/extract-schemas.mjs` and `../venv/bin/python -I validate_spec_blocks.py SPEC.md` | `wrote 10 schemas`, all 10 byte-identical to `/Users/kwongtn/seshatlas/schemas/`; `problems: 0` |
| 2 | `python3 apply.py` (applies E1 to E15 to `work/SPEC.md`; every `old` string and anchor is asserted to occur exactly once) | all 15 edits applied; 3753 to 4170 lines |
| 3 | in `work/`: `node scripts/extract-schemas.mjs`, then `node scripts/extract-schemas.mjs --check` | `wrote 13 schemas` (3 new: `guide`, `guideterms`, `guidebackground`), the 10 old ones still byte-identical; `checked 13 schemas` |
| 4 | in `work/`: `../venv/bin/python -I validate_spec_blocks.py SPEC.md` with the patched script | exit 0, `problems: 0`; fenced blocks yaml 28 to 32, json 15 to 18, text 7 to 8; typed documents now include `seshatlas/guide/v1: 2`, `guide-terms/v1: 1`, `guide-background/v1: 1`; all 13 schemas found and valid Draft 2020-12 |
| 5 | the same script, **unpatched** (`/Users/kwongtn/seshatlas/validate_spec_blocks.py work/SPEC.md`) | `problems: 0` (the guide examples are simply not schema-checked) |
| 6 | `node ajvcheck.mjs work/schemas fromspec/*.yaml:...` on the four example files **extracted from the copy's §6.10**. It builds Ajv2020 with the options of `createAjv` in `packages/core/scripts/gen-types.mjs` (`strict: true`, `strictRequired: false`, `allErrors: true`, formats `uri`) plus `date`; the script imports Ajv and yaml from `/Users/kwongtn/seshatlas/packages/core/node_modules` by absolute path | `ok` for `guide.yaml` (tarot-terms), `terms/en.yaml`, `guide.yaml` (lenormand-background), `background/en.yaml` |
| 7 | the same script on 53 deliberately invalid documents (`frag/neg-*.yaml`: 21 terms, 16 background, 16 manifest): text over each limit, newline in `short`, http URL, `accessed` without `url`, `quote` without `quote_license`, `reviewed` without `checked_by`, bad date, bad term id (no namespace, uppercase, space), `disputed` without `reports_dispute`, no sources, `kind: meaning`/`advice`, bad `certainty`, each malformed `target`, bad scope, empty or duplicate `locales`, `targets` of kind `overlay`, extra properties, missing required fields | 53 of 53 rejected, 0 unexpected passes |
| 8 | the repository's own `packages/core/src/packs/spec-blocks.test.ts`, copied to `vt/` with its imports made absolute and its SPEC path pointed at the copy; run with `node node_modules/vitest/vitest.mjs run --root $S/vt` from the repo | 25 passed on the copy, and 25 passed on the original SPEC (the new `guide*` documents are skipped because `guide` is not in `PACK_KINDS` yet) |

While drafting, strict mode caught one defect, since fixed in the A.14 text above: a `contains` without `"type": "array"` ("missing type array for keyword contains").

**Not checked, or only partly:**
- The history in the Lenormand example is the plan's illustrative text (marked as such). I did not check it against any source, and I did not read the German Wikipedia page. The first source (`Pack ATTRIBUTION.md`, Hechtel, Nuremberg, 1799) does agree with `packages/packs/decks/petit-lenormand-36/ATTRIBUTION.md`.
- The `tarot:arcana` gloss (Latin *arcanum*, 22 + 56 cards) is general knowledge, written as a neutral gloss, with no source cited, and it is marked `draft`.
- The validator rules that JSON Schema cannot express (Markdown subset, `see` and `target` resolution, locale parity, namespaces, the P2 lint and its word lists) are specified in §6.10, but no code implements them, so none was run. Only the schema part is tested.
- `corepack pnpm schemas:check` and `corepack pnpm check` in the repository were not run (they would read the real SPEC.md and `schemas/`, which I must not change). The TypeScript generation (`json-schema-to-typescript` on `oneOf` targets) was not tried.
- `pack.yaml` with `contents: [ { kind: guide, ... } ]` is only prose; no check reads it.
- Only the `en` locale is exampled; the zh-CN rules (script, `lang`) are not exercised.
