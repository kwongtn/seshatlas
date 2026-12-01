# Guide packs: a guide for pack authors

A guide pack carries **words about a tradition**: what a term is (a glossary) and where a thing comes from (a background, with sources). Beginner mode shows them on request, as a
small (i) button with a short explanation and as a collapsed "Background" on decks, spreads and methods. A guide is reference content. It **never carries interpretation**: it says what
a word means in the tradition and where a thing came from, never what a card, star or placement means for this person. Meanings stay in deck packs and overlays, written by a person.
The contract is SPEC section 6.10 and Appendix A.12 to A.14; the decisions are in ADR-0079. Several guides can serve one scope (tarot, lenormand, ...); **Settings** lets the person choose the
active one, and the built-in guide of the scope answers whatever the chosen one does not have. Installing or updating a guide never changes that choice.

## Layout

```text
lenormand-background/
  guide.yaml
  ATTRIBUTION.md              # optional, recommended: your sources and licences
  terms/
    en.yaml
    zh-CN.yaml                # zh-TW.yaml is optional and may be partial
  background/
    en.yaml
  lessons/ and sandbox/       # reserved for a later milestone: a file there only warns
```

A guide has `terms/`, `background/` or both, and **no images**. A `pack.yaml` may ship a guide beside its deck (`contents: [{ kind: deck, path: ./deck }, { kind: guide, path: ./guide }]`).
Every locale in `locales` needs a `terms/<locale>.yaml` or a `background/<locale>.yaml`, and no file may be for a locale you did not list.

## Fields

`guide.yaml`: `schema: seshatlas/guide/v1`, `id`, `version`, `name`, `license` (an SPDX id is required), `scope` (`app`, `tarot`, `lenormand`, `runes`, `playing-cards`, `iching`, `ziwei`, `bazi`,
`western-astrology`, `mesoamerican`, `feng-shui`, `vedic`, `numerology`, `hebrew`, `kp`, `human-design`, `spreads`, or your own lowercase id), `locales`, and optionally `namespaces` (default `[<scope>]`), `targets` (`{ kind: deck|spread|method, id, range? }`), `description`,
`publisher`, `authors`, `homepage`, `private`, `export_policy`, `requires`.

`terms/<locale>.yaml`: `schema: seshatlas/guide-terms/v1`, `guide` (your guide's `id`), `locale` (the file name), and `terms`, a map from a term id to:

| Field | Rule |
|---|---|
| `term` | The word as printed, 1 to 80 characters, plain text. |
| `short` | 1 to 200 characters of plain text on one line. This is what the (i) shows. |
| `body` | Optional, up to 1,200 characters, Markdown subset (below). |
| `aliases`, `see` | Up to 20 each. `see` lists term ids of the same file. |
| `sources`, `review` | Below. |

A term id is `<namespace>:<name>`: `tarot:arcana`, `planet:mars`, `ziwei-star:紫微`. The namespace must be one your guide lists (`namespaces`, or its scope). A YAML key that contains `:` may need quotes.

`background/<locale>.yaml`: `schema: seshatlas/guide-background/v1`, `guide`, `locale`, and `entries`, each with `id` (unique in the file; the same id in another locale is the same entry), `target`
(`{ kind: deck, id }`, `card` with `deck` and `key`, `spread`, `position` with `spread` and `key`, `method`, or `term` with `id`), `title` (1 to 80 plain characters), `kind` (`history`, `provenance`,
`culture`, `iconography`, `etymology`, `method`; there is no `meaning` and no `advice`), `certainty`, `body` (1 to 2,000 characters), `sources` (at least one) and `review`. Every deck, spread or method
an entry is about must be listed in `targets`.

`certainty` is shown to the reader with the entry: `documented` (sources show it), `traditional` (told, not shown), `disputed` (sources disagree: say the positions and who holds them, and give at least
one source `reports_dispute: true`), `unknown` (no origin is known, and the entry says so).

## Markdown subset

Paragraphs, `*emphasis*`, `**strong**`, bulleted and numbered lists, `> blockquotes` and links `[text](https://...)`. **Refused:** HTML (a `<` that starts a tag, also `<https://...>`), headings, images, tables,
code (backticks), horizontal rules, reference-style links, and any link that is not `https` (`mailto:`, relative links, other schemes). A plain `http` link only warns. A bare URL is plain text.
Limits count characters, so 80 Chinese characters fit in 80.

## Sources and review

A source is `cite` (1 to 300 characters: the edition and page or section, or a URL with the date you read it), `url` (https only), `accessed` (`"YYYY-MM-DD"`, only with a `url`), `quote` (up to 300
characters, only with `quote_license`: `public-domain` or an SPDX id) and `reports_dispute`. A quotation is short; never copy a published text.

`review` is `{ status: draft | reviewed, drafted_by: agent | human, checked_by?, date }`. `reviewed` needs `checked_by` (a name) and the date of the sign-off. A draft shows a "Draft, not yet reviewed" badge.
Without `review` there is no badge, so a guide you wrote yourself is not branded a draft. Built-in guides carry it on every item.

## The P2 boundary: what you may write

| | (a) Glossary term | (b) Background | (c) Interpretation |
|---|---|---|---|
| Answers | What is this word or sign? | Where did this come from? Who made it? How was it used? | What does it mean for this person, now? |
| True of | Any chart or reading | The thing, in the past or in a tradition | This person's cards, chart or question |
| Who may write it | A guide author | A guide author, with sources | A person; a deck's `meanings`; never the app |
| Example | "Reversed: a card laid upside down, or rotated into the reversed band." | "Smith drew the scenes of the minor cards, which earlier decks did not have." (if sourced) | "Reversed cards mean blocked energy." **Forbidden in a guide.** |

**Tests for each sentence.**

1. Would it be equally true for anyone who draws or charts this? If it changes with the person, it is interpretation (c).
2. Does it say "will", "should", "signals", "indicates for you", "good", "bad", "strong" or "weak" about a card, star or placement? Then it is (c).
3. Is it a claim about the past or a tradition, with a source? Then it is (b), and it needs the source.
4. Symbolism is allowed only as an **attributed report** ("Waite wrote that the dog stands for ...", with the citation), never in the app's voice, and only when the symbolism is itself history.
5. Names: the **literal gloss of a name** is (a) ("夫妻宫: the 'spouse palace'"). The traditional subject matter of a house or palace ("the 7th house governs partnerships") is the tradition's interpretation (c).
6. Stars and planets: category, position rules and calculation only ("a 主星, placed by the 紫微 chain"). Not their "nature".

**Rules for sources (agent or human drafters).** Never invent history: a sentence with no source you actually read is deleted, not softened. Cite precisely, prefer primary or scholarly sources (an encyclopaedia is a
pointer to them, not the source), use your own words. Label the certainty of every entry; for a disputed topic state each position and who holds it, and give no verdict. Prefer dates, makers, editions and named
texts. Write a Chinese guide from Chinese sources, not by translating the English. A second pass, by someone who is not the drafter, checks that each citation resolves and supports its sentence (`checked_by`).

## The lint

`seshatctl pack validate` runs a **heuristic** over `term`, `short`, `title` and `body` (not over a quotation in `sources`): second person ("you", "your", 你, 您), predictive modals ("will", "should", "going to",
将会, 应该, 会) and value words ("lucky", "favourable", "auspicious", 吉, 凶, 好运). A hit is a **warning** (`GUIDE_P2_LINT`), never an error, and it names the field and the word. It catches a slip, not an intention, so
a clean run proves nothing. A hit has no switch to silence it: rephrase the sentence, or move a quotation to `sources[].quote`. The word lists are data (`packages/core/src/guides/p2-words.ts`).

## Validate

```sh
corepack pnpm --filter @seshatlas/cli seshatctl pack validate path/to/lenormand-background          # a folder
corepack pnpm --filter @seshatlas/cli seshatctl pack validate lenormand-background.zip --json       # a zip, as JSON
```

Exit code `0` is ok, `1` warnings only, `2` errors (errors block the install). A guide that passes lists its **drafts**, per file, for sign-off. Without the installed packs the command cannot tell that a deck in
`targets` is missing, or that a card key does not exist; the app checks that at install and warns (`GUIDE_TARGET_DORMANT`, `GUIDE_TARGET_RANGE`, `GUIDE_TARGET_KEY_UNKNOWN`) without refusing. Import the folder as a zip
in **Settings > Packs** to install it. Examples that validate: `fixtures/packs/valid/guide-terms` and `guide-background`; the faults the validator refuses, one per folder: `fixtures/packs/invalid/guide-*`.

## Built-in guides (for the project's own guides)

The app's own guides live in `packages/packs/guides/<id>/`, in the layout above plus an `ATTRIBUTION.md` that lists every source and its licence (required for a built-in). They install at boot as `source: builtin`, like the built-in decks and methods: once for a given content, and a changed guide arrives as a new `version` beside the old one. The server build copies the folder into `dist/`, so a read-only image has them too. The decisions are in ADR-0082. Seven of them serve the calendar, cycle, number and table diagrams (MM.D, all `review: draft`, structural text only): `mesoamerican-glossary` (scope `mesoamerican`, namespace `meso`, 19 terms), `feng-shui-glossary` (scope `feng-shui`, namespace `fengshui`, 19 terms; 1.1.0 adds `mountain` for the ring of the 24 mountains), `vedic-glossary` (scope `vedic`, namespace `vedic`, 8 terms, `bindu` and `sarva` being the Ashtakavarga counts; the lords of a period reuse the `planet:*` and `point:*` ids of the Western guide), `numerology-glossary` (scope `numerology`, namespace `numerology`, 8 terms), `hebrew-glossary` (scope `hebrew`, namespace `hebrew`, 5 terms) and `kp-glossary` (scope `kp`, namespace `kp`, 5 terms: the four lords of a longitude and the cusp; there is no entry for a significator or a ruling planet because the app computes neither), and `human-design-glossary` (scope `human-design`, namespace `human-design`, 4 terms: centre, channel, gate and defined, as the centres and channels picture draws them; there is no entry for any name of the tradition, a type, an authority or a profile, because the pack and the app hold none). The Western guide (scope `western-astrology`) serves the seven names of the counts grid from 1.2.0 under two more namespaces, `element` (fire, earth, air, water) and `modality` (cardinal, fixed, mutable). Their term ids are the closed list in `docs/CHART-TERMS.md`.

- **One built-in guide per scope.** The merge chain names "the built-in guide of the scope", so a second one would never answer. Put the `background/` files of a tradition into its existing guide.
- **The gate is `packages/packs/guides.test.ts`:** zero errors and zero warnings (the P2 lint included), also against the installed decks; a `review` mark on every term and entry; at least one source on every term; the same term ids in every locale; an `ATTRIBUTION.md`. `seshatctl pack validate packages/packs/guides/<id>` must say "valid" with no warnings.
- **Every item ships as a draft.** `review: { status: draft, drafted_by: agent, date }`, until a person has read it and the item is changed to `reviewed` with `checked_by`.
- **Write in `en` and `zh-CN` only.** `zh-TW` is converted for display; add a `zh-TW` file only for text that must stay in its own script (a classical quotation).
- **Habits that worked in the first one (`tarot-glossary`):** one claim, one source you opened; define the word and stop; use the tradition's own word and say who uses which word; where authors differ, say so and name them; dictionary or encyclopaedia facts are restated, never copied; a quotation sits in `sources[].quote`, not in the text. The self-check table and the list of dropped terms are in `docs/handoffs/m83-pilot-status.md`.
