#!/usr/bin/env node
// MU user-scope guard (docs/handoffs/mu-contracts.md section 3.2, docs/adr/0116): a static tripwire, like the P1
// guard, that fails when a statement in apps/server/src touches a table that holds one user's rows without
// naming the user. It parses every non-test `.ts` file with the TypeScript compiler (no program, no type check).
//
// What it flags, per STATEMENT (the expression statement, return, variable statement or arrow body that holds the
// chain):
//   - a Drizzle chain `.from(T)`, `.update(T)`, `.delete(T)` or `.insert(T)` where T is a user table (a
//     `sqliteTable` in db/schema.sqlite.ts or db/schema.ts whose columns include `user_id`, found by reading the schema,
//     so a new table is covered when it is written), imported from `schema`, `schema.sqlite`, the generated `schema.pg`
//     or the `backend` switch, directly, through a namespace import, or through a local `const X = T` alias,
//   - a `sql` tagged template (or `sql.raw`) that names a user table after FROM, JOIN, INTO or UPDATE,
//   - `.limit(1)` on a `users` or `settings` query (the "pick the one user" idiom).
// A statement passes when it contains the identifier or property name `user_id`, `userId` or `uid` (a call `uid(req)`
// counts), or the text `user_id` inside a SQL string. Reading the column does not count: the arguments of `select(...)`
// and `set(...)` and destructuring patterns are skipped. Anything else needs the line directly above the statement (or
// a trailing comment inside it) to say `// scope: <reason of at least 8 characters>`.
//
// The terminal does not matter: `q.all()` and the M11 facade's `await db.rows(q)`, `db.row`, `tx.exec` are judged by the
// statement that holds `.from(T)`, so a builder kept in a variable or returned by a helper is judged where it is built.
//
// Limits (a tripwire, not a proof; the cross-user matrix is the proof): a table passed to a helper as a parameter is
// not followed; a by-id helper such as `entityRow(db, id)` is judged where it is written, not where it is called; a
// statement that names the user for one table passes for every chain inside it; joins are not examined; a variable
// that holds a user id under another name needs a `// scope:` line. Child tables (no `user_id` column) are not covered.
// Drizzle's relational API (`db.query.readings.findMany()`) is invisible here: the M11 `Exec` does not offer it and
// scripts/check-db-access.mjs bans it, so it cannot reach a user table unseen.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SERVER_SRC = 'apps/server/src';
// The SQLite tables live in schema.ts today and in schema.sqlite.ts once schema.ts becomes the backend switch (M11.0).
const SCHEMAS = [`${SERVER_SRC}/db/schema.sqlite.ts`, `${SERVER_SRC}/db/schema.ts`];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', '.data']);
/** Test files and test helpers: they build their own databases and are not served. */
const TEST_FILE =
  /\.test\.ts$|\.fixtures?\.ts$|\.fixture-worker\.ts$|(?:^|\/)fixtures-[^/]+\.ts$|(?:^|\/)testing\.ts$|(?:^|\/)(?:test|perf)\//;
const SCHEMA_MODULE = /(?:^|\/)(?:schema(?:\.sqlite|\.pg)?|backend)(?:\.js)?$/;
const WRITE_CALLS = new Set(['from', 'update', 'delete', 'insert']);
const SCOPE_IDS = new Set(['user_id', 'userId', 'uid']);
const SQL_KEYWORD = /\b(?:FROM|JOIN|INTO|UPDATE)\s+["`]?([a-z_][a-z0-9_]*)\b/gi;
const SCOPE_COMMENT = /\/\/\s*scope:\s*(.*)$/;
const MIN_REASON = 8;

function* walk(dir, root) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p, root);
    else if (name.endsWith('.ts') && !TEST_FILE.test(relative(root, p).split(sep).join('/')))
      yield p;
  }
}

const parse = (name, text) => ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
const calleeName = (call) =>
  ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : undefined;

/** Every `sqliteTable` of the schema: export name -> { sql name, whether it has a `user_id` column }. */
export function schemaTables(schemaText) {
  const tables = new Map();
  const sf = parse('schema.ts', schemaText);
  const visit = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      ts.isIdentifier(node.initializer.expression) &&
      node.initializer.expression.text === 'sqliteTable'
    ) {
      const [nameArg, cols] = node.initializer.arguments;
      const keys =
        cols && ts.isObjectLiteralExpression(cols)
          ? cols.properties.map(
              (p) =>
                p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) && p.name.text,
            )
          : [];
      if (nameArg && ts.isStringLiteral(nameArg))
        tables.set(node.name.text, { sql: nameArg.text, user: keys.includes('user_id') });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return tables;
}

/** What a file's identifiers mean: local name -> schema export name, plus namespace imports of the schema. */
function fileEnv(sf, tables) {
  const names = new Map();
  const spaces = new Set();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    if (!SCHEMA_MODULE.test(st.moduleSpecifier.text)) continue;
    const b = st.importClause?.namedBindings;
    if (!b) continue;
    if (ts.isNamespaceImport(b)) spaces.add(b.name.text);
    else
      for (const el of b.elements) {
        const exported = (el.propertyName ?? el.name).text;
        if (tables.has(exported)) names.set(el.name.text, exported);
      }
  }
  const resolve = (e) => {
    while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e))
      e = e.expression;
    if (ts.isIdentifier(e)) return names.get(e.text);
    if (
      ts.isPropertyAccessExpression(e) &&
      ts.isIdentifier(e.expression) &&
      spaces.has(e.expression.text)
    )
      return tables.has(e.name.text) ? e.name.text : undefined;
    return undefined;
  };
  // `const X = <table>` aliases (rectify/*.ts), also `const X = schema.table`, to a fixed point.
  for (let again = true; again; ) {
    again = false;
    const visit = (node) => {
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.initializer &&
        !names.has(node.name.text)
      ) {
        const t = resolve(node.initializer);
        if (t) {
          names.set(node.name.text, t);
          again = true;
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return { resolve };
}

/** The statement a chain belongs to (see the header). Falls back to the expression itself. */
function enclosingStatement(node) {
  for (let n = node; ; n = n.parent) {
    const p = n.parent;
    if (!p) return n;
    if (
      ts.isExpressionStatement(p) ||
      ts.isReturnStatement(p) ||
      ts.isVariableStatement(p) ||
      ts.isThrowStatement(p)
    )
      return p;
    if (ts.isArrowFunction(p) && p.body === n) return n;
    if (ts.isBlock(p) || ts.isSourceFile(p) || ts.isCaseClause(p) || ts.isDefaultClause(p))
      return n;
    if (
      (ts.isIfStatement(p) ||
        ts.isForOfStatement(p) ||
        ts.isForInStatement(p) ||
        ts.isWhileStatement(p) ||
        ts.isDoStatement(p) ||
        ts.isSwitchStatement(p)) &&
      p.expression === n
    )
      return n;
    if (ts.isForStatement(p) && (p.initializer === n || p.condition === n || p.incrementor === n))
      return n;
  }
}

/** True when the node mentions the user: an identifier `user_id`, `userId` or `uid`, or the text `user_id` in SQL. */
function namesTheUser(node) {
  let found = false;
  const visit = (n) => {
    if (found || ts.isObjectBindingPattern(n)) return; // `({ user_id: _u, ...e }) => e` drops the column
    // `select({ user_id: settings.user_id })` reads the column and `set({ user_id })` writes it; neither filters.
    if (ts.isCallExpression(n) && /^(?:select|selectDistinct|set)$/.test(calleeName(n) ?? ''))
      return visit(n.expression);
    if (ts.isIdentifier(n) && SCOPE_IDS.has(n.text)) found = true;
    else if (
      (ts.isStringLiteral(n) ||
        ts.isNoSubstitutionTemplateLiteral(n) ||
        ts.isTemplateHead(n) ||
        ts.isTemplateMiddle(n) ||
        ts.isTemplateTail(n)) &&
      /\buser_id\b/.test(n.text)
    )
      found = true;
    else ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

/** The statement and the control statements it is the unbraced body of (`for (...)` + one statement). */
function anchorsOf(stmt) {
  const out = [stmt];
  for (let n = stmt; n.parent; n = n.parent) {
    const p = n.parent;
    const body =
      (ts.isIfStatement(p) && (p.thenStatement === n || p.elseStatement === n)) ||
      ((ts.isForStatement(p) ||
        ts.isForOfStatement(p) ||
        ts.isForInStatement(p) ||
        ts.isWhileStatement(p) ||
        ts.isDoStatement(p)) &&
        p.statement === n);
    if (!body) break;
    out.push(p);
  }
  return out;
}

/** The `// scope: reason` comment above the statement (or its unbraced `for`/`if`) or inside it: { reason } | undefined. */
function scopeComment(sf, lines, stmt) {
  const line = (pos) => sf.getLineAndCharacterOfPosition(pos).line;
  for (const a of anchorsOf(stmt)) {
    const above = [];
    for (let i = line(a.getStart(sf)) - 1; i >= 0 && /^\s*\/\//.test(lines[i]); i--)
      above.unshift(lines[i]);
    for (let i = 0; i < above.length; i++) {
      const m = SCOPE_COMMENT.exec(above[i]);
      if (!m) continue;
      // A reason may continue on the plain comment lines that follow it.
      const tail = above.slice(i + 1).map((l) => l.replace(/^\s*\/\/\s*/, ''));
      return { reason: [m[1], ...tail].join(' ').trim() };
    }
  }
  for (let i = line(stmt.getStart(sf)); i <= line(stmt.getEnd()); i++) {
    const m = SCOPE_COMMENT.exec(lines[i]);
    if (m && /\s\/\/\s*scope:/.test(lines[i])) return { reason: m[1].trim() };
  }
  return undefined;
}

/**
 * Scan a repository root. Returns { checked, scoped, annotated, violations, annotations } where each violation is
 * { file, line, stmtLine, what, kind } and each annotation { file, line, what, reason }.
 */
export function scan(root) {
  const srcDir = join(root, SERVER_SRC);
  const tables = new Map();
  for (const f of SCHEMAS)
    if (existsSync(join(root, f)))
      for (const [k, t] of schemaTables(readFileSync(join(root, f), 'utf8'))) tables.set(k, t);
  // A schema the guard cannot read must fail, never pass every statement.
  if (![...tables.values()].some((t) => t.user))
    throw new Error(
      `user-scope guard: no sqliteTable with a user_id column in ${SCHEMAS.join(' or ')}`,
    );
  const userSql = new Map([...tables].filter(([, t]) => t.user).map(([k, t]) => [t.sql, k]));
  const out = { checked: 0, scoped: 0, annotated: 0, violations: [], annotations: [] };
  for (const file of [...walk(srcDir, root)].sort()) {
    const rel = relative(root, file).split(sep).join('/');
    if (SCHEMAS.includes(rel)) continue;
    const text = readFileSync(file, 'utf8');
    if (!/\b(?:schema|backend|sql)\b/.test(text)) continue; // no table, no template: nothing to see
    const sf = parse(rel, text);
    const lines = text.split('\n');
    const { resolve } = fileEnv(sf, tables);
    /** statement node -> { sites: [{ pos, what }] } */
    const found = new Map();
    const add = (node, what, pos) => {
      const st = enclosingStatement(node);
      if (!found.has(st)) found.set(st, []);
      found.get(st).push({ pos, what });
    };
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        const name = calleeName(node);
        const arg = node.arguments[0];
        const recv = node.expression.expression;
        if (name && arg && !(ts.isIdentifier(recv) && recv.text === 'Array')) {
          const t = WRITE_CALLS.has(name) ? resolve(arg) : undefined;
          if (t && tables.get(t).user)
            add(node, `.${name}(${t})`, node.expression.name.getStart(sf));
          if (name === 'from' && (t === 'users' || t === 'settings')) addLimit(node, t);
        }
        if (
          name === 'raw' &&
          ts.isIdentifier(node.expression.expression) &&
          node.expression.expression.text === 'sql'
        )
          sqlNames(node, node.arguments[0] ? node.arguments[0].getText(sf) : '');
      } else if (
        ts.isTaggedTemplateExpression(node) &&
        ts.isIdentifier(node.tag) &&
        node.tag.text === 'sql'
      ) {
        sqlNames(node, node.template.getText(sf));
      }
      ts.forEachChild(node, visit);
    };
    // `.limit(1)` on a `users` or `settings` query: flagged unless the statement names the user.
    const addLimit = (fromCall, t) => {
      for (let n = fromCall; n.parent; n = n.parent) {
        const p = n.parent;
        if (!((ts.isPropertyAccessExpression(p) || ts.isCallExpression(p)) && p.expression === n))
          return;
        if (
          ts.isCallExpression(p) &&
          calleeName(p) === 'limit' &&
          p.arguments[0]?.getText(sf) === '1'
        )
          return add(p, `.limit(1) on ${t}`, p.expression.name.getStart(sf));
      }
    };
    const sqlNames = (node, body) => {
      for (const m of body.matchAll(SQL_KEYWORD)) {
        if (!userSql.has(m[1])) continue;
        add(node, `sql ${m[0].trim()}`, node.getStart(sf));
        return;
      }
    };
    visit(sf);
    for (const [stmt, sites] of found) {
      out.checked++;
      if (namesTheUser(stmt)) {
        out.scoped++;
        continue;
      }
      const c = scopeComment(sf, lines, stmt);
      const stmtLine = sf.getLineAndCharacterOfPosition(stmt.getStart(sf)).line + 1;
      const line = sf.getLineAndCharacterOfPosition(sites[0].pos).line + 1;
      const what = [...new Set(sites.map((s) => s.what))].join(', ');
      if (c && c.reason.length >= MIN_REASON) {
        out.annotated++;
        out.annotations.push({ file: rel, line, what, reason: c.reason });
      } else
        out.violations.push({
          file: rel,
          line,
          stmtLine,
          what,
          kind: c ? 'short' : 'unscoped',
        });
    }
  }
  return out;
}

const SENTENCE =
  'Filter the statement by the user (user_id, userId or uid(req)), or put `// scope: <why it may touch every user, at least 8 characters>` on the line above the statement.';

export function format(v) {
  const where = v.stmtLine === v.line ? '' : ` (the statement starts at line ${v.stmtLine})`;
  return v.kind === 'short'
    ? `${v.file}:${v.line}: ${v.what}: the \`// scope:\` reason must be at least ${MIN_REASON} characters${where}`
    : `${v.file}:${v.line}: ${v.what} does not name the user (user_id, userId or uid)${where}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = scan(process.cwd());
  if (r.violations.length) {
    console.error(
      `user-scope guard failed: ${r.violations.length} statement(s)\n${r.violations.map(format).join('\n')}\n${SENTENCE}`,
    );
    process.exit(1);
  }
  // `--list`: every annotated statement with its reason (MU.1 to MU.5 start from the ones that say `MU.<n>`).
  if (process.argv.includes('--list'))
    for (const a of r.annotations) console.log(`${a.file}:${a.line}: ${a.what}: ${a.reason}`);
  console.log(`user-scope: ${r.checked} statements checked, ${r.annotated} annotated`);
}
