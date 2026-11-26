// MM.3c numerology vectors, pinned on the real path: the real built-in pack through the server's pack loader, through `chartsAsOf` and the
// API (the entity's `spellings` typed and PATCHed, the chart read back). No mock and no clock read: the chart reads a civil date and a
// spelling only. Labels in the test names (status 8): `published` is a worked example printed in a public-domain book (Balliett 1908);
// `MIT test vector` and `MIT documentation` are numbers in the test data and the methodology page of github.com/amercans/pythagorean-numerology
// (MIT licence, (c) 2026 Ahmet Mercan; values only, no code copied: status 14); every other value is
// `computed, not a published value`: hand-worked here with the steps written out in the comment of its row, and equal to the status
// file's independent run. The rows that the status file takes from GPL-licensed test data (its 8.3 c, d and h, 8.5 d and 8.6 a) are NOT
// run here (contract 5.9: they are captured once, not run in CI); the Chaldean rows are our own hand-worked names.
// The entity's `name` is never read: every subject here is named something that would give other numbers.
// The Pythagorean table is A to I = 1 to 9, J to R = 1 to 9, S to Z = 1 to 8 (Y is 7).
import type { EntityCharts, EntityView, NumerologyPayload } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { type ChartSubject, chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
let c: TestClient;
const TZ = 'UTC';
const WHEN = { at: noonOf('2026-11-26', TZ), tz: TZ };
const FOOTER = 'Computed by numerology v1. This is a calculation, not an interpretation.';

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { numerology: { enabled: true } }));
}, 60_000);
afterAll(() => s.close());

const born = (date: string) => ({
  datetime: `${date}T12:00:00+00:00`,
  tz: TZ,
  time_known: 'exact' as const,
});
/** A subject whose `name` is nowhere: only what a chart reads of an entity. */
const subject = (o: { date?: string; latin?: string } = {}): ChartSubject => ({
  birth: o.date ? born(o.date) : null,
  gender: null,
  type: 'person',
  property: null,
  spellings: o.latin ? { latin: o.latin } : null,
});
/** The chart with the options the person set and nothing else; the switch is on. */
const compute = async (e: ChartSubject, numerology: Record<string, unknown> = {}) => {
  const source: ChartSource = {
    tz: TZ,
    late_zi_next_day: false,
    ui_locale: 'en',
    charts: { numerology: { enabled: true, ...numerology } } as ChartSource['charts'],
  };
  const entry = (await chartsAsOf(s.ctx, source, e, WHEN, { force: true })).find(
    (x) => x.state.provider_id === 'numerology',
  );
  return {
    state: entry?.state,
    snapshot: entry?.snapshot,
    p: entry?.snapshot?.payload as unknown as NumerologyPayload,
  };
};
const n = (number: number, compound: number) => ({ number, compound });
const NO_BIRTH = { status: 'unavailable', reason: 'birth_required' };
const NO_SPELLING = { status: 'unavailable', reason: 'spelling_required' };
const NO_LETTERS = { status: 'unavailable', reason: 'no_letters' };

describe('the life path and the birthday (status 8.2; the civil date in the zone of the birth)', () => {
  type Row = [string, Record<string, unknown>, ReturnType<typeof n>, ReturnType<typeof n>, string];
  // [date, options, life path, birthday, label]
  const ROWS: Row[] = [
    // day 29: 2 + 9 = 11 (a master, stop); month 1; year 1993: 1 + 9 + 9 + 3 = 22 (a master, stop); the sum 11 + 1 + 22 = 34 holds two
    // masters; 3 + 4 = 7. The birthday is the day: compound 29, 2 + 9 = 11.
    [
      '1993-01-29',
      {},
      n(7, 34),
      n(11, 29),
      'MIT test vector (life path 7): two masters inside the sum',
    ],
    // all the digits: 1 + 9 + 9 + 3 + 0 + 1 + 2 + 9 = 34; 3 + 4 = 7 (the two methods agree here)
    [
      '1993-01-29',
      { life_path_method: 'sum-digits' },
      n(7, 34),
      n(11, 29),
      'computed, not a published value',
    ],
    // day 3; month 11 (a master); year 1988: 1 + 9 + 8 + 8 = 26, 2 + 6 = 8; 3 + 11 + 8 = 22, a master
    ['1988-11-03', {}, n(22, 22), n(3, 3), 'MIT test vector: a master is the whole sum'],
    // THE DIFFERENCE CASE, all the digits: 0 + 3 + 1 + 1 + 1 + 9 + 8 + 8 = 31; 3 + 1 = 4 (22 against 4)
    [
      '1988-11-03',
      { life_path_method: 'sum-digits' },
      n(4, 31),
      n(3, 3),
      'MIT documentation: the sum-all-digits difference case',
    ],
    // no masters: day 3; month 1 + 1 = 2; year 8: 3 + 2 + 8 = 13; 1 + 3 = 4 (the compound 13 is a karmic debt number)
    [
      '1988-11-03',
      { master_numbers: 'none' },
      n(4, 13),
      n(3, 3),
      'computed, not a published value',
    ],
    // day 11; month 11; year 2 + 0 + 0 + 9 = 11: 11 + 11 + 11 = 33, a master
    ['2009-11-11', {}, n(33, 33), n(11, 11), 'MIT test vector: three masters, the sum is 33'],
    // masters 11 and 22 only: 33 is not one, 3 + 3 = 6
    [
      '2009-11-11',
      { master_numbers: 'two' },
      n(6, 33),
      n(11, 11),
      'computed, not a published value',
    ],
    // all the digits 2 + 0 + 0 + 9 + 1 + 1 + 1 + 1 = 15; 1 + 5 = 6
    [
      '2009-11-11',
      { life_path_method: 'sum-digits' },
      n(6, 15),
      n(11, 11),
      'computed, not a published value',
    ],
    // day 1 + 5 = 6; month 7; year 1 + 9 + 9 + 0 = 19, 1 + 9 = 10, 1 + 0 = 1; 6 + 7 + 1 = 14; 1 + 4 = 5. Birthday: 15, 1 + 5 = 6
    ['1990-07-15', {}, n(5, 14), n(6, 15), 'MIT documentation and test vector'],
    // masters 11 and 22: day 1 + 7 = 8; month 1; year 1 + 8 + 7 + 2 = 18, 1 + 8 = 9; 8 + 1 + 9 = 18, 1 + 8 = 9. Birthday 17, 8.
    [
      '1872-01-17',
      { master_numbers: 'two' },
      n(9, 18),
      n(8, 17),
      'published: Balliett 1908, Henry Elder born 17 January 1872: birth number 18, 9',
    ],
  ];
  it.each(ROWS)('%s %j: life path %j, birthday %j (%s)', async (date, options, lp, bd) => {
    const { p } = await compute(subject({ date }), options);
    expect(p.life_path).toEqual(lp);
    expect(p.birthday).toEqual(bd);
  });

  it('computed, not a published value: the two life path methods differ only where a master survives, and never with the set `none`', async () => {
    const dates = ['1988-11-03', '1993-01-29', '2009-11-11', '1990-07-15', '1999-12-31'];
    const number = async (date: string, o: Record<string, unknown>) =>
      ((await compute(subject({ date }), o)).p.life_path as { number: number }).number;
    const differing: string[] = [];
    for (const date of dates) {
      const a = await number(date, {});
      const b = await number(date, { life_path_method: 'sum-digits' });
      if (a !== b) {
        differing.push(date);
        expect(
          [a, b].some((x) => [11, 22, 33].includes(x)),
          date,
        ).toBe(true);
      }
      expect(await number(date, { master_numbers: 'none' }), date).toBe(
        await number(date, { master_numbers: 'none', life_path_method: 'sum-digits' }),
      );
    }
    // 1999-12-31: day 3 + 1 = 4, month 1 + 2 = 3, year 1 + 9 + 9 + 9 = 28 -> 10 -> 1: 4 + 3 + 1 = 8; all the digits 35 -> 8: they agree
    expect(differing).toEqual(['1988-11-03', '2009-11-11']);
  });

  it('the supported dates run from 1582-10-15 to 9999-12-31, and both edges are computed', async () => {
    for (const date of ['1582-10-15', '9999-12-31']) {
      expect((await compute(subject({ date }))).state, date).toMatchObject({
        status: 'ok',
        code: null,
      });
    }
    // 1582-10-15: day 1 + 5 = 6; month 10: 1 + 0 = 1; year 1 + 5 + 8 + 2 = 16 -> 7; 6 + 1 + 7 = 14 -> 5
    expect((await compute(subject({ date: '1582-10-15' }))).p.life_path).toEqual(n(5, 14));
  });
});

describe('the date is the civil date in the zone of the birth, through the API (the trap of contract 5.4)', () => {
  // 2000-07-15 00:30 in Kiritimati (UTC+14) is 2000-07-14 10:30 UTC; 2000-07-15 23:30 in Pago Pago (UTC-11) is 2000-07-16 10:30 UTC.
  // Both were born on the 15th: the birthday is 15 (1 + 5 = 6); the life path is day 6 + month 7 + year 2 = 15 -> 6.
  it.each([
    ['one zone east of UTC', '2000-07-15T00:30:00+14:00', 'Pacific/Kiritimati'],
    ['one zone west of UTC', '2000-07-15T23:30:00-11:00', 'Pacific/Pago_Pago'],
  ])('%s: %s in %s reads the 15th, not the day of the instant in UTC', async (_, datetime, tz) => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Zone Subject',
        birth: { calendar: 'solar', datetime, tz, time_known: 'exact' },
      }),
      201,
    );
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${e.id}/charts`));
    const p = d.charts.find((x) => x.provider_id === 'numerology')?.payload as NumerologyPayload;
    expect(p.birthday).toEqual(n(6, 15));
    expect(p.life_path).toEqual(n(6, 15));
  });
});

describe('the name numbers (status 8.3)', () => {
  interface Want {
    expression: unknown;
    soul_urge: unknown;
    personality: unknown;
    lessons: number[];
  }
  // [spelling, options, want, label]
  const ROWS: [string, Record<string, unknown>, Want, string][] = [
    // T2 O6 B2 I9 A1 S1 = 21 / L3 I9 N5 D4 Q8 V4 I9 S1 T2 = 45: all letters 66, 6 + 6 = 12, 1 + 2 = 3. Vowels O6 I9 A1 I9 I9 = 34, 3 + 4 = 7.
    // The rest 66 - 34 = 32, 3 + 2 = 5. The values present are 1 2 3 4 5 6 8 9: the lesson is 7.
    [
      'Tobias Lindqvist',
      {},
      { expression: n(3, 66), soul_urge: n(7, 34), personality: n(5, 32), lessons: [7] },
      'MIT test vector',
    ],
    // T2 O6 B2 I9 A1 S1 = 21 / H8 A1 L3 E5 = 17: all 38, 3 + 8 = 11 (a master). Vowels O6 I9 A1 A1 E5 = 22 (a master). The rest 16, 1 + 6 = 7.
    // A master inside each of two sums. The values present are 1 2 3 5 6 8 9: the lessons are 4 and 7.
    [
      'Tobias Hale',
      {},
      { expression: n(11, 38), soul_urge: n(22, 22), personality: n(7, 16), lessons: [4, 7] },
      'MIT test vector',
    ],
    // B2 R9 Y7 A1 N5 = 24, 2 + 4 = 6. Y a consonant: vowels A1 = 1; the rest 23, 2 + 3 = 5. Present 1 2 5 7 9: the lessons are 3 4 6 8.
    [
      'Bryan',
      {},
      { expression: n(6, 24), soul_urge: n(1, 1), personality: n(5, 23), lessons: [3, 4, 6, 8] },
      'computed, not a published value',
    ],
    // Y a vowel: vowels Y7 + A1 = 8; the rest B2 R9 N5 = 16, 1 + 6 = 7. The whole name and the lessons do not move.
    [
      'Bryan',
      { y_rule: 'vowel' },
      { expression: n(6, 24), soul_urge: n(8, 8), personality: n(7, 16), lessons: [3, 4, 6, 8] },
      'computed, not a published value',
    ],
    // L3 Y7 N5 N5 = 20, 2 + 0 = 2. Y a consonant: the name has no vowel, so the soul urge is unavailable (never 0) and the rest is all 20.
    // Present 3 5 7: the lessons are 1 2 4 6 8 9.
    [
      'Lynn',
      {},
      {
        expression: n(2, 20),
        soul_urge: NO_LETTERS,
        personality: n(2, 20),
        lessons: [1, 2, 4, 6, 8, 9],
      },
      'computed, not a published value: a name with no vowel',
    ],
    // Y a vowel: vowels Y7 = 7; the rest L3 N5 N5 = 13, 1 + 3 = 4
    [
      'Lynn',
      { y_rule: 'vowel' },
      {
        expression: n(2, 20),
        soul_urge: n(7, 7),
        personality: n(4, 13),
        lessons: [1, 2, 4, 6, 8, 9],
      },
      'computed, not a published value',
    ],
    // Accents fold to the base letter: JOSE MULLER = J1 O6 S1 E5 = 13 / M4 U3 L3 L3 E5 R9 = 27: 40, 4 + 0 = 4. Vowels O6 E5 U3 E5 = 19, 1 + 9 = 10,
    // 1 + 0 = 1; the rest 40 - 19 = 21, 2 + 1 = 3. Present 1 3 4 5 6 9: the lessons are 2 7 8.
    [
      'José Müller',
      {},
      { expression: n(4, 40), soul_urge: n(1, 19), personality: n(3, 21), lessons: [2, 7, 8] },
      'computed, not a published value: accents are folded',
    ],
    // ZOE NINO = Z8 O6 E5 = 19 / N5 I9 N5 O6 = 25: 44, 4 + 4 = 8 (44 is not a master). Vowels O6 E5 I9 O6 = 26, 2 + 6 = 8; the rest Z8 N5 N5 = 18, 1 + 8 = 9.
    // Present 5 6 8 9: the lessons are 1 2 3 4 7.
    [
      'Zoë Niño',
      {},
      {
        expression: n(8, 44),
        soul_urge: n(8, 26),
        personality: n(9, 18),
        lessons: [1, 2, 3, 4, 7],
      },
      'computed, not a published value: accents; 44 is not a master',
    ],
    // Spaces, hyphens, apostrophes and full stops are ignored: ANN-MARIE O'BRIEN is the letters A N N M A R I E O B R I E N = A1 N5 N5 M4 A1 R9 I9 E5
    // O6 B2 R9 I9 E5 N5 = 75, 7 + 5 = 12, 1 + 2 = 3. Vowels A1 A1 I9 E5 O6 I9 E5 = 36, 3 + 6 = 9; the rest 39, 3 + 9 = 12, 1 + 2 = 3. Present
    // 1 2 4 5 6 9: the lessons are 3 7 8.
    [
      "Ann-Marie O'Brien",
      {},
      { expression: n(3, 75), soul_urge: n(9, 36), personality: n(3, 39), lessons: [3, 7, 8] },
      'computed, not a published value: punctuation is ignored (ASCII apostrophe)',
    ],
    [
      'Ann-Marie O’Brien.',
      {},
      { expression: n(3, 75), soul_urge: n(9, 36), personality: n(3, 39), lessons: [3, 7, 8] },
      'computed, not a published value: punctuation is ignored (U+2019 and a full stop)',
    ],
  ];
  it.each(ROWS)('%s %j (%s)', async (latin, options, want) => {
    const { p } = await compute(subject({ latin }), options);
    expect(p.expression).toEqual(want.expression);
    expect(p.soul_urge).toEqual(want.soul_urge);
    expect(p.personality).toEqual(want.personality);
    expect(p.karmic_lessons).toEqual(want.lessons);
  });
});

describe('published sums (Balliett 1908, The Philosophy of Numbers, public domain: the sum of the letters of a word, then reduced)', () => {
  // The book reduces each word; the expression here adds all the letters of the spelling, so each word is typed alone.
  // Henry H8 E5 N5 R9 Y7 = 34 -> 7; Elder E5 L3 D4 E5 R9 = 26 -> 8; Mary M4 A1 R9 Y7 = 21 -> 3; Patterson P7 A1 T2 T2 E5 R9 S1 O6 N5 = 38 -> 11 (a
  // master); CANARY C3 A1 N5 A1 R9 Y7 = 26 -> 8; CREAM C3 R9 E5 A1 M4 = 22 (a master); WHITE W5 H8 I9 T2 E5 = 29 -> 11; RED R9 E5 D4 = 18 -> 9.
  it.each([
    ['Henry', 34, 7],
    ['Elder', 26, 8],
    ['Mary', 21, 3],
    ['Patterson', 38, 11],
    ['CANARY', 26, 8],
    ['CREAM', 22, 22],
    ['WHITE', 29, 11],
    ['RED', 18, 9],
  ])('published: %s adds to %i and reads %i', async (word, compound, number) => {
    expect((await compute(subject({ latin: word }))).p.expression).toEqual(n(number, compound));
  });
});

describe('the Chaldean school (our own hand-worked names; the table has no 9: A1 B2 C3 D4 E5 F8 G3 H5 I1 J1 K2 L3 M4 N5 O7 P8 Q1 R2 S3 T4 U6 V6 W6 X5 Y1 Z7)', () => {
  it('computed, not a published value: Zed is Z7 E5 D4 = 16, 7; the soul urge is E5; the rest Z7 + D4 = 11 reads 2 with no masters, the compound shown beside it', async () => {
    const { p } = await compute(subject({ latin: 'Zed' }), { school: 'chaldean' });
    expect(p.options).toMatchObject({
      school: 'chaldean',
      master_numbers: 'none',
      master_list: [],
    });
    expect(p.expression).toEqual(n(7, 16));
    expect(p.soul_urge).toEqual(n(5, 5));
    expect(p.personality).toEqual(n(2, 11)); // 1 + 1 = 2: the compound 11 is shown beside it
    // the values 7, 5 and 4 are present; the range of the table is 1 to 8
    expect(p.karmic_lessons).toEqual([1, 2, 3, 6, 8]);
    expect(p.labels.school.en).toBe('Chaldean');
  });

  it('a value the person set beats the school: the set `three` keeps the 11 (computed, not a published value)', async () => {
    const { p } = await compute(subject({ latin: 'Zed' }), {
      school: 'chaldean',
      master_numbers: 'three',
    });
    expect(p.options).toMatchObject({ master_numbers: 'three', master_list: [11, 22, 33] });
    expect(p.personality).toEqual(n(11, 11));
    expect(p.expression).toEqual(n(7, 16));
  });
});

describe('karmic debt (status 8.4; the scope is the compound; listed only when every number the pack checks is there)', () => {
  it('MIT documentation: the life path of 1990-07-15 has the compound 14 (6 + 7 + 1 = 14); the name has none (66, 15 and the birthday 15 are not debts)', async () => {
    const { p } = await compute(subject({ date: '1990-07-15', latin: 'Tobias Lindqvist' }));
    expect(p.karmic_debt).toEqual([{ from: 'life_path', number: 14 }]);
  });

  it('MIT documentation: Katja Falk is K2 A1 T2 J1 A1 = 7 and F6 A1 L3 K2 = 12, so 19; the compound 19 is a debt (the life path 34 and the day 29 are not)', async () => {
    const { p } = await compute(subject({ date: '1993-01-29', latin: 'Katja Falk' }));
    expect(p.expression).toEqual(n(1, 19));
    expect(p.karmic_debt).toEqual([{ from: 'expression', number: 19 }]);
  });

  it('MIT documentation: Henrik Bauer is H8 E5 N5 R9 I9 K2 = 38 and B2 A1 U3 E5 R9 = 20, so 58, then 13, then 4: with the scope `compound` the 13 on the way is not listed', async () => {
    const { p } = await compute(subject({ date: '1993-01-29', latin: 'Henrik Bauer' }));
    expect(p.expression).toEqual(n(4, 58));
    expect(p.options.debt_scope).toBe('compound');
    expect(p.karmic_debt).toEqual([]);
  });

  it('computed, not a published value: with no masters the life path of 1988-11-03 is 13 (3 + 2 + 8), and both debts are listed in the order of the pack', async () => {
    const { p } = await compute(subject({ date: '1988-11-03', latin: 'Katja Falk' }), {
      master_numbers: 'none',
    });
    expect(p.karmic_debt).toEqual([
      { from: 'life_path', number: 13 },
      { from: 'expression', number: 19 },
    ]);
  });

  it('a number that cannot be computed is not "no debt": the list is unavailable, with the reason of the first number missing', async () => {
    expect((await compute(subject({ date: '1990-07-15' }))).p.karmic_debt).toEqual(NO_SPELLING);
    expect((await compute(subject({ latin: 'Tobias Lindqvist' }))).p.karmic_debt).toEqual(NO_BIRTH);
  });
});

describe('pinnacles, challenges and bridges (status 8.5; one lineage: no independent second source)', () => {
  const rows = (p: NumerologyPayload) =>
    (
      p.pinnacles as {
        number: number;
        compound: number;
        first_age: number;
        last_age: number | null;
      }[]
    ).map((x) => [x.number, x.compound, x.first_age, x.last_age]);
  it('computed, not a published value: 1993-01-29 holds masters inside the sums: month 1, day 29 -> 11, year 1993 -> 22; the life path is 7', async () => {
    // P1 = 1 + 11 = 12 -> 3; P2 = 11 + 22 = 33 (a master); P3 = 3 + 33 = 36 -> 9; P4 = 1 + 22 = 23 -> 5. L = 7: ages 0 to 29, 30 to 38, 39 to 47, 48 on.
    const { p } = await compute(subject({ date: '1993-01-29' }));
    expect(rows(p)).toEqual([
      [3, 12, 0, 29],
      [33, 33, 30, 38],
      [9, 36, 39, 47],
      [5, 23, 48, null],
    ]);
  });

  it('computed, not a published value: with the masters 11 and 22 the 33 is reduced: 3 + 3 = 6, then P3 = 3 + 6 = 9', async () => {
    const { p } = await compute(subject({ date: '1993-01-29' }), { master_numbers: 'two' });
    expect(rows(p).map((r) => r[0])).toEqual([3, 6, 9, 5]);
  });

  it('computed, not a published value: 1990-07-15, the life path 5: P1 = 7 + 6 = 13 -> 4; P2 = 6 + 1 = 7; P3 = 4 + 7 = 11 (a master); P4 = 7 + 1 = 8; ages 0 to 31, 32 to 40, 41 to 49, 50 on', async () => {
    const { p } = await compute(subject({ date: '1990-07-15' }));
    expect(rows(p)).toEqual([
      [4, 13, 0, 31],
      [7, 7, 32, 40],
      [11, 11, 41, 49],
      [8, 8, 50, null],
    ]);
  });

  it('computed, not a published value: the challenges take each part to one digit (a master reduced) and differences', async () => {
    // 1993-01-29: m 1; d 29 -> 11 -> 2; y 1993 -> 22 -> 4. C1 = |1 - 2| = 1; C2 = |2 - 4| = 2; C3 = |1 - 2| = 1; C4 = |1 - 4| = 3.
    expect((await compute(subject({ date: '1993-01-29' }))).p.challenges).toEqual([1, 2, 1, 3]);
    // 2000-01-01: m 1; d 1; y 2. C1 = 0; C2 = 1; C3 = 1; C4 = 1: a zero stays 0.
    expect((await compute(subject({ date: '2000-01-01' }))).p.challenges).toEqual([0, 1, 1, 1]);
    // 1990-07-15: m 7; d 15 -> 6; y 1990 -> 19 -> 10 -> 1. C1 = 1; C2 = 5; C3 = 4; C4 = 6.
    expect((await compute(subject({ date: '1990-07-15' }))).p.challenges).toEqual([1, 5, 4, 6]);
  });

  it('computed, not a published value: the bridges of 1990-07-15 and Tobias Lindqvist are |5 - 3| = 2 and |7 - 5| = 2', async () => {
    const { p } = await compute(subject({ date: '1990-07-15', latin: 'Tobias Lindqvist' }));
    expect(p.maturity).toEqual(n(8, 8)); // 5 + 3 = 8
    expect(p.bridges).toEqual([
      { between: ['life_path', 'expression'], number: 2 },
      { between: ['soul_urge', 'personality'], number: 2 },
    ]);
  });

  it('computed, not a published value: a master is a digit sum first: 1993-01-29 with Tobias Hale: life path 7 and expression 11 give the maturity 7 + 11 = 18 -> 9, the bridge |7 - 2| = 5', async () => {
    const { p } = await compute(subject({ date: '1993-01-29', latin: 'Tobias Hale' }));
    expect(p.maturity).toEqual(n(9, 18));
    expect(p.bridges).toEqual([
      { between: ['life_path', 'expression'], number: 5 }, // 11 is read as 1 + 1 = 2
      { between: ['soul_urge', 'personality'], number: 3 }, // |4 - 7| (22 is 2 + 2 = 4)
    ]);
  });
});

describe('through the API: the entity carries the spelling, a PATCH of it changes the chart, and the name is never read', () => {
  let id = '';
  const read = async () =>
    (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=2026-11-26`))).charts.find(
      (x) => x.provider_id === 'numerology',
    );
  const payload = (x: Awaited<ReturnType<typeof read>>) =>
    x?.payload as unknown as NumerologyPayload;

  beforeAll(async () => {
    // the name would give other numbers: it is "Zed Quill", the spelling "Tobias Lindqvist"
    id = (
      await c.ok<EntityView>(
        c.post('/api/entities', {
          type: 'person',
          name: 'Zed Quill',
          birth: {
            calendar: 'solar',
            datetime: '1990-07-15T12:00:00+00:00',
            tz: 'UTC',
            time_known: 'exact',
          },
          spellings: { latin: 'Tobias Lindqvist' },
        }),
        201,
      )
    ).id;
  });

  it('computed, not a published value: the typed spelling gives the numbers of its letters, and the footer ends the text', async () => {
    const x = await read();
    expect(x).toMatchObject({ status: 'ok', code: null, reason: null, provider_version: '1' });
    expect(payload(x)).toMatchObject({
      life_path: n(5, 14),
      expression: n(3, 66),
      soul_urge: n(7, 34),
      personality: n(5, 32),
    });
    expect(x?.rendered_text?.en?.endsWith(FOOTER)).toBe(true);
  });

  it('the payload keys are the SPEC 12.15 keys in order, the options and the pack are resolved, and the render is the same in every language', async () => {
    const p = payload(await read());
    expect(Object.keys(p)).toEqual([
      'life_path',
      'birthday',
      'expression',
      'soul_urge',
      'personality',
      'maturity',
      'karmic_debt',
      'karmic_lessons',
      'pinnacles',
      'challenges',
      'bridges',
      'library',
      'options',
      'pack',
      'labels',
    ]);
    expect(p.options).toEqual({
      school: 'pythagorean',
      master_numbers: 'three',
      master_list: [11, 22, 33],
      y_rule: 'consonant',
      life_path_method: 'reduce-parts',
      debt_scope: 'compound',
      cycle_masters: 'none',
      cycle_master_list: [],
      bridges: 'lp-ex-su-pe',
    });
    expect(p.pack).toMatchObject({ pack: 'numerology-default@1.0.0', school: 'pythagorean' });
    expect(p.pack.hash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('the name is never read: the same entity with no spelling has no name numbers, whatever its name spells', async () => {
    const named = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Tobias Lindqvist',
        birth: {
          calendar: 'solar',
          datetime: '1990-07-15T12:00:00+00:00',
          tz: 'UTC',
          time_known: 'exact',
        },
      }),
      201,
    );
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${named.id}/charts?as_of=2026-11-26`));
    const p = d.charts.find((x) => x.provider_id === 'numerology')
      ?.payload as unknown as NumerologyPayload;
    expect(p.expression).toEqual(NO_SPELLING);
    expect(p.soul_urge).toEqual(NO_SPELLING);
    expect(p.personality).toEqual(NO_SPELLING);
    expect(p.maturity).toEqual(NO_SPELLING);
    expect(p.karmic_lessons).toEqual(NO_SPELLING);
    expect(p.life_path).toEqual(n(5, 14)); // the date parts are there
  });

  it('a PATCH of the spelling changes the chart and its hash; a PATCH of the name changes neither; null clears the name numbers', async () => {
    const before = await read();
    await c.ok(c.patch(`/api/entities/${id}`, { name: 'Another Name Entirely' }));
    const renamed = await read();
    expect(renamed?.input_hash).toBe(before?.input_hash);
    expect(renamed?.payload).toEqual(before?.payload);

    await c.ok(c.patch(`/api/entities/${id}`, { spellings: { latin: 'Tobias Hale' } }));
    const hale = await read();
    expect(hale?.input_hash).not.toBe(before?.input_hash);
    // 5 + 11 = 16 -> 7: the compound 16 is shown beside the maturity 7
    expect(payload(hale)).toMatchObject({
      expression: n(11, 38),
      soul_urge: n(22, 22),
      personality: n(7, 16),
      maturity: n(7, 16),
    });

    // the same spelling typed again is the same chart (a hash of the spelling, equal for equal text)
    await c.ok(c.patch(`/api/entities/${id}`, { spellings: { latin: 'Tobias Lindqvist' } }));
    const again = await read();
    expect(again?.input_hash).toBe(before?.input_hash);
    expect(again?.payload).toEqual(before?.payload);

    await c.ok(c.patch(`/api/entities/${id}`, { spellings: null }));
    const none = payload(await read());
    expect(none.expression).toEqual(NO_SPELLING);
    expect(none.life_path).toEqual(n(5, 14));
  });

  it('a Hebrew spelling beside the Latin one changes nothing here (this chart reads the Latin one only)', async () => {
    await c.ok(c.patch(`/api/entities/${id}`, { spellings: { latin: 'Tobias Lindqvist' } }));
    const a = await read();
    await c.ok(
      c.patch(`/api/entities/${id}`, { spellings: { latin: 'Tobias Lindqvist', hebrew: 'שלום' } }),
    );
    const b = await read();
    expect(b?.input_hash).toBe(a?.input_hash);
    expect(b?.payload).toEqual(a?.payload);
  });

  it('is deterministic: the same inputs give the same payload, text and hash, and the cache key holds no letter of the spelling', async () => {
    const e = subject({ date: '1990-07-15', latin: 'Tobias Lindqvist' });
    const one = await compute(e);
    const two = await compute(e);
    expect(two.snapshot?.payload).toEqual(one.snapshot?.payload);
    expect(two.snapshot?.rendered_text).toEqual(one.snapshot?.rendered_text);
    expect(two.snapshot?.input_hash).toBe(one.snapshot?.input_hash);
    expect(one.snapshot?.input_hash).toMatch(/^sha256:[0-9a-f]{64}$/);
    // another spelling is another chart; another case of the same spelling is another text, so another hash
    expect(
      (await compute(subject({ date: '1990-07-15', latin: 'Tobias Hale' }))).snapshot?.input_hash,
    ).not.toBe(one.snapshot?.input_hash);
  });
});
