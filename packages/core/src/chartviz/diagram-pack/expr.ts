// The expression grammar of a diagram pack (docs/CHART-DIAGRAM-PACKS.md "Expressions"): every value is a literal, a pointer or ONE call of
// a named, total, pure function of the v1 library. `compileExpr` reads the YAML form, checks it (depth, pointers against `reads`, the
// typing rule payload/computed) and returns a closed `Expr`; `evalExpr` runs it over a payload. No loops, no assignment, no user
// functions, no string building, no regex. Browser-safe: this file imports types and the hostile-key test only.
import { hasForbiddenKey } from '../../methods/iching-data.js';
import {
  type Cls,
  DIAGRAM_LIMITS,
  DiagramError,
  type Expr,
  FMT_MODES,
  type FnName,
  FUNCTIONS,
  type Seg,
  type Tpl,
  type Value,
} from './types.js';

// ---- small shared checks ------------------------------------------------------------------------------------------------------

const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
/** One pointer segment, or a payload key used as one. */
export const SEGMENT = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/;
const VAR_NAME = /^[a-z][a-z0-9_]{0,19}$/;
const NAMESPACE = /^[a-z][a-z0-9_-]{0,31}$/;
/** Control characters, bidi controls, line separators, BOM and noncharacters (as the serializer refuses them). */
export function hasBadChar(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x20 || (c >= 0x7f && c <= 0x9f)) return true;
    if (c === 0x61c || c === 0x200e || c === 0x200f || c === 0x2028 || c === 0x2029) return true;
    if ((c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069)) return true;
    if (c === 0xfeff || c === 0xfffe || c === 0xffff) return true;
  }
  return false;
}
/** A run of 8 or more digits with up to two separators between them is a phone number to the redactor (SPEC 10.5): a text may not hold one. */
const PHONE = /(?<![A-Za-z0-9+(])[+(]?\d(?:[ .\-()]{0,2}\d){7,14}(?![A-Za-z0-9])/gu;
const NOT_A_PHONE = [
  /^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/,
  /^\d{1,2}[-./]\d{1,2}[-./]\d{2,4}$/,
  /^\d{4}-\d{4}$/,
  /^\d+\.\d+$/,
];
/** The scheme of an address: no string of a template or of the art may be one (credits `source` is the only address, and it is text). */
const SCHEME = /^\s*(?:[a-z][a-z0-9+.-]*:\/\/|(?:data|javascript|file|blob|vbscript):)/i;

export const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const looksLikePhone = (s: string): boolean =>
  [...s.matchAll(PHONE)].some((m) => !NOT_A_PHONE.some((re) => re.test(m[0])));

/** Null when the text is acceptable in a picture, else the reason (never the text). */
export function textProblem(s: string): string | null {
  if (s.length > DIAGRAM_LIMITS.textLength)
    return `longer than ${DIAGRAM_LIMITS.textLength} characters`;
  if (hasBadChar(s)) return 'a control or bidirectional character';
  if (looksLikePhone(s))
    return 'a run of 8 or more digits (the redactor would turn it into [phone])';
  return null;
}

// ---- compile ------------------------------------------------------------------------------------------------------------------

export type Var = { cls: Cls };
export interface Scope {
  /** What `{var: name}` may name: the loop variables, the options and `density`. */
  vars: ReadonlyMap<string, Var>;
  /** Loop variables only: the ones a pointer may interpolate. */
  loops: ReadonlySet<string>;
  /** The pointer patterns the pack declares. */
  reads: readonly (readonly string[])[];
  /** Report one problem; the caller adds where. */
  problem: (message: string) => void;
  /** Counts expression nodes of the whole pack. */
  count: { n: number };
}

const lit = (v: Value): Expr => ({ k: 'lit', v, cls: 'lit' });
const rank: Record<Cls, number> = { lit: 0, payload: 1, computed: 2 };
const join = (...c: Cls[]): Cls => c.reduce((a, b) => (rank[b] > rank[a] ? b : a), 'lit');

const ARITY: Readonly<Record<FnName, readonly [number, number]>> = {
  ptr: [1, 1],
  lit: [1, 1],
  add: [2, 2],
  sub: [2, 2],
  mul: [2, 2],
  div: [2, 2],
  mod: [2, 2],
  min: [2, 8],
  max: [2, 8],
  round: [1, 2],
  index: [2, 2],
  len: [1, 1],
  lookup: [2, 2],
  eq: [2, 2],
  in: [2, 2],
  not: [1, 1],
  and: [2, 8],
  or: [2, 8],
  if: [3, 3],
  fmt: [2, 2],
  label: [2, 2],
  polar: [4, 4],
  scale: [5, 5],
};
const ARITHMETIC = new Set<FnName>([
  'add',
  'sub',
  'mul',
  'div',
  'mod',
  'min',
  'max',
  'round',
  'polar',
  'scale',
]);
/** Which arguments of a function may never be computed: the ones that make a condition, a key, a label or a text. */
const NO_COMPUTED: Readonly<Partial<Record<FnName, 'all' | readonly number[]>>> = {
  eq: 'all',
  in: 'all',
  not: 'all',
  and: 'all',
  or: 'all',
  fmt: [0],
  label: [1],
  lookup: [1],
  if: [0],
};

const isFn = (n: unknown): n is FnName => typeof n === 'string' && Object.hasOwn(ARITY, n);
// A static guard on the table of FUNCTIONS: the library is exactly the list of the doc.
void FUNCTIONS;

const scalar = (v: unknown): v is number | string | boolean | null =>
  v === null || typeof v === 'boolean' || typeof v === 'string' || typeof v === 'number';

/** Pointer segments from the written form, or the reason. */
function pointerSegs(s: string, scope: Scope): Seg[] | string {
  if (!s.startsWith('/')) return 'a pointer starts with /';
  const parts = s.slice(1).split('/');
  if (parts.length > DIAGRAM_LIMITS.pointerDepth)
    return `a pointer has at most ${DIAGRAM_LIMITS.pointerDepth} segments`;
  const segs: Seg[] = [];
  for (const p of parts) {
    const hole = /^\{([a-z][a-z0-9_]{0,19})\}$/.exec(p);
    if (hole) {
      const name = hole[1] as string;
      if (!scope.loops.has(name)) return `\`{${name}}\` is not a loop variable in scope`;
      segs.push({ v: name });
    } else if (SEGMENT.test(p) && !RESERVED.has(p)) segs.push(p);
    else return 'a pointer segment is a plain key or a `{loop variable}`';
  }
  return segs;
}

/** True when some `reads` pattern is a prefix of the pointer (a `{v}` hole counts as `*`): a pointer reads only what `reads` lists. */
export function covered(segs: readonly Seg[], reads: readonly (readonly string[])[]): boolean {
  const flat = segs.map((s) => (typeof s === 'string' ? s : '*'));
  return reads.some(
    (r) => r.length <= flat.length && r.every((p, i) => p === '*' || p === flat[i]),
  );
}

/** A key or term template: text with `{loop var}` holes. */
export function compileTpl(
  raw: string,
  scope: Scope,
  what: string,
  charset: RegExp,
): { tpl: Tpl; vars: Set<string> } | undefined {
  const tpl: Tpl = [];
  const vars = new Set<string>();
  if (raw.length > 120) {
    scope.problem(`${what}: longer than 120 characters`);
    return undefined;
  }
  for (const part of raw.split(/(\{[a-z][a-z0-9_]{0,19}\})/)) {
    if (part === '') continue;
    const hole = /^\{([a-z][a-z0-9_]{0,19})\}$/.exec(part);
    if (hole) {
      const name = hole[1] as string;
      if (!scope.loops.has(name)) {
        scope.problem(`${what}: \`{${name}}\` is not a loop variable in scope`);
        return undefined;
      }
      vars.add(name);
      tpl.push({ v: name });
    } else {
      if (!charset.test(part)) {
        scope.problem(`${what}: a character outside the allowed set`);
        return undefined;
      }
      tpl.push(part);
    }
  }
  return { tpl, vars };
}

type Ctx = { scope: Scope };

function compileFn(name: FnName, rawArgs: unknown[], ctx: Ctx, depth: number): Expr {
  const { scope } = ctx;
  const [lo, hi] = ARITY[name];
  if (rawArgs.length < lo || rawArgs.length > hi) {
    scope.problem(`\`${name}\` takes ${lo === hi ? lo : `${lo} to ${hi}`} arguments`);
    return lit(null);
  }
  if (name === 'lit') {
    const v = rawArgs[0];
    if (hasForbiddenKey(v)) {
      scope.problem('`lit` holds a reserved key (__proto__, constructor or prototype)');
      return lit(null);
    }
    const bad = literalProblem(v, 0, { n: 0 });
    if (bad) {
      scope.problem(`\`lit\`: ${bad}`);
      return lit(null);
    }
    return lit(v as Value);
  }
  const args = rawArgs.map((a, i) => {
    // `fmt`'s mode and `label`'s namespace are written words, not expressions.
    if ((name === 'fmt' && i === 1) || (name === 'label' && i === 0)) return lit(a as Value);
    return compileExpr(a, scope, depth + 1);
  });
  if (name === 'fmt') {
    const mode = rawArgs[1];
    if (typeof mode !== 'string' || !(FMT_MODES as readonly string[]).includes(mode))
      scope.problem(`\`fmt\` mode is one of ${FMT_MODES.join(', ')}`);
  }
  if (name === 'label') {
    const ns = rawArgs[0];
    if (typeof ns !== 'string' || !NAMESPACE.test(ns))
      scope.problem('`label` names a namespace: lower-case letters, digits, `_` and `-`');
    else if (!covered(['labels', ns, '*'], scope.reads))
      scope.problem(`\`label\`: \`reads\` must cover /labels/${ns}`);
  }
  const guarded = NO_COMPUTED[name];
  if (
    guarded &&
    args.some((a, i) => a.cls === 'computed' && (guarded === 'all' || guarded.includes(i)))
  )
    scope.problem(
      `\`${name}\`: a computed value (arithmetic, polar, scale) may not reach a condition, a key, a label or a text`,
    );
  let cls: Cls;
  if (ARITHMETIC.has(name)) cls = args.every((a) => a.cls === 'lit') ? 'lit' : 'computed';
  // A label is the payload's own name even when its key is written in the template.
  else if (name === 'label') cls = join('payload', ...args.map((a) => a.cls));
  else cls = join(...args.map((a) => a.cls));
  return { k: 'fn', fn: name, args, cls };
}

export function literalProblem(v: unknown, depth: number, seen: { n: number }): string | null {
  if (++seen.n > 2000) return 'a literal is too large (2000 values at most)';
  if (depth > 4) return 'a literal is nested too deeply (4 levels at most)';
  if (typeof v === 'number')
    return Number.isFinite(v) && Math.abs(v) <= 1e5 ? null : 'a number is out of range';
  if (typeof v === 'string')
    return SCHEME.test(v)
      ? 'a string is an address (the template has no field that takes one)'
      : v.length > DIAGRAM_LIMITS.textLength
        ? 'a string is too long'
        : null;
  if (v === null || typeof v === 'boolean') return null;
  if (Array.isArray(v)) {
    for (const x of v) {
      const p = literalProblem(x, depth + 1, seen);
      if (p) return p;
    }
    return null;
  }
  if (isObj(v)) {
    for (const k of Object.keys(v)) {
      if (!SEGMENT.test(k)) return 'a literal table key is a plain key';
      const p = literalProblem(v[k], depth + 1, seen);
      if (p) return p;
    }
    return null;
  }
  return 'a literal is a number, a string, a boolean, null, a list or a table';
}

/** The expression written in a template. On a problem it reports through `scope.problem` and returns a harmless `null` literal. */
export function compileExpr(raw: unknown, scope: Scope, depth = 1): Expr {
  if (++scope.count.n > DIAGRAM_LIMITS.exprNodes) {
    if (scope.count.n === DIAGRAM_LIMITS.exprNodes + 1)
      scope.problem(`more than ${DIAGRAM_LIMITS.exprNodes} expression nodes in the pack`);
    return lit(null);
  }
  if (
    typeof raw === 'number' ||
    typeof raw === 'string' ||
    typeof raw === 'boolean' ||
    raw === null
  ) {
    const bad = literalProblem(raw, 0, { n: 0 });
    if (bad) {
      scope.problem(bad);
      return lit(null);
    }
    return lit(raw);
  }
  if (Array.isArray(raw)) {
    if (raw.length > DIAGRAM_LIMITS.forIterations || !raw.every(scalar)) {
      scope.problem(
        `a list is at most ${DIAGRAM_LIMITS.forIterations} numbers, strings, booleans or null (a table goes through \`lit\`)`,
      );
      return lit(null);
    }
    const bad = literalProblem(raw, 0, { n: 0 });
    if (bad) {
      scope.problem(bad);
      return lit(null);
    }
    return lit(raw as Value);
  }
  if (!isObj(raw)) {
    scope.problem('an expression is a literal, a list, {ptr}, {var} or {fn, args}');
    return lit(null);
  }
  const keys = Object.keys(raw);
  if (keys.length === 1 && keys[0] === 'ptr') {
    if (typeof raw.ptr !== 'string') {
      scope.problem('`ptr` is a pointer string such as /kua/number');
      return lit(null);
    }
    const segs = pointerSegs(raw.ptr, scope);
    if (typeof segs === 'string') {
      scope.problem(`\`ptr\`: ${segs}`);
      return lit(null);
    }
    if (!covered(segs, scope.reads)) {
      scope.problem('`ptr` reads a pointer that `reads` does not list');
      return lit(null);
    }
    return { k: 'ptr', segs, cls: 'payload' };
  }
  if (keys.length === 1 && keys[0] === 'var') {
    const name = raw.var;
    const v = typeof name === 'string' ? scope.vars.get(name) : undefined;
    if (typeof name !== 'string' || !VAR_NAME.test(name) || !v) {
      scope.problem('`var` names a loop variable, an option or `density` that is in scope');
      return lit(null);
    }
    return { k: 'var', name, cls: v.cls };
  }
  if (keys.length === 2 && keys.includes('fn') && keys.includes('args')) {
    if (!isFn(raw.fn) || !Array.isArray(raw.args)) {
      scope.problem(`\`fn\` is one of ${FUNCTIONS.join(' ')}; \`args\` is a list`);
      return lit(null);
    }
    // `ptr` is a name of the library and is written as its own form: {fn: ptr, args: [p]} means {ptr: p}.
    if (raw.fn === 'ptr') {
      if (raw.args.length !== 1) {
        scope.problem('`ptr` takes 1 argument: a pointer string such as /kua/number');
        return lit(null);
      }
      return compileExpr({ ptr: raw.args[0] }, scope, depth);
    }
    // The depth is the nesting of CALLS (a literal or a pointer at the bottom is not a level).
    if (depth > DIAGRAM_LIMITS.exprDepth) {
      scope.problem(`an expression is nested deeper than ${DIAGRAM_LIMITS.exprDepth} calls`);
      return lit(null);
    }
    return compileFn(raw.fn, raw.args, { scope }, depth);
  }
  scope.problem(
    `an expression table has \`ptr\`, \`var\`, or \`fn\` with \`args\`; found ${keys.slice(0, 4).join(', ') || 'nothing'}`,
  );
  return lit(null);
}

/** A point: `[x, y]` (two expressions) or an expression that gives one (`polar`). */
export function compilePoint(raw: unknown, scope: Scope): Expr {
  if (Array.isArray(raw)) {
    if (raw.length !== 2) {
      scope.problem('a point is [x, y]');
      return lit(null);
    }
    const a = compileExpr(raw[0], scope);
    const b = compileExpr(raw[1], scope);
    return { k: 'pair', a, b, cls: join(a.cls, b.cls) };
  }
  return compileExpr(raw, scope);
}

// ---- evaluate -----------------------------------------------------------------------------------------------------------------

export interface Env {
  payload: unknown;
  /** Loop variables, options and `density`. */
  vars: Map<string, Value>;
  language: string;
  evals: { n: number };
}

const round2 = (x: number): number => Math.round(x * 100) / 100 + 0;
const MAX = 1e5;

function number(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v))
    throw new DiagramError('bad_type', `${what} is not a finite number`);
  return v;
}
function finite(x: number, what: string): number {
  if (!Number.isFinite(x) || Math.abs(x) > MAX)
    throw new DiagramError('bad_number', `${what} is not finite or is beyond 100000`);
  return x + 0;
}
function bool(v: unknown, what: string): boolean {
  if (typeof v !== 'boolean') throw new DiagramError('bad_type', `${what} is not true or false`);
  return v;
}
const isScalar = (v: unknown): v is number | string | boolean | null => scalar(v);

/** A key read from data (a label key, a lookup key): a plain key, never a reserved one. */
function keyOf(v: unknown, what: string): string {
  const s = typeof v === 'number' && Number.isInteger(v) && v >= 0 ? String(v) : v;
  if (typeof s !== 'string' || !SEGMENT.test(s) || RESERVED.has(s))
    throw new DiagramError('bad_pointer', `${what} is not a plain key`);
  return s;
}

/** The value at a pointer: own properties only; an array by canonical index; anything missing is `null`. */
export function readPointer(root: unknown, segs: readonly string[]): Value {
  let cur: unknown = root;
  for (const s of segs) {
    if (Array.isArray(cur)) {
      if (!/^(?:0|[1-9][0-9]{0,5})$/.test(s)) return null;
      const i = Number(s);
      if (i >= cur.length) return null;
      cur = cur[i];
    } else if (typeof cur === 'object' && cur !== null) {
      if (RESERVED.has(s) || !Object.hasOwn(cur, s)) return null;
      cur = (cur as Record<string, unknown>)[s];
    } else return null;
  }
  return (cur === undefined ? null : cur) as Value;
}

/** The text of a payload name in a language: a string, a table of locales, or `{ name: ... }` (Mesoamerican). */
export function nameText(entry: unknown, language: string, nested = false): string | null {
  if (typeof entry === 'string') return entry;
  if (!isObj(entry)) return null;
  if (!nested && Object.hasOwn(entry, 'name')) return nameText(entry.name, language, true);
  const own = (k: string) =>
    Object.hasOwn(entry, k) && typeof entry[k] === 'string' ? (entry[k] as string) : undefined;
  const zh = own('zh-CN') ?? own('zh');
  const first = Object.values(entry).find((x): x is string => typeof x === 'string');
  return (
    own(language) ?? (language.startsWith('zh') ? zh : undefined) ?? own('en') ?? first ?? null
  );
}

const fmtNumber = (n: number, mode: string): string => {
  const s = mode === 'int' ? String(Math.round(n) + 0) : n.toFixed(mode === 'fixed1' ? 1 : 2);
  return s.replace(/^-(0(?:\.0+)?)$/, '$1');
};

export function evalExpr(e: Expr, env: Env): Value {
  // A literal and a variable cost nothing to read: the budget counts pointers, calls and pairs (the work a template can multiply).
  if (e.k !== 'lit' && e.k !== 'var' && ++env.evals.n > DIAGRAM_LIMITS.evaluations)
    throw new DiagramError('budget', `more than ${DIAGRAM_LIMITS.evaluations} evaluations`);
  switch (e.k) {
    case 'lit':
      return e.v;
    case 'ptr':
      return readPointer(
        env.payload,
        e.segs.map((s) => (typeof s === 'string' ? s : String(env.vars.get(s.v)))),
      );
    case 'var': {
      const v = env.vars.get(e.name);
      return v === undefined ? null : v;
    }
    case 'pair':
      return [
        finite(number(evalExpr(e.a, env), 'a coordinate'), 'a coordinate'),
        finite(number(evalExpr(e.b, env), 'a coordinate'), 'a coordinate'),
      ];
    case 'fn':
      return evalFn(e.fn, e.args, env);
  }
}

function evalFn(fn: FnName, args: readonly Expr[], env: Env): Value {
  const ev = (i: number): Value => evalExpr(args[i] as Expr, env);
  const nums = (): number[] => args.map((_, i) => number(ev(i), `an argument of ${fn}`));
  switch (fn) {
    case 'ptr': // compiled to the {k: 'ptr'} form; never reaches here
      throw new DiagramError('bad_type', 'ptr is compiled away');
    case 'lit':
      return ev(0);
    case 'add': {
      const [a, b] = nums() as [number, number];
      return finite(a + b, 'add');
    }
    case 'sub': {
      const [a, b] = nums() as [number, number];
      return finite(a - b, 'sub');
    }
    case 'mul': {
      const [a, b] = nums() as [number, number];
      return finite(a * b, 'mul');
    }
    case 'div': {
      const [a, b] = nums() as [number, number];
      if (b === 0) throw new DiagramError('divide_by_zero', 'division by zero');
      return finite(a / b, 'div');
    }
    case 'mod': {
      const [a, b] = nums() as [number, number];
      if (b === 0) throw new DiagramError('divide_by_zero', 'modulo by zero');
      // Floored: the result has the sign of the divisor, so it is never negative for a positive one.
      return finite(a - b * Math.floor(a / b), 'mod');
    }
    case 'min':
      return Math.min(...nums()) + 0;
    case 'max':
      return Math.max(...nums()) + 0;
    case 'round': {
      const [a, d = 0] = nums() as [number, number | undefined];
      if (!Number.isInteger(d) || d < 0 || d > 3)
        throw new DiagramError('bad_number', 'round keeps 0 to 3 decimals');
      return finite(Math.round(a * 10 ** d) / 10 ** d, 'round');
    }
    case 'index': {
      const list = ev(0);
      const i = number(ev(1), 'an index');
      if (!Array.isArray(list)) throw new DiagramError('bad_type', 'index needs a list');
      if (!Number.isInteger(i)) throw new DiagramError('bad_type', 'an index is a whole number');
      return i >= 0 && i < list.length ? (list[i] as Value) : null;
    }
    case 'len': {
      const v = ev(0);
      if (Array.isArray(v)) return v.length;
      if (isObj(v)) return Object.keys(v).length;
      throw new DiagramError('bad_type', 'len needs a list or a table');
    }
    case 'lookup': {
      const table = ev(0);
      const key = keyOf(ev(1), 'a lookup key');
      if (!isObj(table)) throw new DiagramError('bad_type', 'lookup needs a table');
      return Object.hasOwn(table, key) ? (table[key] as Value) : null;
    }
    case 'eq': {
      const a = ev(0);
      const b = ev(1);
      if (!isScalar(a) || !isScalar(b))
        throw new DiagramError('bad_type', 'eq compares numbers, strings, booleans and null');
      return a === b;
    }
    case 'in': {
      const v = ev(0);
      const list = ev(1);
      if (!isScalar(v) || !Array.isArray(list))
        throw new DiagramError('bad_type', 'in needs a value and a list');
      return list.includes(v);
    }
    case 'not':
      return !bool(ev(0), 'not');
    case 'and': {
      for (let i = 0; i < args.length; i++) if (!bool(ev(i), 'and')) return false;
      return true;
    }
    case 'or': {
      for (let i = 0; i < args.length; i++) if (bool(ev(i), 'or')) return true;
      return false;
    }
    case 'if':
      return bool(ev(0), 'if') ? ev(1) : ev(2);
    case 'fmt': {
      const n = finite(number(ev(0), 'fmt'), 'fmt');
      return fmtNumber(n, (args[1] as { v: string }).v);
    }
    case 'label': {
      const ns = (args[0] as { v: string }).v;
      const key = keyOf(ev(1), 'a label key');
      const entry = readPointer(env.payload, ['labels', ns, key]);
      const text = nameText(entry, env.language);
      if (text === null) throw new DiagramError('bad_label', 'the payload has no such label');
      return text;
    }
    case 'polar': {
      const [cx, cy, r, deg] = nums() as [number, number, number, number];
      const a = (deg * Math.PI) / 180;
      // 0 degrees is straight up, clockwise.
      return [
        finite(round2(cx + r * Math.sin(a)), 'polar'),
        finite(round2(cy - r * Math.cos(a)), 'polar'),
      ];
    }
    case 'scale': {
      const [v, d0, d1, r0, r1] = nums() as [number, number, number, number, number];
      if (d0 === d1)
        throw new DiagramError('divide_by_zero', 'scale needs two different domain ends');
      return finite(r0 + ((v - d0) * (r1 - r0)) / (d1 - d0), 'scale');
    }
  }
}
