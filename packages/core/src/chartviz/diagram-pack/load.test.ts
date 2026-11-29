// The loader and validator of diagram packs: what is accepted, and a corpus of packs that must be refused, each with its own finding.
import { describe, expect, it } from 'vitest';
import { parseChartDiagram } from './load.js';
import { ART_LIMITS, DIAGRAM_LIMITS } from './types.js';

type Doc = Record<string, unknown>;
const text = (over: Doc = {}): Doc => ({
  type: 'text',
  key: 't',
  layer: 'terms',
  at: [10, 10],
  text: { fn: 'fmt', args: [{ ptr: '/kua/number' }, 'int'] },
  size: 10,
  tone: 'ink',
  anchor: 'start',
  ...over,
});
const base = (over: Doc = {}): Doc => ({
  schema: 'seshatlas/diagram/v1',
  kind: 'demo',
  name: 'Demo',
  provider: 'feng-shui',
  requires: { provider_version: '1' },
  reads: ['/kua/number', '/kua/mansions/*/id', '/labels/mansion'],
  reads_place: false,
  family: 'cycles',
  canvas: { w: 100, h: 100 },
  credits: [
    {
      what: 'layout',
      licence: 'CC0-1.0',
      author: 'A',
      attribution: 'Layout by A, CC0',
      use: 'shared',
    },
  ],
  table: { caption: 'Demo', columns: ['A'] },
  nodes: [text()],
  ...over,
});
const files = (doc: Doc, extra: Record<string, unknown> = {}) => ({
  './diagram.yaml': doc,
  ...extra,
});
const problems = (doc: Doc, extra: Record<string, unknown> = {}, samples = true) =>
  parseChartDiagram(files(doc, extra), { samples }).problems.map((p) => p.message);
const refused = (doc: Doc, pattern: RegExp, extra: Record<string, unknown> = {}) => {
  const p = problems(doc, extra);
  expect(p.length, 'the pack was accepted').toBeGreaterThan(0);
  expect(p.join(' | ')).toMatch(pattern);
};
const fnx = (fn: string, ...args: unknown[]) => ({ fn, args });

describe('a valid pack', () => {
  it('is accepted and compiled', () => {
    const r = parseChartDiagram(files(base()));
    expect(r.problems).toEqual([]);
    expect(r.pack?.kind).toBe('demo');
    expect(r.pack?.provider).toBe('feng-shui');
    expect(r.pack?.readsPlace).toBe(false);
  });
  it('can carry options, tables, a for, a group, a mark and a term', () => {
    const r = parseChartDiagram(
      files(
        base({
          options: { view: { values: ['a', 'b'], default: 'a' } },
          tables: { words: { x: 'X' } },
          nodes: [
            {
              for: 'i',
              over: [0, 1],
              layer: 'palaces',
              nodes: [
                {
                  type: 'g',
                  key: 'g.{i}',
                  nodes: [
                    text({
                      key: 't.{i}',
                      term: 'fsx:mansion',
                      mark: { label: 'x', row: [fnx('lookup', { var: 'words' }, 'x')] },
                      when: fnx('eq', { var: 'view' }, 'a'),
                    }),
                  ],
                },
              ],
            },
          ],
        }),
      ),
    );
    expect(r.problems).toEqual([]);
  });
});

describe('what is refused: the files and the top level', () => {
  it('a file that is not diagram.yaml, art.yaml or samples/*.json', () => {
    refused(base(), /not one of them/, { './extra.yaml': {} });
    refused(base(), /not one of them/, { './notes.json': {} });
  });
  it('two diagram files, none, or a non-mapping', () => {
    expect(
      parseChartDiagram({ './a/diagram.yaml': base(), './b/diagram.yaml': base() })
        .problems.map((p) => p.message)
        .join(),
    ).toMatch(/Two diagram files/);
    expect(parseChartDiagram({}).problems[0]?.message).toMatch(/needs a diagram.yaml/);
    expect(problems([] as unknown as Doc)).toEqual(['diagram.yaml must be a mapping.']);
  });
  it('an unknown top-level key, a wrong schema, a URL or href field', () => {
    refused({ ...base(), extra: 1 }, /unknown top-level key `extra`/);
    refused(base({ schema: 'seshatlas/diagram/v2' }), /`schema` must be/);
    refused(
      { ...base(), href: 'https://x.example/y.svg' },
      /unknown top-level key `href`.*address/,
    );
    refused({ ...base(), image: 'a.png' }, /unknown top-level key `image`/);
  });
  it('a reserved key anywhere', () => {
    refused(JSON.parse('{"__proto__": {"x": 1}}'), /reserved key/);
    const deep = base();
    (deep.nodes as Doc[])[0] = text({ tone: JSON.parse('{"constructor": 1}') });
    refused(deep, /reserved key/);
  });
  it('a provider that is not a chart provider, a family a pack cannot make, a bad canvas, a bad kind', () => {
    refused(base({ provider: 'lunar' }), /`provider` is one of/);
    refused(base({ family: 'mine' }), /`family` is one of/);
    refused(base({ canvas: { w: 10, h: 100 } }), /`canvas`/);
    refused(base({ canvas: { w: 100, h: 5000 } }), /`canvas`/);
    refused(base({ kind: 'Has Space' }), /`kind`/);
    refused(base({ requires: {} }), /`requires`/);
    refused(base({ name: '' }), /`name`/);
    refused(base({ name: 'a\nb' }), /`name`/);
    refused(base({ name: 'a|b' }), /`name`/);
  });
  it('the table twin is required', () => {
    const d = base();
    delete d.table;
    refused(d, /`table`/);
    refused(base({ table: { caption: 'x', columns: [] } }), /`table`/);
    refused(
      base({
        table: { caption: 'x', columns: ['a', 'b'] },
        nodes: [text({ mark: { label: 'x', row: ['one'] } })],
      }),
      /one cell for each of the 2 table columns/,
    );
  });
});

describe('the kind id the pack would get', () => {
  it('is checked against ADR-0132 when the pack id is known: at most 64 characters in all', () => {
    const p = (packId: string, kind: string) =>
      parseChartDiagram(files(base({ kind })), { packId })
        .problems.map((m) => m.message)
        .join();
    expect(p('x'.repeat(40), 'abcdefghij')).toBe('');
    expect(p('x'.repeat(50), 'abcdefghij')).toMatch(/not a valid kind id/);
    expect(p('Upper-Case', 'demo')).toMatch(/not a valid kind id/);
    expect(p('owner/pack-id', 'demo')).toBe('');
    expect(parseChartDiagram(files(base())).problems).toEqual([]);
  });
});

describe('what is refused: nodes, layers, roles, tones', () => {
  const one = (node: Doc, extra: Doc = {}) => base({ nodes: [node], ...extra });
  it('unknown node types, including image, use, foreignObject, script, style', () => {
    for (const type of [
      'image',
      'use',
      'foreignObject',
      'script',
      'style',
      'a',
      'svg',
      'polygon',
      'ellipse',
    ])
      refused(one({ type, key: 'x', layer: 'grid' }), /unknown node type/);
    refused(one({ key: 'x', layer: 'grid' }), /unknown node type/);
  });
  it('unknown keys on a node, and address or CSS fields by name', () => {
    refused(one(text({ href: 'https://x.example/' })), /unknown key `href`.*address or an image/);
    refused(one(text({ url: 'x' })), /unknown key `url`/);
    refused(one(text({ src: 'x.png' })), /unknown key `src`/);
    refused(one(text({ style: 'fill:red' })), /unknown key `style`/);
    refused(one(text({ onclick: 'x' })), /unknown key `onclick`/);
    refused(
      one({
        type: 'rect',
        key: 'r',
        layer: 'grid',
        at: [0, 0],
        w: 1,
        h: 1,
        tone: 'ink',
        fill: 'ink',
        'fill-rule': 'evenodd',
      }),
      /unknown key `fill-rule`/,
    );
  });
  it('unknown layer; the engine layers header and footer; the place layers without reads_place', () => {
    refused(one(text({ layer: 'sparkles' })), /one of the 25 layer names/);
    refused(one(text({ layer: 'footer' })), /engine's/);
    refused(one(text({ layer: 'header' })), /engine's/);
    refused(one(text({ layer: 'houses' })), /needs `reads_place: true`/);
    refused(one(text({ layer: 'angles' })), /needs `reads_place: true`/);
    expect(problems(one(text({ layer: 'houses' }), { reads_place: true }))).toEqual([]);
    refused(
      base({
        nodes: [
          { type: 'text', key: 'a', at: [1, 1], text: 'x', size: 9, tone: 'ink', anchor: 'start' },
        ],
      }),
      /layer/,
    );
  });
  it("unknown role, and the engine's own background role", () => {
    refused(one(text({ role: 'banner' })), /not one of the roles/);
    refused(one(text({ role: 'background' })), /engine's paper/);
    expect(problems(one(text({ role: 'name' })))).toEqual([]);
  });
  it('an unknown tone, written or computed', () => {
    refused(one(text({ tone: 'red' })), /not a tone/);
    refused(one(text({ tone: '#ff0000' })), /not a tone/);
    refused(one(text({ tone: 5 })), /not a tone/);
    expect(problems(one(text({ tone: 'element.wood' })))).toEqual([]);
  });
  it('a path needs path data in the closed grammar, within the canvas range, or art', () => {
    const path = (d: unknown) => one({ type: 'path', key: 'p', layer: 'grid', d, tone: 'ink' });
    expect(problems(path('M0 0L10 10'))).toEqual([]);
    refused(path('M0 0L10 10 X'), /unexpected character|wrong number|path data/);
    refused(path('M0 0L1e3 10'), /unexpected character|path data/);
    refused(path('L1 1'), /must start with M/);
    refused(path('M0 0L9999 9999'), /outside the box range/);
    refused(path(`M0 0${'L1 1'.repeat(1100)}`), /4 KB|segments/);
    refused(path(5), /a path has `d`/);
    refused(one({ type: 'path', key: 'p', layer: 'grid', tone: 'ink' }), /`d`.*or `art`/);
    refused(
      one({ type: 'path', key: 'p', layer: 'grid', art: 'nope', at: [1, 1], size: 10 }),
      /has no item `nope`/,
    );
  });
  it('a node that lacks its fields', () => {
    refused(one({ type: 'circle', key: 'c', layer: 'grid', tone: 'ink' }), /`at` is required/);
    refused(
      one({ type: 'rect', key: 'c', layer: 'grid', at: [0, 0], w: 1, tone: 'ink' }),
      /`h` is required/,
    );
    refused(
      one({ type: 'line', key: 'c', layer: 'grid', from: [0, 0], tone: 'ink' }),
      /`to` is required/,
    );
    refused(
      one({ type: 'circle', key: 'c', layer: 'grid', at: [0, 0], r: 3 }),
      /`tone` is required/,
    );
    refused(one(text({ anchor: 'left' })), /start, middle or end/);
    refused(one(text({ weight: 'heavy' })), /normal or bold/);
    refused(
      one({
        type: 'line',
        key: 'l',
        layer: 'grid',
        from: [0, 0],
        to: [1, 1],
        tone: 'ink',
        dash: [0],
      }),
      /dash/,
    );
    refused(
      one({
        type: 'line',
        key: 'l',
        layer: 'grid',
        from: [0, 0],
        to: [1, 1],
        tone: 'ink',
        width: 0,
      }),
      /width/,
    );
    refused(
      one({
        type: 'line',
        key: 'l',
        layer: 'grid',
        from: [0, 0],
        to: [1, 1],
        tone: 'ink',
        cap: 'square',
      }),
      /cap/,
    );
  });
  it('a key that does not hold every enclosing loop variable (two iterations would share it)', () => {
    refused(
      base({ nodes: [{ for: 'i', over: [0, 1], nodes: [text({ key: 'same' })] }] }),
      /must hold every enclosing loop variable/,
    );
    refused(base({ nodes: [text({ key: 'a b' })] }), /character outside/);
    refused(base({ nodes: [text({ key: '{nope}' })] }), /not a loop variable/);
  });
  it('terms: a namespaced id only', () => {
    refused(one(text({ term: 'nocolon' })), /namespaced id/);
    refused(one(text({ term: 'Bad:Ns' })), /namespaced id/);
    expect(problems(one(text({ term: 'fsx:mansion' })))).toEqual([]);
  });
  it('literal text: a long digit run, a control character, too long', () => {
    refused(one(text({ text: '13800138000' })), /\[phone\]/);
    refused(one(text({ text: '+60 12-345 6789' })), /\[phone\]/);
    refused(one(text({ text: `a${String.fromCharCode(7)}b` })), /control/);
    refused(one(text({ text: 'x'.repeat(201) })), /too long/);
    refused(one(text({ text: 5 })), /not a string/);
    expect(problems(one(text({ text: 'Year 2024-2025' })))).toEqual([]);
  });
});

describe('what is refused: the pointers, the typing rule and the library', () => {
  const one = (node: Doc, extra: Doc = {}) => base({ nodes: [node], ...extra });
  const comp = fnx('add', { ptr: '/kua/number' }, 1);
  it('a pointer outside `reads`', () => {
    refused(one(text({ text: { ptr: '/kua/secret' } })), /does not list/);
    refused(one(text({ text: { ptr: '/place/lat' } })), /does not list/);
  });
  it('a computed value reaches a text, a key, a tone, a term, a condition', () => {
    refused(one(text({ text: comp })), /computed value/);
    refused(one(text({ text: fnx('fmt', comp, 'int') })), /computed value/);
    refused(one(text({ text: fnx('label', 'mansion', comp) })), /computed value/);
    refused(one(text({ tone: fnx('if', true, comp, 'ink') })), /computed value/);
    refused(one(text({ when: fnx('eq', comp, 1) })), /computed value/);
    refused(one(text({ when: comp })), /computed value/);
    refused(one(text({ mark: { label: comp, row: ['x'] } })), /computed value/);
    refused(one(text({ mark: { label: 'x', row: [comp] } })), /computed value/);
    refused(
      base({
        nodes: [
          {
            for: 'i',
            over: { count: comp, max: 4 },
            nodes: [text({ key: 't.{i}', text: fnx('fmt', { var: 'i' }, 'int') })],
          },
        ],
      }),
      /computed value|no text inside a loop/,
    );
    expect(
      problems(
        one({
          type: 'circle',
          key: 'c',
          layer: 'grid',
          at: [comp, comp],
          r: comp,
          tone: 'ink',
          width: comp,
        }),
      ),
    ).toEqual([]);
  });
  it('a loop whose count is computed draws shapes only: no text, no mark, no term, no tone chosen by the payload', () => {
    const loop = (node: Doc) =>
      base({ nodes: [{ for: 'j', over: { count: comp, max: 4 }, layer: 'grid', nodes: [node] }] });
    const circle = (over: Doc = {}) => ({
      type: 'circle',
      key: 'c.{j}',
      at: [1, 1],
      r: 3,
      tone: 'ink',
      ...over,
    });
    expect(problems(loop(circle()))).toEqual([]);
    refused(
      loop(text({ key: 't.{j}', text: 'fixed' })),
      /no text inside a loop whose count is computed/,
    );
    refused(
      loop(circle({ mark: { label: 'x', row: ['y'] } })),
      /mark: not inside a loop whose count is computed/,
    );
    refused(
      loop(circle({ term: 'fsx:mansion' })),
      /term: not inside a loop whose count is computed/,
    );
    refused(
      loop(circle({ tone: fnx('if', fnx('eq', { ptr: '/kua/number' }, 1), 'ink', 'muted') })),
      /written out, not chosen from the payload/,
    );
    refused(loop(circle({ fill: { ptr: '/kua/number' } })), /written out|not a tone/);
    refused(
      loop({ type: 'g', key: 'g.{j}', nodes: [text({ key: 'x.{j}', text: 'fixed' })] }),
      /no text inside a loop whose count is computed/,
    );
    // a payload count is the provider's: text is allowed
    expect(
      problems(
        base({
          nodes: [
            {
              for: 'j',
              over: { count: { ptr: '/kua/number' }, max: 4 },
              layer: 'terms',
              nodes: [text({ key: 't.{j}', text: 'x' })],
            },
          ],
        }),
      ),
    ).toEqual([]);
  });
  it('unknown functions (there is no lt or gt), a wrong arity, an unknown expression shape, an unknown variable', () => {
    refused(one(text({ text: fnx('lt', 1, 2) })), /`fn` is one of/);
    refused(one(text({ text: fnx('gt', 1, 2) })), /`fn` is one of/);
    refused(one(text({ text: fnx('add', 1) })), /takes 2 arguments/);
    refused(one(text({ text: fnx('if', true, 1) })), /takes 3 arguments/);
    refused(one(text({ text: { fn: 'add' } })), /`ptr`, `var`, or `fn` with `args`/);
    refused(one(text({ text: { foo: 1 } })), /`ptr`, `var`, or `fn` with `args`/);
    refused(one(text({ text: { var: 'ghost' } })), /names a loop variable/);
    refused(one(text({ text: fnx('fmt', { ptr: '/kua/number' }, 'hex') })), /mode is one of/);
    refused(one(text({ text: fnx('label', 'mansion', 'a'), at: 5 })), /point|at/);
  });
  it('expression depth over 6 calls, `for` nested over 3, group nesting over 8', () => {
    let e: unknown = 1;
    for (let i = 0; i < 7; i++) e = fnx('add', e, 1);
    refused(one(text({ at: [e, 1] })), /deeper than 6 calls/);
    const forN = (n: number, inner: Doc): Doc =>
      n === 0 ? inner : { for: `v${n}`, over: [0], nodes: [forN(n - 1, inner)] };
    const keyOf = (n: number) =>
      `t.${Array.from({ length: n }, (_, i) => `{v${i + 1}}`).join('.')}`;
    expect(problems(base({ nodes: [forN(3, text({ key: keyOf(3) }))] }))).toEqual([]);
    refused(base({ nodes: [forN(4, text({ key: keyOf(4) }))] }), /nested more than 3 deep/);
    let g: Doc = text({ key: 'leaf' });
    for (let i = 0; i < 9; i++) g = { type: 'g', key: `g${i}`, nodes: [g] };
    refused(base({ nodes: [g] }), /nested deeper than 8/);
  });
  it('a for whose list is empty, too long, or mixed; a count above the maximum; a loop variable that shadows', () => {
    refused(base({ nodes: [{ for: 'i', over: [], nodes: [text({ key: 't.{i}' })] }] }), /over/);
    refused(
      base({
        nodes: [
          {
            for: 'i',
            over: Array.from({ length: 65 }, (_, k) => k),
            nodes: [text({ key: 't.{i}' })],
          },
        ],
      }),
      /at most 64|1 to 64/,
    );
    refused(
      base({ nodes: [{ for: 'i', over: { count: 65 }, nodes: [text({ key: 't.{i}' })] }] }),
      /1 to 64/,
    );
    refused(
      base({
        nodes: [
          {
            for: 'i',
            over: { count: { ptr: '/kua/number' }, max: 65 },
            nodes: [text({ key: 't.{i}' })],
          },
        ],
      }),
      /the most iterations/,
    );
    refused(
      base({
        nodes: [
          { for: 'i', over: { count: { ptr: '/kua/number' } }, nodes: [text({ key: 't.{i}' })] },
        ],
      }),
      /the most iterations/,
    );
    refused(
      base({
        nodes: [
          {
            for: 'i',
            over: [0],
            nodes: [{ for: 'i', over: [0], nodes: [text({ key: 't.{i}' })] }],
          },
        ],
      }),
      /new loop variable name/,
    );
    refused(
      base({ nodes: [{ for: 'density', over: [0], nodes: [text({ key: 't.{density}' })] }] }),
      /new loop variable name/,
    );
    refused(
      base({ nodes: [{ for: 'i', over: [{ a: 1 }], nodes: [text({ key: 't.{i}' })] }] }),
      /numbers, strings or booleans/,
    );
  });
});

describe('what is refused: budgets', () => {
  it('a template that could draw more than 4900 nodes is refused before it runs (64 x 64 x 2 = 8192)', () => {
    const grid = base({
      nodes: [
        {
          for: 'a',
          over: { count: 64 },
          layer: 'grid',
          nodes: [
            {
              for: 'b',
              over: { count: 64 },
              nodes: [
                {
                  for: 'c',
                  over: [0, 1],
                  nodes: [{ type: 'circle', key: 'c.{a}.{b}.{c}', at: [1, 1], r: 1, tone: 'ink' }],
                },
              ],
            },
          ],
        },
      ],
    });
    refused(grid, /can draw 8192 nodes; at most 4900/);
    // 64 x 64 x 64 is the same refusal, statically
    const cube = base({
      nodes: [
        {
          for: 'a',
          over: { count: 64 },
          layer: 'grid',
          nodes: [
            {
              for: 'b',
              over: { count: 64 },
              nodes: [
                {
                  for: 'c',
                  over: { count: 64 },
                  nodes: [{ type: 'circle', key: 'c.{a}.{b}.{c}', at: [1, 1], r: 1, tone: 'ink' }],
                },
              ],
            },
          ],
        },
      ],
    });
    refused(cube, /can draw 262144 nodes/);
  });
  it('more than 2000 template entries', () => {
    const many = Array.from({ length: 2001 }, (_, i) => text({ key: `t${i}` }));
    refused(base({ nodes: many }), /more than 2000 template entries/);
  });
  it('more than 20000 expression nodes in one pack', () => {
    let e: unknown = 1;
    for (let i = 0; i < 6; i++) e = fnx('add', e, e === 1 ? 1 : 1);
    const many = Array.from({ length: 1300 }, (_, i) =>
      text({
        key: `t${i}`,
        at: [
          fnx(
            'add',
            fnx('add', fnx('add', 1, 2), fnx('add', 1, 2)),
            fnx('add', fnx('add', 1, 2), fnx('add', 1, 2)),
          ),
          1,
        ],
      }),
    );
    const p = problems(base({ nodes: many }));
    expect(p.join(' | ')).toMatch(/expression nodes in the pack/);
  });
  it('path data in the template counts toward the pack budget', () => {
    const big = `M0 0${'L10 10'.repeat(500)}`;
    const nodes = Array.from({ length: 4 }, (_, i) => ({
      type: 'path',
      key: `p${i}`,
      layer: 'grid',
      d: big,
      tone: 'ink',
    }));
    refused(base({ nodes }), /400 segments|4 KB/);
  });
});

describe('credits', () => {
  const credit = (over: Doc = {}) => ({
    what: 'layout',
    licence: 'CC0-1.0',
    author: 'A',
    attribution: 'Layout by A',
    use: 'shared',
    ...over,
  });
  it('at least one, and a layout one', () => {
    refused(base({ credits: [] }), /`credits` is a list of at least one entry/);
    const d = base();
    delete d.credits;
    refused(d, /`credits` is a list/);
    refused(base({ credits: [credit({ what: 'text' })] }), /needs an entry for the `layout`/);
  });
  it('an art entry is needed when the pack has art', () => {
    const art = {
      './art.yaml': {
        schema: 'seshatlas/diagram-art/v1',
        items: { dot: { box: [10, 10], paths: [{ d: 'M0 0L5 5Z', stroke: 'ink' }] } },
      },
    };
    refused(base(), /needs an entry for the `art`/, art);
    expect(problems(base({ credits: [credit(), credit({ what: 'art' })] }), art)).toEqual([]);
  });
  it('the licence is an SPDX id, an expression or a LicenseRef', () => {
    for (const licence of [
      'CC0-1.0',
      'CC-BY-4.0 AND MIT',
      'MIT OR Apache-2.0',
      'LicenseRef-personal',
      'GPL-3.0-or-later WITH Classpath-exception-2.0',
    ])
      expect(problems(base({ credits: [credit({ licence })] })), licence).toEqual([]);
    for (const licence of [
      '',
      'all rights reserved',
      'CC BY',
      'MIT AND',
      '<script>',
      'x'.repeat(70),
      7,
    ])
      refused(base({ credits: [credit({ licence })] }), /`licence` is an SPDX id/);
  });
  it('the attribution is one plain ASCII line without a digit run or an address; a non-ASCII one needs the outlined-set check', () => {
    refused(
      base({ credits: [credit({ attribution: 'Layout by Jose Munoz é' })] }),
      /printable ASCII/,
    );
    refused(base({ credits: [credit({ attribution: '(c) 2024 ©' })] }), /printable ASCII/);
    refused(base({ credits: [credit({ attribution: 'a\nb' })] }), /printable ASCII/);
    refused(base({ credits: [credit({ attribution: '' })] }), /one plain line of 1 to 200/);
    refused(
      base({ credits: [credit({ attribution: 'x'.repeat(201) })] }),
      /one plain line of 1 to 200/,
    );
    refused(base({ credits: [credit({ attribution: 'Call 13800138000' })] }), /digit run/);
    refused(
      base({ credits: [credit({ attribution: 'https://example.com/me' })] }),
      /digit run or an address/,
    );
    expect(
      problems(base({ credits: [credit({ attribution: 'Layout by A, 2020-2024' })] })),
    ).toEqual([]);
    const withSet = (missing: string[]) =>
      parseChartDiagram(files(base({ credits: [credit({ attribution: 'Layout by José' })] })), {
        outlineMissing: () => missing,
      }).problems.map((p) => p.message);
    expect(withSet([])).toEqual([]);
    expect(withSet(['é']).join()).toMatch(/outlined set cannot draw/);
  });
  it('author, source, use, unknown keys', () => {
    refused(base({ credits: [credit({ author: '' })] }), /`author`/);
    refused(base({ credits: [credit({ source: 'http://example.com' })] }), /`source` is an https/);
    refused(base({ credits: [credit({ source: 'javascript:1' })] }), /`source` is an https/);
    refused(base({ credits: [credit({ use: 'free' })] }), /`use` is one of/);
    refused(base({ credits: [credit({ what: 'sound' })] }), /`what` is one of/);
    refused(base({ credits: [credit({ extra: 1 })] }), /unknown key `extra`/);
    expect(problems(base({ credits: [credit({ source: 'https://example.com/art' })] }))).toEqual(
      [],
    );
    refused(base({ credits: Array.from({ length: 17 }, () => credit()) }), /at most 16/);
  });
});

describe('the place check is derived from `reads` and fails closed', () => {
  const west = (reads: string[], reads_place: boolean) =>
    base({
      provider: 'western-astrology',
      reads,
      reads_place,
      nodes: [text({ text: { ptr: reads[0]?.replace('*', '0') ?? '/x' } })],
    });
  it('a pack that can read a place-derived field must declare reads_place: true', () => {
    refused(west(['/natal/houses'], false), /reads_place: true/);
    refused(west(['/natal/angles/0/longitude'], false), /reads_place: true/);
    refused(west(['/natal/bodies/*/house'], false), /reads_place: true/);
    refused(west(['/natal'], false), /reads_place: true/);
    refused(west(['/natal/bodies'], false), /reads_place: true/);
    refused(west(['/something/new'], false), /reads_place: true/);
    expect(problems(west(['/natal/houses'], true))).toEqual([]);
  });
  it('place-free fields of a gated provider pass without it, and a provider that is never gated needs nothing', () => {
    expect(problems(west(['/natal/bodies/*/longitude'], false))).toEqual([]);
    expect(problems(west(['/natal/bodies/*/sign', '/labels/bodies'], false))).toEqual([]);
    expect(
      problems(
        base({
          provider: 'bazi',
          reads: ['/anything/at/all'],
          nodes: [text({ text: { ptr: '/anything/at/all' } })],
        }),
      ),
    ).toEqual([]);
  });
  it('reads_place must be written', () => {
    const d = base();
    delete d.reads_place;
    refused(d, /`reads_place` is true or false/);
  });
});

describe('art, options, tables, reads, samples', () => {
  it('options: names, values, default', () => {
    refused(base({ options: { Bad: { values: ['a', 'b'], default: 'a' } } }), /option name/);
    refused(base({ options: { density: { values: ['a', 'b'], default: 'a' } } }), /option name/);
    refused(base({ options: { v: { values: ['a'], default: 'a' } } }), /2 to 8 distinct words/);
    refused(base({ options: { v: { values: ['a', 'b'], default: 'c' } } }), /default: one of them/);
    refused(
      base({ options: { v: { values: ['a', 'b'], default: 'a', extra: 1 } } }),
      /2 to 8 distinct words/,
    );
    refused(
      base({
        options: Object.fromEntries(
          Array.from({ length: 5 }, (_, i) => [`o${i}`, { values: ['a', 'b'], default: 'a' }]),
        ),
      }),
      /at most 4 options/,
    );
  });
  it('tables: names and literals', () => {
    refused(base({ tables: { Bad: {} } }), /new name/);
    refused(base({ tables: { v: { 'a b': 1 } } }), /plain key/);
    refused(base({ tables: { density: {} } }), /new name/);
    refused(base({ tables: { v: 'https://example.com/x' } }), /address/);
  });
  it('reads: patterns', () => {
    refused(base({ reads: [] }), /`reads` is a list of 1 to 200/);
    refused(base({ reads: ['kua'] }), /starts with \//);
    refused(base({ reads: ['/a/../b'] }), /plain key or `\*`/);
    refused(base({ reads: ['/__proto__'] }), /plain key or `\*`/);
    refused(base({ reads: ['/a/b/c/d/e/f/g/h/i'] }), /at most 8 segments/);
    refused(base({ reads: Array.from({ length: 201 }, (_, i) => `/k${i}`) }), /1 to 200/);
  });
  it('art budgets: items, paths, bytes, a number outside the box, a raster entry', () => {
    const art = (items: Record<string, unknown>) => ({
      './art.yaml': { schema: 'seshatlas/diagram-art/v1', items },
    });
    const credits = [
      { what: 'layout', licence: 'CC0-1.0', author: 'A', attribution: 'x', use: 'shared' },
      { what: 'art', licence: 'CC0-1.0', author: 'A', attribution: 'x', use: 'shared' },
    ];
    const item = (paths: unknown[], over: Doc = {}) => ({ box: [24, 24], paths, ...over });
    const path = (d: string) => ({ d, stroke: 'ink' });
    const ok = (items: Record<string, unknown>) => problems(base({ credits }), art(items));
    expect(ok({ a: item([path('M0 0L5 5Z')]) })).toEqual([]);
    expect(ok({ a: item(Array.from({ length: 64 }, () => path('M0 0L5 5Z'))) })).toEqual([]);
    expect(ok({ a: item(Array.from({ length: 65 }, () => path('M0 0L5 5Z'))) }).join()).toMatch(
      /at most 64/,
    );
    expect(
      ok(
        Object.fromEntries(
          Array.from({ length: 129 }, (_, i) => [`i${i}`, item([path('M0 0L5 5Z')])]),
        ),
      ).join(),
    ).toMatch(/at most 128/);
    expect(ok({ a: item([path('M0 0L99 99Z')]) }).join()).toMatch(/outside the box range/);
    expect(ok({ a: item([{ d: 'M0 0L5 5Z', image: 'a.png', stroke: 'ink' }]) }).join()).toMatch(
      /unknown key `image`/,
    );
    expect(ok({ a: item([{ d: 'M0 0L5 5Z', href: 'x', stroke: 'ink' }]) }).join()).toMatch(
      /unknown key `href`/,
    );
    expect(ok({ a: item([{ d: 'M0 0L5 5Z' }]) }).join()).toMatch(/fill or a stroke/);
    expect(ok({ a: item([{ d: 'M0 0L5 5Z', fill: 'red' }]) }).join()).toMatch(/not a tone/);
    expect(ok({ a: item([{ d: 'M0 0L5 5Z', stroke: 'ink', width: 0 }]) }).join()).toMatch(/width/);
    expect(ok({ a: { box: [0, 24], paths: [path('M0 0L5 5Z')] } }).join()).toMatch(/box/);
    expect(ok({ a: { box: [2000, 24], paths: [path('M0 0L5 5Z')] } }).join()).toMatch(/box/);
    expect(ok({ 'Bad Id': item([path('M0 0L5 5Z')]) }).join()).toMatch(/item id/);
    // a path of 3000 bytes x 6 in one item is over 16 KiB; 90 items of 3000 bytes are over 256 KiB
    const long = `M0 0${'L1 1'.repeat(300)}`;
    expect(long.length).toBeGreaterThan(1000);
    expect(ok({ a: item(Array.from({ length: 24 }, () => path(long))) }).join()).toMatch(
      /at most 16384/,
    );
    expect(
      ok(
        Object.fromEntries(
          Array.from({ length: 128 }, (_, i) => [
            `i${i}`,
            item(Array.from({ length: 6 }, () => path(long))),
          ]),
        ),
      ).join(),
    ).toMatch(/at most 262144|at most 8192|at most 16384/);
    expect(ART_LIMITS.bytesPerPack).toBe(262_144);
    expect(DIAGRAM_LIMITS.nodes).toBeLessThan(5000);
  });
  it('samples: a non-object, a reserved key, too large, and one the pack cannot draw', () => {
    const s = (v: unknown) => ({ './samples/a.json': v });
    expect(problems(base(), s({ kua: { number: 3 } }))).toEqual([]);
    refused(base(), /A sample is a JSON object/, s([1]));
    refused(base(), /reserved key/, s(JSON.parse('{"__proto__": {"x": 1}}')));
    refused(base(), /longer than 262144/, s({ pad: 'x'.repeat(300_000) }));
    refused(base(), /cannot draw this sample.*bad_type/, s({ kua: { number: 'seven' } }));
    refused(base(), /cannot draw this sample.*bad_type/, s({}));
    refused(
      base(),
      /at most 8/,
      Object.fromEntries(
        Array.from({ length: 9 }, (_, i) => [`./samples/s${i}.json`, { kua: { number: 1 } }]),
      ),
    );
  });
  it('a sample is drawn with every option value, and a failing value is named', () => {
    const doc = base({
      options: { v: { values: ['a', 'b'], default: 'a' } },
      nodes: [
        text({ text: fnx('if', fnx('eq', { var: 'v' }, 'a'), 'fine', { ptr: '/kua/number' }) }),
      ],
    });
    refused(doc, /"v":"b".*(bad_type|bad_text)/, {
      './samples/a.json': { kua: { number: 5 } },
    });
  });
  it('a sample is also drawn at every density: a broken branch of `full` is caught when the pack is loaded, not when it is exported', () => {
    const doc = base({
      nodes: [
        text({ key: 'a' }),
        text({
          key: 'b',
          text: { ptr: '/kua/number' },
          when: fnx('eq', { var: 'density' }, 'full'),
        }),
      ],
    });
    refused(doc, /"density":"full".*bad_type/, { './samples/a.json': { kua: { number: 5 } } });
    expect(problems(doc, { './samples/a.json': { kua: { number: 'x' } } }).join()).toMatch(
      /density/,
    );
  });
});
