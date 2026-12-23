# Status, M8.4c "Group-term fallback for chart marks"

Decision record: [ADR-0085](../adr/0085-chart-term-fallback.md). Builds on [ADR-0083](../adr/0083-chart-terms.md) and the M8.4b guides (`m84b-bazi-status.md`, `m84b-ziwei-status.md`, `m84b-western-status.md`).
Built 2026-11-08. SPEC.md, README.md, `docs/IMPLEMENTATION.md`, `docs/WORDING-REVIEW.md`, the three guides and the zh-TW conversion table were not touched. Nothing was pushed.

## What shipped (code and tests only, no guide text)

- **Core:** `chartTermFallback(id)` in `packages/core/src/chartviz/terms.ts` (exported from the chartviz index): one pure table, namespace rules plus the 紫微 stars by the provider's three lists.
  No scene, file or key changes: every golden, export and the privacy matrix are byte-identical.
- **Web:** `help/chart-terms.svelte.ts` resolves a term, then its group (`of(term)` for the (i), `explained` de-duplicated by the resolved id for the legend); `SceneFigure.svelte` gives the Hint the group id, the row names the mark and the
  (i) is named `About {mark} (see {group})`; `ChartLegend.svelte` lists a group once under the kind of the first mark that uses it. New string `charts.fig.via` in en, zh-CN and the generated zh-TW (all in the `charts` area).
- **Repository gap test:** `packages/packs/chart-terms-coverage.test.ts`, with an empty `KNOWN_NO_TEXT`; `docs/CHART-TERMS.md` has a "Text" column per id that the test keeps identical.
- Commits: `9b81488` (core), `9f4d7aa` (web), `216dd0c` (packs test and the doc column), `fdc4c54` (e2e). This file and ADR-0085 follow.

## Coverage, per chart picture (ids: own / group / none)

| Picture | ids | own | group | none |
| --- | --- | --- | --- | --- |
| Western wheel (`western`) | 54 | 47 | 7 | 0 |
| 紫微 chart (`ziwei`) | 84 | 32 | 52 | 0 |
| 八字 pillars (`bazi-pillars`) | 92 | 23 | 69 | 0 |
| 八字 sky ring (`bazi-sky`) | 43 | 3 | 40 | 0 |
| **Distinct ids (the branches and planets of the sky ring repeat)** | **254** | **103** | **151** | **0** |

Group targets: `western-astrology:planet` (Mercury to Neptune, 7), `ziwei:辅星` (14 stars), `ziwei:杂曜` (38), `bazi-concept:天干` (10), `地支` (12), `五行` (5), `纳音` (30), `十二长生` (12), `节气` (23).
**No id ends without text** today, so `KNOWN_NO_TEXT` is empty. A group text is general, though: it defines the kind (a planet, a heavenly stem), not the single id.

## What the fallback reaches, and what it does not (read this)

The brief expected a beginner to focus a stem and see the 天干 text. In the pictures the stems, branches, elements, 纳音, stages, solar terms and the 紫微 stars are drawn inside a mark and are **not focusable marks**
(the marks are the Western bodies, signs, houses and aspects, the 紫微 palaces, the 八字 pillars and 大运 cells, and the sky ring's bodies). So:

- The **(i) fallback is seen on 7 ids**: Western Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune and the sky ring's Mercury to Saturn: `About Mercury (see Planet (in a chart))`.
- The other **144 group ids are reached through the legend only**, once each, under the kind of mark (verified on a real 八字 chart: 天干 under "Heavenly stems", 地支, 五行; on the sky ring: 节气 once with 立春 on its own; on a 紫微 chart: 辅星 and 杂曜 once each).
- To let a beginner focus one stem or one star, the interaction layer (ADR-0068, 0070) would need a new mark model. Not done; it is decision 3 of ADR-0085.

## Tests

- Core `chartviz/terms.test.ts`: 25 pass (4 new: targets well formed with no chain or cycle, deterministic and closed-list only, the group of each namespace, the 14 / 14 / 38 star split against 33 real charts). The whole chartviz folder: 257 pass.
- Packs `chart-terms-coverage.test.ts`: 4 pass (one built-in guide per namespace; no unnamed gap and no stale `KNOWN_NO_TEXT` entry, shown to fail both ways; every group has text in every language; the doc column). `guides.test.ts` 29 pass.
- Web `SceneFigure.fallback.svelte.test.ts`: 9 pass. `charts`, `help` and `i18n` folders together: 471 pass. `corepack pnpm --filter` typecheck of core, packs and web (`svelte-check --fail-on-warnings`): clean.
- Server `charts-export.test.ts` (privacy matrix): 43 pass, unchanged.
- Browser `m84c-chart-term-fallback.spec.ts`: 5 pass with the real built-in guides (no fixture import): Western Mercury (title, text, footer, Glossary link landing, one tab stop), Sun keeps its own, the legend once each; 八字 legend and sky Mercury; 紫微 辅星 and 杂曜; mode off asks for no guide and
  draws nothing; axe in light, dark and 390 px with the legend and the group (i) open; zh-CN name. One line of `m84-chart-terms.spec.ts` changed (Venus now shows the planet entry from the built-in guide that follows the fixture guide in the chain).
- Re-run on 2026-11-08: m84, m84c, m71, m73, m74, m75, m76b, m77, m7r, m61-a11y together: 70 passed, 4 skipped (the specs' own skips). m80, m81, m82-app-help, m82-app-help-mcp, m84: all pass except the item below.
- I used `--output=<private dir>` for Playwright: another agent's run clears the shared `e2e/test-results` and made my first axe run fail with ENOENT on a trace file (not a test failure).

## Not verified, or not done

- **`m81-guides.spec.ts` "Settings > Packs > Guides and the Glossary, phone" fails** (axe `target-size`, `button[data-hint="app:orientation"]` on the deck page). That page is part of the M8.3b agent's uncommitted work
  (`apps/web/src/routes/library/decks/[ref]/+page.svelte`); it is not this slice. Nothing in M8.4c touches `app:orientation`.
- The root `corepack pnpm check` and the full e2e were NOT run (the machine was not quiet: other agents were running Playwright). `e2e` typecheck fails in another agent's untracked `m83-tradition-hints.spec.ts` (line 112), not in mine.
- `corepack pnpm i18n:zh-tw`: I ran it once after adding `charts.fig.via`. It also rewrote the shared conversion table (`packages/core/src/i18n/hant-table.generated.ts`) because it now holds guide text; I restored that file to its committed state and did
  NOT commit it, as instructed. Committed from that run: only `zh-TW/charts.ts` (one line, 見). `--check` will still fail until the orchestrator regenerates the table. The tree also holds the M8.3b agent's uncommitted `zh-TW/help.ts` and `settings.ts`: untouched.
- No screen reader. The (i)'s accessible name `About Mercury (see Planet (in a chart))` and the legend's group headings are not heard by ear. The name mixes the chart language (the mark) with the interface language (the group) when they differ.
- I looked at a 390 px screenshot of the 八字 legend and of the Western (i) once; no design review. Only Chromium.
- The fallback text is as good as the guides: the guides are agent drafts (`review: draft`). `ziwei:辅星` and `杂曜` list their rules, not each star; the planet entry lists planets, not Mercury.
- `docs/CHART-TERMS.md` rows that hold `|` inside backticks (for example `bazi.pillar.<year|month|day|hour>`) already broke the Markdown table before this change; the new column is second, so it is not affected, but those cells render wrongly. Not fixed (the strings are in `terms.ts`).

## Questions for the owner

1. Is a general planet entry on Mercury (and a general 辅星 text on 左辅) enough, or should the guides get one short entry per id (ADR-0085 decision 1)? Own entries override the fallback with no code change.
2. Legend: group entries sit under the kind of mark that first uses them. A separate "General" heading instead? (ADR-0085 decision 2.)
3. Should a stem or a star be focusable for a beginner? (ADR-0085 decision 3.)

## Files to review

`packages/core/src/chartviz/{terms.ts,terms.test.ts,index.ts}`; `apps/web/src/lib/help/chart-terms.svelte.ts`; `apps/web/src/lib/charts/{SceneFigure.svelte,ChartLegend.svelte,SceneFigure.fallback.svelte.test.ts}`;
`apps/web/src/lib/i18n/{en,zh-CN,zh-TW}/charts.ts`; `packages/packs/chart-terms-coverage.test.ts`; `docs/CHART-TERMS.md`; `e2e/tests/m84c-chart-term-fallback.spec.ts`, `e2e/tests/m84-chart-terms.spec.ts` (one line); `docs/adr/0085-chart-term-fallback.md`.
