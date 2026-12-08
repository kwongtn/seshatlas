// The PostgreSQL migration runner (ADR-0143). The lock keys are checked everywhere; the runner needs a PostgreSQL 19
// server: skipped unless SESHATLAS_TEST_DATABASE_URL is set. Each test creates its own databases there and drops them.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect } from 'node:util';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { compareCatalogs, pgCatalog, sqliteCatalog } from '../../scripts/pg-parity.js';
import { MigrationError, migratePg, pgMigrationsDir } from './migrate-pg.js';
import { MIGRATE_LOCK_KEY, SERVER_LOCK_KEY } from './pg-locks.js';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '../../drizzle-pg');
const TAGS = (
  JSON.parse(readFileSync(join(DIR, 'meta/_journal.json'), 'utf8')) as {
    entries: { tag: string; when: number }[];
  }
).entries.map((e) => e.tag);

describe('advisory lock keys', () => {
  it('are fixed: the 8 ASCII bytes of their text, and distinct', () => {
    expect(MIGRATE_LOCK_KEY).toBe(6009336169608341362n);
    expect(SERVER_LOCK_KEY).toBe(6009336169708745334n);
    expect(Buffer.from('SeshMigr').readBigInt64BE()).toBe(MIGRATE_LOCK_KEY);
    expect(Buffer.from('SeshServ').readBigInt64BE()).toBe(SERVER_LOCK_KEY);
  });

  it('pgMigrationsDir finds drizzle-pg next to the source tree', () => {
    expect(pgMigrationsDir()).toBe(DIR);
  });
});

const url = process.env.SESHATLAS_TEST_DATABASE_URL;

/** True when `marker` shows anywhere a logger could look: message, stack, own properties, a deep inspect. */
const leaks = (e: unknown, marker: string) =>
  [
    inspect(e, { depth: Number.POSITIVE_INFINITY }),
    JSON.stringify(e, Object.getOwnPropertyNames(e)),
    (e as Error).stack ?? '',
  ].some((s) => s.includes(marker));

const failure = async (p: Promise<unknown>): Promise<MigrationError> => {
  const e = await p.then(
    () => undefined,
    (err: unknown) => err,
  );
  expect(e).toBeInstanceOf(MigrationError);
  return e as MigrationError;
};

describe.skipIf(!url)('migratePg on PostgreSQL 19 (SESHATLAS_TEST_DATABASE_URL)', () => {
  let admin: pg.Client;
  let n = 0;
  const databases: string[] = [];
  const roles: string[] = [];
  const temps: string[] = [];

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: url });
    await admin.connect();
  });
  afterEach(async () => {
    for (const d of databases.splice(0))
      await admin.query(`DROP DATABASE IF EXISTS "${d}" WITH (FORCE)`);
    for (const r of roles.splice(0)) await admin.query(`DROP ROLE IF EXISTS "${r}"`);
    for (const t of temps.splice(0)) rmSync(t, { recursive: true, force: true });
  });
  afterAll(() => admin?.end());

  /** A new empty database; its URL, optionally for another role. */
  async function freshDb(as?: { user: string; password: string }): Promise<string> {
    const name = `seshatlas_mig_${process.pid}_${++n}`;
    await admin.query(`CREATE DATABASE "${name}" TEMPLATE template0`);
    databases.push(name);
    const u = new URL(url as string);
    u.pathname = `/${name}`;
    if (as) {
      u.username = as.user;
      u.password = as.password;
    }
    return u.toString();
  }

  async function onDb<T>(connectionString: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
    const c = new pg.Client({ connectionString });
    await c.connect();
    try {
      return await fn(c);
    } finally {
      await c.end();
    }
  }
  const journalRows = (c: pg.Client) =>
    c
      .query<{ n: number }>('select count(*)::int as n from drizzle.__drizzle_migrations')
      .then((r) => r.rows[0]?.n);
  const tableExists = (c: pg.Client, t: string) =>
    c
      .query<{ t: string | null }>('select to_regclass($1) as t', [t])
      .then((r) => r.rows[0]?.t !== null);

  it('a fresh database gets every migration, builds what SQLite builds, and a second run applies nothing', async () => {
    const db = await freshDb();
    expect(await migratePg({ connectionString: db })).toEqual({ applied: TAGS });
    expect(await migratePg({ connectionString: db })).toEqual({ applied: [] });
    await onDb(db, async (c) => {
      expect(await journalRows(c)).toBe(TAGS.length);
      expect(compareCatalogs(sqliteCatalog().catalog, await pgCatalog(c)).differences).toEqual([]);
    });
  }, 60_000);

  it('agrees with drizzle-orm migrate on what is applied, in both orders', async () => {
    const first = await freshDb();
    const pool = new pg.Pool({ connectionString: first, max: 1 });
    try {
      await migrate(drizzle({ client: pool }), { migrationsFolder: DIR });
    } finally {
      await pool.end();
    }
    expect(await migratePg({ connectionString: first })).toEqual({ applied: [] });

    const second = await freshDb();
    await migratePg({ connectionString: second });
    const pool2 = new pg.Pool({ connectionString: second, max: 1 });
    try {
      await migrate(drizzle({ client: pool2 }), { migrationsFolder: DIR });
    } finally {
      await pool2.end();
    }
    await onDb(second, async (c) => expect(await journalRows(c)).toBe(TAGS.length));
  }, 60_000);

  it('two runs started together on an empty database: both wait for the lock, exactly one applies', async () => {
    const db = await freshDb();
    await onDb(db, async (holder) => {
      // Holding the lock first makes both runs queue behind it, so they are released into a real race.
      await holder.query('SELECT pg_advisory_lock($1)', [MIGRATE_LOCK_KEY]);
      const runs = [migratePg({ connectionString: db }), migratePg({ connectionString: db })];
      for (let waiting = 0; waiting < 2; ) {
        await new Promise((r) => setTimeout(r, 20));
        waiting = (
          await holder.query<{ n: number }>(
            `select count(*)::int as n from pg_locks where locktype = 'advisory' and not granted and database = (select oid from pg_database where datname = current_database())`,
          )
        ).rows[0]?.n as number;
      }
      await holder.query('SELECT pg_advisory_unlock($1)', [MIGRATE_LOCK_KEY]);
      const results = await Promise.all(runs);
      expect(results.map((r) => r.applied.length).sort()).toEqual([0, TAGS.length]);
      expect(await journalRows(holder)).toBe(TAGS.length);
    });
  }, 60_000);

  it('a failing migration leaves the previous version, names its tag and SQLSTATE only, and frees the lock', async () => {
    const db = await freshDb();
    await migratePg({ connectionString: db });
    const dir = mkdtempSync(join(tmpdir(), 'seshatlas-drizzle-pg-'));
    temps.push(dir);
    cpSync(DIR, dir, { recursive: true });
    const journalPath = join(dir, 'meta/_journal.json');
    const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
    const last = journal.entries.at(-1);
    journal.entries.push({ ...last, idx: last.idx + 1, when: last.when + 1, tag: '9999_broken' });
    writeFileSync(journalPath, JSON.stringify(journal));
    // PostgreSQL puts the bad value into its message (22P02): the marker must not come through.
    writeFileSync(
      join(dir, '9999_broken.sql'),
      `CREATE TABLE "probe" ("id" text);\n--> statement-breakpoint\nSELECT 'sql-marker-7f3a'::integer;`,
    );

    const e = await failure(migratePg({ connectionString: db }, { dir }));
    expect([e.name, e.tag, e.code]).toEqual(['MigrationError', '9999_broken', '22P02']);
    expect(e.message).toBe(
      'PostgreSQL migration 9999_broken failed (22P02): the database stays at the last migration that completed',
    );
    expect(e.cause).toBeUndefined();
    expect(leaks(e, 'sql-marker-7f3a')).toBe(false);
    expect(leaks(e, 'probe')).toBe(false);

    await onDb(db, async (c) => {
      expect(await journalRows(c)).toBe(TAGS.length);
      expect(await tableExists(c, 'probe')).toBe(false);
      expect(await tableExists(c, 'readings')).toBe(true);
      const free = await c.query<{ ok: boolean }>('SELECT pg_try_advisory_lock($1) as ok', [
        MIGRATE_LOCK_KEY,
      ]);
      expect(free.rows[0]?.ok).toBe(true);
    });
  }, 60_000);

  it('a role that may not create the schema or the tables gets the SESHATLAS_DATABASE_MIGRATE_URL hint, never its password', async () => {
    const user = `seshatlas_mig_ro_${process.pid}`;
    const password = 'pw-marker-91c2';
    await admin.query(`CREATE ROLE "${user}" LOGIN PASSWORD '${password}'`);
    roles.push(user);

    // No CREATE on the database: the journal schema cannot be made, before any migration starts.
    const bare = await freshDb({ user, password });
    const e1 = await failure(migratePg({ connectionString: bare }));
    expect([e1.tag, e1.code, e1.hint]).toEqual([
      undefined,
      '42501',
      'set SESHATLAS_DATABASE_MIGRATE_URL to a role that may create tables',
    ]);

    // CREATE on the database but not on `public` (the PostgreSQL 15+ default): the journal is made, the baseline fails.
    const half = await freshDb({ user, password });
    await admin.query(`GRANT CREATE ON DATABASE "${databases.at(-1)}" TO "${user}"`);
    const e2 = await failure(migratePg({ connectionString: half }));
    expect([e2.tag, e2.code]).toEqual([TAGS[0], '42501']);
    expect(e2.message).toBe(
      `PostgreSQL migration ${TAGS[0]} failed (42501): set SESHATLAS_DATABASE_MIGRATE_URL to a role that may create tables`,
    );
    for (const e of [e1, e2]) expect(leaks(e, password)).toBe(false);
  }, 60_000);

  it('connection failures carry no password or connection string, and do not hang', async () => {
    const marker = 'pw-marker-c0n7';
    const wrong = new URL(url as string);
    wrong.password = marker;
    const e1 = await failure(migratePg({ connectionString: wrong.toString() }));
    expect([e1.tag, e1.code, e1.hint]).toEqual([
      undefined,
      '28P01',
      'could not connect to the PostgreSQL database',
    ]);

    const e2 = await failure(
      migratePg({ host: '127.0.0.1', port: 1, user: 'x', password: marker, database: 'x' }),
    );
    expect(e2.code).toBe('ECONNREFUSED');

    const e3 = await failure(migratePg({ connectionString: `postgres://u:${marker}@[bad/x` }));
    expect(e3.hint).toBe('could not connect to the PostgreSQL database');
    for (const e of [e1, e2, e3]) {
      expect(leaks(e, marker)).toBe(false);
      expect(leaks(e, 'postgres://')).toBe(false);
    }
  }, 30_000);
});
