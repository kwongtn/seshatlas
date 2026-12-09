// The typing proof for the `Exec` surface (docs/handoffs/m11-contracts.md section 2): chains copied from the real
// code keep their row types through `rows`, `row` and `exec`, and the synchronous surface is gone from the type.
// `tsc` checks the types (`expectTypeOf`, `@ts-expect-error`); the run proves the same chains execute.
import {
  and,
  asc,
  count,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  isNull,
  max,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, expectTypeOf, it } from 'vitest';
import type { Changes, Db, Exec, TxLock, TxOptions } from './exec.js';
import {
  type consentRecords,
  entityStories,
  instanceSettings,
  interpretations,
  invites,
  predictions,
  readings,
  userPrompts,
  users,
} from './schema.js';
import { openSqliteDb } from './sqlite.js';

let db: Db;
beforeAll(async () => {
  db = await openSqliteDb(':memory:');
  await db.exec(
    db.insert(users).values({ id: 'u', created_at: 't', updated_at: 't', username_key: 'u' }),
  );
});
afterAll(() => db.close());

type User = typeof users.$inferSelect;

describe('Exec typing on real chains', () => {
  it('select of a whole table, with fields, and the first row', async () => {
    const all = await db.rows(db.select().from(users));
    expectTypeOf(all).toEqualTypeOf<User[]>();

    const some = await db.rows(
      db.select({ id: users.id, role: users.role }).from(users).where(isNull(users.username)),
    );
    expectTypeOf(some).toEqualTypeOf<{ id: string; role: 'admin' | 'member' }[]>();

    const one = await db.row(db.select().from(users).where(eq(users.id, 'u')));
    expectTypeOf(one).toEqualTypeOf<User | undefined>();
    expect(one?.id).toBe('u');

    // `.get()?.n ?? 0` (auth/accounts.ts) becomes `(await db.row(...))?.n ?? 0`
    const n = (await db.row(db.select({ n: count() }).from(users)))?.n ?? 0;
    expectTypeOf(n).toEqualTypeOf<number>();
    expect(n).toBe(1);
    const newest = await db.row(db.select({ at: max(users.created_at) }).from(users));
    expectTypeOf(newest).toEqualTypeOf<{ at: string | null } | undefined>();

    const names = await db.rows(db.selectDistinct({ role: users.role }).from(users));
    expectTypeOf(names).toEqualTypeOf<{ role: 'admin' | 'member' }[]>();

    // boolean and JSON columns keep their TypeScript types
    const flags = await db.rows(
      db
        .select({ on: instanceSettings.backup_enabled, doc: userPrompts.doc })
        .from(instanceSettings)
        .leftJoin(userPrompts, sql`1 = 1`),
    );
    expectTypeOf(flags[0]?.on).toEqualTypeOf<boolean | undefined>();
  });

  it('joins, getTableColumns and a nested table selection (llm/loops.ts, mirror/export.ts)', async () => {
    const extra: SQL[] = [gt(predictions.check_in_ms, 0)];
    const q = db
      .select({ p: predictions, kind: readings.kind, author: interpretations.author })
      .from(predictions)
      .innerJoin(interpretations, eq(interpretations.id, predictions.interpretation_id))
      .innerJoin(readings, eq(readings.id, predictions.reading_id))
      .where(and(eq(readings.user_id, 'u'), isNotNull(predictions.check_in_ms), ...extra))
      .orderBy(asc(predictions.check_in_ms), asc(predictions.id));
    // a chain kept in a variable, with a conditional tail: `limit === undefined ? q.all() : q.limit(limit).all()`
    const limit: number | undefined = 5;
    const open = await db.rows(limit === undefined ? q : q.limit(limit));
    expectTypeOf(open).toEqualTypeOf<
      {
        p: typeof predictions.$inferSelect;
        kind: (typeof readings.$inferSelect)['kind'];
        author: (typeof interpretations.$inferSelect)['author'];
      }[]
    >();

    const columns = await db.rows(
      db
        .select(getTableColumns(interpretations))
        .from(interpretations)
        .innerJoin(readings, eq(readings.id, interpretations.reading_id))
        .where(eq(readings.user_id, 'u')),
    );
    expectTypeOf(columns).toEqualTypeOf<(typeof interpretations.$inferSelect)[]>();

    const left = await db.rows(
      db.select().from(users).leftJoin(invites, eq(invites.created_by, users.id)),
    );
    expectTypeOf(left).toEqualTypeOf<
      { users: User; invites: typeof invites.$inferSelect | null }[]
    >();
    expect(left).toHaveLength(1);
  });

  it('a subquery, a dynamic where array, a table passed as a parameter', async () => {
    // readings/purge.ts: a builder used as a subquery is never executed by itself
    const owned = (x: Exec, readingId: string) =>
      inArray(
        predictions.reading_id,
        x.select({ id: readings.id }).from(readings).where(eq(readings.id, readingId)),
      );
    expectTypeOf(await db.rows(db.select().from(predictions).where(owned(db, 'r')))).toEqualTypeOf<
      (typeof predictions.$inferSelect)[]
    >();

    // mcp/queue.ts
    const where = [eq(users.status, 'active')];
    where.push(sql`${users.role} = ${'member'}`);
    const cur = { t: 't', id: 'a' };
    const page = or(
      gt(users.created_at, cur.t),
      and(eq(users.created_at, cur.t), gt(users.id, cur.id)),
    );
    if (page) where.push(page);
    const rows = await db.rows(
      db
        .select({ u: users })
        .from(users)
        .where(and(...where))
        .limit(3),
    );
    expectTypeOf(rows).toEqualTypeOf<{ u: User }[]>();

    // entities/transfer/plan.ts
    const held = async (
      x: Exec,
      table: typeof entityStories | typeof consentRecords,
      ids: string[],
    ) =>
      (await x.rows(x.select({ id: table.id }).from(table).where(inArray(table.id, ids)))).map(
        (r) => r.id,
      );
    expectTypeOf(await held(db, entityStories, ['x'])).toEqualTypeOf<string[]>();

    // a helper that returns a builder: the caller executes it
    const pending = (x: Exec) =>
      x.select({ id: users.id }).from(users).where(isNull(users.passphrase_hash));
    expectTypeOf(await db.row(pending(db))).toEqualTypeOf<{ id: string } | undefined>();
  });

  it('insert, upsert, update and delete give the changed-row count', async () => {
    const row = { user_id: 'u', doc: { blocks: [], templates: [] }, updated_at: 't' };
    const up = await db.exec(
      db
        .insert(userPrompts)
        .values(row)
        .onConflictDoUpdate({
          target: userPrompts.user_id,
          set: { doc: row.doc, updated_at: 't2' },
        }),
    );
    expectTypeOf(up).toEqualTypeOf<Changes>();
    const ignored = await db.exec(db.insert(userPrompts).values(row).onConflictDoNothing());
    expect(ignored.changes).toBe(0);
    const set = await db.exec(
      db.update(users).set({ status: 'disabled' }).where(eq(users.id, 'u')),
    );
    expect(set.changes).toBe(1);
    const gone = await db.exec(db.delete(userPrompts).where(eq(userPrompts.user_id, 'u')));
    expect(gone.changes).toBe(1);

    // `.returning()` is not used today; it types and runs through rows and row
    const back = await db.rows(
      db.update(users).set({ status: 'active' }).returning({ id: users.id }),
    );
    expectTypeOf(back).toEqualTypeOf<{ id: string }[]>();
    expect(back).toEqual([{ id: 'u' }]);
  });

  it('raw SQL and tx', async () => {
    const raw = await db.rawRows<{ id: string }>(sql`SELECT id FROM users WHERE id = ${'u'}`);
    expectTypeOf(raw).toEqualTypeOf<{ id: string }[]>();
    expectTypeOf(await db.rawRow<{ n: number }>(sql`SELECT 1 AS n`)).toEqualTypeOf<
      { n: number } | undefined
    >();
    expectTypeOf(await db.rawRows(sql`SELECT 1`)).toEqualTypeOf<unknown[]>();
    expectTypeOf(
      await db.rawExec(sql`UPDATE users SET updated_at = 't3'`),
    ).toEqualTypeOf<Changes>();

    const out = await db.tx(async (tx) => {
      expectTypeOf(tx).toEqualTypeOf<Exec>();
      // a helper typed `Exec` takes the database and a transaction alike
      const first = (x: Exec) => x.row(x.select({ id: users.id }).from(users));
      return (await first(tx))?.id ?? (await first(db))?.id;
    });
    expectTypeOf(out).toEqualTypeOf<string | undefined>();
  });

  it('the synchronous surface is not on the type', () => {
    const leftovers = () => {
      // @ts-expect-error db.transaction is db.tx
      db.transaction(() => undefined);
      // @ts-expect-error db.run(sql) is db.rawExec(sql)
      db.run(sql`SELECT 1`);
      // @ts-expect-error db.all(sql) is db.rawRows(sql)
      db.all(sql`SELECT 1`);
      // @ts-expect-error db.get(sql) is db.rawRow(sql)
      db.get(sql`SELECT 1`);
      // @ts-expect-error
      db.values(sql`SELECT 1`);
      // @ts-expect-error the raw handle is sqliteClient(db), in SQLite-only code
      db.$client;
      // @ts-expect-error the relational query API is not offered
      db.query;
      // @ts-expect-error a transaction body is async
      void db.tx(() => 1);
      // @ts-expect-error rows wants a statement that returns rows: an insert without .returning() does not
      void db.rows(db.insert(users).values({ id: 'x', created_at: 't', updated_at: 't' }));
      // @ts-expect-error a statement is built with the entry points, not a bare table
      void db.rows(users);
      // @ts-expect-error raw SQL goes through the raw variants
      void db.rows(sql`SELECT 1`);
      // @ts-expect-error and a builder does not go through the raw variants
      void db.rawRows(db.select().from(users));
    };
    expect(leftovers).toBeTypeOf('function');
  });

  it('tx takes the options of ADR-0149, and a lock is one of the closed list', () => {
    expectTypeOf<Parameters<Db['tx']>[1]>().toEqualTypeOf<TxOptions | undefined>();
    expectTypeOf<TxOptions['lock']>().toEqualTypeOf<TxLock | readonly TxLock[] | undefined>();
    // a purge's caller must read whether the log was emptied (a reader can hold it back): a `void` would hide it
    expectTypeOf<ReturnType<Db['checkpoint']>>().toEqualTypeOf<Promise<boolean>>();
    const options = (d: Db) => {
      void d.tx(async () => 1, { readOnly: true });
      void d.tx(async () => 1, { lock: ['admins', 'setup'] });
      // @ts-expect-error a lock name is one of the closed list (TX_LOCKS)
      void d.tx(async () => 1, { lock: 'nope' });
      // @ts-expect-error an option that does not exist
      void d.tx(async () => 1, { isolation: 'serializable' });
    };
    expect(options).toBeTypeOf('function'); // never called: only type-checked
  });
});
