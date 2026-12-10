// `db import` (plan 3.2 step 7, 3.3, ADR-0145): a dump folder into an empty database, through the same engine as the copy,
// then verify against the dump files. The manifest and every file are checked before the first row is written.
import { join } from 'node:path';
import type { Db } from '../db/exec.js';
import { fileSha256 } from './checksum.js';
import { assertTextOrder, type CopyResult, type LoadOptions, load } from './copy.js';
import { DbToolError, type Manifest, readManifest } from './format.js';
import { copyOrder } from './order.js';
import { assertSchema, schemaHash } from './schema-hash.js';
import { DEFAULT_BATCH, dumpSource } from './source.js';
import { verify } from './verify.js';

/** The dump's manifest, checked against this tool's schema and against the bytes of its files. */
export async function checkDump(dir: string, opts: { keepSessions?: boolean | undefined } = {}) {
  const manifest: Manifest = await readManifest(join(dir, 'manifest.json'));
  if (manifest.schema_hash !== schemaHash())
    throw new DbToolError(
      'SCHEMA',
      "the dump was made at another schema version than this tool's; import it with the version that made it",
    );
  const tables = copyOrder(opts);
  for (const spec of tables) {
    const entry = manifest.tables.find((t) => t.name === spec.name);
    if (!entry)
      throw new DbToolError(
        'DUMP',
        `the dump has no ${spec.name} table${spec.name === 'sessions' ? ' (it was made without the sessions)' : ''}`,
      );
    // The files are the tool's own names: an edited manifest could otherwise trade the files of two tables that have the same
    // column kinds, and verify (which reads the same files) would pass
    if (entry.file !== `${spec.name}.ndjson`)
      throw new DbToolError('DUMP', `the manifest gives ${spec.name} a file that is not its own`);
    if (
      entry.columns.join() !== spec.columns.map((c) => c.name).join() ||
      entry.key.join() !== spec.key.join()
    )
      throw new DbToolError(
        'DUMP',
        `the columns or the key of ${spec.name} in the manifest are not the schema's`,
      );
    let sha: string;
    try {
      sha = await fileSha256(join(dir, entry.file));
    } catch {
      throw new DbToolError('DUMP', `${entry.file} is missing or unreadable`);
    }
    if (sha !== entry.sha256)
      throw new DbToolError('DUMP', `${entry.file} does not match its sha256 in the manifest`);
  }
  return { manifest, tables };
}

/** Imports the dump in `dir` into `target` (empty, or holding an interrupted import with `mode`) and verifies it. */
export async function importDump(
  dir: string,
  target: Db,
  opts: LoadOptions = {},
): Promise<CopyResult> {
  const { manifest, tables } = await checkDump(dir, opts);
  await assertSchema(target, 'target');
  await assertTextOrder(target, 'target');
  const source = dumpSource(dir, manifest);
  const loaded = await load(source, target, tables, opts);
  const report = await verify(source, target, { tables, batch: opts.batch ?? DEFAULT_BATCH });
  // The checksums the export computed must be the ones read back from the files now.
  for (const t of report.tables) {
    const entry = manifest.tables.find((e) => e.name === t.table);
    if (entry && (t.sourceChecksum !== entry.checksum || t.sourceRows !== entry.rows)) {
      t.ok = false;
      t.problem = 'the dump file does not match its manifest';
      report.ok = false;
    }
  }
  return { loaded, report };
}
