// Lives in db/ because it opens both drivers by name. A marker string goes through failing statements on both backends, through the facade and straight through each driver, and
// then through the logger: it must never reach a line (plan S11, ADR-0148). SQLite always; PostgreSQL 19 when
// SESHATLAS_TEST_DATABASE_URL is set (a scratch database of its own, dropped at the end).

import { sql } from 'drizzle-orm';
import { drizzle as drizzleLite } from 'drizzle-orm/better-sqlite3';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLogger } from '../log.js';
import { type Db, DbError } from './exec.js';
import { migratePg } from './migrate-pg.js';
import { openPgDb } from './pg.js';
import * as pgTables from './schema.pg.js';
import * as lite from './schema.sqlite.js';
import { openSqliteDb, sqliteClient } from './sqlite.js';

const MARK = 'M4RK-9c1e-never-in-a-log';
const url = process.env.SESHATLAS_TEST_DATABASE_URL;
const at = '2026-12-09T00:00:00Z';

/** What a failing statement threw, however it came. */
const thrown = async (run: () => unknown): Promise<unknown> => {
  try {
    await run();
  } catch (e) {
    return e;
  }
  throw new Error('expected a failure');
};

/** Logs every error as `{ err }` and checks the lines: no marker, no driver-only key, and a code where one is known. */
function assertSafe(errors: unknown[], codes: (string | undefined)[]) {
  const lines: string[] = [];
  const log = createLogger('info', { write: (m: string) => void lines.push(m) });
  for (const err of errors) log.error({ err }, 'a statement failed');
  expect(lines).toHaveLength(errors.length);
  expect(lines.join('')).not.toContain(MARK);
  expect(lines.join('')).not.toMatch(/"(?:query|params|detail|where|cause)":/);
  lines.forEach((line, i) => {
    const out = JSON.parse(line).err;
    expect(out.type).toEqual(expect.any(String));
    if (codes[i] !== undefined) expect(out.code).toBe(codes[i]);
  });
}

async function twice(db: Db, t: typeof lite): Promise<unknown> {
  const user = {
    id: `id-${MARK}`,
    username: MARK,
    username_key: MARK,
    created_at: at,
    updated_at: at,
  };
  await db.exec(db.insert(t.users).values(user));
  return thrown(() => db.exec(db.insert(t.users).values({ ...user, id: `other-${MARK}` })));
}

describe('a marker through a failing statement, then the logger', () => {
  it('SQLite: through the facade, and the Drizzle error of a raw handle', async () => {
    const db = await openSqliteDb(':memory:');
    const viaFacade = await twice(db, lite);
    expect(viaFacade).toBeInstanceOf(DbError);
    const orm = drizzleLite({ client: sqliteClient(db) });
    const raw = await thrown(() =>
      orm.run(
        sql`INSERT INTO users (id, created_at, updated_at, username_key) VALUES (${`dup-${MARK}`}, 'a', 'b', ${MARK})`,
      ),
    );
    expect((raw as Error).cause).toBeInstanceOf(Error); // Drizzle wraps the driver's error: its code is read from there
    assertSafe([viaFacade, raw], ['SQLITE_CONSTRAINT_UNIQUE', 'SQLITE_CONSTRAINT_UNIQUE']);
    await db.close();
  });

  describe.skipIf(!url)('PostgreSQL 19', () => {
    let admin: pg.Client;
    let name = '';
    let conn = '';
    let db: Db;
    beforeAll(async () => {
      admin = new pg.Client({ connectionString: url });
      await admin.connect();
      name = `seshatlas_log_${process.pid}_${Date.now()}`;
      await admin.query(`CREATE DATABASE "${name}" TEMPLATE template0`);
      const u = new URL(url as string);
      u.pathname = `/${name}`;
      conn = u.toString();
      await migratePg({ connectionString: conn });
      db = await openPgDb({ connectionString: conn });
    }, 120_000);
    afterAll(async () => {
      await db?.close();
      await admin?.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin?.end();
    });

    it('through the facade, and the errors of the two drivers underneath', async () => {
      const unique = await twice(db, pgTables as unknown as typeof lite);
      expect(unique).toBeInstanceOf(DbError);
      // 22P02 quotes the value in the server's message: the facade drops it, the serializer would have to as well
      const range = await thrown(() => db.rawRow(sql`SELECT ${MARK}::integer`));
      expect(range).toBeInstanceOf(DbError);

      const client = new pg.Client({ connectionString: conn });
      await client.connect();
      const insert = `INSERT INTO users (id, created_at, updated_at, username_key) VALUES ($1, 'a', 'b', $2)`;
      await client.query(insert, [`pg-${MARK}`, `key-${MARK}`]);
      const server = await thrown(() => client.query(insert, [`pg2-${MARK}`, `key-${MARK}`]));
      await client.end();
      expect(String((server as { detail?: string }).detail)).toContain(MARK); // PostgreSQL's DETAIL holds the value

      const pool = new pg.Pool({ connectionString: conn, max: 1 });
      const viaDrizzle = await thrown(() =>
        drizzlePg({ client: pool }).execute(
          sql`INSERT INTO users (id, created_at, updated_at, username_key) VALUES (${`d-${MARK}`}, 'a', 'b', ${`key-${MARK}`})`,
        ),
      );
      await pool.end();
      expect(String((viaDrizzle as Error).message)).toContain(MARK);

      assertSafe([unique, range, server, viaDrizzle], ['23505', '22P02', '23505', '23505']);
    });
  });
});
