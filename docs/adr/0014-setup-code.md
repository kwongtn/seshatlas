# ADR-0014: First-run setup code; login throttle stays in memory

Status: accepted, 2026-11-01 (security review)

- **Problem:** `POST /api/setup` worked for whoever reached a fresh instance first: a scanner finding a new
  deployment before its owner, or a web page using DNS rebinding against a developer's `localhost:8787`.
- **Rule:** setup needs a one-time setup code unless the request is plainly local development: not production
  mode, no https `SESHATLAS_PUBLIC_URL`, no `SESHATLAS_SETUP_TOKEN`, a loopback `Host` (`localhost`, `127.x`,
  `[::1]`; a rebinding page arrives with its own host name), a loopback TCP peer and no `X-Forwarded-For` /
  `Forwarded` header. `GET /api/session` reports `setup_code_required` in the `needs_setup` state; the setup
  body takes an optional `setup_code`; a missing or wrong code is `401 SETUP_CODE_INVALID`.
- **The code:** at boot, while no user has a passphrase, the server holds `SESHATLAS_SETUP_TOKEN` (env or `_FILE`,
  at least 16 characters) or generates 80 random bits (`xxxx-xxxx-xxxx-xxxx-xxxx`) and prints it once at `warn`
  level. It is compared in constant time after trimming, throttled per address with the login throttle (key
  `setup:<ip>`, shared global counter), checked before the passphrase is hashed, and cleared after a successful
  setup. A restart before setup prints a new code.
- **Login throttle:** attempts are now counted before the Argon2 check finishes, so a burst of parallel requests
  cannot all get past the back-off. State stays in memory: a single-user instance restarts rarely and an attacker
  cannot trigger a restart; each restart buys at most the free attempts (3 per address, 20 global) before the
  exponential back-off returns, and a table would add a write to every failed login for little gain.
- **Forwarded headers:** with `SESHATLAS_TRUST_PROXY=true` the server uses the last `X-Forwarded-For` /
  `X-Forwarded-Proto` entry, the one the single trusted proxy added. Caddy (deploy/) overwrites these headers;
  append-style proxies (nginx `$proxy_add_x_forwarded_for`) put client-supplied values first.
