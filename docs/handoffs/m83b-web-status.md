# Web status, M8.3b "Tradition hints on the screens"

Decision record: [ADR-0084](../adr/0084-tradition-hints.md) (the placements as applied, the per-route table, what lost its slot, the pack fields). Plan: `docs/ideas/m8-beginner-mode.md`
(sections 2, 3.3, 5, 7: the M8.3 row). Builds on [ADR-0078](../adr/0078-beginner-mode-switch-and-hint.md), [ADR-0080](../adr/0080-app-help-terms.md),
[ADR-0081](../adr/0081-guides-in-the-web.md), [ADR-0082](../adr/0082-built-in-guides.md). SPEC.md, README.md, `schemas/`, core, the server and `packages/packs/guides/` were not touched.

**State: built and committed (2026-11-08).** M8.4 (chart glossaries), M8.5 and M8.6 (backgrounds) are other slices; M8 as a whole is not done.

## Commits

- `738a2ab` feat(web): the placements, `lib/help/tradition.ts`, `PackNote`, the `help` on `Page`/`HexagramSummary`/facts heads, the catalogs (en, zh-CN, generated zh-TW), the removal of the sample line, the unit tests.
- `f3ca727` test(e2e): `m83-tradition-hints.spec.ts`, the `m80` and `m81` edits.
- docs (this file, ADR-0084, a note in `docs/TRYING-IT-OUT.md`): the commit after this one.

## Counts

- **31 of the 99 tradition terms placed** (tarot 7, spreads 10, I Ching 6, Lenormand 3, playing cards 3, runes 2) on 14 kinds of screen; 68 live in the Glossary only (the reasons are in the ADR).
- Per-route (i) now, 1280 px and 390 px alike (M8.2's included): New reading 5 (6 with a card placed), Edit reading 5, I Ching wizard 5, Reading 4 (tarot) and 5 for a Lenormand, I Ching or runes reading
  (4 for playing cards), Deck 3 to 4, Card 3, Spread 3, Library > Methods > I Ching 3. Unchanged: Home, About, Timeline 1, Search 1, People, Person 1, Statistics 6, Export 6, Paste 1, Open loops 2,
  Settings 6, Packs 0, Trash 0, Library lists 1. No route is over 8 or, at 390 px, over 6.
- **Pack fields** (`PackNote`): few packs fill them (one spread description, two deck notes of the built-ins). The spread page and the deck page already show description, instructions and notes to everyone, so
  nothing is added there; the wizard gets "About this spread" (the description) and "About this deck" (the notes), Beginner mode only, collapsed.
- Tests: web unit 1270 passed (111 files; new `help/tradition-hints.svelte.test.ts` with 8, 2 added to `app-terms.test.ts`, 1 to `help-prop.svelte.test.ts`, 1 removed from `GuidePacks.svelte.test.ts`);
  `corepack pnpm --filter @seshatlas/web typecheck` clean; Biome clean on my paths. E2E: `m83` 15 passed; with it `m80`, `m81`, `m82` (both), `m84`, `m71`, `m73`, `m75`, `m76b`, `m7r`, `m61-a11y`:
  all green (52 passed in the second batch; 4 skipped tests that are not mine).

## For the orchestrator

1. **`corepack pnpm i18n:zh-tw --check` fails only on the conversion table** (`packages/core/src/i18n/hant-table.generated.ts`, as announced). I ran `corepack pnpm i18n:zh-tw` once for my own strings (zh-TW
   `help.ts` and `settings.ts` are committed). The run also rewrote the table; I put the committed copy back by copying a backup over it, so the table is as it was and is NOT in my commits. Regenerate it after all guides land.
   Until then a zh-TW popover of a later guide may keep some Simplified characters (the `m83` zh-TW tests check Chinese text, the Traditional footer and `lang="zh-Hant"`, not every character).
2. **`e2e/tests/m81-guides.spec.ts` was red before this slice**, for a reason outside it: its Glossary counts (`article` = 31) assumed one built-in guide, and there are nine now. I changed the counts to the tarot section
   (`section[aria-labelledby="scope-tarot"]`), along with the "Try one: Arcana" removal. `m84-chart-terms.spec.ts` has uncommitted edits of another agent in the tree; I did not touch or commit it.
3. **A bug fixed on the way** (in the same commit): `routes/library/methods/[id]/+page.ts` loaded the `methods` catalog area only, so the hexagram table opened directly showed "annotations.toggle" in the wording panel.
4. **The full e2e** was run once when the machine was quiet (after all commits above): 334 passed, 23 skipped (skips that were there before), 0 failed, 8.8 minutes, Chromium only.
5. **`docs/IMPLEMENTATION.md` and `docs/WORDING-REVIEW.md` were not edited** (yours). The Chinese of the new strings (关于这个牌阵, 关于这个牌组, 来自卡包：{name}, 由卡包作者撰写，原文照录，不是 Seshatlas 写的。) is new for the
   wording review; zh-TW is generated from it.

## Not verified

- **No screen reader** (VoiceOver, NVDA, TalkBack): how the toggletip, an (i) inside a column or row header (the header's name gets longer: "House About House") and the `PackNote` disclosure are announced.
- Only Chromium. WebKit and Firefox were not run.
- The wording of the zh-CN additions was written by an agent; zh-TW is generated and was not read by a person. The glossary texts are still agent drafts (ADR-0082).
- Looked at in screenshots by me: the wizard (tarot and I Ching), the card, spread (three cards, horseshoe), the hexagram table and the runes reading. The rest were counted, opened and axe-checked.
- The Lenormand Houses table is folded (36 rows) in a closed `<details>`; its two (i) are in the page but hidden until it is opened (the browser test opens it). Counted in the budget.
