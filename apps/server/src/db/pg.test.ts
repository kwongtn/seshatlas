// The facade on PostgreSQL 19 (ADR-0138, docs/handoffs/m11-contracts.md section 9). The first part is one body of
// builder code, typed against the SQLite tables, run on both backends with the table objects swapped: SQLite always,
// PostgreSQL when SESHATLAS_TEST_DATABASE_URL is set (it creates its own scratch database there and drops it). The
// rest is what only PostgreSQL has: SQLSTATEs, a killed backend, the integer parsers.
import { inspect } from 'node:util';
import { and, count, DrizzleQueryError, eq, inArray, isNull, like, max, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PG_MIGRATIONS } from '../../scripts/pg-parity.js';
import {
  type Db,
  DbError,
  type Exec,
  isForeignKeyViolation,
  isNotNullViolation,
  isRetryable,
  isUniqueViolation,
  uniqueViolationOn,
} from './exec.js';
import { mapPgError, openPgDb } from './pg.js';
import * as pgTables from './schema.pg.js';
import * as lite from './schema.sqlite.js';
import { openSqliteDb, sqliteClient } from './sqlite.js';

// Opt out of the project-wide SESHATLAS_TX_* (vitest.config.ts): these tests await timers inside bodies on purpose.
delete process.env.SESHATLAS_TX_STRICT;
delete process.env.SESHATLAS_TX_FAIL_MS;

const url = process.env.SESHATLAS_TEST_DATABASE_URL;

/** The static types stay SQLite's; on PostgreSQL the same names hold the generated pg-core tables. */
type Tables = typeof lite;
interface Opened {
  db: Db;
  t: Tables;
  /** Runs on a connection of its own, outside the facade. */
  admin: (text: string, values?: unknown[]) => Promise<unknown>;
  drop: () => Promise<void>;
}

async function openScratchPg(): Promise<Opened> {
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  const name = `seshatlas_facade_${process.pid}_${Date.now()}`;
  await admin.query(`CREATE DATABASE "${name}"`);
  const scratch = new URL(url as string);
  scratch.pathname = `/${name}`;
  const connectionString = scratch.toString();
  const pool = new pg.Pool({ connectionString, max: 1 });
  await migrate(drizzle({ client: pool }), { migrationsFolder: PG_MIGRATIONS });
  await pool.end();
  return {
    db: await openPgDb({ connectionString }),
    t: pgTables as unknown as Tables,
    admin: (text, values) => admin.query(text.replaceAll('$db', `'${name}'`), values),
    drop: async () => {
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    },
  };
}

const at = '2026-12-09T00:00:00Z';
const doc = {
  locale: 'zh-TW',
  nested: { list: [1, 'two', null, true], text: '占卜 "quoted" \\ é' },
} as unknown as (typeof lite.settings.$inferInsert)['data'];
const doc2 = { changed: [true] } as unknown as typeof doc;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const code = (e: unknown) => (e instanceof DbError ? e.code : `not a DbError: ${String(e)}`);
const rejection = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected a rejection');
    },
    (e: unknown) => e,
  );
/** Everything a log line could print of an error. */
const shown = (e: unknown) => `${inspect(e, { depth: 6 })} ${JSON.stringify(e)} ${String(e)}`;

const backends: [name: string, skip: boolean, open: () => Promise<Opened>][] = [
  [
    'SQLite',
    false,
    async () => ({
      db: await openSqliteDb(':memory:'),
      t: lite,
      admin: async () => undefined,
      drop: async () => {},
    }),
  ],
  ['PostgreSQL 19', !url, openScratchPg],
];

for (const [name, skip, open] of backends)
  describe.skipIf(skip)(`one body of builder code on ${name}`, () => {
    let db: Db;
    let t: Tables;
    let drop: () => Promise<void>;
    beforeAll(async () => {
      ({ db, t, drop } = await open());
    }, 120_000);
    afterAll(async () => {
      await db?.close();
      await drop?.();
    });

    const addUser = (x: Exec, id: string, more: Partial<typeof lite.users.$inferInsert> = {}) =>
      x.exec(x.insert(t.users).values({ id, created_at: at, updated_at: at, ...more }));
    const has = async (id: string, x: Exec = db) =>
      !!(await x.row(x.select({ id: t.users.id }).from(t.users).where(eq(t.users.id, id))));
    const invite = (id: string, created_by: string) => ({
      id,
      token_hash: `hash-${id}`,
      role: 'member' as const,
      created_by,
      created_at: at,
      expires_ms: 1,
    });

    it('selects, joins and aggregates; every integer arrives as a number, also beyond 2^31', async () => {
      const big = 2 ** 40 + 123;
      await addUser(db, 'a1', { quota_bytes: big, last_login_ms: 1_800_000_000_000 });
      await addUser(db, 'a2', { quota_bytes: 5 });
      await db.exec(
        db
          .insert(t.settings)
          .values({ user_id: 'a1', data: doc, mcp_enabled: true, updated_at: at }),
      );

      const joined = await db.rows(
        db
          .select({ id: t.users.id, mcp: t.settings.mcp_enabled, quota: t.users.quota_bytes })
          .from(t.users)
          .leftJoin(t.settings, eq(t.settings.user_id, t.users.id))
          .where(like(t.users.id, 'a%'))
          .orderBy(t.users.id),
      );
      expect(joined).toEqual([
        { id: 'a1', mcp: true, quota: big },
        { id: 'a2', mcp: null, quota: 5 },
      ]);

      const totals = await db.row(
        db
          .select({
            n: count(),
            raw: sql<number>`count(*)`,
            sum: sql<number>`sum(${t.users.quota_bytes})`,
            top: max(t.users.last_login_ms),
          })
          .from(t.users)
          .where(like(t.users.id, 'a%')),
      );
      expect(totals).toEqual({ n: 2, raw: 2, sum: big + 5, top: 1_800_000_000_000 });

      expect(
        await db.rawRow(
          sql`SELECT quota_bytes AS q, last_login_ms AS ms FROM users WHERE id = ${'a1'}`,
        ),
      ).toEqual({ q: big, ms: 1_800_000_000_000 });
      expect(await db.rawRows(sql`SELECT id FROM users WHERE id LIKE ${'a%'} ORDER BY id`)).toEqual(
        [{ id: 'a1' }, { id: 'a2' }],
      );
    });

    it('round-trips booleans and JSON kept as text', async () => {
      await addUser(db, 'b1');
      await db.exec(db.insert(t.settings).values({ user_id: 'b1', data: doc, updated_at: at }));
      const mine = eq(t.settings.user_id, 'b1');
      expect(await db.row(db.select().from(t.settings).where(mine))).toEqual({
        user_id: 'b1',
        data: doc,
        mcp_enabled: false,
        ics_feed_id: null,
        updated_at: at,
      });
      await db.exec(db.update(t.settings).set({ mcp_enabled: true }).where(mine));
      expect(
        await db.rows(
          db
            .select({ on: t.settings.mcp_enabled })
            .from(t.settings)
            .where(and(mine, eq(t.settings.mcp_enabled, true))),
        ),
      ).toEqual([{ on: true }]);
    });

    it('upserts with onConflictDoUpdate, skips with onConflictDoNothing, returns rows', async () => {
      await addUser(db, 'c1');
      const put = (data: typeof doc, updated_at: string) =>
        db.exec(
          db
            .insert(t.settings)
            .values({ user_id: 'c1', data, updated_at })
            .onConflictDoUpdate({ target: t.settings.user_id, set: { data, updated_at } }),
        );
      expect(await put(doc, 'first')).toEqual({ changes: 1 });
      expect(await put(doc2, 'second')).toEqual({ changes: 1 });
      expect(
        await db.rows(
          db
            .select({ data: t.settings.data, at: t.settings.updated_at })
            .from(t.settings)
            .where(eq(t.settings.user_id, 'c1')),
        ),
      ).toEqual([{ data: doc2, at: 'second' }]);

      const again = db
        .insert(t.users)
        .values({ id: 'c1', created_at: at, updated_at: at })
        .onConflictDoNothing();
      expect(await db.exec(again)).toEqual({ changes: 0 });
      const made = await db.rows(
        db
          .insert(t.users)
          .values(['c2', 'c3'].map((id) => ({ id, created_at: at, updated_at: at })))
          .returning({ id: t.users.id }),
      );
      expect(made).toEqual([{ id: 'c2' }, { id: 'c3' }]);
      expect(await db.exec(db.delete(t.users).where(inArray(t.users.id, ['c2', 'c3'])))).toEqual({
        changes: 2,
      });
    });

    it('a claim is one UPDATE whose `changes` says who won, with 20 claimers at once', async () => {
      await addUser(db, 'd1');
      await db.exec(db.insert(t.invites).values(invite('d-inv', 'd1')));
      const claim = (by: string) =>
        db.exec(
          db
            .update(t.invites)
            .set({ used_at: at, used_by: by })
            .where(and(eq(t.invites.id, 'd-inv'), isNull(t.invites.used_at))),
        );
      const claims = await Promise.all(Array.from({ length: 20 }, (_, i) => claim(`u${i}`)));
      expect(claims.filter((r) => r.changes === 1)).toHaveLength(1);
      expect(claims.filter((r) => r.changes === 0)).toHaveLength(19);
    });

    it('rolls a transaction back and rethrows the very error', async () => {
      const boom = new Error('boom');
      const thrown = await rejection(
        db.tx(async (tx) => {
          await addUser(tx, 'e1');
          throw boom;
        }),
      );
      expect(thrown).toBe(boom);
      expect(await has('e1')).toBe(false);
    });

    it('a nested transaction is a savepoint: its failure leaves the outer one usable', async () => {
      let refused: unknown;
      await db.tx(async (tx) => {
        await addUser(tx, 'f1');
        await rejection(
          tx.tx(async (inner) => {
            await addUser(inner, 'f2');
            throw new Error('inner');
          }),
        );
        // a statement the database refuses, inside a savepoint: PostgreSQL would abort a transaction without one
        refused = await rejection(tx.tx((inner) => addUser(inner, 'f1')));
        await tx.tx((inner) => addUser(inner, 'f3'));
        await addUser(tx, 'f4');
      });
      expect(isUniqueViolation(refused)).toBe(true);
      expect(await Promise.all(['f1', 'f2', 'f3', 'f4'].map((id) => has(id)))).toEqual([
        true,
        false,
        true,
        true,
      ]);
    });

    it('a call on the root handle inside a transaction joins it; one from outside waits for the end', async () => {
      let open!: () => void;
      const shut = new Promise<void>((resolve) => {
        open = resolve;
      });
      let inside: boolean | undefined;
      const running = db.tx(async (tx) => {
        await addUser(tx, 'g1');
        inside = await has('g1'); // `db`, not `tx`
        await shut;
      });
      let outside: boolean | undefined;
      const waiting = has('g1').then((seen) => {
        outside = seen;
      });
      while (inside === undefined) await sleep(5);
      await sleep(30);
      expect(inside).toBe(true);
      expect(outside).toBeUndefined();
      open();
      await running;
      await waiting;
      expect(outside).toBe(true);
    });

    it('a builder made outside a transaction runs inside it', async () => {
      const q = db.select({ id: t.users.id }).from(t.users).where(eq(t.users.id, 'h1'));
      const seen: unknown[] = [];
      await rejection(
        db.tx(async (tx) => {
          await addUser(tx, 'h1');
          seen.push(await tx.rows(q), await db.rows(q));
          throw new Error('undo');
        }),
      );
      expect(seen).toEqual([[{ id: 'h1' }], [{ id: 'h1' }]]);
      expect(await db.rows(q)).toEqual([]);
    });

    it('a raw statement belongs to the transaction of its handle', async () => {
      const mine = sql`SELECT id FROM users WHERE id = ${'n1'}`;
      const seen: unknown[] = [];
      await rejection(
        db.tx(async (tx) => {
          await tx.rawExec(
            sql`INSERT INTO users (id, created_at, updated_at) VALUES (${'n1'}, ${at}, ${at})`,
          );
          seen.push(await tx.rawRow(mine), await db.rawRows(mine));
          throw new Error('undo');
        }),
      );
      expect(seen).toEqual([{ id: 'n1' }, [{ id: 'n1' }]]);
      expect(await db.rawRow(mine)).toBeUndefined();
    });

    it('transactions are serialised: 12 concurrent read-then-write bodies lose no update', async () => {
      await addUser(db, 'i1', { quota_bytes: 0 });
      const mine = eq(t.users.id, 'i1');
      const bump = () =>
        db.tx(async (tx) => {
          const row = await tx.row(tx.select({ q: t.users.quota_bytes }).from(t.users).where(mine));
          await tx.exec(
            tx
              .update(t.users)
              .set({ quota_bytes: (row?.q ?? 0) + 1 })
              .where(mine),
          );
        });
      await Promise.all(Array.from({ length: 12 }, bump));
      expect(await db.row(db.select({ q: t.users.quota_bytes }).from(t.users).where(mine))).toEqual(
        { q: 12 },
      );
      // statements started together in one body take turns on the transaction's one connection
      await db.tx(async (tx) => {
        await Promise.all(['i2', 'i3', 'i4'].map((id) => addUser(tx, id)));
      });
      expect(await has('i4')).toBe(true);
    });

    it('names a refused row the same way on both backends, and never shows a value', async () => {
      const marker = 'MARKER-5f3c';
      await addUser(db, 'k1', { username_key: marker });
      await db.exec(
        db.insert(t.identities).values({ user_id: 'k1', provider: 'p', subject: marker }),
      );

      const taken = await rejection(addUser(db, 'k2', { username_key: marker }));
      expect(isUniqueViolation(taken)).toBe(true);
      expect(uniqueViolationOn(taken, 'username_key')).toBe('users');
      expect(uniqueViolationOn(taken, 'id')).toBeUndefined();
      const sameId = await rejection(addUser(db, 'k1'));
      expect(uniqueViolationOn(sameId, 'id')).toBe('users');
      const pair = await rejection(
        db.exec(db.insert(t.identities).values({ user_id: 'k1', provider: 'p', subject: marker })),
      );
      expect(uniqueViolationOn(pair, 'provider', 'subject')).toBe('identities');

      const orphan = await rejection(db.exec(db.insert(t.invites).values(invite('k-inv', marker))));
      expect(isForeignKeyViolation(orphan)).toBe(true);
      const empty = await rejection(
        db.exec(
          db.insert(t.users).values({ id: marker, created_at: null as never, updated_at: at }),
        ),
      );
      expect(isNotNullViolation(empty)).toBe(true);
      expect(empty).toMatchObject({ table: 'users', columns: ['created_at'] });

      for (const e of [taken, sameId, pair, orphan, empty]) {
        expect(e).toBeInstanceOf(DbError);
        expect(e).toMatchObject({ backend: db.kind });
        expect((e as DbError).cause).toBeUndefined();
        expect(shown(e)).not.toContain(marker);
      }
    });

    it('a failed statement dooms its transaction: nothing more runs in it and it does not commit', async () => {
      let after: unknown;
      const ended = await rejection(
        db.tx(async (tx) => {
          await addUser(tx, 'l1');
          await addUser(tx, 'l1').catch(() => undefined);
          after = await rejection(has('l1', tx));
        }),
      );
      expect(code(after)).toBe('TX_ABORTED');
      expect(code(ended)).toBe('TX_ABORTED');
      expect(await has('l1')).toBe(false);
    });

    it('refuses a statement for a transaction that has finished, then closes', async () => {
      let leaked: Exec | undefined;
      await db.tx(async (tx) => {
        leaked = tx;
      });
      expect(code(await rejection(addUser(leaked as Exec, 'm1')))).toBe('TX_FINISHED');
      await db.ping();
      await db.close();
      expect(code(await rejection(db.ping()))).toBe('DB_CLOSED');
    });
  });

describe.skipIf(!url)('what only PostgreSQL 19 has', () => {
  let db: Db;
  let t: Tables;
  let admin: Opened['admin'];
  let drop: () => Promise<void>;
  beforeAll(async () => {
    ({ db, t, admin, drop } = await openScratchPg());
  }, 120_000);
  afterAll(async () => {
    await db?.close();
    await drop?.();
  });

  it('is the pg backend; the SQLite-only operations answer or refuse', async () => {
    expect(db.kind).toBe('pg');
    expect(await db.rawRow(sql`SHOW server_version`)).toMatchObject({
      server_version: expect.stringMatching(/^19\./),
    });
    expect(() => sqliteClient(db)).toThrow(/SQLite/);
    expect(await db.checkpoint()).toBe(true); // nothing to empty: PostgreSQL has no log of ours
    expect(await db.integrityCheck()).toEqual([]);
    await expect(db.backupTo('/nowhere')).rejects.toThrow(/SQLite only/);
  });

  it('maps SQLSTATEs and keeps the server message only where it names no value', async () => {
    const marker = 'MARKER-9d1e';
    // 22P02 quotes the offending value in its message
    const syntax = await rejection(db.rawRows(sql`SELECT CAST(${marker} AS bigint)`));
    expect(syntax).toMatchObject({
      kind: 'other',
      code: '22P02',
      message: 'PostgreSQL error 22P02',
    });

    await db.rawExec(
      sql`CREATE TABLE facade_check (n bigint CONSTRAINT facade_positive CHECK (n > 0), note text)`,
    );
    const check = await rejection(
      db.rawExec(sql`INSERT INTO facade_check (n, note) VALUES (${-1}, ${marker})`),
    );
    expect(check).toMatchObject({
      kind: 'check',
      code: '23514',
      table: 'facade_check',
      constraint: 'facade_positive',
    });

    const column = await rejection(db.rawRows(sql`SELECT nope FROM users WHERE id = ${marker}`));
    expect(column).toMatchObject({ kind: 'other', code: '42703' });
    expect((column as DbError).message).toContain('nope');

    for (const e of [syntax, check, column]) expect(shown(e)).not.toContain(marker);
  });

  it('reads int8 and numeric as numbers and refuses an int8 beyond 2^53', async () => {
    expect(
      await db.rawRow(
        sql`SELECT 1099511627776::bigint AS big, 1.5 AS half, count(*) AS n FROM users`,
      ),
    ).toEqual({ big: 2 ** 40, half: 1.5, n: 0 });
    const tooBig = await rejection(db.rawRow(sql`SELECT 9007199254740993::bigint AS n`));
    expect(tooBig).toMatchObject({ kind: 'other', code: 'INT8_RANGE' });
  });

  it('a backend killed inside a transaction is `unavailable`; the next statement finds a new one', async () => {
    const lost = await rejection(
      db.tx(async (tx) => {
        await tx.exec(tx.insert(t.users).values({ id: 'out1', created_at: at, updated_at: at }));
        await admin(
          'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $db AND pid <> pg_backend_pid()',
        );
        await sleep(100); // idle between two statements when the connection dies
        await tx.rows(tx.select().from(t.users));
      }),
    );
    expect(lost).toMatchObject({ kind: 'unavailable', backend: 'pg' });
    expect(isRetryable(lost)).toBe(true);
    await db.ping();
    expect(await db.rows(db.select().from(t.users))).toEqual([]);
  });
});

describe('PostgreSQL errors without a server', () => {
  it('a server that is not there is `unavailable` at open', async () => {
    const refused = await rejection(openPgDb({ host: '127.0.0.1', port: 1, password: 'x' }));
    expect(refused).toMatchObject({ kind: 'unavailable', backend: 'pg', code: 'ECONNREFUSED' });
  });

  it('drops the statement and the parameters that Drizzle puts into its error', () => {
    const marker = 'MARKER-2b7a';
    const server = Object.assign(new pg.DatabaseError('duplicate key value', 0, 'error'), {
      code: '23505',
      detail: `Key (provider, subject)=(p, ${marker}) already exists.`,
      table: 'identities',
      constraint: 'identities_provider_subject',
    });
    const cases = [
      new DrizzleQueryError('insert into identities values ($1)', [marker], server),
      new DrizzleQueryError('select $1', [marker], new Error('Connection terminated unexpectedly')),
      new DrizzleQueryError('select $1', [marker], new TypeError(`cannot bind ${marker}`)),
    ].map(mapPgError);
    expect(cases).toMatchObject([
      {
        kind: 'unique',
        code: '23505',
        table: 'identities',
        columns: ['provider', 'subject'],
        constraint: 'identities_provider_subject',
      },
      { kind: 'unavailable', code: 'CONNECTION' },
      { kind: 'other', code: 'DRIVER' },
    ]);
    for (const e of cases) expect(shown(e)).not.toContain(marker);

    // an expression index names no column; what is not a driver error passes through
    const expr = Object.assign(new pg.DatabaseError('duplicate key value', 0, 'error'), {
      code: '23505',
      detail: `Key (lower(name))=(${marker}) already exists.`,
    });
    expect(mapPgError(expr)).toMatchObject({ kind: 'unique', columns: undefined });
    // a JSON parse error quotes the text it choked on: it is not an outage, and it must not carry that text on
    const corrupt = mapPgError(
      new SyntaxError(`Unexpected token 'x', "connection timeout ${marker}" is not valid JSON`),
    );
    expect(corrupt).toBeInstanceOf(SyntaxError);
    expect(corrupt).not.toBeInstanceOf(DbError);
    expect(shown(corrupt)).not.toContain(marker);
    const own = new TypeError('no driver is involved');
    expect(mapPgError(own)).toBe(own);
  });
});
