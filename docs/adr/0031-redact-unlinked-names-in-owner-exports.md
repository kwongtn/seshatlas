# ADR-0031: Names of unlinked people in the owner's own exports

Status: accepted, 2026-11-04 (M4.1 server lead; owner decision 13). Extends [ADR-0022](0022-mcp-server-and-visibility.md)
and [ADR-0028](0028-mcp-redaction-hardening.md); answers the owner question left open in the M4 review (residual risk 3,
finding M1 "Owner exports are unchanged"). Code: `apps/server/src/llm/bundle.ts` (`renderReadingBundle`, `nameOnlyEntities`),
`packages/core/src/domain/settings.ts`.

## Decision

A name typed into a question, a note or an accepted interpretation is not a link. For MCP the bundle already passed every
other entity of the journal to the redactor "name only" (no consent fields, so it neither gates the bundle nor appears in the
ExportRecord). The same now holds for the owner's clipboard and file exports **when the effective profile is `pseudonymize` or
`strip`**, controlled by the new `redaction_options.redact_unlinked_names` (default **on**; the owner can switch it off in
Settings). MCP output keeps it on whatever the option says.

- **Effective profile**: the profile after `max(destination default, request, consent floors)`. Under `none` nothing is looked up
  and nothing is replaced, so `none` output is byte-identical to before.
- **Which entities**: every entity of the owner that the reading does not name, the trashed ones and client entities included
  (`redactableEntities` returns trashed rows; the redactor needs them, as it did for MCP). They carry no consent and are left out
  of `entity_ids`, so an unconsented client typed into a note neither blocks the export nor shows up on the entity's
  "what has left the system" list.
- **Only redaction is added.** The renderer (`packages/core`, `renderBundle`) is untouched: the same input gives the same bytes.
  `BUNDLE_RENDERER_VERSION` therefore stays; the fixture snapshots are unchanged. What changes is the *input* the server builds:
  a reading whose texts name nobody else renders to the same bytes with the option on or off (tested), and one that names
  an unlinked person differs only in that name. Hashes of such exports differ from before the change, which is the point.
- **Related readings** are redacted by the same matcher, so a stranger's name inside another reading's question no longer
  survives in the "Related readings" section of a pseudonymized export.
- **Absent means on.** The field is optional on the wire (older documents and clients keep compiling and loading); the server
  normalizes it so a read always shows an explicit boolean, and a database from before the option redacts.
- **Cost, and the relevance filter.** The redactor compiles one pattern over every name, alias and pseudonym it is given, which
  costs about a second for 300 people (the pattern is cached by the JavaScript engine afterwards, so the next export is
  milliseconds until someone is added or renamed). `llm/relevant.ts` therefore passes only the strangers who can change this
  bundle: those with a name, alias, pseudonym or role word that the redactor's own matcher finds in some string the bundle
  holds (every string of the `BundleInput`, plus the follow-up question). An entity none of whose terms occurs cannot win a
  position in the alternation, so leaving it out gives the same bytes; `relevant.test.ts` checks that against the full list for
  case, full-width, invisible characters, final sigma, CJK, and a pseudonym that protects a longer one from a shorter name.
  Measured: 300 extra people, first export about 0.8 s (2.1 s without the filter), repeats a few milliseconds; the MCP path
  gets the same filter. `none` does no lookup at all.

## Limits

Redaction is exact-text matching (ADR-0022 residual risks 1 and 2): a nickname that is not an alias, a spelling without accents
and a description are not caught, and a person's name that is also an ordinary word ("Hope", "Rose") will be replaced
wherever it appears as a whole word. The owner can switch the option off, or add the variants as aliases.
