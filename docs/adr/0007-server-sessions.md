# ADR-0007: Server sessions, CSRF and the ICS feed secret

Status: accepted, 2026-11-01 (server agent)

- **Session cookie:** 256-bit random token; only its SHA-256 is stored (`sessions.token_hash`). Idle expiry 14 days
  (refreshed at most once a minute), absolute expiry 30 days. Login always starts a new session (rotation) and
  revokes the one the cookie named; logout deletes the row. Cookies are `HttpOnly; SameSite=Lax; Path=/`, and
  `Secure` with the `__Host-` prefix when the request or `SESHATLAS_PUBLIC_URL` is https.
- **CSRF token = HMAC-SHA256(server secret, session hash)**, or of a random pre-session cookie before login (setup and
  login are state-changing too). Nothing extra is stored and the token dies with its session. Every `csrf: true`
  route also refuses a cross-site `Sec-Fetch-Site` and an `Origin` other than the server's (public URL, else
  scheme + Host, plus `SESHATLAS_ALLOWED_ORIGINS` for dev proxies). A request with neither header (curl) still
  needs the token.
- **Server secret:** `SESHATLAS_SESSION_SECRET` (or `_FILE`), required in production; in development and tests it is
  generated once into `<data>/session-secret` (0600).
- **ICS feed:** `settings.ics_feed_id` is a random id; the token is `HMAC(secret, "ics:" + id)` and is never stored, so
  a copy of the database alone cannot read the feed, while the settings page can still show the URL. Rotation
  replaces the id; verification recomputes the token and compares in constant time. The feed is separate from the
  session and read-only.
- **Passphrases:** Argon2id via `@node-rs/argon2` (64 MiB, t=3, p=1), NFC-normalised. Login throttling backs off
  exponentially per client address after 3 failures and globally after 20 within an hour, capped at 15 minutes;
  in memory (a restart clears it).
