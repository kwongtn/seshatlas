# ADR-0006: LLM core (bundle renderer, template variables, hashing, redaction, paste-back)

Status: accepted, 2026-11-01

## Decisions

- **No Handlebars.** SPEC §6.7/§10.3 ask for a "restricted Handlebars". The library compiles templates to
  functions (CSP `unsafe-eval` in the browser), resolves helpers and walks prototypes unless configured
  carefully, and its escaping is HTML-oriented. `src/prompts/template.ts` is a small scanner that supports
  only `{{a.b.c}}` and `{{entity "Name".field}}`, reads own data properties of plain objects, never calls
  getters, never re-scans output and renders anything else as `⟨missing: expr⟩`. Handlebars syntax
  (`{{#if}}`, partials, helpers) is reported as missing rather than half-supported. Method packs'
  `bundle_template` files are not rendered yet.
- **sha256 via `@noble/hashes` 2.x** (`sha2.js`, `utils.js`): synchronous, audited, no dependencies,
  identical in browser and Node, so a preview and an export hash the same bytes. WebCrypto is async and
  `node:crypto` is Node-only.
- **Byte stability.** The renderer reads no clock, locale or `Intl` formatting (only `wallClock` in the
  record's tz), sorts with code-unit comparison, and builds the sidecar in schema key order. Snapshots in
  `fixtures/bundles` plus a digest per `BUNDLE_RENDERER_VERSION` in `renderer-versions.json` make any
  change in output fail until both are updated. JSON snapshots end in `.snap` so Biome never reformats them.
- **Sidecar schema from Zod** (ADR-0002): `BundleSidecar` -> `schemas/bundle.v1.json` with
  `z.toJSONSchema` (draft 2020-12) via `pnpm --filter @seshatlas/core gen:bundle-schema`; a test fails when
  stale, and every snapshot sidecar is validated by both Zod and Ajv. `meanings`, `calendar` and `charts`
  are objects keyed by placement sequence / provider id, as SPEC §10.1 sketches.

## Interpretations where SPEC is open or Appendix B is the only guide

- Output-category blocks render in `## Output format` before the trailer request, as Appendix B shows;
  all other categories go to `## Instructions` before the authority clause. `continue` adds
  `## Previous interpretation` and `## Follow-up question`; `history` is `# Reading history — <label>` plus
  `## Related readings` and has no authority clause or trailer request.
- Toggles: request, else template default, else on when the template binds the toggle with a context
  block, else off. Calendar and sky (lunar, moon) is always shown; `astro` adds planet snapshots (Appendix B
  shows the calendar with `astro: false`). Missing suits are stated only for 5 or more position cards.
- Budget trimming follows SPEC order strictly (all history before any story); `continue` may finally fall
  back to the previous interpretation's trailer summary.
- A broken trailer leaves the body untouched (nothing pasted is lost); only a valid trailer is removed.
  Fences with info `json` or none count for rule 1; the brace fallback also looks inside other fences.
- `invented_card` checks both `cards_referenced` and `card_notes[].card`.
- `predictionDrafts`: `check_in_after_days` beats `horizon.to`; a parsed relative phrase beats dates the
  model computed itself; blank prediction texts (the skeleton's `""`) create nothing.

## Deviations from SPEC

- **Acronym aliases** (all capitals, 2+ letters, e.g. `AT`) match case-sensitively. SPEC says Latin
  matching is case-insensitive, which would turn every "at" into "Person A". Terms shorter than 2
  characters are ignored for the same reason. *Amended by ADR-0034: only an alias of 2-3 capitals in one word is case-sensitive.*
- **Consent gate refuses the whole bundle** when any included entity (querent, mention, or an entity named
  in related readings) may not be exported, instead of silently dropping it: its name and story run
  through the question and notes. Anyone with an explicit `consent.llm_export: false` is gated, not only
  clients.
- **Charts** (birth-derived) are sent only with profile `none` or `keep_birth_data`, because they would
  defeat birth coarsening. `coarsen_dates: month` also hides the reading id (UUIDv7 encodes its creation
  time) and Calendar and sky.
- Pack catalogue text (card, position, deck, spread and orientation names, band hints) is not redacted, so
  the draw stays exactly as recorded; a pack whose names contain personal data is a known limit.
