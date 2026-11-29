// The three reference packs (the acceptance test of the grammar, chart-plugins.md 5.2): written before the grammar was frozen, all CC0,
// our own geometry, in packages/packs/examples/diagram/<name>/. Each is read through the real pack reader and `checkMethod`, drawn from its
// own samples AND from live provider output, held to a golden SVG byte for byte, and checked for what it must not do.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { BUILTIN, loadChartPack, REPO } from '../../providers/chart-data-test-util.js';
import { setEphemerisBackend } from '../../providers/ephemeris.js';
import { humanDesignFacts } from '../../providers/human-design.js';
import { brussels, brusselsInput } from '../../providers/human-design-test-util.js';
import { mesoamericanFacts } from '../../providers/mesoamerican.js';
import { zonedTimestamp } from '../../time.js';
import { fengShuiTestPayloads } from '../feng-shui-test-payloads.js';
import { outlineMissing } from '../outlines/index.js';
import { type Scene, type SceneNode, walkNodes } from '../scene.js';
import { expectClosedSvg } from '../test-svg.js';
import { buildDiagramScene, evaluateDiagram } from './build.js';
import { diagramCreditLine, diagramShareable } from './credits.js';
import {
  EXAMPLE_NAMES,
  EXAMPLES,
  GOLDEN,
  loadExample,
  loadExampleResult,
  svgOf,
} from './test-util.js';
import type { DiagramPack, Entry, Expr } from './types.js';

const NEUTRAL = ['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face'];
const nodesOf = (s: Scene): SceneNode[] => [...walkNodes(s.layers)];
const byKey = (s: Scene, prefix: string) => nodesOf(s).filter((n) => n.key.startsWith(prefix));
const read = (name: string, file: string) => readFileSync(join(EXAMPLES, name, file), 'utf8');

/** Every function name a pack's template calls, and the node types it draws. */
function usage(pack: DiagramPack): { fns: Set<string>; types: Set<string> } {
  const fns = new Set<string>();
  const types = new Set<string>();
  const walkExpr = (e: Expr | undefined): void => {
    if (!e) return;
    if (e.k === 'fn') {
      fns.add(e.fn);
      e.args.forEach(walkExpr);
    } else if (e.k === 'pair') {
      walkExpr(e.a);
      walkExpr(e.b);
    }
  };
  const walk = (entries: readonly Entry[]): void => {
    for (const e of entries) {
      walkExpr(e.when);
      if (e.kind === 'for') {
        if ('count' in e.over) walkExpr(e.over.count);
        walk(e.nodes);
        continue;
      }
      const n = e.node;
      types.add(n.type);
      for (const v of Object.values(n)) {
        if (v && typeof v === 'object' && 'k' in v) walkExpr(v as Expr);
      }
      if (n.mark) {
        walkExpr(n.mark.label);
        n.mark.row.forEach(walkExpr);
      }
      if (n.type === 'g') walk(n.nodes);
    }
  };
  walk(pack.entries);
  return { fns, types };
}

afterEach(() => setEphemerisBackend(null));

describe.each(EXAMPLE_NAMES)('the example pack %s', (name) => {
  it('is read through the real pack reader and checkMethod with no error and no warning, and every file is listed in `data:`', async () => {
    const { method, warnings } = await loadExampleResult(name);
    expect(warnings).toEqual([]);
    expect(method.manifest.adapter).toBe('chart-diagram');
    expect(method.manifest.input_kind).toBe('chart');
    expect(method.manifest.license?.spdx).toBe('CC0-1.0');
    const listed = (method.manifest.data ?? []).map((f) => f.replace(/^\.\//, '')).sort();
    const onDisk = [
      ...readdirSync(join(EXAMPLES, name)).filter(
        (f) => /\.(ya?ml|json)$/.test(f) && f !== 'method.yaml',
      ),
      ...readdirSync(join(EXAMPLES, name, 'samples')).map((f) => `samples/${f}`),
    ].sort();
    expect(listed).toEqual(onDisk);
    expect(readdirSync(join(EXAMPLES, name))).toContain('ATTRIBUTION.md');
  });
  it('is CC0, shareable, and its credit line is plain ASCII and a single line', async () => {
    const { pack } = await loadExample(name);
    expect(pack.credits.length).toBeGreaterThan(0);
    for (const c of pack.credits) expect(c).toMatchObject({ licence: 'CC0-1.0', use: 'shared' });
    expect(diagramShareable(pack.credits)).toBe(true);
    const line = diagramCreditLine({ id: 'diagram-x', version: '1.0.0' }, pack.credits);
    expect(line).toMatch(/^[\x20-\x7e]+$/);
    expect(line.length).toBeLessThan(DIAGRAM_CREDIT_MAX);
    expect(pack.family).toBe('cycles');
  });
  it('is never called by the conventional trademarked name, and carries no URL', () => {
    for (const f of ['diagram.yaml', 'method.yaml', 'ATTRIBUTION.md']) {
      expect(read(name, f), f).not.toMatch(/body\s*graph/i);
      expect(read(name, f), f).not.toMatch(/https?:\/\//i);
    }
  });
  it('draws with the neutral tones only: no hue, in any sample, option, density or language', async () => {
    const { pack } = await loadExample(name);
    const tones = new Set<string>();
    for (const sample of Object.values(pack.samples))
      for (const density of ['glyphs', 'labelled', 'full'] as const)
        for (const language of ['en', 'zh-CN']) {
          const variants = Object.entries(pack.options).flatMap(([o, row]) =>
            row.values.map((v) => ({ [o]: v })),
          );
          for (const options of variants.length ? variants : [{}]) {
            const s = buildDiagramScene(pack, sample, { density, language, options });
            for (const n of nodesOf(s)) {
              if ('tone' in n) tones.add(n.tone);
              if ('fill' in n && n.fill) tones.add(n.fill);
              if ('halo' in n && n.halo) tones.add(n.halo);
            }
          }
        }
    expect([...tones].filter((t) => !NEUTRAL.includes(t))).toEqual([]);
  });
  it('is deterministic and inside the closed vocabulary for every sample in every theme', async () => {
    const { pack } = await loadExample(name);
    for (const [sample, payload] of Object.entries(pack.samples))
      for (const theme of ['light', 'dark', 'print'] as const) {
        const a = svgOf(buildDiagramScene(pack, payload), theme);
        expect(svgOf(buildDiagramScene(pack, payload), theme), `${sample} ${theme}`).toBe(a);
        const s = buildDiagramScene(pack, payload);
        expectClosedSvg(a, `0 0 ${s.width} ${s.height}`, `${name} ${sample} ${theme}`);
      }
  });
  it('has the table twin: a row for every mark, with a cell for every column', async () => {
    const { pack } = await loadExample(name);
    for (const payload of Object.values(pack.samples)) {
      const r = evaluateDiagram(pack, payload);
      expect(r.table.rows.map((x) => x.key)).toEqual(r.marks.map((m) => m.key));
      for (const row of r.table.rows) expect(row.cells).toHaveLength(pack.table.columns.length);
    }
  });
});

const DIAGRAM_CREDIT_MAX = 400;

// ---- goldens ------------------------------------------------------------------------------------------------------------------------

describe('golden files of the example packs (their own samples; the goldens live here because the pack reader refuses SVG in a pack)', () => {
  const cases: [
    pack: string,
    sample: string,
    label: string,
    theme: 'light' | 'dark' | 'print',
    opts: Record<string, unknown>,
  ][] = [
    ['maya-numerals', 'typical', 'default', 'light', {}],
    ['maya-numerals', 'typical', 'default', 'dark', {}],
    ['maya-numerals', 'typical', 'default', 'print', {}],
    ['maya-numerals', 'extremes', 'default', 'light', {}],
    ['feng-shui-compass', 'kua4', 'south-up-labelled', 'light', {}],
    ['feng-shui-compass', 'kua4', 'south-up-labelled', 'dark', {}],
    ['feng-shui-compass', 'kua4', 'south-up-labelled', 'print', {}],
    [
      'feng-shui-compass',
      'kua4',
      'north-up-full',
      'light',
      { density: 'full', options: { orientation: 'north_up' } },
    ],
    ['feng-shui-compass', 'kua4', 'south-up-glyphs', 'light', { density: 'glyphs' }],
    ['feng-shui-compass', 'kua4', 'south-up-zh-CN', 'light', { language: 'zh-CN' }],
    ['feng-shui-compass', 'unavailable', 'default', 'light', {}],
    ['human-design-centres', 'brussels', 'labelled', 'light', {}],
    ['human-design-centres', 'brussels', 'labelled', 'dark', {}],
    ['human-design-centres', 'brussels', 'labelled', 'print', {}],
    ['human-design-centres', 'brussels', 'full', 'light', { density: 'full' }],
    ['human-design-centres', 'none', 'labelled', 'light', {}],
  ];
  for (const [name, sample, label, theme, opts] of cases)
    it(`${name} ${sample} (${label}) in the ${theme} theme is the golden file, byte for byte, twice`, async () => {
      const { pack } = await loadExample(name);
      const make = () => svgOf(buildDiagramScene(pack, pack.samples[sample], opts), theme);
      const out = make();
      await expect(out).toMatchFileSnapshot(
        join(GOLDEN, `${name}.${sample}.${label}.${theme}.svg`),
      );
      expect(make()).toBe(out);
    });
});

// ---- Maya numerals ------------------------------------------------------------------------------------------------------------------

describe('maya-numerals: bar-and-dot numerals from a number (needs div, mod, for, in, lookup, fmt and art)', () => {
  let pack: DiagramPack;
  beforeAll(async () => {
    pack = (await loadExample('maya-numerals')).pack;
  });
  const POS = ['baktun', 'katun', 'tun', 'winal', 'kin'] as const;
  const lc = (b: number, k: number, t: number, w: number, n: number) => ({
    long_count: { baktun: b, katun: k, tun: t, winal: w, kin: n },
  });

  it('uses the grammar it was written to test', () => {
    const { fns, types } = usage(pack);
    for (const f of ['div', 'mod', 'in', 'lookup', 'fmt', 'sub', 'add', 'mul', 'eq'])
      expect(fns.has(f), f).toBe(true);
    for (const f of ['lt', 'gt']) expect(fns.has(f)).toBe(false);
    expect(types).toEqual(new Set(['line', 'text', 'path', 'rect', 'circle']));
    expect(Object.keys(pack.art)).toEqual(['shell']);
    expect(pack.reads.map((r) => r.join('/'))).toEqual(['long_count/*']);
  });
  it('draws a numeral with floor(v / 5) bars and v mod 5 dots, and a shell for zero, for every value 0 to 19 at every position', () => {
    for (const p of POS)
      for (let v = 0; v <= 19; v++) {
        const payload = lc(1, 2, 3, 4, 5);
        (payload.long_count as Record<string, number>)[p] = v;
        const s = buildDiagramScene(pack, payload);
        expect(byKey(s, `lc.bar.${p}.`).length, `${p} ${v} bars`).toBe(Math.floor(v / 5));
        expect(byKey(s, `lc.dot.${p}.`).length, `${p} ${v} dots`).toBe(v % 5);
        expect(byKey(s, `lc.zero.${p}`).length > 0, `${p} ${v} shell`).toBe(v === 0);
        const num = nodesOf(s).find((n) => n.key === `lc.number.${p}`);
        expect(num).toMatchObject({ text: String(v) });
      }
  });
  it('draws nothing for a value outside 0 to 19 and never rounds, clamps or guesses', () => {
    for (const v of [20, 25, 100, -1, 3.5, 0.5, 19.5]) {
      const s = buildDiagramScene(pack, lc(1, 2, 3, 4, v));
      expect(
        byKey(s, 'lc.bar.kin.').length +
          byKey(s, 'lc.dot.kin.').length +
          byKey(s, 'lc.zero.kin').length,
        String(v),
      ).toBe(0);
    }
  });
  it('puts dots above the bars, centred on one axis, and the bars in one column', () => {
    const s = buildDiagramScene(pack, lc(0, 0, 0, 0, 17)); // 3 bars, 2 dots
    const bars = byKey(s, 'lc.bar.kin.') as Extract<SceneNode, { type: 'rect' }>[];
    const dots = byKey(s, 'lc.dot.kin.') as Extract<SceneNode, { type: 'circle' }>[];
    expect(bars.map((b) => b.x)).toEqual([101, 101, 101]);
    expect(bars.map((b) => b.y)).toEqual([332, 321, 310]);
    expect(dots.map((d) => d.cx)).toEqual([115.25, 124.75]);
    expect(Math.max(...dots.map((d) => d.cy))).toBeLessThan(Math.min(...bars.map((b) => b.y)));
  });
  it("the zero shell is the pack's art: a group of two paths, centred in its row", () => {
    const s = buildDiagramScene(pack, lc(0, 1, 1, 1, 1));
    const shell = nodesOf(s).find((n) => n.key === 'lc.zero.baktun');
    expect(shell?.type).toBe('g');
    expect((shell as { children: unknown[] }).children).toHaveLength(2);
  });
  it('reads LIVE provider output: the Long Count of real dates, with the numerals of its numbers', async () => {
    const chart = await loadChartPack(BUILTIN('mesoamerican-default'));
    const tz = 'Asia/Kuala_Lumpur';
    for (const date of [
      '2012-12-21',
      '2026-11-29',
      '1987-07-26',
      '2000-01-01',
      '1950-06-15',
      '1905-03-04',
    ]) {
      const payload = structuredClone(
        mesoamericanFacts(
          {
            occurred_at: '2026-11-25T12:00:00+08:00',
            tz,
            birth: { datetime: zonedTimestamp(`${date}T12:00`, tz), tz, time_known: 'exact' },
          },
          { chart_data: chart.data, chart_pack: chart.ref },
        ),
      );
      const s = buildDiagramScene(pack, payload, { providerVersion: '1' });
      for (const p of POS) {
        const v = payload.long_count[p];
        if (v > 19) continue;
        expect(byKey(s, `lc.bar.${p}.`).length, `${date} ${p}`).toBe(Math.floor(v / 5));
        expect(byKey(s, `lc.dot.${p}.`).length, `${date} ${p}`).toBe(v % 5);
        expect(byKey(s, `lc.zero.${p}`).length > 0, `${date} ${p}`).toBe(v === 0);
      }
    }
    // 2012-12-21 is 13.0.0.0.0: one shell for each of the four lower positions
    const s = buildDiagramScene(
      pack,
      mesoamericanFacts(
        {
          occurred_at: '2026-11-25T12:00:00+08:00',
          tz,
          birth: { datetime: zonedTimestamp('2012-12-21T12:00', tz), tz, time_known: 'exact' },
        },
        { chart_data: chart.data, chart_pack: chart.ref },
      ),
    );
    expect(
      ['katun', 'tun', 'winal', 'kin'].map((p) => byKey(s, `lc.zero.${p}`).length > 0),
    ).toEqual([true, true, true, true]);
  });
  it("prints the provider's number and names only, never a computed one", () => {
    const s = buildDiagramScene(pack, lc(13, 6, 7, 10, 3));
    const texts = nodesOf(s)
      .filter((n) => n.type === 'text')
      .map((n) => (n as { text: string }).text);
    expect(texts).toEqual(['Baktun', '13', 'Katun', '6', 'Tun', '7', 'Winal', '10', 'Kin', '3']);
  });
});

// ---- Feng Shui compass ----------------------------------------------------------------------------------------------------------------------

describe('feng-shui-compass: an eight-sector compass from kua.mansions with a view option (needs for, lookup, polar, label, if, eq, when)', () => {
  let pack: DiagramPack;
  let live: Awaited<ReturnType<typeof fengShuiTestPayloads>>;
  beforeAll(async () => {
    pack = (await loadExample('feng-shui-compass')).pack;
    live = await fengShuiTestPayloads();
  });
  const texts = (s: Scene, prefix: string) =>
    byKey(s, prefix).map((n) => (n as { text: string }).text);
  const at = (s: Scene, key: string) =>
    nodesOf(s).find((n) => n.key === key) as { x: number; y: number };

  it('uses the grammar it was written to test', () => {
    const { fns } = usage(pack);
    for (const f of ['polar', 'lookup', 'label', 'if', 'eq', 'not', 'fmt', 'add', 'mul'])
      expect(fns.has(f), f).toBe(true);
    expect(Object.keys(pack.options)).toEqual(['orientation']);
    expect(pack.options.orientation?.default).toBe('south_up');
  });
  it("its samples are the repo's own vectors, computed by the provider (a drift in the provider shows here)", () => {
    expect(pack.samples.kua4).toEqual({
      kua: live.kua4.kua,
      labels: { mansion: live.kua4.labels.mansion },
    });
    expect(pack.samples.unavailable).toEqual({ kua: live.fs2.kua, labels: { mansion: {} } });
  });
  it('draws the eight mansions of live payloads at the compass points the payload gives them', () => {
    for (const payload of [live.kua4, live.kua8, live.kua4Plate]) {
      const s = buildDiagramScene(pack, payload, { providerVersion: '1' });
      expect(texts(s, 'sector.letter.')).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
      const mansions = payload.kua.status === 'ok' ? payload.kua.mansions : [];
      expect(texts(s, 'sector.name.')).toEqual(
        mansions.map((m) => payload.labels.mansion[m.id]?.en),
      );
      expect(evaluateDiagram(pack, payload).table.rows).toHaveLength(8);
    }
  });
  it('South is at the top in south_up (the default) and North in north_up; East is on the left in south_up', () => {
    const south = buildDiagramScene(pack, live.kua4);
    const north = buildDiagramScene(pack, live.kua4, { options: { orientation: 'north_up' } });
    // sector letters sit at radius 122 from (150, 150)
    expect(at(south, 'sector.letter.4')).toMatchObject({ x: 150, y: 28 }); // S at the top
    expect(at(south, 'sector.letter.0')).toMatchObject({ x: 150, y: 272 }); // N at the bottom
    expect(at(south, 'sector.letter.2').x).toBeLessThan(150); // E on the left
    expect(at(north, 'sector.letter.0')).toMatchObject({ x: 150, y: 28 });
    expect(at(north, 'sector.letter.4')).toMatchObject({ x: 150, y: 272 });
    expect(at(north, 'sector.letter.2').x).toBeGreaterThan(150);
    expect(texts(south, 'top.note')).toEqual(['South at top']);
    expect(texts(north, 'top.note')).toEqual(['North at top']);
  });
  it('the density switches the words: glyphs only the letters, labelled the names, full the names and the direction words', () => {
    const g = buildDiagramScene(pack, live.kua4, { density: 'glyphs' });
    const l = buildDiagramScene(pack, live.kua4, { density: 'labelled' });
    const f = buildDiagramScene(pack, live.kua4, { density: 'full' });
    expect([byKey(g, 'sector.name.').length, byKey(g, 'sector.word.').length]).toEqual([0, 0]);
    expect([byKey(l, 'sector.name.').length, byKey(l, 'sector.word.').length]).toEqual([8, 0]);
    expect([byKey(f, 'sector.name.').length, byKey(f, 'sector.word.').length]).toEqual([8, 8]);
    expect(texts(f, 'sector.word.')).toEqual([
      'North',
      'Northeast',
      'East',
      'Southeast',
      'South',
      'Southwest',
      'West',
      'Northwest',
    ]);
  });
  it("names in the language of the picture, from the payload's own labels", () => {
    const zh = buildDiagramScene(pack, live.kua4, { language: 'zh-CN' });
    expect(texts(zh, 'sector.name.')).toEqual([
      '生气',
      '绝命',
      '延年',
      '伏位',
      '天医',
      '五鬼',
      '六煞',
      '祸害',
    ]);
    const tw = buildDiagramScene(pack, live.kua4, { language: 'zh-TW' });
    expect(texts(tw, 'sector.name.')[0]).toBe('生氣');
    expect(zh.title).toBe('八个方位（示例）');
  });
  it('has an absent branch: a payload with no Kua block draws the empty ring and one word, and no rows', () => {
    for (const payload of [live.fs2, live.fs2Year, live.fs2Date]) {
      const r = evaluateDiagram(pack, payload);
      expect(byKey(r.scene, 'sector.')).toEqual([]);
      expect(texts(r.scene, 'centre.absent')).toEqual(['Not available']);
      expect(byKey(r.scene, 'centre.number')).toEqual([]);
      expect(byKey(r.scene, 'ring.').length).toBe(10);
      expect(r.table.rows).toEqual([]);
    }
  });
  it('reads no place and says so: reads_place false, and the pack reads only the Kua block and the mansion names', () => {
    expect(pack.readsPlace).toBe(false);
    expect(pack.reads.map((r) => `/${r.join('/')}`).sort()).toEqual([
      '/kua/mansions/*/direction',
      '/kua/mansions/*/id',
      '/kua/number',
      '/kua/status',
      '/labels/mansion',
    ]);
  });
});

// ---- Human Design: nine centres, 36 channels ---------------------------------------------------------------------------------------------

describe('human-design-centres: a neutral nine-centre, 36-channel diagram, our own geometry (needs for, in, index, lookup, tables)', () => {
  let pack: DiagramPack;
  beforeAll(async () => {
    pack = (await loadExample('human-design-centres')).pack;
  });
  const dirYaml = parse(read('human-design-centres', 'diagram.yaml')) as {
    tables: {
      pos: Record<string, [number, number]>;
      ids: Record<string, string>;
      geo: Record<string, number[]>;
    };
    nodes: { over: string[] }[];
  };
  const hd = join(REPO, 'packages/packs/methods/human-design-default');
  const channels = (
    parse(readFileSync(join(hd, 'channels.yaml'), 'utf8')) as {
      tables: { default: { channels: string[] } };
    }
  ).tables.default.channels;
  const centres = (
    parse(readFileSync(join(hd, 'centres.yaml'), 'utf8')) as {
      tables: { default: { centres: { id: string; gates: number[] }[] } };
    }
  ).tables.default.centres;
  const gateCentre = new Map(centres.flatMap((c) => c.gates.map((g) => [g, c.id] as const)));
  const RC = 22;

  it('uses the grammar it was written to test', () => {
    const { fns, types } = usage(pack);
    for (const f of ['in', 'index', 'lookup', 'fmt', 'if', 'not', 'eq'])
      expect(fns.has(f), f).toBe(true);
    expect(types).toEqual(new Set(['circle', 'text', 'line']));
    expect(Object.keys(pack.tables)).toEqual(['pos', 'ids', 'geo']);
  });
  it('its 36 channels are exactly the channels of the built-in Human Design pack, in the same order', () => {
    expect(channels).toHaveLength(36);
    expect(Object.keys(dirYaml.tables.geo)).toEqual(channels);
    expect(dirYaml.nodes[1]?.over).toEqual(channels);
    expect(Object.values(dirYaml.tables.ids)).toEqual(centres.map((c) => c.id));
  });
  it("every channel line starts and ends on the two centres its two gates belong to (derived from the pack's centres.yaml)", () => {
    for (const c of channels) {
      const [a, b] = c.split('-').map(Number) as [number, number];
      const ids = Object.fromEntries(
        Object.entries(dirYaml.tables.ids).map(([n, id]) => [id, Number(n)]),
      );
      const na = ids[gateCentre.get(a) as string] as number;
      const nb = ids[gateCentre.get(b) as string] as number;
      expect(na, c).not.toBe(nb);
      const g = dirYaml.tables.geo[c] as number[];
      const pa = dirYaml.tables.pos[String(na)] as [number, number];
      const pb = dirYaml.tables.pos[String(nb)] as [number, number];
      // a line leaves the edge of one centre's circle (radius RC) and arrives on the edge of the other's; the pair is stored either way round
      const d = (i: number, p: [number, number]) =>
        Math.hypot((g[i] as number) - p[0], (g[i + 1] as number) - p[1]);
      const forward = Math.abs(d(0, pa) - RC) < 0.05 && Math.abs(d(2, pb) - RC) < 0.05;
      const reverse = Math.abs(d(0, pb) - RC) < 0.05 && Math.abs(d(2, pa) - RC) < 0.05;
      expect(forward || reverse, `${c}: ends not on the circles of its two centres`).toBe(true);
    }
  });
  it("its sample is the provider's own output for the Brussels 1992 vector (a drift in the provider shows here)", async () => {
    const chart = await loadChartPack(BUILTIN('human-design-default'));
    setEphemerisBackend(brussels());
    const p = humanDesignFacts(brusselsInput(), { chart_data: chart.data, chart_pack: chart.ref });
    expect(pack.samples.brussels).toEqual({ centres: p.centres, channels: p.channels });
  });
  it('draws a listed channel as a solid line and every other as a dashed one; a listed centre has a second ring', async () => {
    const chart = await loadChartPack(BUILTIN('human-design-default'));
    setEphemerisBackend(brussels());
    const p = humanDesignFacts(brusselsInput(), { chart_data: chart.data, chart_pack: chart.ref });
    const s = buildDiagramScene(pack, p, { providerVersion: '1' });
    const lines = nodesOf(s).filter((n) => n.type === 'line') as Extract<
      SceneNode,
      { type: 'line' }
    >[];
    expect(lines).toHaveLength(36);
    expect(
      lines
        .filter((l) => l.dash === undefined)
        .map((l) => l.key)
        .sort(),
    ).toEqual(p.channels.map((c) => `hd.channel.${c}`).sort());
    expect(lines.filter((l) => l.dash !== undefined)).toHaveLength(36 - p.channels.length);
    const rings = byKey(s, 'hd.centre.ring.').map((n) => n.key.replace('hd.centre.ring.', ''));
    expect(rings.sort()).toEqual(p.centres.map((c) => c.replace('centre-', '')).sort());
    const rows = evaluateDiagram(pack, p).table.rows;
    expect(rows).toHaveLength(9 + 36);
    expect(rows.filter((r) => r.cells[2] === 'Defined')).toHaveLength(
      p.centres.length + p.channels.length,
    );
    expect(rows.filter((r) => r.cells[2] === 'Not defined')).toHaveLength(
      45 - p.centres.length - p.channels.length,
    );
  });
  it('NEUTRAL: no colour and no weight marks a listed channel or centre; only a pattern (dash, a second ring) and a word do', async () => {
    const all = (payload: unknown) => buildDiagramScene(pack, payload, { density: 'full' });
    const withAll = all({ centres: Object.values(dirYaml.tables.ids), channels });
    const withNone = all({ centres: [], channels: [] });
    const withSome = all(pack.samples.brussels);
    const look = (s: Scene, type: string, keyPrefix: string) =>
      new Set(
        nodesOf(s)
          .filter((n) => n.type === type && n.key.startsWith(keyPrefix))
          .map((n) =>
            JSON.stringify({
              tone: (n as { tone: string }).tone,
              fill: (n as { fill?: string }).fill,
              width: (n as { width?: number }).width,
            }),
          ),
      );
    for (const s of [withAll, withNone, withSome]) {
      // one look for every channel line and every centre circle, whatever the payload says
      expect(look(s, 'line', 'hd.channel.')).toEqual(
        new Set([JSON.stringify({ tone: 'line.strong', width: 1.5 })]),
      );
      const circles = look(s, 'circle', 'hd.centre.');
      const outer = JSON.stringify({ tone: 'line.strong', fill: 'face', width: 1.5 });
      const ring = JSON.stringify({ tone: 'line.strong', width: 1.5 });
      expect(circles.has(outer)).toBe(true);
      for (const c of circles) expect([outer, ring]).toContain(c);
    }
    const tones = new Set<string>();
    for (const s of [withAll, withNone, withSome])
      for (const n of nodesOf(s)) {
        if ('tone' in n) tones.add(n.tone);
        if ('fill' in n && n.fill) tones.add(n.fill);
        if ('halo' in n && n.halo) tones.add(n.halo);
      }
    expect([...tones].sort()).toEqual(['face', 'ink', 'line.strong', 'muted', 'paper']);
    // every channel is drawn solid when listed and dashed when not: the dash is the only difference between the two payloads' lines
    const dashes = (s: Scene) =>
      nodesOf(s)
        .filter((n) => n.type === 'line')
        .map((n) => (n as { dash?: readonly number[] }).dash);
    expect(dashes(withAll).every((d) => d === undefined)).toBe(true);
    expect(dashes(withNone).every((d) => JSON.stringify(d) === '[4,3]')).toBe(true);
  });
  it('draws all 36 channels and nine centres even for an empty payload, and a label only at full density', () => {
    const s = buildDiagramScene(pack, { centres: [], channels: [] });
    expect(byKey(s, 'hd.channel.off.')).toHaveLength(36);
    expect(byKey(s, 'hd.centre.ring.')).toHaveLength(0);
    expect(byKey(s, 'hd.channel.label.')).toHaveLength(0);
    expect(
      byKey(
        buildDiagramScene(pack, { centres: [], channels: [] }, { density: 'full' }),
        'hd.channel.label.',
      ),
    ).toHaveLength(36);
  });
  it('reads only the two lists, and no place', () => {
    expect(pack.reads.map((r) => `/${r.join('/')}`)).toEqual(['/centres', '/channels']);
    expect(pack.readsPlace).toBe(false);
  });
});

describe('the shipped examples can be saved as outlined text in every language', () => {
  // The words a picture draws as text, not only the credit line: an example whose zh name has a character outside the closed outlined
  // set is refused by the export for outlined text (OUTLINE_MISSING_GLYPH), and that is a bad example for a person who copies it.
  // The samples carry zh-CN payload labels, so the drawn text is checked against the Simplified set; the pack's own zh-TW name is
  // checked against the Traditional set (the kind's names are drawn as the header by the export).
  it.each(EXAMPLE_NAMES)(
    '%s: every character it draws, in each density, is in the outlined set',
    async (name) => {
      const { pack } = await loadExample(name);
      const missing = new Set<string>();
      for (const sample of Object.values(pack.samples))
        for (const language of ['en', 'zh-CN'] as const)
          for (const density of ['glyphs', 'labelled', 'full'] as const) {
            const scene = buildDiagramScene(pack, sample, { language, density });
            for (const n of walkNodes(scene.layers))
              if (n.type === 'text') for (const c of outlineMissing(n.text, 'sc')) missing.add(c);
          }
      // The kind's own name is drawn by the export as its header, in the picture's language.
      const nameIn = (lang: string) =>
        typeof pack.name === 'string' ? '' : (pack.name[lang] ?? '');
      for (const c of outlineMissing(nameIn('zh-CN'), 'sc')) missing.add(c);
      for (const c of outlineMissing(nameIn('zh-TW'), 'tc')) missing.add(c);
      expect([...missing]).toEqual([]);
    },
  );
});
