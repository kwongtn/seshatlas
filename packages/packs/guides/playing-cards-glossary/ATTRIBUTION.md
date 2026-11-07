# Attribution: Playing-card glossary (guide pack `playing-cards-glossary`)

Built-in guide pack, version 1.0.0, scope `playing-cards`: 6 terms in `en` and `zh-CN`, no background entries yet. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-08 from the sources below, and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a card or a suit means (SPEC 6.10, P2).

## How the sources are used

Every claim in a term rests on a source that the drafter opened and read whole on 2026-11-08 (fetched with `curl` and converted to text); the
sources of each term are listed on the term (`sources`, with `accessed`). Nothing is copied and nothing is quoted: definitions and facts are
restated in new words. The Chinese text was written for Chinese readers from the same facts, from the interface words Seshatlas already uses
(the deck pack's card names and the facts table) and from Chinese Wikipedia for the established names of suits and the joker; it is not a
sentence-by-sentence translation of the English.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| John McLeod, [Pagat.com, "Games played with French suited cards"](https://pagat.com/class/french.html), 2000, 2010 | The four French suits and when French cardmakers brought them in, the 52-card pack and its thirteen ranks, the ace marked A and ranking above the king in most modern games, the joker (no suit, at least two, colours, highest trump or wild card), the older Latin, German and Swiss suit systems | Copyright John McLeod. Facts only, restated in new words | 2026-11-08 |
| John McLeod, [Pagat.com, "Poker Hand Ranking"](https://www.pagat.com/poker/rules/ranking.html) | Pair, three of a kind and four of a kind as cards of equal rank | Copyright John McLeod. Facts only | 2026-11-08 |
| [Dictionary.com](https://www.dictionary.com/) entries *cartomancy, -mancy, court card, face card, joker* (British entries from *Collins English Dictionary*, 2012 digital edition; the American entries of *face card* and *joker* from Random House) | The definitions and derivations of the words, the century of *cartomancy* and *court card*, the date of *face card* | Copyright Dictionary Media Group, HarperCollins and others. Definitions restated in new words, none copied | 2026-11-08 |
| Mary K. Greer, blog posts ["The Petit Lenormand Tradition"](https://marykgreer.com/2013/07/21/the-petit-lenormand-tradition/) and ["Lenormand Playing Card Inserts: Possible Sources"](https://marykgreer.com/2013/10/04/lenormand-playing-card-inserts-possible-sources/) | That "cartomancy" is also used for other card decks; the German suits; German and French playing cards on the Game of Hope | Copyright the author. A tarot historian and practitioner; used for usage and one fact about the German suits | 2026-11-08 |
| Chinese Wikipedia, articles [占卜方法列表](https://zh.wikipedia.org/wiki/%E5%8D%A0%E5%8D%9C%E6%96%B9%E6%B3%95%E5%88%97%E8%A1%A8), [扑克牌](https://zh.wikipedia.org/wiki/%E6%89%91%E5%85%8B%E7%89%8C), [鬼牌](https://zh.wikipedia.org/wiki/%E9%AC%BC%E7%89%8C) (simplified view, raw wikitext) | Chinese wording only: 纸牌占卜, the alternative names of the suits (红桃, 草花), the German suit names, 人头牌, the alternative names of the joker (小丑牌, 百搭牌) | CC BY-SA 4.0. Pointers for usage only, not sources of fact: the playing-card article's sections on history and symbolism were not used. Nothing is copied | 2026-11-08 |
| Seshatlas itself: the built-in deck `decks/playing-cards-52` (`deck.yaml`, `ATTRIBUTION.md`), `packages/core/src/methods/playing-cards.ts`, and the web catalogs (`methods.ts`, `reading.ts`) | How the app names and counts suits, ranks, court cards, jokers and repeated ranks, and its Chinese interface words | Same licence as the project | 2026-11-08 |

## Sources that could not be opened

These were tried and are **not** used for any claim.

- Merriam-Webster and Britannica were not tried (earlier pilots found them closed to automated fetches); the `etymonline.com` entry for *cartomancy* turned up in search only as machine-translated copies and is not cited. A first date for the word *cartomancy* is therefore left at "the nineteenth century", which is all the Collins entry says.
- The International Playing-Card Society's introduction (i-p-c-s.org) was fetched and is not used for any claim.
- No scholarly source on the history of cartomancy with playing cards was read in full (the pages found in a search were Wikipedia, blogs and a magazine archive), so the guide has no background entry on it yet; Mary K. Greer's long post "Origins of Divination with Playing Cards" (1 April 2008) was fetched and only its opening was read; it is a lead for that tranche, not a source here. Michael Dummett's and Thierry Depaulis's printed works were not available.
- No Chinese book on playing-card divination was found. The Chinese words for the court ranks (king, queen, jack) are not settled in any source read, so the Chinese text writes K, Q and J.

## Terms left out

See `docs/handoffs/m83-lenormand-playing-status.md`, "Terms I dropped and why".
