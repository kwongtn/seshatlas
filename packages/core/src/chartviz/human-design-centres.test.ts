// The Human Design centres picture (MM.D wave 4), pure scene tests. The registry row, the export strings and the terms are held in
// `kinds-wave4.test.ts`; the geometry and its pin to the standard pack in `human-design-geometry.test.ts`. Vectors: the repository's own Human
// Design provider with the built-in `human-design-default` pack on the scripted Brussels 1992 backend (`computed, not a published value`), the
// same chart as `packages/packs/examples/diagram/human-design-centres/samples/brussels.json`; "none" is that payload with no centre and no channel
// listed, "all" with every centre and channel listed. No value here is published.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import { BUILTIN, loadChartPack } from '../providers/chart-data-test-util.js';
import { setEphemerisBackend } from '../providers/ephemeris.js';
import { type HumanDesignPayload, humanDesignFacts } from '../providers/human-design.js';
import { brussels, brusselsInput } from '../providers/human-design-test-util.js';
import { createRedactor, stripPhones } from '../redaction/index.js';
import {
  buildHumanDesignCentresInputScene,
  buildHumanDesignCentresScene,
  HUMAN_DESIGN_CENTRES_MARKS,
  HUMAN_DESIGN_CENTRES_TERMS,
  humanDesignCentresOf,
  humanDesignCentresRows,
} from './human-design-centres.js';
import {
  HUMAN_DESIGN_CENTRES_STRINGS_EN as EN,
  HUMAN_DESIGN_CENTRES_HEADER_EN,
  HUMAN_DESIGN_CENTRES_HEADER_ZH_CN,
  HUMAN_DESIGN_CENTRES_HEADER_ZH_TW,
  humanDesignCentresWords,
  HUMAN_DESIGN_CENTRES_STRINGS_ZH_CN as ZH,
  HUMAN_DESIGN_CENTRES_STRINGS_ZH_TW as ZH_TW,
} from './human-design-centres-strings.js';
import {
  HD_CENTRE_COUNT,
  HD_CHANNEL_IDS,
  HD_FRAME,
  HD_STANDARD_HASH,
  HD_STANDARD_PACK,
  hdCentrePoint,
} from './human-design-geometry.js';
import { mesoamericanTextBox } from './mesoamerican-birth.js';
import { createOutliner, outlineMissing } from './outlines/index.js';
import { type Density, type Scene, type SceneNode, type TextNode, walkNodes } from './scene.js';
import { sceneToSvg } from './svg.js';
import { CHART_TERMS, isChartTerm, sceneTerms } from './terms.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const;
const COMPUTED = 'computed, not a published value';
const NEUTRAL = new Set(['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face']);
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];
const REFUSED_EN = /\b(rave|bodygraph|incarnation|strategy|signature|not-self|keynote|jovian)\b/i;
const REFUSED_ZH = [
  '策略',
  '签名',
  '簽名',
  '非自己',
  '非我',
  '人体图',
  '人體圖',
  '化身',
  '轮回',
  '輪迴',
  '关键词',
  '關鍵詞',
];
const KEY = /^hd\.(background|caption|centre|channel|legend|state)(\.|$)/;

// ---- the payloads -----------------------------------------------------------------------------------------------------------------------

// Computed once at load (the golden cases below are listed when the file is collected, before any `beforeAll`).
const BRUSSELS: HumanDesignPayload = await (async () => {
  const chart = await loadChartPack(BUILTIN('human-design-default'));
  setEphemerisBackend(brussels());
  try {
    return structuredClone(
      humanDesignFacts(brusselsInput(), { chart_data: chart.data, chart_pack: chart.ref }),
    );
  } finally {
    setEphemerisBackend(null);
  }
})();
afterEach(() => setEphemerisBackend(null));

const NONE = () => ({ ...BRUSSELS, centres: [], channels: [] }) as HumanDesignPayload;
const ALL = () =>
  ({
    ...BRUSSELS,
    centres: Array.from({ length: 9 }, (_, i) => `centre-${i + 1}`),
    channels: [...HD_CHANNEL_IDS],
  }) as HumanDesignPayload;
const OTHER_PACK = (pack: Partial<HumanDesignPayload['pack']>) =>
  ({ ...BRUSSELS, pack: { ...BRUSSELS.pack, ...pack } }) as HumanDesignPayload;

const build = (
  p: HumanDesignPayload,
  o: Parameters<typeof buildHumanDesignCentresScene>[1] = {},
) => {
  const s = buildHumanDesignCentresScene(p, o);
  expect(s).not.toBeNull();
  return s as Scene;
};
const all = (s: Scene): SceneNode[] => [...walkNodes(s.layers)];
const texts = (s: Scene): TextNode[] => all(s).filter((n): n is TextNode => n.type === 'text');
const node = (s: Scene, key: string): SceneNode | undefined => all(s).find((x) => x.key === key);
const keys = (s: Scene) => all(s).map((n) => n.key);
/** Every string a scene writes or carries: title, description, text, label, tooltip. */
const strings = (s: Scene): string[] =>
  [
    s.title,
    s.desc,
    ...all(s).flatMap((n) => [
      ...(n.type === 'text' ? [n.text] : []),
      ...(n.label ? [n.label] : []),
      ...(n.title ? [n.title] : []),
    ]),
  ].filter(Boolean);
const flat = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];

// ---- the vector ---------------------------------------------------------------------------------------------------------------------------

describe(`the vector (${COMPUTED}; the provider's own, held by the Human Design provider tests)`, () => {
  it('is the Brussels chart of the standard pack, with the pack named as the builder expects, and equals the example pack samples', () => {
    expect(BRUSSELS.pack).toEqual({
      pack: HD_STANDARD_PACK,
      hash: HD_STANDARD_HASH,
      school: 'default',
    });
    const dir = join(
      BUILTIN('human-design-default'),
      '../../examples/diagram/human-design-centres/samples',
    );
    const sample = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as unknown;
    expect(sample('brussels.json')).toEqual({
      centres: BRUSSELS.centres,
      channels: BRUSSELS.channels,
    });
    expect(sample('none.json')).toEqual({ centres: [], channels: [] });
    expect(BRUSSELS.centres).toEqual(['centre-1', 'centre-2', 'centre-3', 'centre-7']);
    expect(BRUSSELS.channels).toEqual(['11-56', '12-22', '47-64']);
  });
});

// ---- the adapter ---------------------------------------------------------------------------------------------------------------------------

describe('the adapter reads the centres, the channels and the pack, nothing else', () => {
  it('answers the defined centres as numbers and the channels in the order of the standard pack, once each', () => {
    expect(humanDesignCentresOf(BRUSSELS)).toEqual({
      status: 'ok',
      centres: [1, 2, 3, 7],
      channels: ['11-56', '12-22', '47-64'],
    });
    const shuffled = {
      ...BRUSSELS,
      centres: ['centre-7', 'centre-1', 'centre-1', 'centre-3'],
      channels: ['47-64', '11-56', '47-64'],
    };
    expect(humanDesignCentresOf(shuffled)).toEqual({
      status: 'ok',
      centres: [1, 3, 7],
      channels: ['11-56', '47-64'],
    });
    expect(humanDesignCentresOf(NONE())).toEqual({ status: 'ok', centres: [], channels: [] });
    expect(humanDesignCentresOf(ALL())).toMatchObject({ status: 'ok' });
  });

  it('reads no cell, no type, no authority, no profile, no cross, no design moment: a payload with those removed or changed draws the same bytes', () => {
    const bare = {
      centres: BRUSSELS.centres,
      channels: BRUSSELS.channels,
      pack: BRUSSELS.pack,
    } as HumanDesignPayload;
    const changed = {
      ...BRUSSELS,
      type_id: 'type-9',
      authority_id: 'authority-9',
      profile: '6/6',
      cross: { angle_id: null, gates: [1, 2, 3, 4] },
      design_instant: '1000-01-01T00:00:00.000Z',
      birth: [],
      design: [],
      approximate_time: true,
    } as HumanDesignPayload;
    const svg = (p: HumanDesignPayload) => sceneToSvg(build(p), { mode: 'file', theme: 'light' });
    expect(svg(bare)).toBe(svg(BRUSSELS));
    expect(svg(changed)).toBe(svg(BRUSSELS));
  });

  it('answers the typed state `pack_not_standard` for any pack but the standard one: another id, another version, another hash, no pack at all', () => {
    const state = { status: 'pack_not_standard' };
    for (const p of [
      OTHER_PACK({ pack: 'human-design-default@1.0.1' }),
      OTHER_PACK({ pack: 'human-design-default@2.0.0' }),
      OTHER_PACK({ pack: 'someone/my-wheel@1.0.0' }),
      OTHER_PACK({ pack: null }),
      OTHER_PACK({ hash: '0000000000000000' }),
      OTHER_PACK({ hash: '' }),
      { ...BRUSSELS, pack: undefined } as unknown as HumanDesignPayload,
      { ...BRUSSELS, pack: null } as unknown as HumanDesignPayload,
    ])
      expect(humanDesignCentresOf(p), JSON.stringify(p.pack)).toEqual(state);
    // the standard pack's name with another pack's tables, and the hash of the tables with another name, are each refused
    expect(
      humanDesignCentresOf(OTHER_PACK({ pack: HD_STANDARD_PACK, hash: 'ffffffffffffffff' })),
    ).toEqual(state);
  });

  it('answers the typed state for an id the standard tables do not have, so a half-known chart is never drawn', () => {
    for (const bad of [
      { centres: ['centre-10'] },
      { centres: ['centre-0'] },
      { centres: ['head'] },
      { centres: ['centre-1x'] },
      { channels: ['1-9'] },
      { channels: ['11-56', '99-100'] },
      { channels: ['__proto__'] },
    ])
      expect(
        humanDesignCentresOf({ ...BRUSSELS, ...bad } as HumanDesignPayload),
        JSON.stringify(bad),
      ).toEqual({ status: 'pack_not_standard' });
  });

  it('answers null for a value that is not a Human Design payload (nothing to draw), and the builder with it', () => {
    for (const v of [
      null,
      undefined,
      42,
      'x',
      {},
      { centres: 'centre-1', channels: [] },
      { centres: [], channels: null },
      { centres: [1], channels: [] },
    ] as unknown[]) {
      expect(humanDesignCentresOf(v as HumanDesignPayload), JSON.stringify(v)).toBeNull();
      expect(buildHumanDesignCentresScene(v as HumanDesignPayload), JSON.stringify(v)).toBeNull();
    }
  });

  it('the input scene builder refuses an input that is not one (a centre or a channel the tables lack)', () => {
    for (const bad of [
      { status: 'ok', centres: [0], channels: [] },
      { status: 'ok', centres: [10], channels: [] },
      { status: 'ok', centres: [1.5], channels: [] },
      { status: 'ok', centres: [], channels: ['1-9'] },
      { status: 'ok', centres: 'x', channels: [] },
      { status: 'other' },
      null,
    ])
      expect(buildHumanDesignCentresInputScene(bad as never), JSON.stringify(bad)).toBeNull();
  });

  it('the table twin has a row for each of the nine centres then each of the 36 channels, and says which the payload lists', () => {
    const rows = humanDesignCentresRows(humanDesignCentresOf(BRUSSELS) as never);
    expect(rows).toHaveLength(45);
    expect(rows.slice(0, 9).map((r) => [r.kind, r.id])).toEqual(
      Array.from({ length: 9 }, (_, i) => ['centre', String(i + 1)]),
    );
    expect(rows.slice(9).map((r) => r.id)).toEqual([...HD_CHANNEL_IDS]);
    expect(rows.filter((r) => r.defined).map((r) => `${r.kind} ${r.id}`)).toEqual([
      'centre 1',
      'centre 2',
      'centre 3',
      'centre 7',
      'channel 11-56',
      'channel 12-22',
      'channel 47-64',
    ]);
    expect(humanDesignCentresRows({ status: 'pack_not_standard' })).toEqual([]);
  });
});

// ---- the picture -----------------------------------------------------------------------------------------------------------------------------

describe(`the picture of the Brussels chart (${COMPUTED})`, () => {
  it('has the node keys of the header comment: one group per centre and per channel, and every key is of a listed family', () => {
    const s = build(BRUSSELS, { density: 'full' });
    for (const k of keys(s)) expect(k, k).toMatch(KEY);
    const families = new Set(keys(s).map((k) => /^hd\.([a-z]+)/.exec(k)?.[1]));
    for (const f of families) expect(HUMAN_DESIGN_CENTRES_MARKS as readonly unknown[]).toContain(f);
    const groups = all(s)
      .filter((n) => n.type === 'g')
      .map((n) => n.key);
    expect(groups.filter((k) => /^hd\.centre\.\d$/.test(k))).toEqual(
      Array.from({ length: 9 }, (_, i) => `hd.centre.${i + 1}`),
    );
    expect(groups.filter((k) => k.startsWith('hd.channel.'))).toEqual(
      HD_CHANNEL_IDS.map((c) => `hd.channel.${c}`),
    );
    expect(groups.filter((k) => k.startsWith('hd.legend.'))).toEqual([
      'hd.legend.ring',
      'hd.legend.solid',
      'hd.legend.dashed',
    ]);
    expect(new Set(keys(s)).size).toBe(keys(s).length);
  });

  it('gives a defined centre a second ring inside it and an undefined one none, and every circle and ring the same tone, fill and width', () => {
    const s = build(BRUSSELS);
    const rings = keys(s).filter((k) => /^hd\.centre\.\d\.ring$/.test(k));
    expect(rings).toEqual([
      'hd.centre.1.ring',
      'hd.centre.2.ring',
      'hd.centre.3.ring',
      'hd.centre.7.ring',
    ]);
    const look = (re: RegExp) =>
      new Set(
        all(s)
          .filter((n) => n.type === 'circle' && re.test(n.key))
          .map((n) =>
            JSON.stringify({
              tone: (n as { tone: string }).tone,
              fill: (n as { fill?: string }).fill,
              width: (n as { width?: number }).width,
            }),
          ),
      );
    expect(look(/^hd\.centre\.\d\.frame$/)).toEqual(
      new Set([JSON.stringify({ tone: 'line.strong', fill: 'face', width: 1.5 })]),
    );
    expect(look(/^hd\.centre\.\d\.ring$/)).toEqual(
      new Set([JSON.stringify({ tone: 'line.strong', width: 1.5 })]),
    );
    // the ring is inside the circle, concentric
    for (const n of [1, 2, 3, 7]) {
      const frame = node(s, `hd.centre.${n}.frame`) as { cx: number; cy: number; r: number };
      const ring = node(s, `hd.centre.${n}.ring`) as { cx: number; cy: number; r: number };
      expect([ring.cx, ring.cy]).toEqual([frame.cx, frame.cy]);
      expect(ring.r).toBeLessThan(frame.r);
    }
  });

  it('draws a defined channel as a SOLID line and every other as a DASHED one, with the same tone and the same width', () => {
    const s = build(BRUSSELS);
    const lines = HD_CHANNEL_IDS.map(
      (id) =>
        node(s, `hd.channel.${id}.line`) as never as {
          type: string;
          tone: string;
          width: number;
          dash?: readonly number[];
        },
    );
    expect(lines).toHaveLength(36);
    for (const l of lines) expect(l.type).toBe('line');
    expect(new Set(lines.map((l) => `${l.tone} ${l.width}`))).toEqual(new Set(['line.strong 1.5']));
    HD_CHANNEL_IDS.forEach((id, i) => {
      const solid = (lines[i] as { dash?: unknown }).dash === undefined;
      expect(solid, id).toBe(['11-56', '12-22', '47-64'].includes(id));
      if (!solid) expect((lines[i] as { dash?: unknown }).dash).toEqual([4, 3]);
    });
  });

  it('NEUTRAL: nothing is told by hue, tone, weight or fill; only the second ring, the dash and the words are; the look is the same whatever the payload lists', () => {
    const looks = (s: Scene, type: string, re: RegExp) =>
      new Set(
        all(s)
          .filter((n) => n.type === type && re.test(n.key))
          .map((n) =>
            JSON.stringify({
              tone: (n as { tone?: string }).tone,
              fill: (n as { fill?: string }).fill,
              width: (n as { width?: number }).width,
              weight: (n as { weight?: string }).weight,
              size: (n as { size?: number }).size,
            }),
          ),
      );
    const scenes = [
      build(NONE(), { density: 'full' }),
      build(BRUSSELS, { density: 'full' }),
      build(ALL(), { density: 'full' }),
    ];
    for (const s of scenes) {
      expect(looks(s, 'line', /^hd\.channel\.[^.]+\.line$/).size).toBe(1);
      expect(looks(s, 'circle', /^hd\.centre\.\d\.frame$/).size).toBe(1);
      expect(looks(s, 'text', /^hd\.centre\.\d\.number$/).size).toBe(1);
      expect(looks(s, 'text', /^hd\.centre\.\d\.word$/).size).toBe(1);
      expect(looks(s, 'text', /\.gate\./).size).toBe(1);
      const tones = new Set<string>();
      for (const n of all(s)) {
        if ('tone' in n) tones.add(n.tone);
        if ('fill' in n && n.fill) tones.add(n.fill);
        if ('halo' in n && n.halo) tones.add(n.halo);
      }
      for (const t of tones) expect(NEUTRAL.has(t), t).toBe(true);
    }
    // The only difference between two payloads: which second rings exist, which line has a dash (and the `defined` term it carries), the word of
    // a centre, and the tooltips. Take those away and the scenes are the same nodes with the same look, position and size.
    const canon = (s: Scene) =>
      JSON.stringify(
        all(s)
          .filter((n) => !/^hd\.centre\.\d\.ring$/.test(n.key))
          .map((n) => {
            const {
              dash: _d,
              term: _t,
              title: _ti,
              children: _c,
              ...rest
            } = n as Record<string, unknown>;
            return n.key.endsWith('.word') ? { ...rest, text: '' } : rest;
          }),
      );
    expect(canon(scenes[0] as Scene)).toBe(canon(scenes[1] as Scene));
    expect(canon(scenes[2] as Scene)).toBe(canon(scenes[1] as Scene));
    const dashes = (s: Scene) =>
      HD_CHANNEL_IDS.map((id) => (node(s, `hd.channel.${id}.line`) as { dash?: unknown }).dash);
    expect(dashes(scenes[2] as Scene).every((d) => d === undefined)).toBe(true);
    expect(dashes(scenes[0] as Scene).every((d) => JSON.stringify(d) === '[4,3]')).toBe(true);
    expect(
      scenes.map((x) => keys(x).filter((k) => /^hd\.centre\.\d\.ring$/.test(k)).length),
    ).toEqual([0, 4, 9]);
  });

  it("says defined or not defined in the title of each group (and the table twin), and the words are the tab's", () => {
    const s = build(BRUSSELS);
    const title = (k: string) => (node(s, k) as { title?: string }).title;
    expect(title('hd.centre.1')).toBe('Centre 1, Defined');
    expect(title('hd.centre.4')).toBe('Centre 4, Not defined');
    expect(title('hd.channel.11-56')).toBe('Channel 11-56, Defined');
    expect(title('hd.channel.1-8')).toBe('Channel 1-8, Not defined');
    expect((node(s, 'hd.centre.1') as { label?: string }).label).toBe('Centre 1');
    expect((node(s, 'hd.channel.11-56') as { label?: string }).label).toBe('Channel 11-56');
    const zh = build(BRUSSELS, { language: 'zh-CN' });
    expect((node(zh, 'hd.centre.1') as { title?: string }).title).toBe('中心 1，已定义');
    expect((node(zh, 'hd.channel.1-8') as { title?: string }).title).toBe('通道 1-8，未定义');
    expect(EN).toMatchObject({
      defined: 'Defined',
      notDefined: 'Not defined',
      centre: 'Centre',
      channel: 'Channel',
    });
  });

  it('describes the picture by its lists: the centres by number, the channels by id, separated by commas, and "none" for an empty list', () => {
    expect(build(BRUSSELS).desc).toContain('Defined centres: 1, 2, 3, 7.');
    expect(build(BRUSSELS).desc).toContain('Defined channels: 11-56, 12-22, 47-64.');
    expect(build(NONE()).desc).toContain('Defined centres: none. Defined channels: none.');
    expect(build(ALL()).desc).toContain('Defined centres: 1, 2, 3, 4, 5, 6, 7, 8, 9.');
    expect(build(BRUSSELS).title).toBe('Human Design centres and channels');
    expect(build(BRUSSELS, { label: 'Person 5D6E7A' }).title).toBe(
      'Human Design centres and channels: Person 5D6E7A',
    );
  });

  it('keeps every centre and every drawn word inside the picture, with the words clear of every circle', () => {
    for (const density of DENSITIES) {
      const s = build(ALL(), { density });
      for (const t of texts(s)) {
        const b = mesoamericanTextBox(t);
        expect(b.x0, t.key).toBeGreaterThanOrEqual(0);
        expect(b.x1, t.key).toBeLessThanOrEqual(s.width);
        expect(b.y0, t.key).toBeGreaterThanOrEqual(0);
        expect(b.y1, t.key).toBeLessThanOrEqual(s.height);
        if (/^hd\.centre\.\d\.word$/.test(t.key)) {
          for (let n = 1; n <= HD_CENTRE_COUNT; n++) {
            const c = hdCentrePoint(n);
            const nearX = Math.max(b.x0, Math.min(c.x, b.x1));
            const nearY = Math.max(b.y0, Math.min(c.y, b.y1));
            expect(Math.hypot(nearX - c.x, nearY - c.y), `${t.key} on centre ${n}`).toBeGreaterThan(
              HD_FRAME.centre,
            );
          }
        }
      }
    }
  });
});

// ---- the densities ---------------------------------------------------------------------------------------------------------------------------

describe('the three densities', () => {
  const gates = (s: Scene) => texts(s).filter((t) => /\.gate\./.test(t.key));
  const words = (s: Scene) => texts(s).filter((t) => /\.word$/.test(t.key));
  it('glyphs: the centres and the lines and the key; no gate number, no caption, no word', () => {
    const s = build(BRUSSELS, { density: 'glyphs' });
    expect(s.density).toBe('glyphs');
    expect(gates(s)).toHaveLength(0);
    expect(words(s)).toHaveLength(0);
    expect(node(s, 'hd.caption')).toBeUndefined();
    expect(texts(s).filter((t) => /\.number$/.test(t.key))).toHaveLength(9);
    expect(texts(s).filter((t) => /^hd\.legend\./.test(t.key))).toHaveLength(3);
    expect(s.desc).toContain(
      'Human Design: nine centres on a ring and 36 channels as lines between the centres they join.',
    );
    expect(s.desc).not.toContain('gate number');
  });
  it('labelled (the default): adds the gate numbers at both ends of every channel and the caption; no word beside a centre', () => {
    const s = build(BRUSSELS);
    expect(s.density).toBe('labelled');
    expect(gates(s)).toHaveLength(72);
    expect(words(s)).toHaveLength(0);
    expect((node(s, 'hd.caption') as TextNode).text).toBe('Centres and channels');
    // the two numbers of a channel are its two gates, one number to a node
    expect(
      gates(s)
        .map((t) => t.key)
        .filter((k) => k.startsWith('hd.channel.11-56.'))
        .sort(),
    ).toEqual(['hd.channel.11-56.gate.11', 'hd.channel.11-56.gate.56']);
    expect(
      texts(s)
        .filter((t) => t.key === 'hd.channel.11-56.gate.56')
        .map((t) => t.text),
    ).toEqual(['56']);
    expect(s.desc).toContain('each end marked with its gate number');
  });
  it('full: adds the word of each centre ("Defined" or "Not defined") beside it', () => {
    const s = build(BRUSSELS, { density: 'full' });
    expect(words(s)).toHaveLength(9);
    expect(words(s).map((t) => t.text)).toEqual(
      Array.from({ length: 9 }, (_, i) =>
        [1, 2, 3, 7].includes(i + 1) ? 'Defined' : 'Not defined',
      ),
    );
    expect(gates(s)).toHaveLength(72);
  });
  it('the style density is the default when none is given, and a given one wins', () => {
    expect(build(BRUSSELS, { density: 'glyphs' }).density).toBe('glyphs');
    expect(build(BRUSSELS, { density: 'full' }).density).toBe('full');
  });
  it('every density has the same size, so a file does not move when the detail changes', () => {
    const sizes = DENSITIES.map((d) => [
      build(BRUSSELS, { density: d }).width,
      build(BRUSSELS, { density: d }).height,
    ]);
    expect(new Set(sizes.map((x) => x.join('x'))).size).toBe(1);
  });
});

// ---- the typed state -----------------------------------------------------------------------------------------------------------------------

describe('the typed state for a chart of another pack: one frame, one sentence, nothing from the payload', () => {
  const other = OTHER_PACK({ hash: '0000000000000000' });
  it('is one frame with the sentence of the language and no centre, no channel, no number', () => {
    for (const language of LANGUAGES) {
      const s = build(other, { language });
      const W = humanDesignCentresWords(language);
      expect(
        keys(s).every((k) => /^hd\.(background|state)(\.|$)/.test(k)),
        language,
      ).toBe(true);
      expect(keys(s)).toContain('hd.state.frame');
      expect(
        texts(s)
          .map((t) => t.text)
          .join(language === 'en' ? ' ' : ''),
      ).toBe(W.standardOnly);
      expect(s.desc).toBe(W.standardOnly);
      expect(s.title).toBe(W.title);
      expect(sceneTerms(s)).toEqual([]);
      for (const t of texts(s)) expect(/\d/.test(t.text)).toBe(false);
    }
  });
  it('is the same picture at every density, and says nothing of the person (not even the lists the payload holds)', () => {
    const scenes = DENSITIES.map((density) => build(other, { density }));
    for (const s of scenes) {
      expect(keys(s)).toEqual(keys(scenes[0] as Scene));
      expect(s.layers).toEqual((scenes[0] as Scene).layers);
    }
    for (const svg of scenes.map((x) => sceneToSvg(x, { mode: 'file', theme: 'light' })))
      expect(svg).not.toMatch(/11-56|12-22|47-64|centre-/);
    expect(build(other, { label: 'Person 5D6E7A' }).title).toBe(
      'Human Design centres and channels: Person 5D6E7A',
    );
  });
});

// ---- marks and terms ---------------------------------------------------------------------------------------------------------------------------

describe('terms: the four structure words, each on its node, all of them in the closed list', () => {
  it('carries centre on the centre groups, channel on the channel groups, gate on the numbers at the ends, defined on the second ring, the solid lines and two rows of the key', () => {
    const s = build(BRUSSELS);
    const byKey = new Map(
      all(s)
        .filter((n) => n.term)
        .map((n) => [n.key, n.term as string]),
    );
    const of = (term: string) =>
      [...byKey].filter(([, t]) => t === `human-design:${term}`).map(([k]) => k);
    expect(of('centre')).toEqual(Array.from({ length: 9 }, (_, i) => `hd.centre.${i + 1}`));
    expect(of('channel')).toEqual(HD_CHANNEL_IDS.map((c) => `hd.channel.${c}`));
    expect(of('gate')).toHaveLength(72);
    for (const k of of('gate')) expect(k).toMatch(/^hd\.channel\.\d+-\d+\.gate\.\d+$/);
    expect(of('defined').sort()).toEqual(
      [
        'hd.centre.1.ring',
        'hd.centre.2.ring',
        'hd.centre.3.ring',
        'hd.centre.7.ring',
        'hd.channel.11-56.line',
        'hd.channel.12-22.line',
        'hd.channel.47-64.line',
        'hd.legend.ring',
        'hd.legend.solid',
      ].sort(),
    );
    for (const t of sceneTerms(s)) expect(isChartTerm(t), t).toBe(true);
    expect(new Set(sceneTerms(s))).toEqual(
      new Set(HUMAN_DESIGN_CENTRES_TERMS.map((n) => `human-design:${n}`)),
    );
    expect(CHART_TERMS['human-design-centres'].map((t) => t.id)).toEqual(
      HUMAN_DESIGN_CENTRES_TERMS.map((n) => `human-design:${n}`),
    );
  });
  it('carries no term with the glyphs density on a gate (there is none), and none on a typed state', () => {
    expect(sceneTerms(build(BRUSSELS, { density: 'glyphs' })).sort()).toEqual(
      ['human-design:centre', 'human-design:channel', 'human-design:defined'].sort(),
    );
  });
  it('relates a channel to its two centres and its two numbers, and a centre to its channels (pin and hover)', () => {
    const s = build(BRUSSELS);
    const links = (k: string) => (node(s, k) as { links?: readonly string[] }).links ?? [];
    expect([...links('hd.channel.11-56')].sort()).toEqual(
      ['hd.centre.2', 'hd.centre.3', 'hd.channel.11-56.gate.11', 'hd.channel.11-56.gate.56'].sort(),
    );
    expect(links('hd.centre.3')).toContain('hd.channel.11-56');
    expect(links('hd.centre.3')).toHaveLength(13);
    expect(links('hd.centre.1')).toHaveLength(3);
  });
});

// ---- the text rule and the redaction trap ---------------------------------------------------------------------------------------------------

describe('the text rule: every drawn text is one fixed word of the strings table or one number', () => {
  it('holds for every density, language and payload (the typed state aside)', () => {
    for (const p of [BRUSSELS, NONE(), ALL()])
      for (const density of DENSITIES)
        for (const language of LANGUAGES) {
          const W = humanDesignCentresWords(language);
          const table = new Set(flat(W));
          const s = build(p, { density, language, label: 'Person 5D6E7A' });
          for (const t of texts(s))
            expect(
              table.has(t.text) || /^\d{1,2}$/.test(t.text),
              `${density} ${language} ${t.key}: ${t.text}`,
            ).toBe(true);
          // a number is a gate (1 to 64) or a centre (1 to 9)
          for (const t of texts(s).filter((x) => /^\d+$/.test(x.text)))
            expect(Number(t.text), t.key).toBeLessThanOrEqual(64);
        }
  });
  it('holds one number at most in every drawn text and no run of 8 digits in any string', () => {
    const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;
    for (const p of [BRUSSELS, NONE(), ALL()])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        for (const t of texts(s))
          expect(t.text.match(/\d+/g)?.length ?? 0, t.key).toBeLessThanOrEqual(1);
        for (const line of strings(s)) expect(runs.test(line), line).toBe(false);
      }
  });
});

describe('the redaction trap: nothing of the file, its description or its table twin becomes [phone] under pseudonymize with keep_birth_data', () => {
  const redact = createRedactor('pseudonymize', [], { keep_birth_data: true });
  /** The table twin as the app copies it: a markdown table, one id in each cell, and the two lists with commas. */
  const twin = (p: HumanDesignPayload) => {
    const input = humanDesignCentresOf(p) as never;
    return [
      '| Kind | Id | Status |',
      '|---|---|---|',
      ...humanDesignCentresRows(input).map(
        (r) =>
          `| ${r.kind === 'centre' ? EN.centre : EN.channel} | ${r.id} | ${r.defined ? EN.defined : EN.notDefined} |`,
      ),
      `${EN.definedChannels}: ${p.channels.join(', ') || EN.none}`,
      `${EN.definedCentres}: ${p.centres.join(', ') || EN.none}`,
    ].join('\n');
  };
  it('shows why: ids with a space between them read as a telephone number, ids with a comma do not', () => {
    expect(stripPhones('11-56 12-22 47-64')).toContain('[phone]');
    expect(stripPhones('11-56, 12-22, 47-64')).not.toContain('[phone]');
    expect(stripPhones('| Channel | 11-56 | Defined |')).not.toContain('[phone]');
  });
  /** The words of a saved file: every `<text>`, the title and the description (the markup itself, a viewBox or a path, is not text the redactor reads). */
  const wordsOf = (svg: string) =>
    [...svg.matchAll(/<(?:text|title|desc)\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);
  it('leaves the words of the saved SVG (every text, the title and the description) and every tooltip unchanged, in every density, theme, language and for every payload', () => {
    for (const p of [BRUSSELS, NONE(), ALL()])
      for (const density of DENSITIES)
        for (const language of LANGUAGES) {
          const s = build(p, { density, language, label: 'Person 5D6E7A' });
          for (const theme of THEMES) {
            const words = wordsOf(sceneToSvg(s, { mode: 'file', theme }));
            expect(words.length).toBeGreaterThan(3);
            for (const w of words) {
              expect(redact.text(w), `${density} ${language} ${theme}: ${w}`).toBe(w);
              expect(w).not.toContain('[phone]');
            }
          }
          for (const line of [...strings(s), s.desc, s.title]) {
            expect(redact.text(line), line).toBe(line);
            expect(stripPhones(line), line).toBe(line);
          }
        }
  });
  it('leaves the table twin as the app copies it unchanged, for the few defined and for all of them', () => {
    for (const p of [BRUSSELS, NONE(), ALL()]) {
      const text = twin(p);
      expect(redact.text(text)).toBe(text);
      expect(text).not.toContain('[phone]');
    }
  });
});

// ---- the words ----------------------------------------------------------------------------------------------------------------------------------

describe('the words (P2, ADR-0125 and the refused list of mm-6): ids and numbers only', () => {
  const stripComments = (src: string) =>
    src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/\s\/\/ .*$/gm, '');
  const files = [
    'human-design-centres.ts',
    'human-design-centres-strings.ts',
    'human-design-geometry.ts',
  ];
  it('no source file of the picture (comments stripped) holds a refused word', () => {
    for (const f of files) {
      const code = stripComments(readFileSync(join(import.meta.dirname, f), 'utf8'));
      expect(REFUSED_EN.test(code), `${f}: ${REFUSED_EN.exec(code)?.[0]}`).toBe(false);
      for (const w of REFUSED_ZH) expect(code.includes(w), `${f}: ${w}`).toBe(false);
    }
  });
  it('no string in English, Simplified or Traditional Chinese (nor the header words, nor the term names) holds a refused word, a 会, or anything the P2 scan finds', () => {
    const header = [
      HUMAN_DESIGN_CENTRES_HEADER_EN,
      HUMAN_DESIGN_CENTRES_HEADER_ZH_CN,
      HUMAN_DESIGN_CENTRES_HEADER_ZH_TW,
    ];
    for (const [l, W, H] of [
      ['en', EN, header[0]],
      ['zh-CN', ZH, header[1]],
      ['zh-TW', ZH_TW, header[2]],
    ] as const)
      for (const s of [...flat(W), ...flat(H)]) {
        expect(REFUSED_EN.test(s), s).toBe(false);
        for (const w of REFUSED_ZH) expect(s.includes(w), `${l}: ${s}`).toBe(false);
        for (const c of HUI) expect(s.includes(c), s).toBe(false);
        expect(p2Findings(s, l), `${l}: ${s}`).toEqual([]);
      }
    for (const t of CHART_TERMS['human-design-centres']) {
      expect(REFUSED_EN.test(`${t.names} ${t.node}`), t.id).toBe(false);
      expect(p2Findings(t.names, 'en'), t.id).toEqual([]);
    }
  });
  it('names no gate, channel, centre, type or authority: the only names in the strings are the structure words', () => {
    expect(flat(EN).join(' ')).not.toMatch(
      /\b(type|authority|profile|cross|manifest|generator|projector|reflector|sacral|solar|spleen|ajna|throat|root)\b/i,
    );
  });
  it('have the same keys in English, Simplified and Traditional Chinese', () => {
    expect(Object.keys(ZH).sort()).toEqual(Object.keys(EN).sort());
    expect(Object.keys(ZH_TW).sort()).toEqual(Object.keys(EN).sort());
    expect(humanDesignCentresWords('en')).toBe(EN);
    expect(humanDesignCentresWords('zh-CN')).toBe(ZH);
    expect(humanDesignCentresWords('zh-TW')).toBe(ZH_TW);
    expect(humanDesignCentresWords('zh-HK')).toBe(ZH);
    expect(humanDesignCentresWords('fr')).toBe(EN);
  });
  it('use the words of the Human Design tab: Defined, Not defined, centres, channels', () => {
    expect(ZH).toMatchObject({
      defined: '已定义',
      notDefined: '未定义',
      definedCentres: '已定义的中心',
      definedChannels: '已定义的通道',
    });
    expect(ZH_TW).toMatchObject({
      defined: '已定義',
      notDefined: '未定義',
      definedCentres: '已定義的中心',
      definedChannels: '已定義的通道',
    });
  });
  it('draw every character inside the outlined set, so an English, a zh-CN and a zh-TW file can be outlined', () => {
    for (const [W, H, variant] of [
      [EN, HUMAN_DESIGN_CENTRES_HEADER_EN, 'sc'],
      [ZH, HUMAN_DESIGN_CENTRES_HEADER_ZH_CN, 'sc'],
      [ZH_TW, HUMAN_DESIGN_CENTRES_HEADER_ZH_TW, 'tc'],
    ] as const)
      expect([...flat(W), ...flat(H)].flatMap((s) => outlineMissing(s, variant))).toEqual([]);
  });
  it('keeps the outline data out of the builder: it imports no outlines module and no node module', () => {
    for (const f of files)
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'(\.\/outlines|node:)/,
      );
  });
});

// ---- determinism and the golden files ---------------------------------------------------------------------------------------------------------------

describe('the builder is deterministic and the files are closed SVG', () => {
  it('gives the same bytes for the same payload twice, in every density, theme and language', () => {
    for (const density of DENSITIES)
      for (const language of LANGUAGES)
        for (const theme of THEMES) {
          const a = sceneToSvg(build(BRUSSELS, { density, language }), { mode: 'file', theme });
          const b = sceneToSvg(build(structuredClone(BRUSSELS), { density, language }), {
            mode: 'file',
            theme,
          });
          expect(b).toBe(a);
        }
  });
  it('is closed SVG in every density and theme', () => {
    for (const density of DENSITIES)
      for (const theme of THEMES) {
        const s = build(ALL(), { density });
        expectClosedSvg(
          sceneToSvg(s, { mode: 'file', theme }),
          `0 0 ${s.width} ${s.height}`,
          `${density} ${theme}`,
        );
      }
  });
  it('draws nothing from the payload but the two lists and the pack: two charts that list the same give the same file', () => {
    const a = { ...BRUSSELS, birth: [], design: [], type_id: 'type-1' } as HumanDesignPayload;
    expect(sceneToSvg(build(a), { mode: 'file', theme: 'light' })).toBe(
      sceneToSvg(build(BRUSSELS), { mode: 'file', theme: 'light' }),
    );
  });
});

describe('golden files', () => {
  const cases: [
    name: string,
    made: string,
    theme: 'light' | 'dark' | 'print',
    make: () => Scene,
  ][] = [
    ...THEMES.map(
      (theme) =>
        [
          'human-design-centres',
          `Brussels 1992, four centres and three channels; ${COMPUTED}`,
          theme,
          () => build(BRUSSELS),
        ] as [string, string, 'light' | 'dark' | 'print', () => Scene],
    ),
    [
      'human-design-centres-glyphs',
      `the same chart, the centres and the lines only; ${COMPUTED}`,
      'light',
      () => build(BRUSSELS, { density: 'glyphs' }),
    ],
    [
      'human-design-centres-full',
      `the same chart with the word beside each centre; ${COMPUTED}`,
      'light',
      () => build(BRUSSELS, { density: 'full' }),
    ],
    [
      'human-design-centres-none',
      'nothing listed: every channel dashed, no second ring',
      'light',
      () => build(NONE(), { density: 'full' }),
    ],
    [
      'human-design-centres-all',
      'everything listed: every channel solid, a second ring in every centre',
      'light',
      () => build(ALL(), { density: 'full' }),
    ],
    [
      'human-design-centres-other-pack',
      'a chart of another pack: the typed state',
      'light',
      () => build(OTHER_PACK({ hash: '0000000000000000' })),
    ],
  ];
  for (const [name, made, theme, make] of cases)
    it(`${name} in the ${theme} theme (${made}) is the golden file, byte for byte, twice`, async () => {
      const svg = sceneToSvg(make(), { mode: 'file', theme });
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.${theme}.svg`));
      expect(sceneToSvg(make(), { mode: 'file', theme })).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, name);
    });

  for (const [language, variant] of [
    ['en', 'sc'],
    ['zh-CN', 'sc'],
    ['zh-TW', 'tc'],
  ] as const)
    it(`human-design-centres-${language} outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(variant),
        });
      const make = () => build(BRUSSELS, { density: 'full', language });
      const svg = out(make());
      await expect(svg).toMatchFileSnapshot(
        join(GOLDEN, `human-design-centres-${language}.light.outlined.svg`),
      );
      expect(out(make())).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
      expect(svg).not.toContain('<text');
    });
});
