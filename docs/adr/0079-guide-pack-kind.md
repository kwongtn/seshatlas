# ADR-0079: The guide pack kind (M8.1a: core, server, CLI)

Status: accepted, 2026-11-08. Step M8.1 of `docs/ideas/m8-beginner-mode.md` (sections 4, 5 and 7), first half: the pack kind, its validator, the installer and the read
API. The contract is SPEC section 6.10 and Appendix A.12 to A.14 (owner edit round 4, decision 29, commit `8a67ea0`). The web half (Settings > Packs > Guides, the glossary
page, the resolver tier) is M8.1b; the guide content is M8.3 and later. Builds on [ADR-0045](0045-pluggable-method-packs.md) (several packs, the person chooses),
[ADR-0052](0052-chart-data-packs-and-schools.md) and [ADR-0075](0075-chart-style-packs.md) (a pack kind whose faults are refused with their own finding) and
[ADR-0078](0078-beginner-mode-switch-and-hint.md) (the resolver seam this feeds). SPEC.md, README.md and `schemas/` were not touched.

## What shipped

- **A pack kind, registered everywhere a kind is.** `guide` joins `PACK_KINDS` (core), the Zod `PackKind`, the `packs.kind` enum (TypeScript only: no migration; `drizzle-kit
  generate` reports no change), the mirror folder `guides/` (SPEC 14.3) and the mirror install order (last: a guide's targets only warn). A guide installs through the one pack
  path (`POST /api/packs/import`, `installPackFiles`): same zip limits, same report, atomic, stored under `packs/guide/<id>@<version>/`, so the backup tar already carries it.
  A `pack.yaml` may ship a guide beside its deck. Renaming on a conflict rewrites the `guide:` field of its terms and background files.
- **Types and validators from the schemas.** `gen-types.mjs` lists the three kinds and registers the `date` format. Ajv's standalone code `require`s two runtime helpers
  (`ucs2length` for `maxLength`, `equal` for `uniqueItems` on objects) which cannot sit in an ES module; the generator inlines them (the CLI failed with "both require and top-level
  await" until it did).
- **The validator** (`packs/check-guide.ts`) implements the "Validation" list of SPEC 6.10 and nothing else. Every finding has a stable `GUIDE_*` code and a file and pointer.
- **A pure `guides/` folder in core:** the Markdown subset scanner, the P2 lint and its word lists, the choice of the answering guide, the scope merge, review counts.
- **Server:** `GET /api/guides`, `GET /api/guides/scopes/:scope?locale=`, `GET /api/guides/:id/:version/terms/:locale` and `.../background/:locale`. The settings group
  `guide_packs: { active: { [scope]: packId } }` (same shape and handling as `method_packs`; an id, not a `id@version`, so that updating a guide never makes the choice stale).
- **CLI:** `seshatctl pack validate` handles guides and lists the drafts of a guide that installs.

## Decisions

1. **Term ids and namespaces.** A term id is `<namespace>:<name>`. The guide lists its namespaces (`namespaces`, default `[scope]`); an id whose namespace the guide does not list is
   an error (`GUIDE_NAMESPACE_UNLISTED`). The scope of an id is the scope of the guide that lists its namespace, so no hidden table is needed and a custom-scope guide just works.
   A namespace listed by guides of two scopes warns (`GUIDE_NAMESPACE_SHARED`); the built-in guide wins at read time because it is the second link of the chain.
2. **Scope-merge chain.** One function in core (`answeringGuides`, `mergeGuides`) and one call for the web. The chain is: the active guide of the scope (the person's choice, else the
   built-in guide of the scope, else the first enabled), then the built-in guide of the scope. It is applied **per term id and per entry target**: the first guide that has the id
   (in any locale) answers it. Inside a guide the text is read in the best locale of the interface chain (`effectiveLocaleChain` of the interface language, not the card language),
   then the guide's own first locale; a Simplified text is converted for a zh-TW reader and a zh-TW file wins ([ADR-0044](0044-zh-tw-ui-language.md)). Background entries are merged per entry id across the locales
   of one guide, then **one guide answers a whole target** (entries of two guides are never mixed under one deck). For the scope `app` the interface catalogs come last; that
   tier is the web's (ADR-0078). An id that no guide has is absent: no (i), no Background.
3. **Severity table.** Errors block the install, warnings do not.

   | Finding | Code | Severity |
   |---|---|---|
   | Schema, limits, `disputed` without a dispute source, `reviewed` without a name, duplicate term id (a duplicate YAML key) | `SCHEMA`, `YAML_PARSE` | error |
   | `guide` or `locale` differs from the manifest or the file name | `GUIDE_ID_MISMATCH`, `GUIDE_LOCALE_MISMATCH` | error |
   | File for an unlisted locale; listed locale with no file | `GUIDE_LOCALE_UNLISTED`; `FILE_MISSING` | error |
   | Duplicate entry id; namespace not listed | `GUIDE_ENTRY_ID_DUPLICATE`, `GUIDE_NAMESPACE_UNLISTED` | error |
   | `see` or `term` target not defined in the same file or locale | `GUIDE_SEE_UNRESOLVED`, `GUIDE_TERM_TARGET_UNRESOLVED` | error |
   | An entry names a deck, spread or method that `targets` does not list | `GUIDE_TARGET_UNLISTED` | error |
   | HTML or autolink; heading, image, table, code, rule, reference link; link that is not http(s) | `GUIDE_MARKDOWN_HTML`, `GUIDE_MARKDOWN_UNSUPPORTED`, `GUIDE_LINK_SCHEME` | error |
   | `targets[].range` is not a range | `RANGE_INVALID` | error |
   | A target pack not installed, outside its `range`, or a card or position key it lacks | `GUIDE_TARGET_DORMANT`, `GUIDE_TARGET_RANGE`, `GUIDE_TARGET_KEY_UNKNOWN` | warning |
   | An id in one locale and missing in another (`zh-TW` left out), per file with a count | `GUIDE_LOCALE_PARITY` | warning |
   | A plain `http` link; a shared namespace; a file in `lessons/` or `sandbox/` | `GUIDE_LINK_HTTP`, `GUIDE_NAMESPACE_SHARED`, `GUIDE_RESERVED_FOLDER` | warning |
   | The P2 lint | `GUIDE_P2_LINT` | warning |

   The target warnings need the installation (`ctx.installed`); `seshatctl pack validate` has none, so it does not raise them (as for overlays). The "dormant" and "key unknown"
   warnings are the guide staying installable while a deck drifts between versions; the one inconsistency that is the author's own (an entry about a pack the guide does not list) is
   an error.
4. **The P2 lint is a heuristic, kept as data.** It reads `term`, `short`, `title` and `body` (not `sources[].quote`, not link targets) for second person, predictive modals and
   value words. The word lists are plain data per language in `guides/p2-words.ts` (a unit test keeps them well formed); a language with no list is not linted; there is no way to
   silence a hit, because built-in guides must have no warnings. The Chinese list has a bare 会, which is also in 会照 and 会合 (astrology terms) and many neutral words, so a rule can
   carry `except` compounds that are blanked before matching. It catches a slip, not an intention; the writer tests of the plan (5.1) and a human review remain the real gate.
5. **Markdown is checked by a line scanner, not parsed.** The question is only "does this stay inside the subset", and a scanner that errs on the side of refusing (a `<` followed by a
   letter is a tag, so `a<b` is refused) is enough and has no dependency. The renderer (M8.0 `HintMarkdown`) is separate and never inserts raw HTML.
6. **P7: guide text never leaves.** It is reference content, not the record. It is not added to a bundle, an export, a statistic or any MCP response. A server test
   (`guides/p7.test.ts`) fails if code under core `bundle/`, `redaction/`, `trailer/`, `prompts/`, `stats/` or server `llm/`, `mcp/`, `oauth/`, `stats/` or `packages/mcp` imports
   a guide module, names a guide symbol, route or the `guide_packs` setting. The mirror carries the pack files (it carries every pack: it is the person's own backup), and no
   outbound surface does. The app does not record which terms or backgrounds a person opens.
7. **P10: no write path.** There is no route that writes guide text; a guide arrives only through the existing pack import, which is a person's action and is audited as `pack.import`
   like every pack. **MCP has no guide tool, no guide resource and no write path to `guide_packs`**; the test above pins the tool list (the only write tool is the pending
   interpretation). Nothing in a guide is `pending`. P1: nothing picks, orders or rotates a term to show: the merge returns every term, and the order is the file's.
8. **The active guide is a setting, chosen by the person.** `PUT /api/settings` refuses an id that is not an installed, enabled guide (`GUIDE_PACK_UNKNOWN`, at
   `/body/guide_packs/active/<scope>`) and an id of a guide of another scope (`GUIDE_PACK_SCOPE_MISMATCH`). Importing, replacing or updating a guide never changes it.
9. **ETags.** The per-file views carry a strong tag `"<id>@<version>:<checksum>:<terms|background>:<locale>"`; the scope view a hash of the scope, the locale chain and the checksums of the
   answering guides. All send `Cache-Control: private, no-cache`: the browser asks every time and a 304 keeps that cheap, so a choice made in Settings or a replaced pack shows at once
   (unlike `GET /api/methods/:ref/data`, which allows five minutes).
10. **Why no built-in content yet.** The built-in guides are the work of M8.3 and later (drafted by an agent from cited sources, shown as drafts until the owner signs each tranche off).
    This step builds only the kind. The test fixtures (`fixtures/packs/valid/guide-*`) and the two SPEC examples (which `spec-blocks.test.ts` now checks whole, with no errors and no warnings)
    stand in. There is no `packages/packs/guides` folder and no boot installer for guides: `BUILTIN_ROOTS` gains one when the first built-in guide exists, and a guide installed as `builtin`
    (as the server tests do) is already marked built in everywhere.

## Consequences and deviations

- **`exit code` of `seshatctl pack validate`:** the brief said "non-zero on errors only"; SPEC 6.8 and 6.10 say `0` ok, `1` warnings only, `2` errors, and that is what ships. Drafts are listed and never change it.
- **`guide_packs` holds a pack id, like `method_packs`**, not an `id@version` as the brief's sketch said (an id keeps the choice through updates, the rule of SPEC 6.10).
- **Two web catalog keys** (`settings.packs.kind.guide` and `kindOne.guide`, en, zh-CN, generated zh-TW) were added because widening `PackKind` makes the web's template keys type-check against them. The Packs
  list does not show guides until M8.1b adds the group.
- The generated validators grow by about 3,900 lines (the browser bundle gains the three guide validators).
- A **term id is unique in a file because YAML keys are** (`uniqueKeys` makes a duplicate a `YAML_PARSE` error); only entry ids need their own code.

## Not done (M8.1b and later)

Settings > Packs > Guides, the glossary page, the web resolver tier and the `<Hint>` plumbing, the service-worker cache of guide data, built-in guides and their boot installer, the `lessons/` and `sandbox/`
files (reserved; a file there only warns), `reviewed_by` as a second name field (open point 7 of the proposal).
