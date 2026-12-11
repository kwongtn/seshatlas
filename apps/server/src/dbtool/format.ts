// The portable dump format, version 1 (ADR-0145): neutral values, one canonical JSON line per row, the manifest. Also
// the checks every value passes on its way out of a database or a dump file. No message here ever carries a value:
// rows are named by table, ordinal and their opaque id columns only.
import { readFile } from 'node:fs/promises';
import { wellFormed } from '@seshatlas/core';
import { z } from 'zod';
import type { Kind, TableSpec } from './columns.js';

export type Backend = 'sqlite' | 'pg';
/** A value in a dump row: text and JSON text as strings, integers and reals as numbers, booleans, null. */
export type Value = string | number | boolean | null;
export type Row = Value[];

export const FORMAT = 'seshatlas-dump';
export const FORMAT_VERSION = 1;

export type DbToolCode =
  | 'SCHEMA'
  | 'LOCALE'
  | 'INTEGRITY'
  | 'UNFIT'
  | 'KEY_ORDER'
  | 'NOT_EMPTY'
  | 'INTERRUPTED'
  | 'EXISTS'
  | 'DUMP'
  | 'FORMAT_VERSION'
  | 'LOAD'
  | 'REINDEX'
  | 'ENDPOINT'
  | 'SERVER_RUNNING'
  | 'PREFLIGHT'
  | 'BACKUP';

/** A refusal of the tool. The message names tables, columns, files and counts, never a value. */
export class DbToolError extends Error {
  override readonly name = 'DbToolError';
  constructor(
    readonly code: DbToolCode,
    message: string,
  ) {
    super(message);
  }
}

const LONE_SURROGATE = /\p{Cs}/u;
const illFormed = (s: string) => s.includes('\0') || LONE_SURROGATE.test(s);

/** Whether a string or an object key anywhere in a parsed JSON document is ill-formed (NUL, lone surrogate). A stack, not recursion: a document may be deep. */
function illFormedJson(doc: unknown): boolean {
  const todo = [doc];
  while (todo.length) {
    const v = todo.pop();
    if (typeof v === 'string') {
      if (illFormed(v)) return true;
    } else if (Array.isArray(v)) {
      for (const x of v) todo.push(x);
    } else if (v !== null && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (illFormed(k)) return true;
        todo.push(x);
      }
    }
  }
  return false;
}

/** What is wrong with one value of a column, in words without the value; undefined when it is fine. */
export function problemOf(
  kind: Kind,
  notNull: boolean,
  v: unknown,
  from: Backend | 'dump',
): string | undefined {
  if (v === undefined) return 'is missing';
  if (v === null) return notNull ? 'is null in a NOT NULL column' : undefined;
  switch (kind) {
    case 'text':
    case 'json-text':
      if (typeof v !== 'string') return 'is not text';
      if (v.includes('\0')) return 'holds a NUL character, which PostgreSQL cannot store';
      if (LONE_SURROGATE.test(v)) return 'is not well-formed Unicode (a lone surrogate)';
      if (kind === 'json-text') {
        let doc: unknown;
        try {
          doc = JSON.parse(v);
        } catch {
          return 'is not valid JSON';
        }
        // A raw NUL or surrogate is refused above, so one inside a parsed string or key was spelled as an escape (\u0000, \ud800): the
        // row parses and SQLite keeps it, but every `doc::jsonb` over it fails on PostgreSQL (22P05, 22P02). No `\u` in the text, no escape.
        if (v.includes('\\u') && illFormedJson(doc))
          return "holds a NUL or a lone surrogate in a JSON string or key, which PostgreSQL's jsonb refuses";
      }
      return undefined;
    case 'int':
      return typeof v === 'number' && Number.isSafeInteger(v)
        ? undefined
        : 'is not an integer between -(2^53 - 1) and 2^53 - 1';
    case 'bool':
      return (from === 'sqlite' ? v === 0 || v === 1 : typeof v === 'boolean')
        ? undefined
        : 'is not a boolean';
    case 'real':
      return typeof v === 'number' && Number.isFinite(v) ? undefined : 'is not a finite number';
  }
}

/** The neutral form of a checked value: SQLite's 0/1 booleans become false/true. */
export const neutral = (kind: Kind, v: unknown, from: Backend | 'dump'): Value =>
  kind === 'bool' && from === 'sqlite' && v !== null ? v === 1 : (v as Value);

/** The value bound into a statement on `backend`: better-sqlite3 binds no booleans. */
export const toParam = (backend: Backend, kind: Kind, v: Value): Value =>
  kind === 'bool' && backend === 'sqlite' && v !== null ? (v ? 1 : 0) : v;

/**
 * An escaped NUL or an unpaired surrogate escape inside a JSON string or key, found left to right: `\\u0000` (an escaped
 * backslash, then text) is consumed as the backslash pair it is, never read as an escape. A valid pair (high escape then low
 * escape) is kept, a lone half becomes `\ufffd`, an escaped NUL goes: what `wellFormed` does to a string, written on the
 * escapes so that every other byte of the document stays as it was.
 */
const ILL_FORMED_ESCAPE =
  /\\u(d[89ab][0-9a-f]{2})\\u(d[c-f][0-9a-f]{2})|\\u(d[89a-f][0-9a-f]{2})|\\u0000|\\[\s\S]/gi;

/** The JSON text with its ill-formed escapes mended; the same text when it holds none. */
export const mendJsonEscapes = (json: string): string =>
  json.replace(ILL_FORMED_ESCAPE, (m, hi?: string, _lo?: string, lone?: string) =>
    hi ? m : lone ? '\\ufffd' : m.toLowerCase() === '\\u0000' ? '' : m,
  );

/**
 * What `--clean` makes of a cell PostgreSQL would refuse (ADR-0151): `wellFormed` of the packages/core search code (an unpaired
 * surrogate becomes U+FFFD, U+0000 goes) on text, and on a JSON document the same for every string and key, written as an
 * edit of the offending escapes only. Undefined when the cell is not text. The caller decides whether the result is fit.
 */
export function mend(kind: Kind, v: unknown): string | undefined {
  if (typeof v !== 'string' || (kind !== 'text' && kind !== 'json-text')) return undefined;
  const text = wellFormed(v);
  return kind === 'json-text' ? mendJsonEscapes(text) : text;
}

/**
 * The cells `--clean` mended, each named once by its row and column (never by value): the copy reads the source twice (the load,
 * then verify) and both reads mend alike, so the same cell is added again and is kept once.
 */
export class CleanReport {
  private readonly cells = new Set<string>();
  add(line: string): void {
    this.cells.add(line);
  }
  get size(): number {
    return this.cells.size;
  }
  lines(): string[] {
    return [...this.cells];
  }
  /** What was mended in one table: the lines name the table first (`rowRef`). */
  forTable(table: string): string[] {
    return this.lines().filter((l) => l.startsWith(`${table} row `));
  }
}

/** Key columns whose values are generated identifiers, not anything a person wrote (tag names, aliases, token hashes). */
const OPAQUE_COLUMN = /^(?:id|seq)$|_id$/;
const OPAQUE_VALUE = /^[\w.:-]{1,64}$/;

/** "tags row 12 in key order (user_id 01J..., name not shown)": names a row without a value a person wrote. */
export function rowRef(spec: TableSpec, row: readonly unknown[] | undefined, ordinal: number) {
  const parts = spec.key.map((k) => {
    const v = row?.[spec.columns.findIndex((c) => c.name === k)];
    const shown =
      OPAQUE_COLUMN.test(k) &&
      (typeof v === 'number' || (typeof v === 'string' && OPAQUE_VALUE.test(v)));
    return shown ? `${k} ${v}` : `${k} not shown`;
  });
  return `${spec.name} row ${ordinal} in key order (${parts.join(', ')})`;
}

/**
 * One row read from a database, checked and made neutral. `report` collects problems instead of throwing. With `clean`, a cell
 * that is text, is not part of the key and that `mend` makes fit is mended and noted in `clean` instead of refused: a key is
 * what rows are ordered, resumed and matched by, so a key that needs mending stays a refusal.
 */
export function decodeRow(
  spec: TableSpec,
  raw: Record<string, unknown>,
  from: Backend,
  ordinal: number,
  report?: (problem: string) => void,
  clean?: CleanReport,
): Row {
  const row = spec.columns.map((c) => raw[c.name]);
  return spec.columns.map((c, i) => {
    let problem = problemOf(c.kind, c.notNull, row[i], from);
    if (problem && clean && !spec.key.includes(c.name)) {
      const fixed = mend(c.kind, row[i]);
      if (fixed !== undefined && !problemOf(c.kind, c.notNull, fixed, from)) {
        clean.add(`${rowRef(spec, row, ordinal)}: ${c.name}`);
        row[i] = fixed;
        problem = undefined;
      }
    }
    if (problem) {
      const msg = `${rowRef(spec, row, ordinal)}: ${c.name} ${problem}`;
      if (!report) throw new DbToolError('UNFIT', msg);
      report(msg);
      return null;
    }
    return neutral(c.kind, row[i], from);
  });
}

/** The canonical line of a row: compact JSON, values in schema column order. A dump file is these lines, each + "\n". */
export const encodeLine = (row: Row): string => JSON.stringify(row);

/** One line of a dump file, checked against the table's columns. `where` is "readings.ndjson line 12". */
export function decodeLine(spec: TableSpec, line: string, where: string, ordinal: number): Row {
  let row: unknown;
  try {
    row = JSON.parse(line);
  } catch {
    // V8 quotes the input in its message: never pass it on
    throw new DbToolError('DUMP', `${where} is not valid JSON`);
  }
  if (!Array.isArray(row) || row.length !== spec.columns.length)
    throw new DbToolError(
      'DUMP',
      `${where} is not an array of ${spec.columns.length} values (the columns of ${spec.name})`,
    );
  spec.columns.forEach((c, i) => {
    const problem = problemOf(c.kind, c.notNull, row[i], 'dump');
    if (problem)
      throw new DbToolError(
        'UNFIT',
        `${where}, ${rowRef(spec, row, ordinal)}: ${c.name} ${problem}`,
      );
  });
  return row as Row;
}

const hex64 = z.string().regex(/^[0-9a-f]{64}$/);
const name = z.string().regex(/^[a-z][a-z0-9_]*$/);

const ManifestTable = z.object({
  name,
  file: z.string().regex(/^[a-z][a-z0-9_]*\.ndjson$/),
  columns: z.array(name),
  key: z.array(name),
  rows: z.number().int().nonnegative(),
  /** sha256 of the file's bytes. The file is the canonical lines, so it equals `checksum`. */
  sha256: hex64,
  /** The table checksum (ADR-0145): sha256 of the canonical lines in key order, comparable with a live database. */
  checksum: hex64,
});

const Manifest = z.object({
  format: z.literal(FORMAT),
  format_version: z.literal(FORMAT_VERSION),
  tool_version: z.string(),
  source_backend: z.enum(['sqlite', 'pg']),
  schema_hash: hex64,
  /** In load order, parents first. */
  tables: z.array(ManifestTable),
  /** The largest value of each identity column, `table.column`; null for an empty table. */
  sequences: z.record(z.string(), z.number().int().nullable()),
  /** Tables of the schema that are not in the dump, with the reason. */
  excluded: z.record(z.string(), z.string()),
});

export type ManifestTable = z.infer<typeof ManifestTable>;
export type Manifest = z.infer<typeof Manifest>;

/** Reads and checks `manifest.json`. A newer format version, or anything that is not a dump of this format, is refused. */
export async function readManifest(file: string): Promise<Manifest> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    throw new DbToolError('DUMP', 'the dump folder has no readable manifest.json');
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new DbToolError('DUMP', 'manifest.json is not valid JSON');
  }
  const head = data as { format?: unknown; format_version?: unknown } | null;
  if (head?.format !== FORMAT)
    throw new DbToolError('DUMP', 'manifest.json is not a Seshatlas dump');
  if (head.format_version !== FORMAT_VERSION) {
    const v = Number.isSafeInteger(head.format_version) ? head.format_version : 'unknown';
    throw new DbToolError(
      'FORMAT_VERSION',
      `the dump has format version ${v}; this tool reads version ${FORMAT_VERSION} only`,
    );
  }
  const parsed = Manifest.safeParse(data);
  if (!parsed.success)
    throw new DbToolError(
      'DUMP',
      `manifest.json is not a valid version ${FORMAT_VERSION} manifest (at ${parsed.error.issues[0]?.path.join('.') || 'the top'})`,
    );
  return parsed.data;
}
