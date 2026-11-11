import { describe, expect, test } from 'vitest';
import { validatePack } from '../../packs/pack.js';
import { QuestionPack } from '../types.js';
import { buildQuestionPack } from './build.js';
import {
  MAX_RULES,
  MAX_STRING,
  parseRectifyData,
  rectifyDataIssues,
  rectifyPackHash,
} from './parse.js';

type Doc = Record<string, unknown>;
const all = { en: 'Text', 'zh-CN': '文字', 'zh-TW': '文字' };

const sun = (over: Doc = {}): Doc => ({
  id: 'dark_or_light',
  category: 'circumstances',
  strength: 'hard',
  predicate: { kind: 'sun_state', dark_below_deg: -6, light_above_deg: -0.833 },
  options: ['dark', 'light', 'dawn_or_dusk'],
  applies_when: { place: 'known' },
  reliability: 0.7,
  effort: 1,
  text: all,
  why: all,
  ...over,
});
const weekday = (over: Doc = {}): Doc => ({
  id: 'weekday',
  category: 'date',
  strength: 'hard',
  predicate: { kind: 'weekday' },
  reliability: 0.8,
  effort: 1,
  text: all,
  why: all,
  ...over,
});
const soft = (over: Doc = {}): Doc => ({
  id: 'event_a',
  category: 'events',
  strength: 'soft',
  predicate: { kind: 'technique_rule', technique: 'tech_a', rule: 'rule_a' },
  repeat: 3,
  reliability: 0.5,
  effort: 3,
  text: all,
  why: all,
  ...over,
});
const technique = (over: Doc = {}): Doc => ({
  id: 'tech_a',
  kind: 'western.transit_to_angle',
  tradition: 'western',
  name: all,
  enabled_default: false,
  requires: ['ephemeris.astronomy'],
  orb_by_precision: { day: 1, month: 3, year: 5 },
  rules: [{ id: 'rule_a', event: 'marriage', significators: ['sig:a'], label: all }],
  source: 'Test fixture, not a real table',
  ...over,
});
const files = (questions: Doc[], extra: Record<string, Doc> = {}): Record<string, unknown> => ({
  './questions.yaml': { questions },
  ...extra,
});
const full = (): Record<string, unknown> =>
  files([sun(), weekday(), soft()], {
    './techniques.yaml': { techniques: [technique()] },
    './schools.yaml': {
      default: 'common',
      margins: { clock_between: 15 },
      schools: {
        common: {
          name: all,
          conventions: { late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
        },
        solar: {
          name: all,
          conventions: {
            late_zi_next_day: false,
            true_solar_time: true,
            year_divide: 'lunar_new_year',
          },
          margins: { clock_between: 30 },
        },
      },
    },
  });

const problems = (f: Record<string, unknown>) => parseRectifyData(f).problems.map((p) => p.message);
const warnings = (f: Record<string, unknown>) => parseRectifyData(f).warnings.map((p) => p.message);

describe('parseRectifyData: valid packs', () => {
  test('all three files parse, in pack order, with the defaults filled', () => {
    const r = parseRectifyData(full());
    expect(r.problems).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data?.questions.map((q) => q.id)).toEqual(['dark_or_light', 'weekday', 'event_a']);
    expect(r.data?.techniques.map((t) => t.id)).toEqual(['tech_a']);
    expect(r.data?.schools.map((s) => s.id)).toEqual(['common', 'solar']);
    expect(r.data?.default_school).toBe('common');
    expect(r.data?.margins).toEqual({ clock_between: 15 });
  });

  test('a pack may ship any subset of the files', () => {
    expect(parseRectifyData(files([weekday()])).problems).toEqual([]);
    const only = parseRectifyData({
      'x/schools.json': {
        schools: {
          s: {
            name: all,
            conventions: { late_zi_next_day: true, true_solar_time: true, year_divide: 'lichun' },
          },
        },
      },
    });
    expect(only.problems).toEqual([]);
    expect(only.data?.default_school).toBe('s');
  });

  test('the category personality loads (a separate optional pack carries such questions)', () => {
    const r = parseRectifyData(files([weekday({ id: 'bearing', category: 'personality' })]));
    expect(r.problems).toEqual([]);
    expect(r.data?.questions[0]?.category).toBe('personality');
  });

  test('files are found by name in any folder and in YAML or JSON naming', () => {
    const r = parseRectifyData({ 'deep/dir/questions.json': { questions: [weekday()] } });
    expect(r.data?.questions).toHaveLength(1);
  });
});

describe('parseRectifyData: refusals (one line each)', () => {
  const one = (f: Record<string, unknown>, part: string) => {
    const p = problems(f);
    expect(p).toHaveLength(1);
    expect(p[0]).toContain(part);
  };

  test('a pack cannot ship code: an unknown key is refused, whatever it is called', () => {
    for (const key of ['run', 'regex', 'url', 'path', 'expression', 'script'])
      one(files([weekday({ [key]: 'anything' })]), 'a key the format does not know');
    one(
      files([weekday({ predicate: { kind: 'weekday', eval: '1+1' } })]),
      'a key the format does not know',
    );
    one(
      files([soft({ predicate: { kind: 'technique_rule', technique: 'tech_a', run: 'x' } })]),
      'a key the format does not know',
    );
    one(
      { './questions.yaml': { questions: [weekday()], include: './elsewhere.yaml' } },
      'a key the format does not know',
    );
  });

  test('an unknown predicate kind is refused and the line lists the real ones', () => {
    one(files([weekday({ predicate: { kind: 'eval' } })]), 'not a predicate kind the format knows');
    one(files([weekday({ predicate: 'weekday' })]), 'not a predicate kind the format knows');
  });

  test('options: outside the kind, on a kind without a choice, empty or repeated', () => {
    one(
      files([sun({ options: ['dark', 'noon'] })]),
      'choices a `sun_state` question does not take',
    );
    one(files([sun({ options: ['dark', 'unknown'] })]), '`unknown`');
    one(files([weekday({ options: ['mon'] })]), 'has no choice among its values');
    one(files([soft({ options: ['a'] })]), 'has no choice among its values');
    one(files([sun({ options: [] })]), 'at least one');
    one(files([sun({ options: ['dark', 'dark'] })]), 'once');
  });

  test('a sun_state needs dark below light', () => {
    one(
      files([sun({ predicate: { kind: 'sun_state', dark_below_deg: -1, light_above_deg: -2 } })]),
      'must be lower',
    );
  });

  test('duplicate question ids, and references to questions the pack lacks', () => {
    one(files([weekday(), weekday()]), 'share an id');
    one(files([weekday({ applies_when: { answered: ['nope'] } })]), 'applies_when.answered');
    one(files([weekday({ applies_when: { unanswered: ['nope'] } })]), 'applies_when.unanswered');
    expect(problems(files([weekday(), sun({ applies_when: { answered: ['weekday'] } })]))).toEqual(
      [],
    );
  });

  test('an id that is not plain, and a strength that disagrees with the predicate', () => {
    one(files([weekday({ id: 'Weekday!' })]), 'questions[0].id');
    one(files([weekday({ strength: 'soft' })]), 'strength must match');
  });

  test('a technique that needs a capability outside the list, or a kind of another tradition', () => {
    one(
      files([], {
        './techniques.yaml': { techniques: [technique({ requires: ['kernel.root'] })] },
      }),
      'techniques[0].requires[0]',
    );
    one(
      files([], { './techniques.yaml': { techniques: [technique({ tradition: 'bazi' })] } }),
      'does not belong to',
    );
    one(
      files([], { './techniques.yaml': { techniques: [technique(), technique()] } }),
      'share an id',
    );
    const dup = technique({ rules: [technique().rules, technique().rules].flat() });
    one(files([], { './techniques.yaml': { techniques: [dup] } }), 'two rules with one id');
  });

  test('schools: a default that is not defined, an unknown margin kind, an unknown convention', () => {
    const conventions = { late_zi_next_day: true, true_solar_time: true, year_divide: 'lichun' };
    const s = (extra: Doc) => ({
      './schools.yaml': { schools: { a: { name: all, conventions } }, ...extra },
    });
    one(s({ default: 'b' }), 'must name a school');
    one(s({ margins: { moon_phase: 5 } }), 'margins');
    one(
      {
        './schools.yaml': {
          schools: { a: { name: all, conventions: { ...conventions, shift: 1 } } },
        },
      },
      'a key the format does not know',
    );
  });

  test('control and direction characters, and over-long strings, in any string', () => {
    for (const bad of ['a‮b', 'a\u0000b', 'a​b', 'a b', 'a\u0007b'])
      one(files([weekday({ text: { en: bad } })]), 'control or direction character');
    expect(problems(files([weekday({ help: { en: 'two\nlines\tand a tab' } })]))).toEqual([]);
    one(
      files([weekday({ text: { en: 'x'.repeat(MAX_STRING + 1) } })]),
      `longer than ${MAX_STRING}`,
    );
    expect(problems(files([weekday({ text: { en: 'x'.repeat(MAX_STRING) } })]))).toEqual([]);
    one(files([weekday({ source: 'x'.repeat(301) })]), 'questions[0].source');
  });

  test('empty wording is refused', () => {
    one(files([weekday({ text: {} })]), 'at least one language');
    one(files([weekday({ why: { en: '  ' } })]), 'none empty');
  });

  test('caps: 400 questions, 40 techniques, 200 rules in all', () => {
    const many = Array.from({ length: 401 }, (_, i) => weekday({ id: `q${i}` }));
    expect(problems(files(many)).join(' ')).toContain('questions');
    expect(parseRectifyData(files(many.slice(0, 400))).problems).toEqual([]);
    const ts = Array.from({ length: 41 }, (_, i) => technique({ id: `t${i}`, rules: [] }));
    expect(problems(files([], { './techniques.yaml': { techniques: ts } })).join(' ')).toContain(
      'techniques',
    );
    const rules = (n: number, p: string) =>
      Array.from({ length: n }, (_, i) => ({
        id: `${p}${i}`,
        event: 'marriage',
        significators: ['sig:a'],
        label: all,
      }));
    const ok = [
      technique({ id: 'a', rules: rules(100, 'r') }),
      technique({ id: 'b', rules: rules(100, 's') }),
    ];
    expect(problems(files([], { './techniques.yaml': { techniques: ok } }))).toEqual([]);
    const over = [
      technique({ id: 'a', rules: rules(100, 'r') }),
      technique({ id: 'b', rules: rules(101, 's') }),
    ];
    one(files([], { './techniques.yaml': { techniques: over } }), `the most is ${MAX_RULES}`);
  });

  test('a hostile file: reserved keys, two files of one name, a file that is not a mapping, no data file at all', () => {
    one(
      { './questions.yaml': JSON.parse('{"questions": [], "__proto__": {"x": 1}}') },
      'reserved key',
    );
    one(
      { 'a/questions.yaml': { questions: [] }, 'b/questions.json': { questions: [] } },
      'Two data files are named',
    );
    one({ './questions.yaml': [1, 2] }, 'must be a mapping');
    one({ './other.yaml': { x: 1 } }, 'none of the rectification data files');
    one({ './questions.yaml': { questions: 'yes' } }, 'questions');
  });

  test('a bad file gives no data and at most 40 lines', () => {
    const bad = Array.from({ length: 200 }, (_, i) => weekday({ id: `q${i}`, reliability: 3 }));
    const r = parseRectifyData(files(bad));
    expect(r.data).toBeNull();
    expect(r.problems.length).toBeLessThanOrEqual(40);
    expect(r.problems.length).toBeGreaterThan(0);
  });
});

describe('parseRectifyData: warnings never block', () => {
  test('a soft question whose technique or rule the pack lacks', () => {
    const none = parseRectifyData(files([soft()]));
    expect(none.problems).toEqual([]);
    expect(none.data).not.toBeNull();
    expect(none.warnings.map((w) => w.message).join(' ')).toContain('which this pack lacks');
    const noRule = files(
      [soft({ predicate: { kind: 'technique_rule', technique: 'tech_a', rule: 'gone' } })],
      {
        './techniques.yaml': { techniques: [technique()] },
      },
    );
    expect(warnings(noRule).join(' ')).toContain('lacks');
    expect(parseRectifyData(noRule).problems).toEqual([]);
  });

  test('wording missing in a language is one counted line per field and language', () => {
    const w = warnings(
      files([weekday({ text: { en: 'x' } }), sun({ id: 'b', text: { en: 'y' } })]),
    );
    expect(w).toEqual([
      '2 questions have no `text` in zh-CN (the English text is shown instead).',
      '2 questions have no `text` in zh-TW (the English text is shown instead).',
    ]);
    expect(warnings(files([weekday({ why: { 'zh-CN': '甲', 'zh-TW': '甲' } })]))).toEqual([
      '1 questions has no `why` in en.',
    ]);
  });
});

describe('rectifyDataIssues, rectifyPackHash, buildQuestionPack', () => {
  test('rectifyDataIssues is the parser without the data', () => {
    const f = files([weekday({ id: 'Bad' })]);
    expect(rectifyDataIssues(f).problems).toEqual(parseRectifyData(f).problems);
    expect(rectifyDataIssues(full())).toEqual({ problems: [], warnings: [] });
  });

  test('the hash is 16 hex, ignores key order and file names, and changes with any value', () => {
    const a = rectifyPackHash(full());
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    const reordered = {
      './questions.yaml': {
        questions: [{ ...weekday() }].map((q) => Object.fromEntries(Object.entries(q).reverse())),
      },
    };
    expect(rectifyPackHash(reordered)).toBe(
      rectifyPackHash({ 'x/questions.json': { questions: [weekday()] } }),
    );
    expect(rectifyPackHash(files([weekday({ effort: 2 })]))).not.toBe(
      rectifyPackHash(files([weekday()])),
    );
    expect(rectifyPackHash({ './other.yaml': { x: 1 } })).toMatch(/^[0-9a-f]{16}$/);
  });

  test('buildQuestionPack gives a pack the engine accepts, with the warnings carried', () => {
    const p = buildQuestionPack(
      'rectification-test@1.0.0',
      files([soft(), weekday({ text: { en: 'x' } })]),
      {
        name: { en: 'Test pack' },
        source: 'a note',
      },
    );
    expect(p).not.toBeNull();
    expect(QuestionPack.safeParse(p).success).toBe(true);
    expect(p?.name).toEqual({ en: 'Test pack' });
    expect(p?.source).toBe('a note');
    expect(p?.hash).toBe(rectifyPackHash(files([soft(), weekday({ text: { en: 'x' } })])));
    expect(p?.warnings.length).toBeGreaterThan(0);
    expect(p?.default_school).toBeNull();
  });

  test('without a manifest name the pack id stands in; a bad ref or a bad pack gives null', () => {
    expect(buildQuestionPack('rectification-test@1.0.0', full())?.name).toEqual({
      en: 'rectification-test',
    });
    expect(buildQuestionPack('not a ref', full())).toBeNull();
    expect(
      buildQuestionPack('rectification-test@1.0.0', files([weekday({ id: 'Bad' })])),
    ).toBeNull();
  });

  test('building twice gives the same pack', () => {
    expect(buildQuestionPack('p@1.0.0', full())).toEqual(buildQuestionPack('p@1.0.0', full()));
  });
});

describe('the pack loader (adapter rectification)', () => {
  const y = (d: unknown) => JSON.stringify(d);
  const method = (id: string, over: Doc = {}) =>
    y({
      schema: 'seshatlas/method/v1',
      id,
      version: '1.0.0',
      name: { en: id },
      license: { spdx: 'CC0-1.0' },
      adapter: 'rectification',
      input_kind: 'questionnaire',
      data: ['./questions.yaml'],
      ...over,
    });
  const pack = (id: string, questions: Doc[], over: Doc = {}) =>
    new Map<string, string>([
      ['method.yaml', method(id, over)],
      ['questions.yaml', y({ questions })],
    ]);
  const codes = (m: Map<string, string>, ctx = {}) => {
    const r = validatePack(m, ctx);
    return { errors: r.errors.map((i) => i.code), warnings: r.warnings.map((i) => i.code) };
  };

  test('the adapter is registered and a good pack validates', () => {
    expect(codes(pack('rect-a', [weekday()]))).toEqual({ errors: [], warnings: [] });
  });

  test('input_kind other than questionnaire is refused', () => {
    for (const kind of ['chart', 'cast', 'draw'])
      expect(codes(pack('rect-a', [weekday()], { input_kind: kind })).errors).toContain('SCHEMA');
  });

  test('a data fault is a SCHEMA error that names the file', () => {
    const r = validatePack(pack('rect-a', [weekday({ run: 'x' })]));
    expect(r.errors.map((i) => i.code)).toEqual(['SCHEMA']);
    expect(r.errors[0]?.file).toBe('questions.yaml');
    expect(r.errors[0]?.message).toContain('a key the format does not know');
  });

  test('two rectification packs coexist, and each builds its own question pack', () => {
    const a = pack('rect-a', [weekday()]);
    const b = pack('rect-b', [weekday(), sun()]);
    expect(codes(a)).toEqual({ errors: [], warnings: [] });
    expect(codes(b)).toEqual({ errors: [], warnings: [] });
    const pa = buildQuestionPack('rect-a@1.0.0', {
      './questions.yaml': { questions: [weekday()] },
    });
    const pb = buildQuestionPack('rect-b@1.0.0', {
      './questions.yaml': { questions: [weekday(), sun()] },
    });
    expect(pa?.hash).not.toBe(pb?.hash);
    expect(pa?.questions).toHaveLength(1);
    expect(pb?.questions).toHaveLength(2);
  });
});
