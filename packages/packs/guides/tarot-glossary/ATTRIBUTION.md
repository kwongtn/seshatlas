# Attribution: Tarot glossary (guide pack `tarot-glossary`)

Built-in guide pack, version 1.0.0, scope `tarot`: 31 terms in `en` and `zh-CN`, no background entries yet. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-08 from the sources below, and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a card means (SPEC 6.10, P2).

## How the sources are used

Every claim in a term rests on a source that the drafter opened and read on 2026-11-08; the sources of each term are listed on the
term (`sources`, with `accessed`). Nothing is copied: definitions and facts are restated in new words, and the only quotations
are short phrases of Waite's 1910 text, which is in the public domain (see the table). Dictionary entries and websites are cited
for facts and word histories, not reproduced. The Chinese text was written for Chinese readers from the same facts and from
Chinese usage (the app's own interface words, the deck pack's Chinese card names, the Chinese Wikipedia articles for the established
terms); it is not a sentence-by-sentence translation of the English.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| A. E. Waite, *The Pictorial Key to the Tarot* (London: William Rider & Son Limited, 1922 printing; first edition 1910/1911), as transcribed on [English Wikisource](https://en.wikisource.org/wiki/The_Pictorial_Key_to_the_Tarot). The sentences used were also compared with the sacred-texts.com transcription, which dates the book 1911. | The names of the two divisions and the four suits; court cards, knave and knight; numbered cards; "natural position" and "Reversed"; the Significator, Querent and Diviner; the three methods; the Hebrew-alphabet attribution; the Fool as an unnumbered card | Public domain (Waite died 1942, the book appeared in 1910/1911). Quotations of up to a few words carry `quote_license: public-domain`. The Wikisource transcription layer is CC BY-SA 4.0; no text of it is reproduced beyond those quotations. | 2026-11-08 |
| John McLeod, [Pagat.com, "Card Games: Tarot Games"](https://www.pagat.com/tarot/), updated 19 October 2025 | Origin of the tarot games in Italy in the early 15th century; the Italian and French suit signs; 21 trumps and the fool or excuse; Minchiate 97 or 98 cards, Bologna 62; trumps in tarot games; occult use from the late 18th century | Copyright John McLeod. Facts only, restated in new words. | 2026-11-08 |
| [Dictionary.com](https://www.dictionary.com/) entries *tarot, arcana, arcanum, trump, suit, pentacle, knave, ace, pip, querent, layout* (American entries from Random House, British entries from *Collins English Dictionary*, 2012 digital edition) | The meaning and derivation of each word; tarot as 78 cards in the two arcana; the Italian origin of the word *tarot* | Copyright Dictionary Media Group, HarperCollins and others. Definitions restated in new words, none copied. | 2026-11-08 |
| Sherryl E. Smith, [Tarot Heritage](https://tarot-heritage.com/): "English Occult Tarot 1880-1940" and "The Rider Waite Smith Deck" | The Golden Dawn (launched 1888 by Westcott and Mathers), Book T and its correspondences, Regardie's publication in the 1930s, the Golden Dawn's renaming of the court cards, Waite and Smith as members, the RWS names as recent usage, 1909 | Copyright the author. A secondary source by one historian, used for facts only and attributed in the text. | 2026-11-08 |
| Christiana Gaudet, newsletter ["Seeking Clarity"](https://christiana-gaudet.squarespace.com/tarot-news/2021/1/6/seeking-clarity), 6 January 2021 | The clarifying card, a modern practice, and that readers differ on it | Copyright the author. One practitioner's account, attributed in the text; no scholarly source for this term was found. | 2026-11-08 |
| Chinese Wikipedia, articles [塔罗牌](https://zh.wikipedia.org/wiki/%E5%A1%94%E7%BE%85%E7%89%8C), [大阿尔克那](https://zh.wikipedia.org/wiki/%E5%A4%A7%E9%98%BF%E7%88%BE%E5%85%8B%E9%82%A3), [小阿尔克那](https://zh.wikipedia.org/wiki/%E5%B0%8F%E9%98%BF%E7%88%BE%E5%85%8B%E9%82%A3), [王牌](https://zh.wikipedia.org/wiki/%E7%8E%8B%E7%89%8C) (simplified view) | Chinese wording of the terms, their alternative names, the Italian-style suit names, one table that pairs the suits with playing-card suits | CC BY-SA 4.0. Pointers for usage only, not sources of fact (the tarot article carries a warning about poor translation). Nothing is copied. | 2026-11-08 |
| Seshatlas itself: SPEC.md sections 5, 6.2, 6.3, 6.5; the built-in deck `decks/rws-1909` (`deck.yaml`, `ATTRIBUTION.md`); the web catalogs (`reading.ts`, `browse.ts`, `stats.ts`, `entities.ts`, `methods.ts`); `docs/AGENT-RULES.md` | How the app names and stores these things: ranks, orientation labels, correspondences, roles, the clarifier role, the Chinese card names | Same licence as the project. | 2026-11-08 |

## Sources that could not be opened

These were tried and are **not** used for any claim. A person who signs the terms off may want them.

- The essay "Before Fortune-Telling: The History and Structure of Tarot Cards" by Tim Husband, The Met (metmuseum.org): blocked by a bot checkpoint and a rate limit. It would back the suit and trump terms.
- trionfi.com (Ross Caldwell and others): the connection failed (TLS handshake error). It would back the old name *trionfi* and the dates of the word *tarocchi*, which is why no term gives a date for the name.
- sacred-texts.com, Merriam-Webster, Collins (directly), Britannica, hermetic.com: refused the request (HTTP 403). The sacred-texts text of Waite was read on a mirror and on Wikisource instead.
- The primary text of *Book T* of the Golden Dawn and Crowley's *777*: no copy was found. The `correspondence` term therefore cites the deck pack's own attribution note for the table's origin and Tarot Heritage for Book T.
- Printed works not available to the drafter: Michael Dummett, *The Game of Tarot*; Dummett and McLeod, *A History of Games Played with the Tarot Pack*; Thierry Depaulis, *Le Tarot révélé*; Decker, Depaulis and Dummett, *A Wicked Pack of Cards*. Pagat describes the first two as the standard references.
- No Chinese book on tarot terms (for example a published Chinese translation of Waite) could be found or opened. The Chinese terms with no settled rendering are listed in `docs/WORDING-REVIEW.md`.

## Terms left out

See `docs/handoffs/m83-pilot-status.md`, "Terms I dropped and why".
