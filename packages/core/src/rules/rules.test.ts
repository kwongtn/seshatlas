import { describe, expect, it } from 'vitest';
import { mergeMethodData } from '../methods/common.js';
import { kingWenLines, TRIGRAM_BITS } from '../methods/iching-data.js';
import {
  matchRules,
  type Rule,
  type RuleCondition,
  type RuleInput,
  rulesOf,
  rulesOfMerged,
  rulesProblems,
} from './index.js';

const rule = (when: unknown, id = 'example'): Rule => ({
  id,
  label: { en: 'Example rule' },
  when: when as RuleCondition,
});
const file = (rules: unknown, extra: object = {}) => ({
  'rules.yaml': { schema: 'seshatlas/method-data/v1', method: 'rules', rules, ...extra },
});
const input = (over: Partial<RuleInput> = {}): RuleInput => ({
  method: 'iching',
  tags: ['career'],
  question_category: 'Work',
  cast: [7, 8, 9, 8, 7, 7],
  predictions: [{ status: 'open', text: 'A Change of JOB' }],
  ...over,
});
const fires = (when: unknown, over: Partial<RuleInput> = {}) =>
  matchRules([rule(when)], input(over)).length === 1;

const ALL = Array.from({ length: 4096 }, (_, n) =>
  Array.from({ length: 6 }, (_, i) => 6 + (Math.floor(n / 4 ** i) % 4)),
);

describe('matchRules', () => {
  it('matches the worked case of the note', () => {
    const when = {
      all: [
        { reading: { method: 'iching', tags: ['career'] } },
        { iching: { nuclear: 64, changing: 3 } },
        { prediction: { status: 'open' } },
      ],
    };
    expect(fires(when)).toBe(true);
    for (const i of [
      { primary: 37 },
      { changing: [3] },
      { relating: 42 },
      { nuclear: 64 },
      { hexagram: 64 },
      { trigram: 'kan' },
    ])
      expect(fires({ iching: i }), JSON.stringify(i)).toBe(true);
    expect(fires({ iching: { changing: 3 } }, { cast: [7, 8, 7, 8, 7, 7] })).toBe(false);
    expect(fires({ iching: { changing_count: 0 } }, { cast: [7, 8, 7, 8, 7, 7] })).toBe(true);
    const two = { cast: [7, 8, 9, 8, 9, 7] };
    expect(fires({ iching: { changing: 3 } }, two)).toBe(true);
    expect(fires({ iching: { changing: 3, changing_count: 1 } }, two)).toBe(false);
    expect(fires({ iching: { changing: [3, 5] } }, two)).toBe(true);
    expect(fires({ iching: { changing: [3, 4] } }, two)).toBe(false);
  });

  it('uses the regrouped hexagrams, with the half the caller gives', () => {
    expect(fires({ iching: { regroup: 28 } }, { cast: [7, 7, 8, 7, 7, 6] })).toBe(true);
    const both = [7, 9, 8, 7, 6, 8];
    expect(fires({ iching: { regroup: 49 } }, { cast: both })).toBe(false);
    expect(fires({ iching: { regroup: [1, 49] } }, { cast: both, half: 'lower' })).toBe(true);
  });

  it('never matches an iching term without a cast, nor relating without a change', () => {
    for (const cast of [null, [1, 2, 3]]) {
      expect(fires({ iching: { changing_count: 0 } }, { cast })).toBe(false);
      expect(fires({ not: { iching: { primary: 1 } } }, { cast })).toBe(true);
    }
    const all = Array.from({ length: 64 }, (_, i) => i + 1);
    expect(fires({ iching: { relating: all } }, { cast: [7, 7, 7, 7, 7, 7] })).toBe(false);
  });

  it('treats trigram and hexagram as the lists they stand for, over all casts', () => {
    const withKan = Array.from({ length: 64 }, (_, i) => i + 1).filter((n) => {
      const bits = kingWenLines(n);
      return [bits.slice(0, 3), bits.slice(3)].includes(TRIGRAM_BITS[5] as string);
    });
    expect(withKan).toEqual([3, 4, 5, 6, 7, 8, 29, 39, 40, 47, 48, 59, 60, 63, 64]);
    const pairs: [unknown, unknown][] = [
      [{ iching: { trigram: 'kan' } }, { iching: { hexagram: withKan } }],
      ...[1, 2, 37, 42, 64].map((n): [unknown, unknown] => [
        { iching: { hexagram: n } },
        { any: ['primary', 'nuclear', 'relating'].map((k) => ({ iching: { [k]: n } })) },
      ]),
    ];
    for (const [a, b] of pairs) {
      const rules = [rule(a, 'a'), rule(b, 'b')];
      for (const cast of ALL)
        expect(matchRules(rules, input({ cast })).length % 2, String(cast)).toBe(0);
    }
  });

  it('matches reading terms', () => {
    expect(fires({ reading: { tags: [' Career '] } }, { tags: ['CAREER'] })).toBe(true);
    expect(fires({ reading: { tags: ['career', 'home'] } })).toBe(false);
    expect(fires({ reading: { tags_any: ['home', 'career'] } })).toBe(true);
    expect(fires({ reading: { tags_any: ['home'] } })).toBe(false);
    expect(fires({ reading: { question_category: ['Love', 'Work'] } })).toBe(true);
    expect(fires({ reading: { question_category: 'work' } })).toBe(false);
    expect(fires({ reading: { question_category: 'Work' } }, { question_category: null })).toBe(
      false,
    );
    expect(fires({ reading: { method: 'tarot' } })).toBe(false);
  });

  it('matches prediction terms on one prediction', () => {
    expect(fires({ prediction: { status: ['missed', 'open'] } })).toBe(true);
    expect(fires({ prediction: { contains: 'change of job' } })).toBe(true);
    const predictions = [
      { status: 'open', text: 'other' },
      { status: 'missed', text: 'job' },
    ];
    expect(fires({ prediction: { status: 'open', contains: 'job' } }, { predictions })).toBe(false);
    expect(fires({ prediction: { status: 'open' } }, { predictions: [] })).toBe(false);
  });

  it('keeps file order', () => {
    const rules = [
      rule({ reading: { method: 'iching' } }, 'b'),
      rule({ not: { reading: { method: 'x' } } }, 'a'),
    ];
    expect(matchRules(rules, input()).map((r) => r.id)).toEqual(['b', 'a']);
  });
});

describe('rulesProblems', () => {
  const ok = { reading: { method: 'iching' } };
  const deep = (levels: number): unknown => (levels === 1 ? ok : { not: deep(levels - 1) });
  const good = (when: unknown) => expect(rulesProblems(file([rule(when)]))).toEqual([]);
  const bad = (data: Record<string, unknown>, part: string) => {
    const problems = rulesProblems(data);
    expect(problems, part).toHaveLength(1);
    expect(problems[0]?.message).toContain(part);
    expect(problems[0]?.file).toBe('rules.yaml');
    expect(rulesOf(data)).toEqual([]);
  };
  const badWhen = (when: unknown, part: string) => bad(file([rule(when)]), part);

  it('accepts a valid file and ignores files that are not rules', () => {
    const data = { ...file([rule(ok)]), 'other.yaml': { method: 'iching', trigrams: [] } };
    expect(rulesProblems(data)).toEqual([]);
    expect(rulesOf(data)).toEqual([rule(ok)]);
  });

  it('checks every term key', () => {
    good({
      all: [
        { iching: { primary: 1, relating: [64], nuclear: 2, hexagram: [3], regroup: 4 } },
        { iching: { trigram: ['qian', 'kun'], changing: [1, 6], changing_count: 0 } },
        { reading: { tags: ['a'], tags_any: ['B'], question_category: ['c'] } },
        { prediction: { status: 'withdrawn', contains: 'x'.repeat(100) } },
      ],
    });
    badWhen({ iching: { primary: 0 } }, '/rules/0/when/iching/primary: a hexagram');
    badWhen({ iching: { regroup: [65] } }, '/iching/regroup/0');
    badWhen({ iching: { hexagram: 1.5 } }, '/iching/hexagram');
    badWhen({ iching: { nuclear: '64' } }, '/iching/nuclear');
    badWhen({ iching: { trigram: 'water' } }, 'a trigram is one of');
    badWhen({ iching: { changing: 7 } }, 'line position');
    badWhen({ iching: { changing_count: 7 } }, 'from 0 to 6');
    badWhen({ iching: { hexagram: [] } }, 'empty');
    badWhen({ reading: { tags_any: [] } }, 'empty');
    badWhen({ reading: { tags: Array(65).fill('a') } }, 'longer than 64');
    badWhen({ reading: { tags: 'a' } }, 'must be a list');
    badWhen({ reading: { tags: ['a,b'] } }, 'not a tag name');
    badWhen({ prediction: { status: 'done' } }, 'a status is one of');
    badWhen({ prediction: { contains: '' } }, '1 to 100');
    badWhen({ prediction: { contains: 'x'.repeat(101) } }, '1 to 100');
  });

  it('checks conditions', () => {
    good(deep(4));
    badWhen(deep(5), 'deeper than 4');
    badWhen({ all: [] }, 'empty');
    badWhen({ any: [] }, 'empty');
    badWhen({ not: [ok] }, 'one operator or term');
    badWhen({}, 'exactly one');
    badWhen({ all: [ok], any: [ok] }, 'exactly one');
    badWhen({ reading: {} }, 'at least one key');
    badWhen({ xor: [ok] }, 'unknown key `xor`');
    badWhen({ reading: { mood: 'x' } }, 'unknown key `mood`');
    badWhen({ constructor: {} }, 'unknown key `constructor`');
    badWhen(JSON.parse('{"reading":{"__proto__":{}}}'), 'unknown key `__proto__`');
    badWhen(JSON.parse('{"__proto__":{}}'), 'unknown key `__proto__`');
  });

  it('checks rules and the file', () => {
    bad(file([rule(ok), rule(ok)]), 'repeated');
    bad(file([rule(ok, 'Bad Id')]), '/rules/0/id');
    bad(file([{ id: 'a', when: ok }]), '/label');
    bad(file([{ ...rule(ok), label: { en: 'x'.repeat(121) } }]), '/label');
    bad(file([{ ...rule(ok), label: {} }]), '/label');
    bad(file([{ ...rule(ok), label: JSON.parse('{"en":"x","__proto__":"y"}') }]), '/label');
    const nine = ['en', 'de', 'fr', 'es', 'it', 'ja', 'ko', 'pt', 'ru'].map((l) => [l, 'x']);
    bad(file([{ ...rule(ok), label: Object.fromEntries(nine) }]), '/label');
    bad(file([{ ...rule(ok), extra: 1 }]), 'unknown key `extra`');
    bad(file([rule(ok)], { extra: 1 }), 'unknown key `extra`');
    bad(file([rule(ok)], { schema: 'v2' }), '/schema');
    bad(file([rule(ok)], { method: 'rule' }), '/method');
    bad(file({}), 'must be a list');
    const many = (n: number) => Array.from({ length: n }, (_, i) => rule(ok, `r${i}`));
    expect(rulesProblems(file(many(200)))).toEqual([]);
    bad(file(many(201)), 'at most 200');
  });
});

describe('rulesOfMerged', () => {
  const first = rule({ reading: { tags: ['career'] } }, 'first');
  const second = rule({ iching: { nuclear: 64 } }, 'second');
  const files = {
    'a.yaml': { schema: 'seshatlas/method-data/v1', method: 'rules', rules: [first] },
    'b.yaml': { schema: 'seshatlas/method-data/v1', method: 'rules', rules: [second] },
  };

  it('reads the merged data that the data route serves, and the plain files agree', () => {
    expect(rulesOfMerged(mergeMethodData(files)).map((r) => r.id)).toEqual(['first', 'second']);
    expect(rulesOf(files).map((r) => r.id)).toEqual(['first', 'second']);
  });

  it('refuses an id that two data files share, as the merged data would see it twice', () => {
    const twice = {
      'a.yaml': files['a.yaml'],
      'b.yaml': { ...files['b.yaml'], rules: [rule({ iching: { nuclear: 64 } }, 'first')] },
    };
    expect(rulesProblems(twice).length).toBeGreaterThan(0);
    expect(rulesOf(twice)).toEqual([]);
  });

  it('returns nothing for a fault or for data that holds no rules', () => {
    expect(rulesOfMerged({ rules: [rule({ iching: { primary: 65 } })] })).toEqual([]);
    expect(rulesOfMerged({ hexagrams: [] })).toEqual([]);
    expect(rulesOfMerged(null)).toEqual([]);
    expect(rulesOfMerged({ rules: 'x' })).toEqual([]);
  });
});
