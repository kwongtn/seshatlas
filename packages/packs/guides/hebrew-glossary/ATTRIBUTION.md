# Attribution: Hebrew calendar glossary (guide pack `hebrew-glossary`)

Built-in guide pack, version 1.0.0, scope `hebrew`, namespace `hebrew`: 5 terms in `en` and `zh-CN` (10 entries), no background entries. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-30 for the Hebrew year picture (MM.D wave 2, slice H-1) and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a month, a day of the count, a sefirah or a name means (SPEC 6.10, P2): a term says what a word is,
or how a thing is counted or arranged. **There are no third-party sources.** No passage of any book or web page is quoted or paraphrased from it.

The ids are `month`, `leap-year`, `omer`, `sefirah-pairing` and `she-be`. **`she-be` is the linking word of an Omer pairing name** ("the inner sefirah she-be the outer one", SPEC 12.10, with no gloss), as the app uses it;
it is not the 72 three-letter names. The 72 names (the `angel` part of the payload) have no id in this guide, and no month, sefirah or name of the 72 is glossed or translated.

## How the sources are used (read this before signing the guide off)

**The drafter opened only the repository's own files**: `packages/core/src/providers/hebrew.ts` and `hebrew-calendar.ts` (the leap-year rule, the months of a year with their lengths, the day of the count, the labels),
the tables `months.yaml` and `omer.yaml` of the pack `packages/packs/methods/hebrew-default`, `SPEC.md` section 12.10 and `docs/WORDING-REVIEW.md` section MM.3b. It opened no web page and no book.
The pack tables carry their own source notes (the day 1 of the count, the order of the months, a public Hebrew calendar the pairings were checked against); this guide repeats the **rules and the structure** of those tables,
not their sources, and leaves the check of those notes to the pack's own `ATTRIBUTION.md`. The second pass that GUIDE-PACKS asks for (an independent check that each citation resolves and supports its sentence,
with `checked_by`) has not been made. Seshatlas is **not affiliated with or endorsed by** any Jewish community, calendar authority or teacher.

## Deviations from the rules of `docs/GUIDE-PACKS.md` (for the owner)

1. **The zh-CN text was not written from Chinese sources.** GUIDE-PACKS asks for a Chinese guide to be written from Chinese sources. No Chinese source on the Hebrew calendar was consulted. The Chinese was written from the same facts as the English
   and from the app's own Chinese words (the `charts.he.*` strings), and it needs a native reader. It is not a sentence-by-sentence translation.
2. **No `url` is cited** anywhere, for the reason above.
3. **No background entries** (they need a history source the drafter has opened).

## Sources

| Source | What it supports | Licence or status | Opened by the drafter |
|---|---|---|---|
| Seshatlas `packages/core/src/providers/hebrew.ts` and `hebrew-calendar.ts`; `SPEC.md` section 12.10 | The leap-year rule, the months of a year with their lengths, the day of the count from 16 Nisan to 5 Sivan, the pairing of a day, `labels.year_months` and `labels.sefirot`, the place gate of the sunset rule | Same licence as the project | Yes |
| Seshatlas pack `packages/packs/methods/hebrew-default` 1.0.0: `months.yaml`, `omer.yaml` | The fourteen month keys and their order in a common and a leap year, the seven names, the table of 49 pairings inner-she-be-outer | CC0-1.0 (the project's own) | Yes |
| Seshatlas `docs/WORDING-REVIEW.md` section MM.3b | That the linking word is left as it is in every language, and the open questions on the Chinese of the month and sefirah names | Same licence as the project | Yes |

## Words for a native reader (to join `docs/WORDING-REVIEW.md`, section "MM.D Wave 2 guides")

zh-CN headwords taken from the app's strings (`charts.he.*`): 俄梅珥计数, 闰年 (the app writes 闰年（13 个月）), 配对 and 月. The headword **coined for this guide**: Sefirah 配对 (the app's 配对 with the Latin name kept).
Month names, sefirah names and `she-be` stay in Latin letters, as in the app, because the questions 1, 3 and 4 of the MM.3b section of `docs/WORDING-REVIEW.md` are still open.
