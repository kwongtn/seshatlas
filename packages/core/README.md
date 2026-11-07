# @seshatlas/core

Isomorphic domain code for Seshatlas. `@seshatlas/core` runs in the browser and on the server
(no Node built-ins, no I/O, no clock). `@seshatlas/core/node` adds the filesystem and checksum
helpers. Packages consume the TypeScript source directly (ADR-0001).

Tests: `corepack pnpm exec vitest run packages/core` from the repo root. Regenerate the schema
types and validators after `schemas/` changes: `corepack pnpm --filter @seshatlas/core gen`
(a test fails while they are stale).

## Engine

Packs, orientation, meanings, i18n and spreads (SPEC §5.5 to §5.8, §6). Decisions: ADR-0004.
Everything here is browser-safe unless marked **node**. Field names are `snake_case` as in the
SPEC; inputs accept JSON or Zod-inferred shapes (`Lenient<T>`: optional fields may be `undefined`).

### Packs (`src/packs`)

| Export | Semantics |
|---|---|
| `validatePack(files, ctx?) -> PackValidationResult` | JSON Schema (Appendix A, precompiled Ajv, no `eval`) plus every semantic check of §6.8. `files` is `ReadonlyMap<string, Uint8Array \| string>` (relative POSIX paths). Returns `{ errors, warnings }`; errors block install. |
| `parsePack(files, ctx?) -> ParsePackResult` | Same checks, plus the loaded data: `{ ok: true, packs: LoadedPack[], warnings }` or `{ ok: false, errors, warnings }`. |
| `PackContext` | `{ installed?: PackManifest[]; adapters?: string[]; limits?: Partial<PackLimits> }`. With `installed`, `requires`, overlay targets, overlay card keys and position keys are checked against the installation; without it only packs in the same file map are known and those checks are skipped (the CLI case). |
| `LoadedPack` | Union by `kind`: `LoadedDeck { manifest, meanings: MeaningsFile[] (locales order), images: Record<card_key, path>, back?, atlas?: { image, map } }`, `LoadedOverlay`, `LoadedSpread`, `LoadedPrompts { manifest }`, `LoadedMethod { manifest, data: Record<ref, unknown>, cast_schema?, bundle_template? }`, `LoadedGuide { manifest, terms: GuideTermsFile[], background: GuideBackgroundFile[] }` (locales order). Every one has `path` (manifest) and `base` (directory its references resolve against). |
| `readPackZip(bytes, limits?) -> Map<string, Uint8Array>` | Safe zip reader (zip-slip, symlinks, Zip64, encryption, overlapping entries, declared and actual size, ratio and CRC checks; limits checked before inflating). Strips a single top folder. Throws `PackReadError`. Also on `/node`. |
| `PackReadError` | `Error` with `issues: PackIssue[]`, thrown by the readers when input must be refused as a whole. |
| `isValidCanonicalKey(method, key)` | §5.5 registry for `tarot`, `lenormand`, `runes`, `playing-cards`, `iching`; `oracle` has none; other method ids own `<method>:...`. Decks are checked with `canonical_system ?? system`. |
| `orientationModelIssues(model) -> PackIssue[]` | Band checks for one model (for the band editor); pointers relative to the model. |
| `schemaIssues(name, value, file?, locate?)` | JSON Schema check only (`deck`, `meanings`, `overlay`, `spread`, `method`, `prompts`, `guide`, `guideterms`, `guidebackground`, `orientationModel`). |
| `parseSafeYaml(text, file)` | The pack YAML parser: 1.2 core schema, no tags, unique keys, scalar keys, one document, at most 100 alias expansions. |
| `DEFAULT_PACK_LIMITS`, `PackLimits`, `normalizePackPath`, `packFileKind`, `isIgnoredPackPath` | File-map conventions shared by the readers. |
| Types | `DeckManifest`, `DeckCard`, `MeaningsFile`, `CardMeaning`, `OverlayManifest`, `OverlayCardPatch`, `SpreadManifest`, `SpreadPosition`, `MethodManifest`, `PromptsManifest`, `PromptBlock`, `PromptTemplate`, `PackManifest`, `PACK_KINDS`, `Lenient<T>`; all generated shapes as `PackSchema.*` (e.g. `PackSchema.OrientationModel`, which `../domain` also exports as a Zod type). |

A personal-overlay body from the API can be validated as a pack: JSON is YAML 1.2, so
`validatePack(new Map([['overlay.yaml', JSON.stringify(body)]]), { installed })` works.

**node** (`@seshatlas/core/node`):

| Export | Semantics |
|---|---|
| `readPackDir(path, limits?) -> Promise<Map<string, Uint8Array>>` | Same contract as `readPackZip`; never follows symlinks inside the pack, refuses FIFOs/devices, skips dotfiles and `.git/`. |
| `packChecksum(files) -> 'sha256:<hex>'` | Over entries sorted by path, each framed as `path NUL length NUL bytes`; insertion-order independent. For `PackInstall.checksum`. |
| `readPackZip`, `stripSingleRootFolder` | Re-exported. |

**Allowed pack files:** `.yaml`, `.yml` (only to say "rename to .yaml"), `.json`, `.md`, `.txt`,
`.hbs`, `LICENSE`/`NOTICE`/`COPYING`/`AUTHORS`, and `.webp`/`.jpg`/`.jpeg`/`.png` images (magic
bytes must match the extension). SVG, scripts and executables are refused. Default limits: 2000
files, 16 MiB per image, 4 MiB per text file, 256 MiB in total, ratio 100 for zip entries of 1 MiB
or more.

**Path rules inside manifests:** references are relative to the manifest's directory and may not
leave the pack. `images.path` + (`card.image` or `images.pattern` with `{key}`) gives a card image;
`images.back`, `images.image` and `images.map` are relative to the manifest directory. Meanings
live in `meanings/<locale>.yaml` beside `deck.yaml`. `pack.yaml` is `{ contents: [{ kind, path }] }`
(optional `schema: seshatlas/pack/v1`, `id`, `version`, `name`, `description`, `license`,
`publisher`, `authors`, `homepage`); `path` is a manifest file (`spreads/one.yaml`) or a directory
holding `<kind>.yaml`.

#### Issue codes

`PackIssue = { code, severity: 'error' | 'warning', message, hint?, file?, pointer?, line?, column? }`.
`message` says what is wrong, `hint` how to fix it, `file` + `pointer` (RFC 6901) + `line`/`column`
where. Codes are stable (`PACK_ISSUE_CODES` in `src/packs/issues.ts` holds severity and summary).

| Code | Severity | Meaning |
|---|---|---|
| `PATH_INVALID` | error | Path is absolute, has `..`/`.`/empty segments, control characters, invalid UTF-8, too deep or too long. |
| `PATH_DUPLICATE` | error | Two paths equal ignoring case and Unicode normalisation. |
| `FILE_TYPE_NOT_ALLOWED` | error | File type not on the allow-list. |
| `FILE_TOO_LARGE` | error | A file exceeds its per-file limit. |
| `FILE_ENCODING` | error | A text file is not UTF-8. |
| `FILE_MISSING` | error | A referenced file (pack.yaml entry, method data/schema/template, CLI path) does not exist. |
| `FILE_UNREFERENCED` | warning | A YAML/JSON/image file no manifest uses (often a misnamed file). |
| `IMAGE_TYPE_MISMATCH` | error | Image bytes are not PNG/JPEG/WebP as the extension says. |
| `SYMLINK_NOT_ALLOWED` | error | Symlink, FIFO, device or socket in the pack. |
| `PACK_TOO_MANY_FILES` | error | More files than `maxFiles`. |
| `PACK_TOO_LARGE` | error | Total size above `maxTotalBytes`. |
| `ZIP_RATIO_EXCEEDED` | error | Zip entry expands more than `maxCompressionRatio` times. |
| `ZIP_INVALID` | error | Corrupt, encrypted, Zip64, multi-part, overlapping entries, bad CRC or size. |
| `MANIFEST_MISSING` | error | No manifest at the root. |
| `MANIFEST_MULTIPLE` | error | Several root manifests (use `pack.yaml`), or one not listed in `pack.yaml`. |
| `MANIFEST_KIND_MISMATCH` | error | `schema:` names another kind than the file. |
| `SCHEMA_VERSION_UNSUPPORTED` | error | `schema: seshatlas/<kind>/v2` or later. |
| `PACK_CONTENTS_INVALID` | error | Malformed `pack.yaml`. |
| `PACK_ID_DUPLICATE` | error | Same kind, id and version twice in one `pack.yaml`. |
| `YAML_PARSE` | error | YAML syntax error, duplicate key, non-scalar key, several documents, empty file. |
| `YAML_TAG_NOT_ALLOWED` | error | Any explicit tag (`!foo`, `!!python/...`, `!!binary`). |
| `YAML_ALIAS_LIMIT` | error | More than 100 alias expansions. |
| `JSON_PARSE` | error | Invalid JSON (atlas map, cast schema, method data). |
| `SCHEMA` | error | JSON Schema violation (Appendix A). |
| `RANGE_INVALID` | error | `requires[].range` or `overlay_for_range` is not a semver range. |
| `REQUIRES_UNSATISFIED` | error | No installed or bundled pack satisfies a `requires` entry (only checked with `ctx.installed` or when bundled). |
| `CARD_KEY_DUPLICATE` | error | Two cards share a key. |
| `CANONICAL_INVALID` | error | Canonical key not valid for the deck's system. |
| `CANONICAL_DUPLICATE` | warning | Two cards share a canonical key. |
| `TAROT78_COUNT` | error | `tarot-78` deck without exactly 78 cards besides `structure.extras`. |
| `STRUCTURE_COUNT_MISMATCH` | warning | Card count differs from `count` or suits x ranks (besides `extras`). |
| `STRUCTURE_EXTRA_UNKNOWN` | warning | `structure.extras` names a missing card. |
| `BAND_GAP` | error | Bands leave part of [0, 360) uncovered. |
| `BAND_OVERLAP` | error | Bands overlap. |
| `BAND_EMPTY` | error | A band has `from === to`. |
| `BAND_MISSING_UPRIGHT` | error | Banded model without an `upright` band. |
| `BAND_KEY_DUPLICATE` | error | Two bands share a key. |
| `BAND_FALLBACK_UNKNOWN` | error | `fallback` is not a band key. |
| `ORIENTATION_FIELD_UNUSED` | warning | `bands` on a non-banded model, `continuous_hint` on non-continuous, `labels` on banded. |
| `IMAGE_MISSING` | error | Card image, back, atlas image, atlas map or atlas entry missing. |
| `ATLAS_INVALID` | error | Atlas lacks `image`/`map`, or the map is not `{ key: { x, y, w, h } }`. |
| `DEFAULT_LOCALE_UNLISTED` | warning | `default_locale` not in `locales`. |
| `MEANINGS_FILE_MISSING` | warning | A listed locale has no `meanings/<locale>.yaml`. |
| `MEANINGS_LOCALE_UNLISTED` | warning | A meanings file for a locale not in `locales` (still loaded). |
| `MEANINGS_MISMATCH` | error | Meanings file names another deck, or a locale other than its file name. |
| `MEANINGS_UNKNOWN_CARD` | error | Meanings for a card the deck lacks (hint for unquoted numeric keys). |
| `ORIENTATION_KEY_UNKNOWN` | warning | `by_orientation` key the card's model never produces. |
| `CARD_KEY_REMOVED` | warning | A minor/patch upgrade drops card keys that an installed version of the deck has (§6.8). |
| `OVERLAY_DORMANT` | warning | Target deck, or a version in `overlay_for_range`, not installed. |
| `OVERLAY_UNKNOWN_CARD` | error | Overlay patches a card the target lacks and `allow_new_cards` is not set. |
| `POSITION_MEANING_UNKNOWN` | warning | `position_meanings` names a position a known spread lacks. |
| `SPREAD_POSITION_DUPLICATE` | error | Two positions share a key. |
| `SPREAD_ORDER_DUPLICATE` | error | Two positions (incl. generated grid cells) share an order. |
| `SPREAD_GRID_INCOMPLETE` | error | Grid without `cols`/`rows`, or naming without `{row}` and `{col}`. |
| `SPREAD_POSITION_XY_MISSING` | error | Free-layout position without `x`/`y`. |
| `SPREAD_CARD_RANGE` | error | `min_cards > max_cards`. |
| `SPREAD_HOUSE_UNKNOWN` | warning | `houses.map` names a missing position. |
| `PROMPT_BLOCK_PREFIX` | error | Block id prefix differs from its category. |
| `PROMPT_BLOCK_DUPLICATE` | error | Two blocks share an id. |
| `PROMPT_TEMPLATE_DUPLICATE` | error | Two templates share an id. |
| `PROMPT_TEMPLATE_UNKNOWN_BLOCK` | warning | Template lists a block this pack does not define. |
| `METHOD_ADAPTER_UNKNOWN` | error | Method pack names an unregistered adapter. |
| `METHOD_DATA_UNKNOWN_STAR` | warning | A `ziwei` chart-data table names a star the built-in lists do not know (a placement rule for it adds the star). |
| `GUIDE_ID_MISMATCH` | error | A `terms/` or `background/` file names another guide than the manifest `id`. |
| `GUIDE_LOCALE_MISMATCH` | error | A guide file says a `locale` other than its file name. |
| `GUIDE_LOCALE_UNLISTED` | error | A `terms/<locale>.yaml` or `background/<locale>.yaml` for a locale `guide.yaml` does not list. (A listed locale with neither file is `FILE_MISSING`.) |
| `GUIDE_ENTRY_ID_DUPLICATE` | error | Two background entries of one file share an `id`. (Two terms with one id are a duplicate YAML key, `YAML_PARSE`.) |
| `GUIDE_NAMESPACE_UNLISTED` | error | A term id's namespace is not in the guide's `namespaces` (default: its scope). |
| `GUIDE_SEE_UNRESOLVED` | error | A `see` id is not a term of the same file. |
| `GUIDE_TERM_TARGET_UNRESOLVED` | error | A `term` target is not a term of the terms file of the same locale. |
| `GUIDE_TARGET_UNLISTED` | error | A background entry names a deck, spread or method that the guide's `targets` does not list. |
| `GUIDE_MARKDOWN_HTML` | error | A body has raw HTML or an autolink (a `<` that starts a tag). |
| `GUIDE_MARKDOWN_UNSUPPORTED` | error | A body has a heading, image, table, code, rule or reference link. |
| `GUIDE_LINK_SCHEME` | error | A body link is not `https`/`http` (`mailto:`, another scheme, a relative link). |
| `GUIDE_TARGET_DORMANT` | warning | A pack in `targets` is not installed (only with `ctx.installed`). |
| `GUIDE_TARGET_RANGE` | warning | No installed version of a target pack is in its `range`. |
| `GUIDE_TARGET_KEY_UNKNOWN` | warning | A `card` or `position` target names a key the installed pack lacks. |
| `GUIDE_LOCALE_PARITY` | warning | An id of one locale is missing from another (`zh-TW` may be partial). |
| `GUIDE_LINK_HTTP` | warning | A body link is plain `http`. |
| `GUIDE_NAMESPACE_SHARED` | warning | A namespace is listed by guides of two scopes. |
| `GUIDE_RESERVED_FOLDER` | warning | A file in `lessons/` or `sandbox/` (reserved, ignored). |
| `GUIDE_P2_LINT` | warning | The P2 lint: second person, predictive modal or value word in `term`, `short`, `title` or `body`. |

### Guides (`src/guides`)

Guide packs (SPEC §6.10, ADR-0079) carry words about a tradition. The pack validator (`src/packs/check-guide.ts`) uses `markdownFindings` and `p2Findings`; the server uses the rest.

| Export | Semantics |
|---|---|
| `markdownFindings(text)` | The Markdown subset of a guide body: paragraphs, emphasis, strong, lists, blockquotes and links. Finds raw HTML and autolinks, headings, code, rules, tables, images, reference links, non-`https` links (`http` is a separate, softer finding). A line scanner, not a parser. |
| `p2Findings(text, locale)` | The P2 lint: second person, predictive modals, value words. The word lists are plain data in `p2-words.ts` (`P2_LANGUAGES`, keyed by language; a language without a list is not linted). A heuristic that warns, never blocks. |
| `defaultGuide`, `activeGuide`, `answeringGuides` | Which guide answers a scope: the person's choice, else the built-in, else the first enabled; the answering list is the active guide then the built-in. |
| `mergeGuides(guides, chain)` | The scope-merged view: per term id and per entry target the first answering guide supplies it, in its best locale of the chain; Simplified text is converted for zh-TW readers. |
| `guideReviewCounts`, `guideDrafts` | Draft, reviewed and unmarked counts, and the drafts per file (`seshatctl pack validate` lists them). |

Guide text is reference content, not the record: nothing under `bundle/`, `redaction/`, `trailer/` or the server's MCP, export and bundle code may import this folder (a test checks it).

### Orientation (`src/orientation`)

| Export | Semantics |
|---|---|
| `deriveOrientation(model, rotation_deg) -> { key, fallback? }` | SPEC §5.6: `none` -> `upright`; `binary` -> nearest of 0/180 (`[315,45)` upright, `[135,225)` reversed, exact 90/270 ties upright); `banded` -> band with `from <= d < to`, wrapping when `from > to` (`fallback` returned); `continuous` -> `deg:<0..359>` (rounded, 359.5 -> `deg:0`). Throws `RangeError` for non-finite input or uncovered angles. |
| `orientationModelFor(deck, card?)` | Effective model: `reversible: false` -> `{ type: 'none' }`; else the card's model, else the deck's. |
| `deriveCardOrientation(deck, card, rotation_deg)` | Both steps at once. Use this on the write path. |
| `normalizeDegrees(deg)` | The one normaliser: any finite number to [0, 360) (`360`, `-0`, `-1e-15` -> `0`, `-15` -> `345`). |
| `bandCenter(model, key)` | Dial target: band middle (wrap-aware), 0/180 for binary, `n` for `deg:n`; `undefined` if unknown. |
| `snapRotation(model, deg, step = 1)` | What to store: `none` -> 0, `binary` -> 0 or 180, else rounded to `step` in [0, 360). |
| `orientationKeys(model)` | Keys a model can produce (`[]` for continuous). |
| `analyzeBands(bands) -> { gaps, overlaps }`, `bandSegments(band)`, `bandContains(band, deg)` | Exact tiling analysis (no rounding). |
| `NO_ORIENTATION`, `OrientationModelInput` | The `none` model; the accepted model shape. |

### Meanings (`src/meanings`)

`resolveMeaning({ deck, meanings, overlays?, personal?, cardKey, orientationKey, localeChain, spread? }) -> ResolvedMeaning`

- `meanings`: the deck's `MeaningsFile[]` (other decks' files are ignored). `overlays`: `{ overlay, date? }[]`; `personal`: the same, always applied last. `spread`: `{ id, position_key }`.
- Base: per field (`keywords`, `text`, each `by_orientation` key, `notes`) the first locale of the expanded chain that has a non-empty value, then the deck's `default_locale`, then any. `correspondences`: the card's own (deck.yaml), then meanings files merged, best locale last.
- Overlays apply if `overlay_for === deck.id`, `overlay_for_range` (if any) matches the deck version, and the overlay `locale` is in the reader's chain (the personal overlay ignores locale). Order: ascending `priority` (default 100), ties by id then version; personal last. Cards absent from the deck only with `allow_new_cards`.
- Merge (§6.4): `keywords` replace; `keywords_remove` then `keywords_add`, both case-insensitive and deduplicated; `text` replace; `by_orientation.<key>` replace that key; `notes` appended as `{ text, layer, date? }`; `correspondences` shallow merge; `position_meanings[spread][position][card]` replace (last wins).
- Orientation text: `by_orientation[key]`, else the band `fallback` (banded models), else `upright`. `orientation_text_key` says which was used.
- Result: `{ card_key, orientation_key, orientation_text_key?, keywords, text?, orientation_text?, position_text?, correspondences, notes, sources }` with `sources: { field, layer: { kind: 'deck'|'base'|'overlay'|'personal', id, version, locale? }, op: 'set'|'replace'|'add'|'remove'|'merge'|'append' }[]` in application order (replaced contributions removed).

### i18n (`src/i18n`)

| Export | Semantics |
|---|---|
| `resolveI18n(value, chain, defaultLocale?) -> string \| undefined` | First locale of the expanded chain, else `defaultLocale`, else the first listed; a plain string is returned as is. Locale tags compare case-insensitively. |
| `resolveI18nEntry(...) -> { text, locale? }` | Same, with the locale used. |
| `expandLocaleChain(chain)` | Chain, then bare-language parents not already listed: `[zh-CN, zh-TW, en]` -> `[zh-CN, zh-TW, en, zh]`. Never implies a sibling region. |
| `rankLocales(available, chain, defaultLocale?)` | Order available locales by preference. |
| `effectiveLocaleChain({ ui_locale, card_language, deck_locales })` | The chain that resolves pack text (ADR-0020): `card_language` when set (not `auto`), else `ui_locale`; its bare language; for Chinese the other regions and then the other script (`zh-CN` -> `zh-SG`, `zh-Hans`, `zh-TW`, `zh-HK`, `zh-MO`, `zh-Hant`); `en`; `deck_locales[0]`. Each locale once. |
| `preferredLocale(prefs)`, `withDeckLocale(chain, deck_locales)`, `CARD_LANGUAGE_AUTO` | The first step of the chain; the last step (append the deck's first locale); the `auto` value of the `card_language` setting. |
| `DEFAULT_LOCALE_CHAIN`, `sameLocale` | `['zh-CN', 'zh-TW', 'en']`: the old stored `locale_chain` default, no longer used to resolve text. |

### Spreads (`src/spreads`)

`expandSpread(spread, { cardCount? }) -> ExpandedPosition[]` sorted by `order`. Grid layouts generate
`r{row}c{col}` (or `layout.naming`) cells, row-major `order`, `row`/`col`; listed positions override a
cell with the same key or add cells (keys parsed for `row`/`col`). `house`: explicit, else
`houses.map[key]`, else `(row-1)*cols + col` with `houses.source: card_numbers`. `min_cards`/`max_cards`
generate `line-1..line-N` (N = `cardCount ?? max_cards ?? min_cards`) evenly spaced at `y = 0.5`;
out-of-range `cardCount` throws `RangeError`. Each position has `optional`, `allow_stack` (defaults
false) and `generated`. Helpers: `gridKey`, `parseGridKey`, `DEFAULT_GRID_NAMING`.

## Contract

Ids, time, errors, domain records and the HTTP route contract (SPEC §5, docs/IMPLEMENTATION.md
§5.1). Decisions: [ADR-0003](../../docs/adr/0003-api-contract.md). Owner: contract agent.

### Layout

| Path | What |
|---|---|
| `src/ids.ts` | `newId()` (UUIDv7, the only randomness in core), `Id` (lowercased UUID), `isId`, `compareIds`, `shortId` |
| `src/time.ts` | RFC 3339 + IANA tz, no clock (pass `now` in): `parseTimestamp`, `epochMs`, `compareTimestamps`, `isValidTimeZone`, `tzOffsetMinutes`, `toOffsetTimestamp(epochMs, tz)`, `wallClock`, `zonedTimestamp(wall, tz, 'compatible'\|'earlier'\|'later'\|'reject')`, `offsetMatchesTz`, `addDays`, `formatInTz` |
| `src/errors.ts` | `ERRORS` (code -> status, title), `Problem`, `ProblemDetail`, `AppError`, `appErrorFromZod`, `PROBLEM_CONTENT_TYPE` |
| `src/domain/` | Zod schema + type of the same name per SPEC §5 record. Read forms (`Reading`, `Placement`, `Interpretation`, `Prediction`, `FollowUp`, `Attachment`, `ExportRecord`, `Settings`, ...); strict writes (`CreateReading`, `PatchReading`, `PlacementInput`, `CreateInterpretation`, `CreatePrediction`, `CreateFollowUp`, `SettingsInput`, `BundleOptions`, ...); mirror form `ReadingFile` + `toReadingFile`; `Trailer`; `OrientationModel`; `ReadingFilter`; helpers `initialInterpretationStatus`, `predictionStatusForOutcome`, `mergeReadingPatch`, `readingToDraft`, `coreChanged`, `parsePackRef`, `parseCardRef` |
| `src/api/routes.ts` | `routes`: every M1/M2 endpoint |
| `src/api/views/` | Response shapes: `DeckSummary`/`DeckDetail`/`CardView`, `ResolvedMeaningView`, `SpreadDetail`/`PositionView`, `ReadingSummary`, `ReadingDetail`, `SearchResult`, `CardPage`, `BundleRender`, `ExportResult`, `OpenLoopItem`, `SessionInfo`, ... |
| `src/api/path.ts` | `routeEntries`, `matchRoute`, `allowedMethods`, `buildPath`, `encodeQuery`/`decodeQuery`, `parseRequest` |
| `src/api/client.ts` | `createApiClient({ baseUrl, fetch, getCsrfToken })` -> `{ call, url }` |
| `src/api/types.ts` | `RouteInput<K>`, `RouteOutput<K>`, `RouteResponse<K>`, `CallArgs<K>`, `JsonRouteKey` |

Write schemas reject unknown keys and validate hard (IANA tz, offset equals the tz offset, the
§5.3/§5.4 refinements); read schemas strip unknown keys and stay lenient. Refinements report a
stable code in `params.code` (`POSITION_KEY_REQUIRED`, `CLARIFIES_REQUIRED`, `QUESTION_REQUIRED`,
`CARD_NOT_IN_DECK`, `DECK_REQUIRED`, `OFFSET_TZ_MISMATCH`, `TZ_UNKNOWN`, `SEQUENCE_DUPLICATE`, ...),
which reaches the client as `problem.errors[].code`. Response schemas use only idempotent
transforms, so the server may parse its output and the client parse it again.

### How the server implements a route

```ts
import { type RouteKey, type RouteInput, type RouteOutput, routeEntries, parseRequest } from '@seshatlas/core';

type Handlers = { [K in RouteKey]: (input: RouteInput<K>, c: Context) => Promise<RouteOutput<K> | Response> };
const handlers: Handlers = { /* a missing route is a compile error */ };

for (const { key, method, path, spec } of routeEntries) {
  app.on(method, path, async (c) => {
    // spec.auth ('public' | 'session' | 'feed_token'); spec.csrf (CSRF_HEADER + Origin/Sec-Fetch-Site);
    // LIMITS before reading the body; multipart -> object of fields with File values.
    const input = parseRequest(key, { params: c.req.param(), query: new URL(c.req.url).searchParams, body });
    const out = await handlers[key](input, c);
    return out instanceof Response ? out : c.json(spec.response.parse(out), spec.status ?? 200);
  });
}
// Errors: throw new AppError('READING_INVALID', { errors }); send e.toProblem() as PROBLEM_CONTENT_TYPE.
```

Route on the still-encoded path, so `%2F` in a pack ref stays inside its segment (`matchRoute`
does this if you route yourself). Static and parameter segments never compete (a test checks),
so registration order does not matter.

### How the web calls a route

```ts
const api = createApiClient({ getCsrfToken: () => session.csrf_token }); // from GET /api/session
const detail = await api.call('GET /api/readings/:id', { params: { id } }); // ReadingDetail
try {
  await api.call('POST /api/readings', { body: draft }); // typed as the CreateReading input
} catch (e) {
  if (isAppError(e) && e.code === 'READING_INVALID') showErrors(e.errors); // pointer /body/placements/2/card_ref
}
const src = api.url('GET /api/attachments/:id/thumb', { params: { id } }); // binary/text routes by URL
```

`call` resolves with the parsed response and throws `AppError`: the server's code for a
problem+json body, `NETWORK_ERROR` when unreachable, `RESPONSE_INVALID` when a response breaks its
schema. Aborts (`signal`) reject with the original `AbortError`. Forms can validate early with the
exported write schemas. Photos upload after the reading exists.

### How to add a route

1. New record shapes go in `src/domain/`, response-only shapes in `src/api/views/`. Writes use
   `z.strictObject`; refinements call `ruleIssue(ctx, 'CODE', message, path)`.
2. Add the entry to `routes`: `summary`, `auth`, `csrf` (true for every non-GET), schemas, and
   `errors` beyond `COMMON_ERRORS`. New codes go in `ERRORS`; never change a code's meaning.
3. `corepack pnpm exec vitest run packages/core/src/api` checks the table invariants; the server's
   `Handlers` map and every web call site stop compiling until they agree.

## LLM core

Bundles, paste-back, horizons, redaction and prompt templates (SPEC §10, §5.11). Pure and browser-safe:
time, ids and settings are parameters. Decisions: [ADR-0006](../../docs/adr/0006-llm-core.md). Server
assembly checklist: [docs/handoffs/llm-core.md](../../docs/handoffs/llm-core.md). Owner: LLM-core agent.

### Bundle (`src/bundle`, `src/tokens.ts`)

| Export | Semantics |
|---|---|
| `renderBundle(input: BundleInput, options?: RenderOptions) -> BundleResult` | `{ ok: true, render: BundleRender, entity_ids }` or a `ConsentRefusal` (`{ ok: false, code: 'CONSENT_REQUIRED', entity_ids, message }`). Same input and options give the same bytes. |
| `BundleInput` | Everything the server gathers (types in `src/bundle/input.ts`): `reading`, `deck`, `spread` (expanded positions), `placements` (stored fields + `card`, effective `orientation_model`, resolved `meaning`), `querent`, `entities`, `related_entities`, `related`, `calendar`, `astro`, `charts`, `attachments`, `prompt { template, blocks }`, `previous`, `history_label`, `locale_chain`, `user`, `now`, `redaction { destination_default, options }`, `variables`. |
| `RenderOptions` | `{ variant, toggles, max_tokens (default 8000), redaction_profile (a floor), question }`; the parsed `BundleOptions` fits. |
| `exportContent(render, 'markdown' \| 'markdown_json' \| 'json')` | `{ content, content_type, extension }`; `markdown_json` appends the sidecar in a fenced `json` block. |
| `bundleHash(markdown)` | `sha256:<hex>` over the UTF-8 bytes (`@noble/hashes`, synchronous, same in browser and Node). |
| `effectiveToggles(template, blocks, requested?)` | Per toggle: request, else the template default, else on (built-in default) when the template has a context block bound to it (`toggle:`), else off. |
| `tarotFacts(placements)`, `renderTarotFacts(facts)` | Counts over `position` cards: suits and elements (first appearance), majors and ratio, courts, missing suits, number repeats across suits, orientation distribution; major extras per role. Canonical keys first, so renamed suits count. |
| `BundleSidecar`, `bundleJsonSchemaText()` | The `seshatlas/bundle/v1` Zod schema and the text of `schemas/bundle.v1.json` (`pnpm --filter @seshatlas/core gen:bundle-schema`; a test fails when stale). |
| `estimateTokens(text)` | `ceil(latin / 4 + cjk / 1.5)`; cjk = Han, kana, Hangul, CJK punctuation, full-width forms; latin = every other code point. |
| `AUTHORITY_CLAUSE`, `TRAILER_REQUEST`, `BUNDLE_HEADINGS`, `BUNDLE_RENDERER_VERSION`, `DEFAULT_TOGGLES`, `DEFAULT_TOKEN_BUDGET` | Fixed text and constants. |

**Sections.** Fixed English headings in SPEC order. `full`: everything the toggles and data allow.
`minimal`: Instructions, Question, Draw, Output format. `continue`: Instructions, Question, Draw,
`## Previous interpretation`, `## Follow-up question`, Output format. `history`: `# Reading history —
<label>` and `## Related readings` only, no authority clause. Instructions are the rendered persona,
method, context, question and guardrail bodies (category order unless `order_mode: manual`) followed by
the authority clause verbatim; output bodies go to `## Output format` before the trailer request
(Appendix B). Calendar and sky is always shown when there are snapshots; `astro` adds planet lines.

**Names.** The Draw table and extras show `localised (English)` when they differ; headings, field
labels, the deck line, spread positions and related-reading lines use the English name when the pack
has one, else the localised one (as Appendix B does). Orientation cells show `label (key)`, or the key
when the label only restates it; a Rotation column appears when any card is banded or continuous.
Meaning lines carry provenance tags: `[base]`, `[deck]`, `[overlay:<id>]`, `[personal]`.

**Budget.** Over `max_tokens`, trimmed in SPEC order: related readings one at a time down to 0, then
entity stories, card general text, spread meanings (and, for `continue`, the previous interpretation
becomes its trailer summary). A header line under the title states what was trimmed, and another one
when it is still over budget (also in `warnings`). `trimmed[]` codes: `history`, `entity_stories`,
`card_general_text`, `spread_meanings`, `previous_interpretation`.

**Redaction.** Resolved before rendering; every record string (question, category, tags, notes, card
notes, meaning text, entity fields, related readings, previous interpretation, follow-up question,
captions, attachment names, rendered prompt blocks and variables) goes through the redactor before the
hash. Pack labels (card, position, deck, spread and orientation names) are left as written so the
draw stays exact. A non-`none` profile is stated under the title. `strip` drops entity sections;
charts (they carry birth data) go out only with `none` or `keep_birth_data`; `coarsen_dates: month`
shows dates as `YYYY-MM`, hides the reading id (UUIDv7 carries a time) and drops Calendar and sky.

**Byte stability.** `fixtures/bundles/<case>/input.yaml` -> `expected.md` + `expected.json.snap`
(`refusal.json.snap` for a refusal). Any change in output needs `vitest -u` and a new
`BUNDLE_RENDERER_VERSION` with its digest in `fixtures/bundles/renderer-versions.json`.

### Paste-back (`src/trailer`)

| Export | Semantics |
|---|---|
| `extractTrailer(text) -> { body, structured, trailer_error, source }` | Rule 1: the last fenced block (info `json` or none) mentioning `"seshatlas_trailer":` whose JSON is an object with that key; else the last balanced `{ … }` enclosing the key (string- and escape-aware, step budget, innermost first), taking an enclosing fence with it. Rule 2: validated with `Trailer`; on failure `structured: null`, `trailer_error` (at most 500 chars) and `body` keeps the full text. Never throws; CRLF kept; texts over 1 000 000 chars are not scanned. |
| `crossCheckCards(trailer, draw: DrawnCard[]) -> { invented_cards, warnings }` | `cards_referenced` and `card_notes[].card` that match no drawn card. A match is the card ref, card key, canonical key, or any name after `normalizeCardName` (NFKC, case, punctuation, orientation words such as `reversed`/`(R)`/`逆位`, digits 1 to 10 as words, a leading `the` and Roman numeral). Bracketed parts match on their own (`星币八 (Eight of Pentacles)`). |
| `predictionDrafts(trailer, { occurred_at, tz }) -> PredictionDraft[]` | One per non-blank prediction: `{ text (max 2000 chars), horizon: resolveHorizon(...), confidence, check_in_at }`; `check_in_at` = `check_in_after_days` days later, else `horizon.to` at the reading's wall time, else `occurred_at + 21 days`. Call only for accepted interpretations. |
| `detectLanguage(text)` | `zh-CN`/`zh-TW`/`zh` (simplified vs traditional character counts), `ja`, `ko`, `en`, `ms` (stop words), else `und`. Code fences and URLs are ignored. |

### Horizons (`src/horizon`)

`parseRelativeHorizon(phrase, { occurred_at, tz }) -> { from, to } | null`;
`resolveHorizon(h, anchor) -> Horizon` (always satisfies `HorizonInput`: a parsed phrase wins over
model-supplied dates, absolute dates are kept and ordered, else `open` keeping the phrase);
`defaultCheckInAt(horizon, anchor)` (`to` at the wall time of `occurred_at`, DST gaps move forward,
else `+21 days`); `DEFAULT_CHECK_IN_DAYS`.

Grammar (D = the reading's local date; phrases are case-folded, NFKC-normalised, Traditional folded to
Simplified, trailing punctuation dropped, over 100 characters rejected; months add with day clamping,
weeks are ISO Monday to Sunday, quarters are calendar quarters):

| Form | Examples | from .. to |
|---|---|---|
| Range | `2-3 weeks`, `two to three weeks`, `2 or 3 months`, `between 2 and 3 weeks`, `in 2-3 weeks`, `两三周`, `三四个月`, `2到3周`, `二至三个月` | D+N .. D+M |
| Fuzzy | `a few weeks`, `several days`, `几天`, `几个月` | D+2 .. D+4 units |
| Within | `within 6 weeks`, `within a year`, `within half a year`, `the next 2 weeks`, `6 weeks`, `a couple of weeks`, `三个月内`, `一年以内`, `半年内` | D .. D+N |
| Point | `in 3 weeks`, `in about 3 weeks`, `about 10 days`, `~3 weeks`, `3 weeks from now`, `两周后`, `约两周`, `两周左右` | D+N .. D+N |
| This period | `by end of month`, `end of the week`, `year-end`, `this quarter`, `月底`, `年底`, `本周`, `本季度` | D .. end of the current period |
| Next period | `next week`, `next month`, `next quarter`, `next year`, `下周`, `下个月`, `下季度`, `明年` | the whole next period |
| By end of next | `by the end of next month`, `下个月底`, `明年年底` | D .. end of the next period |
| By month / quarter | `by March`, `by end of Sept 2027`, `by Q2` | D .. end of its next occurrence (the current one counts; a past explicit year is null) |
| In month / quarter | `in March`, `in May 2027`, `Q3` | max(D, start) .. end of that occurrence |
| Days | `明天`, `后天` | D+1, D+2 |

Units: day(s)/d, week(s)/wk(s)/w, fortnight(s), month(s)/mo(s), quarter(s), year(s)/yr(s)/y; 天/日,
周/星期/礼拜, 个月, 季度, 年. Counts: 1 to 999, one to twelve, `a`/`an`, `a couple (of)`, 一 to 九十九,
`half a month` = 15 days, `half a year` = 6 months. Zero, `soon`, `early/mid/late`, decimals and absolute
dates are not in the grammar (null, so the horizon is `open`).

### Redaction (`src/redaction`)

| Export | Semantics |
|---|---|
| `resolveProfile(destinationDefault, clientSetting, entities) -> ProfileResolution` | max(destination default, client setting, every entity's `consent.redaction_min`; clients default to `pseudonymize`). An entity that `mayExport()` rejects (a client without `consent.llm_export: true`, or anyone with an explicit `false`) returns a `ConsentRefusal` instead. |
| `createRedactor(profile, entities, options?) -> Redactor` | `text(s)`: `none` unchanged; otherwise NFC, emails -> `[email]`, phone numbers (8 to 15 digits, dates and decimals excluded) -> `[phone]`, then names and aliases -> pseudonym (`pseudonymize`) or role word (`strip`). `entityName`, `birth` (year-month unless `keep_birth_data`; removed under `strip`), `location` (removed unless `keep_locations`), `date` (`YYYY-MM` with `coarsen_dates: month`). |
| `RedactableEntity` | Minimal SPEC §5.9 shape (`id, type, name, aliases, relationship, pseudonym, is_client, consent, summary, stories, birth`); the domain `Entity` fits. |
| `pseudonymOf(e)`, `roleWord(e)` | Stored pseudonym, else `<Type> <last 6 hex of id>`; `[a colleague]`, `[an uncle]`, `[my condo]`, `[同事]`, by type without a relationship. |
| `nameReplacer`, `stripEmails`, `stripPhones`, `strictestProfile`, `mayExport`, `entityFloor`, `isCaseSensitiveTerm` | The parts. |

Name matching: Latin sides need a word boundary (a CJK neighbour counts as one, so `我和Alex` matches),
case-insensitive; CJK terms match as exact substrings; whitespace inside a name matches any whitespace;
longest term first, real names before kept replacements, so redacting twice equals once. Terms under 2
characters are ignored. Everything is case-insensitive except an alias (`NameTerm.alias`) of two or three capitals in one word
(`AT`), which is exact (ADR-0034); a name is never exact, whatever its case. Matching runs on a
folded view (NFKC, invisible characters removed), also for emails and phone numbers, so full-width spellings
are found and only the matched slices change (D5, ADR-0024). `nameReplacer(terms, { mentions: true })` matches
`@Name` only (the entity purge's scrub) and a term with `replacement: null` only guards a longer name.

### Prompts (`src/prompts`)

| Export | Semantics |
|---|---|
| `renderTemplate(template, { values, entities }) -> { text, missing }` | Only `{{a.b}}` and `{{entity "Name".field}}` (name or alias, case-insensitive). Own data properties of plain objects only (no `__proto__`/`constructor`/`prototype`, no getters, no class instances). Strings, finite numbers, booleans and arrays of them render; anything else is `⟨missing: expr⟩` and listed. `\{{` is literal; unclosed or nested `{{` is literal text; output is never re-scanned or escaped. Templates over 100 000 chars and outputs over 1 000 000 chars are cut with a marker. |
| `composePrompt({ template, blocks, toggles, localeChain, method, context })` | Category order (stable) unless `order_mode: manual`; first block per id wins; `methods` filter; context blocks render only while their toggle is on; bodies resolved along the locale chain; template `variables` fill names the system does not define; missing blocks render `⟨missing block: id⟩`. Returns `{ instructions, output, block_ids, missing_blocks, missing_variables }`. |

Bundle variables: `reading.{question,category,tags,occurred_at,tz,method,kind}`, `querent.{type,name,
relationship,summary}`, `user.{name,locale}`, `now`, `deck.{name,ref}`, `spread.{name,ref}`, `entity
"Name".{name,type,relationship,summary,pseudonym}` (only `name`, `type` under `strip`), plus provider
`variables` (`ziwei.*`). Under any profile but `none`, the owner's name renders as `the user` /
`the querent`.

## Providers and statistics

Context providers and statistics (SPEC §12.1–12.3, §5.14). Pure and browser-safe; time is always an
input. Decisions: [ADR-0015](../../docs/adr/0015-context-providers.md),
[ADR-0016](../../docs/adr/0016-statistics.md). Server and web checklist:
[docs/handoffs/stats-core.md](../../docs/handoffs/stats-core.md). Owner: stats agent.

### Providers (`src/providers`)

| Export | Semantics |
|---|---|
| `ContextProvider`, `ProviderInput`, `ProviderOptions` | SPEC §12.1 (`id`, `version`, `appliesTo`, `requires`, `compute`, `render`, `cacheKey`). Input is `{ occurred_at (RFC 3339 + offset), tz (IANA), location? }`; options `{ late_zi_next_day? }`. |
| `lunarProvider`, `moonProvider` | `lunar` v1.0 (lunar-typescript), `moon` v1.0 (astronomy-engine). `render` gives one body line plus `Computed by <id> v<version>. This is a calculation, not an interpretation.`; `zh*` locales get Chinese, others English with glosses. |
| `getProvider(id)`, `parseProviderList(value)`, `CONTEXT_PROVIDER_IDS`, `DEFAULT_CONTEXT_PROVIDERS` | Registry and the `SESHATLAS_PROVIDERS` parser (unset -> `lunar,moon`, empty -> none, unknown id -> `RangeError`). |
| `computeSnapshot(provider, input, opts, { now, locales? })` | `ContextSnapshot` minus `id`: `input_hash` = `sha256:` of `cacheKey` (id, version, instant, tz, relevant options), `as_of` = `occurred_at`, `rendered_text` for `zh-CN` and `en`, `created_at` = `now`. `inputHash(...)` alone tells whether a stored snapshot is current. |
| `snapshotContextText(snapshot, chain)` | The `ContextText` a bundle takes: text along the locale chain, footer removed (the bundle writes one). |
| `lunarFacts(input, opts?)` | `LunarPayload`: 农历 date (with 闰月 and HKO-style names), 干支 of year (农历 year), month (exact 节 instant), day (civil, or next day at 23:xx with `late_zi_next_day`) and hour, 生肖, 时辰 index (0 子 … 11 亥), current and next 节气 with times in the reading's tz. |
| `lunarMonthOf(occurred_at, tz)` | The 农历 month of the local civil date (fast path for statistics; same answer as `lunarFacts`). |
| `moonFacts(input)` | `MoonPayload`: phase angle, illumination, octant, previous (at or before) and next (after) new and full moons in the reading's tz, tropical moon longitude and sign. |
| `moonOctant(angle)`, `moonOctantAt(ts)`, `moonPhaseAngle(ts)`, `MOON_OCTANTS`, `ZODIAC_SIGNS` | Octants are 45° centred on the principal phases, lower bound inclusive (`new` = [337.5, 22.5)). |

Fixtures (`fixtures/providers/*.yaml`) carry their sources: HKO conversion tables and solar-term sheet,
NAOJ 暦要項, Y. T. Liu's sexagenary formulas, USNO moon phases (tolerances: 60 s for 节气, 2 min for moon
phases, explained in the files).

### Statistics (`src/stats`)

| Export | Semantics |
|---|---|
| `StatsReading`, `StatsPlacement`, `StatsCard`, `StatsInterpretation`, `StatsFollowUp`, `StatsFilter` | The minimal input the server assembles (see the handoff). |
| `computeStats(readings, filter?, { granularity? })` | `StatsReport` with every metric below over `selectReadings(readings, filter)`. |
| `selectReadings(readings, filter)` | Filter (`method`, `deck`, `canonical[]` all, `querent`, `date_range` from inclusive / to exclusive, `tags[]` all, `include_roles` default `position`), placements narrowed to the roles, sorted by instant then id. |
| `cardFrequency(readings)` | Pools (canonical keys per method and deck size, else card refs per deck) with `n`, `p = 1/deck_size`, `expected = n/deck_size`, per-card `count`, `ratio`, two-sided exact `p_value`, `recurring` (count ≥ 2, ≥ 2 × expected, p < 0.05); `heuristic: true` and caveats. |
| `binomialTwoSidedP(x, n, p)`, `binomialLogPmf`, `logFactorial` | Method of small p-values (as R `binom.test`), log space, exact to ~1e-10 relative at n = 100 000. |
| `orientationDistribution(readings)` | Per deck: `n` and `CountRow[]` shares. |
| `tarotBalance(readings)` | Tarot readings only: majors, minors, courts, unknown, ratios over classified cards, suits and elements (card correspondence, else wands fire, cups water, swords air, pentacles earth) as shares of minors. |
| `timeSeries(readings)` | ISO week, month, 农历 month (闰月 after its month), moon octant (8 rows), weekday (Mon first), on the reading's wall clock. |
| `categoryTrends(readings, granularity)` | Categories (null = none) and tags per month or ISO week. |
| `lenormandStats(readings)` | Orthogonal adjacency pairs in grid spreads and card-in-house counts. |
| `interpretationQuality(readings)` | Accepted only; ratings 1–5 and follow-up outcomes by `provider/model` (or `human`) and by `template_id@version` (or `none`), with sample sizes. |
