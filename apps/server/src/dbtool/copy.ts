// The copy engine behind `seshatctl db migrate` and `db import` (plan 3.2 steps 4 to 7, ADR-0145): rows in key order,
// batch by batch, each batch and its progress row in one target transaction, resumable; then the after-load step, the
// caller's reindex, and verify. The source is only read.
import { type SQL, sql } from 'drizzle-orm';
import { type Db, isDbError } from '../db/exec.js';
import { afterLoad, hasTable, localeProblem, PROGRESS_TABLE, type Reader } from './backend.js';
import { keyOf, sha256Hex } from './checksum.js';
import type { TableSpec } from './columns.js';
import { filledTables, type SourceDb } from './fitness.js';
import { type CleanReport, DbToolError, encodeLine, type Row, toParam } from './format.js';
import { copyOrder } from './order.js';
import { assertSchema, schemaHash } from './schema-hash.js';
import { batchSize, DEFAULT_BATCH, dbSource, type RowSource } from './source.js';
import { type SampleCheck, type VerifyReport, verify } from './verify.js';

export interface Progress {
  table: string;
  /** Rows of this table in the target so far. */
  rows: number;
  done: boolean;
}

export interface LoadOptions {
  /** Copy the `sessions` table too (default: dropped; everyone logs in again). */
  keepSessions?: boolean | undefined;
  batch?: number | undefined;
  /**
   * `resume` continues an interrupted run after its last committed batch; `restart` deletes what an earlier, unfinished run
   * of the tool loaded and starts again, only while every table it names still holds exactly the rows it counted. Without
   * either an interrupted run is refused. A finished copy is never emptied: the target may hold newer work, so another copy
   * goes into an empty database.
   */
  mode?: 'resume' | 'restart' | undefined;
  /** Counts only, never a value. Throwing from it stops the copy (the batch already committed stays). */
  onProgress?: ((p: Progress) => void) | undefined;
  /** Rebuilds the derived search data in the target after the load (the search track's code). */
  reindex?: ((target: Db) => Promise<void>) | undefined;
  sampleCheck?: SampleCheck | undefined;
  /**
   * `--clean`: a cell of a database source that PostgreSQL would refuse and `wellFormed` can mend is mended in the copy (never
   * in the source) and noted here by table, row and column. Not part of the progress meta: a run that stopped on a refused cell
   * continues with it. Verify reads the source through the same mending, so it compares the copy with the mended source.
   */
  clean?: CleanReport | undefined;
}

export interface CopyResult {
  /** False when the target already held a finished copy and was only verified again. */
  loaded: boolean;
  report: VerifyReport;
}

const P = sql.identifier(PROGRESS_TABLE);
const META = ''; // the progress row of the run itself

interface Step {
  lastKey: Row | undefined;
  rows: number;
  hash: string | null;
  state: string;
}

/** The progress table is created only once the target has passed the empty check: a refused target stays as it was. */
const createProgress = (db: Db) =>
  db.rawExec(
    sql`CREATE TABLE IF NOT EXISTS ${P} (table_name text PRIMARY KEY NOT NULL, last_key text, rows_done bigint NOT NULL, batch_hash text, state text NOT NULL)`,
  );

/** What is said of a target that holds an unfinished copy and was given neither option. */
export const INTERRUPTED =
  'an earlier copy into this target was interrupted: run again with --resume to continue it after its last committed batch, or with --restart to empty what it loaded and copy again';

/** The state (`copying`, `done`) of the run that an earlier call of this tool left in `db`; undefined when there is none. */
export async function runState(db: Reader): Promise<string | undefined> {
  if (!(await hasTable(db, PROGRESS_TABLE))) return undefined;
  return (
    await db.rawRow<{ state: string }>(sql`SELECT state FROM ${P} WHERE table_name = ${META}`)
  )?.state;
}

async function readProgress(db: Db): Promise<Map<string, Step>> {
  if (!(await hasTable(db, PROGRESS_TABLE))) return new Map();
  const rows = await db.rawRows<{
    table_name: string;
    last_key: string | null;
    rows_done: number | string;
    batch_hash: string | null;
    state: string;
  }>(sql`SELECT table_name, last_key, rows_done, batch_hash, state FROM ${P}`);
  return new Map(
    rows.map((r) => [
      r.table_name,
      {
        lastKey: r.last_key === null ? undefined : (JSON.parse(r.last_key) as Row),
        rows: Number(r.rows_done),
        hash: r.batch_hash,
        state: r.state,
      },
    ]),
  );
}

const saveStep = (table: string, s: Step): SQL =>
  sql`INSERT INTO ${P} (table_name, last_key, rows_done, batch_hash, state) VALUES (${table}, ${s.lastKey ? JSON.stringify(s.lastKey) : null}, ${s.rows}, ${s.hash}, ${s.state})
    ON CONFLICT (table_name) DO UPDATE SET last_key = excluded.last_key, rows_done = excluded.rows_done, batch_hash = excluded.batch_hash, state = excluded.state`;

/** Multi-row INSERTs by column name, kept under SQLite's limit of 32766 bound values per statement. */
function inserts(backend: Db['kind'], spec: TableSpec, rows: Row[]): SQL[] {
  const per = Math.max(1, Math.floor(30_000 / spec.columns.length));
  const cols = sql.join(
    spec.columns.map((c) => sql.identifier(c.name)),
    sql`, `,
  );
  const out: SQL[] = [];
  for (let i = 0; i < rows.length; i += per) {
    const values = rows.slice(i, i + per).map(
      (r) =>
        sql`(${sql.join(
          r.map((v, j) => sql`${toParam(backend, spec.columns[j]?.kind ?? 'text', v)}`),
          sql`, `,
        )})`,
    );
    out.push(
      sql`INSERT INTO ${sql.identifier(spec.name)} (${cols}) VALUES ${sql.join(values, sql`, `)}`,
    );
  }
  return out;
}

/** A failed statement named by its `DbError` fields only (its message is the driver's, its cause may hold values). */
function loadError(e: unknown, table: string, rows: number, clean?: CleanReport): never {
  if (!isDbError(e)) throw e;
  const cols = e.columns?.length ? ` (${e.columns.join(', ')})` : '';
  // `--clean` can make two rows equal (two keys that differed only in a NUL), which no check before the load sees (review R3 N1):
  // the cells it mended are named as everywhere, by table, row and column, never by value
  const mended = e.kind === 'unique' ? (clean?.forTable(table) ?? []) : [];
  const hint = mended.length
    ? `; --clean mended ${mended.length} cell(s) of ${table} (${mended.slice(0, 3).join('; ')}${mended.length > 3 ? '; ...' : ''}), which may have made two rows equal: change one of them in the source, and run again with --restart (and a new --via folder, if you used one)`
    : '';
  throw new DbToolError(
    'LOAD',
    `loading ${table} failed after ${rows} rows: ${e.kind} ${e.code}${e.table ? ` on ${e.table}` : ''}${cols}${hint}`,
  );
}

/**
 * Loads `tables` from `source` into `target`. Returns false when the target already holds a finished run (nothing is
 * written). The checks of the target (schema, text order) are the caller's.
 */
export async function load(
  source: RowSource,
  target: Db,
  tables: readonly TableSpec[],
  opts: LoadOptions = {},
): Promise<boolean> {
  const size = batchSize(opts.batch);
  const progress = await readProgress(target);
  const meta = JSON.stringify({ schema_hash: schemaHash(), keep_sessions: !!opts.keepSessions });
  const run = progress.get(META);
  if (run?.state === 'done') {
    // The progress table stays in a migrated database as the record of the run, and the app writes into the target from the
    // day the copy is finished: this tool never empties it. The same options (and version) only verify again.
    const same = JSON.stringify(run.lastKey) === meta;
    if (same && opts.mode !== 'restart') return false;
    throw new DbToolError(
      'NOT_EMPTY',
      `the target holds a finished copy${same ? '' : ' made by another version of the tool or with other options'}, and may hold newer work than the copy: it is not emptied; to copy again use an empty database (empty it by hand)`,
    );
  }
  if (progress.size && opts.mode === 'restart') {
    // An unfinished run: no app has been pointed at the target yet. Only the tables it named are emptied, children first,
    // and each must still hold exactly the rows it counted (a batch and its progress row commit together), else somebody
    // wrote into it. If anything else in the target holds rows too, the transaction is rolled back and nothing is deleted.
    const loaded = copyOrder({ keepSessions: true })
      .filter((t) => progress.has(t.name))
      .reverse();
    await target.tx(async (tx) => {
      for (const t of loaded) {
        const counted = (progress.get(t.name) as Step).rows;
        const held = await tx.rawRow<{ n: number | string }>(
          sql`SELECT count(*) AS n FROM ${sql.identifier(t.name)}`,
        );
        if (Number(held?.n) !== counted)
          throw new DbToolError(
            'NOT_EMPTY',
            `${t.name} holds ${Number(held?.n)} rows, not the ${counted} an earlier run loaded: something else wrote into this target, so it is not emptied`,
          );
      }
      for (const t of loaded) await tx.rawExec(sql`DELETE FROM ${sql.identifier(t.name)}`);
      await tx.rawExec(sql`DELETE FROM ${P}`);
      const filled = await filledTables(tx);
      if (filled.length) throw new DbToolError('NOT_EMPTY', filled[0] as string);
    });
    progress.clear();
  } else if (progress.size) {
    if (!run || JSON.stringify(run.lastKey) !== meta)
      throw new DbToolError(
        'INTERRUPTED',
        'the target holds an unfinished copy made by another version of the tool or with other options: run again with --restart, which empties what that copy loaded, and nothing else',
      );
    if (opts.mode !== 'resume') throw new DbToolError('INTERRUPTED', INTERRUPTED);
  }
  if (!progress.size) {
    const filled = await filledTables(target);
    if (filled.length) throw new DbToolError('NOT_EMPTY', filled[0] as string);
    await createProgress(target);
    await target.rawExec(
      saveStep(META, { lastKey: JSON.parse(meta), rows: 0, hash: null, state: 'copying' }),
    );
  }
  for (const spec of tables) {
    const step: Step = progress.get(spec.name) ?? {
      lastKey: undefined,
      rows: 0,
      hash: null,
      state: 'copying',
    };
    if (step.state === 'done') continue;
    const batches = source.batches(spec, { after: step.lastKey, size, ordinal: step.rows });
    for await (const batch of batches) {
      // read first, then one transaction: nothing but statements inside it (m11-contracts 4.1 rule 2)
      const statements = inserts(target.kind, spec, batch);
      step.lastKey = keyOf(spec, batch[batch.length - 1] as Row);
      step.hash = sha256Hex(batch.map((r) => `${encodeLine(r)}\n`).join(''));
      try {
        await target.tx(async (tx) => {
          for (const s of statements) await tx.rawExec(s);
          await tx.rawExec(saveStep(spec.name, { ...step, rows: step.rows + batch.length }));
        });
      } catch (e) {
        loadError(e, spec.name, step.rows, opts.clean);
      }
      step.rows += batch.length;
      opts.onProgress?.({ table: spec.name, rows: step.rows, done: false });
    }
    step.state = 'done';
    await target.rawExec(saveStep(spec.name, step));
    opts.onProgress?.({ table: spec.name, rows: step.rows, done: true });
  }
  await afterLoad(target, tables);
  await opts.reindex?.(target);
  await target.rawExec(
    saveStep(META, { lastKey: JSON.parse(meta), rows: 0, hash: null, state: 'done' }),
  );
  return true;
}

/** Refuses a PostgreSQL end that does not sort text by bytes. */
export async function assertTextOrder(db: Reader, role: 'source' | 'target'): Promise<void> {
  const problem = await localeProblem(db);
  if (problem) throw new DbToolError('LOCALE', `${role}: ${problem}`);
}

/**
 * Copies `source` into `target` (`seshatctl db migrate`, either direction) and verifies. The target must be empty or
 * hold this tool's progress table. `report.ok` false means the target is not ready.
 */
export async function copy(
  source: SourceDb,
  target: Db,
  opts: LoadOptions = {},
): Promise<CopyResult> {
  await assertSchema(source, 'source');
  await assertSchema(target, 'target');
  await assertTextOrder(source, 'source');
  await assertTextOrder(target, 'target');
  const integrity = await source.integrityCheck();
  if (integrity.length)
    throw new DbToolError('INTEGRITY', `the source fails its own checks: ${integrity.join('; ')}`);
  const tables = copyOrder(opts);
  const loaded = await load(dbSource(source, opts.clean), target, tables, opts);
  const report = await verify(dbSource(source, opts.clean), target, {
    tables,
    batch: opts.batch ?? DEFAULT_BATCH,
    sampleCheck: opts.sampleCheck,
    sourceDb: source,
  });
  return { loaded, report };
}
