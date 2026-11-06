# ADR-0065: The 紫微斗数 chart in the scene core, and language independent keys in its payload (M7.2a)

Status: accepted, 2026-11-06. Step M7.2a of `docs/ideas/m7-chart-svgs.md` (4.2, 5.4, 11, 12). Core only: the Svelte grid on this scene is M7.2b.
SPEC.md and README.md were not touched. The picture is a calculation, never an interpretation (P2): no mark says good or bad.

## The payload change (`providers/ziwei.ts`, additive: nothing removed or renamed)

iztro gives the stars only as names in the payload language, and its own keys (`ziweiMaj`, ...) live in a module it does not export
(`i18n`, reached only by a deep import), so the keys are the **zh-CN names**, which are also what chart-data packs use (ADR-0052).
The chart is built once more in zh-CN (it already was, when a pack placed stars) and names are matched by position, which the
placement code already relied on. The new fields are all optional in the types, so an older payload still type-checks.

- `ZiweiStar.key`: the star's zh-CN name (`紫微`), the same in every payload language. Set after the pack's placement, so a star a pack
  added or moved has one too. Not on a period's 流曜 (their names carry the scope, `运马`, `horse(D)`).
- `ZiweiPalace.key`: the role's zh-CN name (`命宫`); `ZiweiPalace.heavenlyStemKey`: the palace stem as a zh-CN character (`壬`),
  because the English payload writes stems as `ren`.
- `ZiweiPeriod.palaceKeys`: `palaceNames` as zh-CN role names, in the same order, for all six periods.
- `ZiweiPayload.mutagen_table`: `{ id, stems }`, the 四化 table the chart used: stem (甲 to 癸) to the four star keys for 禄 权 科 忌. The
  school's table where it has the stem, else the library's own (iztro merges them the same way); `id` is the pack's table id or null.
  `flyingTransformations` needs nothing else. Test: the marks on the stars and every period's four stars equal their stem's row, with and
  without a pack that edits a row.
- `ZiweiPeriod.stars` is now typed (`ZiweiStar[][]`, the 流曜 per palace); it was `unknown`. Their keys are not filled (shortcut: the
  picture does not draw them; do it with 流曜 in a later step).

**Stored snapshots.** A stored snapshot is kept only while `provider_version` and `input_hash` equal what the provider would produce
now (`context/charts.ts`, `snapshots.ts`), and the hash is of the cache key. The ziwei cache key now ends with
`{ payload_shape: 2 }` (`ZIWEI_PAYLOAD_SHAPE`), so every stored 紫微 snapshot and every ETag of the charts route is recomputed on
next read. `version` stays `'1'` on purpose: `apps/server/src/context/charts.test.ts` asserts it, and it is printed in the text footer.
Change `ZIWEI_PAYLOAD_SHAPE` again whenever the payload gains a field. The golden provider texts (`fixtures/providers/golden/ziwei.*.md`) are
rendered text and did not change: the renderer is untouched, a test shows the old shape renders the same text.

## The scene (`chartviz/ziwei.ts`, exported from `@seshatlas/core/chartviz`)

`buildZiweiScene(payload, { strings, density?, layout?, period?, label?, language?, showMinor?, showGods?, flyFrom? })` returns a `Scene` or null
(not twelve palaces). It reads the payload only and never places a star. Like the Western builder: `strings` come from the caller
(`ZIWEI_STRINGS_EN` is a ready set), no name ever goes in, the redacted `label` is in the title only and is not drawn on the face.

- A 4x4 grid of 176 x 208 cells, laid out like `PALACE_CELL` of the screen (a test compares the two tables while the screen keeps its copy).
  Layers: `background`, `grid`, `palaces`, `stars`, `centre`, `flying` (new names in `LAYER_NAMES`, new roles in `Role`).
- Cell: 大限 range and 长生 god in the top corners; 主星 large (bold), 辅星, 杂曜 smaller; 亮度 as text after the name; the 四化 as a
  character (`strings.mutagen`, 禄 权 科 忌 or A B C D) in the tone `mutagen.lu|quan|ke|ji` (red, blue, green, ink; palette entries for light,
  dark and print, in the contrast test as text); role and 干支 at the base; 命宫, 身宫 and 来因 as text marks, never colour; the 神煞
  rows (博士, 将前, 岁前) behind `showGods` (default on for `full` only). Density: `glyphs` is 主星 and 四化 only, `labelled` all but the 神煞.
- Centre: 命主, 身主, 五行局, 阴阳男女 (the year stem's parity and the sex used), lunar and solar dates, 时辰, 干支, the options and the
  pack and school used, and "a calculation, not an interpretation" (also the end of the description).
- `layout: 'vertical'`: a CJK star name is a column, one text node per character at a fixed step of its size (one em), no `writing-mode`.
  Latin names (the English payload) stay horizontal lines in both layouts. A test checks, for 24 charts in three languages and both
  layouts, that no text leaves its cell or touches another text (width estimated: CJK 1 em, other 0.6 em).
- `period`: `natal`, `decadal`, `age`, `yearly`, `monthly`, `daily`, `hourly`. A period shows `palaceNames[i]` and marks only its own four 四化
  (the stars found by name), not the natal ones; the natal 命宫, 身宫 and 来因 marks stay.
- Keys: `ziwei.palace.午` (by branch from the index), `ziwei.star.紫微`, `ziwei.mutagen.ji`, `ziwei.palace.午.role`, `ziwei.centre.soul`;
  the same in every language, period and layout apart from per-character nodes. A payload without keys draws with the star name as the
  key (the same scene for zh-CN; the English name for English), tested.
- `sanFangSiZheng(i)` is `[i, i+6, i+4, i-4]` mod 12; each palace node's `links` are the other three palace keys; a star's `links` is its palace.
- `flyingTransformations(payload, i)`: for the palace stem, where its 禄 权 科 忌 land (palace index, 自化 flag), or null with no table.
  Drawn only with `flyFrom` (off by default): a line per 四化, solid, long dash, dots or heavy, and a ring for 自化.

## Not done (said plainly)

The Svelte view, the period switch, pin and keyboard (M7.2b); outlined text (M7.6); 流曜 keys and drawing; 小限 and 流年 side by side;
a glossary (M8) for the new keys. The 四化 colours are the red, blue, green and black of the practice's tools as the plan records them; the
owner may change them in `tones.ts` alone. The goldens are `fixtures/charts/golden/ziwei-*.svg` (seven files).
