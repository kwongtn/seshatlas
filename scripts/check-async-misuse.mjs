#!/usr/bin/env node
// Async misuse guard (ADR-0141, docs/ideas/m11-postgres.md section 5.4). M11 turns about 560 synchronous database
// calls into calls that return a Promise. `tsc` accepts most of the ways that goes wrong: `writeAudit(db, x);` as a
// statement is a fire-and-forget whose rejection nobody sees, `if (!hasPassphrase(tx))` tests a Promise and is always
// false, `${row}` prints "[object Promise]", `expect(() => f()).not.toThrow()` passes while the promise rejects.
// This guard builds ONE TypeScript Program (with its TypeChecker) from the projects below and fails on those shapes.
//
// "Thenable" is a type with a callable `then`, in the whole type or in any part of a union or intersection, like
// typescript-eslint's isPromiseLike. Drizzle's builders (`db.select().from(t)`) are thenable, so an un-awaited builder
// is caught too. A boolean or equality test uses the stricter "always thenable" (every part of the union), so a
// nullable promise (`Promise<void> | null`) may still be tested for null; a CALL whose result is thenable or nullish
// (`a?.b()`) counts as always thenable there.
//
// Rules (stable ids): R1 floating, R2 condition, R3 coercion, R4 test misuse, R5 async iteration, R6 throw boundary;
// see RULES. Escape: `// async-ok: <reason of at least 8 characters>` on the line above the statement (or above the
// flagged line), or at the end of the flagged line or of the statement. `--report` prints counts per rule and file.
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/** The projects checked: their files (tests included) form one Program. Paths are relative to the repository root. */
export const PROJECTS = ['apps/server/tsconfig.json', 'packages/cli/tsconfig.json'];
const ESCAPE = /\/\/\s*async-ok:(.*)$/;
const MIN_REASON = 8;
const PREDICATES = new Set([
  'filter',
  'find',
  'findIndex',
  'findLast',
  'findLastIndex',
  'some',
  'every',
]);
const COMPARATORS = new Set(['sort', 'toSorted']);
const THROW_MATCHER = /^toThrow/; // toThrow, toThrowError, toThrowErrorMatchingSnapshot, ...InlineSnapshot

export const RULES = {
  R1: {
    name: 'floating',
    why: 'this statement makes a promise and drops it: nothing waits for it and a rejection is never seen',
    fix: 'write `await` in front of it (or `return` it); if fire-and-forget is really meant, write `void` in front and handle errors with `.catch(...)`',
  },
  R2: {
    name: 'condition',
    why: 'a promise is always truthy, so this test never looks at the result',
    fix: 'await the value first: `if (!(await f()))`, `(await f()) ?? x`, or an async loop instead of an array callback',
  },
  R3: {
    name: 'coercion',
    why: 'the promise itself is turned into a string, compared, spread or destructured, not its result',
    fix: 'await the value first: `(await f()) === x`, `const { a } = await f()`, `await f()` inside a template',
  },
  R4: {
    name: 'test-misuse',
    why: 'the assertion looks at a promise (or a function returning one), so it cannot see the result or the rejection',
    fix: 'use `await expect(promise).resolves...` or `await expect(promise).rejects.toThrow(...)`, or `expect(await promise)`',
  },
  R5: {
    name: 'async-iteration',
    why: 'the array method does not wait for the async callback; the promises are dropped (forEach) or never awaited',
    fix: 'use `for (const x of xs) await f(x)`, or `await Promise.all(xs.map(async (x) => ...))`',
  },
  R6: {
    name: 'throw-boundary',
    why: 'the promise leaves the `try` before it settles, so the catch never sees its rejection and the finally runs too early',
    fix: 'write `await` in front of it (also `return await` inside a try)',
  },
};

/** One Program for all projects. shortcut: it uses the first project's compiler options; build one per project if they ever disagree (today they share tsconfig.base.json, cli's lib is a subset). */
export function buildProgram(root, projects = PROJECTS) {
  const names = new Set();
  const dirs = [];
  let options;
  const host = {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => {
      throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    },
  };
  for (const p of projects) {
    const file = resolve(root, p);
    const parsed = ts.getParsedCommandLineOfConfigFile(file, {}, host);
    if (!parsed || parsed.errors.length)
      throw new Error(
        `${p}: ${(parsed?.errors ?? []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' ')).join('; ')}`,
      );
    options ??= parsed.options;
    for (const f of parsed.fileNames) names.add(f);
    dirs.push(`${dirname(file).split('\\').join('/')}/`);
  }
  return { program: ts.createProgram({ rootNames: [...names].sort(), options }), dirs };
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
/** The parent, seen through parentheses and type assertions, and the child on that side. */
const up = (node) => {
  let n = node;
  while (
    n.parent &&
    (ts.isParenthesizedExpression(n.parent) ||
      ts.isAsExpression(n.parent) ||
      ts.isNonNullExpression(n.parent) ||
      ts.isSatisfiesExpression(n.parent))
  )
    n = n.parent;
  return { child: n, parent: n.parent };
};
const methodName = (call) => {
  const c = strip(call.expression);
  return ts.isPropertyAccessExpression(c) ? c.name.text : undefined;
};
const isLogical = (k) =>
  k === ts.SyntaxKind.AmpersandAmpersandToken ||
  k === ts.SyntaxKind.BarBarToken ||
  k === ts.SyntaxKind.QuestionQuestionToken;
const isAssignment = (k) => k >= ts.SyntaxKind.FirstAssignment && k <= ts.SyntaxKind.LastAssignment;
const isFunctionBoundary = (n) => ts.isFunctionLike(n) || ts.isClassLike(n) || ts.isSourceFile(n);

function makeTypes(checker) {
  const parts = (t) => (t.isUnion() ? t.types : [t]);
  const thenable = (t, at) => {
    if (t.isIntersection()) return t.types.some((x) => thenable(x, at));
    const then = checker.getApparentType(t).getProperty('then');
    if (!then) return false;
    return parts(checker.getTypeOfSymbolAtLocation(then, at)).some(
      (x) => x.getCallSignatures().length > 0,
    );
  };
  const nullish = (t) =>
    (t.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.Void)) !== 0;
  /** Some part of the type is thenable (`Promise<T> | undefined` counts). */
  const may = (node) => parts(checker.getTypeAtLocation(node)).some((t) => thenable(t, node));
  /** Every part is thenable; for a call, every part that is not null or undefined (`a?.b()`). */
  const always = (node) => {
    const e = strip(node);
    const ps = parts(checker.getTypeAtLocation(e));
    const rest =
      ts.isCallExpression(e) && ts.isOptionalChain(e) ? ps.filter((t) => !nullish(t)) : ps;
    return rest.length > 0 && rest.every((t) => thenable(t, e));
  };
  /** A function (or anything callable) one of whose signatures returns a thenable. */
  const returns = (node, test) => {
    const sigs = checker.getTypeAtLocation(node).getCallSignatures();
    return sigs.some((s) => {
      const r = s.getReturnType();
      return test === 'always'
        ? parts(r).every((t) => thenable(t, node))
        : parts(r).some((t) => thenable(t, node));
    });
  };
  return { may, always, returns };
}

/** The node whose promise an expression statement drops, or undefined (awaited, voided, assigned, handled). */
function droppedBy(expr, types) {
  const e = strip(expr);
  if (ts.isVoidExpression(e) || ts.isAwaitExpression(e) || ts.isYieldExpression(e)) return;
  if (ts.isBinaryExpression(e)) {
    const k = e.operatorToken.kind;
    if (k === ts.SyntaxKind.CommaToken)
      return droppedBy(e.left, types) ?? droppedBy(e.right, types);
    if (isAssignment(k)) return;
    if (isLogical(k)) return droppedBy(e.right, types); // the left side is R2's business
  }
  if (ts.isConditionalExpression(e))
    return droppedBy(e.whenTrue, types) ?? droppedBy(e.whenFalse, types);
  if (ts.isCallExpression(e)) {
    const name = methodName(e);
    if (name === 'catch' && e.arguments.length >= 1) return;
    if (name === 'then' && e.arguments.length >= 2) return;
    if (name === 'finally') return droppedBy(strip(e.expression).expression, types) ? e : undefined;
  }
  return types.may(e) ? e : undefined;
}

/** Inside the `try` block of a try statement, in the same function. */
function inTryBlock(node) {
  for (let n = node; n.parent && !isFunctionBoundary(n); n = n.parent)
    if (ts.isTryStatement(n.parent) && n.parent.tryBlock === n) return true;
  return false;
}

/** True when the expression's value is used as a boolean test (R2). */
function isTest(node) {
  const { child, parent: p } = up(node);
  if (!p) return false;
  if (
    (ts.isIfStatement(p) || ts.isWhileStatement(p) || ts.isDoStatement(p)) &&
    p.expression === child
  )
    return true;
  if (ts.isForStatement(p) && p.condition === child) return true;
  if (ts.isConditionalExpression(p) && p.condition === child) return true;
  if (ts.isPrefixUnaryExpression(p) && p.operator === ts.SyntaxKind.ExclamationToken) return true;
  if (ts.isBinaryExpression(p) && isLogical(p.operatorToken.kind)) {
    if (p.left === child) return true;
    // `if (a && p)`: the right side is tested too when the whole expression is
    return p.operatorToken.kind !== ts.SyntaxKind.QuestionQuestionToken && isTest(p);
  }
  return (
    ts.isCallExpression(p) &&
    ts.isIdentifier(p.expression) &&
    p.expression.text === 'Boolean' &&
    p.arguments[0] === child
  );
}

/** The statement a node belongs to (the escape comment goes above it). */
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

/** Visit one file; push { rule, node } for every finding. */
function visitFile(sf, types, out) {
  const add = (rule, node) => out.push({ rule, node });
  const visit = (node) => {
    if (ts.isExpressionStatement(node)) {
      const d = droppedBy(node.expression, types);
      if (d) add(inTryBlock(node) ? 'R6' : 'R1', d);
    } else if (ts.isReturnStatement(node) && node.expression && inTryBlock(node)) {
      const d = droppedBy(node.expression, types);
      if (d) add('R6', d);
    } else if (
      ts.isExpression(node) &&
      !ts.isParenthesizedExpression(node) &&
      !(ts.isBinaryExpression(node) && isLogical(node.operatorToken.kind)) && // its operands are checked
      isTest(node) &&
      types.always(node)
    ) {
      add('R2', node);
    }

    if (ts.isTemplateSpan(node) && !ts.isTaggedTemplateExpression(node.parent.parent)) {
      // a tagged template (Drizzle `sql`) may take a builder on purpose: it embeds a subquery
      if (types.may(node.expression)) add('R3', node.expression);
    } else if (ts.isBinaryExpression(node)) {
      const k = node.operatorToken.kind;
      if (k === ts.SyntaxKind.PlusToken || k === ts.SyntaxKind.PlusEqualsToken) {
        for (const side of [node.left, node.right]) if (types.may(side)) add('R3', side);
      } else if (
        k === ts.SyntaxKind.EqualsEqualsEqualsToken ||
        k === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
        k === ts.SyntaxKind.EqualsEqualsToken ||
        k === ts.SyntaxKind.ExclamationEqualsToken
      ) {
        // comparing two promises is an identity test (a lock's tail): only a promise against a plain value is flagged
        const [l, r] = [node.left, node.right];
        if (types.always(l) && !types.may(r)) add('R3', l);
        else if (types.always(r) && !types.may(l)) add('R3', r);
      } else if (
        k === ts.SyntaxKind.EqualsToken &&
        (ts.isObjectLiteralExpression(node.left) || ts.isArrayLiteralExpression(node.left)) &&
        types.may(node.right)
      ) {
        add('R3', node.right);
      }
    } else if (ts.isSpreadElement(node) || ts.isSpreadAssignment(node)) {
      if (types.may(node.expression)) add('R3', node.expression);
    } else if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      (ts.isObjectBindingPattern(node.name) || ts.isArrayBindingPattern(node.name)) &&
      !(ts.isForOfStatement(node.parent.parent) || ts.isForInStatement(node.parent.parent)) &&
      types.may(node.initializer)
    ) {
      add('R3', node.initializer);
    } else if (ts.isCallExpression(node)) {
      visitCall(node, types, add);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

function visitCall(node, types, add) {
  const callee = strip(node.expression);
  const name = methodName(node);
  const [arg] = node.arguments;
  // R3: JSON.stringify(promise) is "{}"
  if (
    ts.isPropertyAccessExpression(callee) &&
    ts.isIdentifier(callee.expression) &&
    callee.expression.text === 'JSON' &&
    name === 'stringify' &&
    arg &&
    types.may(arg)
  )
    add('R3', arg);
  // R2: a predicate or comparator that returns a promise
  if (arg && (PREDICATES.has(name) || COMPARATORS.has(name)) && types.returns(arg, 'always'))
    add('R2', arg);
  // R5: forEach never waits; map/flatMap make promises that must be collected
  if (arg && name === 'forEach' && types.returns(arg, 'may')) add('R5', arg);
  if (arg && (name === 'map' || name === 'flatMap') && types.returns(arg, 'may')) {
    const { parent } = up(node);
    if (parent && (ts.isExpressionStatement(parent) || ts.isAwaitExpression(parent)))
      add('R5', node);
  }
  // R4: expect(promise) without .resolves/.rejects; expect(() => promise).toThrow()
  const isExpect =
    (ts.isIdentifier(callee) && callee.text === 'expect') ||
    (ts.isPropertyAccessExpression(callee) &&
      ts.isIdentifier(callee.expression) &&
      callee.expression.text === 'expect' &&
      callee.name.text === 'soft');
  if (isExpect && arg) {
    let matcher;
    for (let n = up(node); n.parent && ts.isPropertyAccessExpression(n.parent); n = up(n.parent)) {
      matcher = n.parent.name.text; // the first name after expect(...), `.not` skipped
      if (matcher !== 'not') break;
    }
    if (matcher !== 'resolves' && matcher !== 'rejects' && matcher !== 'toBeInstanceOf') {
      if (types.may(arg)) add('R4', arg);
      else if (matcher && THROW_MATCHER.test(matcher) && types.returns(arg, 'may')) add('R4', arg);
    }
  }
}

/** The `// async-ok: reason` that covers a finding: { line, reason } or undefined. */
function escapeOf(sf, lines, node) {
  const lineOf = (pos) => sf.getLineAndCharacterOfPosition(pos).line;
  const stmt = statementOf(node);
  const at = lineOf(node.getStart(sf));
  const starts = [...new Set([lineOf(stmt.getStart(sf)), at])];
  for (const s of starts)
    for (let i = s - 1; i >= 0 && /^\s*\/\//.test(lines[i]); i--) {
      const m = ESCAPE.exec(lines[i]);
      if (!m) continue;
      // a reason may continue on the plain comment lines below it
      const tail = [];
      for (let j = i + 1; j < s && !ESCAPE.test(lines[j]); j++)
        tail.push(lines[j].replace(/^\s*\/\/\s*/, ''));
      return { line: i, reason: [m[1], ...tail].join(' ').trim() };
    }
  for (const i of new Set([at, lineOf(stmt.getEnd())])) {
    const m = ESCAPE.exec(lines[i]);
    if (m && /\S\s*\/\/\s*async-ok:/.test(lines[i])) return { line: i, reason: m[1].trim() };
  }
  return undefined;
}

/**
 * Check the projects under `root`. Returns { files, findings, escapes, unused } where a finding is
 * { file, line, col, rule, name, source, short } and `escapes` counts the `// async-ok:` comments in use.
 */
export function scan({ root, projects = PROJECTS }) {
  const { program, dirs } = buildProgram(root, projects);
  const types = makeTypes(program.getTypeChecker());
  const findings = [];
  const used = new Set();
  const attached = new Set(); // escapes next to a finding, also those with a too-short reason
  const unused = [];
  let files = 0;
  for (const sf of program.getSourceFiles()) {
    const name = sf.fileName;
    if (
      sf.isDeclarationFile ||
      /\/(?:node_modules|dist)\//.test(name) ||
      !dirs.some((d) => name.startsWith(d))
    )
      continue;
    files++;
    const file = relative(root, name).split('\\').join('/');
    const lines = sf.text.split('\n');
    const found = [];
    visitFile(sf, types, found);
    const seen = new Set();
    for (const { rule, node } of found) {
      const pos = node.getStart(sf);
      if (seen.has(`${rule}:${pos}`)) continue;
      seen.add(`${rule}:${pos}`);
      const { line, character } = sf.getLineAndCharacterOfPosition(pos);
      const esc = escapeOf(sf, lines, node);
      if (esc) attached.add(`${file}:${esc.line}`);
      if (esc && esc.reason.length >= MIN_REASON) {
        used.add(`${file}:${esc.line}`);
        continue;
      }
      findings.push({
        file,
        line: line + 1,
        col: character + 1,
        rule,
        name: RULES[rule].name,
        source: lines[line].trim(),
        short: Boolean(esc),
      });
    }
    lines.forEach((l, i) => {
      if (ESCAPE.test(l) && !attached.has(`${file}:${i}`)) unused.push(`${file}:${i + 1}`);
    });
  }
  const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0); // code-unit order: the same on every machine and locale
  findings.sort(
    (a, b) => cmp(a.file, b.file) || a.line - b.line || a.col - b.col || cmp(a.rule, b.rule),
  );
  return { files, findings, escapes: used.size, unused };
}

export function format(f) {
  const r = RULES[f.rule];
  const head = `${f.file}:${f.line}:${f.col} ${f.rule} ${f.name}`;
  if (f.short)
    return `${head}\n    ${f.source}\n  the \`// async-ok:\` reason must be at least ${MIN_REASON} characters`;
  return `${head}\n    ${f.source}\n  why: ${r.why}.\n  fix: ${r.fix}.`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = performance.now();
  const r = scan({ root: process.cwd() });
  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  if (process.argv.includes('--report')) {
    const counts = new Map();
    for (const f of r.findings) {
      const k = `${f.rule} ${f.name}\t${f.file}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    for (const [k, n] of [...counts].sort()) console.log(`${n}\t${k}`);
    for (const id of Object.keys(RULES))
      console.log(`${id} ${RULES[id].name}: ${r.findings.filter((f) => f.rule === id).length}`);
    console.log(`${r.files} files, ${r.escapes} escapes in use, ${secs} s`);
    process.exit(0);
  }
  for (const u of r.unused)
    console.log(`note: ${u}: this \`// async-ok:\` covers no finding; delete it.`);
  if (r.findings.length) {
    console.error(
      `async misuse guard failed (ADR-0141): ${r.findings.length} finding(s)\n${r.findings.map(format).join('\n')}\n` +
        `A deliberate exception gets \`// async-ok: <why, at least ${MIN_REASON} characters>\` on the line above the statement.`,
    );
    process.exit(1);
  }
  console.log(
    `async misuse guard ok: ${r.files} files, ${r.escapes} escape(s) (\`// async-ok:\`) in use, ${secs} s`,
  );
}
