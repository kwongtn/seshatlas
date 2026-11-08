# Attribution: Runes glossary (guide pack `runes-glossary`)

Built-in guide pack, version 1.0.0, scope `runes`: 13 terms in `en` and `zh-CN`, no background entries yet. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-08 from the sources below, and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a rune means (SPEC 6.10, P2): the terms say
what a word names, how the 24 runes are grouped and counted, and which words are modern or reconstructed.

## How the sources are used

Every claim in a term rests on a source that the drafter opened and read on 2026-11-08; the sources of each term are listed on the term
(`sources`, with `accessed`). Nothing is copied: facts are restated in new words, and the only quotations are two short phrases of Bruce
Dickins (1915, public domain), kept in `sources[].quote` and checked by script against the text that was read. Where authors differ
(what *aett* means, what *merkstave* names, how many runes can be reversed, how the rune names are spelled) the term says so and names them.
The Chinese text was written from the same facts and from Chinese usage (the app's own interface words, the deck pack's zh-CN description,
Chinese Wikipedia and two Chinese web pages for the established wording); it is not a sentence-by-sentence translation.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| Bruce Dickins, *Runic and Heroic Poems of the Old Teutonic Peoples* (Cambridge University Press, 1915), Introduction pp. 1 to 8, the figure of the alphabets, the Norwegian poem and the Appendix, as scanned on [archive.org](https://archive.org/details/runicandheroicpo00dickuoft) | The original 24 letters; the three sets (Freys, Hagals, Tys ætt) and their possible origin in *átta*, "eight"; early inscriptions; the reduction to sixteen letters; the three rune poems and their sources; the Abecedarium Nordmannicum | Public domain (published 1915). Two short phrases are quoted with `quote_license: public-domain`. The OCR text is rough in places; only clean sentences were quoted. | 2026-11-08 |
| [The Unicode Standard 15.0](https://www.unicode.org/versions/Unicode15.0.0/ch08.pdf), section 8.7 "Runic", pp. 353 to 355 | The futhark named from its first six letters; 24 original runes and their usual transliteration; the 16-rune younger futhark; long-branch and short-twig forms; some 6,000 known inscriptions; direction of writing, mirrored and upside-down characters | Copyright Unicode, Inc. Facts only, restated; nothing is quoted. The extracted text lost the glyphs þ, ï and ŋ, so the transliteration letters are cited from the pack and English Wikipedia as well. | 2026-11-08 |
| [Dictionary.com](https://www.dictionary.com/) entries *rune, futhark, inscription, Proto-Germanic* (Random House Unabridged, 2023; Collins English Dictionary, 2012) | The word *rune* and its Old Norse source; the name *futhark* from the first six letters; the older and younger futhark and the futhorc; the definition of an inscription and of Proto-Germanic | Copyright Dictionary Media Group, HarperCollins and others. Definitions restated in new words. | 2026-11-08 |
| Kveldulf Gundarsson, *Teutonic Magic* (Llewellyn, 1990), read in the 2002 electronic edition (pp. 14, 69 to 70, 96 to 97) | *Aettir* as "eights" or "families"; the names of the three aettir in modern use; the aettir kept in the Younger Futhark; an argument that reversal carries no meaning | Copyright the author. A practitioner and scholar of Germanic religion; used for what he states about the structure, and attributed in the text. His readings of the runes are not used. | 2026-11-08 |
| Geir T. Zoëga, [*A Concise Dictionary of Old Icelandic*](https://archive.org/details/zoegaaconcisedictionaryofold) (Oxford, 1910) | *ætt* "family, extraction"; *myrkr* "dark"; *stafr* "written letter, stave" | Public domain. The scanned text is a rough OCR; entries were read, not quoted. | 2026-11-08 |
| English Wikipedia, [Elder Futhark](https://en.wikipedia.org/wiki/Elder_Futhark), [Runic magic](https://en.wikipedia.org/wiki/Runic_magic), [Rune poem](https://en.wikipedia.org/wiki/Rune_poem) (wikitext) | Pointers only: alternative names of the Elder Futhark; "what the groups were originally called remains unknown"; the reconstructed rune names and the algiz and thurisaz exceptions (citing R. I. Page, 2005); the transliteration and phoneme table; the blank rune in modern sets (citing Blum, 2000); the four rune poems | CC BY-SA 4.0. No sentence is copied. Each pointer is marked as such in the term. | 2026-11-08 |
| [RunicHub](https://www.runichub.com/post/reversed-runes-meaning), "Reversed Runes: Merkstave Meanings and How to Read Them"; the [Runeworker blog](https://blottytinesrunemagic.blogspot.com/2010/01/runes-and-reversals.html), "Runes and Reversals" (24 January 2010) | How practitioners use the word *merkstave*; that reading upright and reversed runes is a modern practice; which runes look the same turned over (nine; another count of 15 reversible) | Copyright the authors. Practitioner and commercial sources, attributed as such in the text. Only the use of a word and the shapes are taken; their reversed readings are not. | 2026-11-08 |
| Chinese Wikipedia, [盧恩字母](https://zh.wikipedia.org/wiki/%E7%9B%A7%E6%81%A9%E5%AD%97%E6%AF%8D), [原始日耳曼語](https://zh.wikipedia.org/wiki/%E5%8E%9F%E5%A7%8B%E6%97%A5%E8%80%B3%E6%9B%BC%E8%AF%AD), [字母转写](https://zh.wikipedia.org/wiki/%E5%AD%97%E6%AF%8D%E8%BD%AC%E5%86%99), [卢恩石刻](https://zh.wikipedia.org/wiki/%E5%8D%A2%E6%81%A9%E7%9F%B3%E5%88%BB); 萌娘百科 [卢恩文字](https://zh.moegirl.org.cn/%E5%8D%A2%E6%81%A9%E6%96%87%E5%AD%97) | Chinese wording of the terms: 卢恩字母, 符文, 弗萨克, 弗托克, 古弗萨克, 后弗萨克, 卢恩诗, 转写, 原始日耳曼语, 铭文 | CC BY-SA 4.0 (Wikipedia). Usage pointers, not sources of fact (the 盧恩字母 article is a partial translation and carries a request for better references). Nothing is copied. | 2026-11-08 |
| Seshatlas itself: the built-in deck `decks/elder-futhark` (`deck.yaml`, `ATTRIBUTION.md`), SPEC 7.5, and the web catalogs (`reading.ts`, `methods.ts`) | The 24 runes, their aettir, transliteration letters, the nine runes that cannot be reversed, the blank rune, the labels Upright and Merkstave, the Chinese interface words | Same licence as the project. | 2026-11-08 |

## Sources that could not be opened

These were tried and are **not** used for any claim. A person who signs the terms off may want them.

- The Danish National Museum runes pages (natmus.dk): the site was closed for maintenance. The Uppsala University runic-research page returned "not found", and the Kiel Runenprojekt (runenprojekt.uni-kiel.de) and the Norwegian encyclopaedia entry `snl.no/runer` did not answer. They would back the earliest inscriptions and the Elder Futhark in a scholarly database.
- Britannica, Merriam-Webster and Collins directly were not tried again (the pilot found them closed to a plain fetch); Dictionary.com carries the Collins and Random House text instead.
- Edred Thorsson, *Futhark: A Handbook of Rune Magic* (1984), the book in which *merkstave* and the nine "immutable" runes are said to belong: the lending-library scan on archive.org refused the download (401), and a scribd, an issuu and a PDF copy were refused or not found. Ralph Blum, *The Book of Runes* (1982), was not available either. The statements about them are therefore made only as reports of what the blog and Wikipedia say.
- The printed standard works: Ralph W. V. Elliott, *Runes: An Introduction* (1981); R. I. Page, *Runes* and *The Icelandic Rune-Poem*; Klaus Düwel, *Runenkunde*; Looijenga, *Texts and Contexts of the Oldest Runic Inscriptions*. English Wikipedia cites them for the aettir, the reconstructed names and the rune poems.
- No Chinese book or museum text on runes was found. The Chinese terms with no settled rendering are listed in `docs/handoffs/m83-runes-spreads-status.md` for the wording review.
- An ISO standard for runic transliteration: none was found, so none is cited. The Unicode Standard is the only standard text that was read.

## Terms left out

See `docs/handoffs/m83-runes-spreads-status.md`, "Terms I dropped and why".
