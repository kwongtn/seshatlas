// The expression grammar of diagram packs: every function of the v1 library, the typing rule, the pointer rules and the limits.
import { describe, expect, it } from 'vitest';
import { compileExpr, type Env, evalExpr, nameText, readPointer, type Scope } from './expr.js';
import { DIAGRAM_LIMITS, DiagramError, FUNCTIONS, type Value } from './types.js';

type Opts = {
  reads?: string[][];
  vars?: Record<string, 'lit' | 'payload' | 'computed'>;
  loops?: string[];
};
function compile(raw: unknown, o: Opts = {}) {
  const problems: string[] = [];
  const scope: Scope = {
    vars: new Map(Object.entries(o.vars ?? {}).map(([k, cls]) => [k, { cls }])),
    loops: new Set(o.loops ?? []),
    reads: o.reads ?? [['*']],
    problem: (m) => problems.push(m),
    count: { n: 0 },
  };
  const e = compileExpr(raw, scope);
  return { e, problems, cls: e.cls };
}
function env(payload: unknown, vars: [string, Value][] = [], language = 'en'): Env {
  return { payload, vars: new Map(vars), language, evals: { n: 0 } };
}
const run = (raw: unknown, payload: unknown = {}, vars: [string, Value][] = []): Value => {
  const c = compile(raw, {
    vars: Object.fromEntries(vars.map(([k]) => [k, 'lit' as const])),
    loops: vars.map(([k]) => k),
  });
  expect(c.problems).toEqual([]);
  return evalExpr(c.e, env(payload, vars));
};
const fnx = (fn: string, ...args: unknown[]) => ({ fn, args });
const code = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e instanceof DiagramError ? e.code : `other:${String(e)}`;
  }
  return 'none';
};

describe('the v1 library is exactly the list of the doc (no lt, no gt)', () => {
  it('has these 23 names; `ptr` is also written as its own form {ptr: p}', () => {
    expect([...FUNCTIONS]).toEqual(
      'ptr lit add sub mul div mod min max round index len lookup eq in not and or if fmt label polar scale'.split(
        ' ',
      ),
    );
    for (const bad of ['lt', 'gt', 'concat', 'eval', 'regex', 'map'])
      expect(compile(fnx(bad, 1, 2)).problems.join()).toMatch(/`fn` is one of/);
    expect(compile(fnx('ptr', '/x')).e).toEqual(compile({ ptr: '/x' }).e);
    expect(run(fnx('ptr', '/a/b'), { a: { b: 7 } })).toBe(7);
    expect(compile(fnx('ptr', '/x', '/y')).problems.join()).toMatch(/takes 1 argument/);
    expect(compile(fnx('ptr', '/../x')).problems.join()).toMatch(/pointer segment/);
    expect(compile(fnx('ptr', 5)).problems.join()).toMatch(/pointer string/);
  });
});

describe('arithmetic', () => {
  it('adds, subtracts, multiplies, takes min and max', () => {
    expect(run(fnx('add', 2, 3))).toBe(5);
    expect(run(fnx('sub', 2, 3))).toBe(-1);
    expect(run(fnx('mul', 1.5, 4))).toBe(6);
    expect(run(fnx('min', 4, 2, 9))).toBe(2);
    expect(run(fnx('max', 4, 2, 9))).toBe(9);
  });
  it('div is real division and a zero divisor is a typed error', () => {
    expect(run(fnx('div', 7, 2))).toBe(3.5);
    expect(code(() => run(fnx('div', 1, 0)))).toBe('divide_by_zero');
    expect(code(() => run(fnx('mod', 1, 0)))).toBe('divide_by_zero');
    expect(code(() => run(fnx('scale', 1, 5, 5, 0, 10)))).toBe('divide_by_zero');
  });
  it('mod is floored: never negative for a positive divisor (JavaScript % is not)', () => {
    expect(run(fnx('mod', 7, 5))).toBe(2);
    expect(run(fnx('mod', -1, 5))).toBe(4);
    expect(run(fnx('mod', -10, 5))).toBe(0);
    expect(run(fnx('mod', 5.5, 2))).toBe(1.5);
    expect(-1 % 5).toBe(-1);
  });
  it('round is half up with 0 to 3 decimals; negative zero becomes zero', () => {
    expect(run(fnx('round', 2.5))).toBe(3);
    expect(run(fnx('round', -2.5))).toBe(-2);
    expect(run(fnx('round', 1.2345, 2))).toBe(1.23);
    expect(Object.is(run(fnx('round', -0.2)), 0)).toBe(true);
    expect(code(() => run(fnx('round', 1, 4)))).toBe('bad_number');
    expect(code(() => run(fnx('round', 1, 0.5)))).toBe('bad_number');
  });
  it('scale maps a domain onto a range', () => {
    expect(run(fnx('scale', 5, 0, 10, 0, 100))).toBe(50);
    expect(run(fnx('scale', 0, 0, 10, 100, 0))).toBe(100);
  });
  it('polar: 0 degrees is up, clockwise, two decimals', () => {
    expect(run(fnx('polar', 100, 100, 50, 0))).toEqual([100, 50]);
    expect(run(fnx('polar', 100, 100, 50, 90))).toEqual([150, 100]);
    expect(run(fnx('polar', 100, 100, 50, 180))).toEqual([100, 150]);
    expect(run(fnx('polar', 100, 100, 50, 270))).toEqual([50, 100]);
  });
  it('every result is finite and within 100000; anything else is a typed error', () => {
    expect(code(() => run(fnx('mul', 1e5, 2)))).toBe('bad_number');
    expect(code(() => run(fnx('add', 99999, 2)))).toBe('bad_number');
    expect(code(() => run(fnx('mul', { ptr: '/x' }, { ptr: '/x' }), { x: 1e308 }))).toBe(
      'bad_number',
    );
    expect(code(() => run(fnx('add', { ptr: '/x' }, 1), { x: Number.NaN }))).toBe('bad_type');
    expect(code(() => run(fnx('add', { ptr: '/x' }, 1), { x: Number.POSITIVE_INFINITY }))).toBe(
      'bad_type',
    );
    expect(code(() => run(fnx('add', { ptr: '/x' }, 1), { x: '3' }))).toBe('bad_type');
    expect(code(() => run(fnx('add', { ptr: '/x' }, 1), {}))).toBe('bad_type');
    expect(Object.is(run(fnx('mul', -1, 0)), 0)).toBe(true);
  });
  it('a literal beyond 100000 is refused at load', () => {
    expect(compile(100001).problems.join()).toMatch(/out of range/);
    expect(compile(Number.NaN).problems.join()).toMatch(/out of range/);
    expect(compile(Number.POSITIVE_INFINITY).problems.join()).toMatch(/out of range/);
  });
});

describe('lists, tables and logic', () => {
  it('index, len and lookup', () => {
    expect(run(fnx('index', [10, 20, 30], 1))).toBe(20);
    expect(run(fnx('index', [10, 20, 30], 3))).toBe(null);
    expect(run(fnx('index', [10, 20, 30], -1))).toBe(null);
    expect(code(() => run(fnx('index', [10], 0.5)))).toBe('bad_type');
    expect(run(fnx('len', { ptr: '/a' }), { a: [1, 2, 3] })).toBe(3);
    expect(run(fnx('len', { ptr: '/a' }), { a: { x: 1, y: 2 } })).toBe(2);
    expect(code(() => run(fnx('len', { ptr: '/a' }), { a: 'abc' }))).toBe('bad_type');
    const table = fnx('lit', { a: 1, b: 2 });
    expect(run(fnx('lookup', table, 'b'))).toBe(2);
    expect(run(fnx('lookup', table, 'zzz'))).toBe(null);
    expect(run(fnx('lookup', fnx('lit', { 3: 'x' }), { ptr: '/n' }), { n: 3 })).toBe('x');
  });
  it('lookup keys are plain keys: a reserved or odd key is a typed error, and only own properties are read', () => {
    const table = fnx('lit', { a: 1 });
    for (const k of ['__proto__', 'constructor', 'prototype', '', 'a b', '../x'])
      expect(code(() => run(fnx('lookup', table, { ptr: '/k' }), { k }))).toBe('bad_pointer');
    expect(run(fnx('lookup', table, 'toString'))).toBe(null);
    expect(run(fnx('lookup', table, 'hasOwnProperty'))).toBe(null);
  });
  it('eq, in, not, and, or, if', () => {
    expect(run(fnx('eq', 'a', 'a'))).toBe(true);
    expect(run(fnx('eq', 1, '1'))).toBe(false);
    expect(run(fnx('eq', { ptr: '/x' }, null), {})).toBe(true);
    expect(run(fnx('in', 3, [1, 2, 3]))).toBe(true);
    expect(run(fnx('in', 4, [1, 2, 3]))).toBe(false);
    expect(run(fnx('in', 'c-1', { ptr: '/l' }), { l: ['c-1'] })).toBe(true);
    expect(run(fnx('not', fnx('eq', 1, 2)))).toBe(true);
    expect(run(fnx('and', true, false))).toBe(false);
    expect(run(fnx('or', false, true))).toBe(true);
    expect(run(fnx('if', true, 'a', 'b'))).toBe('a');
    expect(code(() => run(fnx('not', 1)))).toBe('bad_type');
    expect(code(() => run(fnx('if', 'yes', 1, 2)))).toBe('bad_type');
    expect(code(() => run(fnx('eq', { ptr: '/o' }, 1), { o: {} }))).toBe('bad_type');
    expect(code(() => run(fnx('in', 1, { ptr: '/o' }), { o: {} }))).toBe('bad_type');
  });
  it('and, or and if evaluate only what they need (a guarded pointer is not read)', () => {
    const e = fnx('and', fnx('eq', { ptr: '/s' }, 'ok'), fnx('in', 1, { ptr: '/notalist' }));
    expect(run(e, { s: 'no' })).toBe(false);
    expect(code(() => run(e, { s: 'ok' }))).toBe('bad_type');
    expect(run(fnx('if', true, 1, fnx('div', 1, 0)))).toBe(1);
  });
});

describe('fmt and label', () => {
  it('fmt prints one number as int, fixed1 or fixed2 and never -0', () => {
    expect(run(fnx('fmt', 3.6, 'int'))).toBe('4');
    expect(run(fnx('fmt', -0.2, 'int'))).toBe('0');
    expect(run(fnx('fmt', 6.789, 'fixed1'))).toBe('6.8');
    expect(run(fnx('fmt', 6.789, 'fixed2'))).toBe('6.79');
    expect(run(fnx('fmt', -0.04, 'fixed1'))).toBe('0.0');
    expect(compile(fnx('fmt', 1, 'hex')).problems.join()).toMatch(/mode is one of/);
    expect(code(() => run(fnx('fmt', { ptr: '/x' }, 'int'), { x: 'a' }))).toBe('bad_type');
  });
  it('label reads /labels/<ns>/<key> in the language of the picture: a string, a table of locales, or { name }', () => {
    const payload = {
      labels: {
        m: {
          a: { en: 'Fu Wei', 'zh-CN': '伏位', 'zh-TW': '伏位' },
          b: { en: 'Only English' },
          c: 'Plain',
          d: { name: { en: 'Imix', zh: '伊米什' }, kiche: { en: 'Imox' }, glyph: 'tzolkin-imix' },
          e: { zh: '只有中文' },
        },
      },
    };
    const l = (key: string, language: string) =>
      evalExpr(compile(fnx('label', 'm', key)).e, env(payload, [], language));
    expect(l('a', 'en')).toBe('Fu Wei');
    expect(l('a', 'zh-CN')).toBe('伏位');
    expect(l('a', 'zh-TW')).toBe('伏位');
    expect(l('b', 'zh-CN')).toBe('Only English');
    expect(l('c', 'zh-TW')).toBe('Plain');
    expect(l('d', 'en')).toBe('Imix');
    expect(l('d', 'zh-TW')).toBe('伊米什');
    expect(l('e', 'en')).toBe('只有中文');
    expect(code(() => l('missing', 'en'))).toBe('bad_label');
    expect(nameText({ en: 'a' }, 'fr')).toBe('a');
    expect(nameText(5, 'en')).toBeNull();
  });
  it('label needs `reads` to cover /labels/<ns>', () => {
    expect(compile(fnx('label', 'm', 'a'), { reads: [['kua', 'number']] }).problems.join()).toMatch(
      /reads/,
    );
    expect(compile(fnx('label', 'm', 'a'), { reads: [['labels', 'm']] }).problems).toEqual([]);
    expect(compile(fnx('label', 'm', 'a'), { reads: [['labels', 'x']] }).problems.join()).toMatch(
      /reads/,
    );
    expect(compile(fnx('label', 'Bad Ns', 'a')).problems.join()).toMatch(/namespace/);
  });
});

describe('pointers: own properties only, reserved keys refused, covered by `reads`', () => {
  const payload = JSON.parse('{"__proto__": {"x": 1}, "a": {"b": [10, 20]}, "n": null}');
  it('reads objects and arrays by canonical index; anything missing is null', () => {
    expect(readPointer(payload, ['a', 'b', '1'])).toBe(20);
    expect(readPointer(payload, ['a', 'b', '2'])).toBe(null);
    expect(readPointer(payload, ['a', 'b', '01'])).toBe(null);
    expect(readPointer(payload, ['a', 'b', '-1'])).toBe(null);
    expect(readPointer(payload, ['a', 'b', 'length'])).toBe(null);
    expect(readPointer(payload, ['a', 'nope', 'deeper'])).toBe(null);
    expect(readPointer(payload, ['n', 'x'])).toBe(null);
    expect(readPointer(payload, ['toString'])).toBe(null);
    expect(readPointer(payload, ['hasOwnProperty'])).toBe(null);
    expect(readPointer(payload, ['__proto__'])).toBe(null);
  });
  it('a hostile segment never reaches the evaluator', () => {
    for (const p of [
      '/__proto__/x',
      '/a/constructor',
      '/prototype',
      '/a/../b',
      '/a//b',
      '/a/~1b',
      '/a b',
      'a/b',
      '',
      '/',
      '/a/{nope}',
    ])
      expect(compile({ ptr: p }).problems.length, p).toBeGreaterThan(0);
  });
  it('depth is at most 8 segments', () => {
    expect(compile({ ptr: '/a/b/c/d/e/f/g/h' }).problems).toEqual([]);
    expect(compile({ ptr: '/a/b/c/d/e/f/g/h/i' }).problems.join()).toMatch(/at most 8/);
  });
  it('a pointer outside `reads` is refused; `{i}` stands for any one segment', () => {
    const reads = [['kua', 'mansions', '*', 'id']];
    expect(
      compile({ ptr: '/kua/mansions/{i}/id' }, { reads, loops: ['i'], vars: { i: 'lit' } })
        .problems,
    ).toEqual([]);
    expect(compile({ ptr: '/kua/mansions/3/id' }, { reads }).problems).toEqual([]);
    expect(compile({ ptr: '/kua/mansions/3/direction' }, { reads }).problems.join()).toMatch(
      /does not list/,
    );
    expect(
      compile(
        { ptr: '/kua/mansions/{i}' },
        { reads, loops: ['i'], vars: { i: 'lit' } },
      ).problems.join(),
    ).toMatch(/does not list/);
    expect(compile({ ptr: '/kua' }, { reads }).problems.join()).toMatch(/does not list/);
    // a specific key in `reads` does not cover a loop variable: write `*`
    expect(
      compile(
        { ptr: '/x/{i}' },
        { reads: [['x', 'a']], loops: ['i'], vars: { i: 'lit' } },
      ).problems.join(),
    ).toMatch(/does not list/);
  });
  it('a loop variable fills a segment', () => {
    expect(run({ ptr: '/a/b/{i}' }, payload, [['i', 1]])).toBe(20);
  });
});

describe('the typing rule: payload / computed', () => {
  const reads = [['x'], ['labels', 'm']];
  const c = (raw: unknown) => compile(raw, { reads });
  it('classes: literals are lit; pointers and what reads them are payload; arithmetic over a non-literal is computed', () => {
    expect(c(5).cls).toBe('lit');
    expect(c({ ptr: '/x' }).cls).toBe('payload');
    expect(c(fnx('add', 1, 2)).cls).toBe('lit');
    expect(c(fnx('add', 1, { ptr: '/x' })).cls).toBe('computed');
    expect(c(fnx('fmt', { ptr: '/x' }, 'int')).cls).toBe('payload');
    expect(c(fnx('label', 'm', 'a')).cls).toBe('payload');
    expect(c(fnx('lookup', fnx('lit', { a: 1 }), { ptr: '/x' })).cls).toBe('payload');
    expect(c(fnx('eq', { ptr: '/x' }, 1)).cls).toBe('payload');
    expect(c(fnx('if', fnx('eq', { ptr: '/x' }, 1), 'a', 'b')).cls).toBe('payload');
    expect(c(fnx('polar', 1, 1, 1, { ptr: '/x' })).cls).toBe('computed');
    expect(c(fnx('scale', 1, 0, 1, 0, 1)).cls).toBe('lit');
  });
  it('a computed value never reaches a condition, a label or lookup key, or fmt', () => {
    const computed = fnx('add', { ptr: '/x' }, 1);
    for (const e of [
      fnx('eq', computed, 2),
      fnx('in', computed, [1, 2]),
      fnx('not', computed),
      fnx('and', true, computed),
      fnx('or', computed, true),
      fnx('if', computed, 1, 2),
      fnx('fmt', computed, 'int'),
      fnx('label', 'm', computed),
      fnx('lookup', fnx('lit', { a: 1 }), computed),
    ])
      expect(c(e).problems.join(), JSON.stringify(e)).toMatch(/computed value/);
  });
  it('a computed value may still choose a branch value, an index or an argument of arithmetic', () => {
    const computed = fnx('add', { ptr: '/x' }, 1);
    expect(c(fnx('if', true, computed, 0)).problems).toEqual([]);
    expect(c(fnx('if', true, computed, 0)).cls).toBe('computed');
    expect(c(fnx('index', [1, 2, 3], computed)).problems).toEqual([]);
    expect(c(fnx('mul', computed, computed)).problems).toEqual([]);
  });
});

describe('limits of one expression', () => {
  const nest = (n: number): unknown => (n === 0 ? 1 : fnx('add', nest(n - 1), 1));
  it('depth 6 passes, depth 7 is refused', () => {
    // nest(n) is n calls inside one another with a literal at the bottom: the depth is the calls, not the leaf
    expect(compile(nest(5)).problems).toEqual([]);
    expect(compile(nest(6)).problems).toEqual([]);
    expect(compile(nest(7)).problems.join()).toMatch(/deeper than 6/);
    expect(compile(nest(5000)).problems.join()).toMatch(/deeper than 6/);
  });
  it('a hostile literal is refused: deep, wide, an address, a reserved key', () => {
    let deep: unknown = 1;
    for (let i = 0; i < 50; i++) deep = [deep];
    expect(compile(fnx('lit', deep)).problems.join()).toMatch(/nested too deeply/);
    expect(
      compile(
        fnx('lit', Object.fromEntries(Array.from({ length: 2500 }, (_, i) => [`k${i}`, i]))),
      ).problems.join(),
    ).toMatch(/too large/);
    expect(compile('https://example.com/x.png').problems.join()).toMatch(/address/);
    expect(compile('javascript:alert(1)').problems.join()).toMatch(/address/);
    expect(compile('data:image/png;base64,AAAA').problems.join()).toMatch(/address/);
    expect(compile(fnx('lit', JSON.parse('{"__proto__": 1}'))).problems.join()).toMatch(/reserved/);
    expect(compile(fnx('lit', { 'a b': 1 })).problems.join()).toMatch(/plain key/);
  });
  it('the evaluation budget is 20,000', () => {
    const e = compile(fnx('add', 1, 1)).e;
    const ctx = env({});
    let n = 0;
    expect(
      code(() => {
        for (;;) {
          evalExpr(e, ctx);
          n++;
        }
      }),
    ).toBe('budget');
    // a literal costs nothing; each call of add counts once
    expect(n).toBe(DIAGRAM_LIMITS.evaluations);
  });
});
