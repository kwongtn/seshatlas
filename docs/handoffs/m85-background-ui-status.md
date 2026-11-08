# Web status, M8.5 "Backgrounds in the web" (the UI half)

Decision record: [ADR-0086](../adr/0086-guide-backgrounds-in-the-web.md). Plan: `docs/ideas/m8-beginner-mode.md` (sections 3.5, 5, 7: the M8.5 row). Contract: SPEC 6.10 and Appendix A.14; the server half is
[ADR-0079](../adr/0079-guide-pack-kind.md), the store [ADR-0081](../adr/0081-guides-in-the-web.md). SPEC.md, README.md, `schemas/`, core, the server, `packages/packs/guides/`, `docs/IMPLEMENTATION.md` and
`docs/WORDING-REVIEW.md` were not touched.

**State: built and committed (2026-11-08).** This is the UI half of M8.5 only. The first built-in background entries (tranche 1 content) are written by other agents; nothing here was run against real entries, only
against four fixture guides. M8 as a whole is not done.

## Commits

- `6b93a28` feat(web): `lib/help/Background.svelte`, its 12 unit tests, the `background.*` strings (en, zh-CN, generated zh-TW, one override), the `entry`/`scopeView` fixture helpers.
- `291be50` feat(web): the six mounts (card, deck, spread, method pages, `CurrentCard`, `EntityCharts`).
- `531fb10` test(e2e): `m85-backgrounds.spec.ts`, `harness/m85.ts`, and the `m80`, `m81`, `m83` sweeps count `[data-background]`.
- docs (this file, ADR-0086, item 38 of `docs/TRYING-IT-OUT.md`): the commit after this one.
- The zh-TW conversion table (`hant-table.generated.ts`) did not change for these strings, so there is no separate chore commit.

## What is built

One component, `Background`, with props `scope`, `target` (one or a list), `level`, `subject` and `positionName`. Mode off: draws and asks for nothing. Mode on: asks for the scope's merged view (shared
with the (i) of that scope, so one request per scope), and draws nothing when no entry matches. A region named "Background" with its heading, then a closed `<details>` whose summary reads "History and sources.
Not a reading of your cards." Each entry: title (a heading one level lower), kind word, certainty badge (icon and words), the guide's body through `HintMarkdown`, the sources list (https links with
`rel="noopener noreferrer"`, access date as text, a quotation with its licence), the review badge, "From the guide: NAME." Details and the reasons are in the ADR.

## Where it is mounted

| Screen | Scope | Target | Heading level |
|---|---|---|---|
| Card page `/cards/[card]` | canonical key prefix | the card; the group term (major arcana, suit) | 2, under Meaning, never inside it |
| Deck page | `deck.system` | the deck; the group terms the page shows | 2 |
| Spread page | `spreads` | the spread; each position (named above its entry) | 2 |
| Method page `/library/methods/[id]` (only I Ching has a table) | adapter | the method pack | 2 |
| Wizard card panel (`CurrentCard`) | `deck.system` | the card | 3 |
| Person page, chart tab (紫微, 八字, Western) | provider id | the pack new charts use (`activeMethodRef`) | 3, below the picture |

Chart methods have no page of their own: the chart tab was chosen over Settings > Charts (one mount instead of three, and where the chart is looked at). Lenormand, runes and playing cards have no method
pack, so their backgrounds are deck, card, spread and term entries on those pages.

## Tests and counts

- Web unit: `Background.svelte.test.ts` 12 passed; the whole web suite 1282 passed (112 files). `corepack pnpm typecheck` clean for every package; Biome clean on my paths; `i18n:zh-tw --check` clean.
- E2E (Chromium, own `--output` folder): `m85-backgrounds.spec.ts` 19 passed. With it, in one run, `m80`, `m81`, `m82` (both), `m83`, `m84`, `m84c`, `m5-cards`, `m5-iching`, `m6-charts`, `m6-a11y`,
  `m6-annotations`, `m6-method-packs`, `m6-chart-settings` and `a11y`: **124 passed, 4 skipped (not mine), 0 failed**. The full e2e suite and the root `corepack pnpm check` were NOT run (the machine was
  shared and busy); the orchestrator's sweep covers them.

## Not verified

- **No screen reader** (VoiceOver, NVDA, TalkBack): how the region, the closed disclosure, the "Sources" list label and the badges are announced is unverified. Only Chromium ran; Safari's handling of a
  `<summary>` with an icon and a line is untested.
- Forced-colors contrast is not measured (axe cannot); axe ran in forced colors with that one rule off, and in light and dark with it on.
- Nothing ran against real built-in entries. Their targets must be ids the server has (`rws-1909`, `horseshoe-7`, `iching`, `ziwei-default`, `bazi-default`, `western-astrology`).
- Zoom to 200% and 320 px were not tried (390 px was).

## Findings for others (existing, not caused by this change)

1. At 390 px the **spread page** scrolls the whole page sideways (positions table, 542 px) and the **hexagram table page with the mode on** does too (447 px, with no guide of mine installed). The Background
   itself fits (a test checks it). WCAG 1.4.10 (reflow) for those two pages is open.
2. The Glossary page does not show background entries for a term, and no screen asks for a `term` entry other than the major-arcana and suit group terms of `DECK_TERMS`.

## Open questions

1. **`method` entries and a chosen method pack.** A method entry is about a pack id, so a person who chose a custom 紫微 pack no longer sees an entry written for `ziwei-default`. Should the built-in pack's
   background also show for any pack of that adapter?
2. **Cards with no canonical key** (custom decks of no known system) get no Background on the card page, because the card view does not carry the deck's `system`. Add `system` to the card page response, or accept?
3. **Term entries.** Should the Glossary entry for a term show its background entries, and should a card page ask for the suit's own term (`tarot:wands`) as well as `tarot:suit`? Neither is built.

## New strings for `docs/WORDING-REVIEW.md` (zh-CN, `guides` area; zh-TW is generated)

| Key | en | zh-CN |
|---|---|---|
| `background.title` | Background | 背景 |
| `background.lead.cards` | History and sources. Not a reading of your cards. | 历史与出处，不是对你的牌的解读。 |
| `background.lead.chart` | History and sources. Not a reading of your chart. | 历史与出处，不是对你的命盘的解读。 |
| `background.position` | Position: {name} | 位置：{name} |
| `background.kind.history` | History | 历史 |
| `background.kind.provenance` | Provenance | 来历 |
| `background.kind.culture` | Culture | 文化 |
| `background.kind.iconography` | Iconography | 图像 (zh-TW override: 圖像) |
| `background.kind.etymology` | Etymology | 词源 |
| `background.kind.method` | Method | 方法 |
| `background.certainty.documented` | Well documented | 文献确凿 |
| `background.certainty.traditional` | Traditional account | 传统说法 |
| `background.certainty.disputed` | Disputed | 有争议 |
| `background.certainty.unknown` | Origin unknown | 来源不明 |
| `background.accessed` | accessed {date} | 查阅于 {date} |
| `background.quote` | Quotation (licence: {license}) | 引文（许可：{license}） |

Reused from the Glossary (already in the review list): `glossary.review.draft`, `glossary.review.reviewed`, `glossary.sources`, `glossary.from`. Worth a native reader's eye: 文献确凿 for "Well documented"
and 来历 for "Provenance". zh-TW reads 稽核 for 审核 (the generator's Taiwan wording, as in the Glossary).
