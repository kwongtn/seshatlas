#!/usr/bin/env node
// Writes the PostgreSQL twin of the SQLite Drizzle schema (ADR-0139, docs/ideas/m11-postgres.md 4.1 and 5.1) and the
// backend switch (ADR-0146). `schema.sqlite.ts` stays the source of truth; `schema.pg.ts` and `schema.ts` are generated
// from it and never edited by hand.
//
// How: the TypeScript compiler parses the source (an AST, not regex), every construct is checked against a small
// vocabulary, and the output is the source text with a few exact edits (dialect vocabulary only). Comments, constants,
// type imports and `$type<...>` generics pass through verbatim, so both table sets carry the same TypeScript types and
// export names. Anything outside the vocabulary fails loudly with its line: a new construct is decided, never guessed.
//
// The switch (`schema.ts`, ADR-0146) is the module the server imports. Every export of the source is classified:
//   - a table (`export const x = sqliteTable(...)`) becomes `export const x: typeof sqlite.x = forBackend(sqlite.x, pg.x)`,
//   - a constant of plain data (`['a', 'b'] as const`, a string, a number) and every exported type or interface is
//     re-exported from the SQLite module as it is,
//   - anything else (an alias of a table, a call, a function, a class, a destructuring, `let`, `export *`) fails with its
//     line: the switch cannot tell whether it must differ between the backends, so a person decides.
//
//   node scripts/gen-pg-schema.mjs [--check] [--in <schema.sqlite.ts> --out <schema.pg.ts> --switch <schema.ts>]
// `--check` exits 1 when a committed output differs from a fresh run, printing the diff and the fix command.
// `--in`, `--out` and `--switch` go together (all three or none), so a run on other files never writes the repository's.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const DEFAULT_IN = 'apps/server/src/db/schema.sqlite.ts';
export const DEFAULT_OUT = 'apps/server/src/db/schema.pg.ts';
export const DEFAULT_SWITCH = 'apps/server/src/db/schema.ts';
const SQLITE_CORE = 'drizzle-orm/sqlite-core';
/** The SQLite builders schema.sqlite.ts may import (docs/ideas/m11-postgres.md 4.1). */
const VOCAB = new Set([
  'index',
  'integer',
  'primaryKey',
  'real',
  'sqliteTable',
  'text',
  'uniqueIndex',
]);
/** The local helpers, exactly as schema.sqlite.ts defines them (whitespace ignored). */
const HELPERS = {
  bool: "constbool=(name:string)=>integer(name,{mode:'boolean'});",
  json: "constjson=<T>(name:string)=>text(name,{mode:'json'}).$type<T>();",
};
const FK_ACTIONS = new Set(['cascade', 'restrict', 'no action', 'set null', 'set default']);
const SQL_TEXT_LITERAL = /^'(?:[^']|'')*'$/;
/** PostgreSQL truncates longer identifiers silently (NAMEDATALEN 64). */
const MAX_IDENT_BYTES = 63;
const RULE = 'schema.sqlite.ts vocabulary, docs/ideas/m11-postgres.md 4.1 and ADR-0139';

/**
 * Returns the text of schema.pg.ts for the given schema.sqlite.ts text. Throws an Error listing every construct outside
 * the vocabulary, one `<file>:<line>: <problem>` per line.
 */
export function generate(source, { label = DEFAULT_IN } = {}) {
  const sf = ts.createSourceFile(label, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const errors = [];
  const edits = [];
  const accepted = new Set();
  const pgNames = new Set();
  const helpers = new Set();
  let usesJsonText = false;
  let coreImport;

  const line = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const fail = (node, msg) => errors.push(`${label}:${line(node)}: ${msg}`);
  const text = (node) => node.getText(sf);
  const edit = (node, replacement, start = node.getStart(sf)) =>
    edits.push([start, node.end, replacement]);
  const accept = (id) => accepted.add(id);
  const isString = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);
  const identName = (node, what) => {
    if (!isString(node)) return fail(node, `${what} name must be a string literal`);
    if (Buffer.byteLength(node.text) > MAX_IDENT_BYTES)
      fail(node, `${what} name "${node.text}" is longer than ${MAX_IDENT_BYTES} bytes`);
    return node.text;
  };
  /** `sql` tagged template, no substitutions allowed unless `allowSubst`. */
  const isSqlTag = (n) => ts.isTaggedTemplateExpression(n) && text(n.tag) === 'sql';

  /** `a.b.c()` chain: the base call and the method calls, innermost first. */
  const unwind = (expr) => {
    const calls = [];
    let e = expr;
    while (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) {
      calls.unshift({ name: e.expression.name.text, call: e });
      e = e.expression.expression;
    }
    return { base: e, calls };
  };
  const objectProps = (node, allowed, where) => {
    const out = {};
    if (!ts.isObjectLiteralExpression(node)) {
      fail(node, `${where}: expected an object literal`);
      return out;
    }
    for (const p of node.properties) {
      const key = p.name && ts.isIdentifier(p.name) ? p.name.text : undefined;
      if (!ts.isPropertyAssignment(p) || !key || !allowed.includes(key))
        fail(p, `${where}: option ${p.name ? text(p.name) : text(p)} is not in the ${RULE}`);
      else out[key] = p.initializer;
    }
    return out;
  };

  function column(key, expr) {
    const { base, calls } = unwind(expr);
    if (!ts.isCallExpression(base) || !ts.isIdentifier(base.expression)) {
      fail(expr, `column ${key}: expected a column builder call such as text('${key}')`);
      return;
    }
    const builder = base.expression.text;
    const [nameArg, opts, ...rest] = base.arguments;
    if (!nameArg || rest.length) return fail(base, `column ${key}: ${builder}() takes a name`);
    identName(nameArg, `column ${key}:`);
    const name = text(nameArg);
    const noTypeArgs = () =>
      base.typeArguments && fail(base, `column ${key}: ${builder}<...>() takes no type argument`);
    let kind;
    if (builder === 'text') {
      noTypeArgs();
      if (opts) objectProps(opts, ['enum'], `column ${key}: text()`);
      kind = 'text';
      pgNames.add('text');
    } else if (builder === 'integer') {
      noTypeArgs();
      const mode = opts && objectProps(opts, ['mode'], `column ${key}: integer()`).mode;
      const m = mode && isString(mode) ? mode.text : mode ? text(mode) : 'number';
      if (m === 'boolean') {
        kind = 'boolean';
        edit(base, `boolean(${name})`);
        pgNames.add('boolean');
      } else if (m === 'number') {
        kind = 'integer';
        edit(base, `bigint(${name}, { mode: 'number' })`);
        pgNames.add('bigint');
      } else fail(mode, `column ${key}: integer mode ${m} is not in the ${RULE}`);
    } else if (builder === 'real') {
      noTypeArgs();
      if (opts) fail(opts, `column ${key}: real() takes no options`);
      kind = 'real';
      edit(base, `doublePrecision(${name})`);
      pgNames.add('doublePrecision');
    } else if (builder === 'bool' && helpers.has('bool')) {
      noTypeArgs();
      if (opts) fail(opts, `column ${key}: bool() takes no options`);
      kind = 'boolean';
      edit(base, `boolean(${name})`);
      pgNames.add('boolean');
    } else if (builder === 'json' && helpers.has('json')) {
      if (opts) fail(opts, `column ${key}: json() takes no options`);
      if (base.typeArguments?.length !== 1)
        fail(base, `column ${key}: json<T>() needs its type argument`);
      kind = 'json';
      edit(base.expression, 'jsonText');
      usesJsonText = true;
    } else {
      return fail(base, `column ${key}: builder ${builder}() is not in the ${RULE}`);
    }
    accept(base.expression);

    for (const { name: method, call } of calls) {
      const args = call.arguments;
      const where = `column ${key}: .${method}()`;
      if (method === 'notNull' || method === 'unique') {
        if (args.length) fail(call, `${where} takes no arguments here`);
      } else if (method === 'primaryKey') {
        if (!args.length) continue;
        const o = objectProps(args[0], ['autoIncrement'], where);
        if (kind !== 'integer' || o.autoIncrement?.kind !== ts.SyntaxKind.TrueKeyword)
          fail(call, `${where}: only integer().primaryKey({ autoIncrement: true }) is supported`);
        else
          edit(
            call,
            'primaryKey().generatedByDefaultAsIdentity()',
            call.expression.name.getStart(sf),
          );
      } else if (method === 'default') {
        const [v] = args;
        const ok =
          args.length === 1 &&
          ((kind === 'boolean' &&
            (v.kind === ts.SyntaxKind.TrueKeyword || v.kind === ts.SyntaxKind.FalseKeyword)) ||
            ((kind === 'integer' || kind === 'real') &&
              (ts.isNumericLiteral(v) ||
                (ts.isPrefixUnaryExpression(v) && ts.isNumericLiteral(v.operand)))) ||
            (kind === 'text' && isString(v)) ||
            ((kind === 'text' || kind === 'json') &&
              isSqlTag(v) &&
              ts.isNoSubstitutionTemplateLiteral(v.template) &&
              SQL_TEXT_LITERAL.test(v.template.text)));
        if (!ok)
          fail(
            call,
            `${where}: a ${kind} column takes a constant default (boolean, number, string, or sql\`'text'\` for text and json)`,
          );
      } else if (method === 'references') {
        const [target, options, ...more] = args;
        if (
          !target ||
          more.length ||
          !ts.isArrowFunction(target) ||
          target.parameters.length ||
          !ts.isPropertyAccessExpression(target.body) ||
          !ts.isIdentifier(target.body.expression)
        )
          fail(call, `${where}: expected .references(() => table.column[, { onDelete }])`);
        if (options) {
          const o = objectProps(options, ['onDelete', 'onUpdate'], where);
          for (const v of Object.values(o))
            if (!isString(v) || !FK_ACTIONS.has(v.text))
              fail(v, `${where}: action ${text(v)} is not a foreign-key action`);
        }
      } else if (method === '$type') {
        if (args.length || call.typeArguments?.length !== 1)
          fail(call, `${where}: expected .$type<T>()`);
      } else {
        fail(call, `${where} is not in the ${RULE}`);
      }
    }
  }

  function extra(param, element) {
    const { base, calls } = unwind(element);
    if (!ts.isCallExpression(base) || !ts.isIdentifier(base.expression))
      return fail(element, `table option ${text(element)} is not in the ${RULE}`);
    const fn = base.expression.text;
    const isCol = (a) =>
      ts.isPropertyAccessExpression(a) &&
      ts.isIdentifier(a.expression) &&
      a.expression.text === param;
    if (fn === 'index' || fn === 'uniqueIndex') {
      if (base.arguments.length !== 1) return fail(base, `${fn}() takes a name`);
      identName(base.arguments[0], `${fn}`);
      if (calls[0]?.name !== 'on') fail(base, `${fn}(): expected .on(${param}.column, ...)`);
      for (const { name, call } of calls) {
        if (name === 'on') {
          if (!call.arguments.length || !call.arguments.every(isCol))
            fail(call, `${fn}().on(): every argument must be ${param}.<column>`);
        } else if (name === 'where') {
          const [w] = call.arguments;
          if (call.arguments.length !== 1 || !isSqlTag(w))
            fail(call, `${fn}().where(): expected one sql\`...\` predicate`);
          else {
            const chunks = ts.isNoSubstitutionTemplateLiteral(w.template)
              ? [w.template.text]
              : [w.template.head.text, ...w.template.templateSpans.map((s) => s.literal.text)];
            const spans = ts.isNoSubstitutionTemplateLiteral(w.template)
              ? []
              : w.template.templateSpans.map((s) => s.expression);
            // Plain predicates only: quoting and functions differ between the dialects.
            if (!chunks.every((c) => /^[\s\w=<>!'(),.]*$/.test(c)) || !spans.every(isCol))
              fail(
                call,
                `${fn}().where(): only plain predicates over ${param}.<column> are portable`,
              );
          }
        } else fail(call, `${fn}().${name}() is not in the ${RULE}`);
      }
    } else if (fn === 'primaryKey') {
      if (calls.length || base.arguments.length !== 1)
        return fail(base, `primaryKey(): expected primaryKey({ columns: [...] })`);
      const o = objectProps(base.arguments[0], ['columns'], 'primaryKey()');
      if (!o.columns || !ts.isArrayLiteralExpression(o.columns) || !o.columns.elements.every(isCol))
        fail(base, `primaryKey(): columns must be [${param}.column, ...]`);
    } else return fail(base, `table option ${fn}() is not in the ${RULE}`);
    accept(base.expression);
    pgNames.add(fn);
  }

  function table(call) {
    accept(call.expression);
    edit(call.expression, 'pgTable');
    pgNames.add('pgTable');
    const [nameArg, cols, config, ...rest] = call.arguments;
    if (!nameArg || !cols || rest.length) return fail(call, 'sqliteTable(name, columns[, extras])');
    identName(nameArg, 'table');
    if (!ts.isObjectLiteralExpression(cols)) return fail(cols, 'columns must be an object literal');
    for (const p of cols.properties) {
      if (!ts.isPropertyAssignment(p) || !(ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)))
        fail(p, `column ${text(p)} must be "key: builder(...)"`);
      else column(p.name.text, p.initializer);
    }
    if (!config) return;
    if (
      !ts.isArrowFunction(config) ||
      config.parameters.length !== 1 ||
      !ts.isIdentifier(config.parameters[0].name) ||
      !ts.isArrayLiteralExpression(config.body)
    )
      return fail(config, 'table extras must be (t) => [ ... ]');
    for (const el of config.body.elements) extra(config.parameters[0].name.text, el);
  }

  // Pass 1: imports and helpers (the helpers decide what bool() and json() mean below).
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st)) {
      const from = st.moduleSpecifier.text;
      const named = st.importClause?.namedBindings;
      if (from === SQLITE_CORE) {
        if (coreImport) fail(st, `import ${SQLITE_CORE} once`);
        coreImport = st;
        if (
          st.importClause?.isTypeOnly ||
          st.importClause?.name ||
          !named ||
          !ts.isNamedImports(named)
        )
          fail(st, `import { ... } from '${SQLITE_CORE}' only`);
        else
          for (const el of named.elements)
            if (el.propertyName || el.isTypeOnly || !VOCAB.has(el.name.text))
              fail(el, `${text(el)} from ${SQLITE_CORE} is not in the ${RULE}`);
      } else if (from === 'drizzle-orm') {
        if (
          !named ||
          !ts.isNamedImports(named) ||
          st.importClause.name ||
          !named.elements.every((el) => el.name.text === 'sql' && !el.propertyName)
        )
          fail(st, `only { sql } may be imported from drizzle-orm`);
      } else if (/^(?:drizzle-|better-sqlite3)/.test(from)) {
        fail(st, `import from ${from} is not in the ${RULE}`);
      }
    } else if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        const n = ts.isIdentifier(d.name) ? d.name.text : '';
        if (n in HELPERS) {
          if (
            st.declarationList.declarations.length !== 1 ||
            text(st).replace(/\s+/g, '') !== HELPERS[n]
          )
            fail(st, `the ${n}() helper must stay exactly: ${HELPERS[n]}`);
          else {
            helpers.add(n);
            const next = source.indexOf('\n', st.end);
            edits.push([st.getStart(sf), next < 0 ? st.end : next + 1, '']);
          }
        }
      }
    } else if (!ts.isTypeAliasDeclaration(st) && !ts.isInterfaceDeclaration(st)) {
      fail(st, `top-level ${ts.SyntaxKind[st.kind]} is not in the ${RULE}`);
    }
  }
  if (!coreImport) fail(sf, `no import from ${SQLITE_CORE}`);

  // Pass 2: tables.
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue;
    const decls = st.declarationList.declarations;
    for (const d of decls) {
      const init = d.initializer;
      if (init && ts.isCallExpression(init) && text(init.expression) === 'sqliteTable') {
        if (decls.length !== 1) fail(st, 'one table per const');
        table(init);
      }
    }
  }

  // Pass 3: a builder or helper used anywhere else (a constant, a type, a nested call) is refused.
  const watched = new Set([...VOCAB, ...helpers]);
  const isNamePosition = (id) => {
    const p = id.parent;
    if ((ts.isPropertyAccessExpression(p) || ts.isQualifiedName(p)) && (p.name ?? p.right) === id)
      return true;
    if (ts.isImportSpecifier(p) || ts.isImportClause(p)) return true;
    return 'name' in p && p.name === id && !ts.isShorthandPropertyAssignment(p);
  };
  const visit = (node) => {
    if (
      ts.isIdentifier(node) &&
      watched.has(node.text) &&
      !accepted.has(node) &&
      !isNamePosition(node) &&
      !edits.some(([s, e, r]) => r === '' && node.pos >= s && node.end <= e)
    )
      fail(node, `${node.text} used outside a column or table definition; not in the ${RULE}`);
    ts.forEachChild(node, visit);
  };
  visit(sf);

  if (errors.length) throw new Error(errors.join('\n'));

  const names = [...pgNames].sort();
  const imports = [
    `import {\n${names.map((n) => `  ${n},\n`).join('')}} from 'drizzle-orm/pg-core';`,
    ...(usesJsonText ? ["import { jsonText } from './pg-codecs.js';"] : []),
  ].join('\n');
  edit(coreImport, imports);

  edits.sort((a, b) => b[0] - a[0]);
  let out = source;
  let floor = Number.POSITIVE_INFINITY;
  for (const [s, e, r] of edits) {
    if (e > floor) throw new Error(`gen-pg-schema: overlapping edits at ${label} offset ${s}`);
    out = out.slice(0, s) + r + out.slice(e);
    floor = s;
  }
  const header = [
    `// GENERATED by scripts/gen-pg-schema.mjs from ${label}. Do not edit: edit that file, then run`,
    '// `corepack pnpm db:generate` (it also writes the migrations) or `corepack pnpm schemas:pg`.',
    '// The PostgreSQL twin (ADR-0139): same tables, export names, column keys and names; integer is bigint (number mode),',
    '// bool() is boolean, real is double precision, json() is text with a JSON codec (pg-codecs.ts), seq keys are',
    '// identity BY DEFAULT.',
  ].join('\n');
  return `${header}\n${out}`;
}

const isExported = (st) =>
  ts.canHaveModifiers(st) &&
  Boolean(ts.getModifiers(st)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));

/** A value that is the same on both backends: a literal, or an array or object of such, with or without `as const`. */
function isPlainData(n) {
  if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n))
    return isPlainData(n.expression);
  if (ts.isPrefixUnaryExpression(n))
    return (
      (n.operator === ts.SyntaxKind.MinusToken || n.operator === ts.SyntaxKind.PlusToken) &&
      ts.isNumericLiteral(n.operand)
    );
  if (ts.isArrayLiteralExpression(n)) return n.elements.every(isPlainData);
  if (ts.isObjectLiteralExpression(n))
    return n.properties.every(
      (p) =>
        ts.isPropertyAssignment(p) &&
        (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name) || ts.isNumericLiteral(p.name)) &&
        isPlainData(p.initializer),
    );
  return (
    ts.isStringLiteral(n) ||
    ts.isNoSubstitutionTemplateLiteral(n) ||
    ts.isNumericLiteral(n) ||
    n.kind === ts.SyntaxKind.TrueKeyword ||
    n.kind === ts.SyntaxKind.FalseKeyword ||
    n.kind === ts.SyntaxKind.NullKeyword
  );
}

/** The names the switch declares for itself; a table with one of them would clash with an import. */
const SWITCH_NAMES = ['forBackend', 'pg', 'sqlite'];

/**
 * Returns the text of schema.ts, the backend switch (ADR-0146), for the given schema.sqlite.ts text. Every export is
 * classified: a table, a constant of plain data, or a type. Throws an Error with one `<file>:<line>: <problem>` per export
 * that is none of them. `sqliteModule` and `pgModule` are the specifiers the switch imports the two schemas by.
 */
export function generateSwitch(
  source,
  { label = DEFAULT_IN, sqliteModule = './schema.sqlite.js', pgModule = './schema.pg.js' } = {},
) {
  const sf = ts.createSourceFile(label, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const errors = [];
  const tables = [];
  const constants = [];
  const types = [];
  const fail = (node, msg) =>
    errors.push(`${label}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}: ${msg}`);
  for (const st of sf.statements) {
    if (ts.isExportDeclaration(st) || ts.isExportAssignment(st)) {
      fail(
        st,
        'export { ... }, export * and export default are not in the switch: export each name where it is declared',
      );
    } else if (!isExported(st)) {
    } else if (ts.isTypeAliasDeclaration(st) || ts.isInterfaceDeclaration(st)) {
      types.push(st.name.text);
    } else if (ts.isVariableStatement(st)) {
      if (!(st.declarationList.flags & ts.NodeFlags.Const))
        fail(st, 'an exported let or var cannot be re-exported as it is: use const');
      for (const d of st.declarationList.declarations) {
        const init = d.initializer;
        if (!ts.isIdentifier(d.name) || !init) {
          fail(
            d,
            `export ${d.name.getText(sf)} cannot be classified: one name with a value per declaration`,
          );
        } else if (
          ts.isCallExpression(init) &&
          ts.isIdentifier(init.expression) &&
          init.expression.text === 'sqliteTable'
        ) {
          if (SWITCH_NAMES.includes(d.name.text))
            fail(
              d,
              `table ${d.name.text} would clash with a name of the switch (${SWITCH_NAMES.join(', ')})`,
            );
          tables.push(d.name.text);
        } else if (isPlainData(init)) {
          constants.push(d.name.text);
        } else {
          fail(
            d,
            `export ${d.name.text} is neither a sqliteTable(...) nor plain data (a literal, or an array or object of literals): the switch cannot tell whether it must differ between the backends`,
          );
        }
      }
    } else {
      fail(
        st,
        `export of a ${ts.SyntaxKind[st.kind]} cannot be classified: tables, constants of plain data and types only`,
      );
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
  const list = (names) => names.map((n) => `  ${n},\n`).join('');
  return [
    `// GENERATED by scripts/gen-pg-schema.mjs from ${label}. Do not edit: edit that file, then run`,
    '// `corepack pnpm db:generate` (it also writes the migrations) or `corepack pnpm schemas:pg`.',
    '// The backend switch (ADR-0146): every table is the SQLite object, or its PostgreSQL twin from schema.pg.ts when',
    '// db/backend.ts decided on PostgreSQL at startup. Its static type is the SQLite one either way (ADR-0138), so the same',
    '// Drizzle builder code type-checks against it and runs on both. Constants and types are re-exported as they are. Code',
    '// that needs both schemas (dbtool, the parity tests) imports schema.sqlite.ts and schema.pg.ts by name, never this file.',
    "import { forBackend } from './backend.js';",
    `import * as pg from '${pgModule}';`,
    `import * as sqlite from '${sqliteModule}';`,
    '',
    ...(constants.length ? [`export {\n${list(constants)}} from '${sqliteModule}';`, ''] : []),
    ...(types.length ? [`export type {\n${list(types)}} from '${sqliteModule}';`, ''] : []),
    ...tables.map(
      (t) => `export const ${t}: typeof sqlite.${t} = forBackend(sqlite.${t}, pg.${t});`,
    ),
    '',
  ].join('\n');
}

/** The specifier that imports the file `to` from the file `from` (`./schema.sqlite.js`). */
const specifier = (from, to) => {
  const rel = relative(dirname(from), to).split(sep).join('/').replace(/\.ts$/, '.js');
  return rel.startsWith('.') ? rel : `./${rel}`;
};

/** Both generated files of one source: `[absolute path, fresh text]`, the PostgreSQL twin first. Throws like generate(). */
export function generateFiles(source, { label, input, output, switchOut }) {
  return [
    [output, generate(source, { label })],
    [
      switchOut,
      generateSwitch(source, {
        label,
        sqliteModule: specifier(switchOut, input),
        pgModule: specifier(switchOut, output),
      }),
    ],
  ];
}

/** The same for the repository's own files under `root` (a test passes a copy of them). */
export const generateDefaults = (root = ROOT) =>
  generateFiles(readFileSync(join(root, DEFAULT_IN), 'utf8'), {
    label: DEFAULT_IN,
    input: join(root, DEFAULT_IN),
    output: join(root, DEFAULT_OUT),
    switchOut: join(root, DEFAULT_SWITCH),
  });

function main(argv) {
  const arg = (flag) => {
    const i = argv.indexOf(flag);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : undefined;
  };
  const flags = ['--in', '--out', '--switch'];
  if (flags.some(arg) && !flags.every(arg)) {
    console.error(
      'gen-pg-schema: --in, --out and --switch go together (all three or none), so a run on other files never writes the repository files',
    );
    return 1;
  }
  const [input, output, switchOut] = flags.map((flag, i) =>
    resolve(ROOT, arg(flag) ?? [DEFAULT_IN, DEFAULT_OUT, DEFAULT_SWITCH][i]),
  );
  const label = relative(ROOT, input).split('\\').join('/');
  const show = (pairs) => pairs.map(([path]) => relative(ROOT, path)).join(' and ');
  let files;
  try {
    files = generateFiles(readFileSync(input, 'utf8'), { label, input, output, switchOut });
  } catch (e) {
    console.error(`gen-pg-schema: ${label} cannot be generated:\n${e.message}`);
    return 1;
  }
  if (!argv.includes('--check')) {
    for (const [path, text] of files) writeFileSync(path, text);
    console.log(`gen-pg-schema: wrote ${show(files)}`);
    return 0;
  }
  const stale = files.filter(
    ([path, text]) => (existsSync(path) ? readFileSync(path, 'utf8') : '') !== text,
  );
  if (!stale.length) {
    console.log(`gen-pg-schema: ${show(files)} are up to date`);
    return 0;
  }
  const dir = mkdtempSync(join(tmpdir(), 'seshatlas-pg-schema-'));
  try {
    for (const [path, text] of stale) {
      const fresh = join(dir, 'fresh.ts');
      writeFileSync(fresh, text);
      const d = spawnSync(
        'diff',
        ['-u', '--label', relative(ROOT, path), '--label', 'fresh', path, fresh],
        { encoding: 'utf8' },
      );
      console.error(d.stdout || `(${relative(ROOT, path)} is missing or diff is unavailable)`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.error(
    `gen-pg-schema: ${show(stale)} stale. Fix: corepack pnpm schemas:pg (with a schema change: corepack pnpm db:generate, under the .lock rule).`,
  );
  return 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
