import { describe, expect, it } from 'vitest';
import { buildTzSegments } from '../civil/index.js';
import {
  degrade,
  falseFact,
  type GoldenPerson,
  goldenEntry,
  goldenPack,
  goldenPeople,
  permute,
} from '../testing/golden.js';
import { mulberry32 } from '../testing/prng.js';
import {
  type AnswerEntry,
  type AnswersMap,
  type AnswerValue,
  CaseSettings,
  type CivilVariant,
  type DeriveInput,
  DeriveResult,
  type DeriveStage,
  JOB_PHASES,
  type Progress,
  type RunHooks,
  type TimeWindow,
} from '../types.js';
import { derive } from './derive.js';
import { DeriveError } from './error.js';
import { canonicalJson, deriveInputHash } from './hash.js';
import { buildDeriveInput } from './input.js';

const DAY = 86_400_000;
const people = goldenPeople(4);
const KL = people[0] as GoldenPerson; // 1982-01-01 01:15, Kuala Lumpur, the day the clocks moved
const SHANGHAI = people[1] as GoldenPerson; // 1988-07-15, summer time
const HAMMERFEST = people[2] as GoldenPerson; // 70 N

const dayOf = (p: GoldenPerson, pad: number) => {
  const d = (n: number) =>
    new Date(Date.parse(`${p.local.slice(0, 10)}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
  return { from: d(-pad), to: d(pad), entered_as: 'solar' as const };
};
const tzFor = (p: GoldenPerson) => ({
  source: { kind: 'server' as const },
  places: {
    p1: buildTzSegments(p.place.tz, Date.UTC(1899, 11, 1), Date.UTC(2031, 5, 1)),
  },
});

interface Over {
  keys?: readonly string[];
  order?: readonly string[];
  answers?: AnswersMap;
  settings?: Partial<CaseSettings> & { range?: CaseSettings['range'] };
  places?: boolean;
  stage?: DeriveStage;
  tweak?: (i: DeriveInput) => DeriveInput;
}
function inputFor(p: GoldenPerson, o: Over = {}): DeriveInput {
  const settings = CaseSettings.parse({
    range: dayOf(p, 30),
    places: o.places === false ? [] : [p.place],
    gender: p.gender,
    ...o.settings,
  });
  const base = buildDeriveInput({
    stage: o.stage ?? 'hard',
    runner: 'browser-worker',
    settings,
    answers: o.answers ?? degrade(p, o.keys ?? [], o.order),
    pack: goldenPack(),
    tz: tzFor(p),
  });
  return o.tweak ? o.tweak(base) : base;
}
const hooksOf = () => {
  const events: Progress[] = [];
  let checkpoints = 0;
  const hooks: RunHooks = {
    progress: (p) => events.push(p),
    checkpoint: async () => {
      checkpoints += 1;
    },
  };
  return { hooks, events, count: () => checkpoints };
};
const inside = (ws: readonly TimeWindow[], t: number) => ws.some((w) => w.start <= t && t < w.end);
const entryOf = (value: AnswerValue, extra: Partial<AnswerEntry> = {}): AnswerEntry => ({
  ...goldenEntry(value),
  ...extra,
});

describe('derive: the truth stays in', () => {
  it('Kuala Lumpur on the day the clocks moved: the true instant is in a window, and the result is a valid DeriveResult', async () => {
    const input = inputFor(KL, {
      keys: ['pillar_year', 'pillar_month', 'pillar_day', 'hour_branch'],
    });
    const r = await derive(input);
    expect(DeriveResult.safeParse(r).success).toBe(true);
    expect(r.windows_total).toBeGreaterThan(0);
    expect(inside(r.windows, KL.instant)).toBe(true);
    expect(r.input_hash).toBe(deriveInputHash(input));
    expect(r.measure_after.total_ms).toBeLessThan(r.measure_before.total_ms);
    expect(r.audit.map((a) => a.role)).toEqual(['pruned', 'pruned', 'pruned', 'pruned']);
    expect(r.low_input.state).toBe('ok');
    expect(r.conflicts).toEqual([]);
    // The wall clock of the window is the person's clock, and the offset is the one in force that morning.
    const w = r.windows.find((x) => x.start <= KL.instant && KL.instant < x.end) as TimeWindow;
    expect((w.local[0]?.from ?? '') <= KL.local && KL.local < (w.local[0]?.to ?? '')).toBe(true);
    expect(w.local[0]?.offset_s).toBe(8 * 3600);
    expect(w.supported_by).toEqual(['hour_branch', 'pillar_day', 'pillar_month', 'pillar_year']);
  });

  it('Shanghai in summer time (UTC+9): the clock facts follow the zone, not UTC+8', async () => {
    const input = inputFor(SHANGHAI, {
      keys: ['pillar_day', 'hour_branch', 'clock_span', 'weekday'],
      settings: { range: dayOf(SHANGHAI, 10) },
    });
    const r = await derive(input);
    expect(inside(r.windows, SHANGHAI.instant)).toBe(true);
    expect(r.windows[0]?.local[0]?.offset_s).toBe(9 * 3600);
  });

  it('a printed 八字 with a range and no place derives with UTC+8 clocks', async () => {
    const input = inputFor(KL, {
      places: false,
      keys: ['pillar_year', 'pillar_month', 'pillar_day', 'hour_branch'],
    });
    const r = await derive(input);
    expect(inside(r.windows, KL.instant)).toBe(true);
    for (const w of r.windows) {
      expect(w.variants.every((v) => v.place === null)).toBe(true);
      expect(w.local.every((l) => l.place === null && l.offset_s === 8 * 3600)).toBe(true);
    }
    expect(r.low_input.missing).toEqual([]);
  });

  it('a window lists every variant that fits it (two civil rules that agree share the window)', async () => {
    const civil: CivilVariant[] = [
      { id: 'tz', kind: 'tz_rule' },
      { id: 'fix', kind: 'manual_offset', minutes: 480 },
    ];
    const input = inputFor(KL, {
      keys: ['pillar_day', 'hour_branch'],
      settings: { civil, gender: 'unknown' },
    });
    const r = await derive(input);
    const w = r.windows.find((x) => x.start <= KL.instant && KL.instant < x.end) as TimeWindow;
    // Both rules read UTC+8 here; the 子 hour of the day pillar splits by gender only for 起运, which is not asked.
    expect(w.variants.map((v) => `${v.civil}/${v.gender}`)).toEqual([
      'fix/female',
      'fix/male',
      'tz/female',
      'tz/male',
    ]);
    expect(w.local.map((l) => l.civil)).toEqual(['fix', 'tz']);
  });

  it('a 起运 age separates the genders: only the right one is in the window', async () => {
    const input = inputFor(KL, {
      keys: ['pillar_year', 'pillar_month', 'yun_age'],
      settings: { gender: 'unknown' },
    });
    const r = await derive(input);
    const w = r.windows.find((x) => x.start <= KL.instant && KL.instant < x.end) as TimeWindow;
    expect(w.variants.map((v) => v.gender)).toEqual([KL.gender]);
  });
});

describe('derive: low input never errors and never blocks', () => {
  const lowOf = async (keys: string[], over: Over = {}) => {
    const r = await derive(inputFor(KL, { keys, settings: { range: null }, ...over }));
    expect(DeriveResult.safeParse(r).success).toBe(true);
    expect(r.windows).toEqual([]);
    expect(r.windows_total).toBe(0);
    return r;
  };
  it('nothing at all (a place and a gender only)', async () => {
    const r = await lowOf([]);
    expect(r.low_input.state).toBe('nothing');
    expect(r.low_input.missing).toEqual(['range']);
    expect(r.low_input.offer_whole_span).toBe(true);
    expect(r.low_input.axes).toEqual({ date_days: null, time_of_day_minutes: 1440 });
    expect(r.low_input.bounding_questions).toEqual(['date_span']);
    expect(r.next_questions.map((q) => q.question)).toEqual(['date_span']);
  });
  it('a 时辰 only: the time of day narrows, the date stays open', async () => {
    const r = await lowOf(['hour_branch']);
    expect(r.low_input.state).toBe('time_axis_only');
    expect(r.low_input.axes.time_of_day_minutes).toBe(120);
  });
  it('a clock span only narrows the time axis by its length', async () => {
    const r = await lowOf(['clock_span']);
    expect(r.low_input.state).toBe('time_axis_only');
    expect(r.low_input.axes.time_of_day_minutes).toBe(90);
  });
  it('a weekday only, or a Moon sign, is a date-axis fact', async () => {
    expect((await lowOf(['weekday'])).low_input.state).toBe('date_axis_only');
    expect((await lowOf(['weekday', 'lunar_date'])).low_input.state).toBe('date_axis_only');
  });
  it('a pillar, a 生肖 or a mix cannot bound the search', async () => {
    expect((await lowOf(['pillar_year'])).low_input.state).toBe('no_range');
    expect((await lowOf(['zodiac_animal'])).low_input.state).toBe('no_range');
    expect((await lowOf(['hour_branch', 'weekday'])).low_input.state).toBe('no_range');
  });
  it('an answer that needs a place says so when there is none', async () => {
    const r = await lowOf(['sun_state'], { places: false });
    expect(r.low_input.missing).toEqual(['range', 'place']);
  });
  it('a "think so" age alone does not bound the search (only a certain one does)', async () => {
    const answers = {
      date_span: entryOf(
        { kind: 'age_now', years: 40, as_of: '2022-01-01' },
        { confidence: 'think_so' },
      ),
    };
    const r = await derive(inputFor(KL, { answers, settings: { range: null } }));
    expect(r.low_input.state).toBe('no_range');
    expect(r.low_input.bounding_questions).toEqual([]);
  });
  it('a certain year is a range: it runs at once', async () => {
    const answers = { date_span: entryOf({ kind: 'year_range', from_year: 1982, to_year: 1982 }) };
    const r = await derive(inputFor(KL, { answers, settings: { range: null } }));
    expect(r.low_input.state).toBe('ok');
    expect(r.low_input.axes.date_days).toBe(365);
    expect(r.measure_before.days).toBe(365);
    expect(inside(r.windows, KL.instant)).toBe(true);
  });
  it('ignored and unavailable answers are still listed in the audit', async () => {
    const input = inputFor(KL, { keys: ['pillar_year', 'moon_sign'], settings: { range: null } });
    const hobbled = {
      ...input,
      capabilities: input.capabilities.filter((c) => c !== 'ephemeris.astronomy'),
    };
    const r = await derive({
      ...hobbled,
      settings: { ...hobbled.settings, ignored_answers: ['pillar_year'] },
    });
    expect(r.audit.map((a) => [a.answer, a.role])).toEqual([
      ['pillar_year', 'ignored'],
      ['moon_sign', 'unavailable'],
    ]);
  });
});

describe('derive: audit, inert answers, capabilities', () => {
  it('a guess ranks only; an ignored answer keeps its value but does nothing', async () => {
    const answers = degrade(KL, ['pillar_day', 'hour_branch', 'weekday']);
    answers.weekday = entryOf(KL.facts.weekday as AnswerValue, { confidence: 'guess' });
    const input = inputFor(KL, { answers, settings: { ignored_answers: ['hour_branch'] } });
    const r = await derive(input);
    const by = Object.fromEntries(r.audit.map((a) => [a.answer, a]));
    expect(by.weekday).toMatchObject({ role: 'inert', reason: 'guess' });
    expect(by.hour_branch?.role).toBe('ignored');
    expect(by.hour_branch?.before).toEqual(by.hour_branch?.after);
    expect(by.pillar_day?.role).toBe('pruned');
  });

  it('the Ascendant above 66.5 N is set aside with its reason, never pruned', async () => {
    const answers = degrade(HAMMERFEST, ['pillar_day']);
    answers.asc_sign = entryOf({ kind: 'sign', sign: 3 });
    const r = await derive(inputFor(HAMMERFEST, { answers }));
    expect(r.audit.find((a) => a.answer === 'asc_sign')).toMatchObject({
      role: 'inert',
      reason: 'polar_latitude',
    });
    expect(inside(r.windows, HAMMERFEST.instant)).toBe(true);
  });

  it('a Sun fact without a place is inert for want of a place', async () => {
    const answers = { sun_state: entryOf({ kind: 'choice', option: 'dark' }) };
    const r = await derive(inputFor(KL, { answers, places: false }));
    expect(r.audit[0]).toMatchObject({ role: 'inert', reason: 'no_place' });
    expect(r.low_input.missing).toEqual(['place']);
  });

  it('a question the runner cannot serve is listed unavailable with its capability, and prunes nothing', async () => {
    const full = inputFor(KL, { keys: ['pillar_day', 'moon_sign'] });
    const input = {
      ...full,
      capabilities: full.capabilities.filter((c) => c !== 'ephemeris.astronomy'),
    };
    const r = await derive(input);
    expect(r.unavailable).toEqual([
      {
        what: 'question',
        id: 'moon_sign',
        requires: 'ephemeris.astronomy',
        reason: 'no_runner_provides',
      },
    ]);
    expect(r.audit.find((a) => a.answer === 'moon_sign')).toMatchObject({
      role: 'unavailable',
      requires: 'ephemeris.astronomy',
    });
    expect(r.capabilities_used).not.toContain('ephemeris.astronomy');
    expect(inside(r.windows, KL.instant)).toBe(true);
  });

  it('an answer of a kind the question no longer takes is inert, not fatal', async () => {
    const answers = { weekday: entryOf({ kind: 'clock', from: '08:00' }) };
    const r = await derive(inputFor(KL, { answers }));
    expect(r.audit[0]).toMatchObject({ role: 'inert', reason: 'value_refused' });
  });
});

describe('derive: determinism', () => {
  const keys = ['pillar_year', 'pillar_month', 'pillar_day', 'hour_branch', 'weekday'];
  it('the same answers in any key order give byte-identical output', async () => {
    const next = mulberry32(7);
    const first = canonicalJson(await derive(inputFor(KL, { keys })));
    for (let i = 0; i < 4; i++) {
      const order = permute(keys, next);
      expect(canonicalJson(await derive(inputFor(KL, { keys, order })))).toBe(first);
    }
  });
  it('skipped, unknown and declined answers are byte-identical; cleared differs only in what may be asked again', async () => {
    const run = async (state?: 'skipped' | 'unknown' | 'declined' | 'cleared') => {
      const answers = degrade(KL, ['pillar_day', 'hour_branch']);
      if (state) answers.weekday = { state, answered_at: '2026-11-12T00:00:00Z', history: [] };
      return derive(inputFor(KL, { answers }));
    };
    const [skipped, unknown, declined, cleared, absent] = await Promise.all([
      run('skipped'),
      run('unknown'),
      run('declined'),
      run('cleared'),
      run(),
    ]);
    expect(canonicalJson(unknown)).toBe(canonicalJson(skipped));
    expect(canonicalJson(declined)).toBe(canonicalJson(skipped));
    expect(canonicalJson(cleared)).toBe(canonicalJson(absent));
    const evidence = ({ next_questions, settle, ...rest }: DeriveResult) => canonicalJson(rest);
    expect(evidence(cleared)).toBe(evidence(skipped));
    expect(skipped.next_questions.map((q) => q.question)).not.toContain('weekday');
    expect(skipped.audit.map((a) => a.answer)).not.toContain('weekday');
  });
  it('the same input twice is the same bytes', async () => {
    const input = inputFor(KL, { keys });
    expect(canonicalJson(await derive(input))).toBe(canonicalJson(await derive(input)));
  });
});

describe('derive: progress, checkpoints, cancel, refusals', () => {
  it('reports phases in order, never with a total of 0, never past the total, and checkpoints', async () => {
    const h = hooksOf();
    await derive(
      inputFor(KL, {
        keys: ['weekday', 'pillar_year', 'pillar_day', 'sun_state', 'moon_sign'],
        settings: { range: dayOf(KL, 400) },
      }),
      h.hooks,
    );
    const seen = [...new Set(h.events.map((e) => e.phase))];
    expect(seen).toEqual(['prepare', 'tz', 'pillars', 'sun', 'angles', 'intersect', 'questions']);
    expect(seen.map((p) => JOB_PHASES.indexOf(p))).toEqual(
      [...seen.map((p) => JOB_PHASES.indexOf(p))].sort((a, b) => a - b),
    );
    for (const e of h.events) {
      expect(e.total).toBeGreaterThan(0);
      expect(e.done).toBeLessThanOrEqual(e.total);
    }
    for (const phase of seen) {
      const last = h.events.filter((e) => e.phase === phase).at(-1);
      expect(last?.done).toBe(last?.total);
    }
    expect(h.count()).toBeGreaterThanOrEqual(seen.length);
  });
  it('a phase the case does not need is skipped', async () => {
    const h = hooksOf();
    await derive(inputFor(KL, { keys: ['pillar_day'] }), h.hooks);
    expect([...new Set(h.events.map((e) => e.phase))]).toEqual([
      'prepare',
      'pillars',
      'intersect',
      'questions',
    ]);
  });
  it('a long job checkpoints inside a phase, not only between phases', async () => {
    const h = hooksOf();
    const input = inputFor(KL, {
      keys: ['sun_state'],
      settings: { range: dayOf(KL, 1000) },
    });
    await derive(input, h.hooks);
    const sun = h.events.filter((e) => e.phase === 'sun');
    expect(sun.length).toBeGreaterThan(3);
  });
  it('a hook that is already cancelled stops the job with its code', async () => {
    const hooks: RunHooks = {
      progress: () => {},
      checkpoint: async () => {
        throw new DeriveError('CANCELLED');
      },
    };
    await expect(derive(inputFor(KL, { keys: ['pillar_day'] }), hooks)).rejects.toMatchObject({
      code: 'CANCELLED',
    });
  });
  it('a job cancelled midway stops at the next checkpoint', async () => {
    let n = 0;
    const hooks: RunHooks = {
      progress: () => {},
      checkpoint: async () => {
        if (++n === 4) throw new DeriveError('CANCELLED');
      },
    };
    await expect(
      derive(
        inputFor(KL, {
          keys: ['pillar_day', 'sun_state', 'weekday'],
          settings: { range: dayOf(KL, 500) },
        }),
        hooks,
      ),
    ).rejects.toMatchObject({ code: 'CANCELLED' });
  });
  it('a range outside the measured span, an invalid input and too little zone data are INPUT_INVALID', async () => {
    const out = inputFor(KL, {
      settings: { range: { from: '1850-01-01', to: '1860-01-01', entered_as: 'solar' } },
    });
    await expect(derive(out)).rejects.toMatchObject({ code: 'INPUT_INVALID' });
    await expect(
      derive({ ...inputFor(KL), stage: 'nope' } as unknown as DeriveInput),
    ).rejects.toMatchObject({
      code: 'INPUT_INVALID',
    });
    const thin = inputFor(KL, {
      tweak: (i) => ({
        ...i,
        tz: {
          ...i.tz,
          places: {
            p1: i.tz.places.p1?.slice(0, 1).map((s) => ({ ...s, to: s.from + DAY })) ?? [],
          },
        },
      }),
    });
    await expect(derive(thin)).rejects.toMatchObject({ code: 'INPUT_INVALID' });
  });
  it('an error names no case data', async () => {
    const out = inputFor(KL, {
      settings: { range: { from: '1850-01-01', to: '1860-01-01', entered_as: 'solar' } },
    });
    const e = (await derive(out).catch((x: unknown) => x)) as DeriveError;
    expect(e.message).not.toMatch(/1850|Kuala|p1/);
  });
});

describe('derive: windows', () => {
  it('lists at most the limit and counts the rest', async () => {
    const input = inputFor(KL, { keys: ['weekday'], settings: { range: dayOf(KL, 200) } });
    const full = await derive(input);
    expect(full.windows_total).toBeGreaterThan(40);
    const cut = await derive({ ...input, limits: { ...input.limits, max_listed_windows: 10 } });
    expect(cut.windows).toHaveLength(10);
    expect(cut.windows_total).toBe(full.windows_total);
    expect(cut.windows).toEqual(full.windows.slice(0, 10));
    expect(full.windows.map((w) => w.start)).toEqual(
      [...full.windows.map((w) => w.start)].sort((a, b) => a - b),
    );
    expect(full.windows.every((w) => w.id === `${w.start}-${w.end}`)).toBe(true);
  });
});

describe('derive: a contradiction is named, not an empty list', () => {
  const full = ['pillar_year', 'pillar_month', 'pillar_day', 'hour_branch'] as const;
  it('a wrong weekday beside true pillars: the finder names it, and ignoring it restores the truth', async () => {
    const answers = degrade(KL, full);
    const f = falseFact(KL);
    answers[f.key] = f.entry;
    const input = inputFor(KL, { answers });
    const r = await derive(input);
    expect(r.windows_total).toBe(0);
    expect(r.measure_after.total_ms).toBe(0);
    expect(r.conflicts.length).toBeGreaterThan(0);
    expect(r.conflicts[0]?.answers).toContain('weekday');
    expect(r.conflicts[0]?.likely_causes).toContain('memory');
    // "Ignore this answer" restores the windows.
    const ignored = await derive({
      ...input,
      settings: { ...input.settings, ignored_answers: ['weekday'] },
    });
    expect(inside(ignored.windows, KL.instant)).toBe(true);
    expect(ignored.audit.find((a) => a.answer === 'weekday')?.role).toBe('ignored');
  });
  it('two certain date answers that disagree are a conflict, not a crash', async () => {
    const answers = {
      date_span: entryOf({ kind: 'year_range', from_year: 1982, to_year: 1982 }),
      date_b: entryOf({ kind: 'year_range', from_year: 1990, to_year: 1990 }),
    };
    const pack = goldenPack();
    const q = pack.questions.find((x) => x.id === 'date_span');
    const withTwo = {
      ...inputFor(KL, { answers, settings: { range: null } }),
      pack: {
        ...pack,
        questions: [...pack.questions, { ...(q as NonNullable<typeof q>), id: 'date_b' }],
      },
    };
    const r = await derive(withTwo);
    expect(r.windows_total).toBe(0);
    expect(r.conflicts[0]?.answers.sort()).toEqual(['date_b', 'date_span']);
  });
  it('a different school is named as a likely cause (年柱 at 立春 against 生肖 at the new year)', async () => {
    // Someone born between 立春 and 正月初一 has a 年柱 of one year and the 生肖 of the next; a case that reads the 年柱 at the new
    // year cannot hold both, while the pack's own school (立春) does.
    const gap = goldenPeople(120).find((x) => x.zodiac_gap) as GoldenPerson;
    expect(gap).toBeDefined();
    const lny = {
      id: 'lny',
      late_zi_next_day: true,
      true_solar_time: false,
      year_divide: 'lunar_new_year' as const,
    };
    const input = inputFor(gap, {
      keys: ['pillar_year', 'zodiac_animal'],
      settings: { schools: [lny] },
    });
    const r = await derive(input);
    expect(r.windows_total).toBe(0);
    expect(r.conflicts[0]?.answers).toEqual(['pillar_year', 'zodiac_animal']);
    expect(r.conflicts[0]?.likely_causes).toEqual(['memory', 'school']);
    // The pack's school has them both.
    const common = await derive(inputFor(gap, { keys: ['pillar_year', 'zodiac_animal'] }));
    expect(inside(common.windows, gap.instant)).toBe(true);
  });
  it('a case with only a mean-time rule and no place has no variant to search', async () => {
    const civil: CivilVariant[] = [{ id: 'mean', kind: 'lmt' }];
    await expect(
      derive(inputFor(KL, { places: false, settings: { civil } })),
    ).rejects.toMatchObject({
      code: 'INPUT_INVALID',
    });
  });
});

describe('derive: the soft stage seam', () => {
  it('returns the given windows with their time ranges untouched, lists unavailable techniques, asks nothing', async () => {
    const hard = await derive(inputFor(KL, { keys: ['pillar_day', 'hour_branch'] }));
    const input = inputFor(KL, {
      stage: 'soft',
      keys: ['pillar_day', 'hour_branch'],
      tweak: (i) => ({
        ...i,
        windows: hard.windows,
        technique_ids: ['nope_swiss'],
        pack: {
          ...i.pack,
          techniques: [
            {
              id: 'nope_swiss',
              kind: 'western.transit_to_angle',
              tradition: 'western',
              name: { en: 'x' },
              enabled_default: false,
              requires: ['ephemeris.swiss'],
              orb_by_precision: { day: 1, month: 2, year: 3 },
              rules: [],
              source: 'test',
            },
          ],
        },
      }),
    });
    const r = await derive(input);
    expect(r.stage).toBe('soft');
    expect(r.windows.map((w) => [w.start, w.end])).toEqual(
      hard.windows.map((w) => [w.start, w.end]),
    );
    expect(r.unavailable).toEqual([
      {
        what: 'technique',
        id: 'nope_swiss',
        requires: 'ephemeris.swiss',
        reason: 'no_runner_provides',
      },
    ]);
    expect(r.next_questions).toEqual([]);
    expect(r.measure_after).toEqual(r.measure_before);
    expect(DeriveResult.safeParse(r).success).toBe(true);
  });
  it('a technique the pack does not have is an invalid input', async () => {
    const input = inputFor(KL, {
      stage: 'soft',
      tweak: (i) => ({ ...i, technique_ids: ['ghost'], windows: [] }),
    });
    await expect(derive(input)).rejects.toMatchObject({ code: 'INPUT_INVALID' });
  });
});
