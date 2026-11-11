# @seshatlas/packs

The built-in packs, as committed YAML and images. `decks/rws-1909`, `spreads/*` and `prompts/*` are **generated** by
`scripts/generate-packs`, and `methods/ziwei-default` and `methods/bazi-default` by `scripts/generate-chart-packs`; do not edit those by hand (a test fails if they drift from the generator). The M5 packs
(`decks/petit-lenormand-36`, `decks/playing-cards-52`, `decks/elder-futhark`, `methods/iching`) are **hand-maintained
data**: edit the YAML directly. Personal changes belong in overlay packs (SPEC 6.4).

| Pack | Kind | Version | Licence | Notes |
|---|---|---|---|---|
| `decks/rws-1909` | deck | 1.0.0 | `CC0-1.0 AND MIT` | Rider–Waite–Smith (1909), 78 cards, `en` + `zh-CN` names, WebP images (346 × 600) and a card back. Images are public domain; English meanings are MIT (Tarotoo). See its `ATTRIBUTION.md`. |
| `spreads/single-card` | spread | 1.0.0 | CC0-1.0 | |
| `spreads/three-card` | spread | 1.0.0 | CC0-1.0 | |
| `spreads/horseshoe-7` | spread | 1.0.0 | CC0-1.0 | position meanings confirmed by the owner (ADR-0053) |
| `spreads/cross-6` | spread | 0.1.0 | CC0-1.0 | position meanings confirmed by the owner (ADR-0053) |
| `spreads/celtic-cross-10` | spread | 1.0.0 | CC0-1.0 | explicit card width 0.095, see ADR-0005 |
| `spreads/lenormand-box-9` | spread | 1.0.0 | CC0-1.0 | grid 3 × 3 |
| `spreads/grand-tableau-9x4` | spread | 1.0.0 | CC0-1.0 | grid 9 × 4, houses = card numbers |
| `spreads/grand-tableau-8x4-4` | spread | 1.0.0 | CC0-1.0 | grid 8 × 4 plus four explicit positions `r5c3..r5c6` |
| `spreads/lenormand-line` | spread | 1.0.0 | CC0-1.0 | 3 to 9 cards in a row |
| `spreads/iching-cast` | spread | 1.0.0 | CC0-1.0 | no layout |
| `decks/petit-lenormand-36` | deck | 1.0.0 | CC0-1.0 | 36 cards, `en` + `zh-CN` names, Game of Hope playing-card insets, `en` keyword meanings, orientation none, no images. See its `ATTRIBUTION.md`. |
| `decks/playing-cards-52` | deck | 1.0.0 | CC0-1.0 | 52 cards + 2 jokers, `en` + `zh-CN` names, orientation none, no images, **no meanings** (on purpose). |
| `decks/elder-futhark` | deck | 1.0.0 | CC0-1.0 | 24 runes in three aettir + optional blank rune, glyph and sound, nine non-reversible runes, `en` keyword meanings, no images. |
| `methods/iching` | method | 1.0.0 | CC0-1.0 | 64 hexagrams (King Wen number, six lines, trigram keys, 卦辞 and 爻辞 from Chinese Wikisource), 8 trigrams, cast schema. Adapter code is in `@seshatlas/core`. |
| `methods/ziwei-default` | method | 1.0.0 | MIT | 紫微斗数 chart-data pack (`adapter: ziwei`): 亮度 table, 辅星 and 杂曜 placement rules, 四化 table and four schools (common, 中州, 立春为界, 早晚子时分), **generated** from iztro 2.6.4 by `generate:chart-packs`, so it changes nothing. Do not edit; copy it under another id (`docs/CHART-DATA-PACKS.md`, ADR-0052). |
| `methods/bazi-default` | method | 1.0.0 | MIT | 八字 chart-data pack (`adapter: bazi`): 十神 names (common and classical), 藏干, 纳音, 十二长生 tables and six schools (conventions), **generated** from lunar-typescript 1.8.6. Same rules as above. |
| `methods/chart-style-default` | method | 1.0.0 | CC0-1.0 | chart style (`adapter: chart-style`): the built-in look written out as `palette.yaml` and `layout.yaml`; applying it changes nothing. See `docs/CHART-STYLE-PACKS.md`, ADR-0075. |
| `methods/chart-style-print` | method | 1.0.0 | CC0-1.0 | chart style: greys only, each aspect kind told apart by dash and width. |
| `methods/chart-style-high-contrast` | method | 1.0.0 | CC0-1.0 | chart style: letters at 7:1 or more against the paper, meaningful lines at 4.5:1. |
| `methods/rectification-default` | method | 1.0.0 | CC0-1.0 | question bank of Reverse engineer (`adapter: rectification`, `input_kind: questionnaire`): 17 hard-fact questions (documents, dates, time of day, the sky at the birthplace, pillars and chart facts) in `en`, `zh-CN` and `zh-TW` (the last machine converted, unreviewed), and four school presets. No technique table, no event or personality question. Hand-maintained; copy it under another id (`docs/RECTIFICATION-PACKS.md`, ADR-0105). |
| `methods/rectification-soft` | method | 1.0.0 | CC0-1.0 | the soft pack of Reverse engineer (`adapter: rectification`): a copy of the 17 hard questions and 4 school presets of `rectification-default`, 10 dated life-event questions, and technique tables for 5 soft techniques (transits, secondary progressions and solar arc against the angles; flow-year 四化 in the palaces; luck-period and flow-year stems), 51 rules, each with a source named from memory and unchecked. Soft rules only re-rank candidate windows; nothing is on until a case ticks soft techniques. Hand-maintained (ADR-0110). |
| `prompts/default-prompts` | prompts | 1.0.0 | CC0-1.0 | 2 personas, 7 method blocks (tarot, Lenormand, I Ching, 紫微斗数, runes, playing cards, oracle), 8 context toggles, 2 outputs, 4 guardrails, 2 templates |
| `guides/tarot-glossary` | guide | 1.0.0 | CC0-1.0 | scope `tarot`: 31 terms in `en` and `zh-CN` (arcana, suits, court cards, upright and reversed, querent, significator, spread, correspondence ...), all drafts, no background yet. Agent-drafted from cited sources; see its `ATTRIBUTION.md`. Built-in guides: ADR-0082, `docs/GUIDE-PACKS.md`. |

More than one method pack can serve the same adapter (a second I Ching under its own id installs next to `methods/iching`;
the person chooses the pack new readings use in Settings, and each reading keeps the pack it was saved with): ADR-0045.

Why these were written by hand and where their data comes from: ADR-0038 and each pack's `ATTRIBUTION.md`. An oracle deck is
not shipped (SPEC 7.4 is an example); see `fixtures/packs/valid/tidal-garden-oracle`.

Owner decision (2026-11-01): the zh-CN names are Page = 侍从 (not 侍者) and The Hermit = 隐士 (not 隐者).

## Using it

```ts
import { decksDir, spreadsDir, methodsDir, promptsDir, guidesDir } from '@seshatlas/packs';
// each is an absolute directory holding one sub-directory per pack
```

`index.ts` resolves from its own location with `import.meta.url`, so it is Node-only and needs the package's files on disk
next to it. Do not bundle it into a single file; copy the package's `decks`, `spreads`, `methods`, `prompts` and `guides` folders next to the
bundle (or keep the package external) when deploying.

Read a pack with `readPackDir()` from `@seshatlas/core/node`, check it with `validatePack()` from `@seshatlas/core`, or run
`seshatctl pack validate <dir>`.

## Regenerating

```sh
corepack pnpm --filter @seshatlas/scripts generate:packs
```

- Deterministic: no clock, no randomness; running it twice gives byte-identical files on the same machine and the same
  `sharp` version. (WebP bytes may differ across `sharp`/libvips versions; the YAML does not.)
- Downloads (Tarotoo dataset by commit, 78 Wikimedia Commons scans by URL) are cached in `scripts/generate-packs/.cache/`
  (git-ignored). Once warm it works offline. Wikimedia rate-limits bulk downloads (HTTP 429, `retry-after: 600`); the
  downloader paces itself and honours that header, so a cold run can take a few minutes.
- Every upstream file is pinned by checksum in `scripts/generate-packs/sources.lock.json`; a changed file, a changed
  Tarotoo licence or a missing Commons licence template stops the build. To move a pin, edit `sources.ts`, run once with
  `-- --update-lock`, and review the diff and the licence checks.

## Tests

```sh
corepack pnpm exec vitest run packages/packs scripts
```

`packs.test.ts` checks the card list, canonical keys, image files (WebP, 346 × 600, no metadata, under 6 MB), schema
validity, spread geometry (no overlaps, inside the layout), prompt ids and templates, and runs the engine's pack validator
(zero errors, zero warnings) on every pack. `scripts/generate-packs/generated.test.ts` checks that the committed YAML is
exactly what the generator writes.

## Spread geometry

`geometry.ts` is the verification tool: `rectsFor`, `checkSpread` and `toSvg` turn a free-layout spread into rectangles and
report overlaps, near-misses and positions outside the layout. A card laid across another at the same centre and turned a
quarter (the "crossing" card) is the one overlap allowed. Card proportions used: 600 / 346.
