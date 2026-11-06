# ADR-0034: Name redaction is case-insensitive; only short capital aliases are exact

Status: accepted, 2026-11-04 (owner decision 20; finding J4 in `docs/security-review.md`, "M4.1 independent review"). Amends
[ADR-0006](0006-llm-core.md) ("Acronym aliases" under Deviations from SPEC). Code: `packages/core/src/redaction/names.ts`
(`NameTerm.alias`, `isCaseSensitiveTerm`, `nameReplacer`), `redactor.ts`, `apps/server/src/llm/relevant.ts`,
`apps/server/src/entities/scrub.ts`.

## Problem

ADR-0006 made "acronym aliases" (all capitals, 2+ letters, such as `AT`) match case-sensitively, because SPEC §10.5's
case-insensitive matching would turn every "at" into "Person A". The rule looked only at the letters of a term, so it also caught
a person's primary name and any long or multi-word alias written in capitals:

- an entity named `ANNA` turned `Anna met ANNA and anna` into `Anna met X and anna`;
- `JOHN SMITH` did not redact `John Smith`;
- with entities `ANNA` and `Anna`, the duplicate check (keyed on lower case) kept one of them, so `Anna` was not redacted at all.

A name that is not redacted is a privacy leak, and it failed open. Since ADR-0031 every stranger's name is matched in the owner's
own exports too, so it mattered more.

## Decision

Redaction is case-insensitive. The only case-sensitive terms are **aliases of two or three capital letters in one word**
(`AT`, `JT`, `AB`).

1. `NameTerm` gains an optional `alias?: boolean`. A term is case-sensitive only when `alias === true` and its text, after the
   usual folding (NFKC, invisible characters removed, whitespace squashed), is 2 or 3 `\p{Lu}` letters. `isAcronym` is replaced by
   `isCaseSensitiveTerm(term)`, which says exactly that. A term without the flag is always case-insensitive, so a caller that
   forgets it errs on the safe side.
2. A person's primary name is never case-sensitive, whatever its length or case (`BOB`, `TOM`, `ANNA`, `JOHN SMITH`). An alias of
   four or more capitals (`ANNA`) or of several words (`A B`, `JOHN SMITH`) is case-insensitive as well. Over-redacting is the safe
   failure; under-redacting is not.
3. The duplicate check keys a case-sensitive term on its exact text and any other term on its lower-case text. Alias `AT` and
   alias `At` (which is case-insensitive) therefore both stay, and so do alias `AT` and name `at`; entities `ANNA` and `Anna` are
   one term and both spellings are redacted.
4. The single regex is case-insensitive, so a case-sensitive term also hits other spellings and is rejected after the match.
   Case-sensitive terms are therefore sorted after all the others: a rejection can then never hide a term that applies at the same
   place (alias `AT` listed before name `At` must not stop `at` from being redacted).
5. Callers pass `alias: true` for the entries of `aliases` and for nothing else, never for an entity's `name`, its pseudonym or a
   kept replacement: `createRedactor` (`redactor.ts`), the unlinked-names relevance filter (`llm/relevant.ts`) and the purge scrub
   (`entities/scrub.ts`). Mentions mode (`@Name`) is unchanged: it was and stays case-insensitive for every term. The guards of
   the purge scrub (other people's names, `replacement: null`) carry no flag, so they protect in any case.
6. `termBody`, the pre-check of the relevance filter (ADR-0033), is unchanged. Its contract, "a match of the term's real pattern
   always contains a match of this body in the folded text", holds because the filter looks for the body with the `i` flag and a
   case-sensitive match is a subset of a case-insensitive one.
7. The alias hint in the entity form (`AliasInput`, `entities.alias.suggestCaps`) now says "two or three capital letters" and only
   shows for such initials.

## Consequences

- Names stored in capitals are redacted in every spelling, in MCP, owner exports, previews and the purge scrub.
- The owner can still keep `AT` from swallowing "at": record initials as an alias. Four-letter initials (`MJWS`) and every
  multi-word alias now also match "mjws" and "m j w s", which is the point.
- A short capital alias can still be wrong in the other direction (`AT` redacts a capitalised `AT` that means something else);
  that is the same trade-off as before and over-redacts.
- Idempotence is unchanged (kept replacements still protect themselves), and no stored data changes: bundle snapshots made before
  this change are not touched, `BUNDLE_RENDERER_VERSION` stays.

## Tests

`packages/core/src/redaction/names.test.ts` ("J4: case-insensitive names, case-sensitive short aliases"),
`redaction.test.ts` ("is case-sensitive only for an alias of two or three capitals"), `apps/server/src/llm/unlinked-names.test.ts`
("a name recorded in capitals": owner export and MCP bundle), `apps/server/src/entities/scrub.test.ts`, the seeded
`relevant-prefilter.test.ts`, and the entity form test for the hint.
