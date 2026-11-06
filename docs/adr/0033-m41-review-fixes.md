# ADR-0033: M4.1 independent review: one-click permission changes, the name matcher cache, blank app names

Status: accepted, 2026-11-04 (M4.1 independent reviewer; findings J1 to J3 and J6 in `docs/security-review.md`, "M4.1 independent
review"). Amends [ADR-0030](0030-step-up-permissions.md) (decision 5) and [ADR-0031](0031-redact-unlinked-names-in-owner-exports.md)
(the cost paragraph).

## Decisions

1. **A one-click permission change names only the permission it changes (J1).** `PATCH /api/connected-apps/:id` keeps `scopes`
   (the whole list, for a form the owner has just reviewed) and gains `add_scopes` and `remove_scopes`. The server applies them to
   the scopes the app holds *when the request arrives*, inside the transaction that also widens or narrows its tokens. The
   Permissions screen now sends these for its Allow and Take away buttons. Before, each click restated every permission the
   screen showed, so a tab that had gone stale silently brought back a permission the owner had taken away in another tab (or
   dropped one they had just allowed). The two lists must not name the same scope, cannot be combined with `scopes`, and cannot
   remove the last permission (`422`, as for `scopes`). `scopes` itself is unchanged: the edit dialog and the consent screen still
   send the list the owner saw and ticked.
2. **The relevance filter has a cheap pre-check (J2).** `llm/relevant.ts` built the redactor's full pattern (Unicode-property
   lookarounds, about 0.5 ms per spelling) for every stranger and ran it over the whole bundle text, on every export, preview
   and MCP bundle: 3.3 ms per person, so 3 s for a thousand people and about 33 s for ten thousand, each time (ADR-0031's
   "repeats are a few milliseconds" was not true: only the compiled big pattern is reused, and it is not what costs). A cache of
   the per-person matchers was tried and dropped on measurement: each kept about 100 KB of compiled code once it had run over
   a bundle-sized text, and 2500 of them ran the process out of memory. Instead `termBody` (core, additive) gives a spelling as
   the redactor normalises it, without the boundary parts. One case-insensitive literal alternation per 64 people, run once on
   the folded text, rules whole groups out; a person whose own spellings occur gets the redactor's matcher, exactly as before.
   A match of the real pattern always contains a match of the bare spelling, so nobody the matcher would have found is dropped
   (`relevant-prefilter.test.ts`: 400 seeded rounds of tricky spellings against testing everyone). 3000 people: 345 ms per
   export (was 9.6 s); 10 000: 1.1 s (was about 33 s); memory flat.
3. **App names lose the letters that draw nothing (J3).** `cleanName` removed zero-width and bidi characters but not the Hangul
   fillers, the braille blank, variation selectors, the combining grapheme joiner or the other format characters, so an app could
   be called a blank. It now strips every `Cf` character and those; a name that is empty afterwards is "Unnamed app".
4. **The stdio bridge explains a 404 (J6).** Every local client that worked before M4.1 now meets MCP switched off; "HTTP 404" told
   nobody why.

## Not changed, on purpose

- A denied or muted permission request can still be allowed later by the owner (handoff, deliberate).
- The permission dialog and the consent screen pre-tick whatever the app asked for, including `high` risk scopes, as in M4. See
  the owner questions in the review.
