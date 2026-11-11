# MRE F3 status: accessible names contain the visible text (T2 finding 4)

Done. Scope: WCAG 2.5.3 (label in name) on the Start list, plus the same rule on the other `rectify` screens.

## What changed
- Start list (`lib/rectify/start/CaseRow.svelte` unchanged; only the catalog strings):
  - `rectify.start.row.trashNamed`: `Move to trash: {title}` (zh-CN `移入回收站：{title}`, zh-TW `移入垃圾桶：{title}`).
  - `rectify.start.row.restoreNamed`: `Restore: {title}` (zh-CN `恢复：{title}`, matching the visible `common.restore`; it said 还原 before).
  - `rectify.start.row.purgeNamed`: `Delete permanently: {title}` (zh-CN `永久删除：{title}`).
- Same grep over `lib/rectify/**` and `routes/rectify/**` (every `aria-label` on a button): one more offender found and fixed,
  `rectify.cand.conflict.useAgainOf` (visible "Use again") is now `Use again: {answer}` (zh-CN `重新采用：{answer}`).
  Checked and already fine: conflict Ignore, places and fixed-offset Remove, the Review answer-row buttons (`{action}: {question}`).
- zh-TW regenerated with `corepack pnpm i18n:zh-tw`; only the `rectify-start` and `rectify-candidates` area files changed.
- `e2e/tests/mre-a11y.spec.ts`: the `the list of cases` entry removed from `KNOWN` (only that entry).
- Tests followed the new names: `routes/rectify/start.test.ts`, `PurgeCaseDialog.svelte.test.ts`, `candidates.svelte.test.ts`.

## Numbers
- `corepack pnpm e2e tests/mre-a11y.spec.ts --project=chromium -g 'list of cases'`: 5 passed (all five modes, zh-TW included).
- web vitest (start, candidates, i18n, boundary): 89 passed; core `rectify/boundary.test.ts` (P2 lint): 11 passed.
- svelte-check 0 errors, e2e `tsc` clean, biome clean on the owned paths.

## Not done / notes
- `AdoptDialog.svelte` had another agent's uncommitted edit in the tree; not touched or committed here.
- Other, non-rectify screens (Settings trash, People list) use the same `Restore {name}` pattern; out of scope.

## Contract changes needed
None.
