# ADR-0082: Built-in guides, and the first one: the tarot glossary (M8.3 pilot)

Status: accepted, 2026-11-08. A pilot slice of step M8.3 of `docs/ideas/m8-beginner-mode.md` (sections 5, 5.1, 5.2 and 6): the infrastructure that ships a guide with the app, and one complete guide so
that the owner can judge the quality and the habits before the other traditions are written. Builds on [ADR-0079](0079-guide-pack-kind.md) (the guide kind; decision 10 there said the built-in guides
would need a folder and a boot installer) and [ADR-0081](0081-guides-in-the-web.md) (the web tier that reads them). SPEC.md, README.md and `schemas/` were not touched.

## Decisions

1. **Where built-in guides live.** `packages/packs/guides/<id>/` with the layout of any guide pack (`guide.yaml`, `terms/<locale>.yaml`, `background/<locale>.yaml`) plus a required `ATTRIBUTION.md`. The package
   exports `guidesDir` beside `decksDir`, `spreadsDir`, `methodsDir` and `promptsDir`. A `README.md` in the folder keeps it in git and points to the rules.
2. **How they install.** `BUILTIN_ROOTS` in `apps/server/src/packs/builtin.ts` gains `guidesDir`, **last**: a guide's `targets` only warn when the deck is missing (ADR-0079), but decks first is the order
   that makes the install-time target checks meaningful. The installer is the one for every built-in (`installPackFiles(..., { source: 'builtin' })`): the same idempotence (a second boot with the same
   content installs nothing), the same upgrade (a changed guide with a new `version` is added beside the old one, which stays), the same rule that a pack the person replaced on purpose is kept. A built-in guide
   is `builtin: true` in `GET /api/guides` and in the scope view without any further code (ADR-0079 already derived the flag from the row's `source`).
3. **The read-only image.** The server build copies `guides` into `dist/` with the other four folders (`apps/server/scripts/build.mjs`). A folder the build does not copy makes the server crash at boot
   (it happened for `methods/`); `build-copies-packs.test.ts` now lists `guidesDir` too, and `scripts/docker-guide-smoke.mjs` proves it in the real image (read-only root, capabilities dropped): it signs in
   and reads `GET /api/guides` and the `tarot` scope view. Run it once whenever a new kind of built-in asset is added.
4. **The validation gate** is `packages/packs/guides.test.ts`, a repository test over every folder in `guides/`: zero errors and zero warnings (the P2 lint included) both with no context (what
   `seshatctl pack validate` sees) and against the installed built-in decks (the install-time checks); the folder name is the guide id and the publisher is `builtin`; an `ATTRIBUTION.md` exists; every term and
   entry has a `review` (status draft or reviewed, drafted_by, a date, and `checked_by` when reviewed) and at least one source; every locale of the guide has the same term ids. It also fails when two built-in
   guides serve one scope.
5. **One built-in guide per scope.** The scope-merge chain of ADR-0079 names "the built-in guide of the scope" (`defaultGuide` takes one), so a second built-in guide for `tarot` would never answer. The backgrounds of
   M8.5 and M8.6 go into the same guide as `background/<locale>.yaml`. A person's own guides are unlimited, and the chosen one answers first.
6. **The first guide: `tarot-glossary` 1.0.0.** Scope `tarot`, locales `en` and `zh-CN` (`zh-TW` is converted for display, so there is no file), licence CC0-1.0, `targets` the `rws-1909` deck (the terms are the
   tradition's, the target says which built-in deck the wording was checked against). Terms only: 31, with no background entries yet (tranche 1 is a later slice). Every term and entry is a draft by an
   agent until the owner signs it off. The term ids are in the `tarot` namespace; `tarot:arcana`, `tarot:major-arcana` and `tarot:minor-arcana` keep the ids of the SPEC and fixture examples.
7. **The drafting rules as applied** (plan 5.1 and 5.2; the per-term self-check is in `docs/handoffs/m83-pilot-status.md`):
   - A term says what a word is in the way the tradition uses it. It gives the literal name of a suit or rank and the structure of the pack, never what a card, suit or rank means, and never the traditional
     subject matter of a suit or court rank. Where Waite attaches hair colouring to the suits for choosing a significator, the entry reports only that the choice differs between his methods and does not copy the
     table (that table is interpretation).
   - Every sentence rests on a source the drafter opened on the date it records (`accessed`). A sentence without one was deleted, and a term that could not be sourced was dropped (see the status file).
   - Where authors differ the entry says so and names them (the Fool's place, the pairing of suits with playing-card suits, the choice of the significator, the court-card names, the Hebrew-letter attribution), and gives
     no verdict; the sources that report the difference carry `reports_dispute`.
   - Wording is the author's. Dictionary and website facts are restated; the only quotations are a few words of Waite (public domain, `quote_license: public-domain`), kept in `sources[].quote`.
   - Primary and scholarly sources first: Waite's *Pictorial Key* (read on English Wikisource and compared with the sacred-texts.com text), Pagat.com (John McLeod, co-author of the standard history of the
     tarot games). Dictionary.com is used for word meanings and derivations. Tarot Heritage and one practitioner's newsletter are secondary or practitioner sources and are attributed in the text as such.
     Encyclopaedias are pointers only; the Chinese Wikipedia articles are used for the Chinese wording of terms and carry no fact on their own.
   - The Chinese text was written from the same facts and from Chinese usage (the app's own interface words, the deck pack's Chinese card names, the Chinese Wikipedia titles and alternative names), not translated
     sentence by sentence. Every Chinese rendering that is not settled is listed in `docs/WORDING-REVIEW.md`.

## Consequences

- A built-in guide of the scope `tarot` now exists in every server, so `GET /api/guides` is no longer empty at first boot and the tarot scope view has an answer without any import. Tests that assumed no built-in guide
  were adapted (`apps/server/src/guides/guides.test.ts`: the list of guides, the default, the mirror's file list). The Playwright specs of M8.1b were written before a built-in guide existed; see the status file for
  what a run showed.
- A `<Hint term="tarot:...">` placed anywhere now resolves from this guide with Beginner mode on, so the placements of M8.3 (wizard, library, method panels) can start.
- The ids and the term texts are drafts. A built-in whose content changes under the same `version` replaces the installed copy at the next boot (the installer does this for every built-in; tested in
  `builtin-guides.test.ts`), and a new `version` is added beside the old one. So the wording may be corrected freely before release; bump the version when a change must not silently alter what a person has already seen.
- The bundle size grows by the YAML (about 150 KB for both languages with sources). Guide text is reference content and never enters a bundle, export or MCP response (P7, ADR-0079); this slice added no such path.

## Not done

Background entries (M8.5), the other traditions (runes, Lenormand, playing cards, I Ching, spreads, 紫微, 八字, Western), the second-pass independent check of the citations (`checked_by`), the owner's sign-off, a
zh-TW file, and any placement of a hint (M8.3 proper). Not verified: the web client's reading of the 31 terms in a browser (the existing M8.1b unit tests use fixtures; nothing here ran in a browser).
