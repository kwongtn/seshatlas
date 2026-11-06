# ADR-0004: Pack engine (validator, readers, orientation, meanings)

Status: accepted, 2026-11-01

- **Precompiled validators.** `packages/core/scripts/gen-types.mjs` turns `/schemas` into `types.generated.ts`
  (json-schema-to-typescript) and `validators.generated.ts` (Ajv 2020 standalone code, `allErrors`, `verbose`, formats
  from ajv-formats). No `new Function` at runtime, so the validator runs under the web app's strict CSP; compiled once
  by construction. A test fails when either file is stale. Strict mode runs with `strictRequired: false` because
  `orientationModel` uses `then: { required: [bands] }`.
- **Issue codes** are stable UPPER_SNAKE strings with a fixed severity (`PACK_ISSUE_CODES`, listed in
  `packages/core/README.md`; tests check the list is documented and exercised). Semantic checks run only on
  schema-valid documents, so a broken file shows schema errors first.
- **Readers fail closed.** `readPackZip` parses the central directory itself (fflate exposes neither file modes nor CRC
  checks), checks declared sizes, ratio and count before inflating, inflates in 16 KiB steps and aborts past the
  declared size, verifies CRC-32, and refuses Zip64, encryption, multi-part archives and overlapping entries.
  Limits: 2000 files, 16 MiB per image, 4 MiB per text file, 256 MiB total, ratio 100 for entries of 1 MiB or more.
- **Allow-list:** YAML, JSON, Markdown, text, Handlebars, `LICENSE`-style files, and WebP/JPEG/PNG whose magic bytes
  match. SVG is refused (script in our origin). Dotfiles, `.git/` and `__MACOSX/` are skipped silently.
- **YAML:** 1.2 core schema, every explicit tag refused (`!!str` included; quotes do the same job), duplicate and
  non-scalar keys refused, one document per file, at most 100 alias expansions.
- **Cross-pack checks need context.** Without `ctx.installed` only packs in the same file map are known; `requires`,
  overlay targets and position keys are then not reported (the server passes the installation).
- **Interpretations of open SPEC points:** binary ties at exactly 90 and 270 degrees derive `upright`; overlays whose
  `locale` is outside the reader's chain are skipped (the personal overlay always applies); within one patch
  `keywords_remove` runs before `keywords_add`, both case-insensitive; empty strings and lists in meanings files count
  as absent for locale fallback; `card.image` is relative to `images.path` (like the pattern), `images.back` to the
  manifest directory; canonical keys are checked for `canonical_system ?? system`, `lenormand:NNb` is allowed for any
  card, and non-registry methods own `<method>:` keys; `structure.count` mismatches are warnings, not errors.
- **`pack.yaml`** has no Appendix A schema; the engine accepts `contents: [{ kind, path }]` plus the common descriptive
  fields and optional `schema: seshatlas/pack/v1`. `path` is a manifest file or a directory holding `<kind>.yaml`.
- **CLI:** `seshatctl` uses commander 15 (zero dependencies). Usage errors exit 2, so they never read as "warnings only".
