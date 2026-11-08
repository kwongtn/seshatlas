# Attribution: Playing-card glossary (guide pack `playing-cards-glossary`)

Built-in guide pack, version 1.1.0, scope `playing-cards`: 6 terms and 9 background entries in `en` and `zh-CN`. Pack licence: `CC0-1.0`.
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

## Background entries (M8.5, tranche 1)

Nine entries in `background/en.yaml` and `background/zh-CN.yaml`, drafted by an AI assistant on 2026-11-08 and every one a draft. Each entry says where a thing comes from or what a named source wrote, with the sources on the entry
(`sources`, with `accessed`), and never what a card or suit means. Eight are `documented`; `chinese-origin-claims` is `disputed` (the entry states each position and who holds it, with no verdict). The calendar claims (52 cards for 52 weeks,
four suits for four seasons) are recorded as a story that first appears in jokes, and the entry says that the sources read do not offer it as the reason for the pack's make-up. Twelve quotations (English of W. A. Chatto, 1848, and classical
Chinese, all public domain) were checked by script against the fetched text; everything else is paraphrased. The Chinese entries were written from the Chinese texts where there are any (Ouyang Xiu, the *Liao shi*, Zhao Yi) and otherwise from the same
sources as the English; they are not sentence-by-sentence translations.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| International Playing-Card Society (IPCS), FAQ [Playing-card History](https://i-p-c-s.org/faq/history_1.php) pages 1 to 12 (origins, early Middle East, introduction into Europe, German, Tarocco, French, Other improvements, Who are the court figures); [Joker](https://www.i-p-c-s.org/wp/joker/); [Who are the people shown on cards?](https://www.i-p-c-s.org/wp/who-are-the-people-shown-on-cards/); [Why is the jack called a jack?](https://www.i-p-c-s.org/wp/why-is-the-jack-called-a-jack/); [Connecting a deck of cards with the Bible](https://www.i-p-c-s.org/wp/connecting-a-deck-of-cards-with-the-bible/) | The Topkapi pack and its suits; the change of suit signs; the German and French suits; the Euchre origin of the joker; the names on French court cards; the jack; the earliest forms of the calendar story | Copyright the IPCS (all rights reserved). The society's own introductions, partly by John McLeod and Dick Atkinson; restated, not quoted. | 2026-11-08 |
| The World of Playing Cards, [Early History of Playing Cards & Timeline](https://www.wopc.co.uk/the-history-of-playing-cards/early-history-of-playing-cards); [The Joker Card](https://www.wopc.co.uk/playing-cards/the-joker-card/) | The cluster of references 1370-1380; the Catalan *naip* of 1371; the Basle treatise of 1377; Carter (1931) as quoted; the *Liao shi* entry; the joker in the 1860s | Copyright the site. A collectors' site that cites its own sources; used as a secondary source and marked as such. | 2026-11-08 |
| John McLeod, Pagat.com, [Games played with French suited cards](https://www.pagat.com/class/french.html) and [Euchre](https://www.pagat.com/euchre/euchre.html) | The French suits in the late fifteenth century; the international pack; the joker as the best bower of Euchre | Copyright John McLeod. Facts only, restated. | 2026-11-08 |
| Thierry Depaulis, "Cartomancie" and "Etteilla", and René Alleau, "Cartes à jouer", [Encyclopaedia Universalis](https://www.universalis.fr/encyclopedie/cartomancie/) (free openings only) | The 18th-century beginnings of cartomancy; Casanova 1765; Etteilla's treatise of 1770 and his later tarot books; cards in Europe from the second half of the 14th century | Copyright Encyclopaedia Universalis. Restated, not quoted. | 2026-11-08 |
| Mary K. Greer, ["Origins of Cartomancy (Playing Card Divination)"](https://marykgreer.com/2008/04/01/origins-of-divination-with-playing-cards/) | A timeline of early fortune-telling with cards (1505 to 1793); Casanova's square of 25; Etteilla's account of his learning | Copyright the author. A tarot historian and practitioner; the primary texts she quotes were not read, so her items are reported as hers. | 2026-11-08 |
| W. A. Chatto, *Facts and Speculations on the Origin and History of Playing Cards* (London, 1848), [Project Gutenberg #45584](https://www.gutenberg.org/cache/epub/45584/pg45584.txt), chapters I and V | The Chinese claim of 1120 and Leber's view; the soldier's almanack chapbook and the servant's chapbook | Public domain. Two short quotations with `quote_license: public-domain`. | 2026-11-08 |
| Ouyang Xiu, *Guitian lu*, juan 2 (Siku quanshu edition, [Chinese Wikisource](https://zh.wikisource.org/wiki/%E6%AD%B8%E7%94%B0%E9%8C%B2_(%E5%9B%9B%E5%BA%AB%E5%85%A8%E6%9B%B8%E6%9C%AC)/%E5%8D%B7%E4%B8%8B)); *Liao shi*, juan 7 ([Chinese Wikisource](https://zh.wikisource.org/wiki/%E9%81%BC%E5%8F%B2/%E5%8D%B77)); Zhao Yi, *Gaiyu congkao*, juan 33 ([Chinese Wikisource](https://zh.wikisource.org/wiki/%E9%99%94%E9%A4%98%E5%8F%A2%E8%80%83/33)) | What the old Chinese texts say about *ye zi ge* and *ye ge xi*, and how a Qing scholar read them | Classical Chinese, public domain; the Wikisource transcription layer is CC BY-SA 4.0 and nothing of it is reproduced beyond the short quotations. | 2026-11-08 |
| Chinese Wikipedia, [扑克牌](https://zh.wikipedia.org/wiki/%E6%89%91%E5%85%8B%E7%89%8C) (section 象徵) and [葉子戲](https://zh.wikipedia.org/wiki/%E8%91%89%E5%AD%90%E6%88%B2) (wikitext) | Pointers only: that the calendar claims circulate in Chinese without a source; the passages of the Chinese texts that the article on *ye zi xi* quotes | CC BY-SA 4.0. No sentence is copied; the Chinese texts were then read on Wikisource. | 2026-11-08 |
| "The Introduction of Playing-Cards to Europe" ([jducoeur.org](https://jducoeur.org/game-hist/seaan-cardhist.html)) | Only the remark on Dummett's ganjifa proposal and the date given for Mu-tsung's cards | An unsigned hobbyist paper that says it relies on Parlett and Dummett. Marked as such on the entry. | 2026-11-08 |

### Background sources that could not be opened

- The rest of the Encyclopaedia Universalis articles by Depaulis and Alleau (paywall); the Metropolitan Museum's and the British Museum's essays on early cards (not tried again; earlier pilots found them closed).
- The printed works that carry the scholarship: Michael Dummett, *The Game of Tarot* (1980) and, with Ronald Decker, *A History of the Occult Tarot* (2002); Decker, Depaulis and Dummett, *A Wicked Pack of Cards* (1996); Thomas F. Carter, *The Invention of Printing in China* (the passage is read only as quoted by The World of Playing Cards); David Parlett, *A History of Card Games*. Chatto (1848) and the Chinese texts are the only older works read in full.
- No Chinese-language scholarship on the arrival of cards in Europe, the suits, the joker or cartomancy was found; Chinese Wikipedia's account of the history of the pack (it says the pack descends from a simplified French tarot) contradicts the other sources and was not used.

Status file with the self-check of every entry: `docs/handoffs/m85-bg-spreads-cards-status.md`.
