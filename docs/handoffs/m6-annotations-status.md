# M6 stream: personal annotation layer (status)

Done 2026-11-05. Design, audit and privacy rules: [ADR-0043](../adr/0043-personal-annotations.md).

## What was built

| Piece | Where |
|---|---|
| Table `user_annotations` (migration 0009), soft delete, partial unique index for the null locale | `apps/server/src/db/schema.ts`, `drizzle/0009_user_annotations.sql` |
| Zod views, routes `GET/PUT /api/annotations`, `DELETE /api/annotations/:id`, `POST /api/annotations/:id/restore` | `packages/core/src/api/views/annotations.ts`, `api/routes.ts` |
| Name index and `apply` (pack < overlay < personal) | `packages/core/src/annotations/names.ts`, `apps/server/src/annotations/names.ts` |
| Handlers, labels, save/revive, re-index of readings on a name change | `apps/server/src/annotations/{routes,store}.ts` |
| Names resolved in catalog views, reading views, search (hits and FTS), bundle, MCP `get_card`, method data | `packs/views.ts`, `readings/{views,store,list,method-context}.ts`, `search/routes.ts`, `llm/bundle.ts`, `mcp/tools-*.ts`, `packs/routes.ts` |
| Redaction of the wording in bundles | `packages/core/src/bundle/own-wording.ts` (`BundleInput.own_wording`) |
| Mirror `personal_annotations` | `mirror/export.ts`, `mirror/import.ts` |
| Web: panel, badge, flags, review list, lazy area `annotations` | `apps/web/src/lib/annotations/`, `routes/library/review`, pages of card, deck, spread, method |

## Tests

- Server `apps/server/src/annotations/annotations.test.ts`: validation and CSRF, precedence and locale, card page / search /
  reading / FTS, positions, spread, hexagram (and ETag), bundle + MCP carry the wording and never the notes, redaction of the
  wording, audit has no text, filters, soft delete and undo, mirror round trip and three hostile files.
- Web: `lib/annotations/*.test.ts` (panel, badge, review list, pages). Playwright: `e2e/tests/m6-annotations.spec.ts` (run alone).

## For other areas

- New migrations: add an undo line to `apps/server/src/mcp/review-j.test.ts` (it rebuilds a pre-0006 database).
- A new surface that prints pack names must take `PersonalNames` (`personalNames(app, userId)`) and call `apply`; the index is one
  small query. Never read `user_annotations.note` or `review_note` outside `/api/annotations` and the mirror.
- zh-TW: the generated area file for `annotations` is produced by `scripts/i18n-zh-tw.mjs`; `zh-tw.test.ts` does not load it yet.

## Open questions (defaults chosen)

1. Annotation notes never go into bundles/MCP (no toggle). Say if you want an opt-in "include my annotation notes" toggle (default OFF).
2. Wording written on the built-in `iching` pack does not follow to a second I Ching pack. Say if it should (by hexagram number).
3. The review list lives in Library, not Settings.
