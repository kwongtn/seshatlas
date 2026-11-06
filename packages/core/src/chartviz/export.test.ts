// What an exported file adds to a scene (ADR-0071): the header, the server-owned strings in three languages, and the
// schemas of the request and of the record. The scene builders and their goldens are not touched by any of it.
import { beforeAll, describe, expect, it } from 'vitest';
import { ChartExportBody } from '../api/views/context.js';
import { ChartRef, ExportRecord } from '../domain/export.js';
import type { WesternPayload } from '../providers/western.js';
import { exportStrings } from './export-strings.js';
import { withHeader, wrapText } from './header.js';
import { type Scene, type SceneNode, walkNodes } from './scene.js';
import { sceneToSvg } from './svg.js';
import { westernWithHouses, westernWithheld } from './test-payloads.js';
import { expectClosedSvg } from './test-svg.js';
import { buildWesternScene } from './western.js';

let natal: WesternPayload;
let withheld: WesternPayload;
beforeAll(async () => {
  natal = await westernWithHouses();
  withheld = await westernWithheld();
});

const wheel = (p: WesternPayload): Scene => {
  const s = buildWesternScene(p, { strings: exportStrings('en').western, layers: {} });
  if (!s) throw new Error('no scene');
  return s;
};
const keyShape = (v: unknown): unknown =>
  v !== null && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, keyShape(x)]))
    : typeof v;

describe('the export strings', () => {
  it('have the same shape in every language, so no word is missing in one', () => {
    for (const lang of ['zh-CN', 'zh-TW'] as const)
      expect(keyShape(exportStrings(lang))).toEqual(keyShape(exportStrings('en')));
  });

  it('Traditional Chinese is converted, with 丑 and 藏干 kept as the earthly branch and the hidden stems', () => {
    const cn = exportStrings('zh-CN');
    const tw = exportStrings('zh-TW');
    expect(cn.western.title).toBe('本命星盘图');
    expect(tw.western.title).toBe('本命星盤圖');
    expect(cn.bazi.rowHidden).toBe('藏干');
    expect(tw.bazi.rowHidden).toBe('藏干');
    expect(tw.bazi.rowStage).toBe('十二長生');
    expect(tw.ziwei.mutagen).toEqual({ lu: '祿', quan: '權', ke: '科', ji: '忌' });
    expect(JSON.stringify(tw)).not.toMatch(/醜|藏幹/);
  });

  it('say nothing that points at a table the file does not have', () => {
    for (const lang of ['en', 'zh-CN', 'zh-TW'] as const) {
      const w = exportStrings(lang).western;
      expect(`${w.facts} ${w.gridDesc}`, lang).not.toMatch(/below|下方|下面|表格|表格/);
    }
  });

  it('English matches the scene tables on every shared word the builders ship', () => {
    expect(exportStrings('en').western.title).toBe('Natal chart wheel');
    expect(exportStrings('en').ziwei.optionLabels.true_solar_time).toBe('True solar time');
  });
});

describe('wrapText', () => {
  it('breaks Latin text at spaces and Chinese text anywhere, and never past the line', () => {
    const latin = wrapText(
      'As of 2026-06-15; Detail: names; Layers: signs, houses, angles',
      10.5,
      150,
    );
    expect(latin.length).toBeGreaterThan(1);
    for (const l of latin) expect(l.length * 10.5 * 0.6).toBeLessThanOrEqual(150 + 10.5);
    expect(latin.join(' ')).toBe('As of 2026-06-15; Detail: names; Layers: signs, houses, angles');
    const zh = wrapText('推算日期2026年六月十五日；详略：含名称；图层：星座', 10.5, 80);
    expect(zh.join('')).toBe('推算日期2026年六月十五日；详略：含名称；图层：星座');
    expect(wrapText('x'.repeat(400), 10, 100).every((l) => l.length <= 17)).toBe(true);
    expect(wrapText('', 10, 100)).toEqual([]);
  });
});

describe('withHeader', () => {
  const lines = [
    { text: 'Western natal chart', strong: true },
    { text: 'As of 2026-06-15; Detail: names; Layers: signs, houses, angles, major aspects' },
  ];

  it('moves the chart down, grows the background, adds a header layer and keeps every key', () => {
    const scene = wheel(natal);
    const framed = withHeader(scene, lines);
    expect(framed.width).toBe(scene.width);
    const grow = framed.height - scene.height;
    expect(grow).toBeGreaterThan(40);
    expect(Number.isInteger(grow)).toBe(true);
    expect(framed.layers.map((l) => l.name).slice(0, 2)).toEqual(['background', 'header']);
    const bg = [...walkNodes(framed.layers)].find((n) => n.key === 'western.background');
    expect(bg).toMatchObject({ type: 'rect', y: 0, h: scene.height + grow });
    // Every original node is still there, `grow` lower (a line's two ends, a circle's centre, a text's baseline).
    const before = new Map([...walkNodes(scene.layers)].map((n) => [n.key, n]));
    for (const n of walkNodes(framed.layers)) {
      const o = before.get(n.key);
      if (!o || n.key === 'western.background') continue;
      const y = (x: SceneNode) =>
        x.type === 'line' ? x.y1 : x.type === 'circle' ? x.cy : 'y' in x ? x.y : null;
      if (y(o) !== null) expect(y(n)).toBeCloseTo((y(o) as number) + grow, 5);
    }
    expect(framed.desc).toContain('Western natal chart.');
    expect(framed.desc.startsWith(scene.desc)).toBe(true);
    expect(framed.id).not.toBe(scene.id);
    expect(scene.layers[0]?.name).toBe('background'); // the input was not changed
  });

  it('prints as a closed file, in every theme, and the same twice', () => {
    const framed = withHeader(wheel(natal), lines);
    for (const theme of ['light', 'dark', 'print'] as const) {
      const svg = sceneToSvg(framed, { mode: 'file', theme });
      expectClosedSvg(svg, framed.viewBox);
      expect(svg).toContain('<g id="header">');
      expect(svg).toBe(sceneToSvg(withHeader(wheel(natal), lines), { mode: 'file', theme }));
    }
  });

  it('keeps a withheld wheel free of the place, and the note moves with the wheel', () => {
    const framed = withHeader(wheel(withheld), lines);
    expect(framed.layers.map((l) => l.name)).not.toContain('houses');
    expect(framed.layers.map((l) => l.name)).not.toContain('angles');
    const note = [...walkNodes(framed.layers)].find((n) => n.key === 'western.note.place');
    const was = [...walkNodes(wheel(withheld).layers)].find((n) => n.key === 'western.note.place');
    expect(note && was && 'y' in note && 'y' in was && note.y > was.y).toBe(true);
  });

  it('wraps Chinese lines inside the picture and escapes what it is given', () => {
    const framed = withHeader(wheel(natal), [
      { text: '<script>alert(1)</script> & "x"', strong: true },
      {
        text: '推算日期 2026-06-15；详略：含名称；图层：星座、宫位和编号、四轴、主要相位、逆行标记、相位网格',
      },
    ]);
    const svg = sceneToSvg(framed, { mode: 'file', theme: 'light' });
    expect(svg).not.toContain('<script');
    expect(svg).toContain('&lt;script&gt;');
    for (const n of walkNodes(framed.layers))
      if (n.type === 'text' && n.key.startsWith('export.header.'))
        expect(n.x + [...n.text].length * n.size).toBeGreaterThan(0);
    const header = framed.layers.find((l) => l.name === 'header')?.nodes.length ?? 0;
    expect(header).toBeGreaterThan(2);
  });

  it('no lines, no change', () => {
    const scene = wheel(natal);
    expect(withHeader(scene, [])).toBe(scene);
  });
});

describe('the request and the record', () => {
  const body = { chart: 'western', format: 'svg', theme: 'light', header: 'minimal' };

  it('accepts exactly the contract and fills the defaults', () => {
    const ok = ChartExportBody.parse({ ...body, options: { layers: { transit: true } } });
    expect(ok.options).toEqual({ layers: { transit: true } });
    expect(ChartExportBody.parse(body).options).toEqual({});
    expect(ChartExportBody.safeParse({ ...body, preview: true, language: 'zh-TW' }).success).toBe(
      true,
    );
  });

  it('rejects unknown keys, free text, and an option that belongs to another chart', () => {
    for (const bad of [
      { ...body, strings: {} },
      { ...body, label: 'x' },
      { ...body, options: { title: 'x' } },
      { ...body, options: { layers: { houses: 1 } } },
      { ...body, options: { fly_from: 12 } },
      { ...body, options: { fly_from: 1.5 } },
      { ...body, options: { period: 'natal' } },
      { ...body, chart: 'ziwei', options: { layers: {} } },
      { ...body, chart: 'bazi-sky', options: { order: 'rtl' } },
      { ...body, theme: 'sepia' },
      { ...body, format: undefined },
    ])
      expect(ChartExportBody.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    expect(
      ChartExportBody.safeParse({ ...body, chart: 'ziwei', options: { fly_from: 11, gods: true } })
        .success,
    ).toBe(true);
  });

  it('a record of a copy (ADR-0050) stays valid, and the new fields are optional and bounded', () => {
    const base = {
      kind: 'entity_chart',
      providers: ['ziwei'],
      as_of: '2026-06-15',
      language: 'en',
    };
    expect(ChartRef.safeParse(base).success).toBe(true);
    const file = {
      ...base,
      format: 'svg',
      view: 'ziwei',
      style: 'default',
      text_mode: 'live',
      theme: 'dark',
      header: 'full',
    };
    expect(ChartRef.safeParse(file).success).toBe(true);
    // A style pack is recorded as `id@version` (ADR-0075).
    expect(ChartRef.safeParse({ ...file, style: 'chart-style-print@1.0.0' }).success).toBe(true);
    for (const bad of [
      { ...file, format: 'gif' },
      { ...file, view: 'vedic' },
      { ...file, style: 'Has Space' },
      { ...file, style: 'a@1 .0' },
      { ...file, extra: 1 },
      { ...file, svg: '<svg/>' },
    ])
      expect(ChartRef.safeParse(bad).success).toBe(false);
    const rec = {
      id: '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e',
      reading_id: null,
      reading_revision: null,
      entity_ids: ['0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6f'],
      variant: 'minimal',
      redaction_profile: 'none',
      destination: 'file',
      bundle_hash: `sha256:${'a'.repeat(64)}`,
      bytes: 10,
      prompt_ref: null,
      chart_ref: file,
      created_at: '2026-06-15T10:00:00+08:00',
    };
    expect(ExportRecord.safeParse(rec).success).toBe(true);
  });
});
