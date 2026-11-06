# ADR-0002: Appendix A JSON Schemas are the source of truth for pack formats

Status: accepted, 2026-11-01

SPEC §14.1 recommends Zod as the source of truth with JSON Schemas generated from it. SPEC §0 and Appendix A make the JSON Schemas normative ("where prose and schema disagree, the schema wins"). Re-deriving them from Zod risks silent drift from the normative text.

Decision:

- `schemas/*.json` are extracted verbatim from SPEC.md Appendix A by `scripts/extract-schemas.mjs`; `pnpm schemas:check` fails when they drift from the spec.
- Pack manifests (deck, meanings, overlay, spread, method, prompts), the reading storage/mirror form, the entity YAML and the trailer are validated with Ajv (Draft 2020-12) against those files. TypeScript types for them are generated from the schemas (`*.generated.ts`).
- Zod is used for everything the schemas do not cover: API request/response bodies, domain records at runtime, the bundle JSON sidecar. `schemas/bundle.v1.json` is generated from Zod (Zod's built-in JSON Schema output).
- A parity test feeds every fixture to both the Ajv validator and the Zod parser where both exist and requires the same verdict.
