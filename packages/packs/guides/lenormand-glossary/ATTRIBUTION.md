# Attribution: Lenormand glossary (guide pack `lenormand-glossary`)

Built-in guide pack, version 1.0.0, scope `lenormand`: 12 terms in `en` and `zh-CN`, no background entries yet. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-08 from the sources below, and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a card or a house means (SPEC 6.10, P2).

## How the sources are used

Every claim in a term rests on a source that the drafter opened and read whole on 2026-11-08 (fetched with `curl` and converted to text); the
sources of each term are listed on the term (`sources`, with `accessed`). Nothing is copied and no source is quoted: definitions and facts are
restated in new words, and where authors differ the term names them and gives no verdict. The Lenormand writers read here are practitioners and
hobbyist researchers, not academic authors, so the terms are worded as "X writes that" and never as the app's own voice. The Chinese text was
written for Chinese readers from the same facts and from the interface words Seshatlas already uses; **no Chinese source on the Petit Lenormand
was found** (Chinese Wikipedia has no article on it), so it is not a sentence-by-sentence translation but it is also not drawn from Chinese usage.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| Helen Riding, ["Lenormand dictionary"](https://lenormanddictionary.blogspot.com/) (a personal study of Lenormand cartomancy and its origins), pages "Lenormand: A new identity", "Who's your grandaddy?", "Lenormand suits", "Meet Johann Kaspar Hechtel", "This picture of hope", "Lenormand significators", "Lenormand combinations", "Lenormand spreads" | The Game of Hope and its instructions, the insets, the names of the significator, combinations and their order, the lines and the 9x4 layout, mirroring and "own house" as phrases. She quotes Decker, Depaulis and Dummett (1996) and the 1799 Bieling advertisement | Copyright Helen Riding. Facts only, restated. A researcher who works from museum and period sources and names them; still one person's blog | 2026-11-08 |
| Benebell Wen, ["The Lenormand: Nutshell Summary of the Petite Lenormand, from History to Practice"](https://benebellwen.com/2013/06/10/the-lenormand-nutshell-summary-of-the-petite-lenormand-from-history-to-practice), 10 June 2013 | The 36-card and 54-card decks, the name, three Grand Tableau layouts, the signifier, knighting, mirroring, diagonals | Copyright the author. A practitioner's account; used for structure only | 2026-11-08 |
| Mary K. Greer, blog posts ["The Petit Lenormand Tradition"](https://marykgreer.com/2013/07/21/the-petit-lenormand-tradition/), ["Lenormand Playing Card Inserts: Possible Sources"](https://marykgreer.com/2013/10/04/lenormand-playing-card-inserts-possible-sources/) and the [category "Lenormand"](https://marykgreer.com/category/lenormand/) | Pairs and groups; German and French playing cards on the Game of Hope; a deck whose queens differ | Copyright the author. A tarot historian and practitioner | 2026-11-08 |
| Tina Gong, Labyrinthos, ["Lenormand Houses: How to Read the Grand Tableau"](https://labyrinthos.co/blogs/learn-tarot-with-labyrinthos-academy/lenormand-houses-how-to-read-the-grand-tableau-an-alternate-or-additional-method), ["More Lenormand Reading Techniques for the Grand Tableau - Knighting"](https://labyrinthos.co/blogs/learn-tarot-with-labyrinthos-academy/more-lenormand-reading-techniques-for-the-grand-tableau-knighting) and ["How to Read the Grand Tableau: a 36-card Lenormand Spread"](https://labyrinthos.co/blogs/learn-tarot-with-labyrinthos-academy/how-to-read-the-grand-tableau-a-36-card-lenormand-spread) | Houses in card order, the knight's move rule, pairs, the Nine Card Spread | Copyright Labyrinthos LLC. A commercial site; used for the counting rules, never for the subject it assigns to each house | 2026-11-08 |
| Prisma Visions, ["Lenormand Cards: The Grand Tableau"](https://prismavisions.com/pages/lenormand-the-grand-tableau) and ["Lenormand - Learning How to Read Lenormand"](https://prismavisions.com/pages/lenormand-understanding-reading-lenormand-how-to) (guide texts for the Green Glyphs Lenormand by James R. Eads) | The order of the houses, knighting from the significator, diagonals, the Portrait (nine-card) reading | Copyright the publisher. A commercial guide text; structure only | 2026-11-08 |
| [Lenormand.io](https://lenormand-io.pages.dev/spreads/grand-tableau/), "The Full 36-Card Lenormand Reading" | Neighbours as the cards directly above, below, left and right | A reading site. One sentence used, as a statement of which cards touch | 2026-11-08 |
| German Wikipedia, ["Lenormandkarten"](https://de.wikipedia.org/wiki/Lenormandkarten) (raw wikitext) and English Wikipedia, ["Marie Anne Lenormand"](https://en.wikipedia.org/wiki/Marie_Anne_Lenormand), section "Lenormand cards" | Pointers only: the small and large decks, the Game of Hope as prototype, Grand Tableau layouts, the 3x3 grid, the table of insets | CC BY-SA 4.0. Nothing is copied. Both articles cite Hoffmann and Kroppenstedt (1972); I did not open that work | 2026-11-08 |
| The Daily Oracle, ["The Lenormand Grand Tableau I: The Game Of Hope"](https://oraclecarddaily.substack.com/p/the-lenormand-grand-tableau-i-the) | Only the free opening of a paid post: release in 1799, the 6x6 gameplay layout | Copyright the author; the rest of the post is behind a paywall and was not read | 2026-11-08 |
| John McLeod, [Pagat.com, "Games played with French suited cards"](https://pagat.com/class/french.html), 2010 | The 36-card pack of A K Q J 10 9 8 7 6 | Copyright John McLeod. Facts only, restated | 2026-11-08 |
| Seshatlas itself: the built-in deck `decks/petit-lenormand-36` and its ATTRIBUTION.md, the built-in spreads `grand-tableau-9x4`, `grand-tableau-8x4-4` and `lenormand-box-9`, `packages/core/src/methods/lenormand.ts` and `grid.ts`, and the web catalogs (`methods.ts`, `reading.ts`) | How the app counts houses, neighbours, knight moves and mirrors, and its Chinese interface words | Same licence as the project | 2026-11-08 |

## Sources that could not be opened, or were not used

- Hoffmann and Kroppenstedt, *Wahrsagekarten* (Bielefeld, 1972) and Decker, Depaulis and Dummett, *A Wicked Pack of Cards* (1996): printed works not available to the drafter. Their findings (the Game of Hope as prototype, "around 1800") are cited only as quoted by Helen Riding or as reported by the two Wikipedia articles.
- The British Museum catalogue entry for the Game of Hope (britishmuseum.org, HTTP 403) and the Tarot History forum thread (HTTP 403): not read. The wording of the original instructions is cited from Helen Riding's translation.
- The *Humoristische Blätter für Kopf und Herz* (Bieling, 1799) and Will and Nopitsch, *Nürnbergisches Gelehrten-Lexicon* (1805), were read as OCR text on archive.org. The OCR of the 1799 volume is too garbled to quote; it contains a catalogue line with "Hoffnung ... 36 illumirten Figurenkarten". Will and Nopitsch list Hechtel's works and do not list the game. Neither is cited for a claim.
- The r/Lenormand community wiki on mirroring (HTTP 403 and a bot check) and The Daily Oracle's other posts on houses, knighting and mirroring (paywalled): not read. This is why `lenormand:mirroring` says that the sources give no single rule for a grid.
- No Chinese book or article on the Petit Lenormand was found; Chinese Wikipedia has no article on it.

## Terms left out

See `docs/handoffs/m83-lenormand-playing-status.md`, "Terms I dropped and why".
