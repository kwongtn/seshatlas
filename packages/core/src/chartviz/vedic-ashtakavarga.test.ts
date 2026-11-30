// The Vedic Ashtakavarga picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.3), pure scene tests on the probe chart of
// mm-5a-status.md 7.4 (1990-01-15 06:30 UT at Ayodhya, Lahiri, on the scripted ephemeris of `vedic-test-util.ts`) with the block on
// and the pack's `ashtakavarga.yaml` of mm-5d-status.md 6.2. The twelve rows below are the status table 7.2 (also the expected rows of
// `providers/vedic-blocks.test.ts`), copied by hand and NEVER computed here: `computed, not a published value`.
// Phase 1 of the build: what needs a closed list that the wiring edits (the `vedic:*` terms of `terms.ts`, the kind row, the export
// strings, `sceneCarriesPlace`) is tested in the wiring; here the ids are checked against the lists this module exports.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { p2Findings } from '../guides/p2.js';
import { setEphemerisBackend } from '../providers/ephemeris.js';
import type { ProviderOptions } from '../providers/types.js';
import { type VedicPayload, vedicFacts } from '../providers/vedic.js';
import { ASHTAKAVARGA_YAML } from '../providers/vedic-blocks-test-util.js';
import { birthOf, probeBackend, probeInput, vedicFiles } from '../providers/vedic-test-util.js';
import { stripPhones } from '../redaction/index.js';
import { withHeader } from './header.js';
import { createOutliner, type OutlineVariant, outlineMissing } from './outlines/index.js';
import {
  type Density,
  type RectNode,
  type Scene,
  type SceneNode,
  TERM_ID,
  type TextNode,
  walkNodes,
} from './scene.js';
import { sceneToSvg } from './svg.js';
import { isChartTerm, sceneTerms } from './terms.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';
import {
  buildVedicAshtakavargaInputScene,
  buildVedicAshtakavargaScene,
  VEDIC_ASHTAKAVARGA_DEFAULT_TABLE,
  VEDIC_ASHTAKAVARGA_MARKS,
  VEDIC_ASHTAKAVARGA_OTHER_TERMS,
  VEDIC_ASHTAKAVARGA_REASONS,
  VEDIC_ASHTAKAVARGA_TABLES,
  VEDIC_ASHTAKAVARGA_TERMS,
  type VedicAshtakavargaInput,
  type VedicAshtakavargaTable,
  vedicAshtakavargaOf,
  vedicAshtakavargaRows,
} from './vedic-ashtakavarga.js';
import {
  VEDIC_ASHTAKAVARGA_STRINGS_EN as EN,
  VEDIC_ASHTAKAVARGA_HEADER_EN,
  VEDIC_ASHTAKAVARGA_HEADER_ZH_TW,
  vedicAshtakavargaHeaderWords,
  vedicAshtakavargaWords,
  VEDIC_ASHTAKAVARGA_STRINGS_ZH_CN as ZH,
  VEDIC_ASHTAKAVARGA_STRINGS_ZH_TW as ZH_TW,
} from './vedic-ashtakavarga-strings.js';
import { VEDIC_FRAME, vedicSouthRect, vedicTextBox } from './vedic-square.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const RECORDED = join(
  import.meta.dirname,
  '../../../../fixtures/providers/golden/vedic-blocks-off',
);
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const COMPUTED = 'computed, not a published value';
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];
const TABLES = VEDIC_ASHTAKAVARGA_TABLES;

// ---- the status table 7.2, by hand ---------------------------------------------------------------------------------------------------
// One row for each sign, Mesha first: the Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, the Ascendant, and the seven added.
const HAND = [
  [3, 6, 3, 4, 6, 7, 5, 4, 34],
  [3, 3, 4, 7, 5, 3, 3, 4, 28],
  [5, 5, 6, 4, 4, 2, 3, 4, 29],
  [5, 4, 1, 3, 3, 4, 3, 3, 23],
  [4, 3, 3, 4, 5, 6, 3, 2, 28],
  [5, 5, 3, 7, 7, 4, 3, 6, 34],
  [5, 5, 4, 2, 4, 6, 6, 5, 32],
  [4, 2, 4, 7, 4, 4, 4, 3, 29],
  [3, 3, 3, 4, 5, 3, 1, 4, 22],
  [4, 4, 2, 5, 4, 3, 4, 5, 26],
  [5, 4, 3, 4, 6, 6, 3, 4, 31],
  [2, 5, 3, 3, 3, 4, 1, 5, 21],
] as const;
const COLUMN: Readonly<Record<VedicAshtakavargaTable, number>> = {
  sun: 0,
  moon: 1,
  mars: 2,
  mercury: 3,
  jupiter: 4,
  venus: 5,
  saturn: 6,
  lagna: 7,
  sav: 8,
};
const hand = (table: VedicAshtakavargaTable): number[] =>
  HAND.map((row) => row[COLUMN[table]] as number);
/** The twelve sums of the seven for the pack's other table `libraries-form` (vedic-blocks.test.ts). */
const LIBRARIES_SAV = [33, 29, 29, 23, 28, 34, 32, 29, 22, 26, 30, 22];
const SIGNS = [
  'Mesha',
  'Vrishabha',
  'Mithuna',
  'Karka',
  'Simha',
  'Kanya',
  'Tula',
  'Vrischika',
  'Dhanu',
  'Makara',
  'Kumbha',
  'Meena',
];

// ---- the probe chart ----------------------------------------------------------------------------------------------------------

const REF = 'vedic-default@1.0.0';
let withTable: Record<string, Record<string, unknown>>;
let withoutTable: Record<string, Record<string, unknown>>;
function facts(extra: ProviderOptions = {}, noPlace = false, files = withTable): VedicPayload {
  setEphemerisBackend(probeBackend());
  try {
    const input = noPlace ? probeInput(birthOf({ location: undefined })) : probeInput();
    return structuredClone(vedicFacts(input, { chart_data: files, chart_pack: REF, ...extra }));
  } finally {
    setEphemerisBackend(null);
  }
}
afterEach(() => setEphemerisBackend(null));

let probe: VedicPayload;
beforeAll(() => {
  withoutTable = vedicFiles();
  withTable = { ...withoutTable, './ashtakavarga.yaml': parse(ASHTAKAVARGA_YAML) };
  probe = facts({ ashtakavarga: true });
});

const must = (s: Scene | null): Scene => {
  if (!s) throw new Error('no scene');
  return s;
};
const build = (
  p: VedicPayload,
  o: { density?: Density; language?: string; label?: string; table?: VedicAshtakavargaTable } = {},
) => must(buildVedicAshtakavargaScene(p, o));
const inputOf = (p: VedicPayload): Extract<VedicAshtakavargaInput, { status: 'ok' }> => {
  const i = vedicAshtakavargaOf(p);
  if (i?.status !== 'ok') throw new Error('no counts');
  return i;
};
const all = (s: Pick<Scene, 'layers'>): SceneNode[] => [...walkNodes(s.layers)];
const texts = (s: Scene): TextNode[] => all(s).filter((n): n is TextNode => n.type === 'text');
const node = (s: Scene, key: string): SceneNode => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const has = (s: Scene, key: string) => all(s).some((n) => n.key === key);
const NEUTRAL = new Set(['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face']);
/** The place pattern of the export route's fail-closed scan, copied from `apps/server/src/context/charts-export-scene.ts` (PLACE_KEY): core cannot import the server. */
const PLACE_KEY =
  /^western\.(angles?|houses?)(\.|$)|^vedic\.north\.|^vedic\.south\.mark\.asc(\.|$)|(^|\.)(asc|mc|dsc|ic|vertex)(\.|$)/;
const carriesPlace = (s: Scene): boolean =>
  s.layers.some((l) => l.name === 'houses' || l.name === 'angles') ||
  all(s).some((n) => PLACE_KEY.test(n.key));
const lines = (s: Scene): string[] =>
  [
    s.title,
    s.desc,
    ...all(s).flatMap((n) => [n.label, n.title, n.type === 'text' ? n.text : undefined]),
  ].filter((x): x is string => x !== undefined);
const countOf = (s: Scene, sign: number): TextNode =>
  node(s, `vedic.ashtakavarga.box.${sign}.points`) as TextNode;

// ---- the adapter and the rows -------------------------------------------------------------------------------------------------

describe('vedicAshtakavargaOf and vedicAshtakavargaRows: the payload as the picture reads it', () => {
  it('reads the nine tables of the probe, equal to the status table 7.2 by hand, with the sign names and the pack’s table id', () => {
    const i = inputOf(probe);
    for (const t of TABLES) expect(i.tables[t], t).toEqual(hand(t));
    expect(i.names).toEqual(SIGNS);
    expect(i.pack).toBe('pvr-form');
    expect(Object.keys(i.tables)).toEqual([...TABLES]);
    // the Ascendant's sign is the payload's `lagna.rashi`, counted from 1 by its place in labels.rashi
    const lagna = probe.lagna;
    if (lagna.status !== 'ok') throw new Error('no lagna');
    expect(i.ascendant).toBe(Object.keys(probe.labels.rashi).indexOf(lagna.rashi) + 1);
    expect(i.ascendant).toBe(1);
  });

  it('reads the other pack table when the option names it: the seven added of `libraries-form`', () => {
    const p = facts({ ashtakavarga: true, ashtakavarga_table: 'libraries-form' });
    expect(inputOf(p).tables.sav).toEqual(LIBRARIES_SAV);
    expect(inputOf(p).pack).toBe('libraries-form');
  });

  it('gives the table twin one row for each of the twelve signs, every table in its own cell, one number in each, and no total anywhere', () => {
    const rows = vedicAshtakavargaRows(inputOf(probe));
    expect(rows.map((r) => r.sign)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(rows.map((r) => r.name)).toEqual(SIGNS);
    expect(rows.filter((r) => r.ascendant).map((r) => r.sign)).toEqual([1]);
    for (const [i, r] of rows.entries()) {
      expect(Object.keys(r.points), `row ${i}`).toEqual([...TABLES]);
      expect(Object.values(r.points), `row ${i}`).toEqual([...(HAND[i] as readonly number[])]);
      for (const v of Object.values(r.points)) expect(Number.isInteger(v)).toBe(true);
    }
    expect(JSON.stringify(rows)).not.toMatch(/total|sum|threshold|rank|score|mark/i);
    expect(rows).toHaveLength(12);
  });

  it('is null when the block is off, and the recorded payloads of the blocks-off fixtures have no block', () => {
    const off = facts({});
    expect('ashtakavarga' in off).toBe(false);
    expect(vedicAshtakavargaOf(off)).toBeNull();
    expect(buildVedicAshtakavargaScene(off)).toBeNull();
    expect(buildVedicAshtakavargaScene(facts({ ashtakavarga: false }))).toBeNull();
    for (const file of ['probe.payload.txt', 'probe-no-place.payload.txt']) {
      const p = JSON.parse(readFileSync(join(RECORDED, file), 'utf8')) as VedicPayload;
      expect(vedicAshtakavargaOf(p), file).toBeNull();
      expect(buildVedicAshtakavargaScene(p), file).toBeNull();
    }
  });

  it('is the typed state, with the payload’s reason and nothing else, for every way the block can be on and empty', () => {
    const none = facts({ ashtakavarga: true }, true);
    const withheld = facts({ ashtakavarga: true, withhold_place: true });
    const noFile = facts({ ashtakavarga: true }, false, withoutTable);
    const notLoaded = {
      ...probe,
      ashtakavarga: { status: 'unavailable', reason: 'ephemeris_not_loaded' },
    };
    for (const [p, reason] of [
      [none, 'location_required'],
      [withheld, 'place_withheld'],
      [noFile, 'not_in_pack'],
      [notLoaded as unknown as VedicPayload, 'ephemeris_not_loaded'],
    ] as const) {
      expect(vedicAshtakavargaOf(p), reason).toEqual({ status: 'unavailable', reason });
      expect(vedicAshtakavargaRows(vedicAshtakavargaOf(p) as VedicAshtakavargaInput)).toEqual([]);
    }
    expect([...VEDIC_ASHTAKAVARGA_REASONS]).toEqual([
      'location_required',
      'place_withheld',
      'not_in_pack',
      'ephemeris_not_loaded',
    ]);
  });

  it('refuses a block it cannot read: a table missing, a list of 11, a negative count, a fraction, a count over 999, an unknown reason, an unknown status', () => {
    type Block = {
      status: string;
      reason?: string;
      bav: { points: number[] }[];
      lagna: { points: number[] } | undefined;
      sav: number[];
    };
    const bad = (edit: (a: Block) => void): VedicPayload => {
      const p = structuredClone(probe);
      edit(p.ashtakavarga as unknown as Block);
      return p;
    };
    for (const p of [
      bad((a) => a.bav.pop()),
      bad((a) => a.bav[0]?.points.pop()),
      bad((a) => {
        (a.bav[1] as { points: number[] }).points[3] = -1;
      }),
      bad((a) => {
        a.sav[2] = 1.5;
      }),
      bad((a) => {
        (a.lagna as { points: number[] }).points[0] = 1000;
      }),
      bad((a) => {
        a.lagna = undefined;
      }),
      bad((a) => {
        a.status = 'other';
      }),
      bad((a) => {
        a.status = 'unavailable';
        a.reason = 'because';
      }),
    ]) {
      expect(vedicAshtakavargaOf(p)).toBeNull();
      expect(buildVedicAshtakavargaScene(p)).toBeNull();
    }
  });

  it('draws without names or an Ascendant when the payload has none, and says no plain id of the pack that is not one', () => {
    const p = structuredClone(probe);
    p.labels.rashi = {};
    expect(inputOf(p).names).toBeNull();
    expect(inputOf(p).ascendant).toBeNull();
    const q = structuredClone(probe);
    q.lagna = { status: 'unavailable', reason: 'location_required' };
    expect(inputOf(q).ascendant).toBeNull();
    expect(inputOf(q).names).toEqual(SIGNS);
    for (const id of ['12345678', '1234-5678', 'a1b2', '', 'x'.repeat(21), 'has space', '-a'])
      expect(
        (vedicAshtakavargaOf(withTableId(probe, id)) as { pack: string | null }).pack,
        id,
      ).toBeNull();
    for (const id of ['pvr-form', 'a12', 'libraries-form', 'v2'])
      expect(
        (vedicAshtakavargaOf(withTableId(probe, id)) as { pack: string | null }).pack,
        id,
      ).toBe(id);
  });
});

const withTableId = (p: VedicPayload, id: string): VedicPayload => {
  const q = structuredClone(p);
  (q.ashtakavarga as { table: string }).table = id;
  return q;
};

// ---- the boxes: the number of points of the chosen table in the box of each sign -----------------------------------------------

describe('the twelve boxes carry the exact numbers of the chosen table, each in its own sign', () => {
  it('puts, for every table and every density, the count of sign n (from the hand table) in the box of sign n and nowhere else', () => {
    for (const table of TABLES)
      for (const density of DENSITIES) {
        const s = build(probe, { table, density });
        for (let sign = 1; sign <= 12; sign++) {
          const t = countOf(s, sign);
          const want = (hand(table) as number[])[sign - 1] as number;
          expect(t.text, `${table} ${density} ${sign}`).toBe(String(want));
          const r = vedicSouthRect(sign);
          const b = vedicTextBox(t);
          expect(b.x0, `${table} ${sign}`).toBeGreaterThanOrEqual(r.x);
          expect(b.x1, `${table} ${sign}`).toBeLessThanOrEqual(r.x + r.w);
          expect(b.y0, `${table} ${sign}`).toBeGreaterThanOrEqual(r.y);
          expect(b.y1, `${table} ${sign}`).toBeLessThanOrEqual(r.y + r.h);
        }
        expect(texts(s).filter((t) => t.key.endsWith('.points'))).toHaveLength(12);
      }
  });

  it('keeps the South square’s fixed boxes: Mesha is the second box of the top row, the signs run clockwise, the middle is free', () => {
    const s = build(probe, { density: 'labelled' });
    const rect = (sign: number) => node(s, `vedic.ashtakavarga.box.${sign}.frame`) as RectNode;
    expect([rect(1).x, rect(1).y]).toEqual([170, 20]);
    expect([rect(2).x, rect(2).y]).toEqual([320, 20]);
    expect([rect(3).x, rect(3).y]).toEqual([470, 20]);
    expect([rect(4).x, rect(4).y]).toEqual([470, 170]);
    expect([rect(7).x, rect(7).y]).toEqual([320, 470]);
    expect([rect(12).x, rect(12).y]).toEqual([20, 20]);
    for (let sign = 1; sign <= 12; sign++) {
      const r = rect(sign);
      expect([r.w, r.h]).toEqual([150, 150]);
      expect(r).toMatchObject(vedicSouthRect(sign));
    }
    // each box carries its sign numeral (a number from 1 to 12) in the corner of its own box, at every density but glyphs
    for (let sign = 1; sign <= 12; sign++) {
      const n = node(s, `vedic.ashtakavarga.box.${sign}.sign`) as TextNode;
      expect(n.text).toBe(String(sign));
      expect(n.x).toBe(vedicSouthRect(sign).x + 144);
    }
    // the caption sits in the free middle of the square (the four middle boxes of the 4 by 4 grid)
    for (const t of texts(s).filter((x) => x.key.startsWith('vedic.ashtakavarga.caption.'))) {
      const b = vedicTextBox(t);
      expect([b.x0, b.x1].every((x) => x >= 170 && x <= 470)).toBe(true);
      expect([b.y0, b.y1].every((y) => y >= 170 && y <= 470)).toBe(true);
    }
  });

  it('shows the seven added of the other pack table in its own boxes', () => {
    const p = facts({ ashtakavarga: true, ashtakavarga_table: 'libraries-form' });
    const s = build(p, { table: 'sav' });
    for (let sign = 1; sign <= 12; sign++)
      expect(countOf(s, sign).text).toBe(String(LIBRARIES_SAV[sign - 1]));
  });

  it('draws the seven added by default, and refuses a table that is not one of the nine', () => {
    expect(VEDIC_ASHTAKAVARGA_DEFAULT_TABLE).toBe('sav');
    expect(JSON.stringify(build(probe))).toBe(JSON.stringify(build(probe, { table: 'sav' })));
    for (const table of ['bphs', '', 'SAV', 'total', 'rahu', 'ketu', 'pvr-form'])
      expect(
        buildVedicAshtakavargaScene(probe, { table: table as VedicAshtakavargaTable }),
        table,
      ).toBeNull();
    // each table is its own picture, with its own scene id (the name of the table is in a key)
    const ids = TABLES.map((table) => build(probe, { table }).id);
    expect(new Set(ids).size).toBe(9);
  });

  it('names the table in the middle, in every density: the grahas’ names, the Ascendant, and the seven added', () => {
    for (const table of TABLES)
      for (const density of DENSITIES) {
        const s = build(probe, { table, density });
        expect((node(s, `vedic.ashtakavarga.caption.${table}`) as TextNode).text).toBe(
          EN.tables[table],
        );
        expect(has(s, 'vedic.ashtakavarga.caption.title')).toBe(density !== 'glyphs');
        expect(s.desc.startsWith(EN.desc.replace('{table}', EN.tables[table]))).toBe(true);
      }
    expect(EN.tables.sav).toBe('Seven added');
    expect(EN.tables.lagna).toBe('Ascendant');
    expect(ZH.tables.sav).toBe('七曜相加');
    expect(ZH_TW.tables.lagna).toBe('上升點');
  });

  it('marks the Ascendant’s box with a stroke and the word from `labelled` up (the South square’s mark), and not at `glyphs`', () => {
    for (const density of ['labelled', 'full'] as const) {
      const s = build(probe, { density });
      const g = node(s, 'vedic.ashtakavarga.mark.asc');
      expect(g.type).toBe('g');
      expect((node(s, 'vedic.ashtakavarga.mark.asc.name') as TextNode).text).toBe('Asc');
      // inside the box of sign 1, at its top left corner
      const r = vedicSouthRect(1);
      const stroke = node(s, 'vedic.ashtakavarga.mark.asc.stroke') as { x1: number; y1: number };
      expect([stroke.x1, stroke.y1]).toEqual([r.x, r.y + 30]);
      expect(g.links).toContain('vedic.ashtakavarga.box.1');
      expect(g.term).toBe('angle:ascendant');
      expect(s.layers.some((l) => l.name === 'angles')).toBe(true);
    }
    const glyphs = build(probe, { density: 'glyphs' });
    expect(has(glyphs, 'vedic.ashtakavarga.mark.asc')).toBe(false);
    expect(glyphs.layers.some((l) => l.name === 'angles')).toBe(false);
  });

  it('writes the sign names at the density `full` only, and the pack’s table id there only', () => {
    for (const density of DENSITIES) {
      const s = build(probe, { density });
      for (let sign = 1; sign <= 12; sign++)
        expect(has(s, `vedic.ashtakavarga.box.${sign}.name`), `${density} ${sign}`).toBe(
          density === 'full',
        );
      expect(has(s, 'vedic.ashtakavarga.caption.pack')).toBe(density === 'full');
    }
    const full = build(probe, { density: 'full' });
    expect((node(full, 'vedic.ashtakavarga.box.4.name') as TextNode).text).toBe('Karka');
    expect((node(full, 'vedic.ashtakavarga.caption.pack') as TextNode).text).toBe(
      'Pack table: pvr-form',
    );
    const noNames = structuredClone(probe);
    noNames.labels.rashi = {};
    expect(has(build(noNames, { density: 'full' }), 'vedic.ashtakavarga.box.1.name')).toBe(false);
    expect(build(noNames, { density: 'full' }).desc).toContain('Sign 1: 3');
  });
});

// ---- the block off, the typed states, the place ----------------------------------------------------------------------------------

describe('a block that is on without counts draws one frame with one sentence, and nothing of the place', () => {
  const states: [string, () => VedicPayload, (typeof VEDIC_ASHTAKAVARGA_REASONS)[number]][] = [
    ['no place', () => facts({ ashtakavarga: true }, true), 'location_required'],
    ['place withheld', () => facts({ ashtakavarga: true, withhold_place: true }), 'place_withheld'],
    [
      'no table in the pack',
      () => facts({ ashtakavarga: true }, false, withoutTable),
      'not_in_pack',
    ],
    [
      'ephemeris not loaded',
      () =>
        ({
          ...probe,
          ashtakavarga: { status: 'unavailable', reason: 'ephemeris_not_loaded' },
        }) as unknown as VedicPayload,
      'ephemeris_not_loaded',
    ],
  ];

  it('is one frame and one wrapped sentence in every density and language, with no number, no sign, no Ascendant and no place', () => {
    for (const [name, make, reason] of states)
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN', 'zh-TW']) {
          const s = build(make(), { density, language, label: 'Person 5D6E7A', table: 'moon' });
          const W = vedicAshtakavargaWords(language);
          expect(
            all(s)
              .filter((x) => x.key !== 'vedic.ashtakavarga.background')
              .map((x) => x.key.replace(/\d+$/, 'N')),
            name,
          ).toEqual([
            'vedic.ashtakavarga.state.frame',
            ...texts(s).map(() => 'vedic.ashtakavarga.state.text.N'),
          ]);
          expect(
            texts(s)
              .map((t) => t.text)
              .join(language === 'en' ? ' ' : ''),
          ).toBe(W.states[reason]);
          expect(s.desc).toBe(W.states[reason]);
          expect(s.title).toBe(`${W.title}: Person 5D6E7A`);
          expect(s.layers.map((l) => l.name)).toEqual(['background']);
          expect(texts(s).some((t) => /\d/.test(t.text))).toBe(false);
          expect(carriesPlace(s)).toBe(false);
        }
  });

  it('holds no count in its input either: the place-free input is `{ status, reason }` and nothing more', () => {
    for (const [name, make, reason] of states)
      expect(JSON.stringify(vedicAshtakavargaOf(make())), name).toBe(
        JSON.stringify({ status: 'unavailable', reason }),
      );
  });

  it('draws the typed state from an input built by hand, and refuses a state it does not know', () => {
    const s = must(
      buildVedicAshtakavargaInputScene({ status: 'unavailable', reason: 'place_withheld' }),
    );
    expect(texts(s).length).toBeGreaterThan(0);
    for (const input of [
      { status: 'unavailable', reason: 'other' },
      { status: 'other' },
      null,
    ] as unknown as VedicAshtakavargaInput[])
      expect(buildVedicAshtakavargaInputScene(input)).toBeNull();
  });

  it('carries the place in the scene with the numbers when the Ascendant is marked (its mark and layer), so the export gate sees it; the numbers of a scene without the mark are place-derived all the same', () => {
    // The WHOLE block is place-derived (the Ascendant is a source of every table): a scene of counts is a chart that had the place,
    // whether or not the Ascendant is marked. The scan of the route finds only the mark (key `...asc`, layer `angles`); the route
    // must therefore gate the kind on the place itself (docs: the report of this slice), as it does `vedic-north`.
    expect(carriesPlace(build(probe, { density: 'labelled' }))).toBe(true);
    expect(carriesPlace(build(probe, { density: 'full' }))).toBe(true);
    const noMark = structuredClone(probe);
    noMark.lagna = { status: 'unavailable', reason: 'location_required' };
    expect(carriesPlace(build(noMark, { density: 'labelled' }))).toBe(false);
    // the typed state, the only scene a place-free payload can give, carries none
    expect(carriesPlace(build(facts({ ashtakavarga: true }, true)))).toBe(false);
    expect(carriesPlace(build(facts({ ashtakavarga: true, withhold_place: true })))).toBe(false);
  });

  it('reads no field of the payload beyond the list of its header: a payload with everything else removed gives the same scene', () => {
    const slim = {
      ashtakavarga: probe.ashtakavarga,
      labels: { rashi: probe.labels.rashi },
      lagna: probe.lagna,
    } as unknown as VedicPayload;
    for (const density of DENSITIES)
      for (const table of TABLES)
        expect(JSON.stringify(build(slim, { density, table }))).toBe(
          JSON.stringify(build(probe, { density, table })),
        );
    // the Ascendant's box needs `lagna.rashi` and nothing else of the Ascendant (no longitude, no houses, no cusps)
    const lean = structuredClone(slim) as unknown as { lagna: Record<string, unknown> };
    lean.lagna = { status: 'ok', rashi: (probe.lagna as { rashi: string }).rashi };
    expect(JSON.stringify(build(lean as unknown as VedicPayload))).toBe(
      JSON.stringify(build(probe)),
    );
  });
});

// ---- no hue, no weight, no threshold, no total, no meaning ----------------------------------------------------------------------------

describe('neutral by construction', () => {
  it('uses neutral tones only, the layers and the six node types of the closed lists, and no halo', () => {
    for (const density of DENSITIES)
      for (const table of TABLES) {
        const s = build(probe, { density, table });
        expect(s.layers.map((l) => l.name)).toEqual(
          density === 'glyphs'
            ? ['background', 'grid', 'cycles']
            : ['background', 'grid', 'signs', 'angles', 'cycles'],
        );
        for (const n of all(s)) {
          expect(['g', 'path', 'line', 'circle', 'rect', 'text']).toContain(n.type);
          if (n.type !== 'g') expect(NEUTRAL.has(n.tone), `${n.key} ${n.tone}`).toBe(true);
          if ('fill' in n && n.fill) expect(NEUTRAL.has(n.fill), `${n.key} fill`).toBe(true);
          if (n.type === 'text') expect(n.halo).toBeUndefined();
        }
      }
  });

  it('draws every box the same and every count the same, whatever the count: one tone, size, weight and role, one frame style (no colour, weight or outline by count)', () => {
    // a table with a 0 and a 56 and a 7 in it, and the probe's own
    for (const p of [probe, spread(probe)])
      for (const table of TABLES)
        for (const density of DENSITIES) {
          const s = build(p, { table, density });
          const counts = texts(s).filter((t) => t.key.endsWith('.points'));
          const shape = (t: TextNode) => {
            const {
              key: _k,
              text: _t,
              label: _l,
              title: _ti,
              x: _x,
              y: _y,
              links: _li,
              ...rest
            } = t;
            return JSON.stringify(rest);
          };
          expect(new Set(counts.map(shape)).size, `${table} ${density}`).toBe(1);
          const frames = all(s).filter((n): n is RectNode => /\.box\.\d+\.frame$/.test(n.key));
          expect(frames).toHaveLength(12);
          expect(
            new Set(
              frames.map((f) => `${f.tone} ${f.fill} ${f.width} ${f.role} ${f.dash} ${f.cap}`),
            ),
          ).toEqual(new Set(['line.strong face 1.5 cell undefined undefined']));
          expect(counts.map((t) => t.tone)).toEqual(Array(12).fill('ink'));
        }
    // the picture of a table of 0s and the picture of a table of 56s differ in the text only
    const zero = flatTable(probe, 0);
    const big = flatTable(probe, 56);
    const strip = (s: Scene) =>
      JSON.stringify(
        all(s).map((n) => ({
          ...n,
          text: undefined,
          label: undefined,
          title: undefined,
          links: undefined,
        })),
      );
    expect(strip(build(zero))).toBe(strip(build(big)));
  });

  it('writes no total: no sum of a table, no total of all, no row or column sum in any text, label, tooltip, description or table row', () => {
    // sums of the hand table: the column sums (337 for the seven added, 48 49 39 54 56 52 39 and 49 for the others) and the row sums
    const sums = new Set<string>();
    for (const t of TABLES) sums.add(String(hand(t).reduce((a, b) => a + b, 0)));
    for (const row of HAND) sums.add(String(row.reduce((a, b) => a + b, 0)));
    expect([...sums].every((x) => Number(x) > 34)).toBe(true);
    for (const table of TABLES)
      for (const density of DENSITIES) {
        const s = build(probe, { table, density });
        // the only numbers anywhere: the twelve counts of the table drawn and the sign numerals 1 to 12
        const allowed = new Set([
          ...hand(table).map(String),
          ...SIGNS.map((_, i) => String(i + 1)),
        ]);
        for (const line of lines(s))
          for (const token of line.match(/\d+/g) ?? [])
            expect(allowed.has(token), `${table} ${density}: ${token} in ${line}`).toBe(true);
        for (const t of texts(s))
          if (/\d/.test(t.text))
            expect(/\.(points|sign)$/.test(t.key), `${t.key} ${t.text}`).toBe(true);
        expect(lines(s).join(' ')).not.toMatch(/\b(total|sum|all|overall|threshold)\b/i);
      }
    expect(JSON.stringify(vedicAshtakavargaRows(inputOf(probe)))).not.toContain('337');
  });

  it('keeps every key inside the closed list of mark families (`vedic.` + one of VEDIC_ASHTAKAVARGA_MARKS) and names no pack table, graha or rule in a key but the nine tables', () => {
    expect(VEDIC_ASHTAKAVARGA_MARKS).toEqual([
      'ashtakavarga.background',
      'ashtakavarga.frame',
      'ashtakavarga.box',
      'ashtakavarga.caption',
      'ashtakavarga.mark',
      'ashtakavarga.state',
    ]);
    const states = [
      facts({ ashtakavarga: true }, true),
      facts({ ashtakavarga: true, withhold_place: true }),
    ];
    for (const p of [probe, ...states])
      for (const density of DENSITIES)
        for (const table of TABLES) {
          const s = build(p, { density, table });
          for (const n of all(s)) {
            expect(
              VEDIC_ASHTAKAVARGA_MARKS.some(
                (m) => n.key === `vedic.${m}` || n.key.startsWith(`vedic.${m}.`),
              ),
              n.key,
            ).toBe(true);
            // a key never holds the pack's table id or a sign name
            expect(n.key).not.toContain('pvr-form');
            for (const name of SIGNS) expect(n.key.toLowerCase()).not.toContain(name.toLowerCase());
          }
          expect(new Set(sceneKeysOf(s)).size).toBe(sceneKeysOf(s).length);
        }
  });

  it('carries only the terms of its closed lists: bindu on the counts of a table, sarva on the seven added, and the planets’ and the Ascendant’s ids on the name of a table', () => {
    expect(VEDIC_ASHTAKAVARGA_TERMS).toEqual(['vedic:bindu', 'vedic:sarva']);
    expect(VEDIC_ASHTAKAVARGA_OTHER_TERMS).toHaveLength(8);
    for (const id of [...VEDIC_ASHTAKAVARGA_TERMS, ...VEDIC_ASHTAKAVARGA_OTHER_TERMS])
      expect(TERM_ID.test(id), id).toBe(true);
    for (const id of VEDIC_ASHTAKAVARGA_OTHER_TERMS) expect(isChartTerm(id), id).toBe(true);
    const allowed = new Set([...VEDIC_ASHTAKAVARGA_TERMS, ...VEDIC_ASHTAKAVARGA_OTHER_TERMS]);
    for (const table of TABLES)
      for (const density of DENSITIES) {
        const s = build(probe, { table, density });
        for (const id of sceneTerms(s)) expect(allowed.has(id), `${table} ${id}`).toBe(true);
        for (let sign = 1; sign <= 12; sign++) {
          expect(countOf(s, sign).term).toBe(table === 'sav' ? 'vedic:sarva' : 'vedic:bindu');
          // the box is the mark a person pins: it carries the term of its count, so the (i) of a pinned box is found on the mark itself
          expect(node(s, `vedic.ashtakavarga.box.${sign}`).term).toBe(countOf(s, sign).term);
        }
        const name = node(s, `vedic.ashtakavarga.caption.${table}`) as TextNode;
        expect(name.term).toBe(
          table === 'sav'
            ? 'vedic:sarva'
            : table === 'lagna'
              ? 'angle:ascendant'
              : `planet:${table}`,
        );
      }
    expect(new Set(sceneTerms(build(probe, { table: 'moon' })))).toEqual(
      new Set(['vedic:bindu', 'planet:moon', 'angle:ascendant']),
    );
    expect(new Set(sceneTerms(build(probe, { table: 'sav' })))).toEqual(
      new Set(['vedic:sarva', 'angle:ascendant']),
    );
    expect(sceneTerms(build(facts({ ashtakavarga: true }, true)))).toEqual([]);
  });

  it('says no word of what a point, a table or a sign means: no verdict, no ranking, no pattern name, in any text, label, tooltip or description (English and Chinese)', () => {
    const refused =
      /\b(good|bad|strong|weak|best|worst|lucky|unlucky|auspicious|benefic|malefic|favou?rable|score|rank|high|low|above|below|average|threshold|bindu|sarva|prastara|kakshya|trikona|shodhana|pinda|destiny|fate)\b/i;
    for (const p of [probe, spread(probe)])
      for (const table of TABLES)
        for (const density of DENSITIES)
          for (const language of ['en', 'zh-CN', 'zh-TW']) {
            const s = build(p, { density, language, table, label: 'Person 5D6E7A' });
            for (const line of lines(s)) {
              expect(refused.test(line), `${language}: ${line}`).toBe(false);
              expect(/[吉凶强弱好坏命运高低平均]/.test(line), line).toBe(false);
            }
          }
  });

  it('takes a style’s own word for the Ascendant mark, as the squares do (`vedic.asc`)', () => {
    const style = {
      ref: null,
      palette: null,
      glyphs: {},
      layout: {},
      labels: { 'vedic.asc': 'Lg' },
    };
    const s = must(
      buildVedicAshtakavargaScene(probe, {
        style: style as unknown as import('./style.js').ChartStyle,
      }),
    );
    expect((node(s, 'vedic.ashtakavarga.mark.asc.name') as TextNode).text).toBe('Lg');
    expect((node(build(probe), 'vedic.ashtakavarga.mark.asc.name') as TextNode).text).toBe('Asc');
  });
});

const sceneKeysOf = (s: Scene) => all(s).map((n) => n.key);

/** The probe with the twelve counts of every table replaced by a spread: a 0, a 56 and the rest between, so a count that changed a mark would show. */
function spread(p: VedicPayload): VedicPayload {
  const q = structuredClone(p);
  const a = q.ashtakavarga as unknown as {
    bav: { points: number[] }[];
    lagna: { points: number[] };
    sav: number[];
  };
  const pick = (i: number) => [0, 56, 7, 1, 33, 8, 0, 21, 2, 56, 4, 11][i] as number;
  for (const b of a.bav) b.points = b.points.map((_, i) => pick(i));
  a.lagna.points = a.lagna.points.map((_, i) => pick(11 - i));
  a.sav = a.sav.map((_, i) => pick((i + 5) % 12));
  return q;
}
/** The probe with every count of every table equal to `n`. */
function flatTable(p: VedicPayload, n: number): VedicPayload {
  const q = structuredClone(p);
  const a = q.ashtakavarga as unknown as {
    bav: { points: number[] }[];
    lagna: { points: number[] };
    sav: number[];
  };
  for (const b of a.bav) b.points = b.points.map(() => n);
  a.lagna.points = a.lagna.points.map(() => n);
  a.sav = a.sav.map(() => n);
  return q;
}

// ---- the redaction trap ------------------------------------------------------------------------------------------------------------

describe('the redaction trap: no number run the redactor would turn into [phone]', () => {
  const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;

  it('passes through the redactor unchanged: every text node, label and tooltip, the title and the description, nine tables, three densities, three languages, the states too', () => {
    const payloads = [
      probe,
      spread(probe),
      facts({ ashtakavarga: true }, true),
      facts({ ashtakavarga: true, withhold_place: true }),
      withTableId(probe, 'a1234'),
    ];
    for (const p of payloads)
      for (const table of TABLES)
        for (const density of DENSITIES)
          for (const language of ['en', 'zh-CN', 'zh-TW'])
            for (const line of lines(
              build(p, { density, language, table, label: 'Person 5D6E7A' }),
            )) {
              const where = `${table} ${density} ${language}: ${line}`;
              expect(stripPhones(line), where).toBe(line);
              expect(/\d{8,}/.test(line), where).toBe(false);
              expect(runs.test(line), where).toBe(false);
            }
  });

  it('holds one number in a text node (the pack’s id may hold one more), and always puts a count next to the name of its sign', () => {
    for (const density of DENSITIES)
      for (const language of ['en', 'zh-CN'])
        for (const t of texts(build(probe, { density, language }))) {
          const tokens = t.text.match(/\d+/g) ?? [];
          expect(tokens.length, `${t.key}: ${t.text}`).toBeLessThanOrEqual(1);
        }
    const s = build(probe, { table: 'moon', density: 'full' });
    expect(countOf(s, 1).label).toBe('Mesha: 6');
    expect(countOf(s, 12).title).toBe('Meena: 5');
    expect(s.desc).toBe(
      'Vedic Ashtakavarga points, Moon: the twelve signs in fixed boxes, each with its number of points. ' +
        'Mesha: 6; Vrishabha: 3; Mithuna: 5; Karka: 4; Simha: 3; Kanya: 5; Tula: 5; Vrischika: 2; Dhanu: 3; Makara: 4; Kumbha: 4; Meena: 5.',
    );
    expect(build(probe, { label: 'Person 5D6E7A' }).title).toBe(
      'Vedic Ashtakavarga points: Person 5D6E7A',
    );
    // no bare run of counts: a count is never next to another without its name
    for (const l of lines(build(probe, { table: 'sav' }))) expect(l).not.toMatch(/\d[ ,;]+\d/);
  });

  it('writes the pack’s id at the density full only when it is a plain id, so a hand-made id cannot become a number run', () => {
    expect(
      has(
        build(withTableId(probe, '12345678'), { density: 'full' }),
        'vedic.ashtakavarga.caption.pack',
      ),
    ).toBe(false);
    expect(
      has(
        build(withTableId(probe, '1234-5678'), { density: 'full' }),
        'vedic.ashtakavarga.caption.pack',
      ),
    ).toBe(false);
    expect(
      (
        node(
          build(withTableId(probe, 'form-2'), { density: 'full' }),
          'vedic.ashtakavarga.caption.pack',
        ) as TextNode
      ).text,
    ).toBe('Pack table: form-2');
  });
});

// ---- the picture survives the header of an exported file; determinism, closed SVG -----------------------------------------------------

describe('the builder is deterministic and the files are closed SVG', () => {
  it('builds the same scene twice, byte for byte, in every theme, density and table, and the typed state too', () => {
    for (const p of [
      probe,
      spread(probe),
      facts({ ashtakavarga: true }, true),
      facts({ ashtakavarga: true, withhold_place: true }),
    ])
      for (const density of DENSITIES)
        for (const table of ['sav', 'lagna', 'sun'] as const) {
          const a = build(p, { density, table });
          const b = build(p, { density, table });
          expect(JSON.stringify(a)).toBe(JSON.stringify(b));
          expect(a.id).toBe(b.id);
          for (const theme of THEMES) {
            const svg = sceneToSvg(a, { mode: 'file', theme });
            expect(sceneToSvg(b, { mode: 'file', theme })).toBe(svg);
            expectClosedSvg(svg, `0 0 ${a.width} ${a.height}`, `${theme} ${density} ${table}`);
          }
        }
  });

  it('moves under a header (withHeader) and still serialises, as a picture and as the typed state', () => {
    for (const s of [
      build(probe, { density: 'full' }),
      build(facts({ ashtakavarga: true }, true)),
    ]) {
      const h = withHeader(s, [
        { text: 'Vedic Ashtakavarga points', strong: true },
        { text: 'As of 2026-11-26' },
      ]);
      expect(h.height).toBeGreaterThan(s.height);
      expectClosedSvg(
        sceneToSvg(h, { mode: 'file', theme: 'light' }),
        `0 0 ${h.width} ${h.height}`,
        'header',
      );
    }
  });

  it('stays small: under 120 nodes and 40 KB at the density full', () => {
    const s = build(probe, { density: 'full' });
    expect(all(s).length).toBeLessThan(120);
    expect(sceneToSvg(s, { mode: 'file', theme: 'light' }).length).toBeLessThan(40_000);
    expect([s.width, s.height]).toEqual([VEDIC_FRAME.size, VEDIC_FRAME.size]);
  });
});

// ---- the words -----------------------------------------------------------------------------------------------------------------------

const flat = (v: unknown): string[] =>
  typeof v === 'string'
    ? [v]
    : Array.isArray(v)
      ? v.flatMap(flat)
      : v && typeof v === 'object'
        ? Object.values(v).flatMap(flat)
        : [];

describe('the words', () => {
  it('are the same table in three languages: the same keys, the same placeholders, the nine tables and the four reasons', () => {
    for (const W of [ZH, ZH_TW]) {
      expect(Object.keys(W).sort()).toEqual(Object.keys(EN).sort());
      expect(Object.keys(W.tables)).toEqual(Object.keys(EN.tables));
      expect(Object.keys(W.states)).toEqual(Object.keys(EN.states));
      for (const k of ['desc', 'packTable'] as const)
        expect(W[k].match(/\{(table|id)\}/g), k).toEqual(EN[k].match(/\{(table|id)\}/g));
    }
    expect(Object.keys(EN.tables)).toEqual([...TABLES]);
    expect(Object.keys(EN.states)).toEqual([...VEDIC_ASHTAKAVARGA_REASONS]);
    expect(vedicAshtakavargaWords('en')).toBe(EN);
    expect(vedicAshtakavargaWords('zh-CN')).toBe(ZH);
    expect(vedicAshtakavargaWords('zh-TW')).toBe(ZH_TW);
    expect(vedicAshtakavargaWords('fr')).toBe(EN);
    expect(Object.keys(vedicAshtakavargaHeaderWords('zh-TW')).sort()).toEqual(
      Object.keys(VEDIC_ASHTAKAVARGA_HEADER_EN).sort(),
    );
    // the names of the tables are the tab's words
    expect(ZH.tables.sun).toBe('太阳');
    expect(ZH_TW.tables.sun).toBe('太陽');
    expect(ZH.asc).toBe('上升');
  });

  it('say nothing of what a point, a table or a sign means (the P2 word scan of the guides, every string), and hold no 会 in Simplified Chinese', () => {
    for (const [l, W] of [
      ['en', EN],
      ['zh-CN', ZH],
      ['zh-TW', ZH_TW],
    ] as const)
      for (const s of [...flat(W), ...flat(vedicAshtakavargaHeaderWords(l))])
        expect(p2Findings(s, l), `${l}: ${s}`).toEqual([]);
    for (const s of [...flat(ZH), ...flat(vedicAshtakavargaHeaderWords('zh-CN'))])
      for (const c of HUI) expect(s.includes(c), s).toBe(false);
  });

  it('draw every character inside the outlined set, the twelve sign names of the probe included, so an English, a zh-CN and a zh-TW file can be outlined', () => {
    for (const [W, H, v] of [
      [EN, vedicAshtakavargaHeaderWords('en'), 'sc'],
      [ZH, vedicAshtakavargaHeaderWords('zh-CN'), 'sc'],
      [ZH_TW, VEDIC_ASHTAKAVARGA_HEADER_ZH_TW, 'tc'],
    ] as const)
      expect(
        [...flat(W), ...flat(H)].flatMap((s) => outlineMissing(s, v as OutlineVariant)),
      ).toEqual([]);
    for (const v of ['sc', 'tc'] as const) {
      for (const n of Object.values(probe.labels.rashi))
        expect(outlineMissing(n, v), n).toEqual([]);
      for (const g of ['Ashtakavarga', 'Pack table: pvr-form', 'libraries-form'])
        expect(outlineMissing(g, v)).toEqual([]);
    }
  });

  it('keep the picture’s own name: the header names it and takes the shared Vedic approximate-time sentence (the Ascendant is in it)', () => {
    expect(VEDIC_ASHTAKAVARGA_HEADER_EN.kinds['vedic-ashtakavarga']).toBe(EN.title);
    expect(vedicAshtakavargaHeaderWords('zh-CN').kinds['vedic-ashtakavarga']).toBe(ZH.title);
    expect(Object.keys(VEDIC_ASHTAKAVARGA_HEADER_EN)).toEqual(['kinds']);
  });

  it('keep the outline data out of the builder: it imports no outlines module and no node module', () => {
    for (const f of ['vedic-ashtakavarga.ts', 'vedic-ashtakavarga-strings.ts'])
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'(\.\/outlines|node:)/,
      );
  });
});

// ---- the golden files ------------------------------------------------------------------------------------------------------------------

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
          'vedic-ashtakavarga',
          `the probe chart, the seven added, sign numerals and the Ascendant mark; ${COMPUTED}`,
          theme,
          () => build(probe),
        ] as [string, string, 'light' | 'dark' | 'print', () => Scene],
    ),
    [
      'vedic-ashtakavarga-glyphs',
      `the same, the counts and the name of the table only; ${COMPUTED}`,
      'light',
      () => build(probe, { density: 'glyphs' }),
    ],
    [
      'vedic-ashtakavarga-full',
      `the same with the sign names and the pack's table id; ${COMPUTED}`,
      'light',
      () => build(probe, { density: 'full' }),
    ],
    [
      'vedic-ashtakavarga-lagna',
      `the Ascendant's own table; ${COMPUTED}`,
      'light',
      () => build(probe, { table: 'lagna' }),
    ],
    [
      'vedic-ashtakavarga-moon-full',
      `the Moon's table at the density full; ${COMPUTED}`,
      'light',
      () => build(probe, { table: 'moon', density: 'full' }),
    ],
    [
      'vedic-ashtakavarga-place-withheld',
      `the block with the place withheld: the typed state, no number; ${COMPUTED}`,
      'light',
      () => build(facts({ ashtakavarga: true, withhold_place: true })),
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
    it(`vedic-ashtakavarga-${language} outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(variant),
        });
      const make = () => build(probe, { density: 'full', language });
      const svg = out(make());
      await expect(svg).toMatchFileSnapshot(
        join(GOLDEN, `vedic-ashtakavarga-${language}.light.outlined.svg`),
      );
      expect(out(make())).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
      expect(svg).not.toContain('<text');
    });
});
