# ADR-0084: Tradition hints on the screens, and the pack author's words in Beginner mode (M8.3b)

Status: accepted, 2026-11-08. Second half of step M8.3 of `docs/ideas/m8-beginner-mode.md` (sections 2 areas 1 to 3, 3.3, 5, 7). The content is [ADR-0082](0082-built-in-guides.md) (six built-in glossaries,
99 terms); the component and the resolver are [ADR-0078](0078-beginner-mode-switch-and-hint.md) and [ADR-0081](0081-guides-in-the-web.md); the placement rules and the density budget are
[ADR-0080](0080-app-help-terms.md). SPEC.md, README.md, `schemas/`, core, the server and `packages/packs/guides/` were not touched. The chart glossaries (ziwei, bazi, western) are placed by the chart
pictures' own hook (ADR-0083), not here.

## What shipped

- **31 of the 99 tradition terms are placed on screens**, on 14 kinds of screen (table below; 19 routes in the browser test): tarot 7, spreads 10, I Ching 6, Lenormand 3, playing cards 3, runes 2. Each is a `<Hint term="tarot:suit">` (or the `help`
  prop of the pieces M8.2 built) and resolves through the existing guide tier: the person's chosen guide, then the built-in one, with the guide's name and the Glossary link in the box. **Nothing in `<Hint>`, the
  resolver or the guides store changed.**
- **Two closed tables in `lib/help/tradition.ts`** hold what a pack's own data cannot say: the glossary term for a deck's system (major arcana, the first suit, the words a deck's description may use) and for a spread
  by its pack id, and the tarot words of the wizard's extra-card buttons and of a card's orientation heading. They are keyed by the pack's own system or id; nothing is chosen at random or ranked (P1).
- **Small changes to the shared pieces**: `Page` draws its `help` beside the title when there is no lead (a spread page has none); `HexagramSummary` takes a `help` beside its title element; the facts table of the
  method panel takes `{ label, help }` for a column head (the `DataTable` pattern); the wizard's `Field`, `Select` and the extra-card cluster use the existing `help` and `Hint`.
- **The pack author's words**: a collapsed `PackNote` ("About this spread", "About this deck", "From the pack: {name}", and "Written by the pack's author and shown as written, not by Seshatlas.") in the wizard,
  Beginner mode only. See below.
- **The sample line is gone**: Settings > Packs > Guides no longer shows "Try one: Arcana" (it was M8.1b's stand-in until real placements existed). Settings > Help and learning keeps "Try one: Bundle, Redaction" (the M8.0 tests use it).
  The chooser draws no (i) and still loads nothing with the mode off.
- **A bug on the way**: the hexagram table page loaded the `methods` catalog area but not `annotations`, so opened directly it showed the raw keys "annotations.toggle" in the wording panel. It loads both now.

## The rules as applied

1. **The word is on the screen.** A term goes where its word (or an alias the guide lists) is shown to the person. So the wizard has no (i) for *querent* and *reader*: it says "Who is it for" and "Read by". Where
   the screen names a thing by a pack author's sentence (a deck's description), the closed table carries the word to look for in English and Chinese and draws the (i) only when the sentence has it. The suit group
   headings of a deck are suit names ("Wands", "Hearts"); the (i) for *suit* sits on the first of them.
2. **Nothing that a visible hint or caption already says.** The Lenormand facts captions ("Adjacent pairs (side by side, or above and below)", "Knight-move pairs ...", "Mirror pairs ...") define their terms, and the
   Significator step of the Lenormand wizard says what a significator is in its own hint, so those get none.
3. **Never in a label, option, legend, tab or cell.** The (i) of a table goes in a column or row header; of a button, beside the button (the wizard's **Add a clarifier**); of a heading, in a row with the heading
   element alone (`Titled`, the card page's part heads, `HexagramSummary`), so the name of a heading, a group or a table is its own text. A column header is not a cell.
4. **First occurrence per screen, and the budget.** At most 8 at 1280 px and 6 at 390 px, counted in the DOM whether visible or not, with the M8.2 (i) included. The route table is below; the busiest pages are the
   reading page (4 of M8.2's own, so a method panel there gets at most 2) and the wizard (6 with a tarot card placed).
5. **Pack fields are the pack author's.** `PackNote` shows a field as written, names the pack, and says so; the app writes none of it (P2). It reads the pack view the screen already holds, so it adds no request,
   and nothing of it enters a bundle, an export or an MCP response (P7). It needs the `help` catalog area, which only a person with the mode on and something to show ever fetches.

## The pack fields: what exists, and what was added

The spread and deck schemas have `description` and `instructions` (spreads), and `reading_conventions.notes` (decks). **Few packs fill them**: of the ten built-in spreads, three have `instructions` and one has a
`description` (Three cards); of the four decks, two have `notes` (Elder Futhark, Petit Lenormand). Positions' `meaning` is already shown on the spread page and is the author's interpretation (P2); it was not moved.

- **Already visible to everyone, so not hidden behind the mode and not repeated** (a form hint is an instruction, WCAG 3.3.2): on the spread page the description (as the lead) and the instructions; on the deck page the
  description and the notes; in the wizard's spread step the instructions. The brief asked for "About this spread" on the spread pages too: there is nothing left to add there, so there is none.
- **Added in Beginner mode, collapsed, in the wizard**: "About this spread" with the spread's `description` (the part the step does not show) and "About this deck" with the deck's `reading_conventions.notes` (the
  deck step shows neither). Without a description or a note, nothing is drawn. Of the built-in packs that is Three cards and the two decks above, so the feature is small on purpose.

## Where each (i) is (1280 px; 390 px is the same)

| Route (data) | (i) | M8.2's | Tradition terms |
|---|---|---|---|
| New reading (tarot; 6 once a card is placed) | 5 | method, tags (orientation after a card is placed) | `spreads:spread` (Spread field), `tarot:clarifier` and `tarot:significator` (beside their buttons, tarot only) |
| Edit reading (a card in focus) | 5 | orientation, tags | the same three |
| New or edit reading, I Ching (all six lines set) | 5 | method, tags | `iching:changing-line`, `iching:primary-hexagram`, `iching:relating-hexagram` (the cast preview) |
| Reading, Lenormand grand tableau | 5 | calendar and sky, interpretation, revision (and prediction) | `lenormand:house`, `lenormand:own-house` (Houses table heads) |
| Reading, I Ching | 5 | the same | `iching:primary-hexagram` (title), `iching:changing-line` (Derived facts row head) |
| Reading, runes | 5 | the same | `runes:aett` (Aett head), `runes:merkstave` (first rune laid reversed) |
| Reading, playing cards | 4 | the same | `playing-cards:suit` (Suit head); `playing-cards:rank` when a rank repeats |
| Deck, tarot | 4 | orientation, licence | `tarot:major-arcana`, `tarot:suit` (group headings) |
| Deck, playing cards | 4 | orientation, licence | `playing-cards:cartomancy` (end of the description), `playing-cards:suit` |
| Deck, Lenormand | 3 | orientation, licence | `lenormand:inset` (end of the description) |
| Deck, runes | 4 | orientation, licence | `runes:aett` (end of the description), `runes:merkstave` (after the orientation labels) |
| Card (tarot) | 3 | where a meaning comes from | `tarot:keywords`, `tarot:upright` or `tarot:reversed` (the orientation heading shown) |
| Spread (any) | 3 | can stack | the spread's own term by pack id (`spreads:celtic-cross`, `horseshoe`, `three-card`, `cross`, `single-card`, `line`, `box`, `grand-tableau`), `spreads:position` (Position head) |
| Library > Methods > I Ching (hexagram table) | 3 | none | `iching:hexagram` (end of the lead), `iching:lower-upper-trigram` (Upper trigram head), `iching:trigram` (Trigrams heading) |
| Everything else | unchanged | | none: Home, About, Timeline, Search, People, Person, Statistics, Export, Paste, Open loops, Settings, Packs, Trash, Connected apps screens, Library lists |

The reading page worst case (4 of M8.2's, a method panel with predictions) is 6 at 390 px for every method; the wizard worst case (tarot, a card placed) is 6.

## What lost its slot

**By the budget (a route already at the limit).** Statistics is at 6 (pool, expected count, ratio, p-value, n, follow-up) and the Export page at 6, so *arcana*, *suit*, *court card*, *jumper*, *clarifier*,
*significator*, *adjacent*, *house* and *querent* (all words those two pages show) have none; the Glossary has them. The reading page of a method has two slots at 390 px: the I Ching has *primary hexagram* and
*changing line*, so *judgment*, *relating hexagram*, *trigram*, *nuclear hexagram* and *line texts* (all on that panel) are lost there (the wizard's preview has *relating hexagram*, the hexagram table has *trigram*).
The Lenormand panel has *house* and *own house*; *significator* (a caption "designated by you" with no column to carry it) and *grand tableau* are lost. The runes panel has *aett* and *merkstave*. On the
playing-card panel *court card* (a row label in a table) and *of a kind* (a cell) are lost.

**By the word not being shown.** *querent*, *reader*, *position* and *spread* in the tarot namespace (the wizard says "Who is it for", "Read by"; `spreads:position` and `spreads:spread` carry the words), *tarot*,
*RWS*, *trump*, *minor arcana*, *arcana* (the heading says "Major arcana" and carries that term), *wands*, *cups*, *swords*, *pentacles* (the first suit heading carries *suit*), *court card*, *page*, *knight*, *ace*, *rank*,
*pip card*, *layout*, *reading*, *draw*, *correspondence*, *Golden Dawn*; Lenormand *Petit Lenormand*, *Game of Hope*, *pair*, *box* (the wizard and the spread page carry the spread terms); runes *rune*, *futhark*,
*Elder Futhark*, *Younger Futhark*, *non-reversible*, *rune poem*, *rune name*, *inscription*, *Proto-Germanic*, *transliteration*, *blank rune*; playing cards *joker*; I Ching *I Ching*, *Zhouyi*, *line*, *yang and yin
line*, *line position*, *nine and six*, *hexagram name*, *image*, *Ten Wings*, *King Wen sequence*, *cast*, the two methods and the four line values.

**By a hint that says it already.** The Significator step of the Lenormand wizard; the Lenormand adjacent, diagonal, knight-move and mirror captions; the runes "cannot be reversed" caption; the *upright* and *reversed*
words of the wizard (the orientation control, once a card is placed, has `app:orientation` beside it, and the wizard is at the budget with it). *Upright* and *reversed* are placed
on the card page, where the heading is the only place the word appears.

## Tests

- `lib/help/app-terms.test.ts`: a scan of the application sources for every tradition id (`tarot:`, `lenormand:`, `runes:`, `playing-cards:`, `iching:`, `spreads:` as a string), read against the built-in guides'
  YAML at test time (through core's safe parser): every placed id exists with a term and a short text in `en` and in `zh-CN`. A placed id missing from the guides fails (no dead (i)). A mutation check was run by hand.
- `lib/help/tradition-hints.svelte.test.ts`: the closed tables, the (i) in the facts table heads and not in a cell, the cast panel (two, by the budget), and `PackNote` (collapsed, named, as written, in Chinese,
  nothing with the mode off or with nothing to say, no guide request).
- `e2e/tests/m83-tradition-hints.spec.ts`: 15 tests. Three journeys in en, zh-CN and zh-TW (the wizard; the library, a card and a spread; a method panel: I Ching, Lenormand, runes, playing cards), each opening
  real (i) and reading the guide's own words, the guide named, the footer and the Glossary link; the pack notes; the mode off on 19 routes (no (i), no note, no guide or help-catalog request); the density budget on 19
  routes wide and narrow; axe with an (i) open in light, dark and 390 px. `m80` and `m81` sweeps gained four routes (deck, card, spread, hexagram table); `m81` now opens the Major arcana (i) of the deck page instead of the
  removed sample line, and counts the tarot section of the Glossary (it counted every article, which was right when one guide existed).
- On a phone axe reports `target-size` on ANOTHER (i) that the sticky top bar half covers once the page has scrolled to clear the sheet. That is the scroll position, not the open (i); the new axe tests judge only
  the open one for that rule (`m83`, and `clean` in `m81`).

## Not verified

No screen reader (VoiceOver, NVDA, TalkBack) was available: how the toggletip, the (i) inside a column or row header (it lengthens the header's name: "House About House") and the `PackNote` disclosure are
announced is unverified, as in ADR-0078 and ADR-0080. Only Chromium ran. The Traditional Chinese text of a guide is converted through the generated table `packages/core/src/i18n/hant-table.generated.ts`, which does not
yet hold every character of the later guides (the orchestrator regenerates it after all guides land); until then some Simplified characters may stay in a zh-TW box. The pictures of the wizard, the card, spread,
hexagram table and the runes reading were looked at by the agent in screenshots, the rest were counted and axe-checked.
