// The numerology pinnacles picture (MM.D slice N-1, docs/handoffs/mm-diagrams-status.md 3.5), pure scene tests. The registry row, the
// terms and the export strings are tested in `kinds-wave2.test.ts`. Vectors: the payloads of the repository's own numerology provider with the built-in pack. The numbers of
// 1993-01-29 and 1990-07-15 with `Tobias Lindqvist` are the MIT test vectors of the provider tests (`computed, not a published value`);
// 2000-01-01 (a challenge of 0) is worked by hand below. No vector here is a published value.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { EntityBirth } from '../domain/entity.js';
import { p2Findings } from '../guides/p2.js';
import {
  type NumerologyPayload,
  type NumerologyPinnacle,
  numerologyFacts,
} from '../providers/numerology.js';
import { oneDigit } from '../providers/numerology-kernel.js';
import { numerologyFiles } from '../providers/numerology-test-util.js';
import type { ProviderInput, ProviderOptions } from '../providers/types.js';
import { stripPhones } from '../redaction/index.js';
import { zonedTimestamp } from '../time.js';
import { mesoamericanTextBox } from './mesoamerican-birth.js';
import {
  buildNumerologyPinnaclesScene,
  NUMEROLOGY_FRAME,
  NUMEROLOGY_OPEN_YEARS,
  NUMEROLOGY_PINNACLES_MARKS,
  NUMEROLOGY_PINNACLES_STATE_MARK,
  NUMEROLOGY_PINNACLES_TERMS,
  type NumerologyPinnaclesInput,
  type NumerologyPinnaclesOptions,
  numerologyPinnaclesMarks,
  numerologyPinnaclesNavigate,
  numerologyPinnaclesOf,
  numerologyPinnaclesRows,
  numerologyPinnaclesScale,
} from './numerology-pinnacles.js';
import {
  NUMEROLOGY_PINNACLES_STRINGS_EN as EN,
  type NumerologyPinnaclesStrings,
  numerologyPinnaclesWords,
  NUMEROLOGY_PINNACLES_STRINGS_ZH_CN as ZH,
  NUMEROLOGY_PINNACLES_STRINGS_ZH_TW as ZH_TW,
} from './numerology-pinnacles-strings.js';
import { createOutliner, outlineMissing } from './outlines/index.js';
import {
  type Density,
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
const COMPUTED = 'computed, not a published value';
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];
const NEUTRAL = new Set(['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face']);

// ---- the payloads -----------------------------------------------------------------------------------------------------------------------

const PACK = numerologyFiles();
const opts = (extra: ProviderOptions = {}): ProviderOptions => ({
  chart_data: PACK,
  chart_pack: 'numerology-default@1.0.0',
  ...extra,
});
const birthOn = (date: string): EntityBirth => ({
  datetime: zonedTimestamp(`${date}T12:00:00`, 'UTC'),
  tz: 'UTC',
  time_known: 'date_only',
});
const person = (birth: EntityBirth | null, latin?: string): ProviderInput => ({
  occurred_at: '2026-11-26T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  entity_type: 'person',
  birth,
  gender: null,
  ...(latin !== undefined && { spelling: { latin } }),
});
const payloadOf = (date: string, latin?: string, extra: ProviderOptions = {}): NumerologyPayload =>
  structuredClone(numerologyFacts(person(birthOn(date), latin), opts(extra)));

const A = payloadOf('1993-01-29', 'Tobias Lindqvist'); // a 33 in the second band
const B = payloadOf('1990-07-15', 'Tobias Lindqvist'); // an 11 in the third band
const C = payloadOf('2000-01-01', 'Tobias Lindqvist'); // a challenge of 0
const SPELLING_ONLY: NumerologyPayload = structuredClone(
  numerologyFacts(person(null, 'Tobias Lindqvist'), opts()),
);

const build = (p: NumerologyPayload, o: NumerologyPinnaclesOptions = {}): Scene => {
  const s = buildNumerologyPinnaclesScene(p, o);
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
const textOf = (s: Scene, key: string): string => (node(s, key) as TextNode).text;
const frame = (s: Scene, key: string) => {
  const n = node(s, `${key}.frame`);
  if (n.type !== 'rect') throw new Error(`no frame ${key}`);
  return n;
};
const bands = (p: NumerologyPayload) => p.pinnacles as NumerologyPinnacle[];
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
const withBands = (p: NumerologyPayload, pinnacles: unknown): NumerologyPayload =>
  ({ ...p, pinnacles }) as NumerologyPayload;
const rows = (p: NumerologyPayload, S: NumerologyPinnaclesStrings = EN) =>
  numerologyPinnaclesRows(numerologyPinnaclesOf(p) as NumerologyPinnaclesInput, S);

// ---- the numbers of the vectors ----------------------------------------------------------------------------------------------------------

describe(`the vectors (${COMPUTED}; the provider's own, hand-worked in numerology.test.ts)`, () => {
  it('1993-01-29: life path 7 from 34, pinnacles 3, 33, 9, 5 with the ages 0 to 29, 30 to 38, 39 to 47, 48 on, challenges 1, 2, 1, 3', () => {
    expect(A.life_path).toEqual({ number: 7, compound: 34 });
    expect(A.pinnacles).toEqual([
      { number: 3, compound: 12, first_age: 0, last_age: 29 },
      { number: 33, compound: 33, first_age: 30, last_age: 38 },
      { number: 9, compound: 36, first_age: 39, last_age: 47 },
      { number: 5, compound: 23, first_age: 48, last_age: null },
    ]);
    expect(A.challenges).toEqual([1, 2, 1, 3]);
  });

  it('1990-07-15: life path 5 from 14, an 11 in the third band; 2000-01-01: the first challenge is 0', () => {
    expect(B.life_path).toEqual({ number: 5, compound: 14 });
    expect(bands(B).map((b) => b.number)).toEqual([4, 7, 11, 8]);
    expect(bands(B).map((b) => [b.first_age, b.last_age])).toEqual([
      [0, 31],
      [32, 40],
      [41, 49],
      [50, null],
    ]);
    expect(C.challenges).toEqual([0, 1, 1, 1]);
  });
});

// ---- the adapter and the name-derived numbers ---------------------------------------------------------------------------------------------------

describe('the adapter picks the date-derived numbers, field by field', () => {
  it('holds the life path, the pinnacles, the challenges and the conventions, and nothing else', () => {
    const i = numerologyPinnaclesOf(A, 'en');
    expect(i).toEqual({
      lifePath: { number: 7, compound: 34 },
      pinnacles: A.pinnacles,
      challenges: [1, 2, 1, 3],
      conventions: { school: 'Pythagorean', method: 'reduce-parts', masters: [11, 22, 33] },
    });
    expect(Object.keys(i ?? {})).toEqual(['lifePath', 'pinnacles', 'challenges', 'conventions']);
  });

  it('is null for a value that is not a numerology payload', () => {
    for (const bad of [
      null,
      undefined,
      {},
      { life_path: 1 },
      'x',
      { life_path: {}, pinnacles: {} },
    ])
      expect(numerologyPinnaclesOf(bad as never)).toBeNull();
    expect(buildNumerologyPinnaclesScene({} as never)).toBeNull();
  });

  it('picks the school name in the language of the picture, and the English one when the payload has no other', () => {
    expect(numerologyPinnaclesOf(A, 'zh-CN')?.conventions.school).toBe(
      A.labels.school['zh-CN'] ?? A.labels.school.en,
    );
    const zh = structuredClone(A);
    zh.labels.school = { en: 'Pythagorean', 'zh-CN': '毕达哥拉斯' };
    expect(numerologyPinnaclesOf(zh, 'zh-CN')?.conventions.school).toBe('毕达哥拉斯');
    expect(numerologyPinnaclesOf(zh, 'en')?.conventions.school).toBe('Pythagorean');
  });
});

describe('a name-derived number never reaches the picture or its table twin (SPEC 10.5, 12.15)', () => {
  /** Distinct four-digit canaries: no coordinate, age or pack number can be one of them. */
  const CANARY = [
    6173, 6197, 6221, 6247, 6271, 6299, 6311, 6329, 6343, 6361, 6379, 6397, 6421, 6449,
  ];
  const poisoned = (p: NumerologyPayload): NumerologyPayload => {
    const q = structuredClone(p) as NumerologyPayload;
    q.expression = { number: 6173, compound: 6197 };
    q.soul_urge = { number: 6221, compound: 6247 };
    q.personality = { number: 6271, compound: 6299 };
    q.maturity = { number: 6311, compound: 6329 };
    q.karmic_debt = [{ from: 'expression', number: 6343 }];
    q.karmic_lessons = [6361, 6379];
    q.bridges = [{ between: ['life_path', 'expression'], number: 6397 }];
    q.birthday = { number: 6421, compound: 6449 };
    return q;
  };
  const leaks = (haystack: string) => CANARY.filter((n) => haystack.includes(String(n)));

  it('the canaries are in the payload (the control) and in none of the three surfaces: the adapter, every string of the scene, every cell of the table', () => {
    const q = poisoned(A);
    expect(leaks(JSON.stringify(q)).length).toBe(CANARY.length);
    const i = numerologyPinnaclesOf(q, 'en');
    expect(leaks(JSON.stringify(i))).toEqual([]);
    for (const density of DENSITIES)
      for (const language of ['en', 'zh-CN', 'zh-TW'] as const) {
        const s = build(q, { density, language });
        expect(leaks(strings(s).join('\n')), `${density} ${language}`).toEqual([]);
        expect(leaks(JSON.stringify(s)), `${density} ${language}`).toEqual([]);
        expect(leaks(JSON.stringify(rows(q, numerologyPinnaclesWords(language))))).toEqual([]);
      }
  });

  it('the scene and the table of a payload with canaries are byte for byte those of the real payload, in every density and language', () => {
    for (const p of [A, B, C])
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN'] as const) {
          expect(JSON.stringify(build(poisoned(p), { density, language }))).toBe(
            JSON.stringify(build(p, { density, language })),
          );
          expect(JSON.stringify(rows(poisoned(p)))).toBe(JSON.stringify(rows(p)));
        }
  });

  it('a spelling alone (no date of birth) draws the typed state with no number at all, and the canaries of its name parts stay out', () => {
    const s = build(poisoned(SPELLING_ONLY));
    expect(leaks(strings(s).join('\n'))).toEqual([]);
    expect(texts(s).some((t) => /\d/.test(t.text))).toBe(false);
  });

  it('draws only numbers of the date parts: every numeric text is a number or an age of the input', () => {
    for (const p of [A, B, C])
      for (const density of DENSITIES) {
        const bs = bands(p);
        const allowed = new Set<string>([
          String((p.life_path as { number: number }).number),
          String((p.life_path as { compound: number }).compound),
          ...bs.flatMap((b) => [b.number, b.compound, b.first_age, b.last_age ?? 0].map(String)),
          ...(p.challenges as number[]).map(String),
          ...(density === 'full' ? p.options.master_list.map(String) : []),
        ]);
        for (const t of texts(build(p, { density })))
          if (/\d/.test(t.text))
            expect(allowed.has(t.text), `${density} ${t.key}: ${t.text}`).toBe(true);
      }
  });
});

// ---- the picture: marks, numbers and ages ---------------------------------------------------------------------------------------------------------

describe(`the picture of 1993-01-29 (${COMPUTED})`, () => {
  it('has the nine marks of the list, in reading order: the life path, the four bands, the four challenges', () => {
    for (const density of DENSITIES)
      expect(numerologyPinnaclesMarks(build(A, { density })).map((m) => m.key)).toEqual([
        ...NUMEROLOGY_PINNACLES_MARKS,
      ]);
  });

  it('draws every pinnacle with its compound and its first age, every age as a text of its own, and the four challenges', () => {
    const s = build(A);
    expect(textOf(s, 'numerology.life-path.n')).toBe('7');
    expect(textOf(s, 'numerology.life-path.compound.n')).toBe('34');
    bands(A).forEach((b, i) => {
      const key = `numerology.pinnacle.${i + 1}`;
      expect(textOf(s, `${key}.n`), key).toBe(String(b.number));
      expect(textOf(s, `${key}.compound.n`), key).toBe(String(b.compound));
      expect(textOf(s, `${key}.from`), key).toBe(String(b.first_age));
      if (b.last_age !== null) expect(textOf(s, `${key}.to`), key).toBe(String(b.last_age));
    });
    for (const [i, c] of (A.challenges as number[]).entries())
      expect(textOf(s, `numerology.challenge.${i + 1}.n`)).toBe(String(c));
    // The challenges carry no age: not in a text, a label or the table.
    for (const i of [1, 2, 3, 4]) {
      const own = all(s).filter((n) => n.key.startsWith(`numerology.challenge.${i}.`));
      expect(own.map((n) => n.key).sort()).toEqual(
        [
          `numerology.challenge.${i}.caption`,
          `numerology.challenge.${i}.frame`,
          `numerology.challenge.${i}.n`,
        ].sort(),
      );
      expect(node(s, `numerology.challenge.${i}`).label).toBe(
        `Challenge ${i}: ${(A.challenges as number[])[i - 1]}`,
      );
    }
    expect(rows(A).find((t) => t.id === 'challenges')?.head).toEqual(['Challenge']);
  });

  it('draws 0 as a challenge number (the date 2000-01-01)', () => {
    const s = build(C);
    expect(textOf(s, 'numerology.challenge.1.n')).toBe('0');
    expect(node(s, 'numerology.challenge.1').label).toBe('Challenge 1: 0');
  });

  it('puts the life path number and its compound at the left of the first band', () => {
    const s = build(A);
    const life = frame(s, 'numerology.life-path');
    const first = frame(s, 'numerology.pinnacle.1');
    expect(life.x).toBeLessThan(first.x);
    expect(life.x + life.w).toBeLessThanOrEqual(first.x);
    expect(life.y).toBe(first.y);
    expect(node(s, 'numerology.life-path').label).toBe('Life path 7, compound 34');
  });

  it('labels a band with its number, compound and ages, and an open band with its first age and the words', () => {
    const s = build(A);
    expect(node(s, 'numerology.pinnacle.1').label).toBe('Pinnacle 1: 3, compound 12, age 0 to 29');
    expect(node(s, 'numerology.pinnacle.4').label).toBe(
      'Pinnacle 4: 5, compound 23, from age 48, no end age',
    );
  });
});

describe('the ages on the axis (age to x), exactly', () => {
  // end = the last finite age + 1 = 48, and the open band adds the allowance of 14 years: 62 years over 444 units (164 to 608).
  it('puts age 0 at the left of the axis and every band from first_age to last_age + 1, touching its neighbour (1993-01-29)', () => {
    const sc = numerologyPinnaclesScale(bands(A));
    expect(sc.end).toBe(48 + NUMEROLOGY_OPEN_YEARS);
    expect(sc.x(0)).toBe(NUMEROLOGY_FRAME.axisX0);
    expect([sc.x(30), sc.x(39), sc.x(48)]).toEqual([378.84, 443.29, 507.74]);
    const s = build(A);
    const f = [1, 2, 3, 4].map((n) => frame(s, `numerology.pinnacle.${n}`));
    expect(f.map((r) => [r.x, r.w])).toEqual([
      [164, 214.84],
      [378.84, 64.45],
      [443.29, 64.45],
      [507.74, 100.26],
    ]);
    for (const r of f) {
      expect(r.y).toBe(56);
      expect(r.h).toBe(112);
    }
    for (let i = 0; i < 3; i++)
      expect(Math.abs((f[i]?.x ?? 0) + (f[i]?.w ?? 0) - (f[i + 1]?.x ?? 0))).toBeLessThanOrEqual(
        0.01,
      );
  });

  it('is the same rule for every date: x(first_age) and x(last_age + 1), exactly, over 500 dates', () => {
    for (let k = 0; k < 500; k++) {
      const date = new Date(Date.UTC(1900, 0, 1 + 71 * k)).toISOString().slice(0, 10);
      const p = payloadOf(date);
      const sc = numerologyPinnaclesScale(bands(p));
      const s = build(p);
      bands(p).forEach((b, i) => {
        const r = frame(s, `numerology.pinnacle.${i + 1}`);
        const x1 = b.last_age === null ? NUMEROLOGY_FRAME.axisX1 : sc.x(b.last_age + 1);
        expect(r.x, `${date} ${i}`).toBe(sc.x(b.first_age));
        expect(r.w, `${date} ${i}`).toBeCloseTo(x1 - sc.x(b.first_age), 1);
        expect(r.x + r.w, `${date} ${i}`).toBeLessThanOrEqual(NUMEROLOGY_FRAME.axisX1 + 0.01);
      });
    }
  });

  it('draws the open end: the last band runs to the right edge with a chevron and the words, and no text shows the allowance', () => {
    const s = build(A);
    const last = frame(s, 'numerology.pinnacle.4');
    expect(last.x + last.w).toBe(NUMEROLOGY_FRAME.axisX1);
    expect(node(s, 'numerology.pinnacle.4.open').type).toBe('path');
    expect(textOf(s, 'numerology.pinnacle.4.open.word')).toBe('no end age');
    expect(all(s).some((n) => n.key === 'numerology.pinnacle.4.to')).toBe(false);
    expect(all(s).some((n) => n.key === 'numerology.pinnacle.3.open')).toBe(false);
    // The end of the axis (62 years) is the picture's own allowance: it is in no text and in no label.
    expect(strings(s).some((x) => /\b62\b/.test(x))).toBe(false);
    // Without words (the density glyphs) the mark stays.
    const g = build(A, { density: 'glyphs' });
    expect(node(g, 'numerology.pinnacle.4.open').type).toBe('path');
    expect(all(g).some((n) => n.key === 'numerology.pinnacle.4.open.word')).toBe(false);
    expect(textOf(build(A, { language: 'zh-CN' }), 'numerology.pinnacle.4.open.word')).toBe(
      '无结束年龄',
    );
  });

  it('draws a jump in the ages as a gap, with the ages of the payload as they are (no age is made up)', () => {
    const p = withBands(A, [
      { number: 3, compound: 12, first_age: 0, last_age: 20 },
      { number: 7, compound: 7, first_age: 25, last_age: 30 },
      { number: 9, compound: 36, first_age: 40, last_age: 50 },
      { number: 5, compound: 23, first_age: 60, last_age: null },
    ]);
    const s = build(p);
    const sc = numerologyPinnaclesScale(bands(p));
    expect(sc.end).toBe(60 + NUMEROLOGY_OPEN_YEARS);
    const f = [1, 2, 3, 4].map((n) => frame(s, `numerology.pinnacle.${n}`));
    expect(f.map((r) => r.x)).toEqual([0, 25, 40, 60].map(sc.x));
    expect(f[0]?.w).toBeCloseTo(sc.x(21) - sc.x(0), 1);
    expect(f[1]?.w).toBeCloseTo(sc.x(31) - sc.x(25), 1);
    for (let i = 0; i < 3; i++)
      expect((f[i + 1]?.x ?? 0) - ((f[i]?.x ?? 0) + (f[i]?.w ?? 0))).toBeGreaterThan(10);
    const ages = texts(s)
      .filter((t) => /\.(from|to)$/.test(t.key) && t.key.startsWith('numerology.pinnacle.'))
      .map((t) => Number(t.text));
    expect(ages).toEqual([0, 20, 25, 30, 40, 50, 60]);
  });

  it('draws a last band that has an end age like the others: no chevron, the age at its end, the axis ending there', () => {
    const p = withBands(A, [
      ...bands(A).slice(0, 3),
      { number: 5, compound: 23, first_age: 48, last_age: 70 },
    ]);
    const s = build(p);
    const sc = numerologyPinnaclesScale(bands(p));
    expect(sc.end).toBe(71);
    expect(sc.x(71)).toBe(NUMEROLOGY_FRAME.axisX1);
    expect(textOf(s, 'numerology.pinnacle.4.to')).toBe('70');
    expect(all(s).some((n) => n.key === 'numerology.pinnacle.4.open')).toBe(false);
    const last = frame(s, 'numerology.pinnacle.4');
    expect(last.x + last.w).toBe(NUMEROLOGY_FRAME.axisX1);
  });

  it('refuses ages that are not whole years in order, an open band that is not the last, and numbers out of range', () => {
    const ok = bands(A);
    const bad: unknown[] = [
      [ok[0], ok[1], ok[2]],
      [ok[0], { ...ok[1], last_age: null }, ok[2], ok[3]],
      [{ ...ok[0], first_age: 1.5 }, ok[1], ok[2], ok[3]],
      [ok[0], { ...ok[1], first_age: 40, last_age: 30 }, ok[2], ok[3]],
      [ok[0], ok[1], { ...ok[2], first_age: 10 }, ok[3]],
      [ok[0], ok[1], { ...ok[2], number: 99_999 }, ok[3]],
      [ok[0], ok[1], { ...ok[2], compound: -1 }, ok[3]],
      [ok[0], ok[1], ok[2], { ...ok[3], last_age: undefined }],
    ];
    for (const b of bad) expect(buildNumerologyPinnaclesScene(withBands(A, b))).toBeNull();
    expect(buildNumerologyPinnaclesScene({ ...A, challenges: [1, 2, 3] })).toBeNull();
    expect(buildNumerologyPinnaclesScene({ ...A, challenges: [1, 2, 3, 12_345] })).toBeNull();
    expect(
      buildNumerologyPinnaclesScene({ ...A, life_path: { number: 1.5, compound: 3 } }),
    ).toBeNull();
  });
});

// ---- no emphasis, neutral tones -----------------------------------------------------------------------------------------------------------------

describe('no master number is drawn differently, and nothing is told by hue', () => {
  it('draws the 33 of 1993-01-29 and the 11 of 1990-07-15 with the frame, the stroke and the number of every other band', () => {
    for (const [p, at] of [
      [A, 2],
      [B, 3],
    ] as const) {
      const s = build(p);
      expect(bands(p)[at - 1]?.number).toBe(at === 2 ? 33 : 11);
      const props = (n: number) => {
        const f = frame(s, `numerology.pinnacle.${n}`);
        const t = node(s, `numerology.pinnacle.${n}.n`) as TextNode;
        const c = node(s, `numerology.pinnacle.${n}.compound.n`) as TextNode;
        return [
          f.tone,
          f.fill,
          f.width,
          f.y,
          f.h,
          f.role,
          t.size,
          t.weight,
          t.tone,
          t.role,
          c.size,
          c.tone,
        ];
      };
      for (const n of [1, 2, 3, 4]) expect(props(n), `band ${n}`).toEqual(props(1));
      const life = frame(s, 'numerology.life-path');
      const first = frame(s, 'numerology.pinnacle.1');
      expect([life.tone, life.fill, life.width, life.h]).toEqual([
        first.tone,
        first.fill,
        first.width,
        first.h,
      ]);
      for (const n of [1, 2, 3, 4]) {
        const ch = frame(s, `numerology.challenge.${n}`);
        expect([ch.tone, ch.fill, ch.width]).toEqual([first.tone, first.fill, first.width]);
      }
      // Nothing in the picture marks a master number: no text or label says so, and no key names one.
      for (const x of strings(s)) expect(x.toLowerCase()).not.toMatch(/master|emphasi/);
    }
  });

  it('uses neutral tones only (no hue, no new tone, layer, role or node type) in every density, theme and language', () => {
    for (const density of DENSITIES)
      for (const language of ['en', 'zh-CN'] as const) {
        const s = build(A, { density, language });
        expect(s.layers.map((l) => l.name)).toEqual(['background', 'grid', 'cycles']);
        for (const n of all(s)) {
          expect(['g', 'path', 'line', 'circle', 'rect', 'text']).toContain(n.type);
          if (n.type !== 'g') expect(NEUTRAL.has(n.tone), `${n.key} ${n.tone}`).toBe(true);
          if ('fill' in n && n.fill) expect(NEUTRAL.has(n.fill), `${n.key} fill`).toBe(true);
          if (n.type === 'text') expect(n.halo).toBeUndefined();
        }
      }
  });

  it('says no word of good or bad, strong or weak, or of what a number means (every drawn string, every label)', () => {
    for (const language of ['en', 'zh-CN'] as const)
      for (const x of strings(build(A, { density: 'full', language })))
        expect(p2Findings(x, language), `${language}: ${x}`).toEqual([]);
  });
});

// ---- the densities, the typed state, terms -------------------------------------------------------------------------------------------------------

describe('the three densities', () => {
  it('glyphs: numbers and marks only; labelled: and the words; full: and the school, the way the life path was made and the master numbers', () => {
    const g = build(A, { density: 'glyphs' });
    const l = build(A, { density: 'labelled' });
    const f = build(A, { density: 'full' });
    expect([g.density, l.density, f.density]).toEqual(DENSITIES);
    expect(build(A).density).toBe('labelled');
    expect(texts(g).every((t) => /^\d+$/.test(t.text))).toBe(true);
    expect(texts(l).map((t) => t.text)).toEqual(
      expect.arrayContaining(['Life path', 'Pinnacle', 'Challenges', 'compound', 'Age']),
    );
    expect(all(g).length).toBeLessThan(all(l).length);
    expect(all(l).length).toBeLessThan(all(f).length);
    expect(textOf(f, 'numerology.note.school.name')).toBe('Pythagorean');
    expect(textOf(f, 'numerology.note.method')).toBe('life path from the reduced parts');
    expect([1, 2, 3].map((k) => textOf(f, `numerology.note.masters.${k}`))).toEqual([
      '11',
      '22',
      '33',
    ]);
    expect(all(l).some((n) => n.key.startsWith('numerology.note'))).toBe(false);
    expect(f.height).toBeGreaterThan(l.height);
  });

  it('full with the second life path method and with no master number says so in words and numbers', () => {
    const p = payloadOf('1993-01-29', 'Tobias Lindqvist', {
      life_path_method: 'sum-digits',
      master_numbers: 'none',
    });
    const f = build(p, { density: 'full' });
    expect(textOf(f, 'numerology.note.method')).toBe('life path from all the digits');
    expect(textOf(f, 'numerology.note.masters.none')).toBe('none');
  });
});

describe('the typed state', () => {
  it('draws a frame with one sentence when there is no date of birth, and nothing else of the chart', () => {
    for (const density of DENSITIES) {
      const s = build(SPELLING_ONLY, { density });
      expect(numerologyPinnaclesMarks(s).map((m) => m.key)).toEqual([
        NUMEROLOGY_PINNACLES_STATE_MARK,
      ]);
      expect(textOf(s, 'numerology.state.text')).toBe('Add a date of birth');
      expect(s.desc).toContain('Add a date of birth.');
      expect(texts(s).some((t) => /\d/.test(t.text))).toBe(false);
    }
    expect(textOf(build(SPELLING_ONLY, { language: 'zh-CN' }), 'numerology.state.text')).toBe(
      '请添加出生日期',
    );
    expect(textOf(build(SPELLING_ONLY, { language: 'zh-TW' }), 'numerology.state.text')).toBe(
      '請新增出生日期',
    );
  });

  it('names another reason as not computed, and refuses a payload with only some of its date parts', () => {
    const other = {
      ...SPELLING_ONLY,
      life_path: { status: 'unavailable', reason: 'spelling_required' },
    } as NumerologyPayload;
    expect(textOf(build(other), 'numerology.state.text')).toBe('Not computed');
    expect(
      buildNumerologyPinnaclesScene({ ...A, challenges: SPELLING_ONLY.challenges }),
    ).toBeNull();
    expect(buildNumerologyPinnaclesScene({ ...A, life_path: SPELLING_ONLY.life_path })).toBeNull();
  });

  it('has a table of one row with the same sentence', () => {
    expect(rows(SPELLING_ONLY)).toEqual([
      { id: 'state', head: ['Not computed'], rows: [['Add a date of birth']] },
    ]);
  });
});

describe('marks, terms and the keyboard', () => {
  it('gives every mark a term of the list, a label of names and numbers, a frame rect and a box inside the scene', () => {
    const s = build(A, { density: 'full' });
    const TERMS: Record<string, string> = {
      'numerology.life-path': 'life-path',
      'numerology.pinnacle.1': 'pinnacle',
      'numerology.pinnacle.4': 'pinnacle',
      'numerology.challenge.1': 'challenge',
      'numerology.challenge.4': 'challenge',
    };
    for (const m of numerologyPinnaclesMarks(s)) {
      if (TERMS[m.key]) expect(m.term, m.key).toBe(`numerology:${TERMS[m.key]}`);
      expect(m.term, m.key).toMatch(/^numerology:/);
      expect(m.label.length).toBeGreaterThan(0);
      expect(node(s, `${m.key}.frame`).type).toBe('rect');
      expect(m.box.x).toBeGreaterThanOrEqual(0);
      expect(m.box.y).toBeGreaterThanOrEqual(0);
      expect(m.box.x + m.box.w).toBeLessThanOrEqual(s.width);
      expect(m.box.y + m.box.h).toBeLessThanOrEqual(s.height);
    }
  });

  it('keeps the term ids to the five of the list, valid ids, and carries all five at the density full and four below it', () => {
    const at = (density: Density) => new Set(sceneTerms(build(A, { density })));
    for (const density of DENSITIES)
      for (const t of at(density)) {
        expect(t).toMatch(TERM_ID);
        expect(NUMEROLOGY_PINNACLES_TERMS as readonly string[]).toContain(
          t.slice('numerology:'.length),
        );
      }
    expect([...at('full')].sort()).toEqual(
      NUMEROLOGY_PINNACLES_TERMS.map((n) => `numerology:${n}`).sort(),
    );
    expect(at('labelled').size).toBe(4);
    expect(at('labelled').has('numerology:master-number-set')).toBe(false);
    expect(NUMEROLOGY_PINNACLES_TERMS).toEqual([
      'life-path',
      'pinnacle',
      'challenge',
      'compound-number',
      'master-number-set',
    ]);
  });

  it('has mark keys and node keys that are all under numerology., unique and the same in every language', () => {
    const keys = (s: Scene) => all(s).map((n) => n.key);
    for (const density of DENSITIES) {
      const k = keys(build(A, { density }));
      expect(new Set(k).size).toBe(k.length);
      for (const x of k) expect(x.startsWith('numerology.'), x).toBe(true);
      expect(keys(build(A, { density, language: 'zh-CN' }))).toEqual(k);
    }
  });

  it('leads the arrow keys to the nearest cell: right along the row, down to the challenges, Home and End', () => {
    const marks = numerologyPinnaclesMarks(build(A));
    const go = numerologyPinnaclesNavigate(marks);
    expect(go('numerology.life-path', 'Right')).toBe('numerology.pinnacle.1');
    expect(go('numerology.pinnacle.1', 'Right')).toBe('numerology.pinnacle.2');
    expect(go('numerology.pinnacle.4', 'Left')).toBe('numerology.pinnacle.3');
    expect(go('numerology.pinnacle.4', 'Down')).toBe('numerology.challenge.4');
    expect(go('numerology.challenge.2', 'Up')).toBe('numerology.pinnacle.1');
    expect(go('numerology.pinnacle.2', 'Home')).toBe('numerology.life-path');
    expect(go('numerology.pinnacle.2', 'End')).toBe('numerology.challenge.4');
  });
});

// ---- the table twin ---------------------------------------------------------------------------------------------------------------------

describe('the table twin', () => {
  it('has the same numbers as the picture, mark by mark, one number in each cell', () => {
    const t = rows(A);
    expect(t.map((x) => x.id)).toEqual(['life-path', 'pinnacles', 'challenges']);
    expect(t[0]?.rows).toEqual([['7', '34']]);
    expect(t[1]?.head).toEqual(['Pinnacle', 'compound', 'From age', 'To age']);
    expect(t[1]?.rows).toEqual([
      ['3', '12', '0', '29'],
      ['33', '33', '30', '38'],
      ['9', '36', '39', '47'],
      ['5', '23', '48', 'none'],
    ]);
    expect(t[2]?.rows).toEqual([['1'], ['2'], ['1'], ['3']]);
    for (const x of t)
      for (const cell of [...x.head, ...x.rows.flat()])
        expect(cell.match(/\d+/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });
});

// ---- the redaction trap -----------------------------------------------------------------------------------------------------------------

describe('the redaction trap: one number in a text node, and no digit run of 8 or more anywhere', () => {
  const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;
  it('passes through the redactor unchanged: every text node, label, tooltip, the title and the description, three densities, three languages, four dates', () => {
    for (const p of [A, B, C, SPELLING_ONLY])
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN', 'zh-TW'] as const) {
          const s = build(p, { density, language, label: 'Person 5D6E7A' });
          for (const line of strings(s)) {
            expect(stripPhones(line), `${density} ${language}: ${line}`).toBe(line);
            expect(runs.test(line), `${density} ${language}: ${line}`).toBe(false);
          }
        }
  });

  it('holds one number in every drawn text node (a master list is one text for each number)', () => {
    for (const p of [A, B, C])
      for (const density of DENSITIES)
        for (const t of texts(build(p, { density })))
          expect(
            t.text.match(/\d+/g)?.length ?? 0,
            `${density} ${t.key}: ${t.text}`,
          ).toBeLessThanOrEqual(1);
  });

  it('describes the picture by names and numbers: the ages as words, the challenges as a comma list', () => {
    const s = build(A);
    expect(s.desc).toContain('Life path 7, compound 34.');
    expect(s.desc).toContain('Pinnacle 2: 33, compound 33, age 30 to 38');
    expect(s.desc).toContain('Pinnacle 4: 5, compound 23, from age 48, no end age.');
    expect(s.desc).toContain('Challenges 1, 2, 1, 3.');
    expect(s.title).toBe('Numerology pinnacles and challenges');
    expect(build(A, { label: 'Person 5D6E7A' }).title).toBe(
      'Numerology pinnacles and challenges: Person 5D6E7A',
    );
  });
});

// ---- the strings ------------------------------------------------------------------------------------------------------------------------

describe('the strings', () => {
  const flat = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];

  it('have the same keys in English, Simplified and Traditional Chinese, and the same placeholders', () => {
    expect(Object.keys(ZH).sort()).toEqual(Object.keys(EN).sort());
    expect(Object.keys(ZH_TW).sort()).toEqual(Object.keys(EN).sort());
    expect(numerologyPinnaclesWords('en')).toBe(EN);
    expect(numerologyPinnaclesWords('zh-CN')).toBe(ZH);
    expect(numerologyPinnaclesWords('zh-TW')).toBe(ZH_TW);
    for (const k of ['ageRange', 'ageFrom'] as const) {
      expect(ZH[k].match(/\{[ab]\}/g)?.sort(), k).toEqual(EN[k].match(/\{[ab]\}/g)?.sort());
      expect(ZH_TW[k].match(/\{[ab]\}/g)?.sort(), k).toEqual(EN[k].match(/\{[ab]\}/g)?.sort());
    }
  });

  it('use the words of the numerology tab and render, and the render’s Traditional wording where the converter differs', () => {
    expect(ZH).toMatchObject({
      lifePath: '生命路径数',
      pinnacle: '巅峰数',
      challenge: '挑战数',
      compound: '复合数',
      birthRequired: '请添加出生日期',
      notComputed: '未计算',
    });
    expect(ZH_TW).toMatchObject({
      lifePath: '生命路徑數',
      pinnacle: '巔峰數',
      challenge: '挑戰數',
      compound: '複合數',
      birthRequired: '請新增出生日期',
      notComputed: '未計算',
    });
    expect(EN).toMatchObject({
      lifePath: 'Life path',
      birthRequired: 'Add a date of birth',
      none: 'none',
    });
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
    for (const f of ['numerology-pinnacles.ts', 'numerology-pinnacles-strings.ts'])
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'(\.\/outlines|node:)/,
      );
  });
});

// ---- layout -----------------------------------------------------------------------------------------------------------------------------

describe('layout', () => {
  /** The texts of a cell stay inside its frame and clear of each other; the ages stay inside their band's span, and every text inside the scene. */
  const fits = (s: Scene, label: string) => {
    const marks = numerologyPinnaclesMarks(s);
    for (const t of texts(s)) {
      const b = mesoamericanTextBox(t);
      expect(b.x0, `${label} ${t.key}`).toBeGreaterThanOrEqual(NUMEROLOGY_FRAME.left + 2);
      expect(b.x1, `${label} ${t.key}`).toBeLessThanOrEqual(
        NUMEROLOGY_FRAME.left + NUMEROLOGY_FRAME.panelW - 2,
      );
      expect(b.y1, `${label} ${t.key}`).toBeLessThanOrEqual(s.height);
      const age = /^(numerology\.pinnacle\.\d)\.(from|to|open\.word)$/.exec(t.key);
      if (age) {
        const mark = marks.find((x) => x.key === age[1]);
        expect(b.x0, `${label} ${t.key}`).toBeGreaterThanOrEqual((mark?.box.x ?? 0) - 0.5);
        expect(b.x1, `${label} ${t.key}`).toBeLessThanOrEqual(
          (mark?.box.x ?? 0) + (mark?.box.w ?? 0) + 0.5,
        );
        continue;
      }
      const m = marks.find((x) => t.key.startsWith(`${x.key}.`));
      if (!m) continue;
      expect(b.x0, `${label} ${t.key}`).toBeGreaterThanOrEqual(m.box.x + 2);
      expect(b.x1, `${label} ${t.key}`).toBeLessThanOrEqual(m.box.x + m.box.w - 2);
      expect(b.y0, `${label} ${t.key}`).toBeGreaterThanOrEqual(m.box.y);
      expect(b.y1, `${label} ${t.key}`).toBeLessThanOrEqual(m.box.y + m.box.h);
    }
    // No two texts overlap, anywhere in the picture.
    const boxes = texts(s).map((t) => ({ t, b: mesoamericanTextBox(t) }));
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
  };
  /** Dates from 1900 on, 37 days apart, until every one-digit life path has come up three times, in both methods. */
  const sweep = (method: 'reduce-parts' | 'sum-digits') => {
    const seen = new Map<number, number>();
    const out: NumerologyPayload[] = [];
    for (let k = 0; k < 4000 && out.length < 40; k++) {
      const date = new Date(Date.UTC(1900, 0, 1 + 37 * k)).toISOString().slice(0, 10);
      const p = payloadOf(date, undefined, { life_path_method: method });
      const d = oneDigit((p.life_path as { number: number }).number);
      if ((seen.get(d) ?? 0) >= 4) continue;
      seen.set(d, (seen.get(d) ?? 0) + 1);
      out.push(p);
    }
    expect([...seen.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    return out;
  };

  it('keeps every text inside its cell, the ages inside their bands and nothing overlapping, for every life path from 1 to 9 in both methods, in every density, in English and Chinese', () => {
    for (const method of ['reduce-parts', 'sum-digits'] as const)
      for (const p of sweep(method))
        for (const density of DENSITIES)
          for (const language of ['en', 'zh-CN'] as const)
            fits(
              build(p, { density, language }),
              `${method} ${density} ${language} ${JSON.stringify(p.pinnacles)}`,
            );
  });

  it('keeps the typed state and a wide master list inside the picture', () => {
    fits(build(SPELLING_ONLY, { density: 'full' }), 'state');
    const wide = structuredClone(A);
    wide.options.master_list = [11, 22, 33, 44, 55, 66, 77, 88, 99];
    fits(build(wide, { density: 'full' }), 'wide');
  });
});

// ---- determinism, validity and the files -----------------------------------------------------------------------------------------------------

describe('the builder is deterministic and the files are closed SVG', () => {
  it('builds the same scene twice, byte for byte, in every theme, density, language and state', () => {
    for (const p of [A, B, C, SPELLING_ONLY])
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN'] as const) {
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

  it('passes the scene validator of the serializer, and a payload with an open band never puts null in the data of a node', () => {
    for (const density of DENSITIES)
      expect(() =>
        sceneToSvg(build(A, { density }), { mode: 'file', theme: 'light' }),
      ).not.toThrow();
    for (const n of all(build(A)))
      if (n.data) expect(Object.values(n.data).every(Number.isFinite)).toBe(true);
  });
});

// ---- the golden files -------------------------------------------------------------------------------------------------------------------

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
          'numerology-pinnacles',
          `1993-01-29 with a spelling, life path 7; ${COMPUTED}`,
          theme,
          () => build(A),
        ] as [string, string, 'light' | 'dark' | 'print', () => Scene],
    ),
    [
      'numerology-pinnacles-glyphs',
      `the same date, numbers only; ${COMPUTED}`,
      'light',
      () => build(A, { density: 'glyphs' }),
    ],
    [
      'numerology-pinnacles-full',
      `the same date with the school, the life path method and the master numbers; ${COMPUTED}`,
      'light',
      () => build(A, { density: 'full' }),
    ],
    [
      'numerology-pinnacles-second-date',
      `1990-07-15, life path 5 from 14, an 11 in the third band; ${COMPUTED}`,
      'light',
      () => build(B),
    ],
    [
      'numerology-pinnacles-challenge-zero',
      `2000-01-01, a challenge of 0; ${COMPUTED}`,
      'light',
      () => build(C),
    ],
    [
      'numerology-pinnacles-no-birth',
      'a spelling and no date of birth: the typed state',
      'light',
      () => build(SPELLING_ONLY),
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
    it(`numerology-pinnacles-${language} outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(variant),
        });
      const make = () => build(A, { density: 'full', language });
      const svg = out(make());
      await expect(svg).toMatchFileSnapshot(
        join(GOLDEN, `numerology-pinnacles-${language}.light.outlined.svg`),
      );
      expect(out(make())).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
      expect(svg).not.toContain('<text');
    });
});
