# ADR-0012: Web app as a static SPA; auth gate, CSP and offline cache

Status: accepted, 2026-11-01

- **SPA:** SvelteKit 3 with adapter-static, `ssr = false`, fallback `index.html`. The server serves
  `apps/web/build` and answers every non-API GET with `index.html`. There are no server-side routes in
  the web app; all data comes from `/api` through the typed client (`createApiClient`).
- **Auth gate in the root layout,** not redirects: the layout renders Setup (`needs_setup`), Login
  (`logged_out`) or the app (`logged_in`) for whatever URL was requested, so a deep link survives login.
  The CSRF token lives only in memory (from `GET /api/session` and each SessionInfo response); a
  `CSRF_FAILED` answer refreshes the session and retries once (the server rejected it before acting);
  `UNAUTHENTICATED` refreshes the session state, which shows Login.
- **CSP:** SvelteKit `csp.mode = 'hash'`. The server computes hashes of inline scripts in the HTML it
  serves and sends the CSP header (with `frame-ancestors 'none'`); no inline styles in markup.
- **Absolute asset paths** (`paths.relative = false`): the one shell HTML is served for every route and
  cached by the service worker, so relative `./_app` URLs would break on nested routes offline.
- **Zod without JIT:** `src/hooks.client.ts` sets `z.config({ jitless: true })` before core's schemas are
  built; otherwise Zod probes `new Function` and every page load reports a CSP violation.
- **Bundle:** `@seshatlas/core` declares `"sideEffects": false` (it is pure by rule), so the client only ships
  the modules it imports; the first load of `/` is about 137 kB gzip (it was 177 kB).
- **Typed links:** internal links use `resolve('/readings/[id]', { id })` from `$app/paths`, so a link
  to a route that does not exist fails `typecheck`.
- **Offline (SPEC §14.6):** the service worker precaches the app shell and keeps authenticated
  `GET /api/*` JSON responses in one Cache Storage cache (network first, cache on failure). Card images
  are cache-first (immutable per pack version). Nothing authenticated goes to a shared HTTP cache (the
  server sends `private`/`no-store`). After login the app warms the cache with the last 90 days of
  readings. Logout, and any `logged_out` session state, deletes the API cache; explicit logout also
  deletes unsaved drafts from localStorage. Offline writes are out of scope (M10): writes need the network.
