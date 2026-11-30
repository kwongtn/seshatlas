# Attribution: Vedic glossary (guide pack `vedic-glossary`)

Built-in guide pack, version 1.0.0, scope `vedic`, namespace `vedic`: 6 terms in `en` and `zh-CN` (12 entries), no background entries. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-30 for the Vedic dasha picture (MM.D wave 2, slice V-1) and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a period, a lord, a nakshatra or a pada means (SPEC 6.10, P2): a term says
what a word is, or how a thing is counted or arranged. **There are no third-party sources.** No passage of any book or web page is quoted or paraphrased from it.

The ids `dasha`, `period-level`, `balance`, `running-chain`, `nakshatra` and `pada` are the only ones this guide defines. The lords of a period are drawn with the ids `planet:*` and `point:*`
that the Western astrology guide already serves, so none of them is defined here, and a namespace listed by two guides would be a validator warning.

## How the sources are used (read this before signing the guide off)

**The drafter opened only the repository's own files**: `packages/core/src/providers/vedic-kernel.ts` and `vedic.ts` (the first pass through the ring, the sub-periods, the running chain, the cell of a
longitude, the balance), the tables `dasha.yaml`, `nakshatras.yaml` and `year-lengths.yaml` of the pack `packages/packs/methods/vedic-default`, and `SPEC.md` section 12.13. It opened no web page and no book.
The pack tables carry their own source notes (the order and the years of the lords, the width of a nakshatra); this guide repeats the **numbers and the structure** of those tables, not their sources, and
leaves the check of those notes to the pack's own `ATTRIBUTION.md`. The second pass that GUIDE-PACKS asks for (an independent check that each citation resolves and supports its sentence, with `checked_by`) has not been made.

The Yogini table is described as eight lords, each a yogini name tied in the pack to a planet (the table's `graha` field). No yogini name is glossed, and no nakshatra name is glossed or translated.
Seshatlas is **not affiliated with or endorsed by** any school, teacher, publisher or practitioner of Vedic astrology.

## Deviations from the rules of `docs/GUIDE-PACKS.md` (for the owner)

1. **The zh-CN text was not written from Chinese sources.** GUIDE-PACKS asks for a Chinese guide to be written from Chinese sources. No Chinese source on the dasha was consulted. The Chinese was written from the same facts as the English
   and from the app's own Chinese words (the `charts.vd.*` strings), and it needs a native reader. It is not a sentence-by-sentence translation.
2. **No `url` is cited** anywhere, for the reason above.
3. **No background entries** (they need a history source the drafter has opened).

## Sources

| Source | What it supports | Licence or status | Opened by the drafter |
|---|---|---|---|
| Seshatlas `packages/core/src/providers/vedic-kernel.ts` and `vedic.ts`; `SPEC.md` section 12.13 | The first pass through the ring, the share of the nakshatra already crossed, the balance in years and in days, the sub-periods, the tree to level 3, the running chain to level 5, the cell of a longitude | Same licence as the project | Yes |
| Seshatlas pack `packages/packs/methods/vedic-default` 1.0.0: `dasha.yaml`, `nakshatras.yaml`, `year-lengths.yaml` | The two dasha tables (nine lords with 120 years, eight lords with 36 years), 27 nakshatras of 13 degrees 20 minutes with four padas each, the year length that turns years into days | CC0-1.0 (the project's own) | Yes |

## Words for a native reader (to join `docs/WORDING-REVIEW.md`, section "MM.D Wave 2 guides")

zh-CN headwords taken from the app's strings: Dasha, Nakshatra and Pada (kept in Latin letters, as `charts.vd.*` does), 层级, 出生时的余额, 主星 and 在计算时刻运行的周期. Headwords **coined for this guide** and not settled:
运行周期链 (running chain), 主周期, 子周期 and 再细分周期 (the three levels). No Chinese rendering of a nakshatra name was verified, and none is given.
