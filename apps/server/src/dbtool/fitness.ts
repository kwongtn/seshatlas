// The checks before a copy (plan 3.2 step 2, ADR-0145): each a named check with plain messages that name tables, rows
// and columns, never a value. `copy` and `importDump` run the cheap ones themselves and refuse; `preflight` runs them
// all and lists every problem (the dry run).
import { sql } from 'drizzle-orm';
import type { Db } from '../db/exec.js';
import { localeProblem, type Reader } from './backend.js';
import { TABLES } from './columns.js';
import type { CleanReport } from './format.js';
import { copyOrder } from './order.js';
import { catalogLines, schemaDiff, schemaLines } from './schema-hash.js';
import { dbBatches } from './source.js';

export type SourceDb = Reader & Pick<Db, 'integrityCheck'>;

/**
 * The data fitness scan of a source: the storage's own checks (SQLite integrity and foreign keys), then every value of
 * every copied table against its column's kind (type, NUL, lone surrogates, JSON that parses, integers within 2^53),
 * and the key order. Returns at most `limit` problems; empty when the source can be copied.
 */
export async function fitness(
  db: SourceDb,
  opts: {
    keepSessions?: boolean | undefined;
    limit?: number | undefined;
    batch?: number | undefined;
    clean?: CleanReport | undefined;
  } = {},
): Promise<string[]> {
  const limit = opts.limit ?? 100;
  const problems = [...(await db.integrityCheck())];
  for (const spec of copyOrder(opts)) {
    if (problems.length >= limit) break;
    for await (const _ of dbBatches(db, spec, {
      size: opts.batch,
      report: (p) => problems.push(p),
      clean: opts.clean,
    }))
      if (problems.length >= limit) break;
  }
  return problems.slice(0, limit);
}

/** The schema tables that hold rows, as one message; empty when the database is empty. */
export async function filledTables(db: Reader): Promise<string[]> {
  const filled: string[] = [];
  for (const t of TABLES)
    if (await db.rawRow(sql`SELECT 1 AS x FROM ${sql.identifier(t.name)} LIMIT 1`))
      filled.push(t.name);
  if (!filled.length) return [];
  const some = filled.slice(0, 5).join(', ') + (filled.length > 5 ? ', ...' : '');
  return [
    `the target already holds rows in ${filled.length} tables (${some}); a copy goes only into an empty database`,
  ];
}

export interface Check {
  name: string;
  ok: boolean;
  problems: string[];
}

export const check = (name: string, problems: (string | undefined)[]): Check => {
  const found = problems.filter((p): p is string => !!p);
  return { name, ok: found.length === 0, problems: found };
};

/**
 * Every check of a copy from `source` to `target` (or of an export when there is no target), without writing anything.
 * Stopping the server and taking a backup first are the caller's (the CLI's) steps.
 */
export async function preflight(
  source: SourceDb,
  target?: Reader & Pick<Db, 'ping'>,
  opts: {
    keepSessions?: boolean | undefined;
    limit?: number | undefined;
    clean?: CleanReport | undefined;
  } = {},
): Promise<Check[]> {
  const want = schemaLines();
  const checks = [
    check('source schema', schemaDiff(want, await catalogLines(source))),
    check('source text order', [await localeProblem(source)]),
  ];
  if (target) {
    const reachable = await target.ping().then(
      () => true,
      () => false,
    );
    checks.push(check('target reachable', [reachable ? undefined : 'the target does not answer']));
    if (reachable)
      checks.push(
        check('target schema', schemaDiff(want, await catalogLines(target))),
        check('target text order', [await localeProblem(target)]),
        check('target empty', await filledTables(target)),
      );
  }
  checks.push(check('source data fitness', await fitness(source, opts)));
  return checks;
}
