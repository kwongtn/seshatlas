// The two options of `db.tx` on real databases (ADR-0149): `readOnly` (a long read that must not take the writer's place)
// and the named `lock`s (cross-process check-then-write on PostgreSQL). Two handles on one SQLite file, or two `openPgDb`
// pools on one database, stand for two processes (the server and `seshatctl`). The PostgreSQL parts need
// SESHATLAS_TEST_DATABASE_URL and create scratch databases named m11f_*, dropped at the end. Every hook that opens a window
// asserts that it fired (`until` fails on a timeout), and the controls show the race is real without the option.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { eq, like, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PG_MIGRATIONS } from '../../scripts/pg-parity.js';
import { type Db, DbError, type Exec, isRetryable, TX_LOCKS, type TxOptions } from './exec.js';
import { lockState as lockStateOf } from './fixtures-tx.js';
import { openPgDb, type PgOptions } from './pg.js';
import { MIGRATE_LOCK_KEY, SERVER_LOCK_KEY, TX_LOCK_KEYS } from './pg-locks.js';
import * as pgTables from './schema.pg.js';
import * as lite from './schema.sqlite.js';
import { openSqliteDb, sqliteClient } from './sqlite.js';

const url = process.env.SESHATLAS_TEST_DATABASE_URL;
type Tables = typeof lite;
const at = '2026-12-10T00:00:00Z';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** A door a test holds shut to keep a transaction body open. */
function door() {
  let open!: () => void;
  const shut = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { shut, open };
}
/** Waits for a condition the test arranged, and fails (never hangs) when it does not come. */
async function until(cond: () => boolean | Promise<boolean>, what: string, ms = 8000) {
  const end = Date.now() + ms;
  while (!(await cond())) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(10);
  }
}
const rejection = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected a rejection');
    },
    (e: unknown) => e,
  );
const code = (e: unknown) => (e instanceof DbError ? e.code : `not a DbError: ${String(e)}`);
/** Everything a log line could print of an error. */
const shown = (e: unknown) => `${inspect(e, { depth: 6 })} ${JSON.stringify(e)} ${String(e)}`;

interface Scratch {
  kind: 'sqlite' | 'pg';
  db: Db;
  /** Another handle on the same database, as a second process holds one (PostgreSQL: with the options of `openPgDb`). Open it before a transaction is open. */
  more: (opts?: PgOptions) => Promise<Db>;
  /** PostgreSQL: a session of its own on the scratch database (pg_locks, pg_stat_activity, session locks). */
  watcher: pg.Client;
  /** PostgreSQL: a handle that nothing else uses, so that looking at `pg_locks` never queues behind a transaction under test. */
  observer: Db;
  close: () => Promise<void>;
}
let seq = 0;

async function sqliteScratch(): Promise<Scratch> {
  const dir = mkdtempSync(join(tmpdir(), 'seshatlas-txopts-'));
  const file = join(dir, 'db.sqlite');
  const handles: Db[] = [];
  const more = async () => {
    const h = await openSqliteDb(file, { txStrict: false });
    // a process that has to wait for the file gives up quickly: the tests that expect it must not take 5 s
    sqliteClient(h).pragma('busy_timeout = 100');
    handles.push(h);
    return h;
  };
  const db = await more();
  return {
    kind: 'sqlite',
    db,
    more,
    watcher: undefined as never,
    observer: undefined as never,
    close: async () => {
      for (const h of handles) await h.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

async function pgScratch(settings: string[] = []): Promise<Scratch> {
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  const name = `m11f_${process.pid}_${Date.now().toString(36)}_${seq++}`;
  await admin.query(`CREATE DATABASE "${name}"`);
  for (const s of settings) await admin.query(`ALTER DATABASE "${name}" SET ${s}`);
  const scratch = new URL(url as string);
  scratch.pathname = `/${name}`;
  const connectionString = scratch.toString();
  const pool = new pg.Pool({ connectionString, max: 1 });
  await migrate(drizzle({ client: pool }), { migrationsFolder: PG_MIGRATIONS });
  await pool.end();
  const handles: Db[] = [];
  const more = async (opts?: PgOptions) => {
    const h = await openPgDb({ connectionString, max: 2 }, opts);
    handles.push(h);
    return h;
  };
  const watcher = new pg.Client({ connectionString });
  watcher.on('error', () => {});
  await watcher.connect();
  return {
    kind: 'pg',
    db: await more(),
    more,
    watcher,
    observer: await more(),
    close: async () => {
      await watcher.end().catch(() => {});
      for (const h of handles) await h.close();
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    },
  };
}

const tablesOf = (s: Scratch): Tables => (s.kind === 'pg' ? (pgTables as unknown as Tables) : lite);

/** Who holds, and who waits for, the advisory lock `key` in the scratch database. */
const lockState = (s: Scratch, key: bigint) => lockStateOf(s.observer, key);

describe('the lock keys', () => {
  it('are the 8 ASCII bytes of their text as a big-endian int64, one per name, all distinct', () => {
    expect(Object.keys(TX_LOCK_KEYS).sort()).toEqual([...TX_LOCKS].sort());
    const keys = [MIGRATE_LOCK_KEY, SERVER_LOCK_KEY, ...Object.values(TX_LOCK_KEYS)];
    expect(new Set(keys).size).toBe(keys.length);
    expect(TX_LOCK_KEYS).toEqual({
      setup: Buffer.from('SeshSetp', 'latin1').readBigInt64BE(0),
      admins: Buffer.from('SeshAdmn', 'latin1').readBigInt64BE(0),
      room: Buffer.from('SeshRoom', 'latin1').readBigInt64BE(0),
    });
  });

  it('are documented with their decimal values and halves (what pg_locks shows)', () => {
    expect(TX_LOCK_KEYS.setup).toBe(6009336169708745840n); // classid 1399157608, objid 1399157872
    expect(TX_LOCK_KEYS.admins).toBe(6009336169406688622n); // classid 1399157608, objid 1097100654
    expect(TX_LOCK_KEYS.room).toBe(6009336169692622701n); // classid 1399157608, objid 1383034733
  });
});

const backends: [name: string, skip: boolean, open: () => Promise<Scratch>][] = [
  ['SQLite', false, sqliteScratch],
  ['PostgreSQL 19', !url, () => pgScratch()],
];

for (const [name, skip, open] of backends)
  describe.skipIf(skip)(`readOnly on ${name}`, () => {
    let s: Scratch;
    let db: Db;
    let b: Db;
    let t: Tables;
    beforeAll(async () => {
      s = await open();
      db = s.db;
      b = await s.more();
      t = tablesOf(s);
    }, 120_000);
    afterAll(async () => {
      await s?.close();
    });

    const add = (x: Exec, id: string) =>
      x.exec(x.insert(t.users).values({ id, created_at: at, updated_at: at }));
    const ids = async (x: Exec, prefix: string) =>
      (
        await x.rows(
          x
            .select({ id: t.users.id })
            .from(t.users)
            .where(like(t.users.id, `${prefix}%`))
            .orderBy(t.users.id),
        )
      ).map((r) => r.id);
    const queryOnly = () => sqliteClient(db).pragma('query_only', { simple: true });

    it('refuses a write with TX_READ_ONLY, dooms the transaction, and leaves the connection writable', async () => {
      let refused: unknown;
      let after: unknown;
      const ended = await rejection(
        db.tx(
          async (tx) => {
            expect(await ids(tx, 'ro1-')).toEqual([]); // reads work
            refused = await rejection(add(tx, 'ro1-a'));
            after = await rejection(ids(tx, 'ro1-')); // a failed statement dooms the transaction, as on PostgreSQL
          },
          { readOnly: true },
        ),
      );
      expect(refused).toMatchObject({
        name: 'DbError',
        kind: 'misuse',
        code: 'TX_READ_ONLY',
        backend: db.kind,
      });
      expect(code(after)).toBe('TX_ABORTED');
      expect(code(ended)).toBe('TX_ABORTED');
      expect(await ids(db, 'ro1-')).toEqual([]);
      // writable again: SQLite's query_only is off, PostgreSQL's client went back to the pool
      await add(db, 'ro1-b');
      await db.tx((tx) => add(tx, 'ro1-c'));
      expect(await ids(db, 'ro1-')).toEqual(['ro1-b', 'ro1-c']);
    });

    it('refuses a raw write the same way, lets the error out as it is, and names no value', async () => {
      const marker = 'MARKER-ro2-7c1d';
      const e = await rejection(
        db.tx(
          (tx) =>
            tx.rawExec(
              sql`INSERT INTO users (id, created_at, updated_at) VALUES (${marker}, ${at}, ${at})`,
            ),
          {
            readOnly: true,
          },
        ),
      );
      expect(e).toMatchObject({ kind: 'misuse', code: 'TX_READ_ONLY', backend: db.kind });
      expect(shown(e)).not.toContain(marker);
      expect((e as DbError).cause).toBeUndefined();
      expect(await ids(db, 'MARKER-ro2')).toEqual([]);
    });

    it.skipIf(name !== 'SQLite')(
      'SQLite: query_only is on for the length of the transaction and off again after a commit, a throw and a refused write',
      async () => {
        expect(queryOnly()).toBe(0);
        await db.tx(
          async () => {
            expect(queryOnly()).toBe(1);
          },
          { readOnly: true },
        );
        expect(queryOnly()).toBe(0);
        await rejection(
          db.tx(
            async () => {
              expect(queryOnly()).toBe(1);
              throw new Error('boom');
            },
            { readOnly: true },
          ),
        );
        expect(queryOnly()).toBe(0);
        await rejection(db.tx((tx) => add(tx, 'ro3-a'), { readOnly: true }));
        expect(queryOnly()).toBe(0);
        await db.tx(async () => {
          expect(queryOnly()).toBe(0); // a plain transaction is not query_only
        });
        await add(db, 'ro3-b');
        expect(await ids(db, 'ro3-')).toEqual(['ro3-b']);
      },
    );

    it('reads one snapshot: a row another process commits meanwhile stays unseen until the transaction ends', async () => {
      await add(db, 'ro4-a');
      const seen = await db.tx(
        async (tx) => {
          const first = await ids(tx, 'ro4-');
          await add(b, 'ro4-b'); // the other process commits while this one reads (SQLite: it must not have to wait)
          return { first, second: await ids(tx, 'ro4-') };
        },
        { readOnly: true },
      );
      expect(seen).toEqual({ first: ['ro4-a'], second: ['ro4-a'] });
      expect(await ids(db, 'ro4-')).toEqual(['ro4-a', 'ro4-b']);
    });

    it.skipIf(name === 'SQLite')(
      'control: a plain transaction on PostgreSQL does see it (read committed), so the snapshot above is the option’s',
      async () => {
        await add(db, 'ro5-a');
        const seen = await db.tx(async (tx) => {
          const first = await ids(tx, 'ro5-');
          await add(b, 'ro5-b');
          return { first, second: await ids(tx, 'ro5-') };
        });
        expect(seen).toEqual({ first: ['ro5-a'], second: ['ro5-a', 'ro5-b'] });
      },
    );

    it.skipIf(name !== 'SQLite')(
      'SQLite: a long read-only transaction leaves the file to the other process; a plain one makes it wait and fail',
      async () => {
        const held = door();
        const inside = door();
        const held2 = door();
        const inside2 = door();
        try {
          // the old behaviour (BEGIN IMMEDIATE for every transaction) is the control: the writer is refused
          const plain = db.tx(async () => {
            inside.open();
            await held.shut;
          });
          await inside.shut;
          const refused = await rejection(add(b, 'ro6-a'));
          expect(refused).toMatchObject({ kind: 'busy', code: 'SQLITE_BUSY' });
          held.open();
          await plain;

          // a read-only one holds a snapshot and no write lock: the second process writes and commits at once
          const long = db.tx(
            async (tx) => {
              await ids(tx, 'ro6-'); // the snapshot starts at the first read
              inside2.open();
              await held2.shut;
              return await ids(tx, 'ro6-');
            },
            { readOnly: true },
          );
          await inside2.shut;
          const t0 = Date.now();
          await add(b, 'ro6-b');
          const waited = Date.now() - t0;
          held2.open();
          expect(await long).toEqual([]); // the snapshot never saw the other process's row
          expect(waited).toBeLessThan(100); // busy_timeout is 100 ms on this handle: a wait would have failed above
          expect(await ids(db, 'ro6-')).toEqual(['ro6-b']);
        } finally {
          held.open();
          held2.open();
        }
      },
    );

    it('a nested transaction inherits read-only; a write one cannot be opened inside; inside a write one the option is ignored', async () => {
      const seen = await db.tx(
        async (tx) => {
          const nested = await rejection(tx.tx((inner) => add(inner, 'ro7-a')));
          const upgrade = await rejection(tx.tx(async () => undefined, { readOnly: false }));
          return { nested, upgrade, alive: await ids(tx, 'ro7-') };
        },
        { readOnly: true },
      );
      // a savepoint confines the refused write, and refusing an upgrade is not a failed statement: the outer one lives
      expect(seen.nested).toMatchObject({ kind: 'misuse', code: 'TX_READ_ONLY' });
      expect(seen.upgrade).toMatchObject({ kind: 'misuse', code: 'TX_READ_ONLY' });
      expect(seen.alive).toEqual([]);

      await db.tx(async (tx) => {
        await tx.tx((inner) => add(inner, 'ro7-b'), { readOnly: true }); // a savepoint cannot be downgraded
        await add(tx, 'ro7-c');
      });
      expect(await ids(db, 'ro7-')).toEqual(['ro7-b', 'ro7-c']);
    });

    it('a lock on a read-only transaction is misuse, and nothing runs', async () => {
      let ran = false;
      const e = await rejection(
        db.tx(
          async () => {
            ran = true;
          },
          { readOnly: true, lock: 'admins' },
        ),
      );
      expect(e).toMatchObject({ kind: 'misuse', code: 'TX_LOCK_READONLY', backend: db.kind });
      expect(ran).toBe(false);
      await db.ping();
    });
  });

describe('lock on SQLite', () => {
  it('is the file lock itself: the second handle cannot begin while the first holds it, and then sees its write', async () => {
    const s = await sqliteScratch();
    const held = door();
    try {
      const a = s.db;
      const b = await s.more();
      const t = lite;
      await a.exec(
        a.insert(t.users).values({ id: 'lk-ctr', created_at: at, updated_at: at, quota_bytes: 0 }),
      );
      const count = async (x: Exec) =>
        (
          await x.row(
            x.select({ q: t.users.quota_bytes }).from(t.users).where(eq(t.users.id, 'lk-ctr')),
          )
        )?.q ?? 0;
      const bump = (x: Exec, n: number) =>
        x.exec(
          x
            .update(t.users)
            .set({ quota_bytes: n + 1 })
            .where(eq(t.users.id, 'lk-ctr')),
        );
      const inside = door();
      const first = a.tx(
        async (tx) => {
          const n = await count(tx);
          inside.open();
          await held.shut;
          await bump(tx, n);
        },
        { lock: 'admins' },
      );
      await inside.shut;
      // BEGIN IMMEDIATE waits for the file for busy_timeout (100 ms here), then gives up
      const refused = await rejection(b.tx(async () => 'ran', { lock: 'admins' }));
      expect(refused).toMatchObject({ kind: 'busy', backend: 'sqlite' });
      expect(isRetryable(refused)).toBe(true);
      held.open();
      await first;
      await b.tx(async (tx) => bump(tx, await count(tx)), { lock: 'admins' });
      expect(await count(a)).toBe(2);
    } finally {
      held.open();
      await s.close();
    }
  });
});

describe.skipIf(!url)('lock on PostgreSQL 19', () => {
  let s: Scratch;
  let a: Db;
  let b: Db;
  const t = pgTables as unknown as Tables;
  beforeAll(async () => {
    s = await pgScratch();
    a = s.db;
    b = await s.more();
  }, 120_000);
  afterAll(async () => {
    await s?.close();
  });
  // a test that failed half way must not leave a session lock to the next one
  afterEach(async () => {
    await s.watcher.query('SELECT pg_advisory_unlock_all()');
  });

  const add = (x: Exec, id: string, more: Partial<typeof lite.users.$inferInsert> = {}) =>
    x.exec(x.insert(t.users).values({ id, created_at: at, updated_at: at, ...more }));
  const quota = async (x: Exec, id: string) =>
    (await x.row(x.select({ q: t.users.quota_bytes }).from(t.users).where(eq(t.users.id, id))))
      ?.q ?? 0;
  const setQuota = (x: Exec, id: string, q: number) =>
    x.exec(x.update(t.users).set({ quota_bytes: q }).where(eq(t.users.id, id)));

  /** Read the count, let the other process in, write count + 1: a check-then-write across two processes. */
  const bump = (h: Db, id: string, opts: TxOptions | undefined, hook: () => Promise<void>) =>
    h.tx(async (tx) => {
      const n = await quota(tx, id);
      await hook();
      await setQuota(tx, id, n + 1);
    }, opts);

  async function race(withLock: boolean) {
    const id = `lk-${withLock ? 'on' : 'off'}`;
    await add(a, id, { quota_bytes: 0 });
    const opts: TxOptions | undefined = withLock ? { lock: 'admins' } : undefined;
    const reached = { a: false, b: false };
    const gateA = door();
    const gateB = door();
    try {
      const first = bump(a, id, opts, async () => {
        reached.a = true;
        await gateA.shut;
      });
      await until(() => reached.a, 'the first process to read');
      const second = bump(b, id, opts, async () => {
        reached.b = true;
        await gateB.shut;
      });
      // without the lock the second reads and waits in its body; with it, it waits for the lock before its body
      await until(
        async () => reached.b || (await lockState(s, TX_LOCK_KEYS.admins)).waiting > 0,
        'the second process to read or to wait for the lock',
      );
      const waited = !reached.b;
      gateA.open();
      await first;
      gateB.open();
      await second;
      return { waited, final: await quota(a, id) };
    } finally {
      gateA.open();
      gateB.open();
    }
  }

  it('without the lock two processes read the same count and both write count + 1: an update is lost', async () => {
    expect(await race(false)).toEqual({ waited: false, final: 1 });
  });

  it('with the lock the second waits until the first has committed, and the result is the serial one', async () => {
    expect(await race(true)).toEqual({ waited: true, final: 2 });
  });

  it('is held until the transaction ends, by commit or by rollback, and then free', async () => {
    const key = TX_LOCK_KEYS.setup;
    expect(await lockState(s, key)).toEqual({ granted: 0, waiting: 0 });
    await a.tx(
      async () => {
        expect(await lockState(s, key)).toEqual({ granted: 1, waiting: 0 });
      },
      { lock: 'setup' },
    );
    expect(await lockState(s, key)).toEqual({ granted: 0, waiting: 0 });
    await rejection(
      a.tx(
        async () => {
          throw new Error('boom');
        },
        { lock: 'setup' },
      ),
    );
    expect(await lockState(s, key)).toEqual({ granted: 0, waiting: 0 });
    // other names do not wait for it
    const held = door();
    const inside = door();
    try {
      const one = a.tx(
        async () => {
          inside.open();
          await held.shut;
        },
        { lock: 'setup' },
      );
      await inside.shut;
      await b.tx(async () => undefined, { lock: 'admins' });
      held.open();
      await one;
    } finally {
      held.open();
    }
  });

  it('takes the names in one fixed order whatever the caller wrote: `setup` before `admins`', async () => {
    const { setup, admins } = TX_LOCK_KEYS;
    for (const names of [
      ['admins', 'setup'],
      ['setup', 'admins'],
    ] as const) {
      // someone else holds `setup`: the transaction waits at its first lock and holds nothing yet
      await s.watcher.query('SELECT pg_advisory_lock($1)', [setup]);
      let ran = false;
      const first = a.tx(
        async () => {
          ran = true;
        },
        { lock: names },
      );
      await until(async () => (await lockState(s, setup)).waiting === 1, 'a wait for `setup`');
      expect(await lockState(s, admins)).toEqual({ granted: 0, waiting: 0 });
      expect(ran).toBe(false);
      await s.watcher.query('SELECT pg_advisory_unlock($1)', [setup]);
      await first;
      expect(ran).toBe(true);

      // someone else holds `admins`: it already holds `setup` and waits for the second
      await s.watcher.query('SELECT pg_advisory_lock($1)', [admins]);
      const second = a.tx(async () => undefined, { lock: names });
      await until(async () => (await lockState(s, admins)).waiting === 1, 'a wait for `admins`');
      expect(await lockState(s, setup)).toEqual({ granted: 1, waiting: 0 });
      await s.watcher.query('SELECT pg_advisory_unlock($1)', [admins]);
      await second;
      expect(await lockState(s, setup)).toEqual({ granted: 0, waiting: 0 });
      expect(await lockState(s, admins)).toEqual({ granted: 0, waiting: 0 });
    }
  });

  it('two processes that name the same locks in opposite orders never deadlock', async () => {
    await add(a, 'dl-ctr', { quota_bytes: 0 });
    const flow = (h: Db, names: readonly ['admins', 'setup'] | readonly ['setup', 'admins']) =>
      h.tx(
        async (tx) => {
          const n = await quota(tx, 'dl-ctr');
          await sleep(3);
          await setQuota(tx, 'dl-ctr', n + 1);
        },
        { lock: names },
      );
    for (let round = 0; round < 10; round++)
      await Promise.all([flow(a, ['admins', 'setup']), flow(b, ['setup', 'admins'])]);
    expect(await quota(a, 'dl-ctr')).toBe(20);
  });

  it('a lock on a nested transaction is refused (IN_TX) and takes nothing: the order of TX_LOCKS holds for the outermost call only', async () => {
    const { setup, admins } = TX_LOCK_KEYS;
    let ran = false;
    await a.tx(
      async (tx) => {
        const refused = await rejection(
          tx.tx(
            async () => {
              ran = true;
            },
            { lock: 'admins' },
          ),
        );
        expect(refused).toMatchObject({ kind: 'misuse', code: 'IN_TX', backend: 'pg' });
        expect(await lockState(s, admins)).toEqual({ granted: 0, waiting: 0 });
        expect(await lockState(s, setup)).toEqual({ granted: 1, waiting: 0 }); // the outer one's own
        await tx.tx(async () => undefined); // not a failed statement: the outer transaction goes on
      },
      { lock: 'setup' },
    );
    expect(ran).toBe(false);
    expect(await lockState(s, setup)).toEqual({ granted: 0, waiting: 0 });
  });
});

describe.skipIf(!url)('lock failures and isolation on PostgreSQL 19', () => {
  it('a lock that times out is a retryable DbError without the key, and the transaction is rolled back, not left open', async () => {
    const s = await pgScratch();
    const held = door();
    try {
      const a = s.db;
      const b = await s.more({ lockWaitMs: 300 });
      const inside = door();
      const holder = a.tx(
        async () => {
          inside.open();
          await held.shut;
        },
        { lock: 'admins' },
      );
      await inside.shut;
      const e = await rejection(
        b.tx(
          async () => {
            throw new Error('the body must not run');
          },
          { lock: 'admins' },
        ),
      );
      expect(e).toMatchObject({ name: 'DbError', kind: 'busy', code: '55P03', backend: 'pg' });
      expect(isRetryable(e)).toBe(true);
      const key = TX_LOCK_KEYS.admins;
      const k = BigInt.asUintN(64, key);
      for (const secret of [key, k >> 32n, k & 0xffffffffn])
        expect(shown(e)).not.toContain(String(secret));
      held.open();
      await holder;
      // nothing is left open: no session idles inside a transaction, and the handle still works
      const { rows } = await s.watcher.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND state LIKE 'idle in transaction%'",
      );
      expect(rows[0]?.n).toBe(0);
      await b.tx(async () => undefined, { lock: 'admins' });
    } finally {
      held.open();
      await s.close();
    }
  });

  // A holder that is suspended or hung must not take this process down with it: the waiter holds the process's gate and a
  // connection, so without a bound every request, /readyz and close() wait for the holder as well.
  it('a lock wait ends at the lock timeout as a retryable busy, and the process is free again at once', async () => {
    const s = await pgScratch();
    const key = TX_LOCK_KEYS.admins;
    // another session holds `admins` for far longer than the bound, and lets go late: a missing bound shows as a late success
    await s.watcher.query('SELECT pg_advisory_lock($1)', [key]);
    const let_go = setTimeout(() => {
      void s.watcher.query('SELECT pg_advisory_unlock($1)', [key]).catch(() => {});
    }, 2500);
    try {
      const db = await s.more({ lockWaitMs: 400 });
      const t0 = Date.now();
      const e = await rejection(
        db.tx(
          async () => {
            throw new Error('the body must not run');
          },
          { lock: 'admins' },
        ),
      );
      const waited = Date.now() - t0;
      expect(e).toMatchObject({ name: 'DbError', kind: 'busy', code: '55P03', backend: 'pg' });
      expect(isRetryable(e)).toBe(true);
      expect(waited).toBeGreaterThanOrEqual(350);
      expect(waited).toBeLessThan(1500);
      // the root gate and the connection are free: a statement outside any transaction (/readyz) does not wait for the holder
      const t1 = Date.now();
      await db.ping();
      expect(Date.now() - t1).toBeLessThan(300);
    } finally {
      clearTimeout(let_go);
      await s.watcher.query('SELECT pg_advisory_unlock_all()');
      await s.close();
    }
  });

  it('the watchdog reports a lock wait but cannot end it (ROLLBACK queues behind the lock): the lock timeout does', async () => {
    const s = await pgScratch();
    const key = TX_LOCK_KEYS.admins;
    await s.watcher.query('SELECT pg_advisory_lock($1)', [key]);
    const let_go = setTimeout(() => {
      void s.watcher.query('SELECT pg_advisory_unlock($1)', [key]).catch(() => {});
    }, 2500);
    try {
      const db = await s.more({ txFailMs: 150, lockWaitMs: 600 });
      let ran = false;
      const t0 = Date.now();
      const e = await rejection(
        db.tx(
          async () => {
            ran = true;
          },
          { lock: 'admins' },
        ),
      );
      const waited = Date.now() - t0;
      expect(e).toMatchObject({ kind: 'misuse', code: 'TX_HELD_TOO_LONG' });
      expect(ran).toBe(false);
      expect(waited).toBeGreaterThanOrEqual(500); // not at 150 ms: the rollback had to wait for the lock query
      expect(waited).toBeLessThan(1500); // and not for the holder
      const t1 = Date.now();
      await db.ping();
      expect(Date.now() - t1).toBeLessThan(300);
    } finally {
      clearTimeout(let_go);
      await s.watcher.query('SELECT pg_advisory_unlock_all()');
      await s.close();
    }
  });

  it('the bound covers the wait for the locks only: in the body lock_timeout is the server’s setting again', async () => {
    const s = await pgScratch(["lock_timeout = '1500ms'"]);
    try {
      const db = await s.more({ lockWaitMs: 400 });
      const seen = (tx: Exec) =>
        tx.rawRow<{ v: string }>(sql`SELECT current_setting('lock_timeout') AS v`);
      expect(await db.tx(seen)).toEqual({ v: '1500ms' });
      expect(await db.tx(seen, { lock: 'setup' })).toEqual({ v: '1500ms' });
      expect(await db.tx(seen, { lock: ['admins', 'setup'] })).toEqual({ v: '1500ms' });
    } finally {
      await s.close();
    }
  });

  // `lockWaitMs` caps the wait; it must never loosen a tighter bound that the operator set on the database (nor be loosened by a looser one)
  for (const [setting, lockWaitMs] of [
    ['300ms', 3000],
    ['3s', 300],
  ] as const)
    it(`a lock wait ends at the smaller of the database's lock_timeout (${setting}) and lockWaitMs (${lockWaitMs} ms)`, async () => {
      const s = await pgScratch([`lock_timeout = '${setting}'`]);
      const key = TX_LOCK_KEYS.admins;
      await s.watcher.query('SELECT pg_advisory_lock($1)', [key]);
      try {
        const db = await s.more({ lockWaitMs });
        const t0 = Date.now();
        const e = await rejection(
          db.tx(
            async () => {
              throw new Error('the body must not run');
            },
            { lock: 'admins' },
          ),
        );
        const waited = Date.now() - t0;
        expect(e).toMatchObject({ name: 'DbError', kind: 'busy', code: '55P03', backend: 'pg' });
        expect(waited).toBeGreaterThanOrEqual(250);
        expect(waited).toBeLessThan(1500); // 300 ms, not the 3 s of the other number
        await s.watcher.query('SELECT pg_advisory_unlock($1)', [key]);
        const seen = (tx: Exec) =>
          tx.rawRow<{ v: string }>(sql`SELECT current_setting('lock_timeout') AS v`);
        expect(await db.tx(seen, { lock: 'admins' })).toEqual({ v: setting }); // the operator's value is back in the body
      } finally {
        await s.watcher.query('SELECT pg_advisory_unlock_all()');
        await s.close();
      }
    });

  it('a write transaction is READ COMMITTED whatever the database default is; a read-only one is a REPEATABLE READ snapshot', async () => {
    const s = await pgScratch(["default_transaction_isolation = 'repeatable read'"]);
    try {
      const mode = (tx: Exec) =>
        tx.rawRow<{ iso: string; ro: string }>(
          sql`SELECT current_setting('transaction_isolation') AS iso, current_setting('transaction_read_only') AS ro`,
        );
      expect(
        await s.db.rawRow(sql`SELECT current_setting('default_transaction_isolation') AS iso`),
      ).toEqual({
        iso: 'repeatable read',
      });
      expect(await s.db.tx(mode)).toEqual({ iso: 'read committed', ro: 'off' });
      expect(await s.db.tx(mode, { lock: 'setup' })).toEqual({ iso: 'read committed', ro: 'off' });
      expect(await s.db.tx(mode, { readOnly: true })).toEqual({ iso: 'repeatable read', ro: 'on' });
    } finally {
      await s.close();
    }
  });
});
