# M5 stream W: web entry and display (status)

Done 2026-11-05. Design and decisions: [ADR-0040](../adr/0040-m5-web-entry.md). API used: [m5-server-status.md](m5-server-status.md).

## User flows and their tests

| Flow | Where | Tests |
|---|---|---|
| Choose a method; it starts with its own previous deck and spread | `ReadingWizard` | `ReadingWizard.methods.svelte.test.ts` |
| Lenormand box: type by number, name or inset; no orientation UI | wizard, `CardChooser`, `card-search.ts` | `ReadingWizard.methods…`, `card-search.test.ts`, `grid-and-faces.svelte.test.ts` |
| Lenormand significator (optional, replaceable) | wizard step, `setSignificator` | `ReadingWizard.methods…`, `draft.test.ts` |
| Grand Tableau grid: house names and numbers, arrow keys, scroll inside the grid | `SpreadLayout`, `position-label.ts` | `grid-and-faces.svelte.test.ts` |
| Runes: Merkstave by Shift+Enter, symmetric runes cannot flip (with the reason) | wizard, `CurrentCard` | `ReadingWizard.methods…`, `grid-and-faces…` |
| Playing cards `7h`, `qs`, `10c`, jokers; text faces with suit symbol and word | chooser, `CardFace`, `card-text.ts` | `ReadingWizard.methods…`, `grid-and-faces…` |
| I Ching cast: technique, six lines bottom-up (buttons or 6-9), live figure and hexagrams, Save gated | `methods/IChingEntry.svelte` | `IChingEntry.svelte.test.ts`, `ReadingWizard.methods…`, `draft.test.ts`, `iching.test.ts` |
| Reading page: cast, both hexagrams, 卦辞/爻辞 labelled, facts | `methods/CastPanel`, `MethodFactsPanel`, `routes/readings/[id]` | `CastPanel…`, `MethodFactsPanel…`, `reading-page-methods.svelte.test.ts` |
| Library: Methods tab, 64-hexagram table with search | `routes/library` | `library-methods.svelte.test.ts` |
| Server findings (`READING_INVALID`) at the field, localized | wizard | `ReadingWizard.methods…` (cast) |

axe (WCAG 2 A/AA, 2.2 AA) runs in en and zh-CN over the wizard (Lenormand Grand Tableau, I Ching), the grid, the chooser, the I Ching
components, the facts panel, the library table and the reading page. The tarot 7-card keyboard test is unchanged and still green
(`ReadingWizard.svelte.test.ts`); `e2e/tests/speed.spec.ts` ran in the e2e stream (7 cards 24 s).

## Files

- `apps/web/src/lib/reading/`: `ReadingWizard` (method choice, cast step, significator step, per-method defaults), `draft.ts` (`method`,
  `cast`, `setSignificator`), `card-search.ts`, `card-text.ts`, `position-label.ts`, `CardFace`, `CardChooser`, `SpreadLayout`,
  `CurrentCard`, `ReadingRow` (method badge).
- `apps/web/src/lib/methods/` (new): `api.ts`, `iching.ts`, `IChingEntry`, `HexagramFigure`, `HexagramSummary`, `CastPanel`,
  `MethodFactsPanel`, `ScrollRegion`, test fixture `iching-fixture.ts`.
- Routes: `library/+page.svelte` (Methods tab), `library/methods/[id]`, `readings/[id]/+page.svelte`; `+page.ts` files that load
  the `methods` string area for the library, new, reading and edit routes.
- Strings: `i18n/{en,zh-CN}/methods.ts` (new lazy area) and additions to `reading.ts`; test fixtures `test/fixtures-m5.ts`.

## For the e2e stream

Method select is labelled "Method"; I Ching lines are radio groups named "Line N (bottom|top)"; technique radios are named by
technique ("Three coins" ...); the significator button is "Name the significator"; the Save button is disabled (with a described
reason) until the cast is complete. The Library methods table is at `/library/methods/iching`.

## Deferred and risks

- Hexagram label on list rows; traditional-to-simplified search fold.
- Rune glyphs need a system font with the Runic block (the name is always shown beside it; left as is).
- Flagged for the owner (zh-CN and wording): `cast.title` 易经起卦; `cast.classical` 经文（公有领域…）; `iching.lineName` 第N爻（最下/最上）;
  互卦 / 变卦 as nuclear / relating; `hexagram.noChanging` 无; aett as 氏族; 命盘; 切比雪夫距离 / 曼哈顿距离; 三张同点 / 四张同点;
  宫位 for house; 代表牌 for significator; "Name the significator" and "Merkstave" wording; the lead line "derived facts, not an interpretation".

## Fix pass after the e2e findings (2026-11-05)

Label in Name (chooser tiles named by their caption; the painted card face of a layout cell is an `aria-hidden` sibling of the button), facts
panel shows names (deck passed in, catalogs as fallback; `facts.orientation`), method-neutral copy, I Ching preview above the lines and the
four values 2 x 2, `ScrollRegion` hint and edge shadow (`layout.scrollHint`), and a "Notes on this reading" list of the server `warnings`
(`detail.warn.*`, once per code, the server's English text for an unknown code; no dismiss). Details and tests: `m5-e2e-status.md`.
New zh-CN wording to review: `layout.scrollHint`, `detail.warn.*`, `facts.orientation` (逆位（Merkstave）), the reader labels (解读者).
