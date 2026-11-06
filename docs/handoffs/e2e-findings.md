# E2E findings (e2e/)

Kept by the E2E / QA agent. Found by driving the built app (production mode, served by the server) with
Playwright at 1280 and 390 px, in English and Chinese, light and dark, and by the suite in `e2e/`.
Severity: blocker / major / minor / polish. "Fixed" means fixed in `apps/web` with a test; everything
else needs its owner.

## Open (needs another owner)

Nothing open.

## Fixed in the test harness

### E2E-017 (minor, fixed): WebKit "Refused to apply a stylesheet" was Playwright's failure screenshot, not the app

- **Symptom:** under `E2E_WEBKIT=1` a failing test also reported two "Refused to apply a stylesheet because its hash,
  its nonce, or 'unsafe-inline' does not appear in the style-src directive", with no hash and no
  `securitypolicyviolation` event, in flows that differed from run to run (a reading with a photo, the spread page, the
  settings page).
- **Cause:** when a test fails, Playwright takes its failure screenshot by injecting a stylesheet (it hides the caret)
  and WebKit applies the page's CSP to it. A trivial failing test (`expect(1).toBe(2)` on any page) gives exactly those
  two messages; `--screenshot=off` gives none. The app injects no inline style: the whole WebKit project passes with
  no tolerance, and a `<style>` element added by a passing test still fails the console guard. Svelte `style:`
  directives and CSS custom properties set from script go through the CSSOM, which CSP does not block, in both engines.
- **Fix:** `e2e/fixtures.ts` drops the blanket WebKit allowance and leaves those two messages out only of a test that
  has already failed for its own reason (`playwrightScreenshotNoise`). A passing test fails on any blocked stylesheet.

## Fixed in the server (with tests)

### E2E-002 (major, fixed): deck and spread pages answered 404 when opened directly or reloaded

`apps/server/src/http/static.ts`: a missing path is a 404 only when its extension is a file type the server
serves (`TYPES`, other than `.html`); every other non-`/api` path (`rws-1909@1.0.0`, `v1.2.3`, `foo.`) falls back to
the shell. `/api` 404s stay problem+json, traversal and directory listing are still refused. Tests:
`http/static.test.ts` "app routes and missing files"; `e2e/tests/navigation.spec.ts` "a deck page and a spread page
open directly from their address".

### E2E-016 (major, fixed): the mirror round trip changed a reading's context snapshots

The importer already recomputed them (so not `[]`), but with new `id` and `created_at`, so the reading was not
identical. The mirror now carries them in a `## Context` section (`snapshot` blocks) and the importer keeps each one
that is still current (provider version and input hash) and recomputes the rest. ADR-0018. Tests: `mirror/mirror.test.ts`
(rows with ids and `created_at`, API views, export -> import -> export byte-identical), `mirror/import.test.ts`;
`e2e/tests/mirror.spec.ts`, both tests now compare the whole reading.

### E2E-005 (minor, fixed): photos stayed in the browser's HTTP cache after logout

Photos and thumbnails are `Cache-Control: private, no-cache` with a strong ETag (content hash): every use is
revalidated, a 304 is answered only after the session and ownership checks (without a session: 401), and
`POST /api/logout` sends `Clear-Site-Data: "cache"`. Security review S7. Tests: `attachments/attachments.test.ts`
"caching"; `e2e/tests/security.spec.ts` "a photo is revalidated on every use and leaves the HTTP cache on logout"
(Chromium; Safari ignores the header, revalidation still protects).

### E2E-001 (minor, fixed): one CSP violation on every page load

The server header now carries `style-src-attr 'unsafe-hashes'` plus the hashes found in the web build's own `<meta>`
policy (the web half in `vite.config.ts` is the single source). The Chromium allowance in `e2e/fixtures.ts` is gone
(the whole Chromium suite is green; auth, settings and navigation also run clean under WebKit). If SvelteKit ever
changes the announcer's style string, the hash in `vite.config.ts` must follow: the console guard fails every test
until it does. WebKit has no tolerance either (E2E-017 was Playwright's own screenshot).

## Fixed in apps/web (with tests)

### E2E-015 (blocker, fixed): Settings could not be saved at all after `providers` joined Settings

- **Repro (before):** the M3 contract change added the read-only `providers` (and `late_zi_next_day`,
  `redaction_options`) to `Settings`. Settings > Profile > change the name > Save: nothing saved;
  `PUT /api/settings` answered 422 `UNRECOGNIZED_KEYS "providers"`. Every settings section, saved
  filters on the timeline and the ICS toggle's reload were affected.
- **Cause:** `settings.toInput()` removed known read-only fields by name and sent the rest back to the
  strict `SettingsInput`.
- **Fix:** `toInput()` now copies exactly the keys of `SettingsInput`, so a later read-only field cannot
  break saves again; the web test fixture has the new fields, so the fake API (strict, like the
  server) catches a regression. Tests: `e2e/tests/settings.spec.ts`, web unit tests (141 green).

### E2E-004 (major, fixed): logout left cached readings, photos and card images behind

Orchestrator request (security review). Before: logout deleted the API cache, but the card-image
cache stayed, answers still in flight re-created the API cache after the delete, a reload while logged
out cached the `GET /api/session` answer, recent cards and the warm-up stamp stayed in localStorage,
and photo thumbnails could come back from the browser cache.

- `lib/offline.ts` `clearOfflineData()`: deletes the API and image caches, tells the service worker,
  removes `recent:*` and `offline:warmed`; drafts only on explicit logout (see "For the owner"). Theme
  stays.
- `service-worker/index.ts`: one `forget()` on logout message, any 401, or a `/api/session` answer that
  is not `logged_in`; a session counter keeps responses fetched before logout from being stored; photos
  and thumbnails are revalidated with the server (E2E-005).
- Tests: `lib/offline.test.ts`; `e2e/tests/offline.spec.ts` "logging out forgets cached readings and
  photos" (cache contents empty after logout and after a reload, photos 401, the reading does not open
  offline).

### E2E-003 (major, fixed): on a phone there was no way to log out, open About or the library

The sidebar (Log out, About, Decks & spreads) is hidden below the desktop breakpoint and the tab bar
does not have them. Settings now ends with a "More" section (library, About, Log out), visible
everywhere. Test: `navigation.spec.ts` "on a phone ... Settings leads to the library and About, and
logs out".

### E2E-006 (minor, fixed): focus was lost after the last card of a spread was placed

The chooser unmounts once every position has a card, and focus fell to `<body>`, so a keyboard user
had to tab through the whole sidebar again. Focus now moves to "Add a jumper" (the next useful
action). Tests: `ReadingWizard.svelte.test.ts`, `speed.spec.ts`.

### E2E-007 (minor, fixed): failed form submits did not move focus to the first invalid field

Setup, profile, defaults and passphrase forms looked for `[aria-invalid="true"]` before the DOM
updated, so focus stayed on the button. Added `await tick()`. Test: `auth.spec.ts` "setup refuses a
short passphrase".

### E2E-008 (minor, fixed): trash "Delete forever" button name did not contain its visible label

axe `label-content-name-mismatch` (WCAG 2.5.3): visible "Delete forever", name "Delete “X” forever".
Now "Delete forever: “X”". Test: `a11y.spec.ts`.

### E2E-009 (polish, fixed): "About 2,389 tokens of a 8,000 budget"

Now "About 2,389 tokens (budget 8,000)".

## Polish and suggestions (web, not changed)

- **E2E-010 (minor):** the offline warm-up is fragile on first visits. In Chromium the first login
  after the service worker installs warms nothing (no controller yet), the next load does. In WebKit
  the warm-up sometimes stamps itself done (`offline:warmed`, 6 hours) without the reading details
  ending up in the cache, so recent readings that were never opened are not available offline for
  hours. Suggest: write the stamp only after the details were fetched through a controlling worker,
  and warm again on `controllerchange`. Test: `offline.spec.ts` (WebKit `fixme`).
- **E2E-011 (polish):** on a phone, New reading with a remembered spread focuses the card field at once,
  so the on-screen keyboard covers half the screen before the person chose to type. Suggest autofocus
  only for `(pointer: fine)`.
- **E2E-012 (polish):** keyboard path after the cards: reaching the question takes 8 Tabs and Save 13
  more (measured in `speed.spec.ts`; still well under 60 s). A Ctrl/Cmd+Enter "save" in the wizard
  would make the desktop flow shorter.
- **E2E-014 (minor):** logging out while offline (or when the request fails) rejects inside the
  click handler: no message, the person stays in the app while their offline copies were already
  cleared. Suggest a toast with the error (`logOut()` callers in `AppShell.svelte` and Settings).
- **E2E-013 (polish):** the export history row reads "Copied Full None tpl.standard-tarot@1"; "None" is
  the redaction profile and needs its label ("Redaction: none").

## Verified working on first contact

First-run setup with the setup code (ADR-0014) including a wrong code, login, wrong passphrase,
throttling, logout, reload, deep links through login; the SPEC §15 horseshoe flow end to end (jumper,
photo with EXIF GPS stripped and re-encoded, export with the authority clause and an ExportRecord,
paste-back with trailer, invented-card warning, prediction and check-in, open loops, follow-up);
round-deck import through the UI, dial by keyboard, pointer and degree field, band labels, binary
flip; band change by replacing the same version re-derives `orientation_key`, a new version leaves
pinned readings alone (P3); revisions with reason and "Interpreted against revision 1", non-core edits
in place, trash with Undo, purge with typed code; search in English and Chinese with highlighted
snippets, filters; HTML in questions, notes and replies stays text everywhere (lists, snippets,
reading, export preview, Markdown links and iframes); P10 (only manual/paste creatable, status not
settable; pending/rejected items planted through a mirror never show in the reading, search, bundles
or compare); mirror export from Settings, wipe, `seshatctl import mirror`, identical reading JSON and
bundle hashes; CSRF (cross-site form and fetch refused), cookie flags (also `__Host-` and `Secure`
behind an https public URL), security headers on pages, assets, images and API errors; axe with zero
serious/critical issues on 20 screens in en/zh-CN x light/dark (after E2E-008); no horizontal
scrolling at 390 px.

## WebKit (Safari's engine)

`E2E_WEBKIT=1 corepack pnpm e2e --project=webkit`: 34 pass, 5 skipped: E2E-002 and E2E-010 (`fixme`),
the clipboard read (a Chromium permission), and the two Tab-traversal tests (Safari moves Tab between
form fields only unless "Press Tab to highlight each item" is on). WebKit reports aborted or offline
loads as uncaught errors; the guard tolerates those where expected. Clicking a button does not focus
it in Safari, so focus-return is tested by keyboard activation in both engines.

## For the owner

- **Drafts on session expiry:** explicit logout deletes unsaved drafts; an expired session keeps them,
  so a reading being typed when the session ends is not lost (it restores after login). The
  orchestrator asked to clear "per-session local data" on expiry too; drafts hold the question text.
  Kept as is pending your call: clearing them would protect a shared device, keeping them protects
  the entry in progress.
- **Mirror import trusts statuses** (security review D8): a mirror can carry pending or rejected
  interpretations, and they import as such (the suite uses this to test P10). Accepted items in an
  edited mirror import as accepted.
