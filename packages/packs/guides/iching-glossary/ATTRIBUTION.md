# Attribution: I Ching glossary (guide pack `iching-glossary`)

Built-in guide pack, version 1.1.0, scope `iching`: 27 terms in `en` and `zh-CN`, plus background entries (see the last section). Pack licence: `CC0-1.0`.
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

## Background entries (M8.5, tranche 1: method level), added in version 1.1.0

Eight entries in `background/en.yaml` and `background/zh-CN.yaml`, all targeting the built-in method pack `iching`: how the *Zhouyi* and the Ten Wings became one book, the received (King Wen) order, the Mawangdui manuscript,
Shao Yong's Earlier Heaven order, Leibniz and Bouvet, Legge's translation, who wrote which layer, and the dating of the yarrow-stalk and coin methods. Every entry is a draft (`review.status: draft`, `drafted_by: agent`).
They say where a thing comes from and who said so; none says what a hexagram, trigram or line means (P2). Every sentence rests on a text that the drafter fetched and read in full on 2026-11-08, Chinese sources first; the Chinese entries
were written from the Chinese texts, not translated from the English. Every quotation is a short passage of a public-domain text (classical Chinese, Leibniz in French, Legge in English), kept in `sources[].quote`, and was checked by script to occur in
the fetched text (whitespace ignored). Where the sources disagree, the entry names who holds which position and gives no verdict (the sources concerned carry `reports_dispute`). No quotation is taken from a copyrighted page.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| Chinese Wikisource transcriptions of: Ban Gu, *Hanshu* (juan 21, 30, 88); Sima Qian, *Shiji* (juan 4, 47, 130); Chen Shou, *Sanguozhi* (juan 4); Kong Yingda, *Zhouyi zhengyi* (juan 10); Gu Yanwu, *Rizhilu* (juan 1); *Songshi* (juan 427, 435); *Siku quanshu zongmu tiyao* (juan 108); Hu Wei, *Yitu mingbian* (Siku edition, juan 3); Ouyang Xiu, *Yi tongzi wen* (*Ouyang Xiu ji* juan 78); *Zhuzi yulei* (juan 66); *Xici shang* (*Yizhuan*); Zhao Yi, *Gaiyu congkao* (juan 30) | The three sages and the Wings; Fei Zhi; Zheng Xuan and Wang Bi on joining commentary to text; King Wen and the received order; the pairs of the sequence; Shao Yong and the lines of transmission; Ouyang Xiu and Zhu Xi on the Wings; the yarrow-stalk procedure; the coin method | The classical works are in the public domain (authors died more than 100 years ago, works published before 1931). The Wikisource transcription layer is CC BY-SA 4.0; only short quotations are reproduced. | 2026-11-08 |
| James Legge, *The Yî King*, Sacred Books of the East vol. 16 (Oxford, 1882): title pages, Preface, Introduction chapter I (English Wikisource) | Legge's translation, its history and sources; his views on the Wings | Public domain. | 2026-11-08 |
| G. W. Leibniz, "Explication de l'arithmétique binaire" (Académie des sciences, 1703), in Gerhardt's *Leibnizens mathematische Schriften* vol. 7, pp. 223-227 (French Wikisource) | Leibniz on 0 and 1, Fohy's figures and Bouvet's letter | Public domain. | 2026-11-08 |
| Bouvet to Leibniz, 4 November 1701, English translation with notes, Leibniz–Bouvet correspondence project, Swarthmore College (PDF), notes 3 and 4 | Bouvet's three requests; where the diagrams come from (ascribed to Shao Yong, absent from his original writings, first printed in Zhu Xi's *Benyi*) | Copyright the project and its translators. Facts and the editors' notes restated in own words; nothing quoted. | 2026-11-08 |
| Marie-Julie Maitre, "Is the Fuxi liushisi gua fangwei diagram attributed to Shao Yong binary?", *Science in Context* 36 (2023), online 15 August 2025 (Cambridge Core abstract) | The two positions on whether the diagram is binary | Copyright the author and Cambridge University Press. Abstract only; nothing quoted. | 2026-11-08 |
| Edward L. Shaughnessy, "A First Reading of the Mawangdui Yijing Manuscript", *Early China* 19 (1994) (Cambridge Core abstract and page, including note 11) | Discovery in December 1973; the copy of about 175 BCE; the commentaries; publication in 1993; Liu Dajun on the order | Copyright the author and Cambridge University Press. Abstract and one note only; nothing quoted. The paper itself was not opened. | 2026-11-08 |
| Cheng Shaoxuan, "Mawangdui wuxinglei yiji de dute jiazhi", *Zhongguo shehui kexue bao*, 27 February 2019 (nopss.gov.cn) | The tablet of tomb 3 and the burial in the twelfth year of Emperor Wen of Han | Copyright the author and the publisher. Facts restated; nothing quoted. | 2026-11-08 |
| Tze-Ki Hon, "Chinese Philosophy of Change (Yijing)", [Stanford Encyclopedia of Philosophy](https://plato.stanford.edu/entries/chinese-change/) (2019, rev. 2023); Ulrich Theobald, "Yijing 易經 or Zhouyi 周易", chinaknowledge.de (2010) | The layers and their dates; the combination by 135 BCE; the received and Mawangdui orders; the positions on authorship | Copyright the authors. Scholarly sources used for facts only, attributed in the text; nothing quoted. | 2026-11-08 |
| Chinese Wikipedia, 马王堆汉墓, 二进制, 理雅各 (each a pointer, not an independent source) | The excavation dates of tomb 3 and the 168 BCE date; the Chinese title of Leibniz's article; Legge's dates and the years of the *Sacred Books of China* | CC BY-SA 4.0. Facts restated, attributed in the text. | 2026-11-08 |

## Sources for the background entries that could not be opened, or were not used

- Edward Shaughnessy's paper itself, Liu Dajun's "Bo Yi chutan", and the Mawangdui manuscript's images and transcription: not opened. The order of the silk text rests on Theobald; the note on Liu Dajun was read as note 11 on the Cambridge Core page.
- The Chinese translation or text of Leibniz's 1703 article and Chinese scholarship on the reception of the diagrams (the essays on aisixiang.com were read and not used: popular essays that disagree with each other).
- Wikipedia on the hexagram order of the manuscripts from Fuyang and the Shanghai Museum: not used. A Chinese monograph on the history of the yarrow and coin methods was not found; the entry rests on Zhao Yi's note and on Zhu Xi's recorded sayings, and read no Han text.
- ctext.org (forbids scraping): not used. The Chinese Wikipedia article 数字卦 gave an error and was not used.

## Entries left out

See `docs/handoffs/m85-bg-chinese-status.md`.
