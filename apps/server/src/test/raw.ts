// Raw SQL for the test helpers that must run on both backends (docs/handoffs/m11-contracts.md section 11). A helper
// keeps taking the text the SQLite tests always wrote, `?` placeholders included; here each `?` becomes a bound parameter
// of a Drizzle `sql`, which the facade's raw variants run on SQLite and on PostgreSQL alike. Write the text portably:
// no `rowid`, no `sqlite_master`, lower-case aliases, `ORDER BY` on a real column.
import { type SQL, sql } from 'drizzle-orm';
import type { Exec } from '../db/exec.js';

/** `text` with every `?` bound to the next argument. A `?` inside a string literal would be miscounted: it throws. */
export function bound(text: string, args: readonly unknown[]): SQL {
  const parts = text.split('?');
  if (parts.length - 1 !== args.length)
    throw new Error(`${parts.length - 1} placeholders but ${args.length} arguments`);
  return sql.join(
    parts.map((part, i) => (i < args.length ? sql`${sql.raw(part)}${args[i]}` : sql.raw(part))),
  );
}

/**
 * The rows of a raw SELECT. A boolean column comes back as true/false from PostgreSQL and as 1/0 from SQLite; the tests
 * that read raw rows pin the integers, so booleans become integers here and the same assertion holds on both.
 */
export const rowsOf = async <T = Record<string, unknown>>(
  db: Exec,
  text: string,
  ...args: unknown[]
): Promise<T[]> =>
  (await db.rawRows<Record<string, unknown>>(bound(text, args))).map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [k, typeof v === 'boolean' ? Number(v) : v]),
    ),
  ) as T[];
