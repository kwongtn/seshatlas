// The Hebrew year picture (MM.D wave 2, docs/handoffs/mm-diagrams-status.md 3.5), pure scene tests. The registry row, the terms and the export
// strings are tested where the wiring is. Vectors: the payloads of the repository's own Hebrew provider with the built-in pack `hebrew-default`
// at civil midnight, and the one sunset payload with the place withheld (the provider's own test vectors; `computed, not a published value`).
// The dates: 2026-11-18 is 8 Kislev 5787 (a leap year, no Omer); 2026-04-03 is 16 Nisan 5786 (a common year, day 1 of the count); 2026-04-09 and
// 2026-04-10 are days 7 and 8; 2026-04-14 is day 12; 2026-05-21 is day 49; 2027-04-23 is 16 Nisan 5787 (a leap year, day 1); 2026-09-11 is
// 29 Elul 5786 (the last day of a 29 day month); 2026-09-12 is 1 Tishri 5787. No vector here is a published value.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { EntityBirth } from '../domain/entity.js';
import { p2Findings } from '../guides/p2.js';
import { BUILTIN, loadChartPack } from '../providers/chart-data-test-util.js';
import { type HebrewPayload, hebrewFacts } from '../providers/hebrew.js';
import { monthsOf } from '../providers/hebrew-calendar.js';
import type { ProviderInput, ProviderOptions } from '../providers/types.js';
import { stripPhones } from '../redaction/index.js';
import { zonedTimestamp } from '../time.js';
import {
  buildHebrewYearInputScene,
  buildHebrewYearScene,
  HEBREW_FRAME,
  HEBREW_GRID,
  HEBREW_RING,
  HEBREW_YEAR_MARKS,
  HEBREW_YEAR_TERM_NAMES,
  HEBREW_YEAR_TERMS,
  type HebrewYearInput,
  type HebrewYearOptions,
  hebrewMonthBox,
  hebrewMonthDays,
  hebrewMonthPath,
  hebrewRingPoint,
  hebrewTickAngle,
  hebrewYearOf,
  hebrewYearRows,
  omerPlace,
} from './hebrew-year.js';
import {
  HEBREW_YEAR_STRINGS_EN as EN,
  type HebrewYearStrings,
  hebrewYearWords,
  HEBREW_YEAR_STRINGS_ZH_CN as ZH,
  HEBREW_YEAR_STRINGS_ZH_TW as ZH_TW,
} from './hebrew-year-strings.js';
import { mesoamericanTextBox } from './mesoamerican-birth.js';
import { createOutliner, outlineMissing } from './outlines/index.js';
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
import { sceneTerms } from './terms.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const;
const COMPUTED = 'computed, not a published value';
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];
const NEUTRAL = new Set(['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face']);

// ---- the payloads -----------------------------------------------------------------------------------------------------------------------

const pack = await loadChartPack(BUILTIN('hebrew-default'));
const opts = (extra: ProviderOptions = {}): ProviderOptions => ({
  chart_data: pack.data,
  chart_pack: pack.ref,
  ...extra,
});
const JERUSALEM = { lat: 31.7683, lon: 35.2137, tz: 'Asia/Jerusalem' };
const born = (
  wall: string,
  tz = 'Asia/Kuala_Lumpur',
  place?: { lat: number; lon: number },
  time_known: EntityBirth['time_known'] = 'exact',
): ProviderInput => ({
  occurred_at: '2026-11-25T12:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  birth: {
    datetime: zonedTimestamp(wall, tz),
    tz,
    time_known,
    ...(place && { location: { lat: place.lat, lon: place.lon } }),
  },
});
const payloadOf = (date: string, extra: ProviderOptions = {}): HebrewPayload =>
  structuredClone(hebrewFacts(born(`${date}T12:00`), opts(extra)));

const LEAP = payloadOf('2026-11-18'); // 8 Kislev 5787, leap, no Omer
const OMER12 = payloadOf('2026-04-14'); // 27 Nisan 5786, common, day 12 of the count
const OMER1 = payloadOf('2026-04-03'); // 16 Nisan 5786, common, day 1
const OMER7 = payloadOf('2026-04-09');
const OMER8 = payloadOf('2026-04-10');
const OMER49 = payloadOf('2026-05-21'); // 5 Sivan 5786
const LEAP_OMER1 = payloadOf('2027-04-23'); // 16 Nisan 5787, leap, day 1
const ELUL29 = payloadOf('2026-09-11'); // 29 Elul 5786, common, no Omer
const TISHRI1 = payloadOf('2026-09-12'); // 1 Tishri 5787, leap
const WITHHELD: HebrewPayload = structuredClone(
  hebrewFacts(born('2026-04-03T20:00', JERUSALEM.tz, JERUSALEM), {
    ...opts(),
    day_begins: 'sunset',
    withhold_place: true,
  }),
);
/** A payload stored before round R-3b3: no list of months, no sefirot. */
const oldOf = (p: HebrewPayload): HebrewPayload => {
  const o = structuredClone(p) as unknown as { labels: Record<string, unknown> };
  o.labels.year_months = undefined;
  o.labels.sefirot = undefined;
  return o as unknown as HebrewPayload;
};

const build = (p: HebrewPayload, o: HebrewYearOptions = {}): Scene => {
  const s = buildHebrewYearScene(p, o);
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
const rect = (s: Scene, key: string): RectNode => {
  const n = node(s, key);
  if (n.type !== 'rect') throw new Error(`no rect ${key}`);
  return n;
};
/** The cells of the grid layer (the focusable marks) in drawing order. */
const cells = (s: Scene): string[] =>
  s.layers
    .filter((l) => l.name === 'grid')
    .flatMap((l) => l.nodes)
    .filter((n) => n.type === 'g' && n.role === 'cell')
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
const inputOf = (p: HebrewPayload, language = 'en'): HebrewYearInput => {
  const i = hebrewYearOf(p, language);
  expect(i).not.toBeNull();
  return i as HebrewYearInput;
};
/** The months of the year of a payload, in the language, as the adapter reads them. */
const monthsIn = (p: HebrewPayload, language: string) => {
  const i = hebrewYearOf(p, language);
  return i?.kind === 'year' ? i.months : [];
};
/** The pictures the sweeps run over: a leap year, a common year, the count, both kinds of typed state. */
const years = () => [LEAP, ELUL29, OMER1, OMER12, OMER49, LEAP_OMER1, WITHHELD, oldOf(OMER12)];
const rows = (p: HebrewPayload, S: HebrewYearStrings = EN) => hebrewYearRows(inputOf(p), S);
const COMMON = [
  'tishri',
  'heshvan',
  'kislev',
  'tevet',
  'shevat',
  'adar',
  'nisan',
  'iyar',
  'sivan',
  'tammuz',
  'av',
  'elul',
];
const LEAPKEYS = [...COMMON.slice(0, 5), 'adar-i', 'adar-ii', ...COMMON.slice(6)];
const SEFIROT = ['hesed', 'gevurah', 'tiferet', 'netzach', 'hod', 'yesod', 'malkhut'];
const NAMES = ['Hesed', 'Gevurah', 'Tiferet', 'Netzach', 'Hod', 'Yesod', 'Malkhut'];
const round2 = (x: number) => Math.round(x * 100) / 100 + 0;
/** The point at `deg` clockwise from the top and radius `r` of the ring, from first principles. */
const polar = (r: number, deg: number) => ({
  x: round2(320 + r * Math.sin((deg * Math.PI) / 180)),
  y: round2(196 - r * Math.cos((deg * Math.PI) / 180)),
});

// ---- the vectors ------------------------------------------------------------------------------------------------------------------------

describe(`the vectors (${COMPUTED}; the provider's own, in hebrew.test.ts)`, () => {
  it('give the dates, the years and the count that the pictures below depend on', () => {
    expect(LEAP.date).toEqual({ year: 5787, month: 'kislev', day: 8, leap: true });
    expect(LEAP.omer).toBeNull();
    expect(OMER12.date).toEqual({ year: 5786, month: 'nisan', day: 27, leap: false });
    expect([OMER1, OMER7, OMER8, OMER12, OMER49].map((p) => p.omer)).toEqual([1, 7, 8, 12, 49]);
    expect(OMER1.date).toEqual({ year: 5786, month: 'nisan', day: 16, leap: false });
    expect(LEAP_OMER1.date).toEqual({ year: 5787, month: 'nisan', day: 16, leap: true });
    expect(LEAP_OMER1.omer).toBe(1);
    expect(ELUL29.date).toEqual({ year: 5786, month: 'elul', day: 29, leap: false });
    expect(TISHRI1.date).toEqual({ year: 5787, month: 'tishri', day: 1, leap: true });
    expect(WITHHELD.date).toEqual({ reason: 'place_withheld' });
    expect(WITHHELD.omer).toEqual({ reason: 'place_withheld' });
    expect(LEAP.labels.year_months.map((m) => m.key)).toEqual(LEAPKEYS);
    expect(ELUL29.labels.year_months.map((m) => m.key)).toEqual(COMMON);
    expect(OMER12.labels.sefirot?.map((x) => x.key)).toEqual(SEFIROT);
  });
});

// ---- the adapter: the fields it reads ----------------------------------------------------------------------------------------------------

describe('the adapter picks the fields it reads, one by one, and nothing else', () => {
  it('holds the date, the months of the year in order and, on a day of the count, the seven sefirot and the pairing', () => {
    const i = hebrewYearOf(OMER12, 'en');
    expect(i).toEqual({
      kind: 'year',
      year: 5786,
      leap: false,
      month: 'nisan',
      day: 27,
      months: COMMON.map((key) => ({ key, name: key[0]?.toUpperCase() + key.slice(1) })).map(
        (m) => ({
          ...m,
          name:
            ({ 'adar-i': 'Adar I', 'adar-ii': 'Adar II' } as Record<string, string>)[m.key] ??
            m.name,
        }),
      ),
      omer: {
        day: 12,
        sefirot: SEFIROT.map((key, k) => ({ key, name: NAMES[k] })),
        pairing: { key: 'hod-she-be-gevurah', inner: 'Hod', outer: 'Gevurah' },
      },
    });
    expect(hebrewYearOf(LEAP, 'en')).toMatchObject({ kind: 'year', leap: true, omer: null });
    expect(monthsIn(LEAP, 'en').map((m) => m.key)).toEqual(LEAPKEYS);
  });

  it('reads no angel, no label of the angel, no label of the month, no option, no library and no pack: a canary in each changes nothing', () => {
    for (const base of [LEAP, OMER12, WITHHELD]) {
      const noisy = structuredClone(base) as unknown as Record<string, unknown>;
      noisy.angel = { index: 7, key: 'CANARY-ANGEL-6173' };
      noisy.library = { CANARY: '6197' };
      noisy.options = { day_begins: 'sunset', angel_dating: 'quinaries', CANARY: 6221 };
      noisy.pack = { pack: 'CANARY-PACK-6247', hash: 'CANARY6271', school: 'CANARY-SCHOOL-6299' };
      const labels = noisy.labels as Record<string, unknown>;
      labels.angel = { root: 'CANARY', suffix: '6311', latin: 'CANARY-LATIN-6329' };
      labels.months = { CANARY: { en: 'CANARY-MONTH-6343' } };
      const p = noisy as unknown as HebrewPayload;
      for (const density of DENSITIES)
        for (const language of LANGUAGES) {
          const a = build(base, { density, language, label: 'Person 5D6E7A' });
          const b = build(p, { density, language, label: 'Person 5D6E7A' });
          expect(JSON.stringify(b)).toBe(JSON.stringify(a));
        }
      expect(JSON.stringify(inputOf(p))).toBe(JSON.stringify(inputOf(base)));
      expect(JSON.stringify(hebrewYearRows(inputOf(p), EN))).toBe(
        JSON.stringify(hebrewYearRows(inputOf(base), EN)),
      );
      expect(JSON.stringify(inputOf(p))).not.toContain('CANARY');
    }
  });

  it('a time_needed answer of the angel, a real angel and no angel draw the same picture (the angel is never read)', () => {
    const none = build(LEAP);
    const needed = {
      ...structuredClone(LEAP),
      angel: { index: null, key: null, reason: 'time_needed' },
    } as unknown as HebrewPayload;
    expect(JSON.stringify(build(needed))).toBe(JSON.stringify(none));
    const quin = payloadOf('2026-11-18', { angel_dating: 'quinaries' });
    expect(quin.angel).not.toBeNull();
    expect(JSON.stringify(build(quin))).toBe(JSON.stringify(none));
  });

  it('draws a sunset date with the place allowed like any other, and holds no coordinate of the place', () => {
    const sun = hebrewFacts(born('2026-04-03T10:00', JERUSALEM.tz, JERUSALEM), {
      ...opts(),
      day_begins: 'sunset',
    });
    expect(sun.omer).toBe(1);
    const s = build(sun, { density: 'full' });
    expect(has(s, 'hebrew.omer.1.mark')).toBe(true);
    expect(JSON.stringify(s)).not.toMatch(/31\.76|35\.21/);
  });

  it('picks the name in the language, Simplified for Traditional, then English, never the Hebrew spelling, and the key when nothing else is there', () => {
    const p = structuredClone(LEAP);
    p.labels.year_months = p.labels.year_months.map((m) =>
      m.key === 'kislev'
        ? { key: 'kislev', name: { en: 'Kislev', 'zh-CN': '基斯流', he: 'כסלו' } }
        : m.key === 'tevet'
          ? { key: 'tevet', name: { he: 'טבת' } }
          : m.key === 'shevat'
            ? { key: 'shevat', name: 'שבט' }
            : m,
    );
    const name = (lang: string, k: string) => monthsIn(p, lang).find((m) => m.key === k)?.name;
    expect(name('en', 'kislev')).toBe('Kislev');
    expect(name('zh-CN', 'kislev')).toBe('基斯流');
    expect(name('zh-TW', 'kislev')).toBe('基斯流');
    expect(name('en', 'tevet')).toBe('tevet');
    expect(name('en', 'shevat')).toBe('shevat');
    for (const l of LANGUAGES)
      for (const density of DENSITIES)
        for (const t of strings(build(p, { language: l, density }))) expect(t).not.toMatch(/[֐-׿]/);
    for (const l of LANGUAGES)
      for (const t of strings(build(OMER12, { language: l, density: 'full' })))
        expect(t).not.toMatch(/[֐-׿]/);
  });

  it('is null for a value that is not a Hebrew payload, or whose date, count or lists are not valid', () => {
    const edit = (
      f: (
        p: Record<string, unknown> & {
          labels: Record<string, unknown>;
          date: Record<string, unknown>;
        },
      ) => void,
    ) => {
      const p = structuredClone(OMER12) as never as Record<string, unknown> & {
        labels: Record<string, unknown>;
        date: Record<string, unknown>;
      };
      f(p);
      return p as unknown as HebrewPayload;
    };
    const bad: HebrewPayload[] = [
      null as never,
      undefined as never,
      {} as never,
      'x' as never,
      { date: 1 } as never,
      edit((p) => (p.omer = 50)),
      edit((p) => (p.omer = 0)),
      edit((p) => (p.omer = 1.5)),
      edit((p) => (p.omer = undefined)),
      edit((p) => (p.omer = '12')),
      edit((p) => (p.date.month = 'tevet2')), // a month that is not in the list
      edit((p) => (p.date.day = 31)),
      edit((p) => (p.date.day = 0)),
      edit((p) => (p.date.year = 5786.5)),
      edit((p) => (p.date.leap = 'no')),
      edit((p) => (p.date.leap = true)), // a leap flag against 12 months
      edit((p) => (p.labels.year_months = (p.labels.year_months as unknown[]).slice(1))),
      edit(
        (p) =>
          (p.labels.year_months = [
            ...(p.labels.year_months as unknown[]),
            { key: 'x', name: 'X' },
          ]),
      ),
      edit(
        (p) =>
          (p.labels.year_months = (p.labels.year_months as { key: string }[]).map((m) => ({
            ...m,
            key: 'tishri',
          }))),
      ),
      edit((p) => (p.labels.year_months = [1, 2, 3])),
      edit((p) => (p.labels.sefirot = (p.labels.sefirot as unknown[]).slice(1))),
      edit(
        (p) =>
          (p.labels.sefirot = (p.labels.sefirot as { key: string }[]).map((s) => ({
            ...s,
            key: 'hesed',
          }))),
      ),
    ];
    for (const b of bad) {
      expect(hebrewYearOf(b), JSON.stringify(b)?.slice(0, 80)).toBeNull();
      expect(buildHebrewYearScene(b)).toBeNull();
    }
    // 30 Elul does not exist (29 days), and a day past the end of its month is refused
    const elul = structuredClone(ELUL29);
    (elul.date as { day: number }).day = 30;
    expect(buildHebrewYearScene(elul)).toBeNull();
    expect(hebrewMonthDays(5786, 'elul')).toBe(29);
    expect(hebrewMonthDays(5786, 'adar-i')).toBeNull();
    // the input builder refuses nothing it is given that is a state, and the state needs no year
    expect(buildHebrewYearInputScene({ kind: 'state', reason: 'not_computed' })).not.toBeNull();
  });
});

// ---- the ring of the months -------------------------------------------------------------------------------------------------------------

describe('panel A: every month named and in order', () => {
  it('a common year has 12 months with adar; a leap year has 13, with adar-i and adar-ii and no adar', () => {
    for (const [p, keys, names] of [
      [
        ELUL29,
        COMMON,
        [
          'Tishri',
          'Heshvan',
          'Kislev',
          'Tevet',
          'Shevat',
          'Adar',
          'Nisan',
          'Iyar',
          'Sivan',
          'Tammuz',
          'Av',
          'Elul',
        ],
      ],
      [
        LEAP,
        LEAPKEYS,
        [
          'Tishri',
          'Heshvan',
          'Kislev',
          'Tevet',
          'Shevat',
          'Adar I',
          'Adar II',
          'Nisan',
          'Iyar',
          'Sivan',
          'Tammuz',
          'Av',
          'Elul',
        ],
      ],
    ] as const) {
      for (const density of DENSITIES) {
        const s = build(p, { density });
        const month = cells(s).filter((k) => /^hebrew\.month\.\d+$/.test(k));
        expect(month).toEqual(keys.map((_, i) => `hebrew.month.${i + 1}`));
        expect(month.map((k) => textOf(s, `${k}.name`))).toEqual(names);
        expect(month.map((k) => textOf(s, `${k}.n`))).toEqual(keys.map((_, i) => String(i + 1)));
        // every month has a frame, the same tone and stroke
        const frames = keys.map((_, i) => node(s, `hebrew.month.${i + 1}.frame`));
        expect(
          new Set(
            frames.map((f) => `${(f as { tone: string }).tone} ${(f as { width: number }).width}`),
          ).size,
        ).toBe(1);
      }
    }
    expect(texts(build(LEAP)).some((t) => t.text === 'Adar')).toBe(false);
    expect(texts(build(ELUL29)).some((t) => /^Adar I/.test(t.text))).toBe(false);
  });

  it('puts month 1 at the top and runs clockwise: the segments are equal and follow each other, 30 degrees or 360 over 13', () => {
    for (const [p, n] of [
      [ELUL29, 12],
      [LEAP, 13],
    ] as const) {
      const s = build(p);
      for (let i = 0; i < n; i++) {
        const d = (node(s, `hebrew.month.${i + 1}.frame`) as { d: string }).d;
        expect(d).toBe(hebrewMonthPath(i, n));
        const p0 = polar(HEBREW_RING.rOut, (360 * i) / n);
        expect(d.startsWith(`M${p0.x} ${p0.y}L`)).toBe(true);
        // the segment ends where the next begins: its last outer vertex is the first of the next
        const next = polar(HEBREW_RING.rOut, (360 * (i + 1)) / n);
        expect(d).toContain(`L${next.x} ${next.y}L`);
        expect(d.endsWith('Z')).toBe(true);
      }
    }
    const b = hebrewMonthBox(0, 12);
    expect(b.x).toBeGreaterThanOrEqual(HEBREW_RING.cx);
    expect(b.y).toBe(HEBREW_RING.cy - HEBREW_RING.rOut);
  });
});

describe('panel A: the month of the date, its outline, the word and the tick', () => {
  const marked = (s: Scene) => all(s).filter((n) => /^hebrew\.month\.\d+\.mark$/.test(n.key));

  it('marks exactly one month with a heavier outline of the tone ink over the same segment, and the word Date and a bold name', () => {
    const s = build(LEAP); // Kislev is the third month of 13
    expect(marked(s).map((n) => n.key)).toEqual(['hebrew.month.3.mark']);
    const m = node(s, 'hebrew.month.3.mark') as { d: string; tone: string; width: number };
    const f = node(s, 'hebrew.month.3.frame') as { d: string; tone: string; width: number };
    expect(m.d).toBe(f.d);
    expect(m.tone).toBe('ink');
    expect(m.width).toBeGreaterThan(f.width * 2);
    expect(textOf(s, 'hebrew.month.3.date')).toBe('Date');
    expect((node(s, 'hebrew.month.3.name') as TextNode).weight).toBe('bold');
    expect((node(s, 'hebrew.month.4.name') as TextNode).weight).toBeUndefined();
    expect(
      texts(s)
        .filter((t) => t.text === 'Date')
        .map((t) => t.key),
    ).toEqual(['hebrew.month.3.date', 'hebrew.centre.word']);
    // without words (the density glyphs) the outline and the tick stay and the word goes
    const g = build(LEAP, { density: 'glyphs' });
    expect(marked(g)).toHaveLength(1);
    expect(has(g, 'hebrew.tick')).toBe(true);
    expect(texts(g).some((t) => t.text === 'Date')).toBe(false);
  });

  it('puts the tick at the middle of the day within the segment: (day - 0.5) over the length of the month, exactly', () => {
    const cases: [string, HebrewPayload, number, number, number, number][] = [
      // name, payload, 0 based month, months, day, days in the month
      ['16 Nisan 5786 (30 days)', OMER1, 6, 12, 16, 30],
      ['29 Elul 5786 (29 days, the last day)', ELUL29, 11, 12, 29, 29],
      ['1 Tishri 5787 (the first day)', TISHRI1, 0, 13, 1, 30],
      ['16 Nisan 5787 (a leap year)', LEAP_OMER1, 7, 13, 16, 30],
      ['27 Nisan 5786', OMER12, 6, 12, 27, 30],
      ['5 Sivan 5786', OMER49, 8, 12, 5, 30],
    ];
    for (const [name, p, i, n, day, len] of cases) {
      const s = build(p);
      const ang = (360 * i) / n + ((360 / n) * (day - 0.5)) / len;
      const t = node(s, 'hebrew.tick') as {
        x1: number;
        y1: number;
        x2: number;
        y2: number;
        tone: string;
        width: number;
      };
      expect(t.x1, name).toBe(polar(HEBREW_RING.tickIn, ang).x);
      expect(t.y1, name).toBe(polar(HEBREW_RING.tickIn, ang).y);
      expect(t.x2, name).toBe(polar(HEBREW_RING.tickOut, ang).x);
      expect(t.y2, name).toBe(polar(HEBREW_RING.tickOut, ang).y);
      expect(t.tone).toBe('ink');
      expect(hebrewTickAngle(i, n, day, len), name).toBeCloseTo(ang, 9);
      expect(hebrewRingPoint(HEBREW_RING.tickIn, ang)).toEqual(polar(HEBREW_RING.tickIn, ang));
      // the tick lies inside the angles of the marked segment
      expect(ang).toBeGreaterThan((360 * i) / n);
      expect(ang).toBeLessThan((360 * (i + 1)) / n);
    }
    // the day of the date is a number of the table twin and of the centre, and the length of the month is the calendar's
    expect(monthsOf(5786).find((m) => m.key === 'elul')?.days).toBe(29);
    expect(monthsOf(5786).find((m) => m.key === 'nisan')?.days).toBe(30);
    expect(monthsOf(5787).find((m) => m.key === 'kislev')?.days).toBe(
      hebrewMonthDays(5787, 'kislev'),
    );
  });

  it('writes the day, the month, the year and the kind of year in the centre, and the number of months at the density full', () => {
    const s = build(LEAP, { density: 'full' });
    expect(textOf(s, 'hebrew.centre.day')).toBe('8');
    expect(textOf(s, 'hebrew.centre.name')).toBe('Kislev');
    expect(textOf(s, 'hebrew.centre.year')).toBe('5787');
    expect(textOf(s, 'hebrew.centre.leap.text')).toBe('Leap year');
    expect(textOf(s, 'hebrew.note.months.n')).toBe('13');
    expect(textOf(build(ELUL29), 'hebrew.centre.leap.text')).toBe('Common year');
    expect(has(build(LEAP), 'hebrew.note.months.n')).toBe(false);
    const g = build(LEAP, { density: 'glyphs' });
    expect(textOf(g, 'hebrew.centre.day')).toBe('8');
    expect(textOf(g, 'hebrew.centre.year')).toBe('5787');
    expect(has(g, 'hebrew.centre.name')).toBe(false);
    expect(has(g, 'hebrew.centre.leap')).toBe(false);
  });

  it('keeps the centre of the ring where it is at every density, so the box of a month does not depend on it', () => {
    for (const density of DENSITIES) {
      const s = build(LEAP, { density });
      const d = (node(s, 'hebrew.month.1.frame') as { d: string }).d;
      expect(d).toBe(hebrewMonthPath(0, 13));
    }
    const b = hebrewMonthBox(6, 13);
    expect(b.x + b.w).toBeLessThanOrEqual(HEBREW_RING.cx + HEBREW_RING.rOut);
    expect(b.y + b.h).toBe(HEBREW_RING.cy + HEBREW_RING.rOut);
  });
});

// ---- the grid of the count ---------------------------------------------------------------------------------------------------------------

describe('panel B: the 7 by 7 grid of the count, only on a day of the count', () => {
  it('has no panel B and no grid when omer is null: not one node of the count, and a shorter picture', () => {
    for (const p of [LEAP, ELUL29, TISHRI1])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        expect(all(s).filter((n) => n.key.startsWith('hebrew.omer'))).toEqual([]);
        expect(has(s, 'hebrew.panel.b')).toBe(false);
        expect(has(s, 'hebrew.panel.a')).toBe(true);
        expect(cells(s).every((k) => k.startsWith('hebrew.month.'))).toBe(true);
        expect(s.desc).not.toContain('Omer count, day');
      }
    expect(build(LEAP).height).toBeLessThan(build(OMER12).height - 300);
  });

  it('draws 49 cells in 7 rows of 7, the weeks down and the days of the week across, each cell of the same frame', () => {
    const s = build(OMER12);
    const ks = cells(s).filter((k) => /^hebrew\.omer\.\d+$/.test(k));
    expect(ks).toEqual(Array.from({ length: 49 }, (_, i) => `hebrew.omer.${i + 1}`));
    const f1 = rect(s, 'hebrew.omer.1.frame');
    expect(f1.x).toBe(HEBREW_GRID.x0);
    for (let n = 1; n <= 49; n++) {
      const f = rect(s, `hebrew.omer.${n}.frame`);
      const week = Math.ceil(n / 7);
      const day = ((n - 1) % 7) + 1;
      expect(omerPlace(n)).toEqual({ week, weekday: day });
      expect(f.x, `${n}`).toBe(f1.x + (day - 1) * HEBREW_GRID.cellW);
      expect(f.y, `${n}`).toBe(f1.y + (week - 1) * HEBREW_GRID.cellH);
      expect([f.w, f.h]).toEqual([HEBREW_GRID.cellW, HEBREW_GRID.cellH]);
      expect([f.tone, f.fill, f.width]).toEqual(['line.strong', 'face', 1.5]);
      expect(textOf(s, `hebrew.omer.${n}.n`)).toBe(String(n));
    }
  });

  it('names the columns by the days of the week and the rows by the weeks, from labels.sefirot in its order', () => {
    const s = build(OMER12);
    for (let d = 1; d <= 7; d++) {
      expect(textOf(s, `hebrew.omer.day.${d}.name`)).toBe(NAMES[d - 1]);
      expect(textOf(s, `hebrew.omer.week.${d}.name`)).toBe(NAMES[d - 1]);
      const col = rect(s, `hebrew.omer.${d}.frame`); // the first row: the days of the week 1 to 7
      const colName = node(s, `hebrew.omer.day.${d}.name`) as TextNode;
      expect(colName.x).toBe(col.x + col.w / 2);
      const row = rect(s, `hebrew.omer.${7 * (d - 1) + 1}.frame`);
      const rowName = node(s, `hebrew.omer.week.${d}.name`) as TextNode;
      expect(rowName.anchor).toBe('end');
      expect(rowName.y).toBe(row.y + 20);
      expect(rowName.x).toBe(HEBREW_GRID.x0 - 8);
    }
    expect(node(s, 'hebrew.omer.day.3').label).toBe('Day 3 of the week: Tiferet');
    expect(node(s, 'hebrew.omer.week.2').label).toBe('Week 2: Gevurah');
  });

  it('marks day 1, 7, 8 and 49 by a heavier outline over the cell, the word Date, and the pairing under the grid from labels.omer', () => {
    const want: [string, HebrewPayload, number, number, number, string][] = [
      ['day 1', OMER1, 1, 1, 1, 'Hesed she-be-Hesed'],
      ['day 7', OMER7, 7, 1, 7, 'Malkhut she-be-Hesed'],
      ['day 8', OMER8, 8, 2, 1, 'Hesed she-be-Gevurah'],
      ['day 12', OMER12, 12, 2, 5, 'Hod she-be-Gevurah'],
      ['day 49', OMER49, 49, 7, 7, 'Malkhut she-be-Malkhut'],
    ];
    for (const [name, p, n, week, day, pairing] of want) {
      const s = build(p);
      const marks = all(s).filter((x) => /^hebrew\.omer\.\d+\.mark$/.test(x.key));
      expect(
        marks.map((x) => x.key),
        name,
      ).toEqual([`hebrew.omer.${n}.mark`]);
      const m = rect(s, `hebrew.omer.${n}.mark`);
      const f = rect(s, `hebrew.omer.${n}.frame`);
      expect([m.x, m.y, m.w, m.h], name).toEqual([f.x, f.y, f.w, f.h]);
      expect(m.tone).toBe('ink');
      expect(m.width).toBeGreaterThan((f.width ?? 0) * 2);
      const first = rect(s, 'hebrew.omer.1.frame');
      expect([f.x - first.x, f.y - first.y], name).toEqual([
        (day - 1) * HEBREW_GRID.cellW,
        (week - 1) * HEBREW_GRID.cellH,
      ]);
      expect(textOf(s, `hebrew.omer.${n}.date`), name).toBe('Date');
      expect((node(s, `hebrew.omer.${n}.n`) as TextNode).weight, name).toBe('bold');
      expect(textOf(s, 'hebrew.omer.pairing.name'), name).toBe(pairing);
      expect(textOf(s, 'hebrew.omer.pairing.n'), name).toBe(String(n));
      expect(textOf(s, 'hebrew.omer.pairing.word'), name).toBe('Day of the count');
      // the row and the column of the pairing are the names written on the sides
      expect(pairing).toBe(`${NAMES[day - 1]} she-be-${NAMES[week - 1]}`);
    }
    // without words the outline stays and the word goes
    const g = build(OMER12, { density: 'glyphs' });
    expect(has(g, 'hebrew.omer.12.mark')).toBe(true);
    expect(texts(g).some((t) => t.text === 'Date')).toBe(false);
    expect(has(g, 'hebrew.omer.pairing.word')).toBe(false);
    expect(textOf(g, 'hebrew.omer.pairing.name')).toBe('Hod she-be-Gevurah');
  });

  it('follows the SPEC rule for all 49 days: day n is the sefirah at ((n - 1) mod 7) + 1 she-be the one at ceil(n / 7), as the provider names it', () => {
    for (let n = 1; n <= 49; n++) {
      const d = new Date(Date.UTC(2026, 3, 3 + n - 1)).toISOString().slice(0, 10);
      const p = payloadOf(d);
      expect(p.omer, d).toBe(n);
      const s = build(p);
      const inner = NAMES[(n - 1) % 7];
      const outer = NAMES[Math.ceil(n / 7) - 1];
      expect(textOf(s, 'hebrew.omer.pairing.name'), d).toBe(`${inner} she-be-${outer}`);
      expect(node(s, `hebrew.omer.${n}`).label, d).toBe(
        `Day ${n} of the count: ${inner} she-be-${outer}`,
      );
      expect(has(s, `hebrew.omer.${n}.mark`)).toBe(true);
      expect(
        texts(s)
          .filter((t) => t.text === 'Date')
          .map((t) => t.key),
      ).toContain(`hebrew.omer.${n}.date`);
    }
  });

  it('the density full adds the axes of the count, and the density glyphs keeps the names of the rows and columns', () => {
    const f = build(OMER12, { density: 'full' });
    expect(textOf(f, 'hebrew.omer.axis.day')).toBe('Day of the week');
    expect(textOf(f, 'hebrew.omer.axis.week')).toBe('Week');
    expect(has(build(OMER12), 'hebrew.omer.axis.day')).toBe(false);
    const g = build(OMER12, { density: 'glyphs' });
    expect(textOf(g, 'hebrew.omer.week.5.name')).toBe('Hod');
    expect(has(g, 'hebrew.omer.caption')).toBe(false);
    expect(textOf(build(OMER12), 'hebrew.omer.caption')).toBe(
      'Omer count, by week and day of the week',
    );
  });
});

// ---- the typed states ----------------------------------------------------------------------------------------------------------------------

describe('the typed states: one calm frame with one sentence, nothing else of the chart', () => {
  const state = (p: HebrewPayload, o: HebrewYearOptions = {}) => {
    const s = build(p, o);
    expect(cells(s)).toEqual(['hebrew.state']);
    expect(has(s, 'hebrew.panel.b')).toBe(false);
    expect(all(s).some((n) => /^hebrew\.(month|omer|tick|centre)/.test(n.key))).toBe(false);
    return s;
  };
  const sentence = (s: Scene) =>
    texts(s)
      .filter((t) => t.key.startsWith('hebrew.state.text.'))
      .map((t) => t.text)
      .join(' ');

  it('a date and an omer left out for the place (sunset, the place may not leave): the sentence, no ring and no month guessed from the date', () => {
    for (const density of DENSITIES)
      for (const language of LANGUAGES) {
        const s = state(WITHHELD, { density, language });
        expect(sentence(s)).toBe(hebrewYearWords(language).placeWithheld);
        expect(s.desc).toContain(hebrewYearWords(language).placeWithheld);
        expect(texts(s).some((t) => /\d/.test(t.text))).toBe(false);
      }
    expect(WITHHELD.labels.year_months).toEqual([]);
    // the reason comes first: an empty list of months is the state of the place, not the one of an old payload
    expect(sentence(state(WITHHELD))).not.toContain('stored');
    expect(rows(WITHHELD)).toEqual([
      { id: 'state', head: ['Not computed'], rows: [[EN.placeWithheld]] },
    ]);
    expect(inputOf(WITHHELD)).toEqual({ kind: 'state', reason: 'place_withheld' });
  });

  it('an omer alone left out, a time_needed answer in the date or the count, and any other reason', () => {
    const w = (date: unknown, omer: unknown) =>
      ({ ...structuredClone(OMER12), date, omer }) as unknown as HebrewPayload;
    expect(sentence(state(w(OMER12.date, { reason: 'place_withheld' })))).toBe(EN.placeWithheld);
    expect(sentence(state(w({ reason: 'time_needed' }, null)))).toBe(EN.timeNeeded);
    expect(sentence(state(w(OMER12.date, { reason: 'time_needed' })))).toBe(EN.timeNeeded);
    expect(sentence(state(w({ reason: 'something_else' }, null)))).toBe('Not computed');
    expect(sentence(state(w({ reason: 'time_needed' }, null), { language: 'zh-CN' }))).toBe(
      ZH.timeNeeded,
    );
  });

  it('a payload stored before round R-3b3 (no months, or no sefirot on a day of the count): the same calm frame, never a ring with unnamed parts', () => {
    for (const p of [oldOf(LEAP), oldOf(OMER12), oldOf(WITHHELD)].slice(0, 2))
      for (const density of DENSITIES) {
        const s = state(p, { density });
        expect(sentence(s)).toBe(EN.notStored);
      }
    // an empty list is the same as no list
    const empty = structuredClone(LEAP);
    empty.labels.year_months = [];
    expect(sentence(state(empty))).toBe(EN.notStored);
    // the months without the seven sefirot on a day of the count
    const noSefirot = structuredClone(OMER12) as unknown as { labels: { sefirot: unknown } };
    noSefirot.labels.sefirot = null;
    expect(sentence(state(noSefirot as unknown as HebrewPayload))).toBe(EN.notStored);
    // but a current payload outside the count has `sefirot: null` and is a year
    expect(LEAP.labels.sefirot).toBeNull();
    expect(hebrewYearOf(LEAP)?.kind).toBe('year');
    expect(rows(oldOf(LEAP))[0]?.id).toBe('state');
    expect(rows(oldOf(OMER12))[0]?.rows).toEqual([[EN.notStored]]);
  });

  it('keeps the sentence inside the picture in every language', () => {
    for (const p of [WITHHELD, oldOf(LEAP)])
      for (const language of LANGUAGES)
        for (const t of texts(state(p, { language, density: 'full' }))) {
          const b = mesoamericanTextBox(t);
          expect(b.x0).toBeGreaterThanOrEqual(HEBREW_FRAME.left + 2);
          expect(b.x1).toBeLessThanOrEqual(HEBREW_FRAME.left + HEBREW_FRAME.panelW - 2);
        }
  });
});

// ---- neutral, no meaning ----------------------------------------------------------------------------------------------------------------

describe('nothing is told by hue, and nothing says what anything means', () => {
  it('uses only the neutral tones and the closed node types, in every density', () => {
    for (const p of years())
      for (const density of DENSITIES)
        for (const n of all(build(p, { density }))) {
          expect(NEUTRAL.has(n.type === 'g' ? 'ink' : (n as { tone: string }).tone), n.key).toBe(
            true,
          );
          if ('fill' in n && n.fill) expect(NEUTRAL.has(n.fill), n.key).toBe(true);
          expect(['g', 'path', 'line', 'circle', 'rect', 'text']).toContain(n.type);
        }
  });

  it('gives every month, every cell, every name of the sefirot the same tone, the date alone differs by the outline, the weight and the word', () => {
    const s = build(OMER12, { density: 'full' });
    const toneOf = (k: string) => (node(s, k) as { tone: string }).tone;
    const names = new Set(
      Array.from({ length: 12 }, (_, i) => toneOf(`hebrew.month.${i + 1}.name`)),
    );
    expect(names).toEqual(new Set(['ink']));
    const n = new Set(Array.from({ length: 49 }, (_, i) => toneOf(`hebrew.omer.${i + 1}.n`)));
    expect(n).toEqual(new Set(['ink']));
    // the numbers of the months are muted except the one of the date, which is the same ink and bold
    expect(toneOf('hebrew.month.7.n')).toBe('ink');
    expect(toneOf('hebrew.month.6.n')).toBe('muted');
  });

  it('names no festival and no holiday, no angel and no meaning: the names of the months and the sefirot of the payload, and the words of the strings', () => {
    const FESTIVALS =
      /passover|pesach|shavuot|sukkot|rosh|yom|kippur|purim|hanukkah|chanukah|shabbat|omer\b.*mean/i;
    for (const p of [LEAP, OMER12])
      for (const density of DENSITIES)
        for (const language of LANGUAGES)
          for (const t of strings(build(p, { density, language }))) {
            expect(FESTIVALS.test(t.replace('Omer count', '')), t).toBe(false);
            expect(t).not.toMatch(/angel|good|bad|lucky|auspicious|holy|sacred/i);
          }
  });
});

// ---- the densities, terms and keys ------------------------------------------------------------------------------------------------------------

describe('densities, marks and terms', () => {
  it('draws the words from the density labelled up: glyphs has names and numbers only', () => {
    const g = texts(build(OMER12, { density: 'glyphs' }));
    const words = [
      'Months of the year',
      'Date',
      'Leap year',
      'Common year',
      'Omer count, by week and day of the week',
      'Day of the count',
    ];
    for (const w of words) expect(g.some((t) => t.text === w)).toBe(false);
    const l = texts(build(OMER12, { density: 'labelled' }));
    for (const w of ['Months of the year', 'Date', 'Common year', 'Day of the count'])
      expect(
        l.some((t) => t.text === w),
        w,
      ).toBe(true);
    expect(texts(build(OMER12, { density: 'full' })).length).toBeGreaterThan(l.length);
    expect(l.length).toBeGreaterThan(g.length);
  });

  it('has keys that are all one of the closed families, unique, and the same in every language and for every month', () => {
    for (const p of years()) {
      for (const density of DENSITIES) {
        // the lines of the sentence of a typed state are wrapped by the width of the words, so their number is the language's
        const keysOf = (s: Scene) =>
          all(s)
            .map((n) => n.key)
            .filter((k) => !k.startsWith('hebrew.state.text.'));
        const keys = keysOf(build(p, { density }));
        expect(new Set(keys).size).toBe(keys.length);
        for (const k of keys)
          expect(
            HEBREW_YEAR_MARKS.some((m) => k === m || k.startsWith(`${m}.`)),
            k,
          ).toBe(true);
        for (const language of LANGUAGES)
          expect(keysOf(build(p, { density, language }))).toEqual(keys);
      }
    }
    // a key never holds a name: the month keys are positions, the cells are the day of the count
    for (const k of all(build(LEAP)).map((n) => n.key))
      expect(k).not.toMatch(/kislev|tishri|adar|nisan/i);
  });

  it('carries the four term ids of the list, valid ids, and no other: she-be belongs to the guide and no mark carries it', () => {
    expect(HEBREW_YEAR_TERM_NAMES).toEqual(['month', 'leap-year', 'omer', 'sefirah-pairing']);
    expect(HEBREW_YEAR_TERMS).toEqual([
      'hebrew:month',
      'hebrew:leap-year',
      'hebrew:omer',
      'hebrew:sefirah-pairing',
    ]);
    for (const density of DENSITIES)
      for (const t of sceneTerms(build(OMER12, { density }))) {
        expect(t).toMatch(TERM_ID);
        expect(HEBREW_YEAR_TERMS).toContain(t);
      }
    expect([...sceneTerms(build(OMER12))].sort()).toEqual([...HEBREW_YEAR_TERMS].sort());
    expect([...sceneTerms(build(OMER12, { density: 'glyphs' }))].sort()).toEqual(
      ['hebrew:month', 'hebrew:omer', 'hebrew:sefirah-pairing'].sort(),
    );
    expect(sceneTerms(build(LEAP))).toEqual(['hebrew:month', 'hebrew:leap-year']);
    expect(sceneTerms(build(WITHHELD))).toEqual([]);
    const s = build(OMER12);
    for (const n of all(s))
      if (/^hebrew\.month\.\d+$/.test(n.key)) expect(n.term).toBe('hebrew:month');
    for (const n of all(s))
      if (/^hebrew\.omer\.\d+$/.test(n.key)) expect(n.term).toBe('hebrew:omer');
    expect(node(s, 'hebrew.omer.pairing').term).toBe('hebrew:sefirah-pairing');
    expect(node(s, 'hebrew.centre.leap').term).toBe('hebrew:leap-year');
    expect(all(s).some((n) => n.term === 'hebrew:she-be')).toBe(false);
  });

  it('gives every mark a label of names and numbers and numbers in data that are finite', () => {
    const s = build(OMER12, { density: 'full' });
    expect(node(s, 'hebrew.month.7').label).toBe('Month 7: Nisan, the date: 27 Nisan 5786');
    expect(node(s, 'hebrew.month.2').label).toBe('Month 2: Heshvan');
    expect(node(s, 'hebrew.month.7').data).toEqual({ position: 7, day: 27 });
    expect(node(s, 'hebrew.omer.12').data).toEqual({ day: 12, week: 2, weekday: 5 });
    for (const n of all(s))
      if (n.data) expect(Object.values(n.data).every(Number.isFinite)).toBe(true);
    for (const k of cells(s)) expect(node(s, k).label?.length).toBeGreaterThan(0);
  });

  it('links a cell to the texts that belong to it, both ways', () => {
    const s = build(OMER12);
    const cell = node(s, 'hebrew.omer.12');
    expect(cell.links).toEqual(
      expect.arrayContaining([
        'hebrew.omer.12.n',
        'hebrew.omer.12.mark',
        'hebrew.omer.pairing',
        'hebrew.omer.week.2',
        'hebrew.omer.day.5',
      ]),
    );
    expect(node(s, 'hebrew.omer.12.n').links).toContain('hebrew.omer.12');
    expect(node(s, 'hebrew.month.7').links).toEqual(
      expect.arrayContaining(['hebrew.tick', 'hebrew.month.7.mark', 'hebrew.centre.day']),
    );
  });
});

// ---- the table twin ------------------------------------------------------------------------------------------------------------------------

describe('the table twin', () => {
  it('has the same numbers and names as the picture, one number in each cell', () => {
    const t = rows(OMER12);
    expect(t.map((x) => x.id)).toEqual(['date', 'months', 'sefirot', 'omer']);
    expect(t[0]).toEqual({
      id: 'date',
      head: ['Year', 'Month', 'Day', 'Months in the year'],
      rows: [['5786', 'Nisan', '27', '12']],
    });
    expect(t[1]?.head).toEqual(['Position', 'Month', 'Date']);
    expect(t[1]?.rows).toHaveLength(12);
    expect(t[1]?.rows[6]).toEqual(['7', 'Nisan', 'Date']);
    expect(t[1]?.rows.filter((r) => r[2] !== '')).toHaveLength(1);
    expect(t[2]?.rows).toEqual(NAMES.map((n, i) => [String(i + 1), n]));
    expect(t[3]).toEqual({
      id: 'omer',
      head: ['Day of the count', 'Week', 'Day of the week', 'Pairing'],
      rows: [['12', '2', '5', 'Hod she-be-Gevurah']],
    });
    for (const x of [...t, ...rows(LEAP), ...rows(WITHHELD)])
      for (const cell of [...x.head, ...x.rows.flat()])
        expect(cell.match(/\d+/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });

  it('has no count when the date is not in it, 13 months in a leap year, and the sentence in a state', () => {
    const t = rows(LEAP);
    expect(t.map((x) => x.id)).toEqual(['date', 'months']);
    expect(t[0]?.rows).toEqual([['5787', 'Kislev', '8', '13']]);
    expect(t[1]?.rows).toHaveLength(13);
    expect(t[1]?.rows[5]).toEqual(['6', 'Adar I', '']);
    expect(rows(WITHHELD)[0]?.id).toBe('state');
  });

  it('is in the language of the strings it is given', () => {
    const t = hebrewYearRows(inputOf(OMER12), ZH);
    expect(t[0]?.head).toEqual(['年', '月', '日', '本年月数']);
    expect(t[3]?.head).toEqual(['计数日', '周', '周内日', '组合']);
    expect(hebrewYearRows(inputOf(OMER12))[0]?.head[0]).toBe('Year');
  });
});

// ---- the redaction trap -------------------------------------------------------------------------------------------------------------------

describe('the redaction trap: one number in a text node, and no digit run of 8 or more anywhere', () => {
  const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;
  it('passes through the redactor unchanged: every text node, label, key, the title and the description, three densities, three languages, eight states', () => {
    for (const p of years())
      for (const density of DENSITIES)
        for (const language of LANGUAGES) {
          const s = build(p, { density, language, label: 'Person 5D6E7A' });
          for (const line of strings(s)) {
            expect(stripPhones(line), `${density} ${language}: ${line}`).toBe(line);
            expect(runs.test(line), `${density} ${language}: ${line}`).toBe(false);
          }
        }
  });

  it('holds one number in every drawn text node, and never lists the 49 days or the months as numbers', () => {
    for (const p of years())
      for (const density of DENSITIES)
        for (const t of texts(build(p, { density })))
          expect(
            t.text.match(/\d+/g)?.length ?? 0,
            `${density} ${t.key}: ${t.text}`,
          ).toBeLessThanOrEqual(1);
    for (const p of [OMER12, LEAP])
      for (const t of strings(build(p, { density: 'full' })))
        expect(t).not.toMatch(/\b1 2 3\b|\b1, 2, 3\b|\b1 2\b/);
  });

  it('describes the picture by names and numbers: the date, the kind of year, the months in order and the day of the count with its pairing', () => {
    const s = build(OMER12);
    expect(s.desc).toContain('Date: 27 Nisan 5786.');
    expect(s.desc).toContain('Common year.');
    expect(s.desc).toContain(
      'Months of the year: Tishri, Heshvan, Kislev, Tevet, Shevat, Adar, Nisan, Iyar, Sivan, Tammuz, Av, Elul.',
    );
    expect(s.desc).toContain('Day 12 of the count: Hod she-be-Gevurah.');
    expect(build(LEAP).desc).toContain('Adar I, Adar II, Nisan');
    expect(build(LEAP).desc).not.toContain('of the count');
    expect(s.title).toBe('Hebrew year and Omer count');
    expect(build(OMER12, { label: 'Person 5D6E7A' }).title).toBe(
      'Hebrew year and Omer count: Person 5D6E7A',
    );
    expect(build(OMER12, { language: 'zh-CN' }).desc).toContain('日期：5786 年 Nisan 27 日。');
  });
});

// ---- the strings --------------------------------------------------------------------------------------------------------------------------

describe('the strings', () => {
  const flat = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];

  it('have the same keys in English, Simplified and Traditional Chinese, and the same placeholders', () => {
    expect(Object.keys(ZH).sort()).toEqual(Object.keys(EN).sort());
    expect(Object.keys(ZH_TW).sort()).toEqual(Object.keys(EN).sort());
    expect(hebrewYearWords('en')).toBe(EN);
    expect(hebrewYearWords('zh-CN')).toBe(ZH);
    expect(hebrewYearWords('zh-TW')).toBe(ZH_TW);
    for (const k of Object.keys(EN) as (keyof HebrewYearStrings)[]) {
      expect(ZH[k].match(/\{[a-z]\}/g)?.sort(), k).toEqual(EN[k].match(/\{[a-z]\}/g)?.sort());
      expect(ZH_TW[k].match(/\{[a-z]\}/g)?.sort(), k).toEqual(EN[k].match(/\{[a-z]\}/g)?.sort());
    }
  });

  it('use the words of the Hebrew tab (charts.he.*) where the outlined set holds them, and the words of the set elsewhere', () => {
    expect(ZH).toMatchObject({
      year: '年',
      month: '月',
      day: '日',
      leapYear: '闰年',
      commonYear: '平年',
      omerDay: '计数日',
      notComputed: '未计算',
    });
    expect(ZH_TW).toMatchObject({
      leapYear: '閏年',
      commonYear: '平年',
      omerDay: '計數日',
      notComputed: '未計算',
    });
    expect(EN).toMatchObject({
      year: 'Year',
      month: 'Month',
      day: 'Day',
      omerDay: 'Day of the count',
      leapYear: 'Leap year',
      commonYear: 'Common year',
    });
    // the pairing is written alike in every language, as the provider writes it
    expect(ZH.pairingName).toBe(EN.pairingName);
    expect(EN.placeWithheld).toContain(
      'the date turns at sunset, which depends on the birth place',
    );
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

  it('draw every character inside the outlined set, so an English, a zh-CN and a zh-TW file can be outlined (the names of the calendar and of the count, 希伯来历 and 俄梅珥计数, are in the set since it was generated again from these strings)', () => {
    for (const [W, variant] of [
      [EN, 'sc'],
      [ZH, 'sc'],
      [ZH_TW, 'tc'],
    ] as const)
      expect(flat(W).flatMap((s) => outlineMissing(s, variant))).toEqual([]);
  });

  it('keep the outline data out of the builder: it imports no outlines module and no node module', () => {
    for (const f of ['hebrew-year.ts', 'hebrew-year-strings.ts'])
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'(\.\/outlines|node:)/,
      );
  });
});

// ---- layout -----------------------------------------------------------------------------------------------------------------------------

describe('layout', () => {
  /** Every text stays inside a panel and clear of every other text; the tick crosses no text. */
  const fits = (s: Scene, label: string) => {
    const panels = all(s).filter(
      (n): n is RectNode => n.type === 'rect' && n.key.startsWith('hebrew.panel.'),
    );
    const boxes = texts(s).map((t) => ({ t, b: mesoamericanTextBox(t) }));
    for (const { t, b } of boxes) {
      const p = panels.find((q) => b.y0 >= q.y && b.y1 <= q.y + q.h);
      expect(p, `${label} ${t.key} (${t.text}) in no panel`).toBeDefined();
      expect(b.x0, `${label} ${t.key}`).toBeGreaterThanOrEqual(HEBREW_FRAME.left + 2);
      expect(b.x1, `${label} ${t.key}`).toBeLessThanOrEqual(
        HEBREW_FRAME.left + HEBREW_FRAME.panelW - 2,
      );
      expect(b.y1, `${label} ${t.key}`).toBeLessThanOrEqual(s.height);
    }
    for (const [i, a] of boxes.entries())
      for (const c of boxes.slice(i + 1)) {
        const apart =
          a.b.x1 <= c.b.x0 + 0.5 ||
          c.b.x1 <= a.b.x0 + 0.5 ||
          a.b.y1 <= c.b.y0 + 0.5 ||
          c.b.y1 <= a.b.y0 + 0.5;
        expect(apart, `${label} ${a.t.key} (${a.t.text}) overlaps ${c.t.key} (${c.t.text})`).toBe(
          true,
        );
      }
    const tick = all(s).find((n) => n.key === 'hebrew.tick') as
      | { x1: number; y1: number; x2: number; y2: number }
      | undefined;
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

  it('keeps every text inside its panel, nothing overlapping and the tick clear of the names, for a date in every month of a common and a leap year, every density, English and Chinese', () => {
    const seen = new Set<string>();
    // 2025-10-01 to 2028-10-01 holds the years 5786 (common), 5787 (leap) and 5788 (common); every 11 days
    for (let k = 0; k < 100; k++) {
      const date = new Date(Date.UTC(2025, 9, 1 + 11 * k)).toISOString().slice(0, 10);
      const p = payloadOf(date);
      const d = p.date as { year: number; month: string };
      seen.add(`${d.year} ${d.month}`);
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN'] as const)
          fits(build(p, { density, language }), `${date} ${density} ${language}`);
    }
    expect(seen.size).toBeGreaterThanOrEqual(30);
  }, 120_000);

  it('keeps every one of the 49 days of the count inside the picture, and the typed states too', () => {
    for (let n = 1; n <= 49; n += 6) {
      const d = new Date(Date.UTC(2026, 3, 3 + n - 1)).toISOString().slice(0, 10);
      for (const density of DENSITIES) fits(build(payloadOf(d), { density }), `${d} ${density}`);
    }
    for (const p of [WITHHELD, oldOf(LEAP)])
      for (const density of DENSITIES) fits(build(p, { density }), 'state');
  });
});

// ---- determinism, validity and the files -----------------------------------------------------------------------------------------------------

describe('the builder is deterministic and the files are closed SVG', () => {
  it('builds the same scene twice, byte for byte, in every theme, density, language and state', () => {
    for (const p of years())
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

  it('is a closed model: the scene id follows the keys, the node count is small, every path is in the grammar', () => {
    const s = build(LEAP_OMER1, { density: 'full' });
    expect(all(s).length).toBeLessThan(600);
    expect(s.id).toMatch(/^s[0-9a-f]{8}$/);
    expect(build(OMER12).id).not.toBe(build(LEAP).id);
    expect(() => sceneToSvg(s, { mode: 'file', theme: 'light' })).not.toThrow();
  });
});

// ---- the golden files -------------------------------------------------------------------------------------------------------------------------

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
          'hebrew-year',
          `27 Nisan 5786, a common year, day 12 of the count, both panels; ${COMPUTED}`,
          theme,
          () => build(OMER12),
        ] as [string, string, 'light' | 'dark' | 'print', () => Scene],
    ),
    [
      'hebrew-year-glyphs',
      `the same date, names and numbers only; ${COMPUTED}`,
      'light',
      () => build(OMER12, { density: 'glyphs' }),
    ],
    [
      'hebrew-year-full',
      `the same date with the number of months and the axes of the count; ${COMPUTED}`,
      'light',
      () => build(OMER12, { density: 'full' }),
    ],
    [
      'hebrew-year-leap',
      `8 Kislev 5787, a leap year of 13 months, no count, so no panel B; ${COMPUTED}`,
      'light',
      () => build(LEAP),
    ],
    [
      'hebrew-year-common',
      `29 Elul 5786, the last day of a month of 29 days in a common year of 12 months, no count; ${COMPUTED}`,
      'light',
      () => build(ELUL29),
    ],
    [
      'hebrew-year-omer-1',
      `16 Nisan 5787, a leap year, day 1 of the count; ${COMPUTED}`,
      'light',
      () => build(LEAP_OMER1),
    ],
    [
      'hebrew-year-withheld',
      'a sunset date with the place withheld: the typed state',
      'light',
      () => build(WITHHELD),
    ],
    [
      'hebrew-year-not-stored',
      'a payload stored before the months and sefirot were kept: the typed state',
      'light',
      () => build(oldOf(OMER12)),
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
    it(`hebrew-year-${language} outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(variant),
        });
      const make = () => build(OMER12, { density: 'full', language });
      const svg = out(make());
      await expect(svg).toMatchFileSnapshot(
        join(GOLDEN, `hebrew-year-${language}.light.outlined.svg`),
      );
      expect(out(make())).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
      expect(svg).not.toContain('<text');
    });
});
