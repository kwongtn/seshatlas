// `db export` (plan 3.2 step 7, 3.3, ADR-0145): any database behind the facade to a portable dump folder, one NDJSON file
// per table and manifest.json last. The dump holds password hashes and token hashes: 0600 files in a 0700 folder.
import { chmod, mkdir, open, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Digest, fileSha256 } from './checksum.js';
import { TABLES } from './columns.js';
import { assertTextOrder, type Progress } from './copy.js';
import type { SourceDb } from './fitness.js';
import {
  type CleanReport,
  DbToolError,
  encodeLine,
  FORMAT,
  FORMAT_VERSION,
  type Manifest,
  type ManifestTable,
} from './format.js';
import { copyOrder, DERIVED, SESSIONS } from './order.js';
import { assertSchema, schemaHash } from './schema-hash.js';
import { batchSize, countRows, dbBatches } from './source.js';

export interface ExportOptions {
  keepSessions?: boolean | undefined;
  batch?: number | undefined;
  /** Written into the manifest (the CLI passes its build's version). */
  toolVersion?: string | undefined;
  onProgress?: ((p: Progress) => void) | undefined;
  /** `--clean`: the dump holds the mended form of a cell PostgreSQL would refuse (ADR-0151); the cells are noted here. */
  clean?: CleanReport | undefined;
}

/** A new folder, or an existing empty one, readable by the owner only. */
async function privateFolder(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if ((await readdir(dir)).length)
    throw new DbToolError('EXISTS', 'the dump folder is not empty; give a new or empty folder');
  await chmod(dir, 0o700);
}

/** Writes the dump of `db` into `dir` (absent or empty) and returns its manifest. The database is only read. */
export async function exportDump(
  db: SourceDb,
  dir: string,
  opts: ExportOptions = {},
): Promise<Manifest> {
  const size = batchSize(opts.batch);
  await assertSchema(db, 'source');
  await assertTextOrder(db, 'source');
  const integrity = await db.integrityCheck();
  if (integrity.length)
    throw new DbToolError('INTEGRITY', `the source fails its own checks: ${integrity.join('; ')}`);
  await privateFolder(dir);
  const tables: ManifestTable[] = [];
  const sequences: Record<string, number | null> = {};
  for (const spec of copyOrder(opts)) {
    const file = `${spec.name}.ndjson`;
    const digest = new Digest();
    const identities = spec.columns.flatMap((c, i) => (c.identity ? [{ c, i }] : []));
    const max = identities.map((): number | null => null);
    const out = await open(join(dir, file), 'wx', 0o600);
    try {
      for await (const batch of dbBatches(db, spec, { size, clean: opts.clean })) {
        let text = '';
        for (const row of batch) {
          const line = encodeLine(row);
          digest.add(line);
          text += `${line}\n`;
          identities.forEach(({ i }, k) => {
            max[k] = Math.max(max[k] ?? 0, row[i] as number);
          });
        }
        await out.write(text);
        opts.onProgress?.({ table: spec.name, rows: digest.rows, done: false });
      }
      await out.sync();
    } finally {
      await out.close();
    }
    // The manifest's rows and checksum come from the reader that wrote the files, so a reader that dropped rows would give a
    // short dump that agrees with its manifest: only the database's own count can refuse it (a source that changed meanwhile too).
    const held = await countRows(db, spec);
    if (held !== digest.rows)
      throw new DbToolError(
        'DUMP',
        `${spec.name} holds ${held} rows but the export wrote ${digest.rows}: the source changed while it was read, or its reader dropped rows; the folder has no manifest, so it is not a dump`,
      );
    const checksum = digest.hex();
    const sha256 = await fileSha256(join(dir, file));
    if (sha256 !== checksum)
      throw new DbToolError('DUMP', `${file} on disk does not match what was written`);
    identities.forEach(({ c }, k) => {
      sequences[`${spec.name}.${c.name}`] = max[k] ?? null;
    });
    tables.push({
      name: spec.name,
      file,
      columns: spec.columns.map((c) => c.name),
      key: spec.key,
      rows: digest.rows,
      sha256,
      checksum,
    });
    opts.onProgress?.({ table: spec.name, rows: digest.rows, done: true });
  }
  const excluded: Record<string, string> = {};
  for (const t of TABLES)
    if (!tables.some((x) => x.name === t.name))
      excluded[t.name] =
        t.name === SESSIONS
          ? 'login sessions are dropped unless kept on purpose'
          : (DERIVED[t.name] ?? 'not copied');
  const manifest: Manifest = {
    format: FORMAT,
    format_version: FORMAT_VERSION,
    tool_version: opts.toolVersion ?? 'unknown',
    source_backend: db.kind,
    schema_hash: schemaHash(),
    tables,
    sequences,
    excluded,
  };
  await writeFile(join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, {
    mode: 0o600,
    flag: 'wx',
  });
  return manifest;
}
