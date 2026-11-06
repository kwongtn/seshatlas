# ADR-0024: Entity purge replaces the person; optional text scrub; "In exports" choice

Status: accepted, 2026-11-01 (privacy agent). Builds on ADR-0017 (entities, consent, purge). Owner decisions 7, 8 and 9.

## Purge no longer refuses a querent or reader

`ENTITY_IN_USE` is no longer raised (the code stays in the table). The purge request has two required
choices, so nothing is decided by default:

- `replace_with: 'placeholder' | 'anonymous'`. Where the person is the querent or reader, they become
  `{ type: 'anonymous', label }`. `anonymous` uses the label `anonymous`: one label for everyone, nothing links
  two readings. `placeholder` uses the first 8 hex characters of
  `SHA-256(HMAC-SHA256(session secret, "purge-placeholder:v1") + ":" + entity id)`. The salt is derived from the
  install's secret the way the ICS token is (ADR-0007); the name is never an input, because names are guessable.
  One person keeps one placeholder in every reading and revision (patterns survive), and nobody without the
  secret can recompute it from an id. It is pseudonymisation, not anonymity: someone holding an old backup or
  export with the person's id plus the secret can link it back. The dialog says so. 8 hex characters are 32
  bits: two people could share a placeholder with probability near 1 in 4 billion per pair; accepted.
- `scrub: { mentions, plain_names }`. `mentions` rewrites `@Name` / `@Alias` to `@<replacement>`; `plain_names`
  also rewrites plain occurrences of the name, aliases and pseudonym ("Person A" is what a model called the
  person in pasted replies). Matching is the redaction layer's (Latin: whole word, any case; CJK: substring;
  NFKC and invisible characters folded, D5). A term shared with another entry is skipped, and another entry's
  longer name that contains one of ours ("Alex Wong" around "Alex") is guarded and kept. Where it applies:
  reading question, category and context notes, placement notes, every revision's snapshot (question, card
  notes, `reason`), interpretation bodies and trailer prose (every status, pending and trashed too),
  predictions, follow-ups, photo captions, other entries' summary, relationship, stories and link notes.
  Tags, saved searches, pack overlays and the reading `cast` are not edited (the dialog says tags and saved
  searches).

`POST /api/entities/:id/purge-preview` takes `{ scrub }` and returns the counts the purge would produce, from the
same plan function, so the UI shows "this will change N readings and M revisions" before the typed confirmation.
It writes nothing.

## The P3 exception

Observations are immutable and core-field edits create Revisions (P3). A purge with a replacement or scrub
rewrites old revision snapshots and the reading itself. This is deliberate, irreversible and the only exception:
the endpoint needs the typed confirmation, the dialog warns, and the AuditEvent `entity.purge` records counts and
the two choices only (no name, no text, no placeholder). Everything runs in one transaction with the FTS rewrite
and the entity's deletion; a failure rolls back all of it. Then the existing secure-delete steps run (zeroed
pages, FTS5 secure-delete, WAL truncate). `export_records.entity_ids` loses the id. The tombstone and the audit
event keep the id (the mirror needs the tombstone, D4); with `anonymous` nothing else links it to a reading.
Backups and mirror files made earlier keep the old text; the dialog says so.

## An anonymous reader

Appendix A's reader is `self` or `entity` and its schema forbids anything else. Setting a purged reader to `self`
would falsely record the owner as the reader, and the entity cannot stay (it is gone). The domain `Reader`
therefore gains the same `{ type: 'anonymous', label }` the querent has. It is written only by a purge, but PATCH
accepts it so an edited reading keeps validating. The mirror front matter carries it as is, which makes
`reading.v1.json` stricter than our own files for that one value: a validator that follows Appendix A to the
letter rejects such a file loudly instead of misreading the reader as the owner. The parity test lists the
difference. If the owner wants strict conformance, Appendix A needs `anonymous` and `label` on `reader` (two
lines in SPEC); that is the owner's file and is not changed here.

## "In exports" for people who are not clients

Decision 9 is implemented with the existing mechanism: the entity's `consent.redaction_min` is the floor, so the
effective profile stays max(destination default, the export's own choice, every entity's floor). A non-client
without a record has floor `none`. The entity form and page show it as "In exports": real name (`none`), pseudonym,
remove (`strip`), and write a new consent record when it changes (keeping the person's `llm_export` answer). No
new column, so the normative entity schema and the mirror stay as they are. A recorded `none` on an entry that
later becomes a client is raised to `pseudonymize` in the gate (`gateOf`); the consent route still refuses `none`
for a client. Settings gain `default_entity_redaction` (default `none`), which only pre-selects the form for new
people. The export dialog's reason line names the entry's own choice as well as its consent.

## Redaction hardening (follow-up to D5)

`stripEmails` and `stripPhones` match on the folded view of the text (NFKC, invisible characters removed) and
replace only the matched slices of the original, so full-width digits and `＠`, or a zero-width character inside a
number, no longer leak. Existing bundle snapshots are unchanged, so `BUNDLE_RENDERER_VERSION` stays. `nameReplacer`
gained a `mentions` mode (`@` after a boundary, acronym aliases not case-sensitive) and `null` replacements that
only guard a longer name.
