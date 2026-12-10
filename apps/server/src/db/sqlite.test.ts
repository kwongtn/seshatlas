// The SQLite facade (ADR-0138, docs/handoffs/m11-contracts.md): transactions, the gate, the watchdog and the error
// mapper. Deterministic: the only waits are single event-loop turns and timers of a few milliseconds.
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { count, eq, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type Db,
  DbError,
  type Exec,
  isForeignKeyViolation,
  isUniqueViolation,
  uniqueViolationOn,
} from './exec.js';
import type { SlowTx } from './mutex.js';
import { invites, users } from './schema.js';
import { mapSqliteError, openSqliteDb, type SqliteOptions, sqliteClient } from './sqlite.js';

// Opt out of the project-wide SESHATLAS_TX_* (vitest.config.ts): these tests await timers inside bodies on purpose.
delete process.env.SESHATLAS_TX_STRICT;
delete process.env.SESHATLAS_TX_FAIL_MS;

const open: Db[] = [];
async function db(opts: SqliteOptions = {}): Promise<Db> {
  const d = await openSqliteDb(':memory:', opts);
  open.push(d);
  return d;
}
afterEach(async () => {
  for (const d of open.splice(0)) await d.close();
});

const turn = () => new Promise<void>((resolve) => setImmediate(resolve));
const user = (id: string, more: Partial<typeof users.$inferInsert> = {}) => ({
  id,
  created_at: '2026-12-09T00:00:00Z',
  updated_at: '2026-12-09T00:00:00Z',
  ...more,
});
const add = (x: Exec, id: string, more: Partial<typeof users.$inferInsert> = {}) =>
  x.exec(x.insert(users).values(user(id, more)));
const ids = async (x: Exec) =>
  (await x.rows(x.select({ id: users.id }).from(users).orderBy(users.id))).map((r) => r.id);
/** A door a test holds shut to keep a transaction body open across event-loop turns. */
function door() {
  let open!: () => void;
  const shut = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { shut, open };
}
const code = (e: unknown) => (e instanceof DbError ? e.code : `not a DbError: ${String(e)}`);
const rejection = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected a rejection');
    },
    (e: unknown) => e,
  );

describe('openSqliteDb', () => {
  it('creates a private file, sets the pragmas of db/open.ts and runs the migrations', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'seshatlas-facade-'));
    try {
      const file = join(dir, 'nested', 'db.sqlite');
      const d = await openSqliteDb(file);
      open.push(d);
      expect(d.kind).toBe('sqlite');
      expect(statSync(file).mode & 0o777).toBe(0o600);
      expect(statSync(join(dir, 'nested')).mode & 0o777).toBe(0o700);
      const client = sqliteClient(d);
      expect(client.pragma('journal_mode', { simple: true })).toBe('wal');
      expect(client.pragma('foreign_keys', { simple: true })).toBe(1);
      expect(client.pragma('synchronous', { simple: true })).toBe(1);
      expect(client.pragma('busy_timeout', { simple: true })).toBe(5000);
      expect(client.pragma('secure_delete', { simple: true })).toBe(1);
      expect(await ids(d)).toEqual([]);
      const fts = await d.rawRows<{ name: string }>(
        sql`SELECT name FROM sqlite_master WHERE name IN ('readings_fts', 'entities_fts') ORDER BY name`,
      );
      expect(fts.map((r) => r.name)).toEqual(['entities_fts', 'readings_fts']);
      await d.close();
      open.length = 0;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('gives the raw handle only for the SQLite database itself', async () => {
    const d = await db();
    expect(sqliteClient(d).open).toBe(true);
    await d.tx(async (tx) => {
      expect(() => sqliteClient(tx)).toThrow(/SQLite database itself/);
    });
    expect(() => sqliteClient({} as Db)).toThrow(/SQLite database itself/);
  });
});

describe('statements', () => {
  it('rows, row and exec replace .all(), .get() and .run()', async () => {
    const d = await db();
    expect(await d.exec(d.insert(users).values(user('a')))).toEqual({ changes: 1 });
    expect(await d.exec(d.insert(users).values([user('b'), user('c')]))).toEqual({ changes: 2 });
    expect(await d.rows(d.select({ id: users.id }).from(users).orderBy(users.id))).toEqual([
      { id: 'a' },
      { id: 'b' },
      { id: 'c' },
    ]);
    expect(await d.row(d.select({ id: users.id }).from(users).orderBy(users.id))).toEqual({
      id: 'a',
    });
    expect(await d.row(d.select().from(users).where(eq(users.id, 'nobody')))).toBeUndefined();
    expect((await d.row(d.select({ n: count() }).from(users)))?.n).toBe(3);
  });

  it('exec reports the rows changed: an update, a no-op update, a delete', async () => {
    const d = await db();
    await d.exec(d.insert(users).values([user('a'), user('b'), user('c')]));
    const disable = (id: string) =>
      d.exec(d.update(users).set({ status: 'disabled' }).where(eq(users.id, id)));
    expect(await disable('a')).toEqual({ changes: 1 });
    expect(await disable('nobody')).toEqual({ changes: 0 });
    // the claim idiom: the second attempt finds nothing left to claim
    const claim = () =>
      d.exec(d.update(users).set({ status: 'disabled' }).where(eq(users.status, 'active')));
    expect(await claim()).toEqual({ changes: 2 });
    expect(await claim()).toEqual({ changes: 0 });
    expect(await d.exec(d.delete(users).where(eq(users.status, 'disabled')))).toEqual({
      changes: 3,
    });
    expect(await d.exec(d.delete(users))).toEqual({ changes: 0 });
  });

  it('the raw variants take a Drizzle SQL', async () => {
    const d = await db();
    expect(
      await d.rawExec(
        sql`INSERT INTO users (id, created_at, updated_at) VALUES (${'a'}, 't', 't'), (${'b'}, 't', 't')`,
      ),
    ).toEqual({ changes: 2 });
    expect(await d.rawRows<{ id: string }>(sql`SELECT id FROM users ORDER BY id`)).toEqual([
      { id: 'a' },
      { id: 'b' },
    ]);
    expect(await d.rawRow<{ n: number }>(sql`SELECT count(*) AS n FROM users`)).toEqual({ n: 2 });
    expect(await d.rawRow(sql`SELECT id FROM users WHERE id = ${'nobody'}`)).toBeUndefined();
    await d.ping();
  });
});

describe('tx', () => {
  it('commits what the body wrote and returns its value', async () => {
    const d = await db();
    const out = await d.tx(async (tx) => {
      await add(tx, 'a');
      // read your own writes
      expect(await ids(tx)).toEqual(['a']);
      await add(tx, 'b');
      return 'done';
    });
    expect(out).toBe('done');
    expect(await ids(d)).toEqual(['a', 'b']);
    expect(sqliteClient(d).inTransaction).toBe(false);
  });

  it('rolls back and rethrows the very error the body threw', async () => {
    const d = await db();
    class AppError extends Error {}
    const thrown = new AppError('INVITE_INVALID');
    const caught = await rejection(
      d.tx(async (tx) => {
        await add(tx, 'a');
        throw thrown;
      }),
    );
    expect(caught).toBe(thrown);
    expect(await ids(d)).toEqual([]);
    // a body that throws before its first await is no different
    const sync = await rejection(
      d.tx(() => {
        throw thrown;
      }),
    );
    expect(sync).toBe(thrown);
    expect(sqliteClient(d).inTransaction).toBe(false);
  });

  it('a root statement issued during a transaction waits, and never sees uncommitted rows', async () => {
    const d = await db();
    const order: string[] = [];
    const held = door();
    const t = d.tx(async (tx) => {
      await add(tx, 'a');
      order.push('written');
      await held.shut;
      order.push('resumed');
    });
    const seen = ids(d).then((r) => {
      order.push('root read');
      return r;
    });
    const written = add(d, 'b').then(() => order.push('root write'));
    await turn();
    await turn();
    expect(order).toEqual(['written']);
    held.open();
    await Promise.all([t, seen, written]);
    expect(order.slice(0, 2)).toEqual(['written', 'resumed']);
    // the queued read ran after the commit and, in arrival order, before the queued write
    expect(await seen).toEqual(['a']);
    expect(await ids(d)).toEqual(['a', 'b']);

    // and after a rollback the queued reader sees nothing of it
    const again = door();
    const failing = d.tx(async (tx) => {
      await add(tx, 'c');
      await again.shut;
      throw new Error('no');
    });
    const after = ids(d);
    again.open();
    await expect(failing).rejects.toThrow('no');
    expect(await after).toEqual(['a', 'b']);
  });

  it('a call through the root handle inside a body joins the transaction', async () => {
    const d = await db();
    const helper = (id: string) => add(d, id); // a helper that forgot to take `tx`
    await expect(
      d.tx(async (tx) => {
        await helper('a'); // does not deadlock on the gate the transaction holds
        expect(await ids(tx)).toEqual(['a']);
        expect(await ids(d)).toEqual(['a']);
        await turn();
        await helper('b'); // nor after the body let the event loop turn
        throw new Error('undo');
      }),
    ).rejects.toThrow('undo');
    expect(await ids(d)).toEqual([]); // the rollback took the helper's rows with it

    await d.tx(async () => {
      await helper('c');
    });
    expect(await ids(d)).toEqual(['c']);
  });

  it('serialises two concurrent transactions: neither sees the other half done', async () => {
    const d = await db();
    const seen: number[] = [];
    const pair = (a: string, b: string) =>
      d.tx(async (tx) => {
        seen.push((await ids(tx)).length);
        await add(tx, a);
        await turn(); // an open door for the other transaction, if the gate let it in
        await add(tx, b);
      });
    await Promise.all([pair('a', 'b'), pair('c', 'd'), pair('e', 'f')]);
    expect(seen).toEqual([0, 2, 4]);
    expect(await ids(d)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('grants the gate in arrival order, statements and transactions alike', async () => {
    const d = await db();
    const held = door();
    // what each queued read sees tells when it ran
    const first = d.tx(async (tx) => {
      await held.shut;
      await add(tx, 'tx1');
    });
    const read1 = ids(d);
    const second = d.tx((tx) => add(tx, 'tx2'));
    const read2 = ids(d);
    const third = d.tx((tx) => add(tx, 'tx3'));
    const read3 = ids(d);
    held.open();
    await Promise.all([first, second, third]);
    expect(await read1).toEqual(['tx1']);
    expect(await read2).toEqual(['tx1', 'tx2']);
    expect(await read3).toEqual(['tx1', 'tx2', 'tx3']);
  });

  it('keeps Promise.all of statements inside one body in the transaction', async () => {
    const d = await db();
    await d.tx(async (tx) => {
      const done = await Promise.all([add(tx, 'a'), add(tx, 'b'), add(d, 'c'), ids(tx)]);
      expect(done[0]).toEqual({ changes: 1 });
    });
    expect(await ids(d)).toEqual(['a', 'b', 'c']);
    await expect(
      d.tx(async (tx) => {
        await Promise.all([add(tx, 'd'), add(tx, 'a'), add(tx, 'e')]); // 'a' is taken
      }),
    ).rejects.toMatchObject({ kind: 'unique' });
    expect(await ids(d)).toEqual(['a', 'b', 'c']);
  });
});

describe('nested tx (SAVEPOINT)', () => {
  it('rolls back only the inner part, through the handle or through the root', async () => {
    const d = await db();
    await d.tx(async (tx) => {
      await add(tx, 'outer');
      await expect(
        tx.tx(async (inner) => {
          await add(inner, 'inner');
          throw new Error('inner fails');
        }),
      ).rejects.toThrow('inner fails');
      // db.tx inside a body is a savepoint too, never a second wait on the root gate
      await expect(
        d.tx(async (inner) => {
          await add(inner, 'inner2');
          await add(tx, 'via outer handle'); // a stale outer handle joins the innermost frame
          throw new Error('inner fails again');
        }),
      ).rejects.toThrow('inner fails again');
      await tx.tx(async (inner) => {
        await add(inner, 'kept');
        await inner.tx(async (deeper) => {
          await add(deeper, 'deeper');
        });
      });
      expect(await ids(tx)).toEqual(['deeper', 'kept', 'outer']);
    });
    expect(await ids(d)).toEqual(['deeper', 'kept', 'outer']);
  });

  it('an outer rollback undoes a released savepoint', async () => {
    const d = await db();
    await expect(
      d.tx(async (tx) => {
        await tx.tx(async (inner) => {
          await add(inner, 'a');
        });
        throw new Error('outer fails');
      }),
    ).rejects.toThrow('outer fails');
    expect(await ids(d)).toEqual([]);
  });

  it('keeps sibling savepoints of one body apart, and a statement beside them outside', async () => {
    const d = await db();
    await d.tx(async (tx) => {
      const out = await Promise.allSettled([
        tx.tx(async (a) => {
          await add(a, 'a1');
          await turn();
          await add(a, 'a2');
          throw new Error('a fails');
        }),
        tx.tx(async (b) => {
          await add(b, 'b1');
          await turn();
          await add(b, 'b2');
        }),
        add(tx, 'beside'), // waits for both savepoints: it is not rolled back with the first
      ]);
      expect(out.map((o) => o.status)).toEqual(['rejected', 'fulfilled', 'fulfilled']);
    });
    expect(await ids(d)).toEqual(['b1', 'b2', 'beside']);
  });

  it('a statement error dooms only the frame it ran in', async () => {
    const d = await db();
    await add(d, 'taken');
    await d.tx(async (tx) => {
      await add(tx, 'a');
      // the expected failure is confined to a savepoint, so the outer transaction goes on (also on PostgreSQL)
      const e = await rejection(tx.tx((inner) => add(inner, 'taken')));
      expect(isUniqueViolation(e)).toBe(true);
      await add(tx, 'b');
    });
    expect(await ids(d)).toEqual(['a', 'b', 'taken']);

    // swallowed without a savepoint: PostgreSQL could not commit this, so SQLite must not either
    const swallowed = await rejection(
      d.tx(async (tx) => {
        await add(tx, 'c');
        await add(tx, 'taken').catch(() => undefined);
        await add(tx, 'd');
      }),
    );
    expect(code(swallowed)).toBe('TX_ABORTED');
    expect(await ids(d)).toEqual(['a', 'b', 'taken']);
  });
});

describe('a finished transaction is dead', () => {
  it('a handle that outlived its transaction fails loudly', async () => {
    const d = await db();
    let leaked: Exec | undefined;
    await d.tx(async (tx) => {
      leaked = tx;
      await add(tx, 'a');
    });
    expect(code(await rejection(add(leaked as Exec, 'b')))).toBe('TX_FINISHED');
    expect(code(await rejection((leaked as Exec).tx(async () => undefined)))).toBe('TX_FINISHED');
    // building runs nothing and never throws (a throw in a timer callback would take the process down); running does
    const built = (leaked as Exec).select().from(users);
    expect(code(await rejection((leaked as Exec).rows(built)))).toBe('TX_FINISHED');
    expect(await ids(d)).toEqual(['a']);
  });

  it('a floating promise from inside the body fails on its first statement and never reaches the root', async () => {
    const d = await db();
    let floating: Promise<unknown> | undefined;
    await d.tx(async (tx) => {
      await add(tx, 'a');
      floating = (async () => {
        await turn();
        await add(d, 'late'); // through the ROOT handle: the dead frame travels with the async context
      })();
    });
    expect(code(await rejection(floating as Promise<unknown>))).toBe('TX_FINISHED');
    expect(await ids(d)).toEqual(['a']);
  });

  it('a timer started inside the body fails the same way, after a rollback too', async () => {
    const d = await db();
    const late: Promise<unknown>[] = [];
    const start = () =>
      late.push(new Promise((resolve) => setTimeout(() => resolve(rejection(add(d, 'late'))), 1)));
    await d.tx(async () => start());
    await expect(
      d.tx(async () => {
        start();
        throw new Error('no');
      }),
    ).rejects.toThrow('no');
    expect((await Promise.all(late)).map(code)).toEqual(['TX_FINISHED', 'TX_FINISHED']);
    expect(await ids(d)).toEqual([]);
    // the caller's own continuation after `await db.tx(...)` is outside the frame
    await add(d, 'after');
    expect(await ids(d)).toEqual(['after']);
  });

  it('no floating statement slips out between the end of the body and the end of the transaction', async () => {
    const d = await db();
    const late: Promise<unknown>[] = [];
    await expect(
      d.tx(async () => {
        // statements that fire 0 to 12 microtasks after the body throws: each is in the transaction or refused
        for (let hops = 0; hops <= 12; hops++) {
          let p: Promise<unknown> = Promise.resolve();
          for (let h = 0; h < hops; h++) p = p.then(() => undefined);
          late.push(p.then(() => add(d, `late-${hops}`)).catch(code));
        }
        throw new Error('no');
      }),
    ).rejects.toThrow('no');
    await Promise.all(late);
    expect(await ids(d)).toEqual([]); // rolled back with the transaction, or TX_FINISHED: never written at the root
    expect(sqliteClient(d).inTransaction).toBe(false);
  });

  it('a body that throws with a savepoint still open rolls everything back; the orphan cannot touch the connection', async () => {
    const d = await db();
    const held = door();
    const thrown = new Error('outer fails');
    let orphan: Promise<unknown> | undefined;
    const caught = await rejection(
      d.tx(async (tx) => {
        orphan = tx.tx(async (inner) => {
          await add(inner, 'inner');
          await held.shut;
          await add(inner, 'inner2');
        });
        await turn();
        throw thrown;
      }),
    );
    expect(caught).toBe(thrown);
    // someone else's transaction is open when the orphan wakes up
    const other = d.tx(async (tx) => {
      await add(tx, 'other');
      held.open();
      await turn();
      await turn();
    });
    expect(code(await rejection(orphan as Promise<unknown>))).toBe('TX_FINISHED');
    await other;
    expect(await ids(d)).toEqual(['other']);
    expect(sqliteClient(d).inTransaction).toBe(false);
  });

  it('a body that returns with a savepoint still open does not commit', async () => {
    const d = await db();
    const held = door();
    let orphan: Promise<unknown> | undefined;
    const e = await rejection(
      d.tx(async (tx) => {
        await add(tx, 'a');
        orphan = tx.tx(async (inner) => {
          await add(inner, 'inner');
          await held.shut;
        });
      }),
    );
    expect(code(e)).toBe('TX_UNFINISHED');
    held.open();
    expect(code(await rejection(orphan as Promise<unknown>))).toBe('TX_FINISHED');
    expect(await ids(d)).toEqual([]);
  });
});

describe('errors while finishing', () => {
  it('rethrows the body error when there is nothing left to roll back', async () => {
    const d = await db();
    const thrown = new Error('body');
    const caught = await rejection(
      d.tx(async (tx) => {
        await add(tx, 'a');
        sqliteClient(d).exec('ROLLBACK'); // what SQLite does by itself on a full disk
        throw thrown;
      }),
    );
    expect(caught).toBe(thrown);
    expect(await ids(d)).toEqual([]);
  });

  it('a failing COMMIT rejects with a DbError and frees the gate', async () => {
    const d = await db();
    const e = await rejection(
      d.tx(async (tx) => {
        await add(tx, 'a');
        sqliteClient(d).exec('ROLLBACK');
      }),
    );
    expect(e).toBeInstanceOf(DbError);
    expect((e as DbError).message).toMatch(/no transaction is active/);
    await add(d, 'b');
    expect(await ids(d)).toEqual(['b']);
  });
});

describe('watchdog', () => {
  it('reports a slow transaction with the time and the call site, while open and when it ends', async () => {
    const seen: SlowTx[] = [];
    const d = await db({ txSlowMs: 5, onSlowTx: (t) => seen.push(t) });
    await d.tx(async (tx) => {
      await add(tx, 'quick');
    });
    expect(seen).toEqual([]);
    await d.tx(async function slowBody(tx) {
      await add(tx, 'a');
      await new Promise((resolve) => setTimeout(resolve, 15));
    });
    expect(seen.map((t) => t.state)).toEqual(['open', 'committed']);
    expect(seen[1]?.ms).toBeGreaterThanOrEqual(5);
    expect(seen[1]?.stack).toContain('sqlite.test.ts');
    await expect(
      d.tx(async () => {
        await new Promise((resolve) => setTimeout(resolve, 15));
        throw new Error('no');
      }),
    ).rejects.toThrow('no');
    expect(seen.at(-1)?.state).toBe('rolled_back');
  });

  it('a reporter that throws changes nothing', async () => {
    const d = await db({
      txSlowMs: 1,
      onSlowTx: () => {
        throw new Error('logger down');
      },
    });
    await d.tx(async (tx) => {
      await add(tx, 'a');
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    expect(await ids(d)).toEqual(['a']);
  });

  it('txFailMs fails a transaction at commit time when it was held too long', async () => {
    const d = await db({ txFailMs: 5 });
    const e = await rejection(
      d.tx(async (tx) => {
        await add(tx, 'a');
        const until = performance.now() + 8;
        while (performance.now() < until); // busy: no timer can fire, so only the commit-time check sees it
      }),
    );
    expect(code(e)).toBe('TX_HELD_TOO_LONG');
    expect(await ids(d)).toEqual([]);
    await d.tx(async (tx) => {
      await add(tx, 'quick');
    });
    expect(await ids(d)).toEqual(['quick']);
  });

  it('txFailMs ends a body that never settles: rolled back, gate freed, the late body dead', async () => {
    const seen: SlowTx[] = [];
    const d = await db({ txFailMs: 10, txSlowMs: 2, onSlowTx: (t) => seen.push(t) });
    let late: Promise<unknown> | undefined;
    const never = d.tx(async (tx) => {
      await add(tx, 'a');
      late = new Promise((resolve) => setTimeout(() => resolve(rejection(add(tx, 'late'))), 25));
      await new Promise(() => undefined);
    });
    const queued = ids(d); // waits behind the stuck transaction instead of hanging for ever
    expect(code(await rejection(never))).toBe('TX_HELD_TOO_LONG');
    expect(await queued).toEqual([]);
    expect(seen.map((t) => t.state)).toEqual(['open', 'rolled_back']);
    expect(code(await late)).toBe('TX_FINISHED');
    expect(await ids(d)).toEqual([]);
  });

  it('txStrict fails a body that let the event loop turn, and no body that awaited statements only', async () => {
    const d = await db({ txStrict: true });
    await d.tx(async (tx) => {
      for (let n = 0; n < 200; n++) await add(tx, `u${n}`);
      await Promise.all([tx.tx((a) => add(a, 'x')), tx.tx((b) => add(b, 'y')), ids(tx)]);
      await Promise.resolve(); // microtasks are not turns
    });
    expect((await ids(d)).length).toBe(202);
    const e = await rejection(
      d.tx(async (tx) => {
        await add(tx, 'z');
        await turn(); // stands for argon2, sharp, fs, fetch
      }),
    );
    expect(code(e)).toBe('TX_YIELDED');
    expect((await ids(d)).length).toBe(202);
    // waiting for the gate is not the body's doing
    const held = door();
    const first = d.tx(async () => undefined);
    const second = d.tx(async (tx) => add(tx, 'second'));
    held.open();
    await Promise.all([first, second]);
  });

  it('reads the test hooks from the environment', async () => {
    process.env.SESHATLAS_TX_STRICT = '1';
    process.env.SESHATLAS_TX_FAIL_MS = '5000';
    try {
      const d = await db();
      expect(code(await rejection(d.tx(() => turn())))).toBe('TX_YIELDED');
      const off = await db({ txStrict: false });
      await off.tx(() => turn());
    } finally {
      delete process.env.SESHATLAS_TX_STRICT;
      delete process.env.SESHATLAS_TX_FAIL_MS;
    }
  });
});

describe('close and the whole-database operations', () => {
  it('close waits for what is queued, then refuses', async () => {
    const d = await openSqliteDb(':memory:');
    const held = door();
    const order: string[] = [];
    const t = d
      .tx(async (tx) => {
        await add(tx, 'a');
        await held.shut;
      })
      .then(() => order.push('tx'));
    const read = ids(d).then((r) => {
      order.push('read');
      return r;
    });
    const closed = d.close().then(() => order.push('closed'));
    const tooLate = rejection(ids(d)); // queued behind the close
    await turn();
    expect(order).toEqual([]);
    held.open();
    await Promise.all([t, closed]);
    expect(await read).toEqual(['a']);
    expect(order).toEqual(['tx', 'read', 'closed']);
    expect(code(await tooLate)).toBe('DB_CLOSED');
    expect(code(await rejection(ids(d)))).toBe('DB_CLOSED');
    expect(code(await rejection(d.tx(async () => undefined)))).toBe('DB_CLOSED');
    await d.close(); // again: nothing happens
  });

  it('refuses close, checkpoint and backup inside a transaction, and still closes afterwards', async () => {
    const d = await openSqliteDb(':memory:');
    await d.tx(async () => {
      expect(code(await rejection(d.close()))).toBe('IN_TX');
      expect(code(await rejection(d.checkpoint()))).toBe('IN_TX');
      expect(code(await rejection(d.backupTo('/nowhere')))).toBe('IN_TX');
    });
    await d.close();
    expect(code(await rejection(d.ping()))).toBe('DB_CLOSED');
  });

  it('checkpoints, copies and checks a database file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'seshatlas-facade-'));
    try {
      const d = await openSqliteDb(join(dir, 'db.sqlite'));
      open.push(d);
      await add(d, 'a');
      expect(await d.checkpoint()).toBe(true);
      expect(statSync(join(dir, 'db.sqlite-wal')).size).toBe(0);
      await d.backupTo(join(dir, 'copy.sqlite'));
      const copy = await openSqliteDb(join(dir, 'copy.sqlite'));
      open.push(copy);
      expect(await ids(copy)).toEqual(['a']);
      expect(await d.integrityCheck()).toEqual([]);
      // an orphan row, written with the checks off, is reported by table and never by value
      const client = sqliteClient(d);
      client.pragma('foreign_keys = OFF');
      client.exec(
        "INSERT INTO invites (id, token_hash, role, created_by, created_at, expires_ms) VALUES ('i', 'h', 'member', 'zxj-nobody', 't', 1)",
      );
      client.pragma('foreign_keys = ON');
      expect(await d.integrityCheck()).toEqual([
        'foreign key: a row of invites points at no row of users',
      ]);
    } finally {
      for (const d of open.splice(0)) await d.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// A purge commits and then empties the write-ahead log, so that the purged text does not stay in the `-wal` file. A reader in
// another process (an export, `seshatctl`) that began before the purge holds the log back: the checkpoint cannot truncate it.
describe('checkpoint while another handle reads', () => {
  const SECRET = 'zxj-purged-marker-8c41';
  const nap = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  /** The server's handle and a second one on the same file, standing for the other process. Everything is closed and removed after. */
  async function twoHandles(
    retryMs: number[],
    body: (h: {
      wal: string;
      server: Db;
      /**
       * A read on the other handle that has read and stays open until the test ends or `end()`. By hand (`BEGIN`), so that nothing of
       * the facade runs when it ends: the facade's reader-side checkpoint would hide whether the server's retries work.
       */
      reading: () => Promise<{ end: () => Promise<void> }>;
      /** The same, as a facade `readOnly` transaction (what a mirror render or a subject export is) that ends in a throw if `fails`. */
      readingTx: (fails?: boolean) => Promise<{ end: () => Promise<void> }>;
    }) => Promise<void>,
  ) {
    const dir = mkdtempSync(join(tmpdir(), 'seshatlas-facade-'));
    const file = join(dir, 'db.sqlite');
    const server = await openSqliteDb(file, { checkpointRetryMs: retryMs });
    const other = await openSqliteDb(file);
    const raw = sqliteClient(other);
    const doors: (() => void)[] = [];
    const ending: Promise<unknown>[] = [];
    try {
      await body({
        wal: `${file}-wal`,
        server,
        reading: async () => {
          raw.exec('BEGIN'); // the other process's read, held open by hand until the test ends it
          raw.prepare('SELECT count(*) FROM users').get(); // the snapshot starts at the first read
          return {
            end: async () => {
              raw.exec('COMMIT');
            },
          };
        },
        readingTx: async (fails = false) => {
          const held = door();
          const inside = door();
          doors.push(held.open);
          const finished = other.tx(
            async (tx) => {
              await ids(tx); // the snapshot starts at the first read
              inside.open();
              await held.shut;
              if (fails) throw new Error('the render failed');
            },
            { readOnly: true },
          );
          ending.push(finished);
          await inside.shut;
          return {
            end: async () => {
              held.open();
              await finished.catch(() => undefined);
            },
          };
        },
      });
    } finally {
      for (const open of doors) open();
      await Promise.allSettled(ending);
      if (raw.inTransaction) raw.exec('COMMIT'); // the read ends even when an assertion failed
      await server.close();
      await other.close();
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const checkpointCalls = (spy: { mock: { calls: unknown[][] } }) =>
    spy.mock.calls.filter(([p]) => String(p).startsWith('wal_checkpoint')).length;

  it('answers false without throwing and without freezing for the busy timeout; the retry empties the log once the read ends', async () => {
    await twoHandles([100, 200, 400, 800], async ({ wal, server, reading }) => {
      await server.checkpoint(); // a clean log
      await add(server, SECRET); // committed: the text is in the log
      const reader = await reading(); // its snapshot has the row
      await server.exec(server.delete(users).where(eq(users.id, SECRET))); // the purge commits after the snapshot
      const t0 = Date.now();
      const done = await server.checkpoint();
      const took = Date.now() - t0;
      const inLog = readFileSync(wal).includes(SECRET); // looked at before the reader ends
      await reader.end();
      expect(done).toBe(false); // the log could not be emptied, and nothing was thrown
      expect(took).toBeLessThan(1500); // the busy timeout of the handle is 5000 ms
      expect(inLog).toBe(true); // the problem is real: the purged text is still readable in the log
      // the retry of the facade: no caller waits for it
      const end = Date.now() + 8000;
      while (statSync(wal).size > 0 && Date.now() < end) await nap(20);
      expect(statSync(wal).size).toBe(0);
      expect(readFileSync(wal).includes(SECRET)).toBe(false);
    });
  });

  it('tries again as often as the schedule says and no more, one chain at a time', async () => {
    await twoHandles([30, 30, 30], async ({ server, reading }) => {
      const pragma = vi.spyOn(sqliteClient(server), 'pragma');
      await reading();
      await add(server, 'cp-a'); // a commit after the reader's snapshot: the log cannot be emptied while it reads
      expect(await server.checkpoint()).toBe(false);
      expect(await server.checkpoint()).toBe(false); // a second purge while a chain is pending starts no second chain
      await nap(400);
      expect(checkpointCalls(pragma)).toBe(2 + 3); // the two calls, and the three retries of the one chain
      expect(await server.checkpoint()).toBe(false); // the schedule is over: a new purge starts a new chain
      await nap(400);
      expect(checkpointCalls(pragma)).toBe(2 + 3 + 1 + 3);
    });
  });

  // The pair the server's retries cannot cover: `seshatctl users delete` purges while the server renders. The CLI closes its database
  // (and so its timer) right after the purge, and nobody is left to empty the log when the server's read ends: the reader does it.
  it('the reader empties the log when its read ends, whoever purged and whether or not the purger is still there', async () => {
    await twoHandles([], async ({ wal, server, readingTx }) => {
      await server.checkpoint(); // a clean log
      await add(server, SECRET);
      const render = await readingTx(); // the snapshot has the row
      await server.exec(server.delete(users).where(eq(users.id, SECRET))); // the purge commits after it
      expect(await server.checkpoint()).toBe(false); // held back; this handle has no retries, as if it were closing
      expect(readFileSync(wal).includes(SECRET)).toBe(true);
      await render.end();
      const end = Date.now() + 8000;
      while (statSync(wal).size > 0 && Date.now() < end) await nap(20);
      expect(statSync(wal).size).toBe(0);
      expect(readFileSync(wal).includes(SECRET)).toBe(false);
    });
  });

  it('also when its read fails', async () => {
    await twoHandles([], async ({ wal, server, readingTx }) => {
      await server.checkpoint();
      await add(server, SECRET);
      const render = await readingTx(true);
      await server.exec(server.delete(users).where(eq(users.id, SECRET)));
      expect(await server.checkpoint()).toBe(false);
      await render.end();
      const end = Date.now() + 8000;
      while (statSync(wal).size > 0 && Date.now() < end) await nap(20);
      expect(readFileSync(wal).includes(SECRET)).toBe(false);
    });
  });

  it('a read-only transaction inside a transaction is a savepoint and asks for no checkpoint', async () => {
    await twoHandles([], async ({ server }) => {
      const pragma = vi.spyOn(sqliteClient(server), 'pragma');
      const asked = vi.spyOn(server, 'checkpoint');
      await server.tx(async (tx) => {
        await tx.tx(async () => undefined, { readOnly: true });
        await server.tx(async () => undefined, { readOnly: true }); // on the root handle, but inside a body: the same savepoint
      });
      await nap(50); // one asked for at the end of either would have run by now
      expect(asked).not.toHaveBeenCalled();
      expect(checkpointCalls(pragma)).toBe(0);
      await server.tx(async () => undefined, { readOnly: true }); // at top level it does: one, after the transaction
      await nap(50);
      expect(asked).toHaveBeenCalledTimes(1);
      expect(checkpointCalls(pragma)).toBe(1);
    });
  });

  it('close() ends a pending retry and makes one last attempt in its place', async () => {
    await twoHandles([60], async ({ server, reading }) => {
      sqliteClient(server).pragma('busy_timeout = 200'); // the handle's whole wait: 5000 in production
      const pragma = vi.spyOn(sqliteClient(server), 'pragma');
      await reading();
      await add(server, 'cp-b');
      expect(await server.checkpoint()).toBe(false);
      await server.close();
      await nap(200);
      expect(checkpointCalls(pragma)).toBe(2); // the purge's and the last one of close(); the retry of the timer did not run
    });
  });

  // `seshatctl` closes its database right after a purge and its retries die with it: the last attempt at close() is all it has.
  it('the last attempt of close() waits the whole busy_timeout for a reader, not 100 ms', async () => {
    await twoHandles([60_000], async ({ wal, server, reading }) => {
      sqliteClient(server).pragma('busy_timeout = 600'); // 5000 in production
      await server.checkpoint();
      await add(server, SECRET);
      await reading();
      await server.exec(server.delete(users).where(eq(users.id, SECRET)));
      expect(await server.checkpoint()).toBe(false); // a retry is pending, a minute away
      const t0 = Date.now();
      await server.close();
      expect(Date.now() - t0).toBeGreaterThanOrEqual(500);
      expect(readFileSync(wal).includes(SECRET)).toBe(true); // the reader stayed: the purge's warning stands
    });
  });

  it('the last attempt of close() empties the log when the reader has ended by then', async () => {
    await twoHandles([60_000], async ({ wal, server, reading }) => {
      await server.checkpoint();
      await add(server, SECRET);
      const reader = await reading();
      await server.exec(server.delete(users).where(eq(users.id, SECRET)));
      expect(await server.checkpoint()).toBe(false);
      await reader.end(); // before the retry, a minute away, would have run
      await server.close();
      expect(statSync(wal).size).toBe(0);
    });
  });

  it('close() asks for no checkpoint when nothing was held back', async () => {
    await twoHandles([60_000], async ({ server }) => {
      const pragma = vi.spyOn(sqliteClient(server), 'pragma');
      expect(await server.checkpoint()).toBe(true); // no retry is pending
      await server.close();
      expect(checkpointCalls(pragma)).toBe(1);
    });
  });

  it('is refused, as before, inside a transaction (the retry never runs there either)', async () => {
    const d = await db();
    await d.tx(async () => {
      expect(code(await rejection(d.checkpoint()))).toBe('IN_TX');
    });
    expect(await d.checkpoint()).toBe(true); // an in-memory database has no log to hold back
  });
});

describe('errors', () => {
  const MARKER = 'zxj-marker-value';

  it('a unique violation is a DbError that names table and column and holds no value', async () => {
    const d = await db();
    await add(d, 'a', { username_key: MARKER });
    const e = (await rejection(add(d, 'b', { username_key: MARKER, username: MARKER }))) as DbError;
    expect(e).toBeInstanceOf(DbError);
    expect(e).toMatchObject({
      name: 'DbError',
      kind: 'unique',
      code: 'SQLITE_CONSTRAINT_UNIQUE',
      backend: 'sqlite',
      message: 'UNIQUE constraint failed: users.username_key', // what better-sqlite3 says, unchanged
      table: 'users',
      columns: ['username_key'],
    });
    expect(isUniqueViolation(e)).toBe(true);
    expect(uniqueViolationOn(e, 'username_key')).toBe('users');
    expect(uniqueViolationOn(e, 'id')).toBeUndefined();
    for (const text of [
      e.message,
      e.stack,
      JSON.stringify(e),
      inspect(e, { depth: 9, showHidden: true }),
    ])
      expect(text).not.toContain(MARKER);
    expect(e.cause).toBeUndefined();

    // a primary key is unique too, and a wrapper is seen through
    const pk = await rejection(add(d, 'a'));
    expect(pk).toMatchObject({ kind: 'unique', code: 'SQLITE_CONSTRAINT_PRIMARYKEY' });
    expect(uniqueViolationOn(new Error('TRANSFER_BLOCKED', { cause: pk }), 'id')).toBe('users');
    expect(isUniqueViolation(new Error('wrapped', { cause: pk }))).toBe(true);
    expect(isUniqueViolation(new Error('UNIQUE constraint failed: users.id'))).toBe(false);
  });

  it('maps foreign key, not null, check and composite keys', async () => {
    const d = await db();
    const invite = {
      id: 'i',
      token_hash: 'h',
      role: 'member' as const,
      created_at: 't',
      expires_ms: 1,
    };
    const fk = await rejection(d.exec(d.insert(invites).values({ ...invite, created_by: MARKER })));
    expect(fk).toMatchObject({ kind: 'foreign_key', code: 'SQLITE_CONSTRAINT_FOREIGNKEY' });
    expect(isForeignKeyViolation(fk)).toBe(true);
    const nn = await rejection(
      d.rawExec(sql`INSERT INTO users (id, created_at, updated_at) VALUES (${MARKER}, NULL, 't')`),
    );
    expect(nn).toMatchObject({ kind: 'not_null', table: 'users', columns: ['created_at'] });
    // Drizzle wraps the error of a raw run() with the statement text: the DbError carries the driver's message only
    expect((nn as DbError).message).toBe('NOT NULL constraint failed: users.created_at');
    expect(inspect(nn, { depth: 9 })).not.toContain('INSERT');

    const client = sqliteClient(d);
    client.exec(
      'CREATE TABLE t (a TEXT, b TEXT, c TEXT, n INTEGER CONSTRAINT positive CHECK (n > 0)); CREATE UNIQUE INDEX t_ab ON t (a, b); CREATE UNIQUE INDEX t_low ON t (lower(c))',
    );
    expect(await rejection(d.rawExec(sql`INSERT INTO t (n) VALUES (0)`))).toMatchObject({
      kind: 'check',
      constraint: 'positive',
      table: undefined,
    });
    await d.rawExec(sql`INSERT INTO t (a, b, c, n) VALUES ('x', 'y', 'One', 1)`);
    expect(
      await rejection(d.rawExec(sql`INSERT INTO t (a, b, c, n) VALUES ('x', 'y', 'Two', 1)`)),
    ).toMatchObject({ kind: 'unique', table: 't', columns: ['a', 'b'] });
    // an expression index has no column list: SQLite names the index
    expect(
      await rejection(d.rawExec(sql`INSERT INTO t (a, b, c, n) VALUES ('x2', 'y2', 'ONE', 1)`)),
    ).toMatchObject({ kind: 'unique', constraint: 't_low', table: undefined });
    expect(await rejection(d.rawRows(sql`SELECT * FROM no_such_table`))).toMatchObject({
      kind: 'other',
      code: 'SQLITE_ERROR',
    });
  });

  it('leaves everything that is not a driver error alone', async () => {
    const d = await db();
    const mine = new TypeError('a bug');
    expect(mapSqliteError(mine)).toBe(mine);
    const again = new DbError({ kind: 'other', code: 'X', backend: 'sqlite', message: 'm' });
    expect(mapSqliteError(again)).toBe(again);
    // a programmer error inside a statement is not dressed up as a database error
    const e = await rejection(d.rows({ all: () => { throw mine; } })); // biome-ignore format: one line reads better
    expect(e).toBe(mine);
  });
});

describe('claims under concurrency', () => {
  const N = 50;
  async function seeded() {
    const d = await db();
    await add(d, 'prize');
    return d;
  }
  const winners = async (claim: (n: number) => Promise<boolean>) =>
    (await Promise.all(Array.from({ length: N }, (_, n) => claim(n)))).filter(Boolean).length;
  const claimSql = (x: Exec, n: number) =>
    x.exec(
      x
        .update(users)
        .set({ status: 'disabled', username: `winner-${n}` })
        .where(eq(users.status, 'active')),
    );

  it('one bare UPDATE ... WHERE state, checked by changes, has exactly one winner', async () => {
    const d = await seeded();
    expect(await winners(async (n) => (await claimSql(d, n)).changes === 1)).toBe(1);
  });

  it('so has a transactional claimer that reads, lets the loop turn, then writes', async () => {
    const d = await seeded();
    const claim = (n: number) =>
      d.tx(async (tx) => {
        const row = await tx.row(tx.select().from(users).where(eq(users.id, 'prize')));
        if (row?.status !== 'active') return false;
        await turn();
        await tx.exec(
          tx
            .update(users)
            .set({ status: 'disabled', username: `winner-${n}` })
            .where(eq(users.id, 'prize')),
        );
        return true;
      });
    expect(await winners(claim)).toBe(1);
    expect((await d.row(d.select().from(users)))?.username).toBe('winner-0');
  });

  it('while read-then-write outside a transaction lets everyone win (why the rule exists)', async () => {
    const d = await seeded();
    const claim = async (n: number) => {
      const row = await d.row(d.select().from(users).where(eq(users.id, 'prize')));
      if (row?.status !== 'active') return false;
      await d.exec(
        d
          .update(users)
          .set({ status: 'disabled', username: `winner-${n}` })
          .where(eq(users.id, 'prize')),
      );
      return true;
    };
    expect(await winners(claim)).toBe(N);
  });
});
