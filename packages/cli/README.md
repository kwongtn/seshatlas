# @seshatlas/cli

`seshatctl`, the Seshatlas command line. It never draws or picks a card.

```sh
corepack pnpm --filter @seshatlas/cli seshatctl pack validate <dir|file.zip|manifest.yaml> [--json]
corepack pnpm --filter @seshatlas/cli seshatctl export mirror <dir> [--data-dir <dir>]
corepack pnpm --filter @seshatlas/cli seshatctl import mirror <dir> [--data-dir <dir>]
corepack pnpm --filter @seshatlas/cli seshatctl backup [dest] [--data-dir <dir>] [--no-gzip]
corepack pnpm --filter @seshatlas/cli seshatctl backup decrypt <file.age> --identity <key file> [--out <file>]
corepack pnpm --filter @seshatlas/cli seshatctl mcp token [--name <name>] [--days <n>] [--scopes <list>] [--data-dir <dir>]
corepack pnpm --filter @seshatlas/cli build   # bundles dist/seshatctl.js (bin)
```

`pack validate` reads a pack directory, a `.zip` (same safety limits as the server import), or a single
manifest file, and validates it with `validatePack` from `@seshatlas/core`. Output is grouped by file
with line, JSON pointer and a fix hint; `--json` prints `{ path, ok, errors, warnings }`.

Exit codes (SPEC §6.8): `0` ok, `1` warnings only, `2` errors. Usage errors also exit `2`.

A guide pack (SPEC §6.10, `docs/GUIDE-PACKS.md`) is checked the same way, with the guide rules and the P2 lint. When it
installs, the report also lists its **drafts** (terms and entries with `review.status: draft`, per file) so the owner
can see what is left to sign off; `--json` carries them as `drafts`. Drafts never change the exit code.

Checks that need the installation (`requires`, overlay targets) are skipped here and run on the
server at install time.

## Data commands

These open a data directory (`--data-dir`, else `$SESHATLAS_DATA_DIR`) through `@seshatlas/server/lib`:
migrations run and built-in packs install as at server boot. They need no production secrets. Everything
they create is owner-only (umask 077). Errors exit `2`.

- `export mirror <dir>` writes the plain-file mirror (SPEC §14.3, docs/adr/0009-mirror-format.md) to `<dir>`,
  built in a temp directory and swapped in. An existing `<dir>` must be empty or a previous mirror.
  A deck with `share_pack: false`, and a diagram pack that is `share_pack: false` or has a personal-use credit, are left
  out: their folder holds `NOT-SHARED.yaml` (SPEC §14.3, docs/adr/0135-mirror-leaves-out-unshared-packs.md); the backup keeps them.
- `import mirror <dir>` rebuilds an **empty** data directory (no user, no readings) from a mirror: packs,
  settings, readings with their revisions, interpretations (pending and rejected too), predictions,
  follow-ups, exports, attachments (sha256-checked), overlays, tags, audit events and tombstones. Stop the
  server first. The imported user has no passphrase: open the app and complete setup to set one. It names the packs
  that the mirror leaves out (not shared) and installs nothing for them.
- `backup [dest]` writes `seshatlas-backup-<UTC stamp>.tar.gz` (mode 0600) to `dest` (default
  `<data-dir>/backups`): a `VACUUM INTO` snapshot as `db.sqlite` plus `attachments/`, `thumbs/` and `packs/`.
  The session secret is not included. Restore by extracting into an empty data directory. With
  `SESHATLAS_BACKUP_AGE_RECIPIENT` (or `_FILE`) set to your public `age` key the file is
  `...tar.gz.age`, encrypted (ADR-0025); a bad key stops the command, and there is no way to write a plain
  archive while a key is set. This command never deletes older archives (the server's nightly job does, per
  Settings "Backups to keep").
- `mcp token` creates a local token for the stdio bridge (`seshatlas-mcp`, docs/MCP-CLIENTS.md): an approved "Local stdio"
  client with the `pseudonymize` profile, valid `--days` (default 90). Its scopes are the minimal default, `context:read`
  (moon and lunar-calendar facts only); `--scopes "readings:read stats:read"` (space- or comma-separated) grants more, and
  an unknown name is refused. The token is printed once on stdout and stored only as a hash; revoke it under Connected
  apps. The server may stay running; set the app up in the browser first.
- `backup decrypt <file> --identity <key file> [--out <file>]` turns an encrypted backup back into the tarball
  (default: the name without `.age`, mode 0600). The identity file is what `age-keygen` writes (comments
  around one `AGE-SECRET-KEY-...` line). A wrong key says "encrypted for a different key" and leaves no file;
  an existing output is never overwritten; the key is never printed. It needs no data directory.

The `build` bundle keeps `better-sqlite3`, `sharp` and `@node-rs/argon2` external (dependencies of this
package) and copies the server's `drizzle/` migrations and the built-in packs next to `dist/seshatctl.js`.

Tests: `corepack pnpm exec vitest run --project @seshatlas/cli`.
