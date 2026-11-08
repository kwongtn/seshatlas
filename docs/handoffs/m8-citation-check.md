# Guide citation check (M8)

Generated 2026-11-08 by `scripts/check-guide-citations.mjs`. Plan: docs/ideas/m8-beginner-mode.md section 5.2, rule 6. Rerun: `node scripts/check-guide-citations.mjs --out docs/handoffs/m8-citation-check.md --json <file> [--cache <dir>] [--retry-unverified]` (needs the network; the cache keeps a rerun from refetching).
This is the mechanical half of the independent pass. It says whether a URL answers and whether a quotation occurs on its page. It does **not** say that a page supports the sentence that cites it: that is the judgement pass, started from the ranked list below.

## Summary

| guide | terms | sources | no URL | distinct URLs | ok | broken | blocked | timeout | redirected | quotes | found | not found | unverifiable |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| bazi-glossary | 35 | 246 | 76 | 12 | 12 | 0 | 0 | 0 | 0 | 40 | 40 | 0 | 0 |
| iching-glossary | 27 | 238 | 68 | 27 | 27 | 0 | 0 | 0 | 0 | 124 | 124 | 0 | 0 |
| lenormand-glossary | 12 | 103 | 21 | 21 | 19 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| playing-cards-glossary | 6 | 40 | 12 | 12 | 11 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| runes-glossary | 13 | 109 | 25 | 18 | 16 | 0 | 1 | 0 | 1 | 8 | 8 | 0 | 0 |
| spreads-glossary | 10 | 82 | 31 | 17 | 17 | 0 | 0 | 0 | 0 | 6 | 6 | 0 | 0 |
| tarot-glossary | 31 | 183 | 47 | 23 | 23 | 0 | 0 | 0 | 0 | 16 | 16 | 0 | 0 |
| western-astrology-glossary | 73 | 494 | 150 | 80 | 78 | 0 | 0 | 0 | 2 | 2 | 2 | 0 | 0 |
| ziwei-glossary | 62 | 526 | 170 | 20 | 20 | 0 | 0 | 0 | 0 | 96 | 96 | 0 | 0 |
| **all** | 269 | 2021 | 600 | 223 (distinct overall) | 216 | 0 | 1 | 0 | 6 | 292 | 292 | 0 | 0 |

**Result.** 223 distinct URLs: 216 ok, 6 redirected, 0 broken, 1 blocked, 0 timed out. 292 quotations: 292 found, 0 not found, 0 unverifiable. 1421 of 2021 sources have a URL; the other 600 are books or the app's own files.

"sources" counts every `sources` item in `terms/*.yaml` and `background/*.yaml` of the guide, both locales (the zh-CN file repeats most English URLs). "distinct URLs" is per guide; the "all" row counts each page once. "Terms" counts distinct term ids.
"no URL" sources (a book, the pack's own files) cannot be checked here. Verdicts: **ok** 2xx with text; **broken** 404, 410, DNS, TLS, connection failure or a soft 404; **blocked** 401, 403, 429, other 4xx, 5xx or a bot-check page (unverifiable, not a failure); **timeout** 20 s; **redirected** 2xx but the final host or path is a different page.

## Ranked: the 25 terms most in need of a human or judgement pass

Score weights: broken URL 5 (each, max 15), quote not found 6 (each), no URL resolves 4, single source 3, only encyclopaedia or dictionary sources 3, drafter's own thin flag 3 (+1 for each further place it is named, max +2), no quotation to check 1, blocked URL 1 (each, max 3), timeout, redirect, missing `accessed` or non-https 1. Ties: fewer resolving URLs first, then guide and id. A heuristic to order the work, not a verdict.

| # | term | score | why |
|---:|---|---:|---|
| 1 | `lenormand` `lenormand:adjacent` | 6 | flagged thin by its drafter (m83-lenormand-playing:85, m83-lenormand-playing:133); no quotation on a page to check; 1 redirected elsewhere |
| 2 | `lenormand` `lenormand:own-house` | 5 | flagged thin by its drafter (m83-lenormand-playing:82, m83-lenormand-playing:133); no quotation on a page to check |
| 3 | `iching` `iching:three-coin-method` | 5 | flagged thin by its drafter (m83-iching:98, m83-iching:145, m83-iching:146) |
| 4 | `lenormand` `lenormand:mirroring` | 5 | flagged thin by its drafter (m83-lenormand-playing:87, m83-lenormand-playing:133); no quotation on a page to check |
| 5 | `spreads` `spreads:single-card` | 5 | flagged thin by its drafter (m83-runes-spreads:110, m83-runes-spreads:150); no quotation on a page to check |
| 6 | `tarot` `tarot:clarifier` | 5 | flagged thin by its drafter (m83-pilot:79, m83-pilot:141); no quotation on a page to check |
| 7 | `western-astrology` `angle:midheaven` | 5 | only encyclopaedia or dictionary sources (en, zh-CN); no quotation on a page to check; 1 redirected elsewhere |
| 8 | `playing-cards` `playing-cards:cartomancy` | 5 | flagged thin by its drafter (m83-lenormand-playing:133); no quotation on a page to check; 1 redirected elsewhere |
| 9 | `spreads` `spreads:horseshoe` | 5 | flagged thin by its drafter (m83-runes-spreads:113, m83-runes-spreads:150); no quotation on a page to check |
| 10 | `bazi` `bazi-concept:流年` | 4 | flagged thin by its drafter (m84b-bazi:111); no quotation on a page to check |
| 11 | `bazi` `bazi-concept:真太阳时` | 4 | flagged thin by its drafter (m84b-bazi:114); no quotation on a page to check |
| 12 | `western-astrology` `angle:imum-coeli` | 4 | flagged thin by its drafter (m84b-western:175); no quotation on a page to check |
| 13 | `western-astrology` `western-astrology:ayanamsa-fagan-bradley` | 4 | flagged thin by its drafter (m84b-western:71); no quotation on a page to check |
| 14 | `western-astrology` `western-astrology:ayanamsa-j2000` | 4 | flagged thin by its drafter (m84b-western:74); no quotation on a page to check |
| 15 | `western-astrology` `western-astrology:ayanamsa-krishnamurti` | 4 | flagged thin by its drafter (m84b-western:73); no quotation on a page to check |
| 16 | `western-astrology` `western-astrology:ayanamsa-lahiri` | 4 | flagged thin by its drafter (m84b-western:70); no quotation on a page to check |
| 17 | `western-astrology` `western-astrology:ayanamsa-raman` | 4 | flagged thin by its drafter (m84b-western:72); no quotation on a page to check |
| 18 | `western-astrology` `western-astrology:ayanamsa-true-citra` | 4 | flagged thin by its drafter (m84b-western:75); no quotation on a page to check |
| 19 | `runes` `runes:blank-rune` | 4 | flagged thin by its drafter (m83-runes-spreads:107); no quotation on a page to check |
| 20 | `spreads` `spreads:three-card` | 4 | flagged thin by its drafter (m83-runes-spreads:150); no quotation on a page to check |
| 21 | `western-astrology` `aspect:biquintile` | 4 | flagged thin by its drafter (m84b-western:122); no quotation on a page to check |
| 22 | `western-astrology` `house-system:koch` | 4 | flagged thin by its drafter (m84b-western:126); no quotation on a page to check |
| 23 | `ziwei` `ziwei-palace:来因宫` | 4 | flagged thin by its drafter (m84b-ziwei:78); no quotation on a page to check |
| 24 | `ziwei` `ziwei:飞化` | 4 | flagged thin by its drafter (m84b-ziwei:150); no quotation on a page to check |
| 25 | `bazi` `bazi-solar-term:立春` | 4 | flagged thin by its drafter (m84b-bazi:112); no quotation on a page to check |

Next, with a score of 3 or more (21): `point:north-node` (4), `western-astrology:ecliptic` (4), `ziwei:将前十二神` (4), `lenormand:game-of-hope` (4), `tarot:suit` (4), `tarot:draw` (3), `tarot:significator` (3), `bazi-concept:阴阳` (3), `iching:image` (3), `iching:nuclear-hexagram` (3), `spreads:cross` (3), `tarot:correspondence` (3), `bazi-concept:晚子时` (3), `bazi-concept:藏干` (3), `bazi-ten-god:日主` (3), `ziwei:四化` (3), `bazi-concept:节` (3), `ziwei:大限` (3), `ziwei:岁前十二神` (3), `iching:judgment` (3), `iching:ten-wings` (3). 129 more terms score 1 or 2 (a redirect, or no quotation to check); the per-term scores are in the JSON.

## bazi-glossary

35 terms, 246 sources (76 without a URL), 12 distinct URLs: ok 12, broken 0, blocked 0, timeout 0, redirected 0. Quotes: 40, found 40, not found 0, unverifiable 0.

### Broken URLs

None.

### Redirected elsewhere

None.

### Quotes not found

None.

### Quotes that could not be checked

None.

### Quotes found only after ignoring punctuation and spacing

Same characters, different punctuation (a classical text printed with or without commas, a line break, a footnote mark). Worth one look, probably fine.

- https://zh.wikisource.org/wiki/%E4%B8%89%E5%91%BD%E9%80%9A%E6%9C%83/%E5%8D%B7%E4%BA%8C: `bazi-concept:藏干`, `bazi-concept:十二长生`, `bazi-concept:大运`, `bazi-ten-god:日主`

### Blocked or timed-out URLs (unverifiable)

None.

### Terms whose URL sources are all blocked, broken or timed out

None.

### Missing or malformed `accessed`, and non-https URLs

None.

### Terms with only Wikipedia or dictionary sources

None.

### Terms with a single source

None.

## iching-glossary

27 terms, 238 sources (68 without a URL), 27 distinct URLs: ok 27, broken 0, blocked 0, timeout 0, redirected 0. Quotes: 124, found 124, not found 0, unverifiable 0.

### Broken URLs

None.

### Redirected elsewhere

None.

### Quotes not found

None.

### Quotes that could not be checked

None.

### Quotes found but very short (under 8 letters or 4 Chinese characters; weak evidence)

A very short string can occur on any page of the same subject; finding it proves little.

- `iching:image` [en] "象曰：" https://zh.wikisource.org/wiki/%E5%91%A8%E6%98%93/%E4%B9%BE
- `iching:image` [zh-CN] "象曰：" https://zh.wikisource.org/wiki/%E5%91%A8%E6%98%93/%E4%B9%BE

### Blocked or timed-out URLs (unverifiable)

None.

### Terms whose URL sources are all blocked, broken or timed out

None.

### Missing or malformed `accessed`, and non-https URLs

None.

### Terms with only Wikipedia or dictionary sources

None.

### Terms with a single source

None.

## lenormand-glossary

12 terms, 103 sources (21 without a URL), 21 distinct URLs: ok 19, broken 0, blocked 0, timeout 0, redirected 2. Quotes: 0, found 0, not found 0, unverifiable 0.

### Broken URLs

None.

### Redirected elsewhere

- https://prismavisions.com/pages/lenormand-the-grand-tableau → https://prismavisions.com/en-my/pages/lenormand-the-grand-tableau. Cited by `lenormand:house`, `lenormand:significator`, `lenormand:adjacent`, `lenormand:knighting`
- https://prismavisions.com/pages/lenormand-understanding-reading-lenormand-how-to → https://prismavisions.com/en-my/pages/lenormand-understanding-reading-lenormand-how-to. Cited by `lenormand:box`

### Quotes not found

None.

### Quotes that could not be checked

None.

### Blocked or timed-out URLs (unverifiable)

None.

### Terms whose URL sources are all blocked, broken or timed out

None.

### Missing or malformed `accessed`, and non-https URLs

None.

### Terms with only Wikipedia or dictionary sources

None.

### Terms with a single source

None.

## playing-cards-glossary

6 terms, 40 sources (12 without a URL), 12 distinct URLs: ok 11, broken 0, blocked 0, timeout 0, redirected 1. Quotes: 0, found 0, not found 0, unverifiable 0.

### Broken URLs

None.

### Redirected elsewhere

- https://www.dictionary.com/browse/-mancy → https://www.dictionary.com/browse/mancy?q=-mancy. Cited by `playing-cards:cartomancy`

### Quotes not found

None.

### Quotes that could not be checked

None.

### Blocked or timed-out URLs (unverifiable)

None.

### Terms whose URL sources are all blocked, broken or timed out

None.

### Missing or malformed `accessed`, and non-https URLs

None.

### Terms with only Wikipedia or dictionary sources

None.

### Terms with a single source

None.

## runes-glossary

13 terms, 109 sources (25 without a URL), 18 distinct URLs: ok 16, broken 0, blocked 1, timeout 0, redirected 1. Quotes: 8, found 8, not found 0, unverifiable 0.

### Broken URLs

None.

### Redirected elsewhere

- https://zh.wikipedia.org/wiki/%E5%8E%9F%E5%A7%8B%E6%97%A5%E8%80%B3%E6%9B%BC%E8%AF%AD → https://zh.wikipedia.org/wiki/%E5%8E%9F%E5%A7%8B%E6%97%A5%E8%80%B3%E6%9B%BC%E8%AA%9E. Cited by `runes:proto-germanic` [zh-CN]

### Quotes not found

None.

### Quotes that could not be checked

None.

### Blocked or timed-out URLs (unverifiable)

- https://zh.moegirl.org.cn/%E5%8D%A2%E6%81%A9%E6%96%87%E5%AD%97 — HTTP 200, almost no text (script-rendered or an interstitial). Cited by `runes:futhark` [zh-CN]

### Terms whose URL sources are all blocked, broken or timed out

None.

### Missing or malformed `accessed`, and non-https URLs

None.

### Terms with only Wikipedia or dictionary sources

None.

### Terms with a single source

None.

## spreads-glossary

10 terms, 82 sources (31 without a URL), 17 distinct URLs: ok 17, broken 0, blocked 0, timeout 0, redirected 0. Quotes: 6, found 6, not found 0, unverifiable 0.

### Broken URLs

None.

### Redirected elsewhere

None.

### Quotes not found

None.

### Quotes that could not be checked

None.

### Blocked or timed-out URLs (unverifiable)

None.

### Terms whose URL sources are all blocked, broken or timed out

None.

### Missing or malformed `accessed`, and non-https URLs

None.

### Terms with only Wikipedia or dictionary sources

None.

### Terms with a single source

None.

## tarot-glossary

31 terms, 183 sources (47 without a URL), 23 distinct URLs: ok 23, broken 0, blocked 0, timeout 0, redirected 0. Quotes: 16, found 16, not found 0, unverifiable 0.

### Broken URLs

None.

### Redirected elsewhere

None.

### Quotes not found

None.

### Quotes that could not be checked

None.

### Blocked or timed-out URLs (unverifiable)

None.

### Terms whose URL sources are all blocked, broken or timed out

None.

### Missing or malformed `accessed`, and non-https URLs

None.

### Terms with only Wikipedia or dictionary sources

None.

### Terms with a single source

`tarot:draw` (en)

## western-astrology-glossary

73 terms, 494 sources (150 without a URL), 80 distinct URLs: ok 78, broken 0, blocked 0, timeout 0, redirected 2. Quotes: 2, found 2, not found 0, unverifiable 0.

### Broken URLs

None.

### Redirected elsewhere

- https://zh.wikipedia.org/wiki/%E6%98%9F%E5%8E%86%E8%A1%A8 → https://zh.wikipedia.org/wiki/%E6%98%9F%E6%9B%86%E8%A1%A8. Cited by `western-astrology:ephemeris` [zh-CN]
- https://zh.wikipedia.org/wiki/%E5%A4%A9%E9%A1%B6 → https://zh.wikipedia.org/wiki/%E5%A4%A9%E9%A0%82. Cited by `angle:midheaven` [zh-CN]

### Quotes not found

None.

### Quotes that could not be checked

None.

### Blocked or timed-out URLs (unverifiable)

None.

### Terms whose URL sources are all blocked, broken or timed out

None.

### Missing or malformed `accessed`, and non-https URLs

None.

### Terms with only Wikipedia or dictionary sources

- `angle:midheaven` (en, zh-CN)
- `western-astrology:ecliptic` (en, zh-CN)

### Terms with a single source

None.

## ziwei-glossary

62 terms, 526 sources (170 without a URL), 20 distinct URLs: ok 20, broken 0, blocked 0, timeout 0, redirected 0. Quotes: 96, found 96, not found 0, unverifiable 0.

### Broken URLs

None.

### Redirected elsewhere

None.

### Quotes not found

None.

### Quotes that could not be checked

None.

### Quotes found only after ignoring punctuation and spacing

Same characters, different punctuation (a classical text printed with or without commas, a line break, a footnote mark). Worth one look, probably fine.

- https://zh.wikisource.org/wiki/%E7%B4%AB%E5%BE%AE%E6%96%97%E6%95%B8%E5%85%A8%E6%9B%B8/%E5%8D%B7%E4%BA%8C: `ziwei-palace:兄弟`, `ziwei-palace:夫妻`, `ziwei-palace:子女`, `ziwei-palace:财帛`, `ziwei-palace:疾厄`, `ziwei-palace:迁移`, `ziwei-palace:仆役`, `ziwei-palace:官禄`, `ziwei-palace:田宅`, `ziwei-palace:福德`, `ziwei-palace:父母`, `ziwei:主星`, `ziwei:大限`, `ziwei-star:紫微`, `ziwei-star:天府`, `ziwei-star:天机`, `ziwei-star:太阳`, `ziwei-star:武曲`, `ziwei-star:天同`, `ziwei-star:廉贞`, `ziwei-star:太阴`, `ziwei-star:贪狼`, `ziwei-star:巨门`, `ziwei-star:天相`, `ziwei-star:天梁`, `ziwei-star:七杀`, `ziwei-star:破军`

### Blocked or timed-out URLs (unverifiable)

None.

### Terms whose URL sources are all blocked, broken or timed out

None.

### Missing or malformed `accessed`, and non-https URLs

None.

### Terms with only Wikipedia or dictionary sources

None.

### Terms with a single source

None.

## Not checked

- Blocked or timed-out pages: 1 distinct URLs (zh.moegirl.org.cn 1). Their quotes are "unverifiable", not failures; a person must open them.
- Pages that answer but are not text (nothing to search): https://www.unicode.org/versions/Unicode15.0.0/ch08.pdf (HTTP 200, not text (application/pdf)).
- archive.org item pages hold no book text: a quote cited to one is searched in the item's full-text file (`_djvu.txt`, OCR, so old spellings and line-break hyphens can differ from the quote).
- A page that answers is not a page that supports the sentence. Only sources with a `quote` were compared with the page text; every other source needs the judgement pass.
- A quote that is found occurs on the page, but this does not check that it sits in the passage the `cite` names.
- Sources without a URL (books, the app's own pack files and code) are not reachable here. A page that is not text (a PDF) is "ok" but its quotes are unverifiable; a page with almost no text (script-rendered, an interstitial) counts as blocked.
- Quotes are compared as written: width, quote marks, dashes, whitespace and case are normalised, Simplified and Traditional characters are not converted.
- Rate: one request start per second per host, four requests at a time. A 429 or 5xx was not retried; run again with `--retry-unverified` to retry blocked and timed-out pages.

