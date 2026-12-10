// The manifest of a backup archive (ADR-0152): `backup-manifest.json`, the LAST member, written while the archive streams out,
// so it lists the sha256 and size of every other member as they went in. `seshatctl backup verify` reads the archive against it.
// An archive made before this existed has none (a SQLite snapshot and its files); verify says so and cannot check it further.
import { z } from 'zod';

export const MANIFEST = 'backup-manifest.json';
export const FORMAT = 'seshatlas-backup';
export const FORMAT_VERSION = 1;

const hex64 = z.string().regex(/^[0-9a-f]{64}$/);

export const BackupManifest = z.object({
  format: z.literal(FORMAT),
  format_version: z.literal(FORMAT_VERSION),
  /** The build that wrote it (its package version); a PostgreSQL dump can only be imported by the build at its schema. */
  tool_version: z.string(),
  created_at: z.string(),
  /** `sqlite`: `db.sqlite`, a `VACUUM INTO` snapshot. `pg`: `dump/`, the portable dump of ADR-0145 (the sessions kept). */
  backend: z.enum(['sqlite', 'pg']),
  /** `schemaHash()` of the writing build (ADR-0145 decision 11). */
  schema_hash: hex64,
  /** Rows of every table in the dump; empty for a SQLite snapshot, which has no second count to name them by. */
  tables: z.array(z.object({ name: z.string(), rows: z.number().int().nonnegative() })),
  /** Every member but this one, in archive order. */
  files: z.array(
    z.object({ path: z.string(), bytes: z.number().int().nonnegative(), sha256: hex64 }),
  ),
});

export type BackupManifest = z.infer<typeof BackupManifest>;
