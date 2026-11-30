# Attribution: KP glossary (guide pack `kp-glossary`)

Built-in guide pack, version 1.0.0, scope `kp`, namespace `kp`: 5 terms in `en` and `zh-CN` (10 entries), no background entries. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-30 for the KP sub lord picture (MM.D wave 3, slice K-1) and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a lord, a cusp or a part of the table means (SPEC 6.10, P2): a term says
what a word is, or how a lord is found from a longitude. **There are no third-party sources.** No passage of any book or web page is quoted or paraphrased from it.

The ids `sign-lord`, `star-lord`, `sub-lord`, `sub-sub-lord` and `cusp` are the only ones this guide defines. The picture draws the sub lord on every part of its upper bar, the star lord on every nakshatra of its lower bar
and the cusp on every cusp mark; the sign lord and the sub-sub lord are the other two of the four lords and are columns of the tables beside the picture. The nine planets in the picture carry the ids `planet:*` and
`point:*` that the Western astrology guide already serves, so none of them is defined here, and a namespace listed by two guides would be a validator warning.

**Left out on purpose: a significator and a ruling planet.** The app computes neither (SPEC 12.17, "Not built": ruling planets, the significators of a house or a body, any rule for an event, horary and its numbers, and a dasha),
and any sentence about what a lord, a cusp, a body or a part of the table means for a person is refused for this tab in this version and any later one (`docs/handoffs/mm-5c-status.md` section 9).
So there is **no entry for a significator or a ruling planet, and no entry for a single part, nakshatra, sign or lord**: a lord is a name in the pack's table, and the entries say how it is found.

## How the sources are used (read this before signing the guide off)

**The drafter opened only the repository's own files**: `SPEC.md` section 12.17, `packages/core/src/providers/kp.ts` and `kp-kernel.ts` (the lookup, the cusps, the options), `packages/core/src/chartviz/kp-sublords.ts` (what each mark of the picture carries),
the five tables of the pack `packages/packs/methods/kp-default` (`signs.yaml`, `nakshatras.yaml`, `proportions.yaml`, `table.yaml`, `schools.yaml`) and `docs/handoffs/mm-5c-status.md` sections 3.1 and 3.2 (the 249 parts and the four lords, each computed there in whole numbers).
It opened no web page and no book. The pack's tables carry their own source notes (the order and the years of the lords, the twelve sign lords, the names of the nakshatras); this guide repeats the **numbers and the structure** of those
tables, not their sources, and leaves the check of those notes to the pack's own `ATTRIBUTION.md`. **No KP text was read**: the pack's table is derived from the Vimshottari proportions and re-derived row by row by a test, and the entries
say only that. The second pass that GUIDE-PACKS asks for (an independent check that each citation resolves and supports its sentence, with `checked_by`) has not been made.

No number of arcseconds is written anywhere in the entries (the pack stores the table in arcseconds, which the app never renders): the entries use degrees and minutes. The names of the signs are the pack's own Latin spellings
(Mesha to Meena), as the tab shows them. The name "KP (Krishnamurti Paddhati)" is used, as the tab uses it, as a label of what is computed. Seshatlas is **not affiliated with or endorsed by** K. S. Krishnamurti, his heirs or any
school, teacher, publisher or practitioner of KP astrology.

## Deviations from the rules of `docs/GUIDE-PACKS.md` (for the owner)

1. **The zh-CN text was not written from Chinese sources.** GUIDE-PACKS asks for a Chinese guide to be written from Chinese sources. No Chinese source on KP was consulted. The Chinese was written from the same facts as the English
   and from the app's own Chinese words (the `charts.kp.*` strings of the tab), and it needs a native reader. It is not a sentence-by-sentence translation.
2. **No `url` is cited** anywhere, for the reason above.
3. **No background entries** (they need a history source the drafter has opened).

## Sources

| Source | What it supports | Licence or status | Opened by the drafter |
|---|---|---|---|
| Seshatlas `SPEC.md` section 12.17; `packages/core/src/providers/kp.ts`; `packages/core/src/chartviz/kp-sublords.ts` | The four lords of a longitude, the lookup and the boundary rule, the sub-sub division of the whole sub part, the option that leaves the fourth level out, the cusps (Placidus, Porphyry inside the polar circle, the place gate), what each mark of the picture carries | Same licence as the project | Yes |
| Seshatlas pack `packages/packs/methods/kp-default` 1.0.0: `signs.yaml`, `nakshatras.yaml`, `proportions.yaml`, `table.yaml`, `schools.yaml` | The twelve signs with one lord each, the 27 nakshatras of 13 degrees 20 minutes, the ring of nine lords with their years (120 in all) and the lord of the first nakshatra, the 249 parts | CC0-1.0 (the project's own) | Yes |
| Seshatlas `docs/handoffs/mm-5c-status.md` sections 3.1, 3.2 and 9 | 27 times 9 is 243 sub parts, six sign boundaries cut a sub part in two (249 rows), the star lord and the sub-sub division, what the tab may not say | Same licence as the project | Yes |

## Words for a native reader (to join `docs/WORDING-REVIEW.md`, section "MM.D Wave 3 guides")

zh-CN headwords taken from the app's strings (`charts.kp.*` and `charts.set.kpSubSub`): 星座守护星, Nakshatra 守护星, 细分守护星, 再细分守护星 and 宫头. **The picture's own strings (core `kp-sublords-strings.ts`) say 星座主星,
星宿主星, 分主星 and 分分主星 instead**, words the review of MM.5c asked to avoid (主星 is a 紫微 term, and 星宿 is also the 二十八宿); the guide follows the tab and lists the picture's words as aliases, so a reader sees two vocabularies for one
set of four terms and chooses. Headword **coined for this guide**: 守护星环 (the ring of nine lords, in the entries). Rahu and Ketu are written in Latin letters as the picture does, while the Vedic guide writes 罗睺 and 计都.
