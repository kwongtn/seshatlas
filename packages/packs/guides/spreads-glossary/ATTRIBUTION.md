# Attribution: Spreads glossary (guide pack `spreads-glossary`)

Built-in guide pack, version 1.1.0, scope `spreads`: 10 terms and 7 background entries in `en` and `zh-CN`. Pack licence: `CC0-1.0`.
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

## Background entries (M8.5, tranche 1)

Seven entries in `background/en.yaml` and `background/zh-CN.yaml`, drafted by an AI assistant on 2026-11-08 and every one a draft. Each entry says where a layout comes from or what a named author wrote about it, with the
source on the entry (`sources`, with `accessed`), and never what a position means. Four entries (single card, three cards, horseshoe, six-card cross) say plainly that **no origin was found** and describe the search. The two
labels of the Celtic Cross are `disputed`: the entry states Waite's own claim and the writers who differ, with no verdict. Every quotation (ten, all of A. E. Waite, public domain) was checked by script against the text that was fetched.
The Chinese entries were written from the same sources (no Chinese source on these layouts was found), with the app's own names for the spreads; they are not sentence-by-sentence translations.
The Grand Tableau and the Game of Hope leaflet are the subject of two entries of the `lenormand-glossary` guide (which holds the primary source), so this guide has none on them.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| A. E. Waite, *The Pictorial Key to the Tarot* (1910/1922), Parts I to III, [English Wikisource](https://en.wikisource.org/wiki/The_Pictorial_Key_to_the_Tarot/Part_3) | The heading *An Ancient Celtic Method of Divination*; the order of the ten cards; Waite's claim of private use in England, Scotland and Ireland and that it had not been published; the other two methods (42 and 35 cards); that the methods contain no single-card, three-card or horseshoe layout; that Parts I and II never use the word Celtic | Public domain. Short quotations with `quote_license: public-domain`. | 2026-11-08 |
| Thierry Depaulis, "Cartomancie", [Encyclopaedia Universalis](https://www.universalis.fr/encyclopedie/cartomancie/) (free opening only) | Etteilla's claim that cards were drawn one by one before the mid-18th century and that he introduced a fan layout | Copyright Encyclopaedia Universalis. Restated, not quoted. | 2026-11-08 |
| Mary K. Greer, ["Origins of Cartomancy (Playing Card Divination)"](https://marykgreer.com/2008/04/01/origins-of-divination-with-playing-cards/) | The 1620 tale of three cards drawn by Henry Cuffe (Melton, *Astrologaster*) | Copyright the author. A tarot historian and practitioner; used for a reported tale only. | 2026-11-08 |
| Helen Riding, ["Lenormand dictionary: Lenormand spreads"](https://lenormanddictionary.blogspot.com/p/lenormand-spreads.html); Benebell Wen, ["The Lenormand: Nutshell Summary"](https://benebellwen.com/2013/06/10/the-lenormand-nutshell-summary-of-the-petite-lenormand-from-history-to-practice) | Which row layouts these authors describe (lines of three and five; simple spreads of two to four cards) | Copyright the authors. A hobby researcher and a tarot writer; their interpretation text is not used. | 2026-11-08 |
| German Wikipedia, [Lenormandkarten](https://de.wikipedia.org/wiki/Lenormandkarten) (wikitext) | Pointer only: the list of layouts for the Lenormand cards (a card for a day, a week or a month; three cards; a cross of four) | CC BY-SA 4.0. No sentence is copied. | 2026-11-08 |
| [Occult Encyclopedia, "Celtic Cross"](https://www.occult.wiki/index.php?title=Celtic_Cross); Cameron M. Bailey, ["The Celtic Cross"](https://thekeystone.substack.com/p/the-celtic-cross); Amber, ["History of the Celtic Cross Tarot Spread"](https://tarotamber75.wordpress.com/2012/12/14/history-of-the-celtic-cross-tarot-spread/) | What three weak sources say about where the Celtic Cross, "Celtic" and "ancient" come from (Waite's own invention; the Golden Dawn; Florence Farr), reported as opinions, none adopted | An unsigned wiki, a newsletter and a tarot reader's blog. Used only to show that the origin is not settled. | 2026-11-08 |
| Aeclectic Tarot book reviews: [Tarot for Writers](https://www.aeclectic.net/tarot/books/for-writers/); [The 2-Hour Tarot Tutor](https://www.aeclectic.net/tarot/books/two-hour-tarot-tutor/); Mystic Ryst, ["The History of Tarot Spreads"](https://mysticryst.com/blogs/the-mystic-journal/the-history-of-tarot-spreads-how-layouts-evolved-over-200-years) | That two tarot books list a Horseshoe spread; that a commercial blog calls the three-card spread popular in the mid-20th century, without a source | Copyright the reviewers and the site. Reviews and a commercial blog; the books were not read. | 2026-11-08 |

### Background sources that could not be opened

- Tarotoo's page on the horseshoe spread (HTTP 404), and further Labyrinthos pages on the three-, five-, seven- and nine-card Lenormand spreads and the Celtic Cross (HTTP 403 when tried again for this tranche; the earlier term entries cite them from the first read).
- The rest of Depaulis's "Cartomancie" article (paywall).
- The printed works that could carry a history of these layouts: Decker and Dummett, *A History of the Occult Tarot* (2002); Decker, Depaulis and Dummett, *A Wicked Pack of Cards* (1996); Kaplan, *Encyclopedia of Tarot*; Kenner, *Tarot for Writers*; Carroll, *The 2-Hour Tarot Tutor*. Whether any of them dates or explains the Celtic Cross, the single-card, three-card, horseshoe or six-card cross layouts is therefore not known.
- No Chinese source on these layouts was found.

Status file with the self-check of every entry: `docs/handoffs/m85-bg-spreads-cards-status.md`.
