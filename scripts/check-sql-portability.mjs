#!/usr/bin/env node
// Database portability guard (ADR-0060, docs/ideas/m11-postgres.md section 3, docs/AGENT-RULES.md "Database portability").
// A SQLite-to-PostgreSQL migration must stay possible. This counts SQLite-only constructs in the migrations
// (apps/server/drizzle/*.sql) and the server sources (apps/server/src/**/*.ts, tests and test helpers left out)
// and fails when a file+pattern count is higher than scripts/sql-portability-baseline.json allows.
// A tripwire for review, not a SQL parser: it cannot see a 1/0 boolean or a NULL-ordering assumption.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASELINE = 'scripts/sql-portability-baseline.json';
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.lock']);
// Test code and its helpers are SQLite-only by nature; M11 swaps their raw access for helpers (doc section 8).
const TEST_SUPPORT = /(?:\.test\.ts|\/testing\.ts|\/fixtures-[\w-]+\.ts|\/test\/[^/]+\.ts)$/;

// The SQLite schema: schema.ts today, schema.sqlite.ts once schema.ts becomes the backend switch (M11.0). The generated
// schema.pg.ts is never matched.
const SQLITE_SCHEMA = /^apps\/server\/src\/db\/schema(?:\.sqlite)?\.ts$/;
// The PostgreSQL adapters (m11-contracts.md sections 9 and 10, ADR-0139, ADR-0143); files that do not exist yet cost nothing.
const PG_ADAPTERS =
  /^apps\/server\/src\/(?:db\/(?:pg|migrate-pg|pg-locks|pg-codecs|schema\.pg)\.ts|dbtool\/)/;
// dbtool/ (M11.3 dump and copy) reads both dialects' table configs, so it may import either dialect module.
const SQLITE_ADAPTERS = /^apps\/server\/src\/(?:db\/schema(?:\.sqlite)?\.ts|dbtool\/)/;

/**
 * `sample` is a line the pattern must catch (the test checks every one). `only` limits a pattern to files.
 * `adapters` (a path regex) exempts the files where the pattern is the point; `check` skips them, `--report` still counts them.
 * `info` patterns are counted and printed but never fail: they measure the later sync-to-async work.
 */
export const PATTERNS = [
  {
    id: 'raw-handle',
    re: /\$client\b/g,
    sample: 'app.db.$client.close();',
    why: 'the raw better-sqlite3 handle skips the query builder and the future async data layer',
    fix: 'use the Drizzle builder, or add a small method to apps/server/src/db/',
  },
  {
    id: 'driver-import',
    re: /\bfrom\s+['"](?:better-sqlite3|drizzle-orm\/(?:better-sqlite3|sqlite-core)(?:\/[\w-]+)?)['"]/g,
    sample: "import Database from 'better-sqlite3';",
    adapters: SQLITE_ADAPTERS,
    why: 'a SQLite driver or dialect import outside the db module ties that file to SQLite',
    fix: 'take the database from app.db; only apps/server/src/db/ imports the driver',
  },
  {
    id: 'pg-driver-import',
    re: /(?:\bfrom|\bimport)\s*\(?\s*['"](?:pg(?:-[\w-]+)?|postgres|drizzle-orm\/(?:node-postgres|pg-core|postgres-js)(?:\/[\w-]+)?)['"]/g,
    adapters: PG_ADAPTERS,
    sample: "import pg from 'pg';",
    why: 'a PostgreSQL driver or dialect import outside the PostgreSQL adapters ties that file to one backend',
    fix: 'take the database from app.db (the Db facade, db/exec.ts); only db/pg.ts, db/migrate-pg.ts, db/pg-locks.ts, db/pg-codecs.ts, the generated db/schema.pg.ts and dbtool/ import it',
  },
  {
    id: 'raw-statement',
    re: /\.prepare\(|\bclient\.exec\(/g,
    sample: "db.$client.prepare('SELECT 1').get();",
    why: 'hand-prepared statements are driver-specific and synchronous',
    fix: 'use the Drizzle builder, or the `sql` helper through db.all/db.get/db.run',
  },
  {
    id: 'pragma',
    re: /\bPRAGMA\b|\.pragma\(/g,
    sample: "client.pragma('wal_checkpoint(TRUNCATE)');",
    why: 'PRAGMAs do not exist in PostgreSQL',
    fix: 'keep PRAGMA setup in apps/server/src/db/open.ts; a new need gets a named function there',
  },
  {
    id: 'vacuum',
    re: /\bVACUUM\b/g,
    sample: "db.run(sql`VACUUM INTO 'x.db'`);",
    why: 'VACUUM INTO is how SQLite snapshots itself; PostgreSQL has other tools',
    fix: 'keep it inside the backup module, which later gets a Postgres branch',
  },
  {
    id: 'fts-match',
    re: /\bMATCH\b|\bbm25\s*\(/g,
    sample: "sql`SELECT 1 FROM t WHERE t MATCH 'a'`",
    why: 'FTS5 query syntax and ranking have no PostgreSQL twin',
    fix: 'call apps/server/src/search/fts.ts; do not build MATCH or bm25 anywhere else',
  },
  {
    id: 'fts-table',
    re: /\b\w+_fts\b|\bVIRTUAL\s+TABLE\b|\bfts5\b|\bsecure-delete\b/gi,
    sample: 'db.run(sql`DELETE FROM readings_fts WHERE rowid = 1`);',
    why: 'FTS5 virtual tables are SQLite-only; PostgreSQL gets plain search tables',
    fix: 'index and delete through functions in the search module, not with SQL at the call site',
  },
  {
    id: 'rowid',
    re: /\b(?:rowid|ROWID)\b/g,
    sample: 'SELECT rowid FROM t',
    why: 'rowid is implicit in SQLite and absent in PostgreSQL',
    fix: 'use an explicit integer key (the `seq` columns exist for this)',
  },
  {
    id: 'autoincrement',
    re: /\bAUTOINCREMENT\b/gi,
    sample: 'id integer PRIMARY KEY AUTOINCREMENT NOT NULL,',
    why: 'the PostgreSQL twin needs an identity column',
    adapters: SQLITE_SCHEMA,
    fix: 'only `seq` keys use it, via integer().primaryKey({ autoIncrement: true }) in schema.ts; ids are text',
  },
  {
    id: 'json-fn',
    re: /\bjson_(?:extract|each|group_array|group_object|array|object|tree|insert|replace|set|remove|valid|type|quote)\s*\(|\w\s*->>?\s*'/gi,
    sample: "sql`json_extract(r.reader, '$.id') = 1`",
    why: 'SQLite JSON functions have other spellings and types in PostgreSQL',
    fix: 'read the row and parse the JSON text in TypeScript, or filter on a real column or join table',
  },
  {
    id: 'time-fn',
    re: /\b(?:strftime|julianday|unixepoch|datetime|STRFTIME|JULIANDAY|UNIXEPOCH|DATETIME)\s*\(|\bdate\s*\(\s*'|\bCURRENT_(?:TIMESTAMP|DATE|TIME)\b/g,
    sample: "sql`datetime('now')`",
    why: 'SQLite date functions and CURRENT_TIMESTAMP return other formats than PostgreSQL',
    fix: 'compute the time in TypeScript and bind it as RFC 3339 text or epoch milliseconds',
  },
  {
    id: 'insert-or',
    re: /\b(?:INSERT|UPDATE)\s+OR\s+(?:REPLACE|IGNORE|ABORT|FAIL|ROLLBACK)\b|\bREPLACE\s+INTO\b/gi,
    sample: 'INSERT OR REPLACE INTO t VALUES (1)',
    why: 'SQLite conflict clauses are not PostgreSQL syntax',
    fix: 'use .onConflictDoUpdate() or .onConflictDoNothing() on the Drizzle builder',
  },
  {
    id: 'collate',
    re: /\bCOLLATE\b/gi,
    sample: 'name text COLLATE NOCASE',
    why: 'SQLite collations (NOCASE, RTRIM) do not exist in PostgreSQL',
    fix: 'fold the text in TypeScript (foldForSearch / name_key columns) and compare the folded value',
  },
  {
    id: 'table-options',
    re: /\bWITHOUT\s+ROWID\b|\)\s*STRICT\b/g,
    sample: ') WITHOUT ROWID;',
    why: 'SQLite table options have no PostgreSQL meaning',
    fix: 'leave them out',
  },
  {
    id: 'glob',
    re: /\bGLOB\b/g,
    sample: "WHERE name GLOB 'a*'",
    why: 'GLOB is SQLite-only',
    fix: 'match in TypeScript, or use a LIKE that escapes % _ and backslash',
  },
  {
    id: 'sqlite-internal',
    re: /\b(?:ATTACH|DETACH)\s+DATABASE\b|\bsqlite_(?:master|schema|sequence|stat\d|temp_master|version)\b/gi,
    sample: "SELECT name FROM sqlite_master WHERE type = 'table'",
    why: 'SQLite catalog tables and ATTACH do not exist in PostgreSQL',
    fix: 'read table lists from the Drizzle schema (getTableConfig), not from the catalog',
  },
  {
    id: 'txn-mode',
    re: /\bBEGIN\s+(?:IMMEDIATE|EXCLUSIVE|DEFERRED)\b/g,
    sample: 'db.run(sql`BEGIN IMMEDIATE`);',
    why: 'SQLite transaction modes are not PostgreSQL syntax',
    fix: 'use db.transaction(); the later async seam owns locking',
  },
  {
    id: 'last-id',
    re: /\b(?:last_insert_rowid|total_changes)\s*\(|(?<![.\w])changes\s*\(\s*\)/g,
    sample: 'SELECT last_insert_rowid()',
    why: 'SQLite session functions; PostgreSQL uses RETURNING and row counts',
    fix: 'use .returning() or the row count the builder gives back',
  },
  {
    id: 'string-fn',
    re: /(?<![.\w])(?:instr|ifnull|group_concat|randomblob|zeroblob|iif|printf)\s*\(/g,
    sample: "sql`instr(name, 'a') > 0`",
    why: 'these SQLite functions are missing or named differently in PostgreSQL',
    fix: 'use coalesce, or do the string work in TypeScript',
  },
  {
    id: 'limit-comma',
    re: /\bLIMIT\s+(?:\d+|\?|\$\d+|\$\{[^}]*\})\s*,\s*(?:\d+|\?|\$\d+|\$\{[^}]*\})/g,
    sample: 'SELECT * FROM t LIMIT 10, 20',
    why: 'the LIMIT a, b form is not PostgreSQL syntax',
    fix: 'use .limit(n).offset(m)',
  },
  {
    id: 'like',
    re: /\bLIKE\b|\blike\(|\bnotLike\(/g,
    sample: "WHERE name LIKE 'a%' ESCAPE '\\'",
    why: 'LIKE ignores ASCII case in SQLite and respects it in PostgreSQL',
    fix: 'fold both sides with the shared fold function first, and escape % _ and backslash',
  },
  {
    id: 'ilike',
    re: /\b(?:not)?ilike\b/gi,
    sample: 'where(ilike(people.name, pattern))',
    why: 'ILIKE is PostgreSQL-only, and its case folding is not the one search uses (ADR-0140 folds in TypeScript, then LIKE or strpos)',
    fix: 'fold both sides with the shared fold function (packages/core/src/search/fold.ts) and compare with LIKE, escaping % _ and backslash',
  },
  {
    id: 'schema-column-type',
    only: SQLITE_SCHEMA,
    re: /\b(?:blob|numeric|customType|sqliteView|sqliteTableCreator)\s*[(<]|\bgeneratedAlwaysAs\b|mode:\s*['"](?:timestamp|timestamp_ms|bigint)['"]|\.collate\(/g,
    sample: "data: blob('data'),",
    why: 'the PostgreSQL schema is generated from schema.ts; only text, integer, real, bool and json map 1:1',
    fix: 'store ids as text, times as RFC 3339 text or integer epoch milliseconds, JSON as text',
  },
  {
    id: 'schema-default-sql',
    only: SQLITE_SCHEMA,
    re: /\.default\(\s*sql\b/g,
    sample: "created: text('created').default(sql`CURRENT_TIMESTAMP`),",
    why: 'a raw SQL default is the usual place where dialects creep in',
    fix: 'set the value in TypeScript on insert; constant text defaults need a baseline entry',
  },
  {
    id: 'sync-call',
    info: true,
    re: /\.(?:get|all|run)\(\s*\)|\b(?:db|tx)\.(?:get|all|run|values)\(/g,
    sample: 'const row = db.select().from(t).get();',
    why: 'better-sqlite3 is synchronous, PostgreSQL drivers are not: each one becomes an await in M11.0',
    fix: 'new data access should go through a repository module per aggregate (doc section 5.5)',
  },
  {
    id: 'sync-transaction',
    info: true,
    re: /\.transaction\(/g,
    sample: 'db.transaction((tx) => { tx.run(x); });',
    why: 'a synchronous transaction callback has no PostgreSQL equivalent; it becomes async with explicit locking',
    fix: 'keep transaction bodies short and free of awaits and I/O',
  },
];

const strip = (line, sql) =>
  sql
    ? /^\s*--/.test(line)
      ? ''
      : line.replace(/\s--\s.*$/, '')
    : /^\s*(?:\/\/|\/\*|\*)/.test(line)
      ? ''
      : line.replace(/\s\/\/.*$/, '');

function* walk(dir, accept) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p, accept);
    else if (accept(p)) yield p;
  }
}

/** Counts per `file\tpattern`, plus the totals of the informational patterns. */
export function scan(root) {
  const counts = new Map();
  const sources = [
    ...[...walk(join(root, 'apps/server/drizzle'), (p) => p.endsWith('.sql'))].map((p) => [
      p,
      true,
    ]),
    ...[...walk(join(root, 'apps/server/src'), (p) => p.endsWith('.ts'))].map((p) => [p, false]),
  ];
  for (const [file, sql] of sources) {
    const rel = relative(root, file).split(sep).join('/');
    if (!sql && TEST_SUPPORT.test(rel)) continue;
    const text = readFileSync(file, 'utf8')
      .split('\n')
      .map((l) => strip(l, sql))
      .join('\n');
    for (const p of PATTERNS) {
      if (p.only && !p.only.test(rel)) continue;
      const n = text.match(p.re)?.length ?? 0;
      if (n) counts.set(`${rel}\t${p.id}`, n);
    }
  }
  return counts;
}

const entryKey = (e) => `${e.file}\t${e.pattern}`;

/** Compares a scan with the baseline. `problems` fail the gate, `notes` do not. */
export function check(root, baseline = JSON.parse(readFileSync(join(root, BASELINE), 'utf8'))) {
  const problems = [];
  const notes = [];
  const ids = new Map(PATTERNS.map((p) => [p.id, p]));
  const allowed = new Map();
  for (const e of baseline.entries ?? []) {
    if (!ids.has(e.pattern) || ids.get(e.pattern).info)
      problems.push(`${BASELINE}: unknown or informational pattern "${e.pattern}" (${e.file})`);
    else if (typeof e.reason !== 'string' || e.reason.trim().length < 10)
      problems.push(
        `${BASELINE}: entry ${e.file} / ${e.pattern} has no reason (write why, in a sentence)`,
      );
    else if (!Number.isInteger(e.max) || e.max < 1)
      problems.push(`${BASELINE}: entry ${e.file} / ${e.pattern} needs "max" of 1 or more`);
    else allowed.set(entryKey(e), e);
  }
  const adapters = new Set();
  for (const a of baseline.adapters ?? []) {
    if (typeof a.reason !== 'string' || a.reason.trim().length < 10)
      problems.push(`${BASELINE}: adapter ${a.file} has no reason`);
    for (const id of a.patterns ?? []) adapters.add(`${a.file}\t${id}`);
  }
  const counts = scan(root);
  const info = new Map();
  for (const [key, n] of counts) {
    const [file, id] = key.split('\t');
    const p = ids.get(id);
    if (p.info) {
      const t = info.get(id) ?? { n: 0, files: 0 };
      info.set(id, { n: t.n + n, files: t.files + 1 });
    } else if (!adapters.has(key) && !p.adapters?.test(file)) {
      const max = allowed.get(key)?.max ?? 0;
      if (n > max)
        problems.push(
          [
            `${file}: ${id} x${n} (baseline allows ${max})`,
            `  why it matters: ${p.why}.`,
            `  fix: ${p.fix}.`,
            `  or justify: in ${BASELINE} "entries" ${max ? `raise max to ${n} and keep` : 'add'}`,
            `    { "file": "${file}", "pattern": "${id}", "max": ${n}, "reason": "<why this cannot be portable and what replaces it in M11>" }`,
          ].join('\n'),
        );
      else if (n < max)
        notes.push(
          `${file}: ${id} is down to ${n}; lower "max" in ${BASELINE} from ${max} to ${n}.`,
        );
    }
  }
  for (const key of allowed.keys())
    if (!counts.has(key))
      notes.push(`${key.replace('\t', ': ')} no longer occurs; delete its entry from ${BASELINE}.`);
  for (const a of baseline.adapters ?? [])
    if (!existsSync(join(root, a.file)))
      notes.push(`adapter ${a.file} does not exist; update ${BASELINE}.`);
  return { problems, notes, info, counts };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.cwd();
  if (process.argv.includes('--report')) {
    for (const [key, n] of [...scan(root)].sort())
      console.log(`${n}\t${key.split('\t').reverse().join('\t')}`);
    process.exit(0);
  }
  const { problems, notes, info } = check(root);
  for (const n of notes) console.log(`note: ${n}`);
  const tail = [...info].map(([id, t]) => `${id} ${t.n} in ${t.files} files`).join(', ');
  if (problems.length) {
    console.error(
      `SQL portability guard failed (ADR-0060, docs/ideas/m11-postgres.md):\n${problems.join('\n')}`,
    );
    process.exit(1);
  }
  console.log(`SQL portability guard ok (info, not gated: ${tail})`);
}
