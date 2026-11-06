# ADR-0058: The language of the birth charts is its own setting

Status: accepted, 2026-11-06. Builds on ADR-0044 (zh-TW), ADR-0046 (providers), ADR-0050 (chart copy), ADR-0052 (chart-data packs) and
ADR-0054 (chart choices). SPEC.md and README.md were not touched.

## Why

The owner reads the interface in English and the charts in Chinese ("people like me"). Until now the words of a chart followed the interface,
except the 紫微 star names (their own `ziwei.language`, hidden in Settings) and the Copy button (its own select on the page). Three controls, none
of them about "the charts".

## Decision

1. **One setting, `charts.language`**: `auto` (default, "Same as interface") | `en` | `zh-CN` | `zh-TW`. It is an additive optional key of the Charts
   group, beside `ziwei`, `bazi` and `western`. Old settings stay valid. `null` clears it. `PATCH /api/settings/charts` merges it; a `PUT /api/settings`
   that leaves `charts` out keeps it (N12 is unchanged; a test covers it). It is remembered on the server, not in `localStorage`: 紫微 names are
   calculated by the server in this language, and the choice should follow the person to another browser.
2. **`ziwei.language` is superseded, not removed.** The effective choice is `charts.language`, else a stored `ziwei.language`, else `auto`
   (`chartLanguageChoice`). A person who had set the old key keeps their charts exactly as they were; the Settings page shows that value as the one
   choice and saving it writes the new key and drops the old one (`mergeCharts` deletes `ziwei.language` whenever `language` is sent). A document that
   says `language: 'auto'` ends the old key's say. Consequence: an old explicit 紫微 language now also applies to the western and 八字 words.
3. **Where to change it.** A labelled radio group ("Chart language", `Segmented`, a `fieldset`/`legend`, native radios, arrow keys) on the Birth
   charts section itself, next to the as-of date: one tap, saved at once (`PATCH`, then the settings document is reloaded and the charts are asked for
   again). If it cannot be saved the old choice stays and a message says so. Settings, Charts shows the same value as a select ("Language of the
   charts", the default marked) in its own group; the old select inside the 紫微 group is gone.
4. **What `auto` means.** The interface language, English for a locale without chart words. One existing default is kept on purpose: with an English
   interface the 紫微 star and palace names stay Chinese (zh-CN), because iztro's English names are a free translation (ADR-0046); the Settings hint says
   so. So no default output changes, the golden files are untouched, and nobody's stored chart goes stale. An explicit `en` gives the English names.
   For the same reason the English extras (the 八字 glosses and the notes below) wait for a choice: `auto` in an English interface looks as it always did.
   One default does change for the better: with a Traditional interface the 八字 characters are now Traditional (`lang="zh-TW"`), before they were Simplified.

## What switches

- **紫微**: the star, palace and period names (server, `options.language`, part of "Options used" and of the cache key, so a change recomputes).
- **Western**: planet, sign, house and aspect names (the pack's `labels` per locale; zh-TW is the pack's own zh-TW or a conversion of its zh-CN).
- **八字**: Traditional characters for zh-TW (the converter that already serves the zh-TW interface); English keeps the characters and adds the gloss the
  Markdown tables already use for the ten gods and elements (`tenGodIn`, `elementIn`, exported from core). Terms are Chinese by nature: the page says so.
- **The words around the numbers in the chart region**: table headings, captions, labels, notes, "Options used" and the footer. Cheap and safe here:
  `tIn(locale, key)` is `t` with an explicit locale; the chart section provides the language by Svelte context (`provideChartLang`) and each chart
  component reads it through `chartT()`. Outside a chart section (the reading page's sky) the default is the interface language, as before.
- **`lang`** on the chart region is `en`, `zh-CN` or `zh-TW`, so screen readers and the Traditional glyph variants are right. `html lang` stays the interface.
- **Copy as Markdown and the chart variables in prompts** default to the chart language (one concept): the copy select's first option is now "Same as
  chart language"; an explicit copy language still wins. In a bundle, `{{ziwei.*}}`, `{{bazi.*}}`, `{{western.*}}` and the `charts` texts use the chart
  language when one is chosen and otherwise the card/interface chain as before.

## What does not switch

- The section title, lead, tabs, as-of date, the language control itself, the copy controls and dialog, and the explanations of a chart that cannot be shown
  stay in the interface language: the control must be readable by the person who is changing it.
- Calendar and moon snapshots, MCP tools, the pack names in "Options used" and the 紫微 pack's own school names (they come from the pack).
- In English, a 八字 cell holds Chinese characters and an English gloss in one cell with `lang="zh-CN"`: a screen reader reads the gloss with a Chinese voice.
  Splitting every gloss into its own `lang="en"` span was not worth the markup.

## Where a provider cannot do a language (stated on the page)

| Chart | zh-CN | zh-TW | en |
|---|---|---|---|
| 紫微 | yes | yes | names are a free translation by the chart library (note shown) |
| 八字 | yes | characters converted | terms stay Chinese, glosses on ten gods and elements (note shown) |
| Western | pack names | pack names or converted | pack names; a pack lacking a language for some body or aspect shows those in English (note shown, `packNamesIn`) |

## Privacy and records

No gate changes. A chart's language is not birth data. The copy record already stores its language; "Options used" of a 紫微 chart records the language it
was made in. Snapshots are unchanged: `rendered_text` keeps all three languages, so the copy needs no recomputation; only the 紫微 payload depends on the
setting, through its cache key.

## Tests

Core: `chart-language.test.ts` (choice, legacy key, `auto`, override both ways). Server: `chart-language.test.ts` (setting, PATCH merge, PUT keeps it,
null, legacy key, 紫微 names follow it), `charts-privacy.test.ts` (prompt variables follow it, unchanged on `auto`). Web: `language.test.ts`,
`EntityCharts.svelte.test.ts` (control, switching, stored choice, copy default and override, notes, failure), `ChartsSection.svelte.test.ts`. Browser:
`e2e/tests/chart-language.spec.ts` (English interface with 简体中文 charts, Traditional interface with English charts, persistence after reload, Settings shows
it, axe on all three tabs in three combinations, 390 px).

## Wording to review

New zh-CN strings are in `docs/WORDING-REVIEW.md` (chart language section).
