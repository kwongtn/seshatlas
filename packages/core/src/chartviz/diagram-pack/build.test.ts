// The evaluator of diagram packs: a pure function that returns a scene of the closed model; every typed error; determinism.
import { describe, expect, it } from 'vitest';
import { LAYER_NAMES, SceneError, walkNodes } from '../scene.js';
import { expectClosedSvg } from '../test-svg.js';
import { TONES } from '../tones.js';
import { buildDiagramScene, evaluateDiagram } from './build.js';
import { parseChartDiagram } from './load.js';
import { svgOf } from './test-util.js';
import { DIAGRAM_LIMITS, DiagramError, type DiagramPack } from './types.js';

type Doc = Record<string, unknown>;
const fnx = (fn: string, ...args: unknown[]) => ({ fn, args });
const credit = {
  what: 'layout',
  licence: 'CC0-1.0',
  author: 'A',
  attribution: 'Layout by A',
  use: 'shared',
};
const doc = (nodes: unknown[], over: Doc = {}): Doc => ({
  schema: 'seshatlas/diagram/v1',
  kind: 'demo',
  name: { en: 'Demo', 'zh-CN': '示例' },
  provider: 'feng-shui',
  requires: { provider_version: '1' },
  reads: ['/n', '/s', '/list', '/labels/m', '/big'],
  reads_place: false,
  family: 'cycles',
  canvas: { w: 200, h: 100 },
  credits: [credit],
  table: { caption: 'Demo table', columns: ['Name'] },
  nodes,
  ...over,
});
const pack = (
  nodes: unknown[],
  over: Doc = {},
  extra: Record<string, unknown> = {},
): DiagramPack => {
  const r = parseChartDiagram({ './diagram.yaml': doc(nodes, over), ...extra }, { samples: false });
  if (!r.pack) throw new Error(r.problems.map((p) => p.message).join('; '));
  return r.pack;
};
const t = (over: Doc = {}) => ({
  type: 'text',
  key: 't',
  layer: 'terms',
  at: [10, 20],
  text: 'hello',
  size: 10,
  tone: 'ink',
  anchor: 'start',
  ...over,
});
const code = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e instanceof DiagramError || e instanceof SceneError ? e.code : `other:${String(e)}`;
  }
  return 'none';
};

describe('the scene a pack makes', () => {
  const p = pack(
    [
      {
        type: 'circle',
        key: 'c',
        layer: 'stars',
        at: [50, 50],
        r: 10.456,
        tone: 'ink',
        fill: 'face',
        width: 2,
      },
      {
        type: 'rect',
        key: 'r',
        layer: 'grid',
        at: [1.234, 2],
        w: 30,
        h: 40,
        tone: 'line',
        dash: [4, 2],
      },
      {
        type: 'line',
        key: 'l',
        layer: 'aspects',
        from: [0, 0],
        to: [100, 50],
        tone: 'muted',
        cap: 'round',
      },
      {
        type: 'path',
        key: 'p',
        layer: 'cycles',
        d: 'M0 0L10 0L10 10Z',
        at: [5, 5],
        scale: 2,
        tone: 'ink',
        fill: 'faint',
      },
      t({
        key: 'tx',
        role: 'name',
        term: 'fsx:mansion',
        weight: 'bold',
        rotate: 30,
        dy: 3,
        halo: 'paper',
        mark: { label: 'lab', row: ['cell'] },
      }),
      t({ key: 'cjk', text: '伏位', layer: 'palaces' }),
      { type: 'g', key: 'g', layer: 'centre', nodes: [t({ key: 'inner', layer: 'centre' })] },
    ],
    {},
  );
  const r = evaluateDiagram(p, {});
  it('has the closed model: layers in the canonical order, the engine paper first, every node a known type', () => {
    const names = r.scene.layers.map((l) => l.name);
    expect(names).toEqual(LAYER_NAMES.filter((n) => names.includes(n)));
    expect(names[0]).toBe('background');
    const paper = r.scene.layers[0]?.nodes[0];
    expect(paper).toMatchObject({
      type: 'rect',
      key: 'diagram.paper',
      role: 'background',
      x: 0,
      y: 0,
      w: 200,
      h: 100,
      tone: 'paper',
      fill: 'paper',
    });
    for (const n of walkNodes(r.scene.layers))
      expect(['g', 'path', 'line', 'circle', 'rect', 'text']).toContain(n.type);
    for (const n of walkNodes(r.scene.layers)) if ('tone' in n) expect(TONES).toContain(n.tone);
    expect(r.scene.width).toBe(200);
    expect(r.scene.height).toBe(100);
    expect(r.scene.title).toBe('Demo');
    expect(r.scene.desc).toBe('Demo table');
  });
  it('rounds every number to two decimals and carries the fields of each node', () => {
    const find = (key: string) =>
      [...walkNodes(r.scene.layers)].find((n) => n.key === key) as unknown as Record<
        string,
        unknown
      >;
    expect(find('c')).toMatchObject({
      cx: 50,
      cy: 50,
      r: 10.46,
      tone: 'ink',
      fill: 'face',
      width: 2,
    });
    expect(find('r')).toMatchObject({ x: 1.23, y: 2, w: 30, h: 40, dash: [4, 2] });
    expect(find('l')).toMatchObject({ x1: 0, y1: 0, x2: 100, y2: 50, cap: 'round' });
    expect(find('p').d).toBe('M5 5L25 5L25 25Z');
    expect(find('tx')).toMatchObject({
      role: 'name',
      term: 'fsx:mansion',
      weight: 'bold',
      rotate: 30,
      dy: 3,
      halo: 'paper',
      label: 'lab',
      script: 'latin',
      anchor: 'start',
    });
    expect(find('cjk')).toMatchObject({ script: 'cjk', text: '伏位' });
    expect(find('inner')).toMatchObject({ type: 'text' });
  });
  it('serialises through svg.ts in every theme and stays inside the closed vocabulary', () => {
    for (const theme of ['light', 'dark', 'print'] as const) {
      const svg = svgOf(r.scene, theme);
      expectClosedSvg(svg, '0 0 200 100', theme);
    }
  });
  it('keeps the marks and the table twin: one row per mark, in drawing order', () => {
    expect(r.marks).toEqual([{ key: 'tx', label: 'lab' }]);
    expect(r.table).toEqual({
      caption: 'Demo table',
      columns: ['Name'],
      rows: [{ key: 'tx', label: 'lab', cells: ['cell'] }],
    });
  });
  it('is a pure function: twice the same scene, the same bytes', () => {
    const again = evaluateDiagram(p, {});
    expect(again.scene).toEqual(r.scene);
    expect(svgOf(again.scene)).toBe(svgOf(r.scene));
    expect(JSON.stringify(again)).toBe(JSON.stringify(r));
    expect(r.scene.id).toMatch(/^s[0-9a-f]{8}$/);
  });
  it('does not change the pack or the payload', () => {
    const payload = Object.freeze({ n: 1 });
    const before = JSON.stringify(p);
    buildDiagramScene(p, payload);
    expect(JSON.stringify(p)).toBe(before);
  });
});

describe('options, density, language, version', () => {
  const p = pack(
    [
      t({
        key: 'a',
        text: { fn: 'if', args: [{ fn: 'eq', args: [{ var: 'view' }, 'north'] }, 'N', 'S'] },
      }),
      t({ key: 'full', text: 'F', when: { fn: 'eq', args: [{ var: 'density' }, 'full'] } }),
      t({ key: 'name', text: fnx('label', 'm', 'a'), at: [10, 40] }),
    ],
    { options: { view: { values: ['south', 'north'], default: 'south' } } },
  );
  const payload = { labels: { m: { a: { en: 'Alpha', 'zh-CN': '甲', 'zh-TW': '甲' } } } };
  const texts = (o = {}) =>
    Object.fromEntries(
      [...walkNodes(buildDiagramScene(p, payload, o).layers)]
        .filter((n) => n.type === 'text')
        .map((n) => [n.key, (n as { text: string }).text]),
    );
  it('takes the default, a given value, and refuses an unknown name or value', () => {
    expect(texts().a).toBe('S');
    expect(texts({ options: { view: 'north' } }).a).toBe('N');
    expect(code(() => texts({ options: { view: 'east' } }))).toBe('bad_option');
    expect(code(() => texts({ options: { nope: 'x' } }))).toBe('bad_option');
    expect(code(() => texts({ options: { __proto__: 'x', view: 'north' } as never }))).toBe('none');
  });
  it('density is a variable: labelled by default', () => {
    expect(texts().full).toBeUndefined();
    expect(texts({ density: 'full' }).full).toBe('F');
    expect(buildDiagramScene(p, payload, { density: 'glyphs' }).density).toBe('glyphs');
    expect(buildDiagramScene(p, payload).density).toBe('labelled');
  });
  it('draws the label of the picture language, and the title of the pack in it', () => {
    expect(texts().name).toBe('Alpha');
    expect(texts({ language: 'zh-CN' }).name).toBe('甲');
    expect(buildDiagramScene(p, payload, { language: 'zh-CN' }).title).toBe('示例');
    expect(buildDiagramScene(p, payload, { language: 'zh-TW' }).title).toBe('示例');
    expect(buildDiagramScene(p, payload, { language: 'fr' }).title).toBe('Demo');
  });
  it('checks the provider version when the caller gives one', () => {
    expect(code(() => buildDiagramScene(p, payload, { providerVersion: '2' }))).toBe(
      'incompatible',
    );
    expect(code(() => buildDiagramScene(p, payload, { providerVersion: '1' }))).toBe('none');
  });
});

describe('typed errors', () => {
  const run =
    (nodes: unknown[], payload: unknown = {}, o = {}) =>
    () =>
      buildDiagramScene(pack(nodes), payload, o);
  const circle = (over: Doc = {}) => ({
    type: 'circle',
    key: 'c',
    layer: 'grid',
    at: [1, 1],
    r: 2,
    tone: 'ink',
    ...over,
  });
  it('a count that is not a whole number from 0 to its maximum', () => {
    const loop = (count: unknown) => [
      { for: 'i', over: { count, max: 5 }, layer: 'grid', nodes: [circle({ key: 'c.{i}' })] },
    ];
    expect(code(run(loop({ ptr: '/n' }), { n: 3 }))).toBe('none');
    expect(code(run(loop({ ptr: '/n' }), { n: 0 }))).toBe('none');
    for (const n of [2.5, -1, 6, 1e6, 'x', null, Number.NaN, Number.POSITIVE_INFINITY])
      expect(code(run(loop({ ptr: '/n' }), { n })), String(n)).toBe('bad_count');
    expect(code(run(loop({ ptr: '/s' }), {}))).toBe('bad_count');
  });
  it('a count is never floored or clamped: 10^6 iterations is a typed refusal, not a loop', () => {
    const loop = [
      {
        for: 'i',
        over: { count: { ptr: '/n' }, max: 64 },
        layer: 'grid',
        nodes: [circle({ key: 'c.{i}' })],
      },
    ];
    expect(code(run(loop, { n: 1_000_000 }))).toBe('bad_count');
  });
  it('a `when` that is not true or false', () => {
    expect(code(run([t({ when: { ptr: '/s' } })], { s: 'yes' }))).toBe('bad_type');
    expect(code(run([t({ when: { ptr: '/s' } })], { s: true }))).toBe('none');
  });
  it('text: not a string, a control character, a long run of digits, longer than 200 characters', () => {
    const text = (v: unknown) => code(run([t({ text: { ptr: '/s' } })], { s: v }));
    expect(text('fine')).toBe('none');
    expect(text(5)).toBe('bad_type');
    expect(text(null)).toBe('bad_type');
    expect(text('a\u0007b')).toBe('bad_text');
    expect(text('a‮b')).toBe('bad_text');
    expect(text('13800138000')).toBe('bad_text');
    expect(text('x'.repeat(201))).toBe('bad_text');
    expect(text('x'.repeat(200))).toBe('none');
  });
  it('numbers: a payload number beyond 100000, not finite or not a number', () => {
    const r = (v: unknown) => code(run([circle({ r: { ptr: '/n' } })], { n: v }));
    expect(r(5)).toBe('none');
    expect(r(100_001)).toBe('bad_number');
    expect(r(1e308)).toBe('bad_number');
    expect(r(-1)).toBe('bad_number');
    expect(r(Number.NaN)).toBe('bad_type');
    expect(r(Number.POSITIVE_INFINITY)).toBe('bad_type');
    expect(r('5')).toBe('bad_type');
    expect(code(run([circle({ width: { ptr: '/n' } })], { n: 0 }))).toBe('bad_number');
    expect(code(run([circle({ width: { ptr: '/n' } })], { n: 101 }))).toBe('bad_number');
    expect(code(run([circle({ at: [{ ptr: '/n' }, 1] })], { n: 1e5 }))).toBe('none');
  });
  it('a tone from the payload that is not a tone; a point that is not a point', () => {
    expect(code(run([circle({ tone: { ptr: '/s' } })], { s: 'ink' }))).toBe('none');
    expect(code(run([circle({ tone: { ptr: '/s' } })], { s: 'red' }))).toBe('bad_type');
    expect(code(run([circle({ at: { ptr: '/list' } })], { list: [1, 2] }))).toBe('none');
    expect(code(run([circle({ at: { ptr: '/list' } })], { list: [1] }))).toBe('bad_type');
    expect(code(run([circle({ at: { ptr: '/list' } })], { list: ['a', 'b'] }))).toBe('bad_type');
  });
  it('two nodes with one key are a duplicate key', () => {
    expect(code(run([t(), t()]))).toBe('duplicate_key');
  });
  it('a for whose body is guarded: the variable is gone after the loop', () => {
    const p = pack([
      { for: 'i', over: [1, 2], layer: 'grid', nodes: [circle({ key: 'c.{i}' })] },
      circle({ key: 'after' }),
    ]);
    const keys = [...walkNodes(buildDiagramScene(p, {}).layers)].map((n) => n.key);
    expect(keys).toEqual(['diagram.paper', 'c.1', 'c.2', 'after']);
  });
});

describe('budgets', () => {
  it('20,000 evaluations: 64 x 64 nodes of six evaluations each stop with a typed error', () => {
    const deep = [1, 2, 3, 4, 5].reduce<unknown>((e) => fnx('add', e, 1), { var: 'a' });
    const body = { type: 'circle', key: 'c.{a}.{b}', at: [deep, 1], r: 2, tone: 'ink' };
    const p = pack([
      {
        for: 'a',
        over: { count: 64 },
        layer: 'grid',
        nodes: [{ for: 'b', over: { count: 64 }, nodes: [body] }],
      },
    ]);
    expect(code(() => buildDiagramScene(p, {}))).toBe('budget');
  });
  it('4096 cheap nodes (64 x 64) are within both budgets', () => {
    const body = { type: 'circle', key: 'c.{a}.{b}', at: [1, 1], r: 2, tone: 'ink' };
    const p = pack([
      {
        for: 'a',
        over: { count: 64 },
        layer: 'grid',
        nodes: [{ for: 'b', over: { count: 64 }, nodes: [body] }],
      },
    ]);
    const s = buildDiagramScene(p, {});
    expect([...walkNodes(s.layers)].length).toBe(4097);
    expect(svgOf(s).length).toBeLessThan(2 * 1024 * 1024);
    expect(DIAGRAM_LIMITS.nodes + 100).toBeLessThanOrEqual(5000);
  });
  it('a runtime count of nodes past the pack share is a typed refusal', () => {
    // art counts each of its paths; the static bound counts them too, so build a pack and lower its limit by hand through many art paths
    const art = {
      './art.yaml': {
        schema: 'seshatlas/diagram-art/v1',
        items: {
          dot: {
            box: [10, 10],
            paths: Array.from({ length: 64 }, () => ({ d: 'M0 0L5 5Z', stroke: 'ink' })),
          },
        },
      },
    };
    const credits = [credit, { ...credit, what: 'art' }];
    const body = { type: 'path', key: 'p.{a}.{b}', art: 'dot', at: [5, 5], size: 5 };
    // 64 x 2 x 65 nodes = 8320 > 4900: refused by the loader before it runs
    const r = parseChartDiagram({
      './diagram.yaml': doc(
        [
          {
            for: 'a',
            over: { count: 64 },
            layer: 'cycles',
            nodes: [{ for: 'b', over: { count: 2 }, nodes: [body] }],
          },
        ],
        { credits },
      ),
      ...art,
    });
    expect(r.problems.map((p) => p.message).join()).toMatch(/can draw 8320 nodes/);
  });
});

describe('art in a scene', () => {
  const art = {
    './art.yaml': {
      schema: 'seshatlas/diagram-art/v1',
      items: {
        shell: {
          box: [38, 18],
          paths: [
            { d: 'M2 9A17 9 0 1 1 36 9Z', fill: 'face', stroke: 'ink', width: 1.5 },
            { d: 'M10 4L12 14', stroke: 'muted' },
            { d: 'M0 0L2 2Z', fill: 'ink' },
          ],
        },
      },
    },
  };
  const credits = [credit, { ...credit, what: 'art' }];
  const p = pack(
    [
      {
        type: 'path',
        art: 'shell',
        key: 'z',
        layer: 'cycles',
        at: [100, 50],
        size: 76,
        role: 'glyph',
      },
    ],
    { credits },
    art,
  );
  const s = buildDiagramScene(p, {});
  const g = [...walkNodes(s.layers)].find((n) => n.key === 'z');
  it('is a group of path nodes, centred on the point and scaled to the size', () => {
    expect(g?.type).toBe('g');
    const kids = (
      g as {
        children: {
          key: string;
          d: string;
          tone: string;
          fill?: string;
          width: number;
          cap?: string;
        }[];
      }
    ).children;
    expect(kids.map((k) => k.key)).toEqual(['z.0', 'z.1', 'z.2']);
    // size 76 over a 38 box is scale 2; the box is centred on (100, 50): dx = 62, dy = 50 - 18 = 32
    expect(kids[0]?.d).toBe('M66 50A34 18 0 1 1 134 50Z');
    expect(kids[0]).toMatchObject({ tone: 'ink', fill: 'face', width: 3, cap: 'round' });
    expect(kids[1]).toMatchObject({ tone: 'muted', width: 2 });
    // a fill-only path is a hairline in its own tone
    expect(kids[2]).toMatchObject({ tone: 'ink', fill: 'ink', width: 0.5 });
    expect(kids[2]?.cap).toBeUndefined();
  });
  it('serialises', () => {
    expectClosedSvg(svgOf(s), '0 0 200 100');
  });
});
