# Web status, M8.1b "Guides in the web"

Decision record: [ADR-0081](../adr/0081-guides-in-the-web.md). Plan: `docs/ideas/m8-beginner-mode.md` (3.2, 3.4, 4.1, 7). Builds on M8.0 ([ADR-0078](../adr/0078-beginner-mode-switch-and-hint.md))
and M8.1a ([ADR-0079](../adr/0079-guide-pack-kind.md), `docs/handoffs/m81-core-server-status.md`). Built 2026-11-08. SPEC.md, README.md, `schemas/`, core and server were not touched.
M8 as a whole is NOT done: this finishes the M8.1 row (M8.3 to M8.6 remain, M8.2 is built).

## What I built

- **Store and resolver tier.** `apps/web/src/lib/help/guides.svelte.ts` keeps the guide list (`GET /api/guides`, which namespace belongs to which scope) and one merged view per scope and language
  (`GET /api/guides/scopes/:scope?locale=`), both loaded the first time something asks, shared between concurrent callers, kept for the session, never remembered when they fail. `invalidate()` after a
  choice or an import keeps what is drawn until the fresh answer arrives. `resolve.ts`: `guideTermTier` in front of `appTermTier`; `ResolvedTerm` has an optional `glossary` link target.
- **`Hint.svelte`:** the loading effect also calls `guides.ensure(term, locale)` (mode on only); a guide term shows "Glossary" in the popover and the footer "From the guide: {name}. Explains a term, not a
  reading of your cards."; props unchanged. A failed guide request leaves the catalog tier (app terms) untouched.
- **Settings > Packs > Guides:** `settings/GuidePacks.svelte` (the section; with the mode off it waits for a "Show guides" press) and `settings/GuideChoice.svelte` (per scope: name, pack id, version, built-in
  or imported, counts, languages, licence, "N reviewed / M draft" as a badge with icon, "Explains this tradition"; "Use this guide" / "Use the built-in guide" which clears the choice; one sample (i)).
  `Packs.svelte`: the Installed list now has a Guides group, and an import invalidates the store. Import itself needed no change.
- **Glossary:** `routes/library/glossary/+page.svelte` + `+page.ts`; a link from the Library page.
- **Catalogs:** new lazy area `guides` (en, zh-CN, generated zh-TW, kept out of the zh-TW locale glob like `help`); eager `settings.packs.guides.*` and `browse.library.glossary*` (en, zh-CN, zh-TW).
  `i18n:zh-tw --check` is green.
- **Service worker:** unchanged. `API_CACHE` is not an allow-list (every authenticated `GET /api/*` but feeds and attachments), so the guide routes are cached for offline reading already.

## Tests (all green on 2026-11-08)

- Web unit (vitest, jsdom), 4 new files and 1 fixtures file: `help/guides.svelte.test.ts` 11 (tier order chosen > built-in > catalog > nothing, per-scope lazy loading, one request for Hints that mount
  together, invalidation, in-flight answer after invalidation, a failed request, `lang`), `help/Hint.guides.svelte.test.ts` 7 (mode off asks for nothing, words + footer + Glossary link, scope-only
  requests, app terms survive a guide outage, follows a change of guide, `lang`, axe open), `settings/GuidePacks.svelte.test.ts` 11 (gate with the mode off, rows and badges, choose, "Use the built-in
  guide", keyboard, a server finding, empty, failed list with retry, refresh after an install, axe en and zh-CN), `help/Glossary.svelte.test.ts` 12 (grouping and file order, filter by alias, no match and
  Clear, deep link focus, a filter that hides the target, unknown hash, `lang`, empty, no terms, error and retry, skeleton, axe en and zh-CN). Shared: `test/fixtures-guides.ts`.
- Browser (Playwright, Chromium, real server): `e2e/tests/m81-guides.spec.ts`, 12 tests, ran three times in a row (`--repeat-each=3`, 36 passed): the fixture guide imported through the Settings UI, its (i) with
  footer and Glossary link that lands on the focused entry; swapping the active guide through the UI changes the (i), the saved setting and the Glossary, and back; the mode off: no `/api/guides` request on 11
  routes (the chooser waits for "Show guides"), the Glossary still works and is linked from the Library; empty Glossary; keyboard-only chooser and filter (type, clear, deep link, "See also");
  zh-TW converted text carries `lang="zh-Hant"`, zh-CN reads; axe on Settings > Packs > Guides (with the (i) open) and on the Glossary (also with no match) in light, dark, 390 px and zh-CN, plus the empty
  Glossary; the Glossary opens with the network off after one online visit (service worker). The m80 toggle-off sweep now also visits Settings > Packs and fails on any `/api/guides` request or any fetch of
  the `guides` catalog chunks. `m80-beginner-hint.spec.ts` (16), `m82-app-help.spec.ts` and `m82-app-help-mcp.spec.ts` (8) pass unchanged otherwise.
- Whole repo, 2026-11-08, after everything above: `corepack pnpm check` green (schemas, guard, portability, Biome on everything, `i18n:zh-tw --check`, the typecheck of every package, vitest: 302 files and
  5288 tests passed, 4 skipped); the full browser suite `corepack pnpm e2e` (Chromium): 306 passed, 23 skipped (the existing fixme and skipped tests), none failed.

## What I did not do, or could not check

- **No screen reader** (VoiceOver, NVDA, TalkBack): the popover's new link, the chooser's toast and the Glossary's live count ("3 terms shown", `role=status`) are UNVERIFIED by ear. axe cannot judge them.
- Only Chromium was run (not `E2E_WEBKIT=1`, not Firefox). The offline test is Chromium-only (marked fixme for WebKit like the existing one, E2E-010). Not tried on a real phone.
- There is no built-in guide, so everything was exercised with the M8.1a fixture. A guide with hundreds of terms (the Glossary renders all entries at once, no virtualisation) was not measured.
- Not built (as briefed): the `Background` component and its section, `data-term` on the chart SVGs (M8.4), guide content, a boot installer for built-in guides.
- I looked at the page in screenshots (900 px and 390 px, light) myself; the owner has not.

## Decisions the orchestrator (or the owner) must make

1. **The chooser with Beginner mode off.** The brief says zero guide requests off the Glossary page; Settings > Packs is an ordinary route. I made the section wait ("Nothing is loaded here until you ask",
   a **Show guides** button; with the mode on it loads at once). The alternative (the chooser only exists with the mode on) is simpler but leaves a person who imported a guide unable to choose it for
   the Glossary. Say if the owner prefers it.
2. **`GuideSummary` has no `publisher`.** The brief asks for "name, publisher, version"; the API view does not carry the manifest's `publisher`, so the row shows the pack id (which has the publisher as its
   prefix, `kwongtn/x`) and the version. Core was not extended; a `publisher` field on `GuideSummary` would be a small M8.1a follow-up.
3. **`ReviewBadge` was not reused.** It is the annotations' fixed "Needs review" badge; a guide's draft status is another thing and needs "Draft, not yet reviewed" and "Reviewed by {name}". Plain `Badge`
   with an icon carries both, in words.
4. **One sample (i) in the chooser** ("Try one: Arcana (i)": the first term, in file order, of the first scope that has any) is the only place a guide term is drawn until M8.3, and it is what the e2e
   uses. Remove it when real placements exist, or if the owner does not want a sample there.
5. **zh-CN wording** is mine (术语表, 指南, 草稿，尚未审核, 审核人): it belongs in `docs/WORDING-REVIEW.md` when the owner next reads it (not edited: an owner document). zh-TW is generated.
6. **Release gate for the plan's open item** (from M8.0, unchanged): a real VoiceOver, NVDA and TalkBack pass and a look in WebKit and Firefox before M8 is called done.

## Files to review

`apps/web/src/lib/help/{guides.svelte.ts,resolve.ts,Hint.svelte,scopes.ts}`; `apps/web/src/lib/settings/{GuidePacks,GuideChoice}.svelte`, `Packs.svelte`; `apps/web/src/routes/library/glossary/*`,
`routes/library/+page.svelte`; `apps/web/src/lib/i18n/{catalogs.ts,en/guides.ts,zh-CN/guides.ts}` and the `settings.packs.guides.*` keys; `e2e/tests/m81-guides.spec.ts`;
`docs/adr/0081-guides-in-the-web.md`; the M8 row of `docs/IMPLEMENTATION.md`; item 36 of `docs/TRYING-IT-OUT.md`.
