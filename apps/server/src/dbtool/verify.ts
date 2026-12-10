// Verify (plan 3.2 step 5, ADR-0145): row counts and table checksums read from the source and again from the target,
// each table's row count asked of the database by `SELECT count(*)` (a path the readers are not on), the target's schema,
// its own integrity and foreign-key checks, its identity sequences, and the caller's sampled round trips. Nothing is taken
// from memory: both sides are read in full.
import { type Db, isDbError } from '../db/exec.js';
import { type Reader, sequenceProblems } from './backend.js';
import type { TableSpec } from './columns.js';
import type { SourceDb } from './fitness.js';
import { DbToolError } from './format.js';
import { catalogLines, schemaDiff, schemaLines } from './schema-hash.js';
import { batchSize, countRows, dbSource, digestOf, type RowSource } from './source.js';

/** Where the app-level sampled round trips plug in later (plan 3.2 step 5): problems found, empty when equal. */
export type SampleCheck = (source: SourceDb, target: Db) => Promise<string[]>;

export interface TableCheck {
  table: string;
  sourceRows: number | null;
  targetRows: number | null;
  sourceChecksum: string | null;
  targetChecksum: string | null;
  ok: boolean;
  /** Why a side could not be read (key order, an unfit value): table, row and column, never a value. */
  problem?: string;
}

export interface VerifyReport {
  ok: boolean;
  tables: TableCheck[];
  checks: { name: string; ok: boolean; problems: string[] }[];
}

async function digest(source: RowSource, spec: TableSpec, size: number) {
  try {
    return await digestOf(source, spec, size);
  } catch (e) {
    if (e instanceof DbToolError) return { error: e.message };
    if (isDbError(e)) return { error: `the database refused the read (${e.kind}, ${e.code})` };
    throw e;
  }
}

/**
 * The tables whose rows differ between two sources, by name: each side is read in full for its digest and nothing else is said (a
 * side that cannot be read counts as different). `--resume` of a migration that goes through a dump compares the dump with the
 * source as it is now, before anything is written.
 */
export async function differingTables(
  a: RowSource,
  b: RowSource,
  tables: readonly TableSpec[],
  batch?: number | undefined,
): Promise<string[]> {
  const size = batchSize(batch);
  const differ: string[] = [];
  for (const spec of tables) {
    const x = await digest(a, spec, size);
    const y = await digest(b, spec, size);
    if ('error' in x || 'error' in y || x.rows !== y.rows || x.checksum !== y.checksum)
      differ.push(spec.name);
  }
  return differ;
}

export async function verify(
  source: RowSource,
  target: SourceDb,
  opts: {
    tables: readonly TableSpec[];
    batch?: number | undefined;
    sampleCheck?: SampleCheck | undefined;
    /** The source as a database, for `sampleCheck` (absent when the source is a dump). */
    sourceDb?: SourceDb | undefined;
  },
): Promise<VerifyReport> {
  const size = batchSize(opts.batch);
  // `every` over no tables is true: a caller that lost its table list must not be told the target is fine
  if (!opts.tables.length) throw new RangeError('dbtool: verify needs at least one table');
  const tables: TableCheck[] = [];
  for (const spec of opts.tables) {
    const s = await digest(source, spec, size);
    const t = await digest(dbSource(target), spec, size);
    const a = 'error' in s ? undefined : s;
    const b = 'error' in t ? undefined : t;
    // A reader that drops rows the same way on both sides gives equal digests: the counts below do not go through it. A
    // dump has no database to count, the importing caller compares its manifest instead.
    const short = async (side: string, db: Reader | undefined, read: number | undefined) => {
      const n = db && read !== undefined ? await countRows(db, spec) : read;
      return n === read
        ? undefined
        : `${side}: the table holds ${n} rows but the read returned ${read}`;
    };
    const counted =
      (await short('source', opts.sourceDb, a?.rows)) ?? (await short('target', target, b?.rows));
    const ok = !!a && !!b && a.rows === b.rows && a.checksum === b.checksum && !counted;
    const problem =
      'error' in s ? `source: ${s.error}` : 'error' in t ? `target: ${t.error}` : counted;
    tables.push({
      table: spec.name,
      sourceRows: a?.rows ?? null,
      targetRows: b?.rows ?? null,
      sourceChecksum: a?.checksum ?? null,
      targetChecksum: b?.checksum ?? null,
      ok,
      ...(problem ? { problem } : {}),
    });
  }
  const check = (name: string, problems: string[]) => ({ name, ok: !problems.length, problems });
  const checks = [
    check('target schema', schemaDiff(schemaLines(), await catalogLines(target))),
    check('target integrity and foreign keys', await target.integrityCheck()),
    check('identity sequences', await sequenceProblems(target, opts.tables)),
  ];
  if (opts.sampleCheck && opts.sourceDb) {
    // the app's data layer needs the whole facade: a target that is only read through a bare handle cannot be sampled
    if (!('tx' in target)) throw new RangeError('dbtool: sampleCheck needs a target that is a Db');
    checks.push(check('sampled round trips', await opts.sampleCheck(opts.sourceDb, target as Db)));
  }
  return {
    ok: tables.every((t) => t.ok) && checks.every((c) => c.ok),
    tables,
    checks,
  };
}

/** The verify table of the plan, for a terminal: rows on both sides and the first 12 hex digits of each checksum. */
export function formatReport(r: VerifyReport): string {
  const short = (h: string | null) => (h ? h.slice(0, 12) : '-');
  const rows = r.tables.map((t) => [
    t.table,
    String(t.sourceRows ?? '-'),
    String(t.targetRows ?? '-'),
    short(t.sourceChecksum),
    short(t.targetChecksum),
    t.ok ? 'ok' : `MISMATCH${t.problem ? `: ${t.problem}` : ''}`,
  ]);
  const head = ['table', 'source rows', 'target rows', 'source sum', 'target sum', ''];
  const width = head.map((h, i) => Math.max(h.length, ...rows.map((x) => (x[i] as string).length)));
  const line = (cells: string[]) =>
    cells
      .map((c, i) => (i === cells.length - 1 ? c : c.padEnd(width[i] as number)))
      .join('  ')
      .trimEnd();
  return [
    line(head),
    ...rows.map(line),
    '',
    ...r.checks.map(
      (c) =>
        `${c.ok ? 'ok      ' : 'FAILED  '}${c.name}${c.ok ? '' : `: ${c.problems.join('; ')}`}`,
    ),
    '',
    r.ok ? 'verify: the target holds the same data' : 'verify: MISMATCH, the target is not ready',
  ].join('\n');
}
