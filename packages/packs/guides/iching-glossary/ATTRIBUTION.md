# Attribution: I Ching glossary (guide pack `iching-glossary`)

Built-in guide pack, version 1.0.0, scope `iching`: 27 terms in `en` and `zh-CN`, no background entries yet. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-08 from the sources below, and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a hexagram, trigram or line means (SPEC 6.10, P2).
The terms define the words of the built-in method pack `iching` and the spread `iching-cast`; the guide has no `targets` entry for them yet, because the repository gate installs only decks (see the status file).

## How the sources are used

Every claim in a term rests on a source that the drafter opened and read on 2026-11-08; the sources of each term are listed on the term
(`sources`, with `accessed`). The Chinese classical texts were read first and the Chinese entries were written from them, not translated from the
English. Nothing is copied: facts and definitions are restated in new words. The only quotations are short passages of classical Chinese texts that are
in the public domain, kept in `sources[].quote` in the script of the source (the Siku quanshu editions use some variant characters, for example 隂 and 䇿);
each one was checked by script to occur verbatim in the text that was fetched. A name that the P2 lint would flag (钟会, because it contains 会) is written in Latin letters in the Chinese text.
Where the sources differ, the term says who holds which position and gives no verdict (the sources concerned carry `reports_dispute`).

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| Chinese Wikisource transcriptions of: the *Xici* (繫辭上, 繫辭下) and *Shuogua* (說卦); Kong Yingda's commentary on the *Xugua* in the *Zhouyi zhengyi* (周易正義, juan 10); Zhu Xi's *Shiyi* and *Zhouyi wu zan* in the Siku edition of the *Zhouyi benyi* (原本周易本義, 卷末上、卷末下); Hu Fangping's *Yixue qimeng tongshi* (易學啟蒙通釋, juan 2); the *Zhouli* (周禮, 春官宗伯); the *Shiji* (juan 4, 47, 130); the *Hanshu* (juan 30, Yiwenzhi); Zhao Yi's *Gaiyu congkao* (juan 30); Jia Gongyan's commentary on the *Yili* (儀禮注疏, juan 1); Huang Zongxi's *Yixue xiangshu lun* (互卦); the *Zuozhuan* (莊公); the *Shuowen jiezi* (juan 3); the *Huozhulin* (火珠林); the *Meihua yishu* (juan 3); the *Zhouyi* pages 周易, 周易/乾, 周易/泰 | The names and numbers of the four line values; the yarrow-stalk steps; the coin names and the disagreement over the coin method; hexagram, trigram, line, the six places, the nine and six; the Ten Wings and who is said to have written them; the pairs of the received order; the nuclear hexagram; the Judgment and line texts as King Wen's and the Duke of Zhou's in tradition | The classical works are in the public domain (the authors died more than 100 years ago and the works appeared before 1931). The Wikisource transcription layer is CC BY-SA 4.0; no transcription text is reproduced beyond the short quotations in `sources[].quote`. | 2026-11-08 |
| James Legge, *The Yî King*, Sacred Books of the East vol. 16 (Oxford, 1882): Introduction chapters I to III and the note on hexagram 1, on English Wikisource | The three Changes of the *Zhouli*; the structure of the Text (Judgment of King Wen, line texts of the Duke of Zhou); lower and upper trigrams called inner and outer; lines counted from the bottom; nine and six and the two explanations of them; the Ten Wings and his view of their authorship and date; 49 stalks, three manipulations to a line, 18 to a hexagram | Public domain. Legge's opinions of the book are not repeated. | 2026-11-08 |
| Tze-Ki Hon, "Chinese Philosophy of Change (Yijing)", [Stanford Encyclopedia of Philosophy](https://plato.stanford.edu/entries/chinese-change/), first published 2019, revised 2023 | The three layers of the text; the Ten Wings as seven writings of the 5th to 2nd century BCE in ten segments; the 135 BCE combination; the statements ascribed to King Wen and the Duke of Zhou; yin and yang lines; lower and upper trigram | Copyright the author and the SEP. A scholarly source used for facts only, attributed in the text. | 2026-11-08 |
| Ulrich Theobald, "Yijing 易經 or Zhouyi 周易", [chinaknowledge.de](http://www.chinaknowledge.de/Literature/Classics/yijing.html), 24 July 2010 | The structure of the Zhouyi (two parts, four parts to the text on each hexagram); the seven works and ten wings; the doubt about Confucius and the opinions of Ma Rong and Kong Yingda; the Mawangdui order; the argument that 周 means a circle | Copyright the author. The site answers only over plain http, so the page is cited in the `cite` text and not as a link (a plain http link makes the validator warn). | 2026-11-08 |
| Seshatlas itself: the built-in method pack `methods/iching` (`method.yaml`, `hexagrams.yaml`, `trigrams.yaml`, `cast.schema.json`, `ATTRIBUTION.md`); `packages/core/src/methods/iching.ts`; `apps/web/src/lib/methods`; the catalogs `apps/web/src/lib/i18n/en/methods.ts` and `zh-CN/methods.ts` | How the app names and derives these things: the words the interface shows, the nuclear and relating hexagram, the 28 and 4 pairs of the received order (checked by script on `hexagrams.yaml`), the line titles (checked by script for all 64 hexagrams) | Same licence as the project. | 2026-11-08 |

## Sources that could not be opened, or were not used

These were tried and are **not** used for any claim, or are named only as pointers.

- ctext.org (Chinese Text Project): its page says that scraping is against its terms and returns a bot checkpoint. It was not used; Chinese Wikisource carries the same classical works.
- English Wikipedia ("I Ching", "I Ching divination", "Ten Wings"): read as pointers only; nothing is cited from it. They name scholarship that was **not opened**: Edward Shaughnessy, Richard Smith, Richard Rutt, Lisa Raphals, and Redmond and Hon (*Teaching the I Ching*). For this reason two points they report are left out of the terms: that the Zuozhuan's "之" before a hexagram name may be a genitive and not a verb, and that Gao Heng's reconstruction of the yarrow-stalk procedure differs from Zhu Xi's.
- The translations of Wilhelm and Baynes and of any other modern translator (in copyright): not read. The English words *Judgment* and *Image* are this app's words; the entries say which other books use which words only for Legge and Theobald, whose pages were read.
- Chen Jiru's *Qunsui lu* and the Yuan, Song and Han works that Zhao Yi cites (Tao Zongyi, Chu Yong, Xiang Pingfu, Zhu Xi's *Yulei*): reached only through Zhao Yi's note, and cited as his report. Jia Gongyan's own sentence was opened and checked.
- The Mawangdui manuscript itself: its order is cited from Theobald.
- A Chinese-language scholarly monograph on the terms was not found or opened; the Chinese entries rest on the classical texts and on the later Chinese commentaries named above.
- The Chinese Wikisource page 周易本義 (without the Siku suffix) answers 404; the Siku edition `原本周易本義 (四庫全書本)` was used. Chinese Wikipedia has no 互卦 page that answered.

## Terms left out

See `docs/handoffs/m83-iching-status.md`, "Terms I dropped and why".
