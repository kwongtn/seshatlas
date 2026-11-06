# ADR-0003: API route contract and domain record decisions

Status: accepted, 2026-11-01

**Contract.** Every HTTP endpoint is one entry in `routes` (`packages/core/src/api/routes.ts`), keyed `"METHOD /api/path/:param"`, with Zod schemas for params, query, body and response plus `auth` and `csrf`. The server registers handlers from `routeEntries` and validates with `parseRequest`; the web calls `createApiClient().call(key, args)`, inferred from the same table. Writes are strict (unknown keys rejected); read schemas strip unknown keys, so a stray column never reaches the browser. Path parameters are one `encodeURIComponent` segment (pack refs keep `/` and `@` inside it). Queries repeat keys for lists. Errors are RFC 9457 with codes from `ERRORS` (`packages/core/src/errors.ts`); field findings carry JSON pointers prefixed by the request part (`/body/placements/0/role`). Tests enforce: CSRF on every non-GET route, params match the path, no two routes can match one request.

**Decisions where SPEC is silent or open** (all additive; nothing in SPEC is removed):

1. `auth: 'feed_token'` for the ICS feed (secret in `?token=`), besides `public` and `session`.
2. ExportRecord gains `reading_revision` and `prompt_ref`, so a pasted answer names the export it answers (`export_record_id`) and inherits revision and prompt provenance from it.
3. A Revision row exists for every revision, including 1 at creation; `snapshot` is the core fields as of that revision.
4. Writes require the timestamp's offset to equal the tz's offset at that instant (`OFFSET_TZ_MISMATCH`), unique placement `sequence`s, and a clarifier that names a placement id to name one in the same reading. The mirror form (`ReadingFile`) applies the same rules, so it is stricter than `reading.v1.json`; the parity test lists each difference.
5. `PATCH /readings/:id` requires `expected_revision` (`REVISION_CONFLICT`). Purge requires the reading to be in the trash and the typed `shortId`.
6. Soft-deletable records the UI can undo get `restore` routes (readings, attachments, interpretations, follow-ups). Attachment, Prediction and FollowUp gain `deleted_at` (SPEC §5.2), and the latter two `created_at`/`updated_at`.
7. REST interpretation channels are `manual` and `paste` only; `status` is not writable until the M4 pending queue. `trailer_error` is a column (SPEC §10.2).
8. `kind: session` cannot be created until M9. Settings store default deck and spread **ids** (new readings pin the newest version).
9. Reading, Trailer and Entity TypeScript types are inferred from Zod and held to `schemas/*.json` by Ajv parity tests, instead of `*.generated.ts` (refines ADR-0002). `OrientationModel`, `OrientationBand` and `PackKind` are public from `domain/` (Zod + type); the engine's generated shapes stay under `PackSchema.*`, and a compile-time test keeps the two interchangeable.
