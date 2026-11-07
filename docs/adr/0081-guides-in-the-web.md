# ADR-0081: Guides in the web: the resolver tier, Settings > Packs > Guides and the Glossary page (M8.1b)

Status: accepted, 2026-11-08. Second half of step M8.1 of `docs/ideas/m8-beginner-mode.md` (sections 3.2, 3.4, 4.1, 7). The pack kind, the validator and the read API are
[ADR-0079](0079-guide-pack-kind.md) (M8.1a); the switch, the `<Hint>` and the resolver seam are [ADR-0078](0078-beginner-mode-switch-and-hint.md); the chooser follows the pattern of
[ADR-0045](0045-pluggable-method-packs.md). SPEC.md, README.md, `schemas/`, core and server were not touched (nothing in them was wrong).

## What shipped

- **A store** (`apps/web/src/lib/help/guides.svelte.ts`) and **one resolver tier** (`guideTermTier` in `resolve.ts`, in front of `appTermTier`). `<Hint>` keeps its props; its loading effect also asks the store for the
  guide of its term, and a guide term gets a "Glossary" link in the popover (`ResolvedTerm.glossary`).
- **Settings > Packs > Guides** (`settings/GuidePacks.svelte`, `GuideChoice.svelte`): per scope, the installed guides, the choice, "Use the built-in guide". Imports go through the existing Packs import (it handled `kind: guide`
  already; the Installed list gained a Guides group).
- **The Glossary page** `/library/glossary` (a link on the Library page), a new lazy catalog area `guides`, and the strings of the chooser (eager, in `settings`).

## Decisions

1. **The server's merged view is the chain; the web does not merge.** A term is read from `GET /api/guides/scopes/:scope?locale=` (ADR-0079 decision 2: the person's chosen guide, then the built-in one, per term
   id), so `termTiers` is `[guideTermTier, appTermTier]` and the tests of "chosen > built-in > catalog > nothing" simulate the server's answer by its `from`. The scope of a term id is the scope of the enabled guide that
   lists its namespace (`GuideSummary.namespaces` in `GET /api/guides`; the built-in guide's scope wins when two list it, as at read time). That list is the only table needed, so a custom-scope guide works with no web change.
2. **Lazy, per scope, kept for the session, revalidated by the browser.** The first `<Hint>` of a person whose mode is on asks for the list (once), then for the view of its term's scope and language (once per scope). Hints
   that mount together share one request; a failed request is not remembered, so the next ask retries, and meanwhile the catalog tier still answers (`app:` terms never wait for a guide; an `app:` id costs the list only, unless a guide
   lists the namespace `app`, which SPEC 6.10 allows). The answers carry an ETag and `Cache-Control: private, no-cache` (ADR-0079 decision 9), so the browser's own cache sends `If-None-Match` and a 304 is cheap: the app adds no
   `If-None-Match` of its own and no `max-age`. A choice or an import calls `invalidate()`: what is drawn stays until the fresh answer replaces it (no flicker, no popover closing under the reader), and mounted Hints ask again.
3. **No guide request with the mode off, except the Glossary page.** Three callers ask by name: a mounted Hint (mode on), the Glossary route, and the chooser. The chooser needs a rule of its own, because Settings > Packs is an
   ordinary route that a person with the mode off can open: with the mode **on** it loads at once; with it **off** the section says "Nothing is loaded here until you ask" and a **Show guides** button (a person's own
   press) loads it. The alternative, hiding the chooser until the mode is on, would give a person who imported a guide no way to choose it for the Glossary. **This is the one reading of "zero guide requests" that needs the owner's
   nod** (open question 1). The Library link, the Settings strings and the Packs "Installed" list (the existing `GET /api/packs`) make no guide request. The m80 toggle-off sweep now also visits Settings > Packs and fails on any `/api/guides`
   request and on any fetch of the `guides` catalog chunks.
4. **The popover's footer reads "From the guide: {name}. Explains a term, not a reading of your cards."** `help.from.guide` is "the guide: {name}" and feeds the existing "From {from}." line, so the component
   changed only by a link. `lang` follows the API: a Simplified text converted for a Traditional reader is `zh-Hant` (the API still says `zh-CN`, ADR-0079), a text whose `from.locale` differs from the interface says so, otherwise none.
5. **The chooser.** Rows show name, the pack id (which carries the publisher: `GuideSummary` has no separate publisher field, and core was not extended), version, the "Built in"/"Imported" mark, term and background counts, languages,
   licence and "N reviewed / M draft" as a badge with an icon and the words (never colour alone), and "Explains this tradition" on the guide that answers. The built-in guide's button is "Use the built-in guide" and **clears** the
   choice (it is the default, so nothing is pinned; this also keeps a later built-in update flowing); another guide's button saves `guide_packs.active[scope]` (an id, ADR-0079 decision 8) with a toast and puts focus on its row, like
   method packs. The plan's `ReviewBadge` was **not** reused: its text is the fixed "Needs review" of the annotation flags, a different thing; the plain `Badge` carries the plan's "Draft, not yet reviewed" wording.
6. **One real (i) in the chooser.** The production build has no other host for a guide term until M8.3 places them, and a test needs one. The section shows "Try one: {term} (i)" with the first term of the first scope that has
   any, in the file's order (nothing is picked or rotated: P1). One, not one per scope, so Settings > Packs stays inside the density budget of ADR-0080 when ten built-in guides exist. It follows the choice: swap the guide and the
   term's words change.
7. **The Glossary** lists the merged terms of every scope (so it shows what the (i) shows), one `<section>` with an `h2` per scope, one `<article id="tarot:arcana" tabindex="-1">` per term in the guide's own order (no sorting: P1).
   Each entry: the term and its draft/reviewed badge (words and icon), other names, `short`, `body` through `HintMarkdown` (the same subset renderer; no `{@html}`), "See also" links to entries on the page, sources (https links only,
   `rel="noopener noreferrer"`), and the same footer. The filter is a labelled `type=search` field over term, aliases, short and body, case-insensitive, with a polite count ("3 terms shown"); "no match" has a Clear button. A deep
   link `#tarot:arcana` scrolls to the entry and focuses it once the data is here, also when it comes from a link inside the page and also when a filter hides it (the filter is cleared first). It reads the guides on every visit
   (`invalidate()` on mount) and again when the language changes. Nothing on it is account data. States: loading (the skeleton's status), error (retry), none installed (what a guide is, and a link to Settings > Packs), no match.
8. **Offline.** `API_CACHE` in the service worker is not an allow-list: every authenticated `GET /api/*` except feeds and attachments is network-first with a copy kept, so the guide routes were already covered and the worker
   is unchanged. The Glossary needs the list and one view per scope, all read when the page was last opened online; the e2e (Chromium) opens it offline after one online visit and finds the entries. Only what was read is there, and only
   in the language it was read in. Not verified in WebKit or Firefox.
9. **Catalogs.** A new lazy area `guides` (en, zh-CN, generated zh-TW; the zh-TW file is kept out of the locale glob like `help`, so a Traditional reader with the mode off fetches nothing) holds the Glossary and the guide line of the
   popover; it is fetched together with the first scope view, or by the route. The chooser's words are eager (`settings.packs.guides.*`) because the Packs page can be open with the mode off; so are the two Library link strings.
10. **Rules.** P1: no random, rotated or ranked term anywhere. P2: guide text is shown as written with its guide named, and the chooser, the Glossary and the popover say it explains words, not cards. P7: nothing is sent; guide text
    enters no bundle, export or MCP response (the `guides` store is web-only). P10: there is still no write path for guide text; the only write here is the person's `guide_packs.active`.

## Consequences and what is not here

- Every Hint of a mode-on person now makes one `GET /api/guides` per session (and one view per scope that has a mounted term). With no guide installed that is a single small request.
- A **Background** component, `data-term` on the chart SVGs (M8.4), built-in guides and their boot installer, and tradition terms on screens (M8.3) are not here.
- The sample (i) in the chooser is a test host and a preview of the words; M8.3 may remove it once real placements exist.
- Not verified: no screen reader (VoiceOver, NVDA, TalkBack) was available, so how the popover's link and the Glossary's live count are announced is unverified; only Chromium was run.
