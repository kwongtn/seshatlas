# Attribution: Human Design glossary (guide pack `human-design-glossary`)

Built-in guide pack, version 1.0.0, scope `human-design`, namespace `human-design`: 4 terms in `en` and `zh-CN` (8 entries), no background entries. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-12-01 for the Human Design centres and channels picture (MM.D wave 4) and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. The text is **written by the project from the project's own tables** (the pack `human-design-default`) and from the
code that draws the picture. **There are no third-party sources.** No text of any book, site, calculator or other party is copied or paraphrased, and no `url` is cited.

**Seshatlas is not affiliated with or endorsed by Jovian Archive or any other party that claims rights in the Human Design System.** The label "Human Design" names what is computed and is used as a plain
description. This guide carries no name of a gate, channel, centre, type, authority or profile, no picture and no text of the tradition: the marks and claimed works of the rights holder are never used in a
term, a key or an alias. What the owner decided about this, and why, is in `docs/adr/0125-mm6-human-design.md` ("What the owner answered", "Licence reading"). That is a reading, not legal advice.

The ids `human-design:centre`, `human-design:channel`, `human-design:gate` and `human-design:defined` are the only ones this guide defines. They are the four structure words that the picture's
marks carry (`HUMAN_DESIGN_CENTRES_TERMS` in `packages/core/src/chartviz/terms.ts`): a circle on the ring, a line between two circles, the number written at one end of a line, and the second ring or the
solid line of a listed centre or channel. **Left out on purpose:** the name of any centre, channel or gate, what any of them means or is for, what a listed centre or channel does or shows about a
person, any word of good or bad and any advice (the refused list is in `docs/handoffs/mm-6-status.md` section 9). The entries say only what a mark is, how it is drawn and where its number comes from.
The ring layout is the project's own and is not described as the usual or the conventional figure of anyone.

## How the sources are used (read this before signing the guide off)

**The drafter opened only the repository's own files**: the pack `packages/packs/methods/human-design-default` (`centres.yaml`, `channels.yaml`, `wheel.yaml`, and its `ATTRIBUTION.md` for the facts of the
tables), `packages/core/src/chartviz/human-design-centres.ts`, `human-design-geometry.ts` and `human-design-centres-strings.ts` (what each mark carries and the picture's own words),
`packages/core/src/providers/human-design.ts` (the rule that lists a channel) and `docs/adr/0125-mm6-human-design.md`. It opened no web page and no book. The facts the entries state, each checked against
those files: the nine centres hold the 64 gates once each (3, 6, 11, 8, 4, 9, 7, 7 and 9 gates); the 36 channels are pairs of gates of two different centres, written with the smaller number first; a gate is
360/64 = 5.625 degrees, the wheel starts at 302.0 degrees of tropical longitude and lists the 64 numbers in a fixed order; four gate numbers end three channels each and every other gate ends one, so the
picture writes those four numbers at the end of each of their channels; a channel is listed when both its gates are active, the active gates being those of the 13 bodies at birth and at the design moment.
The second pass that GUIDE-PACKS asks for (an independent check that each citation resolves and supports its sentence, with `checked_by`) has not been made.

One fact is deliberately **not** written: the rule that a centre is listed when it is an end of a listed channel (`deriveFacts` in `providers/human-design.ts`). The entry for `defined` says that the chart lists
its defined centres and its defined channels, and gives the rule for a channel only; the owner may add the rule for a centre.

## Deviations from the rules of `docs/GUIDE-PACKS.md` (for the owner)

1. **The zh-CN text was not written from Chinese sources.** GUIDE-PACKS asks for a Chinese guide to be written from Chinese sources. No Chinese source on Human Design was consulted. The Chinese was written from the same facts as the
   English and from the picture's own Chinese words (`human-design-centres-strings.ts`), and it needs a native reader. It is not a sentence-by-sentence translation. Traditional Chinese is not a file of this guide: the app converts the Simplified text.
2. **No `url` is cited** anywhere, for the reason above.
3. **No background entries** (they need a history source the drafter has opened, and the owner's decision of 2026-11-26 keeps the tradition's history out).

## Sources

| Source | What it supports | Licence or status | Opened by the drafter |
|---|---|---|---|
| Seshatlas pack `packages/packs/methods/human-design-default` 1.0.0: `centres.yaml`, `channels.yaml`, `wheel.yaml` | The nine centres with their gate numbers, the 36 channels as pairs of gates, the wheel of 64 gates (302.0 degrees, 5.625 degrees each, a fixed order), the rule that a channel is defined when both its gates are active | CC0-1.0 (the project's own); numbers only, its own `ATTRIBUTION.md` lists where the numbers were checked | Yes |
| Seshatlas `packages/core/src/chartviz/human-design-centres.ts`, `human-design-geometry.ts`, `human-design-centres-strings.ts` | What each mark of the picture carries (the circle, the second ring, the solid and the dashed line, the gate number) and the picture's own Chinese words | Same licence as the project | Yes |
| Seshatlas `packages/core/src/providers/human-design.ts` | The active gates (13 bodies at birth and at the design moment) and the lists of defined centres and channels | Same licence as the project | Yes |
| Seshatlas `docs/adr/0125-mm6-human-design.md` and `docs/handoffs/mm-6-status.md` section 9 | What the app may and may not say about this system | Same licence as the project | Yes |

## Words for a native reader (to join `docs/WORDING-REVIEW.md`, section "MM.D Wave 4 guides")

zh-CN headwords taken from the picture's own strings: 中心, 通道, 门 and 已定义 (and 未定义, 内环, 实线 and 虚线 in the entries). Words the drafter chose for this guide: **轮** for the wheel of 64 gates, **激活** for an active gate,
**回归黄经** for tropical longitude, and **盘** for the chart. The label "Human Design" is written in Latin letters in this guide, whose own name is "Human Design 术语"; the tab's candidate Chinese label is
discussed in `docs/WORDING-REVIEW.md` ("MM.6 Human Design") and is not repeated here.
