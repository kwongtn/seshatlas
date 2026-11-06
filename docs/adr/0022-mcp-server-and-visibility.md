# ADR-0022: MCP server, redaction and visibility

Status: accepted, 2026-11-01 (M4 server lead). Code: `apps/server/src/mcp/`, tool definitions in `packages/mcp`.

- **SDK**: `@modelcontextprotocol/server` 2.4.0 (v2, the stable line for MCP 2026-07-28; the old
  `@modelcontextprotocol/sdk` is 1.32.x). `createMcpHandler(factory, { legacy: 'stateless',
  maxSubscriptions: 0 })` is web-standard: Hono hands it `c.req.raw`. 2026-07-28 removed protocol sessions and the GET
  stream; the SDK serves 2025-03 to 2025-11 clients statelessly from the same factory (checked with the legacy
  `initialize` handshake and a 2026-07-28 request). The factory builds one `McpServer` per HTTP request for the
  authenticated principal. GET and DELETE on `/mcp` are `405`; `subscriptions/listen` is refused; capabilities
  advertise no `listChanged`.
- **Gate order** (`mcp/http.ts`): enabled, `Host` (exactly `host[:port]`, port <= 65535; allow-list: the public host,
  loopback names, any real IP literal, `SESHATLAS_MCP_ALLOWED_HOSTS`; DNS rebinding), `Origin` (absent, or the server's own / `SESHATLAS_ALLOWED_ORIGINS`;
  a browser page from elsewhere gets 403; no CORS headers), body size (1 MiB), bearer token (SDK `requireBearerAuth`,
  `401` with `resource_metadata`), per-client sliding-window rate limit (default 60/min, `429` + `Retry-After`), then
  the SDK. Cookies are never accepted at `/mcp`; bearer tokens are never accepted by any `/api` route.
- **Scopes** are enforced twice: the SDK `scopeChallenge` (`403 insufficient_scope`, which runs before the tool and
  is audited by our handler as result `FORBIDDEN`) and inside `run()` (defence in depth, unreachable over HTTP).
  `get_entity_chart` needs `entities:read_sensitive` and `context:read`. `get_entity` returns birth data, gender and
  stories only with `entities:read_sensitive`.
- **Redaction is server side.** Profile = the client's setting raised by the consent floor of every entity the
  content names (`resolveProfile`); a client cannot ask for less (no argument carries a profile). Bundles use
  `renderReadingBundle(..., 'mcp', hiddenEntities)`: destination default `none` (the client's setting is the source),
  related readings that name hidden or unconsented entities are left out. For this destination every entity the
  bundle does not name is also passed to the redactor, without its consent fields (`nameOnlyEntities` in
  `llm/bundle.ts`): a name typed into a question or note is not a link, and such an entity must neither gate the
  bundle nor appear in its ExportRecord. Other tools redact designated free-text fields with
  `createRedactor(profile, every entity of the user)`, so a name that is not linked to the reading is still replaced; ids, hashes and timestamps are never passed through the redactor (the phone pattern would mangle
  UUID digit runs). `strip` returns role words and no entity sections.
- **Visibility.** A client without `can_see_clients` cannot see `is_client` entities, and a reading that names one
  (querent, reader or mention) does not exist for it: search, get, bundles, statistics, open predictions, related
  readings. With access, an entity that fails the consent gate (client, no consent or refused) still blocks.
  Trashed readings and entities never appear. Only accepted, non-deleted interpretations are read (P10).
- **Search is not an oracle for real names.** FTS matches stored text, so with redaction on a hit only counts when
  the query terms are also present in the redacted text the client would see (`search_readings`) or in the redacted
  entity view (`list_entities`); otherwise "search for Alex" would reveal who "Person A" is. Tag filters work the same
  way (`search_readings`, `get_statistics`): under redaction a tag is compared as the client sees it, case-insensitively
  (tag names are lower case), never by its stored text. Consequence: searching for a pseudonym finds nothing (the
  index holds the stored words); use `querent_entity_id` or the entity id. Snippets are not returned.
- **Links between entities** (`get_entity`, `list_entities`): a link to an entity the client may not see, or that fails
  the consent gate, is dropped; the others are named under the stricter of the client's profile and the target's own
  consent floor, and their ids are added to the ExportRecord. `add_interpretation` applies the same reading gate as
  every read.
- **Birth-derived charts** (lunar date + moon phase at birth) pin the birth day, so `get_entity_chart` is refused under a
  profile other than `none` unless `redaction_options.keep_birth_data` is on.
- **Records**: a content-bearing response writes one ExportRecord (`destination: mcp:<client_id>`, profile, entity
  ids, bytes; a bundle keeps its own hash and `prompt_ref`, any other tool uses `variant: minimal`, `prompt_ref: null`
  and the SHA-256 of the response text). Multi-reading tools (search, open predictions, statistics) write one record
  with `reading_id: null`. Every tool call, resource read and prompt get writes an AuditEvent (actor `mcp:<client_id>`,
  `mcp.tool_call`, tool, result code, ids, export record id; never content). `tools/list` and `initialize` are not audited.
- **Resources and prompts** (SPEC 11.4, 11.5): the four URI templates are advertised; `seshatlas://decks/{id}` returns the
  deck manifest and card list but not every resolved meaning (that is 78 cards x orientations; use `get_card`), a
  deviation from the SPEC wording. Every template of the installed prompt packs is a prompt whose arguments are strings
  (`reading_id`, `variant`, `question`, `history`, and the toggles as `true`/`false`).
- **`add_interpretation`**: channel `mcp`, status `pending` (`initialInterpretationStatus`), author
  `{type: llm, name, provider, model, client_id}`, body at most 100 000 characters, at most 100 pending items per
  client, trailer extracted and validated like paste-back (a supplied `structured` object is validated against the
  trailer schema), `invented_cards` computed and stored at queue time, `bundle_hash` linked to the client's own
  ExportRecord for provenance. No Prediction, no check-in, no FTS entry. The history bundle variant is not offered to
  connected apps (arbitrary filters over the journal).
