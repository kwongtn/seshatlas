# Core, server and CLI status, M8.1a "The guide pack kind"

Decision record: [ADR-0079](../adr/0079-guide-pack-kind.md). Authors' guide: `docs/GUIDE-PACKS.md`. Plan: `docs/ideas/m8-beginner-mode.md` (sections 4, 5, 7). Contract: SPEC 6.10 and Appendix A.12 to A.14
(commit `c782dd4`). Built 2026-11-08. SPEC.md, README.md and `schemas/` were not touched. M8 as a whole is NOT done: this is the first half of the M8.1 row; M8.1b (web) is next.

## What I built

- **Core** (`packages/core`): the three schemas as generated types and validators (`gen-types.mjs`: `date` format; Ajv runtime helpers inlined); `guide` in `PACK_KINDS`, the Zod `PackKind` and `LoadedPack`
  (`LoadedGuide { manifest, terms: GuideTermsFile[], background: GuideBackgroundFile[] }`, locale order); the validator `packs/check-guide.ts` (19 `GUIDE_*` codes, documented in `packages/core/README.md`);
  `src/guides/` (pure, browser-safe): `markdownFindings`, `p2Findings` with the word lists in `p2-words.ts`, `activeGuide`/`answeringGuides`/`defaultGuide`/`sortScopes`, `mergeGuides`, `guideReviewCounts`/`guideDrafts`;
  settings group `guide_packs`; four routes and their views (`api/views/guides.ts`).
- **Server** (`apps/server/src/guides/`): `registry.ts`, `views.ts`, `routes.ts`; `guide` in the installer's rename step, the `packs.kind` enum (no migration), the mirror folder `guides/` and install order;
  `checkActiveGuidePacks` in `settings/routes.ts`. Guides import through `POST /api/packs/import` (no new upload route).
- **CLI**: `seshatctl pack validate` reads a guide (folder, zip or `guide.yaml`) and lists its drafts.
- **Web, two catalog keys only** (`settings.packs.kind.guide`, `settings.packs.kindOne.guide`; en, zh-CN, zh-TW): widening `PackKind` made the web's `settings.packs.kind.${kind}` keys fail the typecheck.
  Nothing else in `apps/web` was touched. The Packs list still shows only the five old kinds (`Packs.svelte` has its own `KINDS` array); a guide imported in the dialog installs, and shows as "Guide" in the result line.

## API shapes for the web (all `GET`, session required, in `packages/core/src/api/views/guides.ts`)

- `GET /api/guides` -> `GuideList { items: GuideSummary[]; active: Record<scope, packId>; scopes: scope[] }`. One item per installed guide id (newest enabled version), grouped by scope (built-in scopes first, then
  custom ones). `GuideSummary`: `ref`, `id`, `version`, `name` (resolved in the interface chain), `name_i18n`, `description`, `source`, `builtin`, `enabled`, `latest`, `license_spdx`, `scope`, `namespaces`, `locales`, `targets`,
  `has { terms: locale[]; background: locale[] }`, `counts { terms; entries }` (distinct ids across locales), `review { draft; reviewed; unmarked }` (items of every locale file), `active` (answers its scope first),
  `default` (answers when nothing is chosen). Use it for Settings > Packs > Guides.
- `GET /api/guides/scopes/:scope?locale=` -> `GuideScopeView { scope; locale_chain; guides: { ref, id, version, name, builtin, active }[]; terms: Record<termId, MergedTerm>; background: MergedEntry[] }`. **This is the
  resolver's one call.** Each term id and each entry target is answered by the first guide that has it (the active guide, then the built-in), in the best locale of the chain (the interface language by default, `?locale=`
  to override; never the card language). `MergedTerm`: `term`, `short`, `body?`, `aliases`, `see`, `sources`, `review?`, `from { guide, version, name, builtin, locale, converted? }`. `MergedEntry`: `id`, `target`, `title`, `kind`,
  `certainty`, `body`, `sources`, `review?`, `from`. Use `from.locale` for the `lang` attribute (a Simplified text converted for zh-TW has `converted: true`; its `locale` is still `zh-CN`, so set `lang="zh-Hant"` yourself),
  `from.name` for "From the guide: {name}", and `from.builtin` to tell a built-in guide from the person's. A term id that is absent has no guide: draw no (i) (ADR-0078 `termTiers`). A scope with no guide answers 200 with
  empty `terms` and `background`. The scope of a target: the `system` of a deck, `spreads` for a spread or position, the `adapter` of a method, the namespace's scope for a term (the term id's namespace is NOT always a scope: ask for the scope
  of the page).
- `GET /api/guides/:id/:version/terms/:locale` -> `GuideTermsView { guide, version, locale, terms }` and `.../background/:locale` -> `GuideBackgroundView { guide, version, locale, entries }`: the installed file as written, for the
  glossary page. A pack id with a publisher (`kwongtn/x`) travels as one `encodeURIComponent` segment; `buildPath` does it.
- **Caching:** every guide response sends `ETag` and `Cache-Control: private, no-cache` and answers `If-None-Match` with a bodiless `304`. The scope tag changes with the choice, the locale chain and the packs, so
  the browser may always revalidate. Do not add a `max-age` on the client side.
- **Setting:** `Settings.guide_packs?: { active: Record<scope, packId> }` (an id, not `id@version`). `PUT /api/settings` answers 422 `VALIDATION_FAILED` with `errors[].code` `GUIDE_PACK_UNKNOWN` (not an installed, enabled guide)
  or `GUIDE_PACK_SCOPE_MISMATCH` (a guide of another scope), pointer `/body/guide_packs/active/<scope>`. A save that omits the group keeps it (N12); `{ active: {} }` clears the choices.
- **Import:** `POST /api/packs/import` unchanged; an invalid guide is 422 `PACK_INVALID` with the validator's `errors[]` (`code`, `detail`, `file`, `pointer`, `line`, `hint`); `warnings[]` come back on a 201.

## Tests

- Core: `guides/markdown.test.ts` (6), `guides/p2.test.ts` (8), `guides/choice-merge.test.ts` (11), `packs/check-guide.test.ts` (13), `packs/fixtures.test.ts` walks 4 new valid guide fixtures (two of them with expected warnings) and 19 invalid ones (each asserts its own code, none asserts
  two), `packs/spec-blocks.test.ts` now checks the two SPEC 6.10 guide examples whole (terms and background files next to each manifest): zero errors and zero warnings; `meta.test.ts` keeps every code documented and exercised, and
  the generated files current. Whole core: 79 files, 2157 tests (+1 skipped) before the last small edits.
- Server: `guides/guides.test.ts` 21 (import good and bad, warnings, zip-slip, conflict and rename, catalog, session required on all four routes, the setting and its two refusals, a save without the group, an update that does not change the
  choice, ETag/304 per pack and version, 404s, a publisher id, the scope view with and without a choice, zh-CN, zh-TW conversion, an empty scope, the scope ETag, mirror export and import carrying the packs, the install directory the backup tars),
  `guides/p7.test.ts` 5 (P7 and P10 guard), and `auth.test.ts` samples the new path parameters so "every session route answers 401" covers the four routes. Whole server: 100 files, 1694 tests passed on the last full run, after which the
  one failure (`auth.test.ts`, missing sample parameters) was fixed.
- CLI: `validate.test.ts` +4 tests (drafts listing, no list without drafts, exit 1 and 2 and a zip, a lone `guide.yaml`) and three more binary assertions.
- Green: `schemas:check`, `guard`, `portability`, `i18n:zh-tw --check`, Biome on the whole repo, `corepack pnpm typecheck` for every package.

## Not done, for M8.1b and later

- Settings > Packs > Guides (choose one guide per scope, show `review` counts and the draft badge note), the Packs list group for kind `guide`, the glossary page, the web resolver tier in `help/resolve.ts` (`termTiers.unshift`),
  the Background section, the service-worker cache of guide data (offline reading implies the active guides), the `lang` handling above.
- Built-in guides and a boot installer for them: no `packages/packs/guides`, `BUILTIN_ROOTS` unchanged. A built-in guide installed with `source: 'builtin'` is already marked everywhere (the server tests do so).
- `lessons/` and `sandbox/` are reserved (a file there warns). A second name field (`reviewed_by`) was not added.
- No e2e (M8.1b does the UI). Not verified: the browser bundle size effect of the three new validators (about 3,900 generated lines), and nothing was run against a real zip upload from a browser.

## Open questions

1. `guide_packs` holds a pack id (like `method_packs`); the M8.1a brief sketched `PackRef`. Kept the id so an update never staleness-breaks the choice. Say if a pinned `id@version` is wanted.
2. `seshatctl pack validate` keeps SPEC 6.8 exit codes (1 for warnings), not "non-zero on errors only"; drafts never change it.
3. The Chinese P2 list contains the bare `会` with an exception list of neutral compounds (会照, 会合, 社会, ...). Whether that noise level is right for 紫微斗数 text (where 会 is a technical verb in 会照) is for the M8.4 author to judge once real text exists.
