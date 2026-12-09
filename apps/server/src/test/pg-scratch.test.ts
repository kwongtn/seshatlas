// The server-pg project's own plumbing: which files it skips, how scratch databases are named, and that a run drops
// what a dead run left behind and nothing else (the last part needs PostgreSQL: skipped without SESHATLAS_TEST_DATABASE_URL).
import pg from 'pg'; // db-access-ok: looks at pg_database and plants a scratch database to be swept
import { describe, expect, it } from 'vitest';
import { ownerPid, prefixFromEnv, startRun, stopRun, urlFor } from './pg-scratch.js';
import { isSqliteOnly } from './sqlite-only.js';

describe('isSqliteOnly', () => {
  it('honours the marker among the leading comment lines, after blank lines and a shebang', () => {
    expect(isSqliteOnly('// sqlite-only: raw SQLite handle\nimport x from "y";')).toBe(true);
    expect(
      isSqliteOnly('#!/usr/bin/env node\n\n// a title\n// sqlite-only: opens the backup file\n'),
    ).toBe(true);
    expect(isSqliteOnly('  //sqlite-only:   reads the WAL bytes  \n')).toBe(true);
  });

  it('ignores a marker after the first line of code, a missing or short reason, and other comments', () => {
    expect(isSqliteOnly('import x from "y";\n// sqlite-only: raw SQLite handle\n')).toBe(false);
    expect(isSqliteOnly('// sqlite-only: short\n')).toBe(false);
    expect(isSqliteOnly('// sqlite-only:\n')).toBe(false);
    expect(isSqliteOnly('// not sqlite-only: a long enough reason\n')).toBe(false);
    expect(isSqliteOnly('/* sqlite-only: raw SQLite handle */\n')).toBe(false);
    expect(isSqliteOnly('')).toBe(false);
  });
});

describe('scratch database names', () => {
  it('say which run owns a database, for the prefix asked about and no other', () => {
    expect(ownerPid('m11n3_', 'm11n3_4242_mabc123_tpl')).toBe(4242);
    expect(ownerPid('m11n3_', 'm11n3_4242_mabc123_1k_mabd_17')).toBe(4242);
    expect(ownerPid('m11n3_', 'm11l_4242_mabc123_tpl')).toBeUndefined();
    expect(ownerPid('m11n3_', 'seshatlas_facade_4242_1796828980557')).toBeUndefined();
    expect(ownerPid('m11n3_', 'm11n3_notapid_mabc_tpl')).toBeUndefined();
    expect(ownerPid('m11n3_', 'xm11n3_4242_mabc_tpl')).toBeUndefined();
    expect(ownerPid('m11n3_', 'postgres')).toBeUndefined();
  });

  it('take the prefix from SESHATLAS_TEST_DB_PREFIX and refuse one that is not an identifier', () => {
    expect(prefixFromEnv({})).toBe('seshatlas_test_');
    expect(prefixFromEnv({ SESHATLAS_TEST_DB_PREFIX: 'm11n3_' })).toBe('m11n3_');
    for (const bad of ['M11', '1abc', 'a"b', 'a b', 'a;drop', 'x'.repeat(17)])
      expect(() => prefixFromEnv({ SESHATLAS_TEST_DB_PREFIX: bad })).toThrow(
        /SESHATLAS_TEST_DB_PREFIX/,
      );
  });

  it('point at another database of the same server and login', () => {
    const url = urlFor('postgres://user:pass%40word@127.0.0.1:55433/postgres', 'm11n3_1_a_tpl');
    expect(url).toBe('postgres://user:pass%40word@127.0.0.1:55433/m11n3_1_a_tpl');
  });
});

const adminUrl = process.env.SESHATLAS_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('a run on PostgreSQL 19 (SESHATLAS_TEST_DATABASE_URL)', () => {
  it('migrates its template, drops what a dead run left and keeps what a live one owns', async () => {
    const prefix = 'sweeptest_';
    // pids stop below 100000 on macOS and below 4194305 on Linux: this one is not a process
    const dead = `${prefix}9999999_zz_leak`;
    const live = `${prefix}${process.pid}_zz_mine`;
    const admin = new pg.Client({ connectionString: adminUrl }); // db-access-ok: plants and inspects databases
    await admin.connect();
    const names = async () =>
      (await admin.query<{ datname: string }>('SELECT datname FROM pg_database')).rows.map(
        (r) => r.datname,
      );
    try {
      for (const name of [dead, live]) await admin.query(`CREATE DATABASE "${name}"`);
      const run = await startRun(adminUrl as string, prefix);
      try {
        const now = await names();
        expect(now).not.toContain(dead);
        expect(now).toContain(live);
        expect(now).toContain(run.template);
        // the template holds the schema and is not in use: this is what each copy starts from
        const templateUrl = urlFor(adminUrl as string, run.template);
        const inTemplate = new pg.Client({ connectionString: templateUrl }); // db-access-ok: reads the template
        await inTemplate.connect();
        try {
          const { rows } = await inTemplate.query<{ n: number }>(
            "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('users', 'readings')",
          );
          expect(rows[0]?.n).toBe(2);
        } finally {
          await inTemplate.end();
        }
      } finally {
        await stopRun(run);
      }
      const after = await names();
      expect(after).not.toContain(run.template);
      expect(after).toContain(live);
    } finally {
      await admin.query(`DROP DATABASE IF EXISTS "${live}" WITH (FORCE)`);
      await admin.query(`DROP DATABASE IF EXISTS "${dead}" WITH (FORCE)`);
      await admin.end();
    }
  }, 60_000);
});
