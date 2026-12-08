import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { format, RULES, scan } from './check-db-access.mjs';

type Finding = {
  file: string;
  line: number;
  rule: string;
  what: string;
  fix: string;
  short: boolean;
};
type Result = {
  files: number;
  findings: Finding[];
  escapes: number;
  unused: string[];
  markers: string[];
};

const repo = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const SCRIPT = repo('scripts/check-db-access.mjs');
// The real Drizzle and driver types, so the checker sees what it sees on the tree (Omit types after `.where()`).
const MODULES: Record<string, string> = {
  'drizzle-orm': 'apps/server/node_modules/drizzle-orm',
  '@types/better-sqlite3': 'apps/server/node_modules/@types/better-sqlite3',
  '@types/pg': 'apps/server/node_modules/@types/pg',
  '@types/node': 'node_modules/@types/node',
};
const TSCONFIG = JSON.stringify({
  compilerOptions: {
    strict: true,
    target: 'ES2023',
    lib: ['esnext'],
    module: 'esnext',
    moduleResolution: 'bundler',
    esModuleInterop: true,
    noEmit: true,
    skipLibCheck: true,
    types: ['node'],
  },
  include: ['src', 'scripts'],
});

// A line that must be flagged ends in `// D<n>` (one id per finding). Every other line must pass.
const FILES: Record<string, string> = {
  'apps/server/tsconfig.json': TSCONFIG,
  'packages/cli/tsconfig.json': TSCONFIG,
  'apps/server/src/db/exec.ts': readFileSync(repo('apps/server/src/db/exec.ts'), 'utf8'),
  'apps/server/src/db/schema.ts': `
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
export const users = sqliteTable('users', { id: text('id').primaryKey(), n: integer('n') });
`,
  'apps/server/src/db/handles.ts': `
import type Database from 'better-sqlite3';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type { Db } from './exec.js';
import type * as schema from './schema.js';
/** The synchronous Drizzle handle of today's tree; \`db\` is the facade. */
export type Old = BaseSQLiteDatabase<'sync', Database.RunResult, typeof schema>;
export declare const db: Db;
export declare const old: Old;
`,
  'apps/server/src/db/facade.ts': 'export const createDb = () => 1;\n',
  'apps/server/src/db/open.ts': "export const migrationsDir = () => 'drizzle';\n",
  // The data layer: everything but D10 is its business.
  'apps/server/src/db/sqlite.ts': `
import { AsyncLocalStorage } from 'node:async_hooks';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import type { Db } from './exec.js';
import * as schema from './schema.js';
export const sqliteClient = (_db: Db): Database.Database => new Database(':memory:');
export const openSqliteDb = () => drizzle({ client: new Database(':memory:'), schema });
const als = new AsyncLocalStorage<number>();
export function inside() {
  openSqliteDb().select().from(schema.users).all();
  openSqliteDb().$client.exec('BEGIN IMMEDIATE');
  als.exit(() => 1); // D10
  als.enterWith(1); // D10
}
`,
  'apps/server/src/rules.ts': `
import { AsyncLocalStorage } from 'node:async_hooks';
import { eq, inArray, sql } from 'drizzle-orm';
import type { Exec } from './db/exec.js';
import { db, old } from './db/handles.js';
import { users } from './db/schema.js';
export function d1(x: Exec) {
  db.select().from(users).all(); // D1
  db.select().from(users).where(eq(users.id, 'a')).get(); // D1
  x.insert(users).values({ id: 'a' }).run(); // D1
  db.update(users).set({ n: 1 }).where(eq(users.id, 'a')).run(); // D1
  db.select().from(users).values(); // D1
  const q = db.select().from(users);
  return q.limit(1).all(); // D1
}
export function d2() {
  old.run(sql\`DELETE FROM users\`); // D2
  old.all(sql\`SELECT 1\`); // D2
  return old.get<{ n: number }>(sql\`SELECT 1 AS n\`); // D2
}
export function d3() {
  return old.transaction((tx) => tx.select().from(users).all()); // D3 D1
}
export function d4(h: { $client: unknown }) {
  return h.$client; // D4
}
export async function d5() {
  await db.select().from(users); // D5
  await db.update(users).set({ n: 1 }).where(eq(users.id, 'a')); // D5
  void db.select().from(users).then((r) => r); // D5
  void db.select().from(users).catch(() => []); // D5
  db.select().from(users).prepare(); // D5
  await Promise.all([db.select().from(users)]); // D5
  return db.insert(users).values({ id: 'b' }).returning(); // D5
}
export const d5arrow = async () => db.delete(users); // D5
export async function d8(s: string) {
  old.run(sql\`SAVEPOINT a\`); // D2 D8
  await db.rawExec(sql\`select 1; begin immediate\`); // D8
  return [s, 'COMMIT', 'SELECT 1; ROLLBACK', \`RELEASE \${s}\`]; // D8 D8 D8
}
export function d10(als: AsyncLocalStorage<number>) {
  als.exit(() => 1); // D10
  als.enterWith(2); // D10
}
export function d11() {
  return old.query.users; // D11
}
export async function pass(x: Exec, m: Map<string, number>, u: URLSearchParams, job: { run(): void; get(): number }) {
  m.get('a');
  u.get('a');
  job.run();
  job.get();
  if (m.size < 0) process.exit(1);
  await Promise.all([x.rows(x.select().from(users)), Promise.resolve(1)]);
  await x.rows(db.select().from(users));
  await x.row(db.select().from(users).where(eq(users.id, 'a')));
  await x.exec(db.insert(users).values({ id: 'c' }));
  await x.exec(db.update(users).set({ n: 2 }));
  const sub = db.select({ id: users.id }).from(users);
  await x.rows(db.select().from(users).where(inArray(users.id, sub)));
  await x.tx(async (tx) => tx.rows(tx.select().from(users)));
  await x.rawExec(sql\`UPDATE users SET n = \${1}\`);
  return ['BEGIN:VEVENT', '-----BEGIN CERTIFICATE-----', 'Begin the reading', \`CREATE TRIGGER t BEFORE INSERT ON \${s()} BEGIN SELECT 1; END\`];
}
const s = () => 'users';
export function helper(x: Exec) {
  return x.select().from(users);
}
export async function usesHelper() {
  return await db.rows(helper(db));
}
`,
  'apps/server/src/imports.ts': `
import Database from 'better-sqlite3'; // D6
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { drizzle } from 'drizzle-orm/better-sqlite3'; // D6
import pg from 'pg'; // D6
import type { Db } from './db/exec.js';
import { migrationsDir } from './db/open.js'; // D6
import * as schema from './db/schema.js';
import { sqliteClient } from './db/sqlite.js'; // D6
export { createDb } from './db/facade.js'; // D6
export type Raw = BaseSQLiteDatabase<'sync', unknown>;
export function open(db: Db) {
  const c = sqliteClient(db); // D7
  const raw = new Database(':memory:'); // D9
  const orm = drizzle({ client: raw, schema }); // D9
  const pool = new pg.Pool(); // D9
  return [c, orm, pool, migrationsDir];
}
export const lazy = () => import('pg'); // D6
import { drizzle as mkOrm } from 'drizzle-orm/better-sqlite3'; // D6
import { sqliteClient as rawOf } from './db/sqlite.js'; // D6
export const viaAlias = (db: Db) => [mkOrm(':memory:'), rawOf(db)]; // D9 D7
`,
  // A portable test (no marker): sqliteClient is allowed, the driver is not.
  'apps/server/src/portable.test.ts': `
import Database from 'better-sqlite3'; // D6
import { db } from './db/handles.js';
import { users } from './db/schema.js';
import { sqliteClient } from './db/sqlite.js';
export function t() {
  sqliteClient(db).prepare('SELECT 1').all();
  const h = (db as unknown as { $client: Database.Database }).$client; // D4
  db.select().from(users).all(); // D1
  return [h, new Database(':memory:')]; // D9
}
`,
  'apps/server/src/raw.test.ts': `// A migration replay.
// sqlite-only: replays the migrations on a raw handle

import Database from 'better-sqlite3';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import pg from 'pg'; // D6
import { db } from './db/handles.js';
import { migrationsDir } from './db/open.js';
import * as schema from './db/schema.js';
import { openSqliteDb, sqliteClient } from './db/sqlite.js';
export async function t() {
  const client = new Database(':memory:');
  const ldb = drizzle({ client, schema });
  ldb.select().from(schema.users).all();
  ldb.run(sql\`DELETE FROM users\`);
  ldb.transaction((tx) => tx.select().from(schema.users).all());
  await ldb.select().from(schema.users);
  ldb.$client.pragma('foreign_keys');
  db.select().from(schema.users).all(); // D1
  await db.select().from(schema.users); // D5
  client.exec('BEGIN'); // D8
  return [migrationsDir, sqliteClient, openSqliteDb, pg];
}
`,
  'apps/server/src/notatest.ts': `// sqlite-only: production code may not declare this // D0
import Database from 'better-sqlite3'; // D6
export const d = Database;
`,
  'apps/server/src/short.test.ts': `// sqlite-only: tiny
import { db } from './db/handles.js';
export const h = (db as unknown as { $client: unknown }).$client; // D4
`,
  'apps/server/src/late.test.ts': `import { db } from './db/handles.js';
// sqlite-only: too late in the file to count // D0
export const h = db;
`,
  'apps/server/src/escape.ts': `
import { db } from './db/handles.js';
import { users } from './db/schema.js';
export function e() {
  db.select().from(users).all(); // db-access-ok: kept until the pack registry is async
  // db-access-ok: the boot check runs before any request
  db.select().from(users).get();
  // db-access-ok: covers the whole statement from its first line
  const rows = db
    .select()
    .from(users)
    .all();
  // db-access-ok: short
  db.select().from(users).run(); // D1
  // db-access-ok: this one covers nothing at all
  const n = 1;
  return [rows, n];
}
`,
  // Adapters: context.ts may open the database (D6 only); dbtool/ may also use the drivers (D6, D7, D9).
  'apps/server/src/context.ts': `
import Database from 'better-sqlite3';
import { openSqliteDb } from './db/sqlite.js';
export const open = () => openSqliteDb();
export const c = (h: { $client: Database.Database }) => h.$client; // D4
export const n = () => new Database(':memory:'); // D9
`,
  'apps/server/src/dbtool/dump.ts': `
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { db } from '../db/handles.js';
import { users } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
export async function dump() {
  const pgdb = drizzle({ client: new pg.Pool() });
  await db.rawRows(sql\`SELECT 1\`);
  void pgdb.execute(sql\`SELECT 1\`); // D2
  db.select().from(users).all(); // D1
  return sqliteClient(db);
}
`,
  'packages/cli/src/main.ts': `
import { db } from '../../../apps/server/src/db/handles.js';
import { users } from '../../../apps/server/src/db/schema.js';
export const main = () => db.select().from(users).all(); // D1
`,
  // In the Program but out of scope.
  'apps/server/scripts/tool.ts': `
import Database from 'better-sqlite3';
export const x = new Database(':memory:').prepare('BEGIN').run();
`,
};

function tree(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'dbguard-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  for (const [name, path] of Object.entries(MODULES)) {
    mkdirSync(join(root, 'node_modules', name, '..'), { recursive: true });
    symlinkSync(repo(path), join(root, 'node_modules', name));
  }
  return root;
}

// Expected findings on lines that cannot carry a trailing `// D<n>` (it would lengthen the marker's reason).
const EXTRA = ['apps/server/src/short.test.ts:1 D0'];
const marked = () =>
  EXTRA.concat(
    Object.entries(FILES).flatMap(([file, body]) =>
      body.split('\n').flatMap((l, i) => {
        const m = /\/\/ ((?:D\d+\s*)+)$/.exec(l);
        return m
          ? m[1]
              .trim()
              .split(/\s+/)
              .map((r) => `${file}:${i + 1} ${r}`)
          : [];
      }),
    ),
  );

describe('db access guard', () => {
  let root: string;
  let r: Result;
  beforeAll(() => {
    root = tree(FILES);
    r = scan({ root });
  }, 60_000);

  it('flags exactly the marked lines, every rule at least once, and nothing on the passing samples', () => {
    const got = r.findings.map((f) => `${f.file}:${f.line} ${f.rule}`).sort();
    expect(got).toEqual(marked().sort());
    for (const id of Object.keys(RULES))
      expect(
        got.some((g) => g.endsWith(` ${id}`)),
        id,
      ).toBe(true);
  });

  it('checks apps/server/src and packages/cli/src, tests included; db/ only for D10; not scripts/', () => {
    expect(r.files).toBe(17);
    const files = new Set(r.findings.map((f) => f.file));
    expect(files).toContain('packages/cli/src/main.ts');
    expect([...files].some((f) => f.startsWith('apps/server/scripts/'))).toBe(false);
    const inDb = r.findings.filter((f) => f.file.startsWith('apps/server/src/db/'));
    expect(new Set(inDb.map((f) => f.rule))).toEqual(new Set(['D10']));
  });

  it('honours `// db-access-ok:` and the sqlite-only marker, counts them, and notes unused escapes', () => {
    expect(r.escapes).toBe(3);
    expect(r.unused).toEqual(['apps/server/src/escape.ts:15']);
    expect(r.findings.filter((f) => f.short).map((f) => `${f.file}:${f.line}`)).toEqual([
      'apps/server/src/escape.ts:14',
    ]);
    expect(r.markers).toEqual(['apps/server/src/raw.test.ts']);
  });

  it('prints one line per finding: file:line, the rule, what, and the fix', () => {
    const f = r.findings.find((x) => x.file === 'apps/server/src/rules.ts' && x.line === 8);
    expect(format(f)).toBe(
      'apps/server/src/rules.ts:8  D1  .all() on a Drizzle builder runs synchronously, outside the facade  await DB.rows(Q)',
    );
  });

  it('fails the command line run (exit 1) and --report prints TSV counts (exit 0)', () => {
    const run = spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(
      `db access guard failed (ADR-0144): ${r.findings.length} finding(s)`,
    );
    expect(run.stderr).toContain('finding(s); 3 escape(s), 1 sqlite-only marker(s) in use\n');
    expect(run.stderr).toContain('packages/cli/src/main.ts:4  D1  ');
    expect(run.stdout).toContain('note: apps/server/src/escape.ts:15:');
    const report = spawnSync(process.execPath, [SCRIPT, '--report'], {
      cwd: root,
      encoding: 'utf8',
    });
    expect(report.status).toBe(0);
    expect(report.stdout).toContain('7\tD1\tapps/server/src/rules.ts\n');
    expect(report.stdout).toMatch(/# D5\tbuilder-as-promise\t9\t2\t8\t1\n/);
    expect(report.stdout).toMatch(
      /# 17 files, \d+ findings, 3 escapes in use, 1 sqlite-only markers/,
    );
  }, 60_000);
});
