# Web status (apps/web)

Kept current by the web agent. Read `apps/web/README.md` for structure and conventions.
Decisions: ADR-0010 (scoped CSS + tokens), ADR-0011 (i18n), ADR-0012 (SPA, auth gate, CSP, offline).

## Run

```sh
corepack pnpm --filter @seshatlas/server dev   # API on 8731 (see server-status.md)
corepack pnpm --filter @seshatlas/web dev      # Vite on 5173, proxies /api and /healthz to 8731
corepack pnpm --filter @seshatlas/web build    # static files in apps/web/build, prints JS sizes
SESHATLAS_WEB_DIR=apps/web/build corepack pnpm --filter @seshatlas/server dev   # serve the build
```

## For the server agent (requests)

1. **Service worker CSP (blocks offline).** `/service-worker.js` is currently sent with the non-HTML
   CSP `default-src 'none'; frame-ancestors 'none'; sandbox`. A worker runs under its script's CSP, so
   every `fetch` inside it fails and installation aborts (verified in Chromium). Serve this one file
   with `Content-Security-Policy: default-src 'self'` (no `sandbox`) and `Cache-Control: no-cache`.
   With `vite preview` (no such header) offline reading of the last 90 days works end to end.
2. Optional: SvelteKit's route announcer sets `style="position: absolute; ..."` from JS, which
   `style-src 'self'` blocks (one console error per load). `base.css` hides `#svelte-announcer`, so
   nothing is visible; to silence the report add `style-src-attr 'unsafe-hashes'
   'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo='` (that exact attribute only).
3. Already fine: SPA fallback, inline-script hash, `no-store` on `/api`, `camera=(self)`.

## Contract changes made by the web agent (all additive)

- `packages/core/src/index.ts`: the root barrel also re-exports `./errors.js`, `./ids.js`, `./time.js`
  (the README documents `isAppError`, `AppError`, `formatInTz`, `shortId` as package exports).
- `SpreadSummary` (so `SpreadDetail`) gains `needs_owner_review: boolean`, `.default(false)`.
- `packages/core/package.json`: `"sideEffects": false` (core is pure by rule; lets bundlers drop unused
  modules: first load of the web app 177 kB -> 137 kB gzip). Server bundling is unaffected for used code.

## Contract gaps noticed (for the contract owner; none blocks the UI)

- `ReadingListQuery` has no local-day filter: the calendar day view filters by start/end instants in the
  settings tz, so a reading recorded in another tz can disagree with that day's count.
- `CalendarQuery.to`: inclusive or exclusive is not documented (the UI asks through tomorrow).
- `ReadingPage` has no total; `ReadingPage` is exported as a schema only (no type).
- `PACK_INVALID` problem `errors[]` carry no `severity` (the UI looks it up in `PACK_ISSUE_CODES`).
- ICS feed POST/DELETE return `IcsFeed`, not `Settings` (the UI reloads settings after).
- Deck cards have no `aliases` (the type-ahead covers names in every locale, codes and canonical keys).

## State

Built: design system (tokens, contrast test, components, `/design` gallery), shell (auth gate with
setup code, login, nav, offline banner, shortcuts, theme), reading components (CardFace, SpreadLayout,
OrientationDial, CardChooser), wizard (new / edit / daily card, draft autosave, extras, photos,
revisions with reason), reading detail, home, about, timeline + heatmap, search, card page with
personal overlay editor, library, settings (incl. passphrase change, packs import, ICS, mirror, trash
and purge), M2 screens (export, paste-back, write, compare, predictions and follow-ups, open loops),
service worker and offline warm-up. Tests: 141 in apps/web.

M3 (people and things, `@` mentions, consent gate, calendar and sky, statistics): see
`web-m3-status.md` and ADR-0019. Tests: 219 in apps/web.

M4 (consent screen, connected apps, pending queue, audit log): see `web-m4-status.md` and ADR-0027. Tests: 413 in apps/web.

M4.1 (MCP switch, minimal permissions, permission requests and overview, accept confirm, backup indicator, unlinked-names switch): see
`web-m41-status.md` and ADR-0032. Tests: 502 in apps/web.

Done since: location on readings (wizard "Add location", reading page; ADR-0020 for the card language,
`wizard`/`LocationField.svelte`, `reading/location.ts`).

Deferred: number keys for numbered decks (M5), saved-filter editing beyond
save/apply/remove.
