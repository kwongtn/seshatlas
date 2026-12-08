#!/usr/bin/env node
// Database access guard (ADR-0144, docs/handoffs/m11-contracts.md section 10). M11 puts every database execution behind
// one async facade, `Db`/`Exec` (ADR-0138): `await db.rows(q)`, `db.row(q)`, `db.exec(q)`, the raw variants and `db.tx`.
// Static types stay SQLite, so the compiler cannot see a synchronous terminal on a chain (`db.select().from(t).all()`)
// or a builder that is awaited directly (it runs outside the gate and the error mapper). This guard fails the build on
// those and on every other way past the facade outside `apps/server/src/db/`. It builds the same TypeScript Program as
// the async misuse guard (ADR-0141) and asks the checker where a called method is declared, so `map.get(k)`,
// `Promise.all()` or a job's own `.run()` are never flagged.
//
// Rules (stable ids): see RULES. Escape for one deliberate use: `// db-access-ok: <reason, 8+ characters>` at the end of
// the flagged line, on the comment lines above it, or above its statement. `--report` prints counts per rule and file.
//
// SQLite-only tests: a test file or test helper whose leading comment lines carry `// sqlite-only: <reason, 8+ characters>`
// may use the SQLite driver directly: `sqliteClient`, `better-sqlite3`, `db/open`, `new Database(`, `drizzle(`,
// `$client`, `.transaction(`, and synchronous terminals on a raw Drizzle handle it made itself (never on the app's `Db`).
// The PostgreSQL test project skips files with this marker, so A MISSING MARKER MEANS "PORTABLE TEST": the file runs on
// both backends.
//
// Scope: SCOPE. `apps/server/scripts/` is not checked (build tools, and `pg-parity.ts`, a schema tool that compares both
// drivers on purpose). `apps/server/src/test/**` is test support: only tests and fixtures import it.
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { buildProgram, PROJECTS } from './check-async-misuse.mjs';

/** The checked directories (relative to the repository root). */
export const SCOPE = ['apps/server/src/', 'packages/cli/src/'];

/** Named adapters: the rules that do not apply there, and why. A path ending in `/` is a directory. */
export const ADAPTERS = [
  {
    path: 'apps/server/src/db/',
    allow: '*',
    why: 'the data layer itself: the facade, its drivers and the schema (D10 still applies)',
  },
  {
    path: 'apps/server/src/dbtool/',
    allow: ['D6', 'D7', 'D9'],
    why: 'the dump and migrate tool opens both backends side by side; its queries still go through Db/Exec',
  },
  {
    path: 'apps/server/src/context.ts',
    allow: ['D6'],
    why: 'opens the database for the application (the one place that picks the backend)',
  },
];

/** Test code: `sqliteClient` is allowed (D7) and the `sqlite-only` marker is honoured. */
const TEST_SUPPORT =
  /(?:\.test\.ts|\/testing\.ts|\/fixtures-[^/]*\.ts)$|^apps\/server\/src\/test\//;
const ESCAPE = /\/\/\s*db-access-ok:(.*)$/;
const MARKER = /^\s*\/\/\s*sqlite-only:(.*)$/;
const MIN_REASON = 8;
const TERMINALS = new Set(['get', 'all', 'run', 'values']);
const AS_PROMISE = new Set(['then', 'catch', 'finally', 'prepare']);
const COMBINATORS = new Set(['all', 'allSettled', 'race', 'any', 'resolve']);
/** The calls worth a look; every other call is skipped before any type is asked for. */
const CALLS = new Set([
  ...TERMINALS,
  ...AS_PROMISE,
  ...COMBINATORS,
  'execute',
  'transaction',
  'sqliteClient',
  'drizzle',
  'exit',
  'enterWith',
]);
const RAW_FIX = {
  get: 'rawRow',
  all: 'rawRows',
  run: 'rawExec',
  values: 'rawRows',
  execute: 'rawRows',
};
const TERMINAL_FIX = {
  get: 'await DB.row(Q)',
  all: 'await DB.rows(Q)',
  run: 'await DB.exec(Q)',
  values: 'await DB.rows(Q) (array mode is not offered)',
};
/**
 * Transaction control at the start of a statement: of the text, or after a `;`. Text that follows a `${...}` does not
 * start a statement. `END` is left out: trigger bodies end with it.
 */
const TX_WORDS = String.raw`\s*(?:BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|START\s+TRANSACTION)(?=\s|;|$)`;
const txSql = (atStart, anyCase) =>
  new RegExp(`${atStart ? '(?:^|;)' : ';'}${TX_WORDS}`, anyCase ? 'i' : '');
/** Database drivers and Drizzle's driver entry points (`drizzle-orm/sqlite-core` and `pg-core` are only builders). */
const DRIVERS =
  /^(?:better-sqlite3|pg|pg-[\w-]+|postgres|(?:node:)?sqlite3?|drizzle-orm\/(?!sqlite-core|pg-core)[\w-]*(?:sqlite|postgres|pg|libsql|neon)[\w-]*(?:\/.*)?)$/;
const SQLITE_DRIVERS = /^(?:better-sqlite3|drizzle-orm\/better-sqlite3(?:\/.*)?)$/;
/** The data layer's internals. Allowed from outside: `db/exec` (types, DbError), `db/schema*`, the backend switch. */
const INTERNAL = /(?:^|\/)db\/(facade|mutex|open|sqlite|pg)(?:\.[jt]s)?$/;
const HANDLE = /(?:^|\.)(?:db|tx)$/;
const DRIVER_PKGS = ['better-sqlite3', '@types/better-sqlite3', 'pg', '@types/pg'];

export const RULES = {
  D0: {
    name: 'marker',
    fix: 'write `// sqlite-only: <why, 8+ characters>` in the first comment lines of a test file',
  },
  D1: { name: 'sync-terminal' },
  D2: { name: 'raw-execution' },
  D3: { name: 'transaction', fix: 'await DB.tx(async (tx) => { ... })' },
  D4: {
    name: 'client',
    fix: 'a Db method (close, ping, checkpoint, backupTo, integrityCheck), or sqliteClient(db) in a SQLite-only test',
  },
  D5: { name: 'builder-as-promise', fix: 'await DB.rows(Q), DB.row(Q) or DB.exec(Q)' },
  D6: {
    name: 'import',
    fix: 'import type { Db, Exec } from db/exec.js; only context.ts opens the database',
  },
  D7: {
    name: 'sqlite-client',
    fix: 'go through Db/Exec; sqliteClient() only in tests, testing.ts, fixtures-*.ts and adapters',
  },
  D8: {
    name: 'transaction-sql',
    fix: 'await DB.tx(...) (a nested tx is a SAVEPOINT); throw to roll back',
  },
  D9: {
    name: 'open-driver',
    fix: 'use the app database (createContext, the test harness); a SQLite-only test adds the sqlite-only marker',
  },
  D10: {
    name: 'detach',
    everywhere: true,
    fix: 'never detach a call from its transaction: pass tx, and await inside the body',
  },
  D11: {
    name: 'relational-query',
    fix: 'write it with the builder: await DB.rows(DB.select()...)',
  },
};

/** The npm package a declaration comes from (`drizzle-orm`, `@types/node`), or undefined for the project's own code. */
function pkgOf(decl) {
  const f = decl.getSourceFile().fileName;
  const i = f.lastIndexOf('/node_modules/');
  if (i < 0) return undefined;
  const [a, b] = f.slice(i + 14).split('/');
  return a.startsWith('@') ? `${a}/${b}` : a;
}

const strip = (e) => {
  while (
    ts.isParenthesizedExpression(e) ||
    ts.isAsExpression(e) ||
    ts.isNonNullExpression(e) ||
    ts.isSatisfiesExpression(e) ||
    ts.isTypeAssertionExpression(e)
  )
    e = e.expression;
  return e;
};

function makeKit(checker) {
  const parts = (t) => (t.isUnion() || t.isIntersection() ? t.types : [t]);
  const sym = (node) => {
    const s = checker.getSymbolAtLocation(node);
    return s && s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s;
  };
  const from = (s, ...pkgs) => Boolean(s?.declarations?.some((d) => pkgs.includes(pkgOf(d))));
  const drizzleProp = (t, name) =>
    parts(t).some((p) => from(checker.getApparentType(p).getProperty(name), 'drizzle-orm'));
  const typeOf = (node) => checker.getTypeAtLocation(node);
  /** A Drizzle QueryPromise: it runs (outside the facade) when it is awaited. */
  const builderType = (t) => drizzleProp(t, 'then');
  const isBuilder = (node) => builderType(typeOf(node));
  /** A Drizzle database or transaction, not the facade (`Exec` has `tx`, not `transaction`). */
  const isRawDb = (node) => drizzleProp(typeOf(node), 'transaction');
  const isAny = (node) => (typeOf(node).flags & ts.TypeFlags.Any) !== 0;
  /** An array (or tuple) of builders. */
  const builderArray = (node) => {
    const t = typeOf(node);
    const el =
      checker.isArrayType(t) || checker.isTupleType(t)
        ? checker.getIndexTypeOfType(t, ts.IndexKind.Number)
        : undefined;
    return Boolean(el && builderType(el));
  };
  /** The chain starts from a raw Drizzle handle the file made itself (`ldb.select()...`), not from the app's `Db`. */
  const rawChain = (expr) => {
    for (let e = strip(expr); ; e = strip(e.expression)) {
      if (isRawDb(e)) return true;
      if (
        !(
          ts.isCallExpression(e) ||
          ts.isPropertyAccessExpression(e) ||
          ts.isElementAccessExpression(e)
        )
      )
        return false;
    }
  };
  return { sym, from, isBuilder, isRawDb, isAny, builderArray, rawChain };
}

/** The statement a node belongs to (an escape comment may sit above it). */
function statementOf(node) {
  let n = node;
  while (
    n.parent &&
    !(
      ts.isBlock(n.parent) ||
      ts.isSourceFile(n.parent) ||
      ts.isCaseOrDefaultClause(n.parent) ||
      ts.isModuleBlock(n.parent)
    )
  )
    n = n.parent;
  return n;
}

const isAsyncFn = (n) =>
  ts.isFunctionLike(n) && Boolean(ts.getCombinedModifierFlags(n) & ts.ModifierFlags.Async);
function enclosingFn(node) {
  for (let n = node.parent; n; n = n.parent) if (ts.isFunctionLike(n)) return n;
  return undefined;
}

function moduleOf(node) {
  if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier)
    return ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text : undefined;
  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference))
    return ts.isStringLiteral(node.moduleReference.expression)
      ? node.moduleReference.expression.text
      : undefined;
  if (
    ts.isImportTypeNode(node) &&
    ts.isLiteralTypeNode(node.argument) &&
    ts.isStringLiteral(node.argument.literal)
  )
    return node.argument.literal.text;
  if (
    ts.isCallExpression(node) &&
    (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
    node.arguments[0] &&
    ts.isStringLiteralLike(node.arguments[0])
  )
    return node.arguments[0].text;
  return undefined;
}

/** `import { sqliteClient } from '.../db/sqlite.js'` and nothing else. */
const onlySqliteClient = (node) => {
  const c = ts.isImportDeclaration(node) ? node.importClause : undefined;
  const b = c?.namedBindings;
  return Boolean(
    c &&
      !c.name &&
      b &&
      ts.isNamedImports(b) &&
      b.elements.length > 0 &&
      b.elements.every((e) => (e.propertyName ?? e.name).text === 'sqliteClient'),
  );
};

/** `h.$client`, `h['$client']`, `const { $client } = h` (a property named in a type is not a use). */
const isClientUse = (node) => {
  const p = node.parent;
  if (ts.isIdentifier(node))
    return (ts.isPropertyAccessExpression(p) && p.name === node) || ts.isBindingElement(p);
  return (
    ts.isStringLiteral(node) && ts.isElementAccessExpression(p) && p.argumentExpression === node
  );
};

const inSqlTag = (lit) => {
  let n = lit.parent;
  while (n && (ts.isTemplateSpan(n) || ts.isTemplateExpression(n))) n = n.parent;
  if (!n || !ts.isTaggedTemplateExpression(n)) return false;
  const tag = n.tag.getText();
  return tag === 'sql' || tag.endsWith('.sql');
};

/** Visit one file; call add(rule, node, what, fix) for every use of the database past the facade. */
function visitFile(sf, kit, on, add) {
  const { marker, d7ok } = on;
  const text = (n) => n.getText(sf).replace(/\s+/g, ' ');
  const short = (n) => {
    const t = text(n);
    return t.length > 40 ? `...${t.slice(-37)}` : t;
  };

  // `import { drizzle as mkOrm }`: the local name stands for the imported one
  const aliases = new Map();
  for (const st of sf.statements) {
    const b = ts.isImportDeclaration(st) ? st.importClause?.namedBindings : undefined;
    if (b && ts.isNamedImports(b))
      for (const e of b.elements) if (e.propertyName) aliases.set(e.name.text, e.propertyName.text);
  }

  const call = (node) => {
    const callee = strip(node.expression);
    const recv = ts.isPropertyAccessExpression(callee) ? callee.expression : undefined;
    const name = recv
      ? callee.name.text
      : ts.isIdentifier(callee)
        ? (aliases.get(callee.text) ?? callee.text)
        : undefined;
    if (!CALLS.has(name)) return;
    const at = recv ? callee.name : node;

    if (
      recv &&
      COMBINATORS.has(name) &&
      ts.isIdentifier(strip(recv)) &&
      strip(recv).text === 'Promise'
    ) {
      // Promise.all([q1, q2]) and Promise.resolve(q) run the builders through their `then`
      const arg = node.arguments[0] && strip(node.arguments[0]);
      const items = arg && ts.isArrayLiteralExpression(arg) ? arg.elements : [];
      const bad =
        arg &&
        (name === 'resolve'
          ? kit.isBuilder(arg)
          : kit.builderArray(arg) ||
            items.some((e) =>
              ts.isSpreadElement(e) ? kit.builderArray(e.expression) : kit.isBuilder(e),
            ));
      if (bad) add('D5', at, `Promise.${name}() runs a Drizzle builder`, RULES.D5.fix);
      return;
    }
    if (name === 'transaction') {
      if (recv && !marker) add('D3', at, '.transaction(...)', RULES.D3.fix);
      return;
    }
    if (name === 'sqliteClient') {
      if (!d7ok) add('D7', node, 'sqliteClient() outside tests and adapters', RULES.D7.fix);
      return;
    }
    const s = kit.sym(recv ? callee.name : callee);
    if (name === 'drizzle') {
      if (!marker && (s ? kit.from(s, 'drizzle-orm') : true))
        add('D9', node, 'drizzle(...) opens a Drizzle instance on a driver', RULES.D9.fix);
      return;
    }
    if (!recv) return;
    if (name === 'exit' || name === 'enterWith') {
      const als = s?.declarations?.some(
        (d) => pkgOf(d) === '@types/node' && /async_hooks/.test(d.getSourceFile().fileName),
      );
      if (als || (!s && name === 'enterWith'))
        add(
          'D10',
          at,
          `AsyncLocalStorage ${name}() detaches a call from its transaction`,
          RULES.D10.fix,
        );
      return;
    }
    const raw = marker && kit.rawChain(recv);
    if (AS_PROMISE.has(name)) {
      if (!raw && kit.from(s, 'drizzle-orm'))
        add('D5', at, `.${name}() on a Drizzle builder`, RULES.D5.fix);
      return;
    }
    // get, all, run, values, execute
    if (kit.from(s, 'drizzle-orm')) {
      if (raw) return;
      if (node.arguments.length > 0 && kit.isRawDb(recv))
        return add(
          'D2',
          at,
          `${short(recv)}.${name}(...) runs SQL on a Drizzle handle`,
          `await DB.${RAW_FIX[name]}(sql\`...\`)`,
        );
      if (name === 'execute') return add('D5', at, '.execute() on a Drizzle builder', RULES.D5.fix);
      if (name === 'values' && node.arguments.length > 0) return; // insert(t).values(v) only builds
      return add(
        'D1',
        at,
        `.${name}() on a Drizzle builder runs synchronously, outside the facade`,
        TERMINAL_FIX[name],
      );
    }
    // no type to go by (an `any`, or a method the facade's type no longer has): judge by the text
    if (raw || (s && !kit.isAny(recv))) return;
    if (node.arguments.length > 0 && HANDLE.test(text(recv)))
      add(
        'D2',
        at,
        `${short(recv)}.${name}(...) runs SQL on a handle`,
        `await DB.${RAW_FIX[name]}(sql\`...\`)`,
      );
    else if (
      TERMINALS.has(name) &&
      /\.(?:select|selectDistinct|insert|update|delete)\(/.test(text(recv))
    )
      add('D1', at, `.${name}() on an untyped builder chain`, TERMINAL_FIX[name]);
  };

  const awaited = (node, expr, how) => {
    if (kit.isBuilder(expr) && !(marker && kit.rawChain(expr)))
      add('D5', node, `${how} a Drizzle builder`, RULES.D5.fix);
  };

  const visit = (node) => {
    const mod = moduleOf(node);
    if (mod !== undefined) {
      const internal = INTERNAL.exec(mod)?.[1];
      const ok =
        (!DRIVERS.test(mod) && !internal) ||
        (marker && (SQLITE_DRIVERS.test(mod) || internal === 'sqlite' || internal === 'open')) ||
        (internal === 'sqlite' && d7ok && onlySqliteClient(node));
      if (!ok) add('D6', node, `import of '${mod}'`, RULES.D6.fix);
    }
    if (ts.isCallExpression(node)) call(node);
    else if (ts.isAwaitExpression(node)) awaited(node, node.expression, 'await on');
    else if (ts.isReturnStatement(node) && node.expression && isAsyncFn(enclosingFn(node) ?? sf))
      awaited(node, node.expression, 'an async function returns');
    else if (ts.isArrowFunction(node) && !ts.isBlock(node.body) && isAsyncFn(node))
      awaited(node.body, node.body, 'an async arrow returns');
    else if (ts.isPropertyAccessExpression(node) && node.name.text === 'query') {
      const s = kit.sym(node.name);
      const hit = s ? kit.from(s, 'drizzle-orm') : HANDLE.test(text(node.expression));
      if (hit && !(marker && kit.rawChain(node.expression)))
        add(
          'D11',
          node.name,
          `${short(node)}: the relational query API is not offered by Exec`,
          RULES.D11.fix,
        );
    } else if (node.text === '$client' && !marker && isClientUse(node)) {
      add('D4', node, '$client reaches the driver past the facade', RULES.D4.fix);
    } else if (ts.isNewExpression(node) && !marker) {
      const s = kit.sym(node.expression);
      if (s ? kit.from(s, ...DRIVER_PKGS) : /(?:^|\.)Database$/.test(text(node.expression)))
        add(
          'D9',
          node,
          `new ${text(node.expression)}(...) opens a driver connection`,
          RULES.D9.fix,
        );
    }
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      const sqlTag = inSqlTag(node);
      if (txSql(!ts.isTemplateMiddle(node) && !ts.isTemplateTail(node), sqlTag).test(node.text))
        add(
          'D8',
          node,
          `transaction control in ${sqlTag ? 'a sql template' : 'a string'}`,
          RULES.D8.fix,
        );
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

/** The `// db-access-ok:` that covers a finding: { line, reason } or undefined. */
function escapeOf(sf, lines, node) {
  const lineOf = (pos) => sf.getLineAndCharacterOfPosition(pos).line;
  const at = lineOf(node.getStart(sf));
  const m = ESCAPE.exec(lines[at]);
  if (m) return { line: at, reason: m[1].trim() };
  for (const s of new Set([at, lineOf(statementOf(node).getStart(sf))]))
    for (let i = s - 1; i >= 0 && /^\s*\/\//.test(lines[i]); i--) {
      const e = ESCAPE.exec(lines[i]);
      if (e) return { line: i, reason: e[1].trim() };
    }
  return undefined;
}

/** The `// sqlite-only:` marker in the leading comment lines: { reason, line } or undefined; misplaced ones too. */
function markersOf(lines) {
  let i = 0;
  while (i < lines.length && /^\s*(?:\/\/.*|#!.*)?$/.test(lines[i])) i++;
  const all = [];
  lines.forEach((l, n) => {
    const m = MARKER.exec(l);
    if (m) all.push({ line: n, reason: m[1].trim(), leading: n < i });
  });
  return all;
}

const allowedIn = (file, rule) =>
  !RULES[rule].everywhere &&
  ADAPTERS.some(
    (a) =>
      (a.path.endsWith('/') ? file.startsWith(a.path) : file === a.path) &&
      (a.allow === '*' || a.allow.includes(rule)),
  );

/**
 * Check the files in SCOPE under `root`. Returns { files, findings, escapes, unused, markers } where a finding is
 * { file, line, rule, what, fix, short } and `markers` lists the honoured `sqlite-only` files.
 */
export function scan({ root, projects = PROJECTS, scope = SCOPE }) {
  const { program } = buildProgram(root, projects);
  const kit = makeKit(program.getTypeChecker());
  const findings = [];
  const unused = [];
  const markers = [];
  let escapes = 0;
  let files = 0;
  for (const sf of program.getSourceFiles()) {
    const file = relative(root, sf.fileName).split('\\').join('/');
    if (
      sf.isDeclarationFile ||
      !scope.some((d) => file.startsWith(d)) ||
      /\/(?:node_modules|dist)\//.test(file)
    )
      continue;
    files++;
    const lines = sf.text.split('\n');
    const test = TEST_SUPPORT.test(file);
    const found = [];
    const raw = (rule, node, what, fix) => found.push({ rule, node, what, fix });
    let marker = false;
    for (const mk of markersOf(lines)) {
      const why = !mk.leading
        ? 'the sqlite-only marker must be in the leading comment lines'
        : !test
          ? 'the sqlite-only marker is for tests and test helpers only'
          : mk.reason.length < MIN_REASON
            ? `the sqlite-only reason must be at least ${MIN_REASON} characters`
            : undefined;
      if (why)
        findings.push({
          file,
          line: mk.line + 1,
          rule: 'D0',
          what: why,
          fix: RULES.D0.fix,
          short: false,
        });
      else marker = true;
    }
    if (marker) markers.push(file);
    const on = { marker, d7ok: test || marker || allowedIn(file, 'D7') };
    visitFile(sf, kit, on, (rule, node, what, fix) => {
      if (!allowedIn(file, rule)) raw(rule, node, what, fix);
    });
    const attached = new Set(); // escapes next to a finding, also those with a too-short reason
    const used = new Set();
    const seen = new Set();
    for (const { rule, node, what, fix } of found) {
      const pos = node.getStart(sf);
      if (seen.has(`${rule}:${pos}`)) continue;
      seen.add(`${rule}:${pos}`);
      const esc = escapeOf(sf, lines, node);
      if (esc) attached.add(esc.line);
      if (esc && esc.reason.length >= MIN_REASON) {
        used.add(esc.line);
        continue;
      }
      const short = Boolean(esc);
      findings.push({
        file,
        line: sf.getLineAndCharacterOfPosition(pos).line + 1,
        rule,
        what: short
          ? `${what} (the db-access-ok reason must be at least ${MIN_REASON} characters)`
          : what,
        fix,
        short,
      });
    }
    escapes += used.size;
    lines.forEach((l, i) => {
      if (ESCAPE.test(l) && !attached.has(i)) unused.push(`${file}:${i + 1}`);
    });
  }
  const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0); // code-unit order: the same on every machine and locale
  findings.sort((a, b) => cmp(a.file, b.file) || a.line - b.line || cmp(a.rule, b.rule));
  return { files, findings, escapes, unused, markers };
}

/** One line per finding: `file:line  rule  what  fix`. */
export const format = (f) => `${f.file}:${f.line}  ${f.rule}  ${f.what}  ${f.fix}`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = performance.now();
  const r = scan({ root: process.cwd() });
  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  if (process.argv.includes('--report')) {
    const isTest = (f) => TEST_SUPPORT.test(f);
    const counts = new Map();
    for (const f of r.findings) {
      const k = `${f.rule}\t${f.file}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    console.log('count\trule\tfile');
    for (const [k, n] of [...counts].sort()) console.log(`${n}\t${k}`);
    console.log('# rule\tname\tfindings\tfiles\tnon-test findings\tnon-test files');
    for (const id of Object.keys(RULES)) {
      const fs = r.findings.filter((f) => f.rule === id);
      const prod = fs.filter((f) => !isTest(f.file));
      const n = (xs) => new Set(xs.map((f) => f.file)).size;
      console.log(`# ${id}\t${RULES[id].name}\t${fs.length}\t${n(fs)}\t${prod.length}\t${n(prod)}`);
    }
    console.log(
      `# ${r.files} files, ${r.findings.length} findings, ${r.escapes} escapes in use, ${r.markers.length} sqlite-only markers, ${secs} s`,
    );
  } else {
    for (const u of r.unused)
      console.log(`note: ${u}: this \`// db-access-ok:\` covers no finding; delete it.`);
    enforce(r, secs);
  }
}

// exitCode, not process.exit(): on macOS a pipe is asynchronous, and exit() would cut a long list at 64 KiB
function enforce(r, secs) {
  if (r.findings.length) {
    console.error(
      `db access guard failed (ADR-0144): ${r.findings.length} finding(s); ${r.escapes} escape(s), ` +
        `${r.markers.length} sqlite-only marker(s) in use\n${r.findings.map(format).join('\n')}\n` +
        `A deliberate exception gets \`// db-access-ok: <why, at least ${MIN_REASON} characters>\`; a SQLite-only test gets ` +
        `\`// sqlite-only: <why>\` in its first comment lines.`,
    );
    process.exitCode = 1;
    return;
  }
  console.log(
    `db access guard ok: ${r.files} files, ${r.escapes} escape(s), ${r.markers.length} sqlite-only marker(s), ${secs} s`,
  );
}
