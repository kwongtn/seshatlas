# ADR-0043: A personal annotation layer

Status: accepted, 2026-11-05. The owner asked: "add a note/annotation system if there isn't any, such that the deck owner can develop
their own." Read it as: the owner, and anyone who imports a deck, must be able to put their own wording, notes and review flags on
ANY piece of pack content without editing the pack (P9: layers, never edits).

## What already existed (audit)

SPEC §6.4 overlays (Appendix A, normative, owned by the owner) patch, per card: `keywords`, `text`, `by_orientation`, `notes`,
`correspondences`, and `position_meanings` per spread position. The personal overlay is one document per deck, edited on the card
page (`OverlayEditor`), stored in `pack_overlays` and applied last by `resolveMeaning` (`packages/core/src/meanings/resolve.ts`,
inputs built in `apps/server/src/packs/meaning.ts`). It reaches the card page, bundles (`deck_meanings` toggle, "Personal note"
lines) and MCP `get_card`.

Missing: any way to change a **name** (card, deck, spread, position label, hexagram, trigram, method), any note or flag on things
that are not a card's meaning (spreads, positions, hexagrams, decks), and any **review state**, so there was nowhere to track
"this zh-CN wording needs a second look" (`docs/WORDING-REVIEW.md`).

## Decision

1. **A database layer, not a schema change.** Table `user_annotations` (migration 0009), per user, soft-deleted:
   `kind` (`card`, `deck`, `spread`, `position`, `hexagram`, `trigram`, `method`), `pack_id`, `ref` (card key, position key,
   King Wen number, trigram key, or `-` for the pack itself), `locale` (null = every language), `name` (max 200), `note` (max 4000),
   `review` (`none`, `needs_review`, `approved`), `review_note` (max 500). One row per (user, kind, pack_id, ref, locale); a partial
   unique index covers the null locale, since NULLs are distinct in SQLite. Appendix A is not touched: adding `name` to the overlay
   schema would be a SPEC change the owner has not made, and the overlay is a *pack* format (installable, shareable, versioned) while
   this is the person's private marginalia, which must never ride along when they share a pack.
2. **Precedence stays pack < overlay < personal annotation.** A personal `name` for a locale replaces the pack's name for that locale
   only; the content-locale chain is unchanged (so an `en` reader still sees the pack's English). One pure function does it
   (`PersonalNames.apply`, `packages/core/src/annotations/names.ts`) and every place that resolves a name takes the index as an
   optional last argument: the catalog views (`apps/server/src/packs/views.ts`), reading views, search (card hits and the FTS
   `cards` text, re-indexed when a wording is saved, deleted or restored), the bundle (cards, positions, spread, deck, related
   readings, hexagram tables) and MCP (`get_card`, plus the pack tools through the same handlers). The index for hexagram and
   trigram names is laid over `methodDataFor`, so adapter facts, search text and bundles agree; `GET /api/methods/:ref/data` puts a
   digest of the wording in its ETag so a 304 never hides it.
3. **Privacy.** `note` and `review_note` are only ever returned by `/api/annotations` and written to the mirror. They are in no
   bundle, no MCP output, no reading export and no log; the audit entry holds the kind, the review state and two booleans, never
   text. The existing bundle toggle `deck_meanings` already carries *overlay* notes (default on, labelled "Personal note"); that is
   a different object the owner wrote *as meaning*, so it keeps working as before. Annotation notes get no toggle at all: default
   OFF is the only state until the owner asks for more. A personal **name** does go out (it is what the pack's name would have been),
   and because the owner typed it, the bundle redacts it like record text (`own_wording`, `bundle/own-wording.ts`): "Mom" as the name
   of The Empress becomes the pseudonym when "Mom" is a person in the profile. Pack text is not run through the redactor (it is never
   personal, and a card called "The Sun" must not change for a person called Sun).
4. **Mirror.** `settings.yaml` gains `personal_annotations` (omitted while empty, so older mirrors and byte-identical round trips are
   unaffected), deleted rows included so an undo survives a restore. Import validates every row with the same Zod schema as the API
   (limits, `ref` valid for its `kind`), at most 20,000 rows, and refuses duplicate ids or targets.
5. **UI.** An inline panel ("Edit wording, add a note or flag for review") on the card page and the Library deck, spread and method
   pages (hexagram and trigram rows included), a calm "Needs review" badge (text plus icon), and **Library > Items I flagged for
   review** (filter by pack and language, mark approved). Delete is soft with an Undo toast. Strings are the lazy area `annotations`
   (en, zh-CN; zh-TW is generated).

## Consequences

- Deleting a pack keeps its annotations (they are keyed by id, not version) and they apply again when it is reinstalled; the review
  list shows them without a label.
- `PUT /api/annotations` only accepts targets that exist in an installed pack; the mirror import accepts any (a restore may precede
  the pack install).
- Hexagram wording is per method **pack id**: wording written against the built-in `iching` does not follow to a second I Ching pack
  (ADR-0045). Intentional: another pack's names are another author's words.
- `apps/server/src/mcp/review-j.test.ts` (migration 0006 on a populated database) hand-undoes every migration after 0005; each new
  migration needs its undo line there.

## What the owner may add to the SPEC later

- An optional `name` (and `description`) per card/position in overlay Appendix A, if renames should be *shareable* with a pack.
  The annotation layer would stay private either way; an "export my wording as an overlay" action is the bridge.
- A `Personal annotation` object in §5 (data model), the `annotations:read/write` scopes if a connected app should ever read or
  write them (none do today), and a toggle in the bundle options for sending annotation notes (default OFF).
- Annotations on interface terms (`ui-term`) were left out on purpose: the UI strings are the app's voice, reviewed in
  `docs/WORDING-REVIEW.md`.
