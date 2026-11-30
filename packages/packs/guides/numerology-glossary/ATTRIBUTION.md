# Attribution: Numerology glossary (guide pack `numerology-glossary`)

Built-in guide pack, version 1.0.0, scope `numerology`, namespace `numerology`: 8 terms in `en` and `zh-CN` (16 entries), no background entries. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-30 for the numerology pinnacles picture (MM.D wave 2, slice N-1) and the number kinds of the tab, and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a number, a pinnacle, a challenge, a debt number or a lesson means (SPEC 6.10, P2; the refused words of
`apps/web/src/lib/charts/numerology-words.test.ts` apply): a term says how a number is worked out from the date or the spelling. **There are no third-party sources.** No passage of any book or web page is quoted or paraphrased from it.

No other built-in guide served any `numerology:` id before this one, so all eight ids of the closed list are defined here: `life-path`, `pinnacle`, `challenge`, `compound-number`, `master-number-set`, `bridge`,
`karmic-debt` and `karmic-lesson`. The first five are drawn by the pinnacles picture; the last three belong to the tab and to a later picture.

## How the sources are used (read this before signing the guide off)

**The drafter opened only the repository's own files**: `packages/core/src/providers/numerology-kernel.ts` and `numerology.ts` (the reduction, the life path in two methods, the compound, the pinnacles with their ages, the challenges,
the bridges, the debt rule, the lessons), the tables `numbers.yaml`, `schools.yaml` and `letters.yaml` of the pack `packages/packs/methods/numerology-default`, and `SPEC.md` section 12.15. It opened no web page and no book.
The pack tables carry their own source notes (which numbers a school keeps, the ages of the pinnacles, the pairs of the bridges, and that several of these rest on one source lineage or on an owner decision); this guide repeats the
**numbers and the rules** of those tables, not their sources, and leaves the check of those notes to the pack's own `ATTRIBUTION.md`.
The second pass that GUIDE-PACKS asks for (an independent check that each citation resolves and supports its sentence, with `checked_by`) has not been made.

**What the entries say about the word "compound".** The kernel's compound is the total a reduction **starts from** (58 reduces through 13 to 4, and the compound is 58), not the step before the last reduction. The entry says what the code does.
**The words "master", "karmic", "pinnacle", "challenge" and "bridge" are the tradition's names.** The entries say so where they could be misread, and attach no meaning to any of them.
Seshatlas is **not affiliated with or endorsed by** any numerology school, author or service.

## Deviations from the rules of `docs/GUIDE-PACKS.md` (for the owner)

1. **The zh-CN text was not written from Chinese sources.** GUIDE-PACKS asks for a Chinese guide to be written from Chinese sources. No Chinese source on numerology was consulted. The Chinese was written from the same facts as the English
   and from the app's own Chinese words (the `charts.num.*` strings), and it needs a native reader. It is not a sentence-by-sentence translation.
2. **No `url` is cited** anywhere, for the reason above.
3. **No background entries** (they need a history source the drafter has opened).

## Sources

| Source | What it supports | Licence or status | Opened by the drafter |
|---|---|---|---|
| Seshatlas `packages/core/src/providers/numerology-kernel.ts` and `numerology.ts`; `SPEC.md` section 12.15 | The reduction and where it stops, the two life path methods, the compound, the four pinnacles and their ages, the four challenges, the bridge, the debt rule in its two scopes, the lessons, what the payload holds | Same licence as the project | Yes |
| Seshatlas pack `packages/packs/methods/numerology-default` 1.0.0: `numbers.yaml`, `schools.yaml`, `letters.yaml` | The three sets of master numbers, the four debt numbers and the three numbers they are checked on, the ages rule (36 and 9), the two sets of bridge pairs, the school conventions, the range of each letter table | CC0-1.0 (the project's own) | Yes |

## Words for a native reader (to join `docs/WORDING-REVIEW.md`, section "MM.D Wave 2 guides")

zh-CN headwords taken from the app's strings (`charts.num.k.*`, `charts.num.compound`, `charts.num.masters`): 生命路径数, 巅峰数, 挑战数, 桥梁数, 业力债数, 业力课题, 复合数 and 大师数. 毕达哥拉斯 and 迦勒底 are the app's names of the two schools.
Headwords **coined for this guide**: none. 化简 (to reduce) and 化为个位数 (to reduce to one digit) are used for the reduction, following `charts.num.lp.reduceParts`.
