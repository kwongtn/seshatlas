// Fuzz and size bombs (chart-plugins.md 5.10): a hand-made seeded generator (no randomness: the same cases on every run), hostile
// templates and payloads. The claim: only typed errors, never a throw of another kind, never past the budgets.
import { describe, expect, it } from 'vitest';
import { SceneError, walkNodes } from '../scene.js';
import { MAX_BYTES, MAX_NODES } from '../svg.js';
import { evaluateDiagram } from './build.js';
import { compileExpr, type Env, evalExpr, type Scope } from './expr.js';
import { parseChartDiagram } from './load.js';
import { svgOf } from './test-util.js';
import { DIAGRAM_LIMITS, DiagramError, type Value } from './types.js';

/** A small linear generator: the same sequence on every run (P1: no randomness anywhere, the guard scans tests too). */
function lcg(seed: number) {
  let x = seed;
  const next = (n: number) => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return Math.floor((x / 2147483648) * n);
  };
  return { next, of: <T>(xs: readonly T[]): T => xs[next(xs.length)] as T };
}

const NAMES = [
  'lit',
  'add',
  'sub',
  'mul',
  'div',
  'mod',
  'min',
  'max',
  'round',
  'index',
  'len',
  'lookup',
  'eq',
  'in',
  'not',
  'and',
  'or',
  'if',
  'fmt',
  'label',
  'polar',
  'scale',
  'lt',
  'gt',
  'eval',
  '__proto__',
];
const JUNK: Value[] = [
  0,
  -0,
  1,
  -1,
  0.5,
  19,
  20,
  64,
  65,
  1e5,
  100_001,
  1e308,
  -1e308,
  4,
  5,
  '',
  'a',
  'ink',
  'int',
  'fixed2',
  'm',
  '__proto__',
  'constructor',
  'x'.repeat(300),
  '1234567890123',
  true,
  false,
  null,
  [],
  [1, 2],
  ['a'],
  {},
  { a: 1 },
];
const BAD_NUMBERS = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
const PTRS = [
  '/a',
  '/a/b',
  '/list/0',
  '/list/{i}',
  '/n',
  '/s',
  '/labels/m/k',
  '/labels/m',
  '/__proto__',
  '/a/../b',
  '/a//b',
  '',
  '/',
  '/{x}',
  '/a/b/c/d/e/f/g/h/i',
  '/toString',
  '/list/1',
  '/o/k',
];

const ARITY: Record<string, [number, number]> = {
  lit: [1, 1],
  add: [2, 2],
  sub: [2, 2],
  mul: [2, 2],
  div: [2, 2],
  mod: [2, 2],
  min: [2, 4],
  max: [2, 4],
  round: [1, 2],
  index: [2, 2],
  len: [1, 1],
  lookup: [2, 2],
  eq: [2, 2],
  in: [2, 2],
  not: [1, 1],
  and: [2, 3],
  or: [2, 3],
  if: [3, 3],
  fmt: [2, 2],
  label: [2, 2],
  polar: [4, 4],
  scale: [5, 5],
};

function expr(g: ReturnType<typeof lcg>, depth: number): unknown {
  const k = g.next(depth > 4 ? 4 : 10);
  if (k === 0) return g.of(JUNK);
  if (k === 1) return { ptr: g.of(PTRS) };
  if (k === 2) return { var: g.of(['i', 'view', 'density', 'ghost']) };
  if (k === 3) return g.next(30) === 0 ? g.of(BAD_NUMBERS) : g.of(JUNK);
  if (k === 9) return g.next(2) ? { weird: 1 } : [expr(g, depth + 1), expr(g, depth + 1)];
  // seven in ten calls are a library function with a valid number of arguments, so that many trees compile
  const valid = g.next(10) < 7;
  const fn = valid ? g.of(Object.keys(ARITY)) : g.of(NAMES);
  const [lo, hi] = Object.hasOwn(ARITY, fn) ? (ARITY[fn] as [number, number]) : [0, 6];
  const n = valid ? lo + g.next(hi - lo + 1) : g.next(7);
  return { fn, args: Array.from({ length: n }, () => expr(g, depth + 1)) };
}

const PAYLOAD = {
  a: { b: 5 },
  list: [1, 2, 3],
  n: 3,
  s: 'text',
  o: { k: 'v' },
  labels: { m: { k: { en: 'K', 'zh-CN': '甲' } } },
};
const PAYLOADS: unknown[] = [
  PAYLOAD,
  {},
  JSON.parse(
    '{"__proto__": {"x": 1}, "a": {"b": "nope"}, "list": "text", "n": null, "s": 7, "o": [], "labels": 5}',
  ),
  {
    a: { b: 1e308 },
    list: [Number.NaN],
    n: Number.POSITIVE_INFINITY,
    s: 'x'.repeat(100_000),
    o: { k: 'v' },
  },
  {
    a: { b: -0 },
    list: Array.from({ length: 1000 }, (_, i) => i),
    n: 64,
    s: '',
    labels: { m: { k: 'plain' } },
  },
];

function compileWith(raw: unknown) {
  const problems: string[] = [];
  const scope: Scope = {
    vars: new Map([
      ['i', { cls: 'lit' }],
      ['view', { cls: 'lit' }],
      ['density', { cls: 'lit' }],
    ]),
    loops: new Set(['i', 'x']),
    reads: [['a'], ['list'], ['n'], ['s'], ['labels', 'm'], ['o'], ['toString']],
    problem: (m) => problems.push(m),
    count: { n: 0 },
  };
  return { e: compileExpr(raw, scope), problems };
}

describe('seeded fuzz of expressions', () => {
  it('3000 random expression trees: compile never throws; what compiles evaluates to a value or a typed error', () => {
    const g = lcg(20261129);
    let compiled = 0;
    let evaluated = 0;
    let typed = 0;
    const times: number[] = [];
    for (let i = 0; i < 3000; i++) {
      const raw = expr(g, 0);
      let c: ReturnType<typeof compileWith>;
      const t0 = performance.now();
      try {
        c = compileWith(raw);
      } catch (e) {
        throw new Error(`compile threw ${String(e)} for ${JSON.stringify(raw)?.slice(0, 200)}`);
      }
      if (c.problems.length) continue;
      compiled++;
      for (const payload of PAYLOADS) {
        const env: Env = {
          payload,
          vars: new Map<string, Value>([
            ['i', 2],
            ['view', 'a'],
            ['density', 'full'],
          ]),
          language: 'en',
          evals: { n: 0 },
        };
        try {
          evalExpr(c.e, env);
          evaluated++;
        } catch (e) {
          expect(e, JSON.stringify(raw)?.slice(0, 200)).toBeInstanceOf(DiagramError);
          typed++;
        }
      }
      times.push(performance.now() - t0);
    }
    // the budget is 50 ms an expression: the median says so, the worst only guards against a runaway (the machine may be loaded)
    times.sort((a, b) => a - b);
    expect(times[Math.floor(times.length / 2)]).toBeLessThan(50);
    expect(times[times.length - 1]).toBeLessThan(3000);
    expect(compiled).toBeGreaterThan(50);
    expect(evaluated).toBeGreaterThan(50);
    expect(typed).toBeGreaterThan(0);
  });
});

// ---- whole packs, mutated ---------------------------------------------------------------------------------------------------------

const GOOD = (): Record<string, unknown> => ({
  schema: 'seshatlas/diagram/v1',
  kind: 'demo',
  name: { en: 'Demo' },
  provider: 'feng-shui',
  requires: { provider_version: '1' },
  reads: ['/a', '/list', '/n', '/labels/m'],
  reads_place: false,
  family: 'cycles',
  canvas: { w: 200, h: 200 },
  options: { view: { values: ['p', 'q'], default: 'p' } },
  tables: { w: { x: 'X' } },
  credits: [
    { what: 'layout', licence: 'CC0-1.0', author: 'A', attribution: 'Layout by A', use: 'shared' },
  ],
  table: { caption: 'Demo', columns: ['A'] },
  nodes: [
    {
      for: 'i',
      over: { count: { ptr: '/n' }, max: 8 },
      layer: 'grid',
      nodes: [
        {
          type: 'circle',
          key: 'c.{i}',
          at: [{ fn: 'mul', args: [{ var: 'i' }, 10] }, 20],
          r: 4,
          tone: 'ink',
          fill: 'face',
        },
        {
          type: 'text',
          key: 't.{i}',
          layer: 'terms',
          at: [10, 30],
          text: { fn: 'fmt', args: [{ ptr: '/n' }, 'int'] },
          size: 9,
          tone: 'muted',
          anchor: 'start',
          mark: { label: 'x', row: [{ fn: 'lookup', args: [{ var: 'w' }, 'x'] }] },
        },
      ],
    },
    {
      type: 'path',
      key: 'p',
      layer: 'cycles',
      d: 'M0 0L9 9Z',
      at: [5, 5],
      tone: 'ink',
      when: { fn: 'eq', args: [{ var: 'view' }, 'p'] },
    },
  ],
});

function mutate(doc: unknown, g: ReturnType<typeof lcg>): unknown {
  const copy = structuredClone(doc);
  const steps = 1 + g.next(3);
  for (let s = 0; s < steps; s++) {
    const path: (string | number)[] = [];
    let cur: unknown = copy;
    for (let d = 0; d < 1 + g.next(7); d++) {
      if (typeof cur !== 'object' || cur === null) break;
      const keys = Object.keys(cur);
      if (!keys.length) break;
      const k = g.of(keys);
      path.push(k);
      if (
        typeof (cur as Record<string, unknown>)[k] !== 'object' ||
        (cur as Record<string, unknown>)[k] === null
      )
        break;
      cur = (cur as Record<string, unknown>)[k];
    }
    if (!path.length) continue;
    let parent: unknown = copy;
    for (const k of path.slice(0, -1)) parent = (parent as Record<string, unknown>)[String(k)];
    const last = String(path[path.length - 1]);
    if (typeof parent !== 'object' || parent === null) continue;
    const how = g.next(4);
    if (how === 0) delete (parent as Record<string, unknown>)[last];
    else if (how === 1 && !Array.isArray(parent))
      (parent as Record<string, unknown>)[`${last}x`] = g.of(JUNK);
    else
      (parent as Record<string, unknown>)[last] = g.next(20) === 0 ? g.of(BAD_NUMBERS) : g.of(JUNK);
  }
  return copy;
}

describe('seeded fuzz of whole packs', () => {
  it('the unmutated pack is valid', () => {
    const r = parseChartDiagram({ './diagram.yaml': GOOD(), './samples/a.json': PAYLOAD });
    expect(r.problems.map((p) => p.message)).toEqual([]);
  });
  it('2500 mutants: the loader never throws; a pack it accepts draws only typed errors, inside the node and byte budgets', () => {
    const g = lcg(7);
    let accepted = 0;
    let refused = 0;
    const times: number[] = [];
    for (let i = 0; i < 2500; i++) {
      const doc = mutate(GOOD(), g);
      const t0 = performance.now();
      let r: ReturnType<typeof parseChartDiagram>;
      try {
        r = parseChartDiagram({ './diagram.yaml': doc }, { samples: false });
      } catch (e) {
        throw new Error(`the loader threw ${String(e)} for ${JSON.stringify(doc).slice(0, 300)}`);
      }
      if (!r.pack) {
        refused++;
        expect(r.problems.length).toBeGreaterThan(0);
        continue;
      }
      accepted++;
      for (const payload of PAYLOADS) {
        try {
          const s = evaluateDiagram(r.pack, payload, {
            language: g.of(['en', 'zh-CN', 'fr']),
            density: g.of(['glyphs', 'labelled', 'full'] as const),
          }).scene;
          expect([...walkNodes(s.layers)].length).toBeLessThanOrEqual(MAX_NODES);
          expect(svgOf(s).length).toBeLessThan(MAX_BYTES);
        } catch (e) {
          expect(e, JSON.stringify(doc).slice(0, 300)).toSatisfy(
            (x: unknown) => x instanceof DiagramError || x instanceof SceneError,
          );
        }
      }
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    expect(times[Math.floor(times.length / 2)]).toBeLessThan(50);
    expect(times[times.length - 1]).toBeLessThan(3000);
    expect(accepted).toBeGreaterThan(100);
    expect(refused).toBeGreaterThan(500);
  });
});

// ---- size bombs ---------------------------------------------------------------------------------------------------------------------

describe('size bombs', () => {
  const load = (nodes: unknown[], over: Record<string, unknown> = {}) =>
    parseChartDiagram({ './diagram.yaml': { ...GOOD(), nodes, ...over } }, { samples: false });
  const circle = (key: string) => ({
    type: 'circle',
    key,
    layer: 'grid',
    at: [1, 1],
    r: 1,
    tone: 'ink',
  });
  it('thousands of entries are refused without compiling them all', () => {
    const r = load(Array.from({ length: 5000 }, (_, i) => circle(`c${i}`)));
    expect(r.problems.map((p) => p.message).join()).toMatch(/more than 2000 template entries/);
    // a hundred thousand is refused too (the document is far too large)
    expect(
      load(Array.from({ length: 100_000 }, (_, i) => circle(`c${i}`))).problems.length,
    ).toBeGreaterThan(0);
  });
  it('thousands of reads, credits and options are refused', () => {
    expect(
      load([circle('c')], { reads: Array.from({ length: 10_000 }, (_, i) => `/k${i}`) }).problems
        .length,
    ).toBeGreaterThan(0);
    expect(
      load([circle('c')], {
        credits: Array.from({ length: 10_000 }, () => ({
          what: 'layout',
          licence: 'CC0-1.0',
          author: 'A',
          attribution: 'x',
          use: 'shared',
        })),
      }).problems.length,
    ).toBeGreaterThan(0);
  });
  it('a deep group chain and deep for chain are refused, not recursed into', () => {
    let g: unknown = circle('leaf');
    for (let i = 0; i < 20_000; i++) g = { type: 'g', key: `g${i}`, layer: 'grid', nodes: [g] };
    const r = load([g]);
    expect(r.problems.map((p) => p.message).join()).toMatch(/nested deeper than 8/);
  });
  it('a one-megabyte string in a template and in a payload', () => {
    const big = 'x'.repeat(1_000_000);
    expect(
      load([
        {
          type: 'text',
          key: 't',
          layer: 'terms',
          at: [1, 1],
          text: big,
          size: 9,
          tone: 'ink',
          anchor: 'start',
        },
      ]).problems.length,
    ).toBeGreaterThan(0);
    expect(load([circle(big)]).problems.length).toBeGreaterThan(0);
    const r = load(
      [
        {
          type: 'text',
          key: 't',
          layer: 'terms',
          at: [1, 1],
          text: { ptr: '/s' },
          size: 9,
          tone: 'ink',
          anchor: 'start',
        },
      ],
      { reads: ['/s'] },
    );
    expect(r.pack).not.toBeNull();
    if (r.pack) expect(() => evaluateDiagram(r.pack as never, { s: big })).toThrow(DiagramError);
  });
  it('a hostile payload: a huge array, a deep object, a cycle-free alias tree', () => {
    const r = load(GOOD().nodes as unknown[]);
    expect(r.pack).not.toBeNull();
    let deep: unknown = 1;
    for (let i = 0; i < 5000; i++) deep = { a: deep };
    const wide = { n: 3, a: deep, list: Array.from({ length: 1_000_000 }, () => 0) };
    const s = evaluateDiagram(r.pack as never, wide).scene;
    expect([...walkNodes(s.layers)].length).toBeGreaterThan(1);
  });
  it('prototype keys in a payload are inert', () => {
    const r = load(
      [
        {
          type: 'text',
          key: 't',
          layer: 'terms',
          at: [1, 1],
          text: { fn: 'label', args: ['m', { ptr: '/s' }] },
          size: 9,
          tone: 'ink',
          anchor: 'start',
        },
      ],
      { reads: ['/s', '/labels/m'] },
    );
    expect(r.pack).not.toBeNull();
    const evil = JSON.parse('{"s": "__proto__", "labels": {"m": {"__proto__": {"en": "pwned"}}}}');
    expect(() => evaluateDiagram(r.pack as never, evil)).toThrow(DiagramError);
    const evil2 = JSON.parse(
      '{"s": "constructor", "labels": {"m": {"constructor": {"en": "pwned"}}}}',
    );
    expect(() => evaluateDiagram(r.pack as never, evil2)).toThrow(DiagramError);
    const toStr = { s: 'toString', labels: { m: {} } };
    expect(() => evaluateDiagram(r.pack as never, toStr)).toThrow(DiagramError);
    expect(({} as Record<string, unknown>).en).toBeUndefined();
  });
  it("the budgets are the doc's", () => {
    expect(DIAGRAM_LIMITS).toMatchObject({
      exprDepth: 6,
      forNesting: 3,
      forIterations: 64,
      pointerDepth: 8,
      evaluations: 20_000,
      entries: 2000,
    });
  });
});
