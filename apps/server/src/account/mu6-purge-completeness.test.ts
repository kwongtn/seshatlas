// sqlite-only: raw SQLite handle (sqliteClient)
// MU.6b guard: deleting an account leaves no row of it in ANY table (docs/ideas/multi-user.md T18, ADR-0116). The tables are read from the
// drizzle objects in db/schema.ts, not from a list, so a new table forces a decision: it must carry a `user_id`, point (by a foreign key)
// at a table that does, or be named below with a reason. The rows of account A are snapshotted BEFORE the purge (a dangling child cannot
// be found by a join afterwards), `purgeAccount` runs for real (outside any SAVEPOINT: `wal_checkpoint(TRUNCATE)` needs that), and the
// test fails naming each table that still holds a row of A. Account B's rows and every row of the instance stay as they were.

import { shortId } from '@seshatlas/core';
import { is } from 'drizzle-orm';
import { getTableConfig, type SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as schema from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { pinClock } from '../mcp/fixtures-a.js';
import { recordScopeUse } from '../oauth/permissions.js';
import { purgeAccount } from '../people/purge.js';
import { buildWorld, type World } from '../test/cross-user/run.js';
import { PASSPHRASE } from '../test/harness.js';

/** Tables no account owns. A new one is a decision: add it here with the reason, or give it a `user_id` or a foreign key. */
const GLOBAL: Record<string, string> = {
  packs: 'the instance catalog: built-ins and admin imports, installed once for everybody',
  instance_settings: 'the instance row (one, id `instance`)',
};
/** Tables with no foreign key chain to a user whose rows are still found, with how. */
const SPECIAL = new Set(['context_snapshots', 'invites']);
/** A table the seed may leave without a row of A; the reason must be true. */
const MAY_BE_EMPTY: Record<string, string> = {
  identities:
    'the OIDC seam: nothing writes it before SSO exists (a row is inserted below all the same)',
};

const tables = (Object.values(schema) as unknown[])
  .filter((t): t is SQLiteTable => is(t, SQLiteTable))
  .map((t) => getTableConfig(t));
type Cfg = ReturnType<typeof getTableConfig>;
const cfgByName = new Map<string, Cfg>(tables.map((c) => [c.name, c]));

type Row = Record<string, unknown>;
const q = (s: string) => `"${s}"`;

interface Classified {
  /** How the table is tied to the account, for the failure message and the review. */
  how: 'user_id' | 'fk-user' | 'child' | 'special' | 'root';
  /** The account's rows, read now (before the purge). */
  rows: Row[];
}

let w: World;
const raw = () => sqliteClient(w.srv.ctx.db);

beforeAll(async () => {
  pinClock();
  w = await buildWorld({ SESHATLAS_MAX_USERS: '10' });
}, 180_000);
afterAll(async () => {
  vi.useRealTimers();
  await w?.srv.close();
});

const all = (t: string): Row[] =>
  raw()
    .prepare(`SELECT * FROM ${q(t)}`)
    .all() as Row[];

/** Where each table's rows of `who` are, by the schema alone. Unclassifiable tables are returned in `unknown`. */
function classify(userId: string): { by: Map<string, Classified>; unknown: string[] } {
  const by = new Map<string, Classified>();
  const colNames = (c: Cfg) => c.columns.map((x: SQLiteColumn) => x.name);
  by.set('users', { how: 'root', rows: all('users').filter((r) => r.id === userId) });
  // direct: a `user_id` column, or any foreign key to `users` (invites.created_by)
  for (const c of tables) {
    if (c.name === 'users' || SPECIAL.has(c.name)) continue;
    if (colNames(c).includes('user_id'))
      by.set(c.name, { how: 'user_id', rows: all(c.name).filter((r) => r.user_id === userId) });
  }
  // special: invites (created_by is a foreign key; used_by is plain text; a reset link names the account in its id) and the polymorphic snapshots
  const inv = cfgByName.get('invites');
  if (inv)
    by.set('invites', {
      how: 'special',
      rows: all('invites').filter(
        (r) =>
          r.created_by === userId ||
          r.used_by === userId ||
          String(r.id).startsWith(`reset.${userId}.`),
      ),
    });
  // child tables: a foreign key into a table already classified (to a fixed point)
  let progress = true;
  const pending = () =>
    tables.filter((c) => c.name !== 'context_snapshots' && !by.has(c.name) && !GLOBAL[c.name]);
  while (progress) {
    progress = false;
    for (const c of pending()) {
      const parents = c.foreignKeys
        .map((fk) => fk.reference())
        .filter((r) => by.has(getTableConfig(r.foreignTable).name));
      if (!parents.length) continue;
      const rows = all(c.name).filter((row) =>
        parents.some((p) => {
          const parent = by.get(getTableConfig(p.foreignTable).name);
          const mine = p.columns[0]?.name ?? '';
          const theirs = p.foreignColumns[0]?.name ?? '';
          return (
            row[mine] !== null &&
            row[mine] !== undefined &&
            parent?.rows.some((pr) => pr[theirs] === row[mine])
          );
        }),
      );
      by.set(c.name, { how: 'child', rows });
      progress = true;
    }
  }
  // an app nobody approved whose requests are all this account's goes with it (its name was shown on this account's consent page)
  const asked = by.get('oauth_requests')?.rows ?? [];
  const requestsOfOthers = all('oauth_requests').filter((r) => r.user_id !== userId);
  const clients = by.get('oauth_clients');
  if (clients)
    for (const c of all('oauth_clients'))
      if (
        c.user_id === null &&
        asked.some((r) => r.client_id === c.id) &&
        !requestsOfOthers.some((r) => r.client_id === c.id)
      )
        clients.rows.push(c);
  // polymorphic snapshots: the owner is a reading or an entity of the account
  const readings = by.get('readings')?.rows ?? [];
  const entities = by.get('entities')?.rows ?? [];
  by.set('context_snapshots', {
    how: 'special',
    rows: all('context_snapshots').filter(
      (r) =>
        (r.owner_type === 'reading' && readings.some((x) => x.id === r.owner_id)) ||
        (r.owner_type === 'entity' && entities.some((x) => x.id === r.owner_id)),
    ),
  });
  const unknown = tables.map((c) => c.name).filter((n) => !by.has(n) && !GLOBAL[n]);
  return { by, unknown };
}

const keyOf = (table: string, r: Row): string => {
  const c = cfgByName.get(table);
  const pk = [
    ...(c?.columns.filter((x) => x.primary).map((x) => x.name) ?? []),
    ...(c?.primaryKeys.flatMap((p) => p.columns.map((x) => x.name)) ?? []),
  ];
  return JSON.stringify(pk.length ? pk.map((k) => r[k]) : r);
};

describe('purgeAccount leaves no row of the account in any table', () => {
  it('every table of the schema is classified: a new table forces a decision', () => {
    const { unknown } = classify(w.A.userId);
    expect(
      unknown,
      `tables the purge guard cannot classify (give them a user_id, a foreign key into a user table, or name them in GLOBAL with the reason): ${unknown.join(', ')}`,
    ).toEqual([]);
    // every table the database really has (hand-written migrations too) is a drizzle object, an FTS table, or the migration log
    const real = (
      raw()
        .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
        .all() as { name: string }[]
    ).map((t) => t.name);
    const extra = real.filter(
      (n) =>
        !cfgByName.has(n) && !/^(readings_fts|entities_fts)(_|$)/.test(n) && !/^__drizzle/.test(n),
    );
    expect(
      extra,
      `tables in the database that db/schema.ts does not declare: ${extra.join(', ')}`,
    ).toEqual([]);
    for (const n of Object.keys(GLOBAL))
      expect(cfgByName.has(n), `GLOBAL names a table that is gone: ${n}`).toBe(true);
  });

  it('a purge removes every row of A (snapshot before, no dangling child), and B and the instance are untouched', async () => {
    const { srv, A, B } = w;
    // rows the seed does not make: a login-less identity row, an invitation A used, a reset link for A made by an administrator
    const C = await srv.addUser({ name: 'Cy', username: 'cy', role: 'admin' });
    raw()
      .prepare(`INSERT INTO identities (user_id, provider, subject) VALUES (?, 'oidc', ?)`)
      .run(A.userId, 'subject-of-A');
    await C.ok(C.post(`/api/people/${A.userId}/reset-link`, { passphrase: PASSPHRASE }), 201);
    await A.client.ok(A.client.post('/api/people/invites', { role: 'member' }), 201);
    raw()
      .prepare(
        `INSERT INTO invites (id, token_hash, role, created_by, created_at, expires_ms, used_at, used_by) VALUES (?, ?, 'member', ?, ?, 1, ?, ?)`,
      )
      .run(
        'used-by-A',
        'hash-used-by-A',
        C.userId,
        '2026-11-19T00:00:00Z',
        '2026-11-19T00:00:00Z',
        A.userId,
      );

    // a tombstone (A purges a reading of its own), a pseudonym counter and a used scope of its app
    await A.client.ok(
      A.client.post(`/api/readings/${A.ids.reading_trashed}/purge`, {
        confirm: shortId(A.ids.reading_trashed),
      }),
    );
    raw()
      .prepare(`INSERT INTO pseudonym_counters (user_id, type, next) VALUES (?, 'person', 3)`)
      .run(A.userId);
    await recordScopeUse(srv.ctx, A.ids.app_oauth, ['readings:read']);

    const mine = classify(A.userId);
    expect(mine.unknown).toEqual([]);
    // the guard is not vacuous: every classified table holds a row of A (or says why not)
    const empty = [...mine.by]
      .filter(([n, c]) => c.rows.length === 0 && !MAY_BE_EMPTY[n])
      .map(([n]) => n);
    expect(
      empty,
      `no row of A in: ${empty.join(', ')} (extend the seed, or name the table in MAY_BE_EMPTY with a reason)`,
    ).toEqual([]);

    const bBefore = classify(B.userId);
    const everyRowBefore = new Map(tables.map((c) => [c.name, all(c.name)]));
    const ftsBefore = (t: string) =>
      (raw().prepare(`SELECT rowid AS id FROM ${t}`).all() as { id: number }[]).length;
    expect(ftsBefore('readings_fts')).toBeGreaterThan(0);

    await purgeAccount(srv.ctx, A.userId);

    // 1. no row of A is left, naming each table
    const still: string[] = [];
    for (const [name, c] of mine.by) {
      const keys = new Set(c.rows.map((r) => keyOf(name, r)));
      const left = all(name).filter((r) => keys.has(keyOf(name, r)));
      if (left.length) still.push(`${name} (${c.how}): ${left.length}`);
    }
    expect(still, `rows of the deleted account that are still there: ${still.join('; ')}`).toEqual(
      [],
    );
    // the same read again with the rules of the schema: nothing owned by A is classified any more
    const after = classify(A.userId);
    const leftAfter = [...after.by].filter(([, c]) => c.rows.length).map(([n]) => n);
    expect(leftAfter).toEqual([]);

    // 2. A's id or canary appears in no value of any table (rows that merely name it, like an audit target, count)
    const needles = [A.userId, ...A.canaries];
    const found: string[] = [];
    for (const t of [...tables.map((c) => c.name), 'readings_fts', 'entities_fts'])
      for (const r of all(t)) {
        // an administrator's own trail keeps the opaque id of the account it acted on (reset, role, quota, purge lines): ids and codes
        // only, never a name (T18, ADR-0116); the name is checked below
        if (
          t === 'audit_events' &&
          /^(account|invite)\./.test(String(r.action)) &&
          r.user_id !== A.userId
        ) {
          expect(JSON.stringify(r), 'an administrator audit line names the person').not.toMatch(
            /\bada\b/i,
          );
          continue;
        }
        const hit = needles.find((n) => JSON.stringify(r).includes(n));
        if (hit) found.push(`${t}: ${hit} in ${JSON.stringify(r).slice(0, 200)}`);
      }
    expect(
      found,
      `values of the deleted account still in the database:\n${found.join('\n')}`,
    ).toEqual([]);

    // 3. the search index: no row without its reading or entity
    for (const [fts, table] of [
      ['readings_fts', 'readings'],
      ['entities_fts', 'entities'],
    ] as const) {
      const orphans = raw()
        .prepare(`SELECT rowid AS id FROM ${fts} WHERE rowid NOT IN (SELECT seq FROM ${table})`)
        .all();
      expect(orphans, `${fts} keeps a row of a purged record`).toEqual([]);
    }

    // 4. B is untouched row for row, and nothing of the instance changed but A's rows
    const bAfter = classify(B.userId);
    for (const [name, c] of bBefore.by)
      expect(
        new Set(bAfter.by.get(name)?.rows.map((r) => JSON.stringify(r))),
        `B in ${name}`,
      ).toEqual(new Set(c.rows.map((r) => JSON.stringify(r))));
    const gone = new Map(
      [...mine.by].map(([n, c]) => [n, new Set(c.rows.map((r) => keyOf(n, r)))]),
    );
    for (const c of tables) {
      const before = everyRowBefore.get(c.name) ?? [];
      const now = new Set(all(c.name).map((r) => JSON.stringify(r)));
      const dropped = before.filter((r) => !now.has(JSON.stringify(r)));
      const foreign = dropped.filter((r) => !gone.get(c.name)?.has(keyOf(c.name, r)));
      expect(foreign.length, `${c.name}: rows that are not A's disappeared or changed`).toBe(0);
      const born = [...now].length - (before.length - dropped.length);
      expect(born, `${c.name}: rows appeared`).toBe(0);
    }
  }, 180_000);
});
