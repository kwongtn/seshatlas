// Where rows come from (ADR-0145): a database, read by keyset pagination in key order, or a dump file, read line by line.
// Both hand out checked, neutral rows in batches and refuse rows that do not come in strictly rising byte order of the key.
import { createReadStream } from 'node:fs';
import { basename, join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { type SQL, type SQLChunk, sql } from 'drizzle-orm';
import { isDbError } from '../db/exec.js';
import type { Reader } from './backend.js';
import { compareKeys, Digest, keyOf } from './checksum.js';
import type { TableSpec } from './columns.js';
import {
  type Backend,
  type CleanReport,
  DbToolError,
  decodeLine,
  decodeRow,
  encodeLine,
  type Manifest,
  type Row,
  toParam,
} from './format.js';

export const DEFAULT_BATCH = 500;

/** What the table holds, by the database's own count: it does not go through the readers that copy, export and the digests use. */
export async function countRows(db: Reader, spec: TableSpec): Promise<number> {
  const r = await db.rawRow<{ n: number | string }>(
    sql`SELECT count(*) AS n FROM ${sql.identifier(spec.name)}`,
  );
  return Number(r?.n);
}

/**
 * The page size of a read: the default, or the positive integer asked for. Anything else is the caller's mistake (a `LIMIT 0`
 * read nothing and died on a TypeError after the target had been touched), so it is a RangeError, not a `DbToolError`:
 * verify turns those into a table's problem. Checked at the top of every entry point, before anything is read or written.
 */
export function batchSize(size: number | undefined): number {
  if (size === undefined) return DEFAULT_BATCH;
  if (!Number.isSafeInteger(size) || size < 1)
    throw new RangeError('dbtool: batch must be a positive integer');
  return size;
}

export interface BatchOptions {
  /** Continue after this key (resume). */
  after?: Row | undefined;
  size?: number | undefined;
  /** Rows already read before `after`, so that row ordinals in messages stay true. */
  ordinal?: number | undefined;
  /** Collect problems instead of throwing at the first (the fitness scan). */
  report?: ((problem: string) => void) | undefined;
  /** `--clean`: mend what PostgreSQL would refuse, once per cell noted here (a database read only; ADR-0151). */
  clean?: CleanReport | undefined;
}

export interface RowSource {
  readonly backend: Backend | 'dump';
  batches(spec: TableSpec, opts?: BatchOptions): AsyncGenerator<Row[]>;
}

function orderCheck(spec: TableSpec, report: ((p: string) => void) | undefined) {
  let prev: Row | undefined;
  return (row: Row, ordinal: number) => {
    const key = keyOf(spec, row);
    if (prev && compareKeys(prev, key) >= 0) {
      const msg = `${spec.name}: row ${ordinal} does not come after the row before it in byte order of the key (${spec.key.join(', ')}); the database does not sort text by bytes, or the dump is out of order`;
      if (!report) throw new DbToolError('KEY_ORDER', msg);
      report(msg);
    }
    prev = key;
  };
}

const list = (parts: SQLChunk[]) => sql.join(parts, sql`, `);

/**
 * PostgreSQL's driver (db/pg.ts) refuses a bigint beyond 2^53 for the whole result, naming nothing. When that happens the
 * batch is read again with its integers as text, so the row can be named (and refused) like any other unfit value.
 */
const INT8_RANGE = 'INT8_RANGE';
const asText = (name: string) => `${name}__t`;

/** Reads a table in key order, `WHERE key > last ORDER BY key LIMIT n`; composite keys compare as row values. */
export async function* dbBatches(
  db: Reader,
  spec: TableSpec,
  opts: BatchOptions = {},
): AsyncGenerator<Row[]> {
  const size = batchSize(opts.size);
  const select = (text: boolean) =>
    list(
      spec.columns.map((c) =>
        text && c.kind === 'int'
          ? sql`CAST(${sql.identifier(c.name)} AS text) AS ${sql.identifier(asText(c.name))}`
          : sql.identifier(c.name),
      ),
    );
  const keyCols = spec.key.map((k) => sql.identifier(k));
  const keyKinds = spec.key.map((k) => spec.columns.find((c) => c.name === k)?.kind ?? 'text');
  const keyExpr: SQLChunk =
    keyCols.length === 1 ? (keyCols[0] as SQLChunk) : sql`(${list(keyCols)})`;
  const check = orderCheck(spec, opts.report);
  let after = opts.after;
  let ordinal = opts.ordinal ?? 0;
  for (;;) {
    const bound = after?.map((v, i) => sql`${toParam(db.kind, keyKinds[i] ?? 'text', v)}`);
    const where = bound
      ? sql` WHERE ${keyExpr} > ${bound.length === 1 ? (bound[0] as SQL) : sql`(${list(bound)})`}`
      : sql``;
    const read = (text: boolean) =>
      db.rawRows<Record<string, unknown>>(
        sql`SELECT ${select(text)} FROM ${sql.identifier(spec.name)}${where} ORDER BY ${list(keyCols)} LIMIT ${size}`,
      );
    let raw: Record<string, unknown>[];
    try {
      raw = await read(false);
    } catch (e) {
      if (db.kind !== 'pg' || !isDbError(e) || e.code !== INT8_RANGE) throw e;
      raw = (await read(true)).map((r) => {
        for (const c of spec.columns)
          if (c.kind === 'int')
            r[c.name] = r[asText(c.name)] === null ? null : Number(r[asText(c.name)]);
        return r;
      });
    }
    const rows = raw.map((r) => {
      const row = decodeRow(spec, r, db.kind, ++ordinal, opts.report, opts.clean);
      check(row, ordinal);
      return row;
    });
    if (rows.length) yield rows;
    if (raw.length < size) return;
    after = keyOf(spec, rows[rows.length - 1] as Row);
    if (after.includes(null)) {
      // an unfit key: the next page cannot be asked for. Collected for the fitness scan, otherwise refused: returning here
      // would end the copy, and verify's own reads, at the same row and call the table complete.
      const msg = `${spec.name}: the scan of this table stops after row ${ordinal}, whose key is unfit`;
      if (!opts.report) throw new DbToolError('UNFIT', msg);
      opts.report(msg);
      return;
    }
  }
}

/**
 * The longest line `lines` reads, in characters. One canonical line is one row: the largest text a row holds is a few MB, so
 * this is far above any real dump, and below what would exhaust the memory of the process on a crafted one.
 */
export const MAX_LINE = 64 * 1024 * 1024;

/**
 * Every line of a text file, split on "\n" only. Not `readline`: it also splits on U+2028 and U+2029, which JSON.stringify
 * leaves as they are inside a string, so a canonical line holding one would be cut in two. Only the newly read text is
 * searched for the newline, and the start of an unfinished line is kept as pieces, so a long line costs its length once,
 * not once per chunk; a line over `max` characters is refused while it is still being read.
 */
export async function* lines(file: string, max = MAX_LINE): AsyncGenerator<string> {
  const decoder = new StringDecoder('utf8');
  let held: string[] = [];
  let heldLength = 0;
  const tooLong = () =>
    new DbToolError('DUMP', `${basename(file)} has a line longer than ${max} characters`);
  for await (const chunk of createReadStream(file)) {
    const text = decoder.write(chunk as Buffer);
    let from = 0;
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', from)) {
      const line = held.length ? held.join('') + text.slice(from, i) : text.slice(from, i);
      held = [];
      heldLength = 0;
      if (line.length > max) throw tooLong();
      yield line;
      from = i + 1;
    }
    const tail = text.slice(from);
    if (tail) {
      held.push(tail);
      heldLength += tail.length;
      if (heldLength > max) throw tooLong();
    }
  }
  const last = held.join('') + decoder.end();
  if (last) yield last;
}

/** Reads a table's dump file; rows at or before `after` are skipped. */
export async function* dumpBatches(
  dir: string,
  manifest: Manifest,
  spec: TableSpec,
  opts: BatchOptions = {},
): AsyncGenerator<Row[]> {
  const entry = manifest.tables.find((t) => t.name === spec.name);
  if (!entry) throw new DbToolError('DUMP', `the dump has no ${spec.name} table`);
  const size = batchSize(opts.size);
  const check = orderCheck(spec, opts.report);
  let batch: Row[] = [];
  let n = 0;
  for await (const line of lines(join(dir, entry.file))) {
    n++;
    const row = decodeLine(spec, line, `${entry.file} line ${n}`, n);
    check(row, n);
    if (opts.after && compareKeys(keyOf(spec, row), opts.after) <= 0) continue;
    batch.push(row);
    if (batch.length === size) {
      yield batch;
      batch = [];
    }
  }
  if (batch.length) yield batch;
}

/** The rows of a database; with `clean` every read of it, the copy's and verify's, mends the same cells (ADR-0151). */
export const dbSource = (db: Reader, clean?: CleanReport): RowSource => ({
  backend: db.kind,
  batches: (spec, opts) => dbBatches(db, spec, clean ? { ...opts, clean } : opts),
});

export const dumpSource = (dir: string, manifest: Manifest): RowSource => ({
  backend: 'dump',
  batches: (spec, opts) => dumpBatches(dir, manifest, spec, opts),
});

/** Row count and table checksum of one table, read in full from a source. */
export async function digestOf(
  source: RowSource,
  spec: TableSpec,
  size = DEFAULT_BATCH,
): Promise<{ rows: number; checksum: string }> {
  const digest = new Digest();
  for await (const batch of source.batches(spec, { size }))
    for (const r of batch) digest.add(encodeLine(r));
  return { rows: digest.rows, checksum: digest.hex() };
}
