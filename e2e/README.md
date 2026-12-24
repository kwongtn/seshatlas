# @seshatlas/e2e

End-to-end tests with Playwright: the built web app, served by the real server in production mode,
driven like a person would use it. Findings live in `docs/handoffs/e2e-findings.md`.

## Run

```sh
corepack pnpm e2e                                    # whole suite, Chromium (root script)
corepack pnpm --filter @seshatlas/e2e exec playwright install chromium   # once per machine
corepack pnpm e2e tests/recording.spec.ts         # one file
corepack pnpm e2e -g "round deck"                 # by name
E2E_SKIP_BUILD=1 corepack pnpm e2e                   # reuse apps/web/build (quick reruns)
E2E_WEBKIT=1 corepack pnpm e2e --project=webkit   # Safari's engine (install webkit first)
corepack pnpm e2e --headed --workers=1            # watch it
corepack pnpm e2e --max-failures=0                # do not stop after 10 failures
```

It is not part of `pnpm check` (about a minute). CI runs it in the `e2e` job (Chromium only), and a short list on PostgreSQL in the
`e2e-pg` job ("On PostgreSQL" below).

## How the harness works

- `harness/global-setup.ts` builds the web app once per run (`vite build`, a couple of seconds).
- `fixtures.ts` gives every test its **own server and data directory**: `harness/server.ts` starts
  `apps/server/src/main.ts` (through tsx, so the current source) with `SESHATLAS_ENV=production`,
  `SESHATLAS_HOST=127.0.0.1`, port 0 (the port is read from the `listening` log line), a fresh
  `mkdtemp` data dir, a throwaway session secret and `SESHATLAS_SETUP_TOKEN` (the operator's setup code,
  ADR-0014: the production path, nothing is relaxed for tests). Boot takes about two seconds on a quiet machine, so
  tests are fully isolated and run in parallel (`fullyParallel`, half the CPU cores locally, 2 in CI).
  The data dir is deleted after a passing test and kept (path attached to the report) after a failure.
  A server never outlives the process that started it (`harness/lifeline.mjs`), also when a test times out while its server is
  still starting or a worker is killed. Keep the laptop's lid open during a run: test timeouts keep counting while it sleeps.
- The `diary` fixture runs first-run setup through the API with the page's own cookie jar, so the page
  opens logged in. Tests about setup itself use only `page`. `Diary` also creates readings, uploads
  photos, imports packs and changes settings through the API, always with the CSRF header and Origin
  the app sends.
- An automatic guard fails any test that logs a console error, an uncaught exception or a CSP
  violation. Known, tracked exceptions are listed in `KNOWN_CONSOLE` with their finding id; a test that
  expects errors (going offline, a cross-site page) sets `test.use({ allowConsole: /pattern/ })`. API
  4xx answers are allowed (the browser logs them as failed loads).
- `harness/data.ts` names every card explicitly (P1) and zips pack fixtures; `harness/server.ts` also
  runs `seshatctl` from source for the mirror tests.

## What is covered

| File | Behaviour |
|---|---|
| `auth.spec.ts` | setup with the setup code, form validation, reload, logout, login, wrong passphrase, deep link through login |
| `recording.spec.ts` | SPEC §15: horseshoe with jumper and photo (EXIF/GPS gone, thumbnail renders), export + copy (title, authority clause, ExportRecord), paste with trailer and an invented card, prediction, open loops, follow-up |
| `orientation.spec.ts` | round deck imported through Settings; dial by keyboard, pointer and degrees; RWS flip; band change re-derivation (same version) vs pinning (new version) |
| `revisions.spec.ts` | core edit with reason, "Interpreted against revision 1", non-core edit, trash + Undo, purge with typed code |
| `search.spec.ts` | Latin and Chinese search with highlights, filters, HTML stays text everywhere |
| `p10.spec.ts` | only human channels; pending/rejected (planted through a mirror) never show |
| `mirror.spec.ts` | mirror from Settings, wipe, `seshatctl import mirror`, identical readings and bundle hashes; context snapshots keep their ids and times (E2E-016, fixed; entity charts too, ADR-0026) |
| `harness-lifeline.spec.ts` | the harness itself: a server whose starting process is killed shuts itself down |
| `speed.spec.ts` | 7-card entry by keyboard paced like a person (< 50 s asserted, about 24 s measured); phone run by touch |
| `a11y.spec.ts` | axe on every screen, en/zh-CN x light/dark; setup/login; focus returns after dialogs; skip link |
| `offline.spec.ts` | a recent reading opens offline; logout leaves no cached readings or photos |
| `security.spec.ts` | cross-site form and fetch refused, CSRF/Origin rules, cookie flags (also over https), headers, throttling |
| `settings.spec.ts` | profile and app language save and stick; calendar feed on (valid ICS) and off |
| `navigation.spec.ts` | every screen opens from its address; phone users can reach the library, About and Log out |
| `ops-backups.spec.ts` | Settings: Back up now (0600 archive, listed), the nightly schedule saves and sticks, a bad count is refused; with an `age` key the archive is encrypted and `seshatctl backup decrypt` restores it; where you are logged in (a second device, log one out, log everywhere else out); axe and no sideways scroll for the new sections in en/zh-CN x light/dark |
| `gaps-web.spec.ts` | the per-entity zip downloads for an entry in the trash and is refused cross-site; the statistics "asked for" filter finds a person beyond the first hundred (by alias, keyboard, name kept in the address); the `@` list opens under the caret's line (hard and soft wraps, Chinese, a scrolling field) and below the field on a phone |
| `et-transfer.spec.ts` | entity transfer (ADR-0117): export an entry with one connected entry brought along and one replaced by a named placeholder (the zip holds the placeholder, not the real name); import it into the same account, read the check (existing ids merge, the stand-in is created, axe), switch one decision to a new id, import and open the result; a subject-access zip is refused in words |
| `pg-smoke.spec.ts` | only with `E2E_PG=1` ("On PostgreSQL"): the server runs on a PostgreSQL database of its own and writes no SQLite file; a restart on the same data directory opens the same database and diary; the admin Settings page has a Storage block that names PostgreSQL and the database, says the one-server lock is held and holds no login (the route answers the same, with no password or connection string); the purge confirmation of a reading says what the database does not erase (the write-ahead log, replicas and backups, the logs, the disk: `settings.purge.pg.*`) |

Tests marked `fixme` name the finding that blocks them (today only E2E-010 in `offline.spec.ts`, WebKit). The nightly run itself is proven with a fake clock in `apps/server/src/jobs/scheduler.test.ts`: a browser test would have to wait for 03:30.

## On PostgreSQL

The harness can run on PostgreSQL 19 (M11.5): every server gets a database of its own on a cluster you name, and a short list of
specs runs. Loopback only: a server asked to reach a database on another host wants TLS (`SESHATLAS_DATABASE_SSL`), which the harness
does not set up.

```sh
corepack pnpm pg:up                                                          # the throwaway container of the server-pg tests, 127.0.0.1:55433, data in RAM
E2E_PG=1 E2E_DATABASE_URL=$(corepack pnpm --silent pg:url) corepack pnpm e2e   # the list below, instead of the whole suite
```

- `E2E_DATABASE_URL` is the superuser URL of database `postgres` on that cluster (it holds a password: the harness never prints it).
  `E2E_PG=1` without it fails at once, and so does a cluster that does not answer; neither falls back to SQLite quietly. The server
  itself is checked too: `startServer` reads the `listening` line and fails the test when the server is not on its own database.
- `harness/pg.ts` names the database from the data directory (`seshatlas-e2e-Ab3dE9` becomes `e2e_Ab3dE9`), creates it before the
  server's first start (a restart on the same directory reuses it) and gives the server `SESHATLAS_DATABASE_URL`. The `pg` driver is
  not a dependency of `e2e`: it is resolved from `apps/server`.
- A passing test drops its database with its data directory (`removeDir`). **A failed test keeps both**, like on SQLite, and attaches
  the database name (`database`) to the report. Drop one by hand with
  `corepack pnpm pg:psql -c 'DROP DATABASE "e2e_Ab3dE9" WITH (FORCE)'`; `corepack pnpm pg:reset` drops every database of that
  container but `postgres` (do not run it while another run uses the container).
- A boot on PostgreSQL takes about as long as on SQLite: 1.8 s against 1.6 s on a quiet machine (measured over four fresh starts each;
  the migrations and the built-in packs go into a fresh database), and the 26 tests of the list take about a minute with two workers.
  A loaded machine makes both several times slower. The `e2e-pg` job of CI runs the list (Chromium only) next to `check-pg`, which runs
  the server tests (`corepack pnpm test:pg`) on the same container recipe (`scripts/pg.mjs`).

What runs (`PG_SPECS` in `playwright.config.ts`): `auth`, `recording`, `search`, `revisions`, `settings`, `pg-smoke`, `privacy-purge`,
`m3-purge`, `et-transfer`, `gaps-web`, `mu5b-account`, `mu1b-login` and `privacy-exports` (42 tests, about a minute with the default workers on
this Mac, 2026-12-12). The ordinary specs are unchanged; they are the ones that use only the browser and the API.

What it does not cover: the other specs, which read the SQLite file or run `seshatctl` (`mirror`, `p10`, `ops-backups`, `orientation` and
the rest; they have no PostgreSQL twin yet); TLS, least-privilege roles and a database outage (the server tests own those:
`docs/handoffs/m11-boot.md`); the Docker image (`scripts/docker-pg-smoke.mjs`); other browsers.

## Add a test

1. Write the name as an acceptance criterion ("a deck page opens directly from its address").
2. Start from `test` and `expect` in `../fixtures.js`; take `diary` to start logged in, or only `page`
   for a fresh install. Seed through `diary` (fast), then do the behaviour under test through the UI.
3. Select by role and label (`getByRole`, `getByLabel`), never by CSS class. Wait with web-first
   assertions (`await expect(...).toBeVisible()`, `expect.poll`), never with sleeps.
4. Name every card yourself; nothing in a test may choose one.
5. Run it three times (`--repeat-each=3`) before relying on it.

## Debug a failure

- The list reporter prints the failing step with `server.log`, `api-refusals.txt` (every API 4xx/5xx
  with its body) and the kept data dir path. `e2e/test-results/` keeps the trace, a screenshot and
  `error-context.md` (the page's accessibility tree); the HTML report (`--reporter=html`, always on in
  CI) has everything in one place.
- `corepack pnpm --filter @seshatlas/e2e exec playwright show-trace <trace.zip>` replays it step by
  step with network and console. In CI the same files are uploaded as the `e2e-report` artifact.
- To poke at the state, start a server on the kept data dir:
  `SESHATLAS_DATA_DIR=<dir> SESHATLAS_SESSION_SECRET=e2e-session-secret-not-for-production-use SESHATLAS_WEB_DIR=apps/web/build SESHATLAS_HOST=127.0.0.1 corepack pnpm --filter @seshatlas/server start`
  and log in with `lantern copper river morning`.
