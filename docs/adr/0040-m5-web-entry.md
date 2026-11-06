# ADR-0040: M5 web: entering and showing readings of every method (stream W)

Status: accepted, 2026-11-05. Builds on ADR-0037 (adapters), ADR-0038 (packs), ADR-0039 (server). SPEC §7.3-7.7, §8.1-8.4, §12.7.
The person types or taps what was drawn or cast. Nothing here draws, casts, shuffles, picks or writes interpretation text (P1, P2).

## Decisions

- **One wizard, a method choice.** `ReadingWizard` keeps its single page and steps. A "Method" select (new readings only) offers tarot,
  Lenormand, playing cards, runes, any other installed deck system (oracle) and the I Ching when its pack is installed. Choosing a method
  starts it afresh with *its* previous reading's deck and spread (owner decision 5, per method); the method last saved is remembered on
  the device (`recent:method`). Changing method after cards were entered sets them aside with an Undo toast. A recorded reading keeps its
  method (no select when editing); a daily card has no select, its method follows the deck.
- **Text faces for decks without images** (`card-text.ts`, used by `CardFace` and the SVG layout): Lenormand number, name and the
  playing-card inset ("9♥"); playing cards rank, suit symbol and the suit in words (colour is never the only carrier); runes glyph and
  name. Names follow the interface/card language the server already resolves.
- **Search** (`card-search.ts`, additive): Lenormand `1`..`36`, name, inset (`9h`, `9♥`); playing cards `7h`, `qs`, `10c`, `as`, jokers
  (`jr`, `jb`); runes by name, glyph or sound letter. A number is an exact code, so `1` is the Rider and not every card starting with 1.
  Unknown input offers nothing and never auto-picks. The chooser groups runes by aett and playing cards by suit, jokers last.
- **Grid spreads** draw from the position `row`/`col` (the server's `expandSpread`). Grand Tableau cells are named "House 12, Birds"
  (the Lenormand card of that number; the number alone when the deck is not loaded) and show the house number in the cell corner.
  Arrow keys follow rows and columns; Home/End and the reading order stay on `order`. Grids wider than six columns scroll *inside* their
  own labelled region (`ScrollRegion`, focusable only while it overflows), never the page.
- **Orientation UI only where the model has orientations.** Lenormand and playing cards show none. A rune that cannot be reversed
  (`reversible: false`) gets no dial and a sentence saying why; Shift+Enter never reverses it.
- **Lenormand significator** is its own optional step ("Name the significator"), stored as a `significator` placement with the named
  card and no `position_key` (ADR-0037). Naming another replaces it. Nothing is suggested or pre-filled.
- **I Ching** has no deck, spread or card step. Technique, six lines bottom-up (buttons or keys 6-9), optional note. Nothing is
  preselected; Save stays disabled with a spoken reason until the technique and all six lines are set. The figure and hexagrams are
  `describeCast` over the method data from `GET /api/methods/iching/data` (cached per page load; the service worker keeps it for offline
  reading). The form works while the table is missing; only the names are then absent. The last technique used is remembered as a
  starting point for the *technique*, never for a line.
- **Reading page:** the cast figure, both hexagrams, 卦辞 and the 爻辞 of the changing lines (labelled public-domain text from the
  pack, `lang="zh-Hant"`, never the app's words) and the derived facts; card methods show a "Method facts" panel from the server `facts`
  as plain tables, closed when long, with a lead line that they are derived facts and not interpretation. The method is a badge on the
  page and on list rows.
- **Library:** a Methods tab (`?tab=methods`) and a browsable table of the 64 hexagrams (`/library/methods/[id]`), searchable by
  number, pinyin without tones, name or gloss. The new decks appear on the Decks tab with no web change.
- **Server findings** (`READING_INVALID` with codes from ADR-0037) are shown under the field named by the pointer, in the interface
  language by code (`wizard.issue.*`); unknown codes keep the server's fixed English text.
- **Strings:** a new lazy catalog area `methods` (`LAZY_AREAS`, loaded by the library, new reading, reading and edit routes) holds
  the I Ching, facts and library text; card-method wizard text is in the eager `reading` area.

## Deviations and limits

- The traditional-to-simplified fold is not done in hexagram search: typing 訟 does not find 讼.
- List rows show the method badge but no hexagram label (that needs the method table in every list; deferred).
- `warnings` on the reading detail are shown as a plain "Notes on this reading" list (once per code, no dismiss), added in the fix pass after e2e.
- Checked at 390 px by the e2e stream (no page-level sideways scroll); the wide grid shows a caption and an edge shadow while it scrolls.
- zh-CN wording for the new strings and the Chinese hexagram terms is for the owner to review (listed in `m5-web-status.md`).
