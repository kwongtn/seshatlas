# Handoff: zh-TW interface language (ADR-0044)

Traditional Chinese (Taiwan usage) is a selectable interface language, on the owner's request of 2026-11-05.

## What exists

- Core: `UiLocale` = `en | zh-CN | zh-TW`; `packages/core/src/i18n/hant.ts` (`toTraditional`, exported as `@seshatlas/core/hant`) and
  its generated table `hant-table.generated.ts`; `resolveI18nDisplay`, `resolveI18nDisplayEntry`, `toDisplayText`,
  `needsTraditional`, `prefersTraditional`, `registerTraditionalizer` in `i18n/i18n.ts`. The converter is registered, not imported,
  so the web loads it only for zh-TW; the server registers it in `settings/store.ts`.
- Server: pack views, `resolveMeaning`, the bundle text, the prompt composer and context snapshots use the display resolvers.
- Web: `loadLocale('zh-TW')` / `setUiLocale()` in `i18n/index.svelte.ts` (lazy catalogs + table), `zhText()` and `zhLang()` for the
  lunar labels, the picker entries (Settings, Setup, card language), `preferredUiLocale()`, the font stack in `tokens.css`.
- Generated catalogs: `apps/web/src/lib/i18n/zh-TW/<area>.ts` (do not edit), curated wording in `zh-TW/overrides.ts` (edit).
- Tests: `packages/core/src/i18n/hant.test.ts`, `scripts/i18n-zh-tw.test.ts` (generator samples; the table equals OpenCC on all shipped
  Simplified text), `apps/web/src/lib/i18n/zh-tw.test.ts`, `apps/server/src/settings/zh-tw.test.ts`, `e2e/tests/zh-tw.spec.ts`
  (Settings switch, reload, converted pack name, classical text unchanged, axe light and dark).

## How to regenerate

```sh
corepack pnpm i18n:zh-tw            # writes zh-TW/*.ts and the core table, then runs Biome on the written files
corepack pnpm i18n:zh-tw --check    # lists missing / stale / outdated keys per area; exit 1 if any
```

Run it after any change to a zh-CN catalog file, to `zh-TW/overrides.ts`, or to the Simplified text in a pack. The core test
`scripts/i18n-zh-tw.test.ts` fails when a pack gained Simplified text that the checked-in table converts differently from OpenCC;
the cure is the same command. The check is not in `corepack pnpm check` yet: the orchestrator adds it (a `check` step or a CI line)
once the other streams have landed their strings, then runs the generator one last time.

## How other agents add strings

Add the key to `en/<area>.ts` and `zh-CN/<area>.ts` only, as today (`AGENT-RULES.md`). Do not touch `zh-TW/`. Until the generator
runs, a zh-TW reader sees the zh-CN text converted by the character table, key by key, so nothing breaks or shows English early.
A new lazy area needs no zh-TW edit: the loader globs `zh-TW/*.ts`. Never call `resolveI18nDisplay` on text that will be saved
(editors); use `resolveI18n` there. Hard-coded Chinese in a component (like the 农历 labels) goes through `zhText()` and carries
`lang={zhLang()}`.

## Sizes (gzip)

The first load of `/` grew by about 2 kB (the loader, the registry, three picker entries; the figure includes other streams' work).
The lazy zh-TW group is about 70 kB: the generated catalogs about 50 kB and the table about 21 kB. The service worker
precaches it with the other chunks, so the install download grows by that much.

## Not done / for later

- Wording review by a native reader (`docs/WORDING-REVIEW.md`, section zh-TW).
- `ms` and `ja` stay empty.
- The design gallery (`Gallery.svelte`) still offers en and zh-CN only.
- Stored context snapshots keep `zh-CN` and `en`; if zh-TW text should be stored rendered with Taiwan wording, add `zh-TW` to
  `SNAPSHOT_LOCALES` and a Traditional renderer (needs a snapshot recompute for old readings).
