// sqlite-only: raw SQLite handle (sqliteClient)
// Raw-database helpers of the cross-user matrix: a digest of every table, and a rolled-back transaction around an attack. Test support
// (the portability guard allows raw handles in `testing.ts` files, like mcp/testing.ts); nothing here ships.

import { sqliteClient } from '../../db/sqlite.js';
import type { TestServer } from '../harness.js';

// ---- database digest and the savepoint ----

const SKIP_TABLE = /(^sqlite_|_fts|^__drizzle)/;
/** Columns that change by merely being used. */
const PROJECT: Record<string, string> = {
  sessions: 'token_hash, user_id, created_ms, expires_ms',
};

export type Digest = Map<string, Set<string>>;

export function digest(srv: TestServer): Digest {
  const raw = sqliteClient(srv.ctx.db);
  const tables = (
    raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as {
      name: string;
    }[]
  )
    .map((t) => t.name)
    .filter((n) => !SKIP_TABLE.test(n));
  const out: Digest = new Map();
  for (const t of tables) {
    const cols = PROJECT[t] ?? '*';
    const rows = raw.prepare(`SELECT ${cols} FROM "${t}"`).all();
    out.set(t, new Set(rows.map((r) => JSON.stringify(r))));
  }
  return out;
}

/**
 * Rows that vanished or changed, and rows that appeared, between two digests. `ignoreUser` leaves out every row that carries that
 * `user_id`, and the account's own `users` row (the attacker's own rows, which a legitimate write of its own may change).
 */
export function diff(before: Digest, after: Digest, ignoreUser?: string) {
  const lost: string[] = [];
  const added: string[] = [];
  const skip = (table: string, row: string) => {
    if (ignoreUser === undefined) return false;
    const r = JSON.parse(row) as { user_id?: string; id?: string };
    return r.user_id === ignoreUser || (table === 'users' && r.id === ignoreUser);
  };
  for (const [table, rows] of before) {
    const now = after.get(table) ?? new Set<string>();
    for (const r of rows)
      if (!now.has(r) && !skip(table, r)) lost.push(`${table}: ${r.slice(0, 160)}`);
    for (const r of now)
      if (!rows.has(r) && !skip(table, r)) added.push(`${table}: ${r.slice(0, 160)}`);
  }
  return { lost, added };
}

const UNDO = new Error('rolled back on purpose');

/**
 * Runs `fn` inside a transaction and rolls it back: an attack that works leaves nothing behind for the next test. The
 * transaction is the facade's (M11): `app.request` runs in this async context, so the app's own transactions nest as
 * savepoints under it, as they nested under the raw SAVEPOINT this used before (a raw BEGIN would now collide).
 */
export async function rolledBack<T>(
  srv: TestServer,
  on: boolean,
  fn: () => Promise<T>,
): Promise<T> {
  if (!on) return fn();
  let out: { value: T } | undefined;
  try {
    await srv.ctx.db.tx(async () => {
      out = { value: await fn() };
      throw UNDO;
    });
  } catch (e) {
    if (e !== UNDO) throw e;
  }
  return (out as { value: T }).value;
}
