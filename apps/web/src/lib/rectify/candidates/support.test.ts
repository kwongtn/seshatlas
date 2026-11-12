import { CaseSettings, type EventCategory, QuestionPack, TimeWindow } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import {
  applicable,
  datedEvents,
  lineState,
  type RuleGroup,
  ruleGroups,
  ruleLines,
  ruleState,
  sortWindows,
  standing,
  withSupport,
} from './support.js';

const MIN = 60_000;
const V = { civil: 'tz', school: 'common', gender: 'female' as const, place: 'p1' };
type Support = NonNullable<TimeWindow['support']>;
const copy = (shift_min: number, held: number, tried = 3) => ({ shift_min, held, tried });

function win(day: number, support?: Partial<Support>, variants: TimeWindow['variants'] = [V]) {
  const start = Date.UTC(1990, 4, day, 2, 0);
  const end = start + 30 * MIN;
  return TimeWindow.parse({
    id: `${start}-${end}`,
    start,
    end,
    variants,
    local: [],
    supported_by: [],
    ...(support
      ? { support: { held: 0, tried: 3, control: [], holdout_stable: null, ...support } }
      : {}),
  });
}
const ids = (ws: readonly TimeWindow[]) => ws.map((w) => new Date(w.start).getUTCDate());

describe('withSupport and sortWindows', () => {
  const hard = [win(1), win(2), win(3), win(4)];
  const soft = [win(1, { held: 1 }), win(2, { held: 3 }), win(3, { held: 0 }), win(4, { held: 2 })];

  it('lays the counts on the hard windows by id and keeps the list and its order', () => {
    const all = withSupport(hard, soft);
    expect(ids(all)).toEqual([1, 2, 3, 4]);
    expect(all.map((w) => w.support?.held)).toEqual([1, 3, 0, 2]);
    // a soft window the hard list lacks is not added
    expect(withSupport(hard.slice(0, 2), soft)).toHaveLength(2);
    expect(withSupport(hard, undefined).every((w) => !w.support)).toBe(true);
  });

  it('orders by the share held of tried, highest first, ties by time, and by time on request', () => {
    const all = withSupport(hard, soft);
    expect(ids(sortWindows(all, 'support'))).toEqual([2, 4, 1, 3]);
    expect(ids(sortWindows(all, 'time'))).toEqual([1, 2, 3, 4]);
    const tied = withSupport(hard, [
      win(1, { held: 2 }),
      win(2, { held: 2 }),
      win(3, { held: 2 }),
      win(4, { held: 2 }),
    ]);
    expect(ids(sortWindows(tied, 'support'))).toEqual([1, 2, 3, 4]);
  });

  it('compares shares, not counts: 1 of 2 beats 1 of 3, and a window with nothing tried is last', () => {
    const all = withSupport(hard, [
      win(1, { held: 1, tried: 3 }),
      win(2, { held: 1, tried: 2 }),
      win(3, { held: 0, tried: 0 }),
      win(4, { held: 0, tried: 3 }),
    ]);
    expect(ids(sortWindows(all, 'support'))).toEqual([2, 1, 4, 3]);
  });

  it('is the same set of windows both ways, with and without counts (nothing is hidden)', () => {
    const all = withSupport(hard, soft);
    const set = (ws: readonly TimeWindow[]) => ws.map((w) => w.id).sort();
    expect(set(sortWindows(all, 'support'))).toEqual(set(sortWindows(all, 'time')));
    expect(set(sortWindows(all, 'support'))).toEqual(set(hard));
    expect(set(sortWindows(hard, 'support'))).toEqual(set(hard));
  });
});

describe('standing', () => {
  it('names the best window and the lowest and highest share of its shifted copies', () => {
    const s = standing([
      win(1, { held: 1 }),
      win(2, { held: 3, control: [copy(-20, 2), copy(20, 1), copy(-40, 0), copy(40, 2)] }),
    ]);
    expect(s?.kind).toBe('best');
    expect(s?.best.start).toBe(win(2).start);
    expect(s?.control).toMatchObject({ low: { held: 0, tried: 3 }, high: { held: 2, tried: 3 } });
    expect(s?.tally).toEqual({ asOften: 0, counted: 4 });
    expect([...(s?.badge ?? [])]).toEqual([win(2).id]);
  });

  it('is not above the control when a shifted copy held the same rules as often', () => {
    const s = standing([
      win(1, { held: 1 }),
      win(2, { held: 2, control: [copy(-20, 2), copy(20, 1)] }),
    ]);
    expect(s?.tally).toEqual({ asOften: 1, counted: 2 });
  });

  it('leaves out copies with nothing tried and says so when none is left', () => {
    const s = standing([win(1, { held: 2, control: [copy(-20, 0, 0)] }), win(2, { held: 0 })]);
    expect(s?.control).toBeNull();
    expect(s?.tally).toBeNull();
  });

  it('badges every window tied for the top, and none when every window ties', () => {
    const top = standing([win(1, { held: 2 }), win(2, { held: 2 }), win(3, { held: 1 })]);
    expect(top?.tiedOthers).toBe(1);
    expect(top?.badge.size).toBe(2);
    const all = standing([win(1, { held: 2 }), win(2, { held: 2 })]);
    expect(all?.kind).toBe('same');
    expect(all?.badge.size).toBe(0);
    expect(standing([win(1, { held: 2 })])?.kind).toBe('best');
  });

  it('is null when no window tried a rule', () => {
    expect(standing([win(1, { held: 0, tried: 0 }), win(2)])).toBeNull();
  });
});

describe('the rules of one window', () => {
  const t = (id: string, rules: unknown[], name = id) => ({
    id,
    kind: 'western.transit_to_angle',
    tradition: 'western',
    name: { en: `Technique ${name}`, 'zh-CN': `技法 ${name}` },
    enabled_default: false,
    requires: ['kernel.angles'],
    orb_by_precision: { day: 1, month: 1.5, year: 2 },
    rules,
    source: `Source of ${id}`,
  });
  const rule = (id: string, event: string, extra: Record<string, unknown> = {}) => ({
    id,
    event,
    significators: ['planet:venus'],
    label: { en: `Rule ${id}`, 'zh-CN': `规则 ${id}` },
    ...extra,
  });
  const question = (id: string) => ({
    id,
    category: 'events',
    strength: 'soft',
    predicate: { kind: 'technique_rule', technique: 'ta' },
    repeat: 3,
    reliability: 0.6,
    effort: 3,
    text: { en: `Date of ${id}`, 'zh-CN': `${id} 的日期` },
    why: { en: 'x' },
  });
  const pack = QuestionPack.parse({
    ref: 'rules-test@1.0.0',
    hash: '0123456789abcdef',
    name: { en: 'Rules pack' },
    questions: [question('marriage'), question('child_birth'), question('divorce')],
    techniques: [
      t('ta', [
        rule('m1', 'marriage'),
        rule('m2', 'marriage', {
          source: 'Own source of m2',
          significators: ['planet:mars', 'gender:male'],
        }),
        rule('c1', 'child_birth'),
      ]),
      t('tb', [rule('x1', 'divorce')]),
    ],
    schools: [],
    default_school: null,
    margins: {},
    warnings: [],
  });
  const ev = (category: EventCategory, date: string, extra: object = {}) => ({
    state: 'answered' as const,
    value: { kind: 'event' as const, category, date },
    answered_at: '2026-11-12T10:00:00+08:00',
    history: [],
    ...extra,
  });
  const settings = (over: object = {}) =>
    CaseSettings.parse({ soft: { enabled: true, techniques: ['ta', 'tb'] }, ...over });
  const chain = ['en'];

  it('lists, per dated event, the rules of the ticked techniques that list its category, with pack names and sources', () => {
    const groups = ruleGroups({
      answers: {
        marriage: ev('marriage', '2015-06'),
        'marriage#2': ev('marriage', '2019'),
        divorce: ev('divorce', '2020'),
      },
      settings: settings(),
      pack,
      chain,
    });
    // In the pack's question order (marriage, child_birth, divorce), as the Life events step lists them, not by the answer key.
    expect(groups.map((g) => [g.key, g.label, g.date, g.items.length])).toEqual([
      ['marriage', 'Date of marriage', '2015-06', 2],
      ['marriage#2', 'Date of marriage #2', '2019', 2],
      ['divorce', 'Date of divorce', '2020', 1],
    ]);
    const m = groups.find((g) => g.key === 'marriage');
    expect(m?.items.map((i) => [i.technique, i.rule, i.source, i.gender])).toEqual([
      ['Technique ta', 'Rule m1', 'Source of ta', null],
      ['Technique ta', 'Rule m2', 'Own source of m2', 'male'],
    ]);
  });

  it('leaves out an ignored event, a guess, a technique not ticked and an event no ticked rule lists', () => {
    const answers = {
      marriage: ev('marriage', '2015-06'),
      'marriage#2': ev('marriage', '2019', { confidence: 'guess' }),
      child_birth: ev('child_birth', '2010'),
    };
    const g = ruleGroups({
      answers,
      settings: settings({
        ignored_answers: ['child_birth'],
        soft: { enabled: true, techniques: ['ta'] },
      }),
      pack,
      chain,
    });
    expect(g.map((x) => x.key)).toEqual(['marriage']);
    expect(datedEvents({ answers, settings: settings(), pack })).toHaveLength(2);
    expect(datedEvents({ answers, settings: settings(), pack: null })).toEqual([]);
    expect(
      ruleGroups({
        answers: { divorce: ev('divorce', '2020') },
        settings: settings({ soft: { enabled: true, techniques: ['ta'] } }),
        pack,
        chain,
      }),
    ).toEqual([]);
  });

  const groups: RuleGroup[] = [
    {
      key: 'a',
      label: 'A',
      date: '2015',
      items: [
        { technique: 't', rule: 'r1', source: 's', gender: null },
        { technique: 't', rule: 'r2', source: 's', gender: 'male' },
      ],
    },
  ];
  const fem = [V];
  const both = [V, { ...V, gender: 'male' as const }];

  it('lists for a window only the rules a variant of it tries: a rule naming a gender needs that gender', () => {
    expect(applicable(groups, fem)[0]?.items.map((i) => i.rule)).toEqual(['r1']);
    expect(applicable(groups, both)[0]?.items.map((i) => i.rule)).toEqual(['r1', 'r2']);
    const onlyMale: RuleGroup[] = [
      {
        key: 'b',
        label: 'B',
        date: '2016',
        items: [{ technique: 't', rule: 'r3', source: 's', gender: 'male' }],
      },
    ];
    expect(applicable(onlyMale, fem)).toEqual([]);
  });

  it('says held or not held only where the count leaves no choice, else counted', () => {
    // a female variant tries one of the two rules (the other names male): expected tried is 1
    expect(ruleState(fem, { held: 0, tried: 1 }, groups)).toBe('not_held');
    expect(ruleState(fem, { held: 1, tried: 1 }, groups)).toBe('held');
    // both genders: 1 + 2 = 3
    expect(ruleState(both, { held: 0, tried: 3 }, groups)).toBe('not_held');
    expect(ruleState(both, { held: 2, tried: 3 }, groups)).toBe('counted');
    // fewer tried than listed (a rule was not testable): no line may claim an outcome
    expect(ruleState(both, { held: 0, tried: 2 }, groups)).toBe('counted');
    expect(ruleState(fem, { held: 0, tried: 0 }, groups)).toBe('none');
  });
  // ---- the exact lines (MRE.6 D)
  const REFS = [
    { answer: 'marriage', technique: 'ta', rule: 'm1' },
    { answer: 'marriage', technique: 'ta', rule: 'm2' },
    { answer: 'marriage#2', technique: 'ta', rule: 'm1' },
    { answer: 'marriage#2', technique: 'ta', rule: 'm2' },
  ];
  const dated = () =>
    ruleGroups({
      answers: { marriage: ev('marriage', '2015-06'), 'marriage#2': ev('marriage', '2019') },
      settings: settings(),
      pack,
      chain,
    });

  it("words, per dated event, each rule that was tried as held or not held, from the result's own lists", () => {
    const w = win(1, { held: 2, tried: 3, held_rules: [0, 3], untried_rules: [2] });
    const lines = ruleLines({ window: w, rules: REFS, groups: dated(), pack, chain });
    expect(lines?.map((g) => [g.key, g.label, g.date])).toEqual([
      ['marriage', 'Date of marriage', '2015-06'],
      ['marriage#2', 'Date of marriage #2', '2019'],
    ]);
    // marriage: m1 held, m2 did not; marriage#2: m1 was not tried (left out), m2 held
    expect(lines?.[0]?.lines.map((l) => [l.rule, l.source, lineState(l)])).toEqual([
      ['Rule m1', 'Source of ta', 'held'],
      ['Rule m2', 'Own source of m2', 'not_held'],
    ]);
    expect(lines?.[1]?.lines.map((l) => [l.rule, lineState(l)])).toEqual([['Rule m2', 'held']]);
  });

  it('says held in some variants where a window fits two genders and the rule held in one', () => {
    const w = win(1, { held: 1, tried: 4, held_rules: [0] }, [V, { ...V, gender: 'male' }]);
    const lines = ruleLines({ window: w, rules: REFS.slice(0, 2), groups: dated(), pack, chain });
    const m1 = lines?.[0]?.lines[0];
    expect(m1).toMatchObject({ held: 1, tried: 2 });
    expect(lineState(m1 as NonNullable<typeof m1>)).toBe('some');
    expect(lines?.[0]?.lines[1]).toMatchObject({ held: 0, tried: 2 });
  });

  it('is null where the window or the result has no rule data, so the counts are worded instead', () => {
    const counted = win(1, { held: 1, tried: 3 });
    expect(ruleLines({ window: counted, rules: REFS, groups: dated(), pack, chain })).toBeNull();
    const listed = win(1, { held: 0, tried: 3, held_rules: [] });
    expect(
      ruleLines({ window: listed, rules: undefined, groups: dated(), pack, chain }),
    ).toBeNull();
    expect(ruleLines({ window: win(1), rules: REFS, groups: dated(), pack, chain })).toBeNull();
  });

  it('leaves out a rule the pack no longer has and an event the table does not list', () => {
    const w = win(1, { held: 2, tried: 2, held_rules: [0, 1] });
    const gone = [
      { answer: 'marriage', technique: 'gone', rule: 'm1' },
      REFS[1] as (typeof REFS)[number],
    ];
    const lines = ruleLines({ window: w, rules: gone, groups: dated(), pack, chain });
    expect(lines?.map((g) => g.key)).toEqual(['marriage']);
    expect(lines?.[0]?.lines.map((l) => l.rule)).toEqual(['Rule m2']);
  });
});
