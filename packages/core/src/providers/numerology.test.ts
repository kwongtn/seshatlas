// The numerology provider (SPEC §12.15, MM.3c): the payload of a birth and a spelling, the parts that are unavailable without one of
// them, the typed states, the options and the school, the cache key (a hash of the spelling, never its text), the render in three
// languages, determinism, and a source scan. Labels in the test names: `published` is a worked example printed in Balliett 1908 (public
// domain); `MIT test vector` is a value in the tests of amercans/pythagorean-numerology (MIT, values only); `computed, not a published
// value` is any other vector, worked by hand in the comments.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../domain/common.js';
import type { EntityBirth } from '../domain/entity.js';
import { stripPhones } from '../redaction/patterns.js';
import { zonedTimestamp } from '../time.js';
import { ChartError } from './chart.js';
import {
  NUMEROLOGY,
  type NumerologyOptions,
  type NumerologyPayload,
  numerologyData,
  numerologyFacts,
  numerologyKeyParts,
  resolveNumerologyOptions,
} from './numerology.js';
import {
  NUMEROLOGY_VARIABLE_KEYS,
  numerologyVariables,
  renderNumerologyBody,
} from './numerology-render.js';
import { numerologyFiles } from './numerology-test-util.js';
import { type ProviderInput, providerFooter } from './types.js';

const PACK = numerologyFiles();
/** The `tables` of a data file of a pack that was cloned for a test. */
const tablesOf = (f: Record<string, Record<string, unknown>>, name: string) => {
  const t = f[`${name}.yaml`]?.tables;
  if (!t) throw new Error(`no ${name}`);
  return t as Record<string, Record<string, unknown>>;
};
const opts = (extra: NumerologyOptions = {}): NumerologyOptions => ({
  chart_data: PACK,
  chart_pack: 'numerology-default@1.0.0',
  ...extra,
});
const birthOn = (
  date: string,
  tz = 'UTC',
  time_known: EntityBirth['time_known'] = 'date_only',
): EntityBirth => ({
  datetime: zonedTimestamp(`${date}T12:00:00`, tz),
  tz,
  time_known,
});
const person = (birth: EntityBirth | null, latin?: string): ProviderInput => ({
  occurred_at: '2026-11-26T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  entity_type: 'person',
  birth,
  gender: null,
  ...(latin !== undefined && { spelling: { latin } }),
});
const failure = (fn: () => unknown): ChartError => {
  try {
    fn();
  } catch (e) {
    if (e instanceof ChartError) return e;
    throw e;
  }
  throw new Error('did not throw');
};
const facts = (b: EntityBirth | null, latin?: string, o: NumerologyOptions = {}) =>
  numerologyFacts(person(b, latin), opts(o));

describe('a birth and a spelling', () => {
  it('1993-01-29 and Tobias Lindqvist: every number with its compound, hand-worked [the numbers are MIT test vectors, not published values; the rest is computed, not a published value]', () => {
    const p = facts(birthOn('1993-01-29'), 'Tobias Lindqvist');
    // life path: day 29 = 11 (a master), month 1, year 1993 = 22 (a master); 11 + 1 + 22 = 34, 3 + 4 = 7
    expect(p.life_path).toEqual({ number: 7, compound: 34 });
    // birthday: the day 29, 2 + 9 = 11
    expect(p.birthday).toEqual({ number: 11, compound: 29 });
    // expression 66 = 3, soul urge 34 = 7, personality 32 = 5 (the values are added in the kernel test)
    expect(p.expression).toEqual({ number: 3, compound: 66 });
    expect(p.soul_urge).toEqual({ number: 7, compound: 34 });
    expect(p.personality).toEqual({ number: 5, compound: 32 });
    // maturity: the life path 7 plus the expression 3 = 10, 1 + 0 = 1
    expect(p.maturity).toEqual({ number: 1, compound: 10 });
    // debt: the compounds 34, 29 and 66 are none of 13, 14, 16, 19
    expect(p.karmic_debt).toEqual([]);
    expect(p.karmic_lessons).toEqual([7]);
    expect(p.pinnacles).toEqual([
      { number: 3, compound: 12, first_age: 0, last_age: 29 },
      { number: 33, compound: 33, first_age: 30, last_age: 38 },
      { number: 9, compound: 36, first_age: 39, last_age: 47 },
      { number: 5, compound: 23, first_age: 48, last_age: null },
    ]);
    expect(p.challenges).toEqual([1, 2, 1, 3]);
    // bridges: life path 7 and expression 3, |7 - 3| = 4; soul urge 7 and personality 5, |7 - 5| = 2
    expect(p.bridges).toEqual([
      { between: ['life_path', 'expression'], number: 4 },
      { between: ['soul_urge', 'personality'], number: 2 },
    ]);
  });

  it('1990-07-15 and Tobias Lindqvist: a life path of 14 is a debt number, and the bridges are 2 and 2 [MIT test vectors, not a published value]', () => {
    const p = facts(birthOn('1990-07-15'), 'Tobias Lindqvist');
    // life path 6 + 7 + 1 = 14, 5 (a debt number); birthday 15, 6; the expression compound 66 is no debt number
    expect(p.life_path).toEqual({ number: 5, compound: 14 });
    expect(p.karmic_debt).toEqual([{ from: 'life_path', number: 14 }]);
    // bridges: |5 - 3| = 2 and |7 - 5| = 2
    expect(p.bridges.map((b) => ('number' in b ? b.number : null))).toEqual([2, 2]);
    // maturity: 5 + 3 = 8
    expect(p.maturity).toEqual({ number: 8, compound: 8 });
  });

  it('Tobias Hale: a master number inside each of two sums [MIT test vector, not a published value]', () => {
    const p = facts(birthOn('1990-07-15'), 'Tobias Hale');
    expect(p.expression).toEqual({ number: 11, compound: 38 });
    expect(p.soul_urge).toEqual({ number: 22, compound: 22 });
    expect(p.personality).toEqual({ number: 7, compound: 16 });
    expect(p.karmic_lessons).toEqual([4, 7]);
    // maturity: the life path 5 plus the expression 11 (a master, kept) = 16, 1 + 6 = 7
    expect(p.maturity).toEqual({ number: 7, compound: 16 });
  });

  it('payload keys are in the order of SPEC 12.15, and the payload is plain JSON', () => {
    const p = facts(birthOn('1993-01-29'), 'Tobias Lindqvist');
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
    const json: JsonObject = p;
    expect(JSON.parse(JSON.stringify(json))).toEqual(p);
    expect(p.library).toEqual({});
    expect(p.pack.pack).toBe('numerology-default@1.0.0');
    expect(p.pack.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(p.pack.school).toBe('pythagorean');
    expect(p.labels).toEqual({ school: { en: 'Pythagorean' } });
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
  });

  it('the name is never read and the spelling is not in the payload: no word of it, no count, no value of a letter', () => {
    const base = person(birthOn('1993-01-29'), 'Xavier Qwertz');
    const named = { ...base, name: 'Zedekiah Quillfeather' } as ProviderInput;
    const p = numerologyFacts(base, opts());
    expect(numerologyFacts(named, opts())).toEqual(p);
    const everything = [
      JSON.stringify(p),
      ...['en', 'zh-CN', 'zh-TW'].map((l) => renderNumerologyBody(p, l)),
      ...['en', 'zh-CN', 'zh-TW'].flatMap((l) => Object.values(numerologyVariables(p, l))),
      JSON.stringify(numerologyKeyParts(base, opts())),
    ]
      .join('\n')
      .toLowerCase();
    for (const w of ['xavier', 'qwertz', 'zedekiah', 'quillfeather', 'xavierqwertz'])
      expect(everything).not.toContain(w);
    for (const k of Object.keys(p)) expect(k).not.toMatch(/letter|spelling|name|count/);
  });
});

describe('a part without its input is unavailable, and the chart is a typed state only when no part can be computed', () => {
  it('a birth and no spelling: the name parts, the maturity, the debt, the lessons and the bridges say spelling_required', () => {
    const p = facts(birthOn('1993-01-29'));
    const no = { status: 'unavailable', reason: 'spelling_required' };
    expect(p.life_path).toEqual({ number: 7, compound: 34 });
    expect(p.birthday).toEqual({ number: 11, compound: 29 });
    expect([p.expression, p.soul_urge, p.personality, p.maturity]).toEqual([no, no, no, no]);
    expect(p.karmic_debt).toEqual(no);
    expect(p.karmic_lessons).toEqual(no);
    expect(p.pinnacles).toHaveLength(4);
    expect(p.challenges).toEqual([1, 2, 1, 3]);
    expect(p.bridges).toEqual([
      { between: ['life_path', 'expression'], ...no },
      { between: ['soul_urge', 'personality'], ...no },
    ]);
  });
  it('a spelling and no birth: the date parts say birth_required, and the bridge of the name numbers is computed', () => {
    const p = facts(null, 'Tobias Lindqvist');
    const no = { status: 'unavailable', reason: 'birth_required' };
    expect([p.life_path, p.birthday, p.maturity]).toEqual([no, no, no]);
    expect(p.expression).toEqual({ number: 3, compound: 66 });
    expect(p.karmic_debt).toEqual(no);
    expect(p.karmic_lessons).toEqual([7]);
    expect(p.pinnacles).toEqual(no);
    expect(p.challenges).toEqual(no);
    expect(p.bridges).toEqual([
      { between: ['life_path', 'expression'], ...no },
      { between: ['soul_urge', 'personality'], number: 2 },
    ]);
  });
  it('a spelling the table cannot read: the name parts say spelling_unsupported, the date parts are computed', () => {
    const p = facts(birthOn('1993-01-29'), 'Łukasz');
    const no = { status: 'unavailable', reason: 'spelling_unsupported' };
    expect([
      p.expression,
      p.soul_urge,
      p.personality,
      p.maturity,
      p.karmic_debt,
      p.karmic_lessons,
    ]).toEqual(Array(6).fill(no));
    expect(p.life_path).toEqual({ number: 7, compound: 34 });
  });
  it('a name with no vowel under Y a consonant: the soul urge is unavailable with no_letters, never 0, and the rest is computed', () => {
    const p = facts(birthOn('1993-01-29'), 'Lynn');
    expect(p.soul_urge).toEqual({ status: 'unavailable', reason: 'no_letters' });
    expect(p.expression).toEqual({ number: 2, compound: 20 });
    // Lynn L3 Y7 N5 N5: the bridge of the soul urge and the personality needs both
    expect(p.bridges[1]).toEqual({
      between: ['soul_urge', 'personality'],
      status: 'unavailable',
      reason: 'no_letters',
    });
    // with Y a vowel the soul urge is Y7
    expect(facts(birthOn('1993-01-29'), 'Lynn', { y_rule: 'vowel' }).soul_urge).toEqual({
      number: 7,
      compound: 7,
    });
  });
  it('a spelling of punctuation only has no letter: every name part says no_letters', () => {
    const p = facts(birthOn('1993-01-29'), '- . -');
    for (const k of [
      'expression',
      'soul_urge',
      'personality',
      'maturity',
      'karmic_debt',
      'karmic_lessons',
    ] as const)
      expect(p[k], k).toEqual({ status: 'unavailable', reason: 'no_letters' });
  });
  it('no birth and no spelling is BIRTH_REQUIRED; no birth and a spelling that cannot be read is SPELLING_UNSUPPORTED', () => {
    expect(failure(() => facts(null)).code).toBe('BIRTH_REQUIRED');
    expect(failure(() => facts(null, '   ')).code).toBe('BIRTH_REQUIRED');
    expect(failure(() => facts(null, 'Łukasz')).code).toBe('SPELLING_UNSUPPORTED');
    expect(failure(() => facts(null, '...')).code).toBe('SPELLING_UNSUPPORTED');
    expect(
      failure(() => numerologyFacts({ ...person(null), spelling: { hebrew: 'שלום' } }, opts()))
        .code,
    ).toBe('BIRTH_REQUIRED');
  });
  it('a date outside 1582-10-15 to 9999-12-31 is DATE_OUT_OF_RANGE', () => {
    expect(failure(() => facts(birthOn('1582-10-14'))).code).toBe('DATE_OUT_OF_RANGE');
    expect(failure(() => facts(birthOn('1500-01-01'), 'Tobias Hale')).code).toBe(
      'DATE_OUT_OF_RANGE',
    );
    // 1582-10-15: day 1 + 5 = 6, month 1 + 0 = 1, year 1 + 5 + 8 + 2 = 16, 1 + 6 = 7; 6 + 1 + 7 = 14, 1 + 4 = 5
    expect(facts(birthOn('1582-10-15')).life_path).toEqual({ number: 5, compound: 14 });
    // 9999-12-31: day 3 + 1 = 4, month 1 + 2 = 3, year 9 + 9 + 9 + 9 = 36, 3 + 6 = 9; 4 + 3 + 9 = 16, 1 + 6 = 7
    expect(facts(birthOn('9999-12-31')).life_path).toEqual({ number: 7, compound: 16 });
  });
});

describe('the civil date of the birth is read in the birth zone (contract 5.4)', () => {
  it('a zone east of UTC: 00:30 on 2000-01-01 in Auckland is 1999-12-31 in UTC and 2000-01-01 here', () => {
    // civil 2000-01-01: day 1, month 1, year 2000 = 2; 1 + 1 + 2 = 4. The UTC date 1999-12-31 would give 31 = 4, 12 = 3, 1999 = 1; 8.
    const b: EntityBirth = {
      datetime: zonedTimestamp('2000-01-01T00:30:00', 'Pacific/Auckland'),
      tz: 'Pacific/Auckland',
      time_known: 'exact',
    };
    expect(b.datetime.startsWith('2000-01-01T00:30')).toBe(true);
    expect(facts(b).life_path).toEqual({ number: 4, compound: 4 });
    expect(facts(b).birthday).toEqual({ number: 1, compound: 1 });
  });
  it('a zone west of UTC: 20:30 on 1999-12-31 in Los Angeles is 2000-01-01 in UTC and 1999-12-31 here', () => {
    // civil 1999-12-31: day 3 + 1 = 4, month 1 + 2 = 3, year 1 + 9 + 9 + 9 = 28, 10, 1; 4 + 3 + 1 = 8
    const b: EntityBirth = {
      datetime: zonedTimestamp('1999-12-31T20:30:00', 'America/Los_Angeles'),
      tz: 'America/Los_Angeles',
      time_known: 'exact',
    };
    expect(facts(b).life_path).toEqual({ number: 8, compound: 8 });
    expect(facts(b).birthday).toEqual({ number: 4, compound: 31 });
  });
  it('the time of day and `time_known` change nothing: any value of it is read', () => {
    const want = facts(birthOn('1993-01-29', 'UTC', 'date_only'));
    for (const t of ['exact', 'approximate', 'unknown'] as const)
      expect(facts(birthOn('1993-01-29', 'UTC', t))).toEqual(want);
  });
});

describe('options and schools', () => {
  it('sum-digits gives the life path 4 for 1988-11-03 where reduce-parts gives 22 [MIT test vectors, not a published value: the difference case]', () => {
    // parts: 3 + 11 + 8 = 22 (a master). Digits: 0 + 3 + 1 + 1 + 1 + 9 + 8 + 8 = 31, 3 + 1 = 4.
    expect(facts(birthOn('1988-11-03')).life_path).toEqual({ number: 22, compound: 22 });
    const p = facts(birthOn('1988-11-03'), undefined, { life_path_method: 'sum-digits' });
    expect(p.life_path).toEqual({ number: 4, compound: 31 });
    expect(p.options.life_path_method).toBe('sum-digits');
  });
  it('master_numbers none reduces everything: 1993-01-29 gives the birthday 2 with the compound 29 and a life path of 7', () => {
    // none: day 29 = 2 + 9 = 11 = 2; month 1; year 1993 = 22 = 4; 2 + 1 + 4 = 7 (the compound is 7)
    const p = facts(birthOn('1993-01-29'), undefined, { master_numbers: 'none' });
    expect(p.birthday).toEqual({ number: 2, compound: 29 });
    expect(p.life_path).toEqual({ number: 7, compound: 7 });
    expect(p.options.master_numbers).toBe('none');
    expect(p.options.master_list).toEqual([]);
    // two keeps 11 and 22 and reduces 33: 2009-11-11 gives 11 + 11 + 11 = 33, 6
    expect(facts(birthOn('2009-11-11'), undefined, { master_numbers: 'two' }).life_path).toEqual({
      number: 6,
      compound: 33,
    });
  });
  it('the Chaldean school takes the Chaldean table and no master number; a value the person set wins over the school', () => {
    const c = facts(birthOn('1993-01-29'), 'Nora Vale', { school: 'chaldean' });
    // Nora Vale in the Chaldean table: 15 + 15 = 30, 3; vowels 14, 5; the rest 16, 7; the lessons 4 and 8; the day 29 is 2 (no master)
    expect(c.expression).toEqual({ number: 3, compound: 30 });
    expect(c.soul_urge).toEqual({ number: 5, compound: 14 });
    expect(c.personality).toEqual({ number: 7, compound: 16 });
    expect(c.karmic_lessons).toEqual([4, 8]);
    expect(c.birthday).toEqual({ number: 2, compound: 29 });
    expect(c.options).toMatchObject({ school: 'chaldean', master_numbers: 'none' });
    expect(c.labels.school).toEqual({ en: 'Chaldean' });
    expect(c.pack.school).toBe('chaldean');
    const w = facts(birthOn('1993-01-29'), 'Nora Vale', {
      school: 'chaldean',
      master_numbers: 'three',
    });
    expect(w.birthday).toEqual({ number: 11, compound: 29 });
    expect(w.options.master_numbers).toBe('three');
  });
  it('the school fixes the scope of a debt, and the pack row any-step counts a total on the way [MIT test vector, not a published value: Henrik Bauer 58, 13, 4]', () => {
    const f = structuredClone(PACK);
    const schools = f['schools.yaml']?.schools as Record<string, Record<string, unknown>>;
    (schools.pythagorean as Record<string, unknown>).debt_scope = 'any-step';
    // Henrik Bauer: H8 E5 N5 R9 I9 K2 = 38; B2 A1 U3 E5 R9 = 20; 58; the chain 58, 13, 4
    const base = person(birthOn('1993-01-29'), 'Henrik Bauer');
    expect(numerologyFacts(base, opts()).expression).toEqual({ number: 4, compound: 58 });
    expect(numerologyFacts(base, opts()).karmic_debt).toEqual([]);
    expect(numerologyFacts(base, { chart_data: f }).karmic_debt).toEqual([
      { from: 'expression', number: 13 },
    ]);
  });
  it('the debt of the life path, the birthday and the expression is listed in the order of the pack [MIT test vectors, not a published value: Katja Falk 19, 1990-07-15 14]', () => {
    // Katja Falk: K2 A1 T2 J1 A1 = 7; F6 A1 L3 K2 = 12; the compound 19, a debt number.
    // 1990-07-15: the life path compound 6 + 7 + 1 = 14 (a debt number); the birthday 15 is not.
    expect(facts(birthOn('1990-07-15'), 'Katja Falk').karmic_debt).toEqual([
      { from: 'life_path', number: 14 },
      { from: 'expression', number: 19 },
    ]);
    // 1990-07-19: the life path 1 + 7 + 1 = 9 is not; the birthday compound 19 is
    expect(facts(birthOn('1990-07-19'), 'Katja Falk').karmic_debt).toEqual([
      { from: 'birthday', number: 19 },
      { from: 'expression', number: 19 },
    ]);
  });
  it('an option or a school the code or the pack does not hold is a typed refusal that echoes nothing', () => {
    const bad: [NumerologyOptions, string][] = [
      [{ y_rule: 'position' as never }, 'OPTION_INVALID'],
      [{ life_path_method: 'all' as never }, 'OPTION_INVALID'],
      [{ master_numbers: 'four' }, 'OPTION_INVALID'],
      [{ master_numbers: 3 as never }, 'OPTION_INVALID'],
      [{ master_numbers: 'constructor' }, 'OPTION_INVALID'],
      [{ school: 'nope' }, 'SCHOOL_UNKNOWN'],
      [{ school: 7 as never }, 'OPTION_INVALID'],
    ];
    for (const [o, code] of bad) {
      const e = failure(() => facts(birthOn('1993-01-29'), 'Tobias Hale', o));
      expect([e.code, JSON.stringify(o)]).toEqual([code, JSON.stringify(o)]);
      expect(e.message).not.toMatch(/four|nope|position|constructor/);
    }
  });
  it('a call with no pack, or an invalid pack, is CHART_DATA_INVALID', () => {
    expect(failure(() => numerologyFacts(person(birthOn('1993-01-29')), {})).code).toBe(
      'CHART_DATA_INVALID',
    );
    expect(failure(() => numerologyData({ 'other.yaml': {} })).code).toBe('CHART_DATA_INVALID');
    const f = structuredClone(PACK);
    delete tablesOf(f, 'numbers')['karmic-debt'];
    expect(
      failure(() => numerologyFacts(person(birthOn('1993-01-29')), { chart_data: f })).code,
    ).toBe('CHART_DATA_INVALID');
    expect(
      failure(() => resolveNumerologyOptions(numerologyData(PACK), { school: 'nope' })).code,
    ).toBe('SCHOOL_UNKNOWN');
  });
});

describe('determinism and the cache key (P3)', () => {
  it('the same input gives the same payload, byte for byte, in any order of calls', () => {
    const a = JSON.stringify(facts(birthOn('1993-01-29'), 'Tobias Lindqvist'));
    facts(birthOn('1988-11-03'), 'Nora Vale', { school: 'chaldean' });
    expect(JSON.stringify(facts(birthOn('1993-01-29'), 'Tobias Lindqvist'))).toBe(a);
    expect(
      JSON.stringify(numerologyFacts(person(birthOn('1993-01-29'), 'Tobias Lindqvist'), opts({}))),
    ).toBe(a);
  });
  it('the key holds a hash of the spelling and never its text; a changed spelling changes it, and the name or the Hebrew does not', () => {
    const k = (
      latin: string | undefined,
      o: NumerologyOptions = {},
      extra: Partial<ProviderInput> = {},
    ) => JSON.stringify(numerologyKeyParts({ ...person(null, latin), ...extra }, opts(o)));
    const a = k('Tobias Lindqvist');
    expect(a).not.toMatch(/tobias|lindqvist/i);
    expect(a).toMatch(/"[0-9a-f]{16}"/);
    expect(k('Tobias Lindqvist')).toBe(a);
    expect(k('Tobias Lindqvis')).not.toBe(a);
    expect(k(undefined)).not.toBe(a);
    expect(k('   ')).toBe(k(undefined));
    expect(
      k('Tobias Lindqvist', {}, { spelling: { latin: 'Tobias Lindqvist', hebrew: 'שלום' } }),
    ).toBe(a);
    expect(k('Tobias Lindqvist', { y_rule: 'vowel' })).not.toBe(a);
    expect(k('Tobias Lindqvist', { master_numbers: 'two' })).not.toBe(a);
    expect(k('Tobias Lindqvist', { life_path_method: 'sum-digits' })).not.toBe(a);
    expect(k('Tobias Lindqvist', { school: 'chaldean' })).not.toBe(a);
    // the pack's hash is in the key: another table, another key
    const f = structuredClone(PACK);
    (tablesOf(f, 'letters').pythagorean?.values as Record<string, number>).y = 8;
    expect(
      JSON.stringify(numerologyKeyParts(person(null, 'Tobias Lindqvist'), { chart_data: f })),
    ).not.toBe(a);
  });
  it('building a key never throws, whatever the options or the pack', () => {
    expect(() => numerologyKeyParts(person(null, 'x'), {})).not.toThrow();
    expect(() =>
      numerologyKeyParts(person(null, 'x'), opts({ school: 'nope', y_rule: 'x' as never })),
    ).not.toThrow();
    expect(() =>
      numerologyKeyParts(person(null), { chart_data: { 'numbers.yaml': {} } }),
    ).not.toThrow();
  });
});

describe("the render (SPEC §12.15): en, zh-CN, zh-TW, one value in each table cell, numbers and the tradition's names only", () => {
  const p = facts(birthOn('1993-01-29'), 'Tobias Lindqvist');
  const full = (loc: string) => `${renderNumerologyBody(p, loc)}\n\n${providerFooter(NUMEROLOGY)}`;
  it('ends with the footer of 12.1, exactly', () => {
    expect(providerFooter(NUMEROLOGY)).toBe(
      'Computed by numerology v1. This is a calculation, not an interpretation.',
    );
    for (const loc of ['en', 'zh-CN', 'zh-TW'])
      expect(full(loc).endsWith(providerFooter(NUMEROLOGY))).toBe(true);
  });
  it('names each number and puts the number and its compound in their own cells (English)', () => {
    const t = renderNumerologyBody(p, 'en');
    expect(t).toContain('## Numerology v1 (Pythagorean)');
    expect(t).toContain('### Life Path\n\n| Number | Compound |\n|---|---|\n| 7 | 34 |');
    expect(t).toContain('### Birthday\n\n| Number | Compound |\n|---|---|\n| 11 | 29 |');
    expect(t).toContain('### Karmic Debt\n\n- none');
    expect(t).toContain('### Karmic Lessons\n\n- 7');
    expect(t).toContain('| No. | Number | Compound | From age | To age |');
    expect(t).toContain('| 2 | 33 | 33 | 30 | 38 |');
    expect(t).toContain('| 4 | 5 | 23 | 48 | none |');
    expect(t).toContain('| 1 | 1 |\n| 2 | 2 |\n| 3 | 1 |\n| 4 | 3 |');
    expect(t).toContain('| Life Path / Expression | 4 |');
    expect(t).toContain('| Soul Urge / Personality | 2 |');
    expect(t).toContain(
      'Options: Master numbers 11, 22 and 33; Y a consonant; life path from the reduced parts',
    );
    expect(t).toContain('Pack: numerology-default@1.0.0 (');
    expect(t).not.toContain('Lindqvist');
  });
  it('is written in zh-CN and in zh-TW from the same payload, with no 会', () => {
    const cn = renderNumerologyBody(p, 'zh-CN');
    const tw = renderNumerologyBody(p, 'zh-TW');
    expect(cn).toContain('## 数字命理 v1 (毕达哥拉斯)');
    expect(tw).toContain('## 數字命理 v1 (畢達哥拉斯)');
    expect(cn).toContain('### 生命路径数');
    expect(tw).toContain('### 生命路徑數');
    expect(cn).toContain('| 7 | 34 |');
    expect(cn).toContain('大师数 11、22 和 33');
    expect(tw).toContain('生命路徑：各部分先化簡');
    for (const t of [cn, tw]) expect(t).not.toContain('会');
  });
  it('gives each variable its own section, in the order of the SPEC, without a footer', () => {
    expect(NUMEROLOGY_VARIABLE_KEYS).toEqual([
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
    ]);
    const v = numerologyVariables(p, 'en');
    expect(Object.keys(v)).toEqual([...NUMEROLOGY_VARIABLE_KEYS]);
    for (const k of NUMEROLOGY_VARIABLE_KEYS) {
      expect(v[k]).toMatch(/^### /);
      expect(v[k]).not.toContain('Computed by');
    }
    const body = renderNumerologyBody(p, 'en');
    const at = NUMEROLOGY_VARIABLE_KEYS.map((k) => body.indexOf(v[k]));
    expect(at.every((x, i) => x >= 0 && (i === 0 || x > (at[i - 1] as number)))).toBe(true);
  });
  it('shows an unavailable part as its name and the plain reason', () => {
    const only = renderNumerologyBody(facts(birthOn('1993-01-29')), 'en');
    expect(only).toContain('### Expression\n\n- Not computed: Type a spelling on the entry');
    expect(only).toContain(
      '| Life Path / Expression | Not computed: Type a spelling on the entry |',
    );
    const none = renderNumerologyBody(facts(null, 'Tobias Hale'), 'en');
    expect(none).toContain('### Life Path\n\n- Not computed: Add a date of birth');
    const bad = renderNumerologyBody(facts(birthOn('1993-01-29'), 'Łukasz'), 'en');
    expect(bad).toContain('The spelling holds a letter that has no value in the table');
    expect(renderNumerologyBody(facts(birthOn('1993-01-29'), 'Lynn'), 'en')).toContain(
      '### Soul Urge\n\n- Not computed: The spelling has no letter of this kind',
    );
  });
  it('shows the options of a school that sets the other values, and the school by its name in the language', () => {
    const c = facts(birthOn('1993-01-29'), 'Nora Vale', {
      school: 'chaldean',
      y_rule: 'vowel',
      life_path_method: 'sum-digits',
    });
    const en = renderNumerologyBody(c, 'en');
    expect(en).toContain('## Numerology v1 (Chaldean)');
    expect(en).toContain('Options: Master numbers none; Y a vowel; life path from all the digits');
    expect(renderNumerologyBody(c, 'zh-CN')).toContain('迦勒底');
    const two = renderNumerologyBody(
      facts(birthOn('1993-01-29'), undefined, { master_numbers: 'two' }),
      'en',
    );
    expect(two).toContain('Master numbers 11 and 22;');
  });
  it('a hostile stored payload (a pipe or a control character in a label) cannot break a table cell', () => {
    const q = structuredClone(p) as NumerologyPayload;
    q.labels.school.en = 'a|b\nc';
    q.pack.pack = 'x|y';
    const t = renderNumerologyBody(q, 'en');
    expect(t).toContain('(a/b c)');
    expect(t).toContain('Pack: x/y (');
  });
  it('leaves no run of digits for the redactor to read as a telephone number: the render survives stripPhones unchanged', () => {
    const people: [EntityBirth, string][] = [
      [birthOn('1993-01-29'), 'Tobias Lindqvist'],
      [birthOn('1988-11-03'), 'Tobias Hale'],
      [birthOn('2009-11-11'), 'Katja Falk'],
      [birthOn('1872-01-17'), 'Henry Elder'],
    ];
    for (const [b, n] of people)
      for (const school of ['pythagorean', 'chaldean'])
        for (const loc of ['en', 'zh-CN', 'zh-TW']) {
          const q = facts(b, n, { school });
          const t = `${renderNumerologyBody(q, loc)}\n\n${providerFooter(NUMEROLOGY)}`;
          expect(stripPhones(t), `${n} ${school} ${loc}`).toBe(t);
          expect(t).not.toContain('[phone]');
        }
  });
  it('says nothing about what a number means: no meaning, match, luck, score or advice in any language', () => {
    const text = ['en', 'zh-CN', 'zh-TW'].map(full).join('\n').toLowerCase();
    for (const w of [
      'meaning',
      'means',
      'compatib',
      'match',
      'lucky',
      'score',
      'advice',
      'forecast',
      'destiny',
      'number of the day',
      '匹配',
      '运势',
      '運勢',
      '吉',
      '凶',
    ])
      expect(text, w).not.toContain(w);
  });
});

describe('what these files import and read (P1)', () => {
  const dir = import.meta.dirname;
  const own = readdirSync(dir).filter((f) =>
    /^(numerology|gematria|chart-data-(numerology|gematria))/.test(f),
  );
  it('imports no node module, reads no clock and calls no random function', () => {
    const files = own.filter((f) => !f.includes('.test.') && !f.includes('test-util'));
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toMatch(
        /from 'node:|Math\.random|Date\.now|new Date\(|performance\.now|crypto\./,
      );
    }
  });
});
