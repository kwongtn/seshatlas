# Attribution: Spreads glossary (guide pack `spreads-glossary`)

Built-in guide pack, version 1.0.0, scope `spreads`: 10 terms in `en` and `zh-CN`, no background entries yet. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-08 from the sources below, and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a position means (SPEC 6.10, P2): the terms
say what a spread is called, how many cards it has, where they lie and in what order they are counted. The meaning of a position is the spread
pack author's `meaning` and is never repeated.

## How the sources are used

Every claim in a term rests on a source that the drafter opened and read on 2026-11-08; the sources of each term are listed on the term
(`sources`, with `accessed`). Nothing is copied: facts are restated in new words, and the only quotations are two short phrases of A. E. Waite
(public domain), kept in `sources[].quote` and checked by script against the text that was read. For the simple spreads (single card, three
cards, cross, horseshoe) no source on their origin was found, and the terms say so instead of inventing one. For the Celtic Cross the terms
report Waite's own account and name the writers who guess otherwise. Practitioner and commercial pages (Labyrinthos, Aeclectic Tarot reviews,
tarot blogs) are used only for the existence, name, card count and shape of a layout, attributed as such, and never for what a position
means. The Chinese text uses the app's own interface words, which are the zh-CN names in the spread packs.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| A. E. Waite, *The Pictorial Key to the Tarot* (London: William Rider & Son, 1922 printing), Part III, sections 6 to 9, as transcribed on [English Wikisource](https://en.wikisource.org/wiki/The_Pictorial_Key_to_the_Tarot/Part_3); Parts I and II searched for the phrase "Celtic Cross" (not found) | The "methods" and their card counts; the ten numbered places of the Ancient Celtic Method and their order; the six cards "disposed in the form of a cross" and the four in a line; Waite's claim of private use in England, Scotland and Ireland | Public domain (Waite died 1942). Two short phrases are quoted with `quote_license: public-domain`. The Wikisource transcription layer is CC BY-SA 4.0; no text of it is reproduced beyond those phrases. | 2026-11-08 |
| Tina Gong, Labyrinthos: [The Celtic Cross Tarot Spread](https://labyrinthos.co/blogs/learn-tarot-with-labyrinthos-academy/the-celtic-cross-tarot-spread-exploring-the-classic-10-card-tarot-spread); [3 Card Tarot Spreads](https://labyrinthos.co/blogs/learn-tarot-with-labyrinthos-academy/3-card-tarot-spreads-simple-tarot-spreads-organized-by-layout); [How to Read Three-Card Lenormand Spreads](https://labyrinthos.co/blogs/learn-tarot-with-labyrinthos-academy/how-to-read-three-card-lenormand-spreads); [Five-Card and Seven-Card Lenormand Spreads](https://labyrinthos.co/blogs/learn-tarot-with-labyrinthos-academy/how-to-read-five-card-and-seven-card-lenormand-spreads); [Nine-Card (Portrait, Box or 3x3)](https://labyrinthos.co/blogs/learn-tarot-with-labyrinthos-academy/how-to-read-nine-card-portrait-box-or-3x3-lenormand-spreads); [The Grand Tableau](https://labyrinthos.co/blogs/learn-tarot-with-labyrinthos-academy/how-to-read-the-grand-tableau-a-36-card-lenormand-spread) | The cross and the staff of the Celtic Cross; single-card and three-card spreads as the simple ones; three-card layouts sorted by shape; the line of five; the portrait or box spread; the Grand Tableau in rows of eight with a centred row of four | Copyright Labyrinthos. A commercial tarot school; used for layout names and shapes only. The position meanings the pages give are not used. | 2026-11-08 |
| Aeclectic Tarot book reviews: [Kenner, *Tarot for Writers*](https://www.aeclectic.net/tarot/books/for-writers/); [Carroll, *The 2-Hour Tarot Tutor*](https://www.aeclectic.net/tarot/books/two-hour-tarot-tutor/) | That one-, two- and three-card readings and the Horseshoe spread are named layouts in tarot books | Copyright the reviewers. Reviews only; the books were not read. | 2026-11-08 |
| [Occult Encyclopedia, "Celtic Cross"](https://www.occult.wiki/index.php?title=Celtic_Cross); Amber, ["History of the Celtic Cross Tarot Spread"](https://tarotamber75.wordpress.com/2012/12/14/history-of-the-celtic-cross-tarot-spread/) (2012) | What two weak sources guess about the origin of the Celtic Cross (Waite's own invention; the Golden Dawn; Florence Farr), reported as guesses, none adopted | A wiki without named authors and a tarot reader's blog. Used only to show that the origin is not settled. | 2026-11-08 |
| English Wikipedia, [Marie Anne Lenormand](https://en.wikipedia.org/wiki/Marie_Anne_Lenormand), section "Lenormand cards"; German Wikipedia, [Große Tafel](https://de.wikipedia.org/wiki/Gro%C3%9Fe_Tafel) (wikitext) | Pointers only: the Grande Tableau as 4 x 9 or 4 x 8 + 4 and glossed "Great Scene"; the 3 x 3 grid; Lenormand spreads of 3 or 5 cards laid left to right | CC BY-SA 4.0. No sentence is copied. | 2026-11-08 |
| Ladybug Dawn, ["Learn Lenormand - Grand Tableau"](https://ladybugdawn.neocities.org/grand-tableau) | That the Grand Tableau varies between readers and decks | A practitioner's tutorial; used for that remark only. | 2026-11-08 |
| [Dictionary.com](https://www.dictionary.com/) entries *tableau* and *horseshoe* (Random House Unabridged, Collins English Dictionary) | The meaning of the two words behind the names | Copyright Dictionary Media Group, HarperCollins and others. Definitions restated in new words. | 2026-11-08 |
| Chinese Wikipedia, [牌陣](https://zh.wikipedia.org/wiki/%E7%89%8C%E9%99%A3) | The Chinese word 牌阵 for a spread | CC BY-SA 4.0. A usage pointer only; the page also says what draw order and position stand for, and none of that is used. | 2026-11-08 |
| Seshatlas itself: the ten built-in spread packs (`spreads/*/spread.yaml`), `packages/packs/README.md`, SPEC.md section 6.5, and the web catalogs | Card counts, layouts, position keys and order, generated grid keys, the houses, and the zh-CN names of the spreads | Same licence as the project. | 2026-11-08 |

## Sources that could not be opened

These were tried and are **not** used for any claim. A person who signs the terms off may want them.

- Pages that would give a history or a position list for the horseshoe spread: tarotoo.com and Biddy Tarot (both returned "not found"), and Aeclectic Tarot's own spread pages (they answer with a generic list). No source for the origin of the horseshoe, cross, single-card or three-card spreads was found.
- iFate's article on where the Celtic Cross comes from (refused, HTTP 403), and Mary K. Greer's writing on the Celtic Cross (the address tried did not exist). Several web pages that tell a confident history of the three-card spread (for example a reader's service page) give no sources and were not used.
- The printed works that review pages mention: Kenner, *Tarot for Writers*; Carroll, *The 2-Hour Tarot Tutor*; Eden Gray's early guides; and Waite's earlier handbook *The Key to the Tarot*. Whether the name "Celtic Cross" first appears in any of them is therefore not known.
- No Chinese book or page about these spread names was found. The Chinese names come from the spread packs; the ones with no settled rendering are listed in `docs/handoffs/m83-runes-spreads-status.md` for the wording review.

## Terms left out

See `docs/handoffs/m83-runes-spreads-status.md`, "Terms I dropped and why".
