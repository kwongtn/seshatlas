# ADR-0156: The input rule: U+0000 and unpaired surrogates are cleaned where a person saves text, credentials are not

Status: accepted, 2026-12-10 (M11.4, agent T4-H4). Owner decision of 2026-12-10, asked in chat and answered "Refuse, --clean, and an
input rule". Builds on [ADR-0145](0145-db-dump-format.md) (decision 8: the move tool refuses a NUL or a lone surrogate, and has
`--clean`), [ADR-0139](0139-pg-schema-generator.md) (the PostgreSQL JSON codec cleans the string values of a JSON column) and
[ADR-0140](0140-search-fold-and-pg-search.md) (decision 6). Work notes: [t4-H4.md](../handoffs/m11-notes/t4-H4.md).

## Context
PostgreSQL's `text` refuses U+0000 (22021) and its `jsonb` refuses a `\u0000` or an unpaired surrogate escape anywhere in a document,
in a string or in an object key (22P05, 22P02). SQLite stores both. The node drivers already turn an unpaired surrogate in a plain
text parameter into U+FFFD, but not a NUL. So a diary written on SQLite could hold values that the move tool has to refuse, and a
PostgreSQL diary answered 500 to a save that carried a NUL in a column of type `text`. The codec of ADR-0139 repairs the string VALUES
of the JSON columns it writes on PostgreSQL only, and never a key (its replacer does not see one).

The owner's rule: from now on both backends drop U+0000 and repair unpaired surrogates (to U+FFFD) when a person saves text, so a new
diary never holds a value that PostgreSQL's `text` or `jsonb` refuses. The move tool's refusal of legacy rows and its `--clean` stay
as ADR-0145 has them: this rule is for what is saved from now on.

## Decisions
1. **One rule, one function.** `wellFormed(text)` (core, `search/well-formed.ts`) removes every U+0000 and turns every unpaired
   surrogate into U+FFFD. A valid pair (an emoji), Chinese text and every other character come back as they were, and it is
   idempotent. It is applied on SQLite and PostgreSQL alike: the same text is saved on both, so a diary moves between them without a
   value that one of them refuses.
2. **One walk.** `wellFormedDeep(value, keep?)` (core, same file) applies it to every string and every object key of a parsed body, at
   any depth. It works in place and returns the same root, iteratively (a body nested a million levels deep cannot overflow the
   stack), keeps the key order, lets the later of two keys that become one win (as a repeated key in JSON does) and keeps an own
   `__proto__` key a plain property. `keep` names root fields whose values are left exactly as they are (decision 4).
3. **Where it runs: once, at the boundary, before a validator or a handler sees the value.**

   | Entry | Place | What is cleaned |
   |---|---|---|
   | every JSON body of `/api` | `readJson` (`http/body.ts`), called by the dispatcher | every string and key, except the credential fields of the route |
   | multipart | `readMultipart` (`http/body.ts`) | field names and text fields; a file is left as it is |
   | `/mcp` | `cleanJsonBytes` on the request bytes (`mcp/http.ts`, one line) | the whole JSON-RPC message, so a tool argument in either protocol shape (2025-06-18, 2026-07-28), the `id` and the `_meta` |
   | `/oauth/token`, `/oauth/revoke` | `readForm` (`oauth/routes.ts`) | every name and value except five credentials (decision 4); the user of a Basic header |
   | `/oauth/authorize` | the query (`oauth/routes.ts`) | every name and value (`state` is stored) |
   | `/api` path parameters and query string | the `parseRequest` call of the dispatcher (`http/dispatch.ts`, two lines) | every parameter and every query name and value, except the feed token (decision 4) |
   | the trailer of a pasted or sent answer | `extractTrailer` (core, `trailer/extract.ts`), used by the paste route, `add_interpretation` and the queue's edit | the parsed `structured` value and every `trailer_error` |

   A JSON text can only spell U+0000 or a surrogate half with an escape: a raw NUL is a syntax error and a raw unpaired surrogate does
   not survive the strict UTF-8 decode. So `ILL_FORMED_ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i` is an exact prefilter, and a body
   without one (nearly every body) is never walked. It also matches a typed backslash-u text, which only costs a walk that changes
   nothing. `/oauth/register` reads its own JSON and needs nothing: its name goes through `cleanName` (`oauth/clients.ts`: control
   characters, NFC, no unpaired surrogate), its redirect addresses must be printable ASCII and its address must survive `new URL` unchanged.

   **A trailer is text inside text.** The JSON trailer of a pasted answer (a fenced block with `"seshatlas_trailer"`) reaches the server
   as markdown, where `\u0000` is six typed characters, so no cleaner at the boundary sees it; `extractTrailer` parses it afterwards and
   the row was saved with `structured` holding the NUL (measured on SQLite), and an unknown key `"a\u0000b"` put a real NUL into the
   `trailer_error` text through zod's message. `extractTrailer` is the one function all three callers use, so it applies
   `wellFormedDeep` to the parsed value and `wellFormed` to every error text (after the cut to 500 units, which can split a pair).

   **Path parameters and query strings are covered too, although nothing is stored from them**, because PostgreSQL refuses a NUL in a
   bound value (22021) wherever the value goes: a free-text filter such as `GET /api/readings?question_category=...%00` was a 500 on
   PostgreSQL (`readings/list.ts`, measured) and an empty list on SQLite, and "what a person typed must never make a request fail
   with a 500" is the same rule as "a NUL is dropped". An id with a NUL was refused by its own format check (422) and is now the id
   without it. The route is matched on the still-encoded path BEFORE anything is cleaned, so the route, its `auth`, `access` and
   `csrf` settings and the session check never depend on a cleaned value; after `parseRequest` the only source of a path or
   query value for a handler is `input` (nothing else reads the raw URL but the access log, the static file server, the setup page's
   host check and the OAuth routes, which clean what they read; the handlers reach into the request only for headers), so no raw
   copy exists that an authorization could read while the action uses the cleaned one. A parameter that becomes empty is refused by its
   schema. SQLite's answer to an id or a filter with a NUL changes from "nothing" to "as without it", and PostgreSQL's from a 500 to
   the same.
4. **THE TRAP, credentials: they are exempt, named per route, and tested.** A passphrase, a setup code, an invitation or reset
   token, a client secret, an authorization code, a PKCE verifier and a refresh or revocation token are only hashed or compared,
   never stored as text, so they never reach a column that refuses them, and they are NEVER altered, neither when they are set nor
   when they are checked. Measured with the real hash: `hashPassphrase` of a passphrase with a NUL does not verify the same
   passphrase without it, so cleaning at the check would lock out every account whose passphrase was set (through the API; a browser
   cannot type a NUL) before this rule, and cleaning at the set alone would lock out the person who types it as they always did. The
   UTF-8 bytes of an unpaired surrogate are those of U+FFFD, so for a lone surrogate the two spellings are the same passphrase on
   both paths; only the NUL differs. Cleaning at both set and check with a second try of the raw text was rejected: two Argon2
   verifications per login and two meanings of one passphrase, for a field that never reaches a column.
   - JSON bodies: `CREDENTIAL_FIELDS` (`http/clean-input.ts`) names the top-level fields by route key: `POST /api/setup`
     (`passphrase`, `setup_code`), `POST /api/login`, `POST /api/people/invites`, `PATCH /api/people/:id`,
     `POST /api/people/:id/reset-link`, `DELETE /api/people/:id`, `DELETE /api/me` (`passphrase`), `POST /api/session/passphrase`
     (`current`, `passphrase`), `POST /api/invites/accept` and `POST /api/reset/accept` (`token`, `passphrase`). The route is the one
     the dispatcher matched (`matchRoute`, same method and path). The NAME of a credential field is still cleaned.
   - OAuth forms: `client_secret`, `code`, `code_verifier`, `refresh_token`, `token`; the password of a Basic header.
   - The one query credential: `token` of `GET /api/feeds/checkins.ics` (`CREDENTIAL_QUERY_FIELDS`; the route says `auth: 'feed_token'`).
     It is compared in JavaScript (`safeEqual`), never looked up or stored, and a token that a NUL could turn into the right one would
     widen what is accepted for a secret. No path parameter is a credential (a test fails if one ever looks like one).
   - A drift test pins the table in both directions: every listed field exists in the schema of its route, and every top-level body
     field of every route whose name looks like a credential (`pass`, `secret`, `token`, `code`, `key`, `current`, `bearer`,
     `credential`) is listed or on a short named list of non-credentials (`max_tokens`). The same two checks run over the query
     fields (every route with `auth: 'feed_token'` is listed) and the path parameters. A new credential field that nobody lists, or
     a rename, fails the test instead of silently cleaning a secret.
   - The proof that nobody is locked out: an account whose passphrase was hashed through the old path (`hashPassphrase` directly)
     with a NUL, with a lone surrogate and with an emoji logs in through the new boundary with the same input, and the NUL passphrase
     without its NUL does not; a passphrase with each of them is set through `POST /api/session/passphrase` and logs in again.
5. **Validation sees the cleaned text.** A rule that refuses control characters (the tag name, the name of an entity, its aliases and
   spellings) now sees the text after the NUL is gone, so an input whose only control character was a NUL is saved cleaned instead
   of refused with 422. A text that held another control character is refused as before. This is the owner's rule working as
   written (a NUL is dropped, not an error); it is listed here because the tests of the earlier behaviour had to change (notes).

## Consequences and limits
- A database that already holds a NUL or a lone surrogate keeps it: the rule is on save. The move tool refuses such rows by default
  and has `--clean` (ADR-0145, track C1).
- The rule needs the request to go through `readJson`, `readMultipart`, `/mcp` or `/oauth`. What does not is listed in the notes with
  the exact change for the track that owns the file: the importers (a mirror, an entity transfer, a pack or glyph or diagram zip), the
  MCP resource address, and the `.slice(0, n)` truncations that can cut a pair in two after the boundary.
- A JSON-RPC message that held an ill-formed escape is re-serialised from its parsed form before the SDK reads it: a number beyond
  2^53 would round, as it does when the SDK parses it itself. A body without such an escape is passed on as the same bytes.
- The login, the setup and the other credential routes still accept a NUL in a passphrase: the API is the only way to send one. Nothing
  is stored from it.

## Tests
`http/clean-input.test.ts` (the prefilter, `cleanJsonBytes`, `cleanForm`, `readJson` and `readMultipart` on real requests, the
credential table in both directions), `http/input-rule.test.ts` (a reading, a tag, interpretations, people, stories, settings and
setup names, a multipart caption and the credentials, each with a NUL and an unpaired surrogate, the stored row read back raw; an
emoji and Chinese text unchanged; a NUL in an id, in a filter and in the feed token), `mcp/input-rule.test.ts` (a tool argument in both protocol shapes), `oauth/input-rule.test.ts`
(`state`, `client_id`, the user of a Basic header; the five credentials and the Basic password never made equal by a NUL) and
`packages/core/src/search/well-formed.test.ts` and `packages/core/src/trailer/extract.test.ts` (the trailer: values, a quoted key, a
cut message). The portable ones run on SQLite (`server`) and PostgreSQL 19 (`server-pg`); each was
red before the change on the backend where the value is refused or stored dirty, and the credential tests are red under the
mutation "clean the credentials too".
