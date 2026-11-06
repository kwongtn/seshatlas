# ADR-0025: Nightly jobs, age-encrypted backups and the session list

Status: accepted, 2026-11-01 (ops-and-gaps work package)

SPEC §14.2 asks for a nightly backup and a nightly mirror export, optionally encrypted with `age`; owner decision Q9
is "mirror nightly only" (no export on every save). Session list and revoke were deferred in M1. Code:
`apps/server/src/jobs/`, `backup/`, `auth/sessions.ts`, `lookup/`; tests beside each.

## The scheduler (inside the server process)

- **No dependency.** One self-rescheduling `setTimeout` (unref'd) wakes every 30 s and compares the clock with the daily
  slot `HH:mm` in the owner's zone (`jobs/schedule.ts`, pure, DST-aware through core's `zonedTimestamp`). Nothing counts
  elapsed time, so suspend/resume, a changed clock and a changed setting need no special cases. Tests step `tick()`
  on a fake clock; there are no real sleeps.
- **It survives restarts without a new table.** Every scheduled attempt writes an audit event (`backup.created`,
  `backup.failed`, `mirror.export`, `mirror.failed`) carrying `trigger: schedule` and the `slot` it answered. On boot the
  scheduler reads the newest such event per job. A slot answered is not repeated; a slot missed while the server was
  down is caught up once, 60 s after boot (not once per missed night).
- **A schedule starts from the current slot.** A job that never ran on schedule, a schedule just switched on, moved or
  changed zone: only slots from then on count. Setting up at noon does not back up at once; moving the time to 09:00 at
  10:00 does not fire the 09:00 that the change itself made.
- **One attempt per slot**, whatever the outcome (no retry storms). A failure is an audit event (error code and a
  scrubbed message of at most 200 characters, data dir replaced by `<data>`; never names, text, tokens or paths into
  attachments) and shows in Settings with the last run, size and reason. The manual button is the retry.
- **Single flight.** A backup holds a per-process lock; a second request is `409 JOB_RUNNING`, and a scheduled run that
  meets a manual one steps aside. The mirror export was already serialised. Two server processes on one data directory
  are not supported (both would run).
- Nothing runs before setup. Settings (`backup_enabled` default on, `backup_time` default 03:30, `backup_keep` default 7,
  1 to 60) are additive fields of the settings document with defaults, so old databases and mirrors load unchanged.
- **Retention** keeps the newest N archives named `seshatlas-backup-<UTC stamp>.tar[.gz][.age]` in `<data>/backups`,
  whoever made them (nightly, the button, `seshatctl backup` to the default folder), and never deletes anything else.
  At least one is always kept. `seshatctl backup <dest>` to another folder never deletes.
- Files are 0600 in 0700 folders (`backups/`, `mirror/`), checked by tests. The mirror stays plain on purpose (P5: it
  is the readable copy of the journal); the encrypted artefact is the backup.

## `age` encryption

- **Library:** `age-encryption` 0.3.1 (typage), BSD-3-Clause, by the author of `age`, pure TypeScript, noble crypto
  libraries (MIT), maintained (last release 2026-08), streaming API. The licence is not MIT: BSD-3-Clause only asks for
  the licence text to travel with binary redistributions (the noble libraries' notices stay in the bundle's
  `main.js.LEGAL.txt`; this one has none in its source, so it is reproduced in `docs/ATTRIBUTION-deps.md`). Rejected: shelling out to the `age` binary (not in the image), writing the format here.
- **The server holds only the public key.** `SESHATLAS_BACKUP_AGE_RECIPIENT` (or `_FILE`): one or more `age1...` (or
  post-quantum `age1pq1...`) keys, whitespace or comma separated, `#` comment lines allowed. The private key stays with the
  owner and is used offline. A passphrase mode was not offered: the server would need the passphrase at night, which is
  a secret next to the data, and a private key can never leak from it.
- **Fail closed.** An invalid key (including an `AGE-SECRET-KEY`) stops the boot (exit 78) and `seshatctl`. With a
  recipient set every backup is encrypted; there is no plaintext fallback and no flag to switch it off.
- The archive is tar -> gzip -> age, streamed (never held in memory). The plaintext `VACUUM INTO` snapshot lives in
  `<data>/tmp` (0600) for the length of the run, as the database itself does, and is removed in a `finally`.
- **Restore:** `seshatctl backup decrypt <file.age> --identity key.txt [--out file]` writes the `.tar.gz` (0600) through
  a `.partial` file, refuses to overwrite, and says "encrypted for a different key" for a wrong identity without echoing
  any key. The format is standard age v1, so the stock `age -d -i key.txt` reads it too (not run against the Go binary here).
- Backups still contain the passphrase hash, session token hashes and the ICS feed id (security review D8); encryption
  is what protects them at rest off the machine.

## Sessions

- `GET /api/sessions`, `DELETE /api/sessions/:id`, `POST /api/sessions/revoke-others`, and a Settings section. The public
  id is `HMAC(secret, "session-id:" + token_hash)` cut to 128 bits: stable, not the cookie, not the stored hash. No token
  or hash is ever returned (tested, including that an id replayed as a cookie is useless).
- The current session cannot be revoked here: `409 SESSION_CURRENT` (use log out). Revoking one or all others is an audit
  event with a count only.
- A session records where it started once, at login: a **coarse network** (IPv4 /24, IPv6 /48; `sessions.ip_coarse`,
  migration 0004) and a user-agent summary computed on read (browser, system). A full address is never stored by this
  feature (the throttle keeps its in-memory keys, as before). Sessions that existed before the migration show no network.
- Expired rows are swept when the list is read.

## Small routes the web asked for

`GET /api/entity-names?ids=` (up to 50 ids, trashed entities included with `deleted`, unknown ids left out) replaces
one request per name chip. `GET /api/birth/lunar-to-solar` is a dry run of the conversion the entity form applies on
save (`found: false` for a 闰月 the year lacks or a day the month lacks) and replaces the nine-request search; it
does not depend on the lunar provider being on.
