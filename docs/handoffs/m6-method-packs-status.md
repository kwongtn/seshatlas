# M6: pluggable method packs (status)

Done 2026-11-05. Design and decisions: [ADR-0045](../adr/0045-pluggable-method-packs.md). Owner decision: the person can choose among
several method packs for one adapter.

## What a person can do
Import a second method pack (`adapter: iching`, own id) in Settings > Packs; it appears under "Method packs" beside the built-in.
"Use this one" makes it the pack for new readings. Saved readings keep their pack; one whose pack is not installed is shown with the
pack in use and the note "Recorded with X, showing Y". Nothing switches automatically.

## API (additive; every new field is optional in the types)
- `settings.method_packs?.active[adapter] = pack id` (whole-document `PUT /api/settings`; unknown id: 422 `VALIDATION_FAILED`, finding
  `METHOD_PACK_UNKNOWN` at `/body/method_packs/active/<adapter>`).
- `Reading.method_pack` (`id@version` or null), `CreateReading.method_pack` / `PatchReading.method_pack` (null or omitted: server
  records the active pack on create, keeps the stored one on patch; unknown or wrong-method ref: 422 `READING_INVALID`
  `METHOD_PACK_UNKNOWN` at `/body/method_pack`).
- `ReadingDetail.method_pack = { recorded, shown, shown_name, substituted }`: load `GET /api/methods/<shown>/data` (URL-encode the ref).
- `GET /api/methods` items: `description`, `license_spdx`, `locales`, `active`, `default`.
- Mirror front matter key `method_pack`, only for readings that have one (not in SPEC Appendix A: see below).

## Code map
- Core: `packages/core/src/methods/pack-choice.ts` (the one resolution; `pack-choice.test.ts`), `domain/reading.ts`, `reading-file.ts`,
  `settings.ts`, `api/views/{readings,packs}.ts`.
- Server: `readings/method-context.ts` (`pickMethodPack`, `methodDataFor`, `methodPackToStore`, `readingMethodPack`), `readings/store.ts`
  (`reindexMethodReadings`), `packs/install.ts` (reindex on install), `packs/routes.ts`, `settings/routes.ts`, migration `0010`.
- Web: `settings/MethodPacks.svelte`, `methods/api.ts`, `ReadingWizard.svelte`, `draft.ts`, `routes/readings/[id]/+page.svelte`.
- Fixtures: `fixtures/packs/valid/iching-alt` (second I Ching, glosses "Alt gloss N"), `fixtures/packs/valid/kipper-mini` (second Lenormand deck).

## Tests
Core `pack-choice.test.ts`; server `readings/method-packs.test.ts` (coexistence, hostile pack, setting validation, record at save, switching
leaves old readings alone, bundles, search, gone pack, legacy reading, edit keeps pack, per-pack ETag, mirror, replace/update reindex, two
Lenormand decks); web `MethodPacks.svelte.test.ts` and additions to wizard, reading page, library and `methods/api` tests; e2e
`e2e/tests/m6-method-packs.spec.ts`.

## Open points
- Owner: add optional `method_pack` to `reading.v1.json` in SPEC Appendix A (agents may not edit SPEC.md); until then a strict external
  validator rejects mirror files of readings that carry it.
- Owner: zh-CN wording to review: 方法包, 新读数使用中, 用这个：{name}, 新读数将使用{name}。, 许可协议, 语言, 保存时使用 {recorded}，现显示 {shown}。,
  名称来自{name}。 (zh-TW is for the orchestrator to regenerate.)
- Not done: language codes in the list are raw (`en, zh-CN`); list rows in the reading list still show no hexagram label (M5 deferral).
