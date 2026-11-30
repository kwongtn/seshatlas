// The Mesoamerican cycles picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.1), pure scene tests. The registry row, the term space of
// the kind, the export strings and the header words are tested where the wiring is. Vectors: the payloads of the repository's own Mesoamerican
// provider with the built-in pack `mesoamerican-default` (the civil date only is read), `computed, not a published value`, except that
// 2012-12-21 is 13.0.0.0.0 = 4 Ajaw 3 K'ank'in under 584283, position 160 (SPEC 12.9; published). The others are hand-checked below against
// `mesoamerican-calendar.ts` (n is the Julian day number minus the correlation; the position of the count is ((n + 159) mod 260) + 1 and the
// position in the Haab year is ((n + 348) mod 365) + 1):
//   2012-12-21  n 1872000   1872159 mod 260 = 159 -> position 160;  1872348 mod 365 = 263 -> Haab position 264 (period 14 K'ank'in, day 3)
//   2026-11-29  n 1877091   1877250 mod 260 = 50  -> position 51;   1877439 mod 365 = 244 -> Haab position 245 (period 13 Mak, day 4)
//   1992-10-24  n 1864637   1864796 mod 260 = 76  -> position 77;   1864985 mod 365 = 200 -> Haab position 201 (period 11 Sak, day 0)
//   2026-03-25  n 1876842   1877001 mod 260 = 61  -> position 62;   1877190 mod 365 = 360 -> Haab position 361 (period 19 Wayeb, day 0)
//   2026-03-29  n 1876846   1877005 mod 260 = 65  -> position 66;   1877194 mod 365 = 364 -> Haab position 365 (period 19 Wayeb, day 4)
//   2012-07-15 is position 1 (1 Imix) and 2012-07-14 is position 260 (13 Ajaw): 159 days before 2012-12-21.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import type { MesoamericanPayload } from '../providers/mesoamerican.js';
import type { ProviderOptions } from '../providers/types.js';
import { stripPhones } from '../redaction/index.js';
import { mesoamericanTextBox } from './mesoamerican-birth.js';
import { loadMesoamericanOptions, mesoamericanPayloadOf } from './mesoamerican-birth-test-util.js';
import {
  buildMesoamericanCyclesInputScene,
  buildMesoamericanCyclesScene,
  CALENDAR_ROUND,
  cyclesRingPoint,
  haabAngle,
  haabPeriodArc,
  haabPeriodDays,
  haabTickAngle,
  MESO_CYCLES_FRAME,
  MESO_CYCLES_HAAB,
  MESO_CYCLES_ROUND,
  MESO_CYCLES_TABLE,
  MESOAMERICAN_CYCLES_MARKS,
  MESOAMERICAN_CYCLES_TERM_NAMES,
  MESOAMERICAN_CYCLES_TERMS,
  type MesoamericanCyclesInput,
  type MesoamericanCyclesOptions,
  mesoamericanCyclesOf,
  mesoamericanCyclesRows,
  tzolkinAngle,
  tzolkinCellPosition,
  tzolkinGroupOfPosition,
} from './mesoamerican-cycles.js';
import {
  MESOAMERICAN_CYCLES_STRINGS_EN as EN,
  type MesoamericanCyclesStrings,
  mesoamericanCyclesWords,
  MESOAMERICAN_CYCLES_STRINGS_ZH_CN as ZH,
  MESOAMERICAN_CYCLES_STRINGS_ZH_TW as ZH_TW,
} from './mesoamerican-cycles-strings.js';
import { createOutliner, outlineMissing } from './outlines/index.js';
import {
  type CircleNode,
  type Density,
  type LineNode,
  type PathNode,
  type RectNode,
  type Scene,
  type SceneNode,
  sceneKeys,
  TERM_ID,
  type TextNode,
  walkNodes,
} from './scene.js';
import { MAX_BYTES, MAX_NODES, sceneToSvg } from './svg.js';
import { isChartTerm, sceneTerms } from './terms.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const;
const COMPUTED = 'computed, not a published value';
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];
const NEUTRAL = new Set(['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face']);
const T = MESO_CYCLES_TABLE;
const H = MESO_CYCLES_HAAB;
const R = MESO_CYCLES_ROUND;
const CX = H.cx;

// ---- the payloads -----------------------------------------------------------------------------------------------------------------------

const opts = await loadMesoamericanOptions();
const payloadOf = (date: string, extra: ProviderOptions = {}): MesoamericanPayload =>
  mesoamericanPayloadOf(opts, date, extra);

type Known = {
  date: string;
  n: number;
  number: number;
  sign: string;
  signIndex: number;
  position: number;
  haabDay: number;
  period: string;
  periodIndex: number;
  haabPosition: number;
  group: number;
};
/** The five dates of the brief, with the numbers worked out above from `n` alone. */
const KNOWN: Known[] = [
  {
    date: '2012-12-21',
    n: 1872000,
    number: 4,
    sign: 'ajaw',
    signIndex: 20,
    position: 160,
    haabDay: 3,
    period: 'kankin',
    periodIndex: 14,
    haabPosition: 264,
    group: 13,
  },
  {
    date: '2026-11-29',
    n: 1877091,
    number: 12,
    sign: 'chuwen',
    signIndex: 11,
    position: 51,
    haabDay: 4,
    period: 'mak',
    periodIndex: 13,
    haabPosition: 245,
    group: 4,
  },
  {
    date: '1992-10-24',
    n: 1864637,
    number: 12,
    sign: 'kaban',
    signIndex: 17,
    position: 77,
    haabDay: 0,
    period: 'sak',
    periodIndex: 11,
    haabPosition: 201,
    group: 6,
  },
  {
    date: '2026-03-25',
    n: 1876842,
    number: 10,
    sign: 'ik',
    signIndex: 2,
    position: 62,
    haabDay: 0,
    period: 'wayeb',
    periodIndex: 19,
    haabPosition: 361,
    group: 5,
  },
  {
    date: '2026-03-29',
    n: 1876846,
    number: 1,
    sign: 'kimi',
    signIndex: 6,
    position: 66,
    haabDay: 4,
    period: 'wayeb',
    periodIndex: 19,
    haabPosition: 365,
    group: 6,
  },
];
const SPEC = payloadOf('2012-12-21');
const SECOND = payloadOf('2026-11-29');
const WAYEB = payloadOf('2026-03-29');
/** A payload stored before round R-3a5: it lacks the two lists. */
const oldOf = (p: MesoamericanPayload): MesoamericanPayload => {
  const o = structuredClone(p) as unknown as { labels: Record<string, unknown> };
  o.labels.day_signs = undefined;
  o.labels.haab_months = undefined;
  return o as unknown as MesoamericanPayload;
};
// biome-ignore lint/suspicious/noExplicitAny: a stored payload is edited key by key in these tests
type Loose = any;
const edit = (f: (p: Record<string, Loose>) => void, base = SPEC): MesoamericanPayload => {
  const p = structuredClone(base) as unknown as Record<string, Loose>;
  f(p);
  return p as unknown as MesoamericanPayload;
};

const build = (p: MesoamericanPayload, o: MesoamericanCyclesOptions = {}): Scene => {
  const s = buildMesoamericanCyclesScene(p, o);
  expect(s).not.toBeNull();
  return s as Scene;
};
const all = (s: Scene): SceneNode[] => [...walkNodes(s.layers)];
const texts = (s: Scene): TextNode[] => all(s).filter((n): n is TextNode => n.type === 'text');
const node = (s: Scene, key: string): SceneNode => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const has = (s: Scene, key: string) => all(s).some((x) => x.key === key);
const textOf = (s: Scene, key: string): string => (node(s, key) as TextNode).text;
const rect = (s: Scene, key: string): RectNode => node(s, key) as RectNode;
/** The cells of the Tzolk'in table, in drawing order. */
const cellKeys = (s: Scene): string[] =>
  s.layers
    .filter((l) => l.name === 'grid')
    .flatMap((l) => l.nodes)
    .filter((n) => /^meso\.cycles\.tzolkin\.\d+$/.test(n.key))
    .map((n) => n.key);
/** Every string a scene writes or carries: title, description, text, label, tooltip, key and the numbers of `data`. */
const strings = (s: Scene): string[] =>
  [
    s.title,
    s.desc,
    ...all(s).flatMap((n) => [
      n.key,
      n.label,
      n.title,
      n.type === 'text' ? n.text : undefined,
      ...(n.data ? Object.values(n.data).map(String) : []),
    ]),
  ].filter((x): x is string => x !== undefined);
const inputOf = (p: MesoamericanPayload, language = 'en'): MesoamericanCyclesInput => {
  const i = mesoamericanCyclesOf(p, language);
  expect(i).not.toBeNull();
  return i as MesoamericanCyclesInput;
};
/** The input of a payload that is a chart, not the typed state. */
const cyclesOf = (p: MesoamericanPayload, language = 'en') => {
  const i = inputOf(p, language);
  if (i.kind !== 'cycles') throw new Error('state');
  return i;
};
/** The pictures the sweeps run over: five dates, the three correlations, a typed state. */
const pictures = () => [
  ...KNOWN.map((k) => payloadOf(k.date)),
  payloadOf('2012-12-21', { correlation: 584285 }),
  payloadOf('2012-12-21', { correlation: 584286 }),
  oldOf(SPEC),
];
const round2 = (x: number) => Math.round(x * 100) / 100 + 0;
/** The point at `deg` clockwise from the top and radius `r` about (`cx`, `cy`), from first principles. */
const polar = (cx: number, cy: number, r: number, deg: number) => ({
  x: round2(cx + r * Math.sin((deg * Math.PI) / 180)),
  y: round2(cy - r * Math.cos((deg * Math.PI) / 180)),
});
const ringCentreY = (s: Scene) => (node(s, 'meso.cycles.panel.b') as RectNode).y + 176;

// ---- the vectors ------------------------------------------------------------------------------------------------------------------------

describe(`the vectors (${COMPUTED}; the position and the Haab day are worked out from n alone)`, () => {
  it('give the positions of the count and of the Haab year that the pictures below depend on, by the provider and by hand', () => {
    for (const k of KNOWN) {
      const p = payloadOf(k.date);
      // by hand, from n
      expect(((k.n + 159) % 260) + 1, k.date).toBe(k.position);
      expect(((k.n + 348) % 365) + 1, k.date).toBe(k.haabPosition);
      // by the provider
      expect(p.tzolkin, k.date).toEqual({ number: k.number, sign: k.sign });
      expect(p.haab, k.date).toEqual({ day: k.haabDay, month: k.period });
      expect(13 * (p.thirteen_day_group.index - 1) + p.thirteen_day_group.day, k.date).toBe(
        k.position,
      );
      expect(p.thirteen_day_group.index, k.date).toBe(k.group);
      expect(p.options.correlation).toBe(584283);
      expect(p.labels.day_signs.map((x) => x.key).indexOf(k.sign) + 1, k.date).toBe(k.signIndex);
      expect(p.labels.haab_months.map((x) => x.key).indexOf(k.period) + 1, k.date).toBe(
        k.periodIndex,
      );
    }
    expect(payloadOf('2012-07-15').tzolkin).toEqual({ number: 1, sign: 'imix' });
    expect(payloadOf('2012-07-14').tzolkin).toEqual({ number: 13, sign: 'ajaw' });
  });
});

// ---- the adapter: the fields it reads --------------------------------------------------------------------------------------------------

describe('the adapter picks the fields it reads, one by one, and nothing else', () => {
  it("holds the Tzolk'in day with its sign place and position, the group, the Haab day with its period place and position, the lists and the correlation", () => {
    const i = inputOf(SPEC);
    expect(i).toMatchObject({
      kind: 'cycles',
      correlation: 584283,
      tzolkin: { number: 4, sign: 20, position: 160 },
      group: { index: 13, day: 4 },
      haab: { day: 3, period: 14, position: 264 },
    });
    if (i.kind !== 'cycles') throw new Error('state');
    expect(i.signs).toHaveLength(20);
    expect(i.periods).toHaveLength(19);
    expect(i.signs[0]).toEqual({ key: 'imix', name: 'Imix' });
    expect(i.signs[19]).toEqual({ key: 'ajaw', name: 'Ajaw' });
    expect(i.periods[0]).toEqual({ key: 'pop', name: 'Pop' });
    expect(i.periods[18]).toEqual({ key: 'wayeb', name: 'Wayeb' });
    expect(Object.keys(i.signs[0] as object)).toEqual(['key', 'name']);
  });

  it('reads no kiche name, no Long Count, no lord, no year bearer, no Aztec day, no Dreamspell, no other label, no library and no pack: a canary in each changes nothing', () => {
    for (const base of [SPEC, SECOND, WAYEB, oldOf(SPEC)]) {
      const p = structuredClone(base) as unknown as Record<string, Loose>;
      p.long_count = { baktun: 99, katun: 98, tun: 97, winal: 96, kin: 95 };
      p.lord_of_night = { g: 7 };
      p.year_bearer = { offset: 2, number: 9, sign: 'CANARY-BEARER' };
      p.aztec = {
        number: 8,
        sign: 'CANARY-AZTEC',
        group: { index: 3, first_sign: 'x' },
        alignment: 'CANARY',
      };
      p.calendar_round = {
        tzolkin: { number: 13, sign: 'CANARY' },
        haab: { day: 19, month: 'CANARY' },
      };
      p.dreamspell = { count: 'dreamspell', kin: 1, seal: 'CANARY-SEAL', tone: 1, positions: null };
      p.library = { CANARY: '6197' };
      p.pack = { pack: 'CANARY-PACK-6247', hash: 'CANARY6271', school: 'CANARY-SCHOOL-6299' };
      p.options = { ...p.options, aztec_alignment: 'CANARY', show_kiche: true };
      p.labels.maya = { CANARY: { name: 'CANARY-MAYA' } };
      p.labels.nahuatl = { CANARY: { name: 'CANARY-NAHUATL' } };
      p.labels.haab = { CANARY: { name: 'CANARY-HAAB' } };
      p.labels.lords = { CANARY: { name: 'CANARY-LORD' } };
      p.labels.dreamspell = { seals: { CANARY: { name: 'CANARY-SEAL' } }, tones: {} };
      if (p.labels.day_signs) for (const x of p.labels.day_signs) x.kiche = 'CANARY-KICHE';
      const noisy = p as unknown as MesoamericanPayload;
      for (const density of DENSITIES)
        for (const language of LANGUAGES) {
          const a = build(base, { density, language, label: 'Person 5D6E7A' });
          const b = build(noisy, { density, language, label: 'Person 5D6E7A' });
          expect(JSON.stringify(b)).toBe(JSON.stringify(a));
        }
      expect(JSON.stringify(inputOf(noisy))).toBe(JSON.stringify(inputOf(base)));
      expect(JSON.stringify(inputOf(noisy))).not.toContain('CANARY');
    }
  });

  it('reads the civil date only: the input holds no place, no time, no gender and no other field of the payload', () => {
    expect(Object.keys(inputOf(SPEC)).sort()).toEqual([
      'correlation',
      'group',
      'haab',
      'kind',
      'periods',
      'signs',
      'tzolkin',
    ]);
    expect(Object.keys(inputOf(oldOf(SPEC)))).toEqual(['kind', 'reason']);
    // the provider reads the civil date alone: the same date gives the same picture whatever the wall time it was computed at
    expect(JSON.stringify(build(payloadOf('2012-12-21')))).toBe(JSON.stringify(build(SPEC)));
  });

  it('picks the name in the language, Simplified for Traditional, then English, and the key when nothing else is there', () => {
    const p = edit((q) => {
      q.labels.day_signs[0].name = { en: 'Imix', 'zh-CN': '伊米斯', ja: 'イミシュ' };
      q.labels.day_signs[1].name = { ja: 'イク' };
      q.labels.day_signs[2].name = '';
      q.labels.haab_months[0].name = { 'zh-CN': '波普', en: 'Pop' };
    });
    const sign = (l: string, k: number) => cyclesOf(p, l).signs[k]?.name;
    expect(sign('en', 0)).toBe('Imix');
    expect(sign('zh-CN', 0)).toBe('伊米斯');
    expect(sign('zh-TW', 0)).toBe('伊米斯');
    expect(sign('en', 1)).toBe('イク');
    expect(sign('en', 2)).toBe('akbal');
    expect(cyclesOf(p, 'zh-CN').periods[0]?.name).toBe('波普');
    expect(cyclesOf(p, 'en').periods[0]?.name).toBe('Pop');
  });

  it('is null for a value that is not a Mesoamerican payload, or whose fields or lists are not valid', () => {
    const bad = [
      null,
      undefined,
      {},
      edit((p) => {
        p.tzolkin = null;
      }),
      edit((p) => {
        p.tzolkin.number = 14;
      }),
      edit((p) => {
        p.tzolkin.number = 0;
      }),
      edit((p) => {
        p.tzolkin.number = 1.5;
      }),
      edit((p) => {
        p.haab.day = 20;
      }),
      edit((p) => {
        p.haab.day = -1;
      }),
      edit((p) => {
        p.thirteen_day_group.index = 21;
      }),
      edit((p) => {
        p.thirteen_day_group.day = 14;
      }),
      // the number, the sign and the group must name one position of the count
      edit((p) => {
        p.tzolkin.number = 5;
      }),
      edit((p) => {
        p.tzolkin.sign = 'imix';
      }),
      edit((p) => {
        p.thirteen_day_group.index = 12;
      }),
      // a sign or a period the lists lack
      edit((p) => {
        p.tzolkin.sign = 'CANARY';
      }),
      edit((p) => {
        p.haab.month = 'CANARY';
      }),
      // the five-day period has no day 5
      edit((p) => {
        p.haab = { day: 5, month: 'wayeb' };
      }),
      // a correlation outside the pack's range, or too long a number
      edit((p) => {
        p.options.correlation = 5;
      }),
      edit((p) => {
        p.options.correlation = 584283.5;
      }),
      edit((p) => {
        p.options.correlation = 123456789012;
      }),
      edit((p) => {
        p.options = null;
      }),
      // lists of the wrong length, an entry that is not one, a key twice
      edit((p) => {
        p.labels.day_signs.pop();
      }),
      edit((p) => {
        p.labels.haab_months.push({ key: 'extra', name: 'Extra' });
      }),
      edit((p) => {
        p.labels.day_signs[3] = null;
      }),
      edit((p) => {
        p.labels.day_signs[3] = { key: '', name: 'X' };
      }),
      edit((p) => {
        p.labels.haab_months[3].key = 'pop';
      }),
      edit((p) => {
        p.labels.day_signs = 'imix';
      }),
    ];
    for (const [i, p] of bad.entries()) {
      // a list that is not an array at all is the "not stored" frame, not a refusal: it is the one case checked below
      if (i === bad.length - 1) continue;
      expect(mesoamericanCyclesOf(p as MesoamericanPayload), `case ${i}`).toBeNull();
      expect(buildMesoamericanCyclesScene(p as MesoamericanPayload), `case ${i}`).toBeNull();
    }
    expect(mesoamericanCyclesOf(bad.at(-1) as MesoamericanPayload)).toEqual({
      kind: 'state',
      reason: 'not_stored',
    });
  });
});

// ---- panel A: the table of 260 positions -------------------------------------------------------------------------------------------------

describe('panel A: the 260 cells', () => {
  it('has the closed form of the Chinese remainder: the 260 cells hold every position 1 to 260 once, and each is the one with (p - 1) mod 20 = s - 1 and mod 13 = k - 1', () => {
    const seen = new Set<number>();
    for (let s = 1; s <= 20; s++)
      for (let k = 1; k <= 13; k++) {
        const p = tzolkinCellPosition(s, k);
        expect((p - 1) % 20).toBe(s - 1);
        expect((p - 1) % 13).toBe(k - 1);
        seen.add(p);
      }
    expect(seen.size).toBe(260);
    expect(Math.min(...seen)).toBe(1);
    expect(Math.max(...seen)).toBe(260);
    expect(tzolkinCellPosition(1, 1)).toBe(1);
    expect(tzolkinCellPosition(20, 13)).toBe(260);
    expect(tzolkinCellPosition(20, 4)).toBe(160);
    // the sign advances one row and the number one column a day: position p + 1 is the cell below and to the right (wrapping)
    for (let p = 1; p < 260; p++) {
      const s = ((p - 1) % 20) + 1;
      const k = ((p - 1) % 13) + 1;
      expect(tzolkinCellPosition((s % 20) + 1, (k % 13) + 1)).toBe(p + 1);
    }
  });

  it('draws one cell for each position, in the row of its sign and the column of its number, 20 rows by 13 columns, every cell the same size', () => {
    const s = build(SPEC);
    const keys = cellKeys(s);
    expect(keys).toHaveLength(260);
    expect(new Set(keys).size).toBe(260);
    expect(new Set(keys.map((k) => Number(k.split('.').at(-1)))).size).toBe(260);
    for (const key of keys) {
      const p = Number(key.split('.').at(-1));
      const f = rect(s, `${key}.frame`);
      const k = Math.round((f.x - T.x0) / T.cellW) + 1;
      const row = Math.round((f.y - T.gridTop) / T.cellH) + 1;
      expect([f.w, f.h]).toEqual([T.cellW, T.cellH]);
      expect((p - 1) % 20, key).toBe(row - 1);
      expect((p - 1) % 13, key).toBe(k - 1);
      expect(textOf(s, `${key}.n`)).toBe(String(p));
      expect((node(s, key) as { data: Record<string, number> }).data).toEqual({
        position: p,
        number: k,
        sign: row,
      });
    }
    // the grid is 20 rows tall and 13 columns wide
    const frames = keys.map((k) => rect(s, `${k}.frame`));
    expect(new Set(frames.map((f) => f.x)).size).toBe(13);
    expect(new Set(frames.map((f) => f.y)).size).toBe(20);
  });

  it('names the 20 rows by the signs of labels.day_signs in the order of the count, and numbers the 13 columns', () => {
    const s = build(SPEC);
    const names = (SPEC.labels.day_signs as { name: string }[]).map((x) => x.name);
    for (let r = 1; r <= 20; r++) {
      expect(textOf(s, `meso.cycles.sign.${r}.n`)).toBe(String(r));
      expect(textOf(s, `meso.cycles.sign.${r}.name`)).toBe(names[r - 1]);
      expect(node(s, `meso.cycles.sign.${r}`).label).toBe(`Sign ${r}: ${names[r - 1]}`);
    }
    for (let k = 1; k <= 13; k++) expect(textOf(s, `meso.cycles.number.${k}`)).toBe(String(k));
    expect(names.slice(0, 3)).toEqual(['Imix', "Ik'", "Ak'bal"]);
    expect(names[19]).toBe('Ajaw');
    // the names stay at every density, with the numbers
    for (const density of DENSITIES)
      expect(has(build(SPEC, { density }), 'meso.cycles.sign.20.name')).toBe(true);
  });

  it('puts the date of each of the five known dates in the cell of its position: the mark is on that cell alone, in the row of its sign and the column of its number', () => {
    for (const k of KNOWN) {
      const s = build(payloadOf(k.date));
      const key = `meso.cycles.tzolkin.${k.position}`;
      const marks = all(s).filter((n) => /^meso\.cycles\.tzolkin\.\d+\.mark$/.test(n.key));
      expect(
        marks.map((m) => m.key),
        k.date,
      ).toEqual([`${key}.mark`]);
      const m = marks[0] as RectNode;
      expect(m.tone).toBe('ink');
      expect(m.width).toBe(3.5);
      const f = rect(s, `${key}.frame`);
      expect([m.x, m.y, m.w, m.h]).toEqual([f.x, f.y, f.w, f.h]);
      expect(f.x, k.date).toBe(T.x0 + (k.number - 1) * T.cellW);
      expect(f.y, k.date).toBe(T.gridTop + (k.signIndex - 1) * T.cellH);
      expect(node(s, key).label).toBe(
        `Position ${k.position} of 260: ${k.number} ${textOf(s, `meso.cycles.sign.${k.signIndex}.name`)}, the date`,
      );
      expect(node(s, key).links).toEqual(
        expect.arrayContaining([
          `${key}.n`,
          `${key}.mark`,
          `meso.cycles.sign.${k.signIndex}`,
          `meso.cycles.number.${k.number}`,
        ]),
      );
      // the row and the column of the date are bold; no other row is
      expect((node(s, `meso.cycles.sign.${k.signIndex}.name`) as TextNode).weight).toBe('bold');
      expect((node(s, `meso.cycles.number.${k.number}`) as TextNode).weight).toBe('bold');
      expect(
        texts(s).filter((t) => t.key.startsWith('meso.cycles.sign.') && t.weight === 'bold'),
      ).toHaveLength(2);
    }
    // the first and the last position of the count
    for (const [date, p, row, col] of [
      ['2012-07-15', 1, 1, 1],
      ['2012-07-14', 260, 20, 13],
    ] as const) {
      const s = build(payloadOf(date));
      const f = rect(s, `meso.cycles.tzolkin.${p}.frame`);
      expect([f.x, f.y]).toEqual([T.x0 + (col - 1) * T.cellW, T.gridTop + (row - 1) * T.cellH]);
      expect(has(s, `meso.cycles.tzolkin.${p}.mark`)).toBe(true);
    }
  });

  it('marks the thirteen-day group by a dashed outline on its 13 cells, one in each column, in 13 consecutive rows counted round (the group of 2012-12-21 wraps from row 20 to row 1)', () => {
    const s = build(SPEC);
    const dashed = all(s).filter((n) => n.type === 'rect' && n.dash && n.key.endsWith('.group'));
    // 12 dashed cells and the date's own heavy one: 13
    expect(dashed).toHaveLength(12);
    const group = [...dashed.map((d) => d.key.replace(/\.group$/, '')), 'meso.cycles.tzolkin.160'];
    const rowsOf = group
      .map((k) => ((Number(k.split('.').at(-1)) - 1) % 20) + 1)
      .sort((a, b) => a - b);
    // group 13 of 20 is positions 157 to 169: Kaban, Etz'nab, Kawak, Ajaw, then Imix to Muluk
    expect(rowsOf).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 17, 18, 19, 20]);
    const positions = group.map((k) => Number(k.split('.').at(-1))).sort((a, b) => a - b);
    expect(positions).toEqual(Array.from({ length: 13 }, (_, i) => 157 + i));
    const cols = group
      .map((k) => ((Number(k.split('.').at(-1)) - 1) % 13) + 1)
      .sort((a, b) => a - b);
    expect(cols).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
    for (const d of dashed as RectNode[]) {
      expect(d.tone).toBe('ink');
      expect(d.width).toBe(2);
      expect(d.dash).toEqual([4, 2.5]);
      const f = rect(s, d.key.replace(/\.group$/, '.frame'));
      expect([d.x, d.y, d.w, d.h]).toEqual([f.x, f.y, f.w, f.h]);
    }
    // no cell outside the group is dashed, and the heavy outline is on one cell
    expect(all(s).filter((n) => n.key.endsWith('.mark') && n.key.includes('tzolkin'))).toHaveLength(
      1,
    );
    // the same rule for every group and every position
    for (let p = 1; p <= 260; p += 7) {
      const q = ((p - 1) % 13) + 1;
      const idx = tzolkinGroupOfPosition(p);
      expect(13 * (idx - 1) + q).toBe(p);
    }
  });

  it('has the words of the date and of the group from the density labelled up: the heavy outline and the dashed one are each told by a word', () => {
    const g = texts(build(SPEC, { density: 'glyphs' }));
    for (const w of [
      'Date',
      'Thirteen-day group 13 of 20',
      "Tzolk'in",
      'Haab',
      'Calendar Round',
      'Correlation',
    ])
      expect(
        g.some((t) => t.text === w),
        w,
      ).toBe(false);
    const l = texts(build(SPEC, { density: 'labelled' }));
    for (const w of [
      'Date',
      'Thirteen-day group 13 of 20',
      "Tzolk'in",
      'Haab',
      'Calendar Round',
      'Correlation',
    ])
      expect(
        l.some((t) => t.text === w),
        w,
      ).toBe(true);
    // the word of the date stands at the right of its row
    const s = build(SPEC);
    const word = node(s, 'meso.cycles.date') as TextNode;
    expect(word.text).toBe('Date');
    expect(word.y).toBe(T.gridTop + 19 * T.cellH + 15);
    expect(word.x).toBeGreaterThan(T.x0 + 13 * T.cellW);
    // the axes are the density full's
    expect(texts(build(SPEC, { density: 'full' })).map((t) => t.text)).toEqual(
      expect.arrayContaining(['Day sign', 'Number', 'Days in the period']),
    );
    expect(l.map((t) => t.text)).not.toContain('Day sign');
    expect(texts(build(SPEC, { density: 'full' })).length).toBeGreaterThan(l.length);
    expect(l.length).toBeGreaterThan(g.length);
  });
});

// ---- panel B: the ring of the Haab ----------------------------------------------------------------------------------------------------

describe('panel B: 19 periods, as wide as their days, the date marked', () => {
  it('has 19 periods of 20 days and one of 5, in the order of the year, the widths the days of the period over 365, and no gap round the ring', () => {
    expect(haabPeriodDays(1)).toBe(20);
    expect(haabPeriodDays(18)).toBe(20);
    expect(haabPeriodDays(19)).toBe(5);
    let end = 0;
    for (let i = 1; i <= 19; i++) {
      const { a0, a1 } = haabPeriodArc(i);
      expect(a0).toBeCloseTo(end, 9);
      expect(a1 - a0).toBeCloseTo((360 * haabPeriodDays(i)) / 365, 9);
      end = a1;
    }
    expect(end).toBeCloseTo(360, 9);
    expect(18 * 20 + 5).toBe(365);
    expect(haabPeriodArc(19).a1 - haabPeriodArc(19).a0).toBeCloseTo(4.9315, 3);
    expect(haabPeriodArc(1).a0).toBe(0);
  });

  it('names the 19 periods from labels.haab_months in the year order, numbers each one and carries its days in data and in its label', () => {
    const s = build(SPEC);
    const names = (SPEC.labels.haab_months as { name: string }[]).map((x) => x.name);
    expect(names).toHaveLength(19);
    for (let i = 1; i <= 19; i++) {
      expect(textOf(s, `meso.cycles.haab.${i}.name`)).toBe(names[i - 1]);
      expect(textOf(s, `meso.cycles.haab.${i}.n`)).toBe(String(i));
      const days = i === 19 ? 5 : 20;
      const g = node(s, `meso.cycles.haab.${i}`) as { data: Record<string, number>; label: string };
      expect(g.data.days).toBe(days);
      expect(g.data.position).toBe(i);
      expect(g.label).toContain(`${names[i - 1]}, ${days} days`);
      expect(node(s, `meso.cycles.haab.${i}`).term).toBe('meso:haab');
    }
    expect(names.slice(0, 2)).toEqual(['Pop', 'Wo']);
    expect(names.at(-1)).toBe('Wayeb');
    // the periods run clockwise from the top: the path of period 1 starts at the top, and the one of period 19 ends there
    const first = (node(s, 'meso.cycles.haab.1.frame') as PathNode).d;
    const topPoint = polar(CX, ringCentreY(s), H.rOut, 0);
    expect(first.startsWith(`M${topPoint.x} ${topPoint.y}`)).toBe(true);
    const lastD = (node(s, 'meso.cycles.haab.19.frame') as PathNode).d;
    const outerEdge = lastD.split('L').slice(0, 3);
    expect(outerEdge.at(-1)).toBe(`${topPoint.x} ${topPoint.y}`);
  });

  it('marks, for each of the five known dates (two of them in the five-day period), the period of the date by a heavier outline and the tick at the middle of the day within it', () => {
    for (const k of KNOWN) {
      const s = build(payloadOf(k.date), { density: 'full' });
      const marks = all(s).filter((n) => /^meso\.cycles\.haab\.\d+\.mark$/.test(n.key));
      expect(
        marks.map((m) => m.key),
        k.date,
      ).toEqual([`meso.cycles.haab.${k.periodIndex}.mark`]);
      const m = marks[0] as PathNode;
      expect(m.tone).toBe('ink');
      expect(m.width).toBe(3.5);
      expect(m.d).toBe((node(s, `meso.cycles.haab.${k.periodIndex}.frame`) as PathNode).d);
      // the tick, from first principles: (the days before the period + the day + 1/2) of 365, for the 20-day and the 5-day periods alike
      const ang = (360 * (20 * (k.periodIndex - 1) + k.haabDay + 0.5)) / 365;
      expect(haabTickAngle(k.periodIndex, k.haabDay), k.date).toBeCloseTo(ang, 9);
      expect(haabAngle(k.haabPosition), k.date).toBeCloseTo(ang, 9);
      const tick = node(s, 'meso.cycles.tick') as LineNode;
      const cy = ringCentreY(s);
      const a = polar(CX, cy, H.tickIn, ang);
      const b = polar(CX, cy, H.tickOut, ang);
      expect([tick.x1, tick.y1, tick.x2, tick.y2], k.date).toEqual([a.x, a.y, b.x, b.y]);
      // the centre says the day, the name and the position
      expect(textOf(s, 'meso.cycles.centre.day')).toBe(String(k.haabDay));
      expect(textOf(s, 'meso.cycles.centre.position')).toBe(`position ${k.haabPosition} of 365`);
      expect(node(s, `meso.cycles.haab.${k.periodIndex}`).label).toContain(
        `the date: day ${k.haabDay}`,
      );
      expect((node(s, `meso.cycles.haab.${k.periodIndex}.name`) as TextNode).weight).toBe('bold');
      expect(sceneKeys(s).filter((x) => x === 'meso.cycles.tick')).toHaveLength(1);
    }
  });

  it('puts the first day of a period at the start of its segment and the last at its end, for the 20-day and the 5-day periods', () => {
    expect(haabTickAngle(1, 0)).toBeCloseTo(haabPeriodArc(1).a0 + 0.5 * (360 / 365), 9);
    expect(haabTickAngle(1, 19)).toBeCloseTo(haabPeriodArc(1).a1 - 0.5 * (360 / 365), 9);
    expect(haabTickAngle(19, 0)).toBeCloseTo(haabPeriodArc(19).a0 + 0.5 * (360 / 365), 9);
    expect(haabTickAngle(19, 4)).toBeCloseTo(360 - 0.5 * (360 / 365), 9);
  });

  it("writes the days of each period at the density full, and keeps the centre's words for labelled", () => {
    const f = build(SPEC, { density: 'full' });
    for (let i = 1; i <= 19; i++)
      expect(textOf(f, `meso.cycles.haab.${i}.days`)).toBe(i === 19 ? '5' : '20');
    expect(has(build(SPEC), 'meso.cycles.haab.1.days')).toBe(false);
    expect(textOf(build(SPEC), 'meso.cycles.centre.word')).toBe('Date');
    expect(has(build(SPEC, { density: 'glyphs' }), 'meso.cycles.centre.word')).toBe(false);
    expect(textOf(build(SPEC, { density: 'glyphs' }), 'meso.cycles.centre.position')).toBe('264');
  });
});

// ---- panel C: the Calendar Round --------------------------------------------------------------------------------------------------------

describe('panel C: two rings, the two positions marked, the constants only in the twin', () => {
  it("draws the Haab ring outside and the Tzolk'in ring inside, with the 19 and the 20 starts, and a mark at the angle of each position", () => {
    for (const k of KNOWN) {
      const s = build(payloadOf(k.date));
      const cy = (node(s, 'meso.cycles.panel.c') as RectNode).y + 170;
      const haab = node(s, 'meso.cycles.round.ring.haab') as CircleNode;
      const tz = node(s, 'meso.cycles.round.ring.tzolkin') as CircleNode;
      expect([haab.r, tz.r]).toEqual([R.rHaab, R.rTzolkin]);
      expect(haab.r).toBeGreaterThan(tz.r);
      expect(all(s).filter((n) => n.key.startsWith('meso.cycles.round.tick.haab.'))).toHaveLength(
        19,
      );
      expect(
        all(s).filter((n) => n.key.startsWith('meso.cycles.round.tick.tzolkin.')),
      ).toHaveLength(20);
      const mt = node(s, 'meso.cycles.round.tzolkin.marker') as CircleNode;
      const mh = node(s, 'meso.cycles.round.haab.marker') as CircleNode;
      const pt = polar(R.cx, cy, R.rTzolkin, (360 * (k.position - 0.5)) / 260);
      const ph = polar(R.cx, cy, R.rHaab, (360 * (k.haabPosition - 0.5)) / 365);
      expect([mt.cx, mt.cy], k.date).toEqual([pt.x, pt.y]);
      expect([mh.cx, mh.cy], k.date).toEqual([ph.x, ph.y]);
      expect(tzolkinAngle(k.position)).toBeCloseTo((360 * (k.position - 0.5)) / 260, 9);
      expect(cyclesRingPoint(R.cx, cy, 10, 90)).toEqual({ x: R.cx + 10, y: cy });
      // the two marks differ by shape (solid, open) and the two positions are named in two cells
      expect([mt.fill, mh.fill]).toEqual(['ink', 'paper']);
      expect(textOf(s, 'meso.cycles.round.tzolkin.position')).toBe(`position ${k.position} of 260`);
      expect(textOf(s, 'meso.cycles.round.haab.position')).toBe(
        `position ${k.haabPosition} of 365`,
      );
      expect(textOf(s, 'meso.cycles.round.tzolkin.n')).toBe(String(k.number));
      expect(textOf(s, 'meso.cycles.round.haab.n')).toBe(String(k.haabDay));
      expect(textOf(s, 'meso.cycles.round.tzolkin.at')).toBe(String(k.position));
      expect(textOf(s, 'meso.cycles.round.haab.at')).toBe(String(k.haabPosition));
      expect(node(s, 'meso.cycles.round.tzolkin').term).toBe('meso:tzolkin');
      expect(node(s, 'meso.cycles.round.haab').term).toBe('meso:haab');
    }
  });

  it("draws no constant of the Round, no 18980, and never the word gear or cog: they are the table twin's", () => {
    for (const p of pictures())
      for (const density of DENSITIES) {
        const s = build(p, { density });
        // 52 and 73 are cells of the table (positions), so only the number of days, and the words of the three constants, are refused
        for (const t of texts(s)) expect(t.text).not.toBe('18980');
        for (const t of strings(s)) {
          expect(t).not.toMatch(/18980|18,980|\bgear\b|\bcog\b|\bmesh/i);
          for (const w of [EN.roundDays, EN.haabYears, EN.tzolkinCycles])
            expect(t).not.toContain(w);
        }
      }
    expect(CALENDAR_ROUND).toEqual({ days: 18980, haabYears: 52, tzolkinCycles: 73 });
    expect(52 * 365).toBe(18980);
    expect(73 * 260).toBe(18980);
  });
});

// ---- the correlation ----------------------------------------------------------------------------------------------------------------------

describe('the correlation moves the two positions, and the caption states which row', () => {
  const CASES = [
    { correlation: 584283, number: 4, sign: 'Ajaw', position: 160, haabPosition: 264, day: 3 },
    { correlation: 584285, number: 2, sign: "Etz'nab", position: 158, haabPosition: 262, day: 1 },
    { correlation: 584286, number: 1, sign: 'Kaban', position: 157, haabPosition: 261, day: 0 },
  ] as const;
  it('moves the date by the difference of the constants on 2012-12-21 (n = 1872000 - d), and draws the row it was computed under', () => {
    for (const c of CASES) {
      const p = payloadOf('2012-12-21', { correlation: c.correlation });
      expect(p.options.correlation).toBe(c.correlation);
      // by hand: n = 1872000 - (c - 584283)
      const n = 1872000 - (c.correlation - 584283);
      expect(((n + 159) % 260) + 1).toBe(c.position);
      expect(((n + 348) % 365) + 1).toBe(c.haabPosition);
      for (const density of DENSITIES) {
        const s = build(p, { density });
        expect(textOf(s, 'meso.cycles.correlation.n')).toBe(String(c.correlation));
        expect(node(s, 'meso.cycles.correlation').label).toBe(`Correlation ${c.correlation}`);
        expect(s.desc).toContain(`Correlation ${c.correlation}.`);
        expect(has(s, `meso.cycles.tzolkin.${c.position}.mark`)).toBe(true);
      }
      const s = build(p);
      expect(node(s, `meso.cycles.tzolkin.${c.position}`).label).toBe(
        `Position ${c.position} of 260: ${c.number} ${c.sign}, the date`,
      );
      expect(textOf(s, 'meso.cycles.centre.day')).toBe(String(c.day));
      expect(textOf(s, 'meso.cycles.centre.position')).toBe(`position ${c.haabPosition} of 365`);
      expect(s.desc).toContain(`position ${c.position} of 260`);
      expect(textOf(s, 'meso.cycles.correlation.word')).toBe('Correlation');
      expect(node(s, 'meso.cycles.correlation').term).toBe('meso:correlation');
    }
    // the three pictures differ, and the table itself (the same 260 cells) does not
    const [a, b, c] = CASES.map((x) =>
      build(payloadOf('2012-12-21', { correlation: x.correlation })),
    );
    expect(new Set([a?.id, b?.id, c?.id]).size).toBe(3);
    const frames = (s?: Scene) =>
      cellKeys(s as Scene).map((k) => JSON.stringify(rect(s as Scene, `${k}.frame`)));
    expect(frames(b)).toEqual(frames(a));
    expect(frames(c)).toEqual(frames(a));
  });

  it('draws the number of the row alone at the density glyphs, and its word from labelled', () => {
    const g = build(SPEC, { density: 'glyphs' });
    expect(has(g, 'meso.cycles.correlation.word')).toBe(false);
    expect(textOf(g, 'meso.cycles.correlation.n')).toBe('584283');
    expect(g.desc).toContain('Correlation 584283.');
  });
});

// ---- the typed state ------------------------------------------------------------------------------------------------------------------

describe('the typed state: one calm frame with one sentence, never a table or a ring with unnamed parts', () => {
  it('a payload stored before round R-3a5 (no day_signs, no haab_months, or either alone) draws the sentence and nothing of the three panels', () => {
    for (const old of [
      oldOf(SPEC),
      oldOf(WAYEB),
      edit((p) => {
        p.labels.day_signs = undefined;
      }),
      edit((p) => {
        p.labels.haab_months = undefined;
      }),
      edit((p) => {
        p.labels = undefined;
      }),
      edit((p) => {
        p.labels.day_signs = [];
      }),
    ])
      for (const density of DENSITIES)
        for (const language of LANGUAGES) {
          expect(mesoamericanCyclesOf(old, language)).toEqual({
            kind: 'state',
            reason: 'not_stored',
          });
          const s = build(old, { density, language });
          const W = mesoamericanCyclesWords(language);
          expect(s.desc).toContain(W.notStored);
          expect(cellKeys(s)).toHaveLength(0);
          expect(
            all(s).some((n) =>
              /^meso\.cycles\.(tzolkin|haab|sign|number|round|tick)\b/.test(n.key),
            ),
          ).toBe(false);
          expect(
            texts(s)
              .map((t) => t.text)
              .join(' ')
              .replace(/\s+/g, '').length,
          ).toBeGreaterThan(0);
          for (const n of all(s)) expect(n.key.startsWith('meso.cycles.')).toBe(true);
          expect(node(s, 'meso.cycles.state').label).toBe(W.notStored);
          expect(has(s, 'meso.cycles.panel.a')).toBe(true);
          expect(has(s, 'meso.cycles.panel.b')).toBe(false);
          // every line of the sentence is the words of the strings
          const said = texts(s)
            .filter((t) => t.key.startsWith('meso.cycles.state.text.'))
            .map((t) => t.text)
            .join('');
          expect(said.replace(/\s/g, '')).toBe(W.notStored.replace(/\s/g, ''));
        }
  });

  it('has no term, no digit and no name of a sign, and a shorter picture than the real one', () => {
    const s = build(oldOf(SPEC));
    expect(sceneTerms(s)).toEqual([]);
    expect(texts(s).every((t) => !/\d/.test(t.text))).toBe(true);
    expect(all(s).length).toBeLessThan(40);
    expect(s.height).toBeLessThan(build(SPEC).height / 4);
    expect(mesoamericanCyclesRows(inputOf(oldOf(SPEC)))[0]?.id).toBe('state');
    expect(mesoamericanCyclesRows(inputOf(oldOf(SPEC)), ZH)[0]).toEqual({
      id: 'state',
      head: [ZH.notComputed],
      rows: [[ZH.notStored]],
    });
  });

  it('keeps the sentence inside the picture in every language', () => {
    for (const language of LANGUAGES)
      for (const density of DENSITIES) {
        const s = build(oldOf(SPEC), { density, language });
        for (const t of texts(s)) {
          const b = mesoamericanTextBox(t);
          expect(b.x0).toBeGreaterThanOrEqual(MESO_CYCLES_FRAME.left + 2);
          expect(b.x1).toBeLessThanOrEqual(MESO_CYCLES_FRAME.left + MESO_CYCLES_FRAME.panelW - 2);
          expect(b.y1).toBeLessThanOrEqual(s.height);
        }
      }
  });

  it('a 29 February draws as an ordinary date: no typed state, the Dreamspell count (which has one) is not read', () => {
    const p = payloadOf('2024-02-29');
    expect(p.tzolkin).toEqual({ number: 9, sign: 'manik' });
    expect(inputOf(p).kind).toBe('cycles');
    expect(has(build(p), `meso.cycles.tzolkin.${13 * 6 + 9}.mark`)).toBe(true);
    expect(JSON.stringify(build(p))).not.toMatch(/leap|Dreamspell/i);
  });
});

// ---- hue, meaning, keys, terms ------------------------------------------------------------------------------------------------------

describe('nothing is told by hue, and nothing says what anything means', () => {
  it('uses only the neutral tones and the closed node types, in every density, for every picture', () => {
    for (const p of pictures())
      for (const density of DENSITIES)
        for (const n of all(build(p, { density }))) {
          expect(NEUTRAL.has(n.type === 'g' ? 'ink' : (n as { tone: string }).tone), n.key).toBe(
            true,
          );
          if ('fill' in n && n.fill) expect(NEUTRAL.has(n.fill), n.key).toBe(true);
          expect(['g', 'path', 'line', 'circle', 'rect', 'text']).toContain(n.type);
        }
  });

  it('gives every cell, every row and every period the same tone and stroke; the date alone differs by the outline, the weight and the word, and the group by the dash', () => {
    const s = build(SPEC);
    const frames = cellKeys(s).map((k) => rect(s, `${k}.frame`));
    expect(new Set(frames.map((f) => `${f.tone}|${f.fill}|${f.width}`)).size).toBe(1);
    const periods = Array.from(
      { length: 19 },
      (_, i) => node(s, `meso.cycles.haab.${i + 1}.frame`) as PathNode,
    );
    expect(new Set(periods.map((f) => `${f.tone}|${f.fill}|${f.width}`)).size).toBe(1);
    const names = new Set(
      Array.from(
        { length: 20 },
        (_, i) => (node(s, `meso.cycles.sign.${i + 1}.name`) as TextNode).tone,
      ),
    );
    expect(names).toEqual(new Set(['ink']));
    const hnames = new Set(
      Array.from(
        { length: 19 },
        (_, i) => (node(s, `meso.cycles.haab.${i + 1}.name`) as TextNode).tone,
      ),
    );
    expect(hnames).toEqual(new Set(['ink']));
    // the numbers of the cells are muted, ink for the group and the date
    const tone = (k: number) => (node(s, `meso.cycles.tzolkin.${k}.n`) as TextNode).tone;
    expect(tone(1)).toBe('muted');
    expect(tone(160)).toBe('ink');
    expect(tone(157)).toBe('ink');
    expect(tone(170)).toBe('muted');
    expect(tone(156)).toBe('muted');
  });

  it('writes no meaning, no "kin", "gear", "lord", "destiny", "mean" or value word, in the strings, the labels, the texts or the title', () => {
    const WORDS =
      /\bkin\b|\bgear\b|\blord\b|destiny|\bmean|auspicious|lucky|\bgood\b|\bbad\b|fate|sign of|omen/i;
    for (const [lang, W] of [
      ['en', EN],
      ['zh-CN', ZH],
      ['zh-TW', ZH_TW],
    ] as const)
      for (const v of Object.values(W)) {
        expect(v, lang).not.toMatch(WORDS);
        expect(v).not.toMatch(/夜之主|命运|命運|齿轮|齒輪|吉|凶|兇|运势|運勢/);
      }
    for (const p of pictures())
      for (const density of DENSITIES)
        for (const language of LANGUAGES)
          for (const t of strings(build(p, { density, language }))) {
            expect(t).not.toMatch(WORDS);
            expect(t).not.toMatch(/夜之主|命运|命運|齿轮|齒輪|吉|凶|兇/);
          }
  });
});

describe('keys, links and terms', () => {
  it('has keys that are all one of the closed families, unique, and the same in every language and for every date family', () => {
    for (const p of pictures())
      for (const density of DENSITIES) {
        // the lines of the sentence of a typed state are wrapped by the width of the words, so their number is the language's
        const keysOf = (s: Scene) =>
          all(s)
            .map((n) => n.key)
            .filter((k) => !k.startsWith('meso.cycles.state.text.'));
        const keys = keysOf(build(p, { density }));
        expect(new Set(keys).size).toBe(keys.length);
        for (const k of keys)
          expect(
            MESOAMERICAN_CYCLES_MARKS.some((m) => k === m || k.startsWith(`${m}.`)),
            k,
          ).toBe(true);
        for (const language of LANGUAGES)
          expect(keysOf(build(p, { density, language }))).toEqual(keys);
      }
    // a key never holds a name
    for (const k of all(build(SPEC, { density: 'full' })).map((n) => n.key))
      expect(k).not.toMatch(/imix|ajaw|pop|wayeb|kankin|k'an/i);
    // none of them is a key of the birth picture (meso.a.*, meso.b.*, meso.panel.*, meso.background)
    for (const k of sceneKeys(build(SPEC)))
      expect(k).not.toMatch(/^meso\.(a|b|panel|background)(\.|$)/);
  });

  it('carries the five existing term ids and no other: valid, in the closed set of the charts, and none of them new', () => {
    expect(MESOAMERICAN_CYCLES_TERM_NAMES).toEqual([
      'tzolkin',
      'haab',
      'calendar-round',
      'thirteen-day-group',
      'correlation',
    ]);
    expect(MESOAMERICAN_CYCLES_TERMS).toEqual([
      'meso:tzolkin',
      'meso:haab',
      'meso:calendar-round',
      'meso:thirteen-day-group',
      'meso:correlation',
    ]);
    for (const id of MESOAMERICAN_CYCLES_TERMS) {
      expect(id).toMatch(TERM_ID);
      expect(isChartTerm(id), id).toBe(true);
    }
    for (const density of DENSITIES)
      for (const p of pictures())
        for (const t of sceneTerms(build(p, { density })))
          expect(MESOAMERICAN_CYCLES_TERMS).toContain(t);
    expect([...sceneTerms(build(SPEC))].sort()).toEqual([...MESOAMERICAN_CYCLES_TERMS].sort());
    const s = build(SPEC);
    for (const k of cellKeys(s)) expect(node(s, k).term).toBe('meso:tzolkin');
    expect(node(s, 'meso.cycles.caption.c').term).toBe('meso:calendar-round');
    expect(node(s, 'meso.cycles.caption.a').term).toBe('meso:tzolkin');
    expect(node(s, 'meso.cycles.caption.b').term).toBe('meso:haab');
    expect(node(s, 'meso.cycles.legend.group').term).toBe('meso:thirteen-day-group');
    // no term names a day sign or a period
    for (const n of all(s))
      expect(n.term ?? 'meso:tzolkin').toMatch(
        /^meso:(tzolkin|haab|calendar-round|thirteen-day-group|correlation)$/,
      );
    // the glyphs density keeps the cells, the periods and the Round, and drops the captions' terms
    expect([...sceneTerms(build(SPEC, { density: 'glyphs' }))].sort()).toEqual(
      ['meso:correlation', 'meso:haab', 'meso:tzolkin'].sort(),
    );
  });

  it('gives every mark a label of names and numbers, numbers in data that are finite, and links a cell to its texts both ways', () => {
    const s = build(SPEC, { density: 'full' });
    for (const k of cellKeys(s)) expect(node(s, k).label?.length).toBeGreaterThan(0);
    expect(node(s, 'meso.cycles.tzolkin.160').label).toBe('Position 160 of 260: 4 Ajaw, the date');
    expect(node(s, 'meso.cycles.tzolkin.157').label).toBe(
      'Position 157 of 260: 1 Kaban, in the thirteen-day group of the date',
    );
    expect(node(s, 'meso.cycles.tzolkin.1').label).toBe('Position 1 of 260: 1 Imix');
    expect(node(s, 'meso.cycles.haab.14').label).toBe(
      "Period 14: K'ank'in, 20 days, the date: day 3",
    );
    expect(node(s, 'meso.cycles.haab.19').label).toBe('Period 19: Wayeb, 5 days');
    expect(node(s, 'meso.cycles.round.tzolkin').label).toBe("Tzolk'in 4 Ajaw, position 160 of 260");
    expect(node(s, 'meso.cycles.round.haab').label).toBe("Haab 3 K'ank'in, position 264 of 365");
    for (const n of all(s))
      if (n.data) expect(Object.values(n.data).every(Number.isFinite)).toBe(true);
    expect(node(s, 'meso.cycles.tzolkin.5').links).toEqual(['meso.cycles.tzolkin.5.n']);
    expect(node(s, 'meso.cycles.tzolkin.5.n').links).toEqual(['meso.cycles.tzolkin.5']);
    expect(node(s, 'meso.cycles.haab.14').links).toEqual(
      expect.arrayContaining([
        'meso.cycles.tick',
        'meso.cycles.haab.14.mark',
        'meso.cycles.centre.day',
      ]),
    );
    expect(node(s, 'meso.cycles.round.haab').links).toEqual(
      expect.arrayContaining(['meso.cycles.round.haab.marker', 'meso.cycles.round.haab.at']),
    );
  });
});

// ---- the table twin -------------------------------------------------------------------------------------------------------------------

describe('the table twin', () => {
  const rows = (p: MesoamericanPayload, S: MesoamericanCyclesStrings = EN) =>
    mesoamericanCyclesRows(inputOf(p), S);

  it('has the same numbers and names as the picture, one number in each cell, and the constants of the Calendar Round', () => {
    const t = rows(SPEC);
    expect(t.map((x) => x.id)).toEqual(['date', 'tzolkin', 'haab', 'constants']);
    expect(t[0]).toEqual({
      id: 'date',
      head: [
        "Tzolk'in number",
        "Tzolk'in day sign",
        'Position of 260',
        'Thirteen-day group of 20',
        'Haab day',
        'Haab period',
        'Position of 365',
        'Correlation',
      ],
      rows: [['4', 'Ajaw', '160', '13', '3', "K'ank'in", '264', '584283']],
    });
    expect(t[1]?.rows).toHaveLength(20);
    expect(t[1]?.head).toEqual([
      'Sign number',
      'Day sign',
      ...Array.from({ length: 13 }, (_, k) => String(k + 1)),
    ]);
    expect(t[1]?.rows[0]?.slice(0, 4)).toEqual(['1', 'Imix', '1', '41']);
    expect(t[1]?.rows[19]).toEqual([
      '20',
      'Ajaw',
      '40',
      '80',
      '120',
      '160',
      '200',
      '240',
      '20',
      '60',
      '100',
      '140',
      '180',
      '220',
      '260',
    ]);
    // the twin's 260 positions are the picture's, cell for cell
    const s = build(SPEC);
    const fromTwin = (t[1]?.rows ?? []).flatMap((r, i) =>
      r.slice(2).map((v, k) => [Number(v), i + 1, k + 1] as const),
    );
    expect(new Set(fromTwin.map(([p]) => p)).size).toBe(260);
    for (const [p, row, col] of fromTwin) {
      const f = rect(s, `meso.cycles.tzolkin.${p}.frame`);
      expect([f.x, f.y]).toEqual([T.x0 + (col - 1) * T.cellW, T.gridTop + (row - 1) * T.cellH]);
    }
    expect(t[2]?.head).toEqual(['Position', 'Period', 'Days', 'Date']);
    expect(t[2]?.rows).toHaveLength(19);
    expect(t[2]?.rows[13]).toEqual(['14', "K'ank'in", '20', 'Date']);
    expect(t[2]?.rows[18]).toEqual(['19', 'Wayeb', '5', '']);
    expect(t[2]?.rows.filter((r) => r[3] !== '')).toHaveLength(1);
    expect(t[2]?.rows.reduce((n, r) => n + Number(r[2]), 0)).toBe(365);
    expect(t[3]).toEqual({
      id: 'constants',
      head: [
        'Days in the Calendar Round',
        'Haab years in the Calendar Round',
        "Tzolk'in cycles in the Calendar Round",
      ],
      rows: [['18980', '52', '73']],
    });
    for (const x of [...t, ...rows(WAYEB), ...rows(oldOf(SPEC))])
      for (const cell of [...x.head, ...x.rows.flat()])
        expect(cell.match(/\d+/g)?.length ?? 0, cell).toBeLessThanOrEqual(1);
  });

  it('puts the date on the wayeb row for a date in the five-day period, and follows the correlation', () => {
    expect(rows(WAYEB)[0]?.rows).toEqual([['1', 'Kimi', '66', '6', '4', 'Wayeb', '365', '584283']]);
    expect(rows(WAYEB)[2]?.rows[18]).toEqual(['19', 'Wayeb', '5', 'Date']);
    expect(rows(payloadOf('2012-12-21', { correlation: 584286 }))[0]?.rows[0]).toEqual([
      '1',
      'Kaban',
      '157',
      '13',
      '0',
      "K'ank'in",
      '261',
      '584286',
    ]);
  });

  it('is in the language of the strings it is given', () => {
    const t = mesoamericanCyclesRows(inputOf(SPEC), ZH);
    expect(t[0]?.head.slice(0, 3)).toEqual(['卓尔金历数字', '卓尔金历日符', '260 位中的位置']);
    expect(t[3]?.head).toEqual(['历轮的日数', '历轮内的哈布历年数', '历轮内的卓尔金历周期数']);
    expect(mesoamericanCyclesRows(inputOf(SPEC))[0]?.head[0]).toBe("Tzolk'in number");
  });
});

// ---- the redaction trap ---------------------------------------------------------------------------------------------------------------------

describe('the redaction trap: no run of 8 digits or more anywhere, and the positions are never listed in a text', () => {
  const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;
  it('passes through the redactor unchanged: every text node, label, key, the title and the description, three densities, three languages, every picture', () => {
    for (const p of pictures())
      for (const density of DENSITIES)
        for (const language of LANGUAGES) {
          const s = build(p, { density, language, label: 'Person 5D6E7A' });
          for (const line of strings(s)) {
            expect(stripPhones(line), `${density} ${language}: ${line}`).toBe(line);
            expect(runs.test(line), `${density} ${language}: ${line}`).toBe(false);
          }
        }
  });

  it('holds at most two numbers in a drawn text node, the second only the 260, 365 or 20 of "position n of 260", "position n of 365" and "group n of 20"', () => {
    for (const p of pictures())
      for (const density of DENSITIES)
        for (const language of LANGUAGES)
          for (const t of texts(build(p, { density, language }))) {
            const nums = t.text.match(/\d+/g) ?? [];
            expect(nums.length, `${density} ${t.key}: ${t.text}`).toBeLessThanOrEqual(2);
            if (nums.length === 2) expect(['260', '365', '20']).toContain(nums[1]);
            // no two numbers in a row, with or without a separator
            expect(t.text).not.toMatch(/\d[ ,.;]+\d/);
            expect(Math.max(0, ...nums.map((n) => n.length))).toBeLessThanOrEqual(6);
          }
  });

  it('describes the picture by names and numbers: the two positions, the group and the correlation, and no list of the 260 positions', () => {
    const s = build(SPEC);
    expect(s.desc).toContain("Tzolk'in 4 Ajaw, position 160 of 260.");
    expect(s.desc).toContain("Haab 3 K'ank'in, position 264 of 365.");
    expect(s.desc).toContain('Thirteen-day group 13 of 20.');
    expect(s.desc).toContain('Correlation 584283.');
    expect(s.title).toBe('Mesoamerican calendar cycles');
    expect(build(SPEC, { label: 'Person 5D6E7A' }).title).toBe(
      'Mesoamerican calendar cycles: Person 5D6E7A',
    );
    expect(s.desc.match(/\d+/g)?.length).toBeLessThan(15);
    expect(build(SPEC, { language: 'zh-CN' }).desc).toContain(
      '卓尔金历 4 Ajaw，第 160 位，共 260 位。',
    );
  });
});

// ---- the strings ---------------------------------------------------------------------------------------------------------------------

describe('the strings', () => {
  const flat = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];

  it('have the same keys in English, Simplified and Traditional Chinese, and the same placeholders', () => {
    expect(Object.keys(ZH).sort()).toEqual(Object.keys(EN).sort());
    expect(Object.keys(ZH_TW).sort()).toEqual(Object.keys(EN).sort());
    expect(mesoamericanCyclesWords('en')).toBe(EN);
    expect(mesoamericanCyclesWords('zh-CN')).toBe(ZH);
    expect(mesoamericanCyclesWords('zh-TW')).toBe(ZH_TW);
    for (const k of Object.keys(EN) as (keyof MesoamericanCyclesStrings)[]) {
      expect(ZH[k].match(/\{[a-z]\}/g)?.sort(), k).toEqual(EN[k].match(/\{[a-z]\}/g)?.sort());
      expect(ZH_TW[k].match(/\{[a-z]\}/g)?.sort(), k).toEqual(EN[k].match(/\{[a-z]\}/g)?.sort());
    }
  });

  it('use the words of the birth picture and of the tab where they exist: 卓尔金历 哈布历 历轮 十三日组 对应常数 and the position phrase; Traditional uses 曆, never 歷', () => {
    expect(ZH).toMatchObject({
      tzolkin: '卓尔金历',
      haab: '哈布历',
      calendarRound: '历轮',
      correlation: '对应常数',
      positionOf260: '第 {n} 位，共 260 位',
      positionOf365: '第 {n} 位，共 365 位',
      date: '日期',
    });
    expect(ZH_TW).toMatchObject({
      tzolkin: '卓爾金曆',
      haab: '哈布曆',
      calendarRound: '曆輪',
      correlation: '對應常數',
      date: '日期',
    });
    expect(EN).toMatchObject({
      tzolkin: "Tzolk'in",
      haab: 'Haab',
      calendarRound: 'Calendar Round',
      positionOf260: 'position {n} of 260',
      positionOf365: 'position {n} of 365',
    });
    for (const v of flat(ZH_TW)) expect(v).not.toContain('歷');
    expect(flat(ZH_TW).join('')).toContain('曆');
  });

  it('hold no 会 in Chinese, and nothing for the P2 word scan to find (second person, predictive, value words)', () => {
    for (const [l, W] of [
      ['en', EN],
      ['zh-CN', ZH],
      ['zh-TW', ZH_TW],
    ] as const)
      for (const s of flat(W)) {
        for (const c of HUI) expect(s.includes(c), s).toBe(false);
        expect(p2Findings(s, l), `${l}: ${s}`).toEqual([]);
      }
  });

  it('draw every character inside the outlined set, so an English, a zh-CN and a zh-TW file can be outlined', () => {
    for (const [W, variant] of [
      [EN, 'sc'],
      [ZH, 'sc'],
      [ZH_TW, 'tc'],
    ] as const)
      expect(flat(W).flatMap((s) => outlineMissing(s, variant))).toEqual([]);
  });

  it('keep the outline data out of the builder: it imports no outlines module and no node module', () => {
    for (const f of ['mesoamerican-cycles.ts', 'mesoamerican-cycles-strings.ts'])
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'(\.\/outlines|node:)/,
      );
  });
});

// ---- layout ---------------------------------------------------------------------------------------------------------------------------

describe('layout', () => {
  /** Every text stays inside a panel and clear of every other text; the tick crosses no text. */
  const fits = (s: Scene, label: string) => {
    const panels = all(s).filter(
      (n): n is RectNode => n.type === 'rect' && n.key.startsWith('meso.cycles.panel.'),
    );
    const boxes = texts(s).map((t) => ({ t, b: mesoamericanTextBox(t) }));
    for (const { t, b } of boxes) {
      const p = panels.find((q) => b.y0 >= q.y && b.y1 <= q.y + q.h);
      expect(p, `${label} ${t.key} (${t.text}) in no panel`).toBeDefined();
      expect(b.x0, `${label} ${t.key}`).toBeGreaterThanOrEqual(MESO_CYCLES_FRAME.left + 2);
      expect(b.x1, `${label} ${t.key}`).toBeLessThanOrEqual(
        MESO_CYCLES_FRAME.left + MESO_CYCLES_FRAME.panelW - 2,
      );
      expect(b.y1, `${label} ${t.key}`).toBeLessThanOrEqual(s.height);
    }
    const sorted = [...boxes].sort((a, c) => a.b.x0 - c.b.x0);
    for (const [i, a] of sorted.entries())
      for (const c of sorted.slice(i + 1)) {
        if (c.b.x0 >= a.b.x1) break;
        const apart = a.b.y1 <= c.b.y0 + 0.5 || c.b.y1 <= a.b.y0 + 0.5;
        expect(apart, `${label} ${a.t.key} (${a.t.text}) overlaps ${c.t.key} (${c.t.text})`).toBe(
          true,
        );
      }
    const tick = all(s).find((n) => n.key === 'meso.cycles.tick') as LineNode | undefined;
    if (tick)
      for (let k = 0; k <= 20; k++) {
        const x = tick.x1 + ((tick.x2 - tick.x1) * k) / 20;
        const y = tick.y1 + ((tick.y2 - tick.y1) * k) / 20;
        for (const { t, b } of boxes)
          expect(
            x >= b.x0 - 1 && x <= b.x1 + 1 && y >= b.y0 - 1 && y <= b.y1 + 1,
            `${label} the tick crosses ${t.key} (${t.text})`,
          ).toBe(false);
      }
  };

  it('keeps every text inside its panel, nothing overlapping and the tick clear of the names, for a date in every period of the Haab, every density, English and Chinese', () => {
    const seen = new Set<string>();
    // 2026-01-01 on, every 9 days (a bit more than 40 dates) plus all five days of the Wayeb: every period, every thirteen-day group
    const dates = [
      ...Array.from({ length: 41 }, (_, k) =>
        new Date(Date.UTC(2026, 0, 1 + 9 * k)).toISOString().slice(0, 10),
      ),
      ...Array.from({ length: 5 }, (_, k) =>
        new Date(Date.UTC(2026, 2, 25 + k)).toISOString().slice(0, 10),
      ),
    ];
    for (const date of dates) {
      const p = payloadOf(date);
      seen.add(p.haab.month);
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN'] as const)
          fits(build(p, { density, language }), `${date} ${density} ${language}`);
    }
    expect(seen.size).toBe(19);
  }, 120_000);

  it('fits a pack whose names are as long as the adapter allows (24 characters) or are Chinese', () => {
    const long = edit((p) => {
      for (const x of p.labels.day_signs) x.name = 'W'.repeat(24);
      for (const x of p.labels.haab_months) x.name = 'M'.repeat(24);
    });
    const zh = edit((p) => {
      for (const x of p.labels.day_signs) x.name = { 'zh-CN': '日符日符日符日符' };
      for (const x of p.labels.haab_months) x.name = { 'zh-CN': '时段时段时段' };
    });
    for (const p of [long, zh])
      for (const density of DENSITIES)
        fits(build(p, { density, language: 'zh-CN' }), `names ${density}`);
    // drawn names never run into the cells; the twin keeps them whole
    expect(textOf(build(long), 'meso.cycles.sign.1.name').length).toBeLessThan(24);
    expect(cyclesOf(long).signs[0]?.name).toHaveLength(24);
  });

  it('keeps the geometry the same at every density: the cells and the ring do not move', () => {
    const a = build(SPEC, { density: 'glyphs' });
    const b = build(SPEC, { density: 'labelled' });
    for (const k of ['meso.cycles.tzolkin.1.frame', 'meso.cycles.tzolkin.260.frame'])
      expect(JSON.stringify(node(a, k))).toBe(JSON.stringify(node(b, k)));
    for (const k of ['meso.cycles.haab.1.frame', 'meso.cycles.haab.19.frame'])
      expect(JSON.stringify(node(a, k))).toBe(JSON.stringify(node(b, k)));
    expect((node(a, 'meso.cycles.panel.b') as RectNode).y).toBe(
      (node(b, 'meso.cycles.panel.b') as RectNode).y,
    );
  });
});

// ---- determinism, size and the files ---------------------------------------------------------------------------------------------------

describe('the builder is deterministic, inside the limits of the closed model, and the files are closed SVG', () => {
  it('builds the same scene twice, byte for byte, in every theme, density, language and state', () => {
    for (const p of pictures())
      for (const density of DENSITIES)
        for (const language of LANGUAGES) {
          const a = build(p, { density, language });
          const b = build(p, { density, language });
          expect(JSON.stringify(a)).toBe(JSON.stringify(b));
          expect(a.id).toBe(b.id);
          for (const theme of THEMES) {
            const svg = sceneToSvg(a, { mode: 'file', theme });
            expect(sceneToSvg(b, { mode: 'file', theme })).toBe(svg);
            expectClosedSvg(svg, `0 0 ${a.width} ${a.height}`, `${theme} ${density} ${language}`);
          }
        }
  });

  it('keeps the 260 cells inside the limits of the closed model: well under 5000 nodes and 2 MiB, also with the text outlined and the names at their longest', () => {
    const long = edit((p) => {
      for (const x of p.labels.day_signs) x.name = 'W'.repeat(24);
      for (const x of p.labels.haab_months) x.name = 'M'.repeat(24);
    });
    for (const p of [SPEC, WAYEB, long])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        const n = all(s).length + s.layers.length;
        expect(n).toBeLessThan(1300);
        expect(n).toBeLessThan(MAX_NODES);
        expect(s.id).toMatch(/^s[0-9a-f]{8}$/);
        const svg = sceneToSvg(s, { mode: 'file', theme: 'light' });
        expect(new TextEncoder().encode(svg).length).toBeLessThan(MAX_BYTES / 8);
      }
    for (const [language, variant] of [
      ['en', 'sc'],
      ['zh-CN', 'sc'],
      ['zh-TW', 'tc'],
    ] as const) {
      const svg = sceneToSvg(build(SPEC, { density: 'full', language }), {
        mode: 'file',
        theme: 'light',
        textMode: 'outlines',
        outliner: createOutliner(variant),
      });
      expect(new TextEncoder().encode(svg).length, language).toBeLessThan(MAX_BYTES / 2);
    }
    // the 260 cells make the picture: 260 groups, 260 frames, 260 numbers, and the rest is small
    const s = build(SPEC, { density: 'full' });
    expect(
      all(s).filter((n) => /^meso\.cycles\.tzolkin\.\d+(\.frame|\.n)?$/.test(n.key)),
    ).toHaveLength(780);
  });

  it('builds from an input and from a payload alike', () => {
    const i = inputOf(SPEC);
    expect(JSON.stringify(buildMesoamericanCyclesInputScene(i, { density: 'full' }))).toBe(
      JSON.stringify(build(SPEC, { density: 'full' })),
    );
    expect(JSON.stringify(buildMesoamericanCyclesInputScene(i, { strings: ZH }))).toBe(
      JSON.stringify(build(SPEC, { language: 'zh-CN' })),
    );
  });
});

// ---- the golden files -------------------------------------------------------------------------------------------------------------------------

describe('golden files', () => {
  const W584286 = payloadOf('2012-12-21', { correlation: 584286 });
  const cases: [
    name: string,
    made: string,
    theme: 'light' | 'dark' | 'print',
    make: () => Scene,
  ][] = [
    ...THEMES.map(
      (theme) =>
        [
          'mesoamerican-cycles',
          `2012-12-21, 4 Ajaw 3 K'ank'in, position 160 of 260, correlation 584283 (a published date; the picture is ${COMPUTED})`,
          theme,
          () => build(SPEC),
        ] as [string, string, 'light' | 'dark' | 'print', () => Scene],
    ),
    [
      'mesoamerican-cycles-glyphs',
      `2026-11-29, 12 Chuwen, names and numbers only; ${COMPUTED}`,
      'light',
      () => build(SECOND, { density: 'glyphs' }),
    ],
    [
      'mesoamerican-cycles-full',
      `2012-12-21 with the axes and the days of each period; ${COMPUTED}`,
      'light',
      () => build(SPEC, { density: 'full' }),
    ],
    [
      'mesoamerican-cycles-wayeb',
      `2026-03-29, 1 Kimi, day 4 of the five-day period; ${COMPUTED}`,
      'light',
      () => build(WAYEB),
    ],
    [
      'mesoamerican-cycles-584286',
      `2012-12-21 under the correlation 584286, 1 Kaban, position 157; ${COMPUTED}`,
      'light',
      () => build(W584286),
    ],
    [
      'mesoamerican-cycles-not-stored',
      'a payload stored before the lists of names were kept: the typed state',
      'light',
      () => build(oldOf(SPEC)),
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
    it(`mesoamerican-cycles-${language} outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(variant),
        });
      const make = () => build(SPEC, { density: 'full', language });
      const svg = out(make());
      await expect(svg).toMatchFileSnapshot(
        join(GOLDEN, `mesoamerican-cycles-${language}.light.outlined.svg`),
      );
      expect(out(make())).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
      expect(svg).not.toContain('<text');
    });
});
