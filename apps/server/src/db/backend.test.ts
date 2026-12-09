// The backend switch (ADR-0146): db/backend.ts decides once, when it loads, and the generated db/schema.ts hands out the
// SQLite tables or their PostgreSQL twins. Each case loads the modules afresh (`vi.resetModules`) under an environment it
// chooses, so it sees what a new process with that environment would see; the environment of the test run itself (the
// PostgreSQL project sets a database URL) does not matter, because every load names both variables.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigError, loadConfig } from '../config.js';
import { backendFor } from './backend.js';
import type * as SwitchModule from './schema.js';
import type * as PgModule from './schema.pg.js';
import type * as SqliteModule from './schema.sqlite.js';

const URL = 'postgres://seshatlas@localhost:5432/seshatlas';
const NEITHER = { SESHATLAS_DATABASE_URL: '', SESHATLAS_DATABASE_URL_FILE: '' };

/** backend.ts and the three schema modules, loaded afresh as a new process with `env` would load them. */
async function load(env: Record<string, string> = {}) {
  vi.resetModules();
  for (const [name, value] of Object.entries({ ...NEITHER, ...env })) vi.stubEnv(name, value);
  return {
    be: await import('./backend.js'),
    sw: await import('./schema.js'),
    lite: await import('./schema.sqlite.js'),
    pg: await import('./schema.pg.js'),
  };
}
afterEach(() => vi.unstubAllEnvs());

const tablesOf = (lite: object) =>
  Object.entries(lite).filter(([, value]) => is(value, SQLiteTable)) as [string, SQLiteTable][];
const at = (module: object, key: string) => (module as Record<string, unknown>)[key];

describe('the table switch', () => {
  it('is the SQLite object for every table when no database URL is set', async () => {
    const { be, sw, lite } = await load();
    expect(be.backend).toBe('sqlite');
    const tables = tablesOf(lite);
    expect(tables.length).toBeGreaterThan(35);
    for (const [key, table] of tables) expect(at(sw, key), key).toBe(table);
  });

  it.each([
    ['SESHATLAS_DATABASE_URL', { SESHATLAS_DATABASE_URL: URL }],
    ['SESHATLAS_DATABASE_URL_FILE', { SESHATLAS_DATABASE_URL_FILE: '/run/secrets/url' }],
    ['both', { SESHATLAS_DATABASE_URL: URL, SESHATLAS_DATABASE_URL_FILE: '/run/secrets/url' }],
  ])('is the PostgreSQL twin of every table when %s is set', async (_name, env) => {
    const { be, sw, lite, pg } = await load(env);
    expect(be.backend).toBe('pg');
    for (const [key] of tablesOf(lite)) {
      expect(at(sw, key), key).toBe(at(pg, key));
      expect(is(at(sw, key), PgTable), key).toBe(true);
    }
  });

  it.each([
    ['sqlite', {}],
    ['pg', { SESHATLAS_DATABASE_URL: URL }],
  ])(
    'has the names of the SQLite schema and its constants as they are (%s)',
    async (_name, env) => {
      const { sw, lite } = await load(env);
      expect(Object.keys(sw).sort()).toEqual(Object.keys(lite).sort());
      for (const [key, value] of Object.entries(lite))
        if (!is(value, SQLiteTable)) expect(at(sw, key), key).toBe(value);
      expect(sw.ROLES).toEqual(['admin', 'member']);
    },
  );

  it('forBackend() returns the SQLite object, or the PostgreSQL one cast to its type', async () => {
    expect((await load()).be.forBackend('lite', 'pg')).toBe('lite');
    expect((await load({ SESHATLAS_DATABASE_URL: URL })).be.forBackend('lite', 'pg')).toBe('pg');
  });
});

describe('assertBackend', () => {
  const pgConfig = { database: { host: 'db.example', port: 5432 } };

  it('accepts a configuration for the loaded tables and names both values for the other', async () => {
    const lite = (await load()).be;
    expect(() => lite.assertBackend({ database: null })).not.toThrow();
    expect(() => lite.assertBackend(pgConfig)).toThrow(
      /selects PostgreSQL but this process loaded the SQLite tables/,
    );
    const pg = (await load({ SESHATLAS_DATABASE_URL: URL })).be;
    expect(() => pg.assertBackend(pgConfig)).not.toThrow();
    expect(() => pg.assertBackend({ database: null })).toThrow(
      /selects SQLite but this process loaded the PostgreSQL tables/,
    );
  });

  it('never prints the configuration it refused', async () => {
    const lite = (await load()).be;
    const message = (() => {
      try {
        lite.assertBackend({ database: { host: 'secret-host', password: 'secret-password' } });
      } catch (e) {
        return String(e);
      }
      return '';
    })();
    expect(message).not.toMatch(/secret/);
    expect(message).toContain('SESHATLAS_DATABASE_URL');
  });
});

describe('db/backend.ts and config.ts apply the same rule', () => {
  const dir = mkdtempSync(join(tmpdir(), 'backend-test-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const file = (name: string, text: string) => {
    const path = join(dir, name);
    writeFileSync(path, text);
    return path;
  };
  const url = file('url', `${URL}\n`);
  const blank = file('blank', ' \n');
  const base = { SESHATLAS_ENV: 'test', SESHATLAS_DATA_DIR: dir };

  // `valid: false`: config.ts refuses the setting (a ConfigError at boot), which is as good as a stop: the server never starts on
  // the other backend. What may never happen is a valid configuration that disagrees with the backend.
  const cases: [
    name: string,
    env: Record<string, string>,
    want: 'sqlite' | 'pg',
    valid: boolean,
  ][] = [
    ['nothing set', {}, 'sqlite', true],
    ['both set to the empty string', NEITHER, 'sqlite', true],
    ['a URL', { SESHATLAS_DATABASE_URL: URL }, 'pg', true],
    ['a URL file', { SESHATLAS_DATABASE_URL_FILE: url }, 'pg', true],
    [
      'a URL file and an empty URL',
      { SESHATLAS_DATABASE_URL: '', SESHATLAS_DATABASE_URL_FILE: url },
      'pg',
      true,
    ],
    [
      'an empty URL file setting and a URL',
      { SESHATLAS_DATABASE_URL: URL, SESHATLAS_DATABASE_URL_FILE: '' },
      'pg',
      true,
    ],
    [
      'both (the file wins in config.ts)',
      { SESHATLAS_DATABASE_URL: 'x', SESHATLAS_DATABASE_URL_FILE: url },
      'pg',
      true,
    ],
    ['a blank URL', { SESHATLAS_DATABASE_URL: ' ' }, 'pg', false],
    ['a URL that is not one', { SESHATLAS_DATABASE_URL: 'not a url' }, 'pg', false],
    ['a URL file that holds only blanks', { SESHATLAS_DATABASE_URL_FILE: blank }, 'pg', false],
    [
      'a URL file that does not exist',
      { SESHATLAS_DATABASE_URL_FILE: join(dir, 'none') },
      'pg',
      false,
    ],
  ];

  it.each(cases)('%s', (_name, env, want, valid) => {
    const source = { ...base, ...env };
    expect(backendFor(source)).toBe(want);
    if (valid) expect(loadConfig(source).database ? 'pg' : 'sqlite').toBe(want);
    else expect(() => loadConfig(source)).toThrow(ConfigError);
  });
});

// Compile-time proof that the switch carries the SQLite types for every export (so the same builder code type-checks against it
// whichever tables it holds), has the names of the SQLite schema, and that its row types are the PostgreSQL twins' too.
// `corepack pnpm --filter @seshatlas/server typecheck` fails when any of them is not.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Rows<T> = T extends { $inferSelect: infer S; $inferInsert: infer I } ? [S, I] : never;
type Sw = typeof SwitchModule;
type Lite = typeof SqliteModule;
type Pg = typeof PgModule;
type TableKey = { [K in keyof Lite]: Lite[K] extends SQLiteTable ? K : never }[keyof Lite];
type NotSqlite = { [K in keyof Lite]: Same<Sw[K], Lite[K]> extends true ? never : K }[keyof Lite];
type NotPgRows = {
  [K in TableKey]: Same<Rows<Sw[K]>, Rows<Pg[K]>> extends true ? never : K;
}[TableKey];
const sqliteTypes: [NotSqlite] extends [never] ? true : NotSqlite = true;
const sameNames: [keyof Sw] extends [keyof Lite]
  ? [keyof Lite] extends [keyof Sw]
    ? true
    : 'a name is missing'
  : 'a name is extra' = true;
const pgRows: [NotPgRows] extends [never] ? true : NotPgRows = true;
// The comparison does discriminate: the PostgreSQL table is not the type of the switch's table.
// @ts-expect-error
const control: Same<Sw['users'], Pg['users']> = true;
void [sqliteTypes, sameNames, pgRows, control];
