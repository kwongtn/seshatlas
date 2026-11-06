# ADR-0045: Pluggable method packs (several packs per adapter)

Status: accepted, 2026-11-05. Owner decision: "Method packs: Yes definitely. That's the idea of this system, to be pluggable as
much as possible." Builds on ADR-0037 (adapters), ADR-0039 (server) and ADR-0042 (L2, L3, L4). Nothing here draws, casts or
interprets; the person records the cast and chooses the pack (P1, P2, P10).

## Decisions

1. **Coexistence.** A method pack with its own id installs next to the built-in (the installer only conflicts on the same id). The
   loader still gates the data: an `adapter: iching` pack whose table fails `ichingDataProblems` is refused with `PACK_INVALID`
   (`SCHEMA`), whatever its id (ADR-0042 L3). Several versions of one id also coexist, as for every pack.
2. **One resolution function.** `packages/core/src/methods/pack-choice.ts` (pure) decides everything:
   - *default* = the enabled pack whose id is the adapter (a replacement of the built-in installs under that id), else the first
     enabled pack of the adapter;
   - *active* = the person's choice `settings.method_packs.active[adapter]` (a pack id, newest version), else the default;
   - *resolve(reading)* = the exact recorded `id@version` if installed; nothing recorded (saved before this ADR): the **default**,
     which is what showed it then (never the active pack); recorded but not installed: another version of the same id, else the
     active pack, with `substituted: true`.
   The server wraps it once, in `readings/method-context.ts` (`pickMethodPack`, `methodDataFor(app, userId, method, recorded)`).
   Facts, bundles (clipboard, file, MCP `get_context_bundle`), the reading view, MCP `get_reading`, the write checks and the search
   text all call it. The settings are read only when the recorded pack is gone.
3. **The active pack is a setting, chosen by the person.** `method_packs?: { active: { [adapter]: packId } }` in the settings
   document (optional, so older documents and clients are unchanged). `PUT /api/settings` refuses an id that is not an installed,
   enabled method pack of that adapter (`VALIDATION_FAILED`, finding `METHOD_PACK_UNKNOWN` at `/body/method_packs/active/<adapter>`).
   Nothing sets it automatically: importing a pack, replacing one or updating one never changes it; MCP has no write path to it.
4. **A reading remembers its pack.** New nullable column `readings.method_pack` (`id@version`; migration `0010`, additive). On
   create the server records the pack the form showed (`method_pack` in the body, validated: installed and of this method) or, if
   the body has none, the active pack; methods without a method pack record null. On PATCH the stored value is kept (an unchanged
   or omitted value is never re-validated, so a reading whose pack is gone stays editable); it is replaced only when the body
   names another installed pack or the method changes. It is not a core field: no Revision. `ReadingDetail.method_pack`
   `{ recorded, shown, shown_name, substituted }` tells the web which ref to load (`GET /api/methods/<shown>/data`) and whether to
   show the calm note "Recorded with X, showing Y".
5. **Search text is built from the recorded pack**, so switching the active pack leaves old readings alone. Closing the known M5
   gap: when a method pack is installed, replaced or updated, `reindexMethodReadings(app, adapter)` rewrites the FTS row of every
   cast reading of that adapter (derived cache, no Revision), like `rederivePlacements` does for decks.
6. **Mirror and API.** `Reading.method_pack` (optional in the type, always sent) and the mirror front matter key `method_pack`,
   written only when set and read back on import (an older mirror has none: null). **Deviation:** SPEC Appendix A's
   `reading.v1.json` has `additionalProperties: false`, so a strict external validator would reject a mirror file that carries
   the key. SPEC.md is the owner's; `ReadingFile` (Zod) accepts it. Owner question below.
7. **Catalog.** `GET /api/methods` items gain `description`, `license_spdx`, `locales` (from the pack's names), `active` and
   `default` (all optional in the type). The data route's ETag was already per pack (`"<ref>:<checksum>"`; the checksum covers
   `method.yaml`, hence id and version); the web caches tables by ref, never by the bare id.
8. **UI.** Settings > Packs > "Method packs": per adapter, each pack with version, source, licence, languages, an "In use for new
   readings" badge and a "Use this one" button, and a plain note that saved readings keep their pack. The reading page names the
   pack ("Names from X") when it is not the built-in, and shows the note when a pack stands in. The wizard loads the tables of the
   active pack (or the reading's own pack when editing) and sends the ref it displayed.
9. **Decks follow the same rule without a setting.** Decks of one `system` already coexist (the installer only conflicts on an id) and
   the new-reading picker lists every enabled deck; a fixture Lenormand deck (`fixtures/packs/valid/kipper-mini`) is tested on the
   server and in the wizard. The deck a reading uses is pinned in `deck_ref`, so there is nothing to remember; the starting deck is
   the previous one per method (owner decision 4/5). Other adapters (Lenormand, runes) can take method data later by shipping a
   method pack with their `adapter` id: `adapterContext` already passes `methodDataFor(method)` to every adapter. Not built: no
   speculative data format.

## Alternatives not taken

- *Pack ref inside `cast`*: no migration and mirror-safe, but a pack's `cast.schema.json` is `additionalProperties: false` (SPEC 7.7)
  and the cast is the person's record, not the display's.
- *Re-stamp on every save*: would silently relabel an old reading on a note edit.
- *A reading with nothing recorded follows the active pack*: would relabel every old reading the day the person switches.

## Risks and shortcuts

- Readings saved before this ADR have no recorded pack and follow the *default*: a newer version of the built-in `iching`
  (or a replacement of it) changes how they show and are searched (the reindex covers search). Backfilling `iching@1.0.0` in the
  migration was rejected: it would hard-code a version.
- The pack's classical text and glosses are shown as the pack gives them; a pack in another language does not change the app's.
- `GET /api/methods` lists the newest version per id; older installed versions serve only readings recorded with them.
- Reindex runs synchronously after an install (cast readings only, one pass per adapter).
