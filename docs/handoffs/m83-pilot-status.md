# M8.3 pilot status: built-in guides and the tarot glossary

Decision record: [ADR-0082](../adr/0082-built-in-guides.md). Authors' guide: `docs/GUIDE-PACKS.md` (last section). Plan: `docs/ideas/m8-beginner-mode.md` (sections 4, 5, 5.1, 5.2, 6).
Built 2026-11-08. SPEC.md, README.md and `schemas/` were not touched. M8 as a whole is NOT done: this is a pilot of the content slice, for the owner to judge quality and habits before the
other traditions are written. Nothing was placed on a screen (no `<Hint term="tarot:...">` yet).

## What shipped

- **Infrastructure** (commit `3b8a7e9`): `packages/packs/guides/<id>/` is a built-in root (`guidesDir`), installed at boot last as `source: builtin`, copied by the server build, gated by `packages/packs/guides.test.ts`,
  proven in the read-only image by `scripts/docker-guide-smoke.mjs`; `docs/GUIDE-PACKS.md` has a "Built-in guides" section.
- **Content** (commit `e689c7c`): one guide, `tarot-glossary` 1.0.0, scope `tarot`, terms only, `en` and `zh-CN`, **31 terms** (62 items), all `review: draft` by an agent, 1 to 5 sources each (84 source entries in `en`, 99 in `zh-CN`),
  `ATTRIBUTION.md`. `seshatctl pack validate` says valid with 0 errors and 0 warnings.
- **Tests adapted** (same commit and `5bc6906`): the four server guide tests and the M8.1b Playwright spec assumed there was no built-in guide; they now expect this one (see "What other areas must know").
- **Docs** (the docs commit): ADR-0082, this file, a dated section of `docs/WORDING-REVIEW.md`, the M8 row of `docs/IMPLEMENTATION.md`, one row in `packages/packs/README.md`.

## The sources

**Read and used** (each term lists the ones it rests on; the table in `ATTRIBUTION.md` has the licences):

- A. E. Waite, *The Pictorial Key to the Tarot* (Rider, 1922 printing), on English Wikisource: Preface, Parts I, II and III, and the title page; the sentences used were compared with the sacred-texts.com text (read on a mirror,
  because sacred-texts.com refuses the fetch). Every quotation in a `quote` field or in italics was checked by script to occur verbatim in that text.
- John McLeod, Pagat.com, "Card Games: Tarot Games".
- Dictionary.com entries (American and Collins text): tarot, arcana, arcanum, trump, suit, pentacle, knave, ace, pip, querent, layout.
- Sherryl E. Smith, Tarot Heritage: "English Occult Tarot 1880-1940", "The Rider Waite Smith Deck" (a secondary source by one historian, attributed as such in the text).
- Christiana Gaudet, newsletter "Seeking Clarity" (the one source for the clarifier; a practitioner, attributed as such).
- Chinese Wikipedia, 塔罗牌, 大阿尔克那, 小阿尔克那, 王牌 (usage only; the 塔罗牌 article warns of poor translation).
- Seshatlas itself: SPEC 5, 6.2, 6.3, 6.5; the `rws-1909` deck and its ATTRIBUTION; the web catalogs.

**Read, not used for any claim:** Tarot Heritage on the Tarot de Marseille, Justice, Strength and "Early Tarot 1420-1475"; Mary K. Greer's blog (search for clarifier and significator, and her Golden Dawn glossary); the English
Wikipedia wikitext of "Trionfi (cards)" and "Hermetic Order of the Golden Dawn" (pointers to the scholarship only).

**Could not open** (listed in `ATTRIBUTION.md` too): the Met essay by Tim Husband (bot checkpoint, then a 429), trionfi.com (TLS handshake failure), sacred-texts.com, Merriam-Webster, Collins direct, Britannica and hermetic.com (HTTP 403),
a primary text of *Book T* or Crowley's *777* (none found), and the printed standard works (Dummett; Dummett and McLeod; Depaulis). No Chinese book on tarot terms was found.
Effect: no term gives a date for the name *tarocchi* or *trionfi* (the sources I could read disagree on it), the Marseille numbering of Strength and Justice is not stated, and the Golden Dawn is described through one secondary source plus Waite's own words.

## Terms I dropped, and why

| Candidate | Why it is not there |
|---|---|
| Strength and Justice numbering (8 and 11 against 11 and 8) | The Marseille order rests on one encyclopaedia pointer; the Met essay that would back it could not be opened. Waite's own numbering is mentioned nowhere else. Candidate for the backgrounds tranche. |
| Jumper, "card that jumped out" (the wizard says so) | No source read defines it. |
| Tarocchi, Trionfi as terms of their own | Dates and first uses disagree between the sources I could read; trionfi.com did not open. The name's derivation is in `tarot:tarot`. |
| Queen, King, Deck, Shuffle, Cut | Plain words. Queen and King are in `tarot:court-card`; shuffle and cut are in `tarot:draw`. |
| Fool's Journey, elemental dignities, card of the day, yes/no reading, reversed-as-blocked, reading by colouring | These are ways of interpreting (the Fool's Journey is a story told about the majors), and cannot be defined without saying what the cards mean. |
| Waite's choice of a significator by hair and eye colour for each suit | It states the traditional subject matter of a suit. Only the fact that the rules differ between his methods is kept. |
| Element, planet, Hebrew letter, decan as terms | They belong to the astrology and Kabbalah guides (M8.4). The `correspondence` entry names them as kinds of pairing and defines nothing else. |
| Named spreads (Celtic Cross, three card, horseshoe) | The `spreads` guide of M8.3 (scope `spreads`). |
| Orientation, reading roles, meaning layers, pack | App concepts, already in the `help` catalog of M8.2 (`help.app.orientation`, `help.app.reading-roles`, ...). `tarot:upright`, `tarot:reversed`, `tarot:querent` and `tarot:reader` define the tradition's words and do not repeat them. |

## Self-check against the writer tests (plan 5.1), term by term

Legend: **y** passes; **-** does not apply; **b** a claim about the past or a tradition, which is allowed in a term only to name or place the word, and has its source (test 3). Test 1: true for anyone who draws or lays this. 2: no will,
should, signals, good, bad, strong or weak about a card, star or placement. 3: sourced. 4: symbolism only as an attributed report. 5: a name is glossed literally; no traditional subject matter. 6: no "nature" of a star or planet.

| Term | 1 | 2 | 3 | 4 | 5 | 6 | Sources and notes |
|---|---|---|---|---|---|---|---|
| tarot | y | y | b | - | y | - | Dictionary.com; Pagat |
| rws | y | y | b | - | y | - | Waite preface and title page; Tarot Heritage; pack ATTRIBUTION. The 1909 date rests on Tarot Heritage and the pack note |
| arcana | y | y | y | - | y | - | Dictionary.com; Waite headings |
| major-arcana | y | y | y | - | y | - | Dictionary.com; Waite (the Fool unnumbered). Names no card meaning |
| minor-arcana | y | y | y | - | y | - | Waite; Dictionary.com |
| trump | y | y | b | - | y | - | Pagat; Dictionary.com; Waite |
| suit | y | y | b | - | y | - | Dictionary.com; Pagat; Waite and zh.wikipedia for the two pairings, both `reports_dispute` |
| wands | y | y | y | - | y | - | Waite; Pagat; zh.wikipedia. "Batons is the Italian-sign name" is an inference by elimination (cups, swords and coins match, so batons is left), backed by zh.wikipedia |
| cups | y | y | y | - | y | - | Waite; Pagat. No "emotion" |
| swords | y | y | y | - | y | - | Waite; Pagat; zh.wikipedia. No "intellect" |
| pentacles | y | y | y | - | y | - | Waite; Dictionary.com; Pagat; zh.wikipedia. No "money" as meaning (Waite's alias *Money* is the suit's name) |
| court-card | y | y | b | - | y | - | Waite; Tarot Heritage (renaming). No court-rank subject matter |
| page | y | y | b | - | y | - | Waite (quoted); Dictionary.com |
| knight | y | y | b | - | y | - | Waite. The Tarot Heritage line that the Golden Dawn made the Knight "the most powerful court card" was removed: it is a strength claim |
| ace | y | y | y | - | y | - | Waite; Dictionary.com; pack |
| rank | y | y | y | - | y | - | The deck pack; Waite |
| pip-card | y | y | y | - | y | - | Dictionary.com; Waite |
| upright | y | y | y | - | y | - | Waite section 5; SPEC 6.3 |
| reversed | y | y | y | - | y | - | Waite sections 3 and 8; SPEC 6.2, 6.3. Says Waite gives each major a text under "Reversed", quotes none of it |
| querent | y | y | y | - | y | - | Dictionary.com; Waite |
| reader | y | y | y | - | y | - | Waite; app catalog |
| significator | y | y | b | y | y | - | Waite sections 7 and 8. A reported procedure; the hair-colour rules and any card's role are left out |
| clarifier | y | y | b | - | y | - | One practitioner (Gaudet), flagged `reports_dispute`; Waite's repeat-the-operation rule. Thin source: see questions |
| spread | y | y | y | - | y | - | Waite sections 7 to 9; SPEC 6.5 |
| position | y | y | y | - | y | - | Waite section 7; SPEC 6.5. The ten position names are deliberately not listed |
| layout | y | y | y | - | y | - | Dictionary.com; Waite; app catalog |
| reading | y | y | y | - | y | - | Waite sections 8 and 9; SPEC 5 |
| draw | y | y | y | - | y | - | Waite sections 7 and 8 |
| correspondence | y | y | b | - | y | y | Waite part II section 3; Tarot Heritage; pack ATTRIBUTION. Names the kinds of pairing, lists no pairing |
| golden-dawn | y | y | b | - | y | - | Tarot Heritage (two pages); Waite. The 1888 launch and Book T rest on that one secondary source |
| keywords | y | y | y | - | y | - | SPEC 6.2; pack ATTRIBUTION. Quotes no keyword |

Things I changed while checking, so that the next drafter sees the failure modes: *dubious* (Waite's word for a card) became "leaves the answer unclear"; *the Golden Dawn's most powerful court card* was removed; *ought to* (in a sentence
about the Fool) and *对应当作* (the characters 应当 inside 对应 + 当作) tripped the lint and were rephrased; a first draft of `ace` and `pip-card` repeated Waite's remark that the numbered cards have pictures "except the aces", which
the real deck contradicts, so it was deleted; an alias *layout plan* and the "sitter" for querent had no source and were not kept; "Cups is the one name shared with the Italian signs" was wrong (swords is shared too).

## Tests and checks

- Packs: `packages/packs` 3 files, 93 tests (the new gate has 5, one per rule and an at-most-one-per-scope check; I mutated a term to see it fail, then restored it).
- Server: whole suite 103 files and 1702 tests passed before the last small edits; `src/packs` and `src/guides` 8 files, 65 tests after them (`builtin-guides.test.ts` 5, `tarot-glossary.test.ts` 3, `build-copies-packs.test.ts`).
- Playwright (Chromium): `m81-guides.spec.ts` 12 of 12 after adapting it; `m80-beginner-hint.spec.ts` all passed unchanged. The axe runs of the Glossary (light, dark, phone, zh-CN) now run over the 31 built-in terms.
- Biome on every path I touched; `corepack pnpm typecheck` for every package passes. `corepack pnpm check` stops at its Biome step on `packages/core/src/chartviz/western.ts`, an uncommitted file of the M8.4 agent (not mine);
  the steps before it (schemas, guard, portability) passed, and I ran the steps after it by hand: `i18n:zh-tw --check` (it failed at first, see below), `typecheck`, and the whole `vitest run` (305 files, 5301 tests passed, 4 skipped; run on the tree with the other agents' uncommitted work in it).
- **The zh-TW conversion table had to be regenerated** (`corepack pnpm i18n:zh-tw`, commit "chore(i18n) ..."): it is built from the Simplified text of every shipped pack, so a new zh-CN guide adds phrases (之后, 什么, 占卜师 ...).
  Every guide that adds zh-CN text will need this; `check` fails with "hant-table.generated.ts is out of date" until it is done.
- **Docker proof (OrbStack):** `docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:m83 .` succeeded; `/app/server/guides` is in the image; `node scripts/docker-guide-smoke.mjs --image seshatlas:m83` booted it read-only
  with all capabilities dropped, signed in and printed: `GET /api/guides: tarot-glossary@1.0.0 builtin=true source=builtin scope=tarot terms=31`; the `tarot` scope view answered `tarot:arcana = Arcana` (en) and
  `tarot:major-arcana = 大阿卡纳` (zh-CN), both `from tarot-glossary (builtin true)`. The web was left out of the image (`WITH_WEB=0`) because another agent's web work was in the tree; the server side is what this proves.

## What other areas must know

- **The server now boots with a guide in scope `tarot`.** `GET /api/guides` is never empty, the default guide of `tarot` is this one, and a person's own tarot guide answers first only when chosen. Tests that import a tarot guide and
  expect it to answer without being chosen will fail; choose it with `guide_packs.active` (the M8.1b spec now does).
- **M8.1b's empty-state of the Glossary ("No guide is installed") can no longer be reached in e2e**, since a built-in always exists. Its Playwright test became "a fresh install already holds the built-in glossary"; the empty state
  remains covered only by whatever component test M8.1b has. I did not check that one.
- **The term ids are final enough to place hints on:** `tarot:arcana`, `major-arcana`, `minor-arcana`, `trump`, `suit`, `wands`, `cups`, `swords`, `pentacles`, `court-card`, `page`, `knight`, `ace`, `rank`, `pip-card`, `upright`, `reversed`,
  `querent`, `reader`, `significator`, `clarifier`, `spread`, `position`, `layout`, `reading`, `draw`, `correspondence`, `golden-dawn`, `keywords`, `tarot`, `rws`. Wording may still change; edit before release, bump `version` after.

## For the agents who write the next guides (runes, Lenormand, playing cards, I Ching, spreads, 紫微, 八字, Western)

Copy:

- **One folder, one guide per scope**; add `background/` to it later. Copy `guide.yaml`, the file headers and the `sources` shape; keep `review` and `sources` on every item, `accessed` on every URL, and the repository test as the gate.
- **Fetch with `curl` and read the whole text, then check your quotations by script.** The `WebFetch` summariser shortens quotations and can invent a plausible sentence. Wikisource, Dictionary.com, Pagat and Wikipedia's raw wikitext answer `curl -A "Mozilla/5.0"`;
  the Met, Britannica, Merriam-Webster, Collins, sacred-texts.com and hermetic.com do not (sacred-texts has a mirror at neonvagabond.xyz).
- **Say whose word it is.** "Waite calls this the natural position", "this app says reader": the tradition's word, the author's word and the app's word are three things.
- **Where authors differ, name them and stop** (suit pairings, the Fool's place, the significator). Mark such a source `reports_dispute: true`.
- **Restate dictionary facts in your own words**; keep a quotation (public domain only) in `sources[].quote`.
- **Write the Chinese from Chinese usage**: take the headword from the app's own interface word, list other forms as aliases, and put every unsettled rendering in `docs/WORDING-REVIEW.md` the same day.
- **Run `seshatctl pack validate` with an absolute path** (`corepack pnpm --filter @seshatlas/cli seshatctl pack validate /abs/path`); a relative path is read from `packages/cli`.
- **Check each Chinese sentence by eye for 应当, 会, 将会 and 吉/凶 hidden across word boundaries** (对应 + 当作 made 应当). The lint is a heuristic with false hits; rephrase, never silence.

Avoid:

- **A source that states a strength, a nature or a value of a card or star** (Tarot Heritage says the Golden Dawn made the Knight "the most powerful court card"): leave the sentence out, even as an attributed report, unless it is the history of a word.
- **The traditional subject matter of a suit, rank, house, palace or planet**, including Waite's hair-colour rules for the court cards.
- **A second built-in guide for a scope.** It never answers (`defaultGuide` takes one).
- **Dates and "first used" claims** unless two sources you opened agree; the origin of tarot's names is a good example of sources that do not.
- **Chinese transliterations of Western names** you cannot find in a source: leave the name in Latin letters and add it to the wording review.
- **Cross-guide duplication of app words.** `help.app.*` (M8.2) already explains orientation, reading roles, meaning layers and packs; define the tradition's word and link nothing else.
- **A claim about the app inside a tradition term that you did not check** (I checked each one against SPEC or the catalogs).

## Open questions for the owner

1. **Is this the right level?** 31 terms, each with a few sources, short bodies, no meaning. Look first at `tarot:significator`, `tarot:suit`, `tarot:correspondence` and `tarot:clarifier`: they carry the "authors differ" habit and the thinnest sources.
2. **The clarifier** rests on one practitioner's newsletter. Keep it with that label, drop it until a better source is found, or keep it as the app's own word only?
3. **Chinese names of Western people** are left in Latin letters. Is that acceptable for now, or should a transliteration policy come first?
4. **阿卡纳 / 阿卡那 / 阿尔克那**: the app uses two spellings of its own. The glossary uses 阿卡纳 and lists the others as aliases. See `docs/WORDING-REVIEW.md`.
5. **Where should the owner's sign-off be recorded?** Today it would mean editing `review` to `reviewed` with `checked_by` in two files per guide, 62 items here. A `seshatctl` command that signs off a whole file after the owner has read it would save work; I did not build it.
6. **The independent second pass** (plan 5.2 rule 6: a different agent run checks that each citation supports its sentence) has **not** happened. `checked_by` is empty on every item. I did check each quotation against the text by script, which is not the same.
