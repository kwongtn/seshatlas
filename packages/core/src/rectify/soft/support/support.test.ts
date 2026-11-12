import { describe, expect, it } from 'vitest';
import { engineLongitude } from '../../../providers/ephemeris-astronomy.js';
import { ascMc } from '../../angles/index.js';
import { buildTzSegments } from '../../civil/index.js';
import { derive } from '../../engine/derive.js';
import { DeriveError } from '../../engine/error.js';
import { buildDeriveInput } from '../../engine/input.js';
import { combosOf } from '../../engine/plan.js';
import { runSoftStage } from '../../engine/soft-stage.js';
import { degrade, goldenPack, goldenPeople } from '../../testing/golden.js';
import { mulberry32 } from '../../testing/prng.js';
import {
  type AnswerEntry,
  type AnswersMap,
  CaseSettings,
  type DeriveInput,
  DeriveResult,
  EVENT_CATEGORIES,
  type Place,
  type Progress,
  type PruneInput,
  type QuestionPack,
  type RunHooks,
  type RunnerKind,
  type SoftEvaluation,
  type Technique,
  TimeWindow,
  type VariantKey,
} from '../../types.js';
import { NO_CHARTS } from '../ziwei/index.js';
import {
  CONTROL_SHIFTS_MIN,
  foldOutcomes,
  HOLDOUT_MIN_EVENTS,
  holdoutStable,
  type RuleOutcome,
  ruleCounts,
  type ScoreEnv,
  scoreWindow,
  shiftedWindow,
  softPredicates,
} from './index.js';

const DAY = 86_400_000;
const MIN = 60_000;
const words = { en: 'Text' };
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const norm360 = (x: number) => ((x % 360) + 360) % 360;
const wrap180 = (x: number) => norm360(x + 180) - 180;
const NO_HOOKS: RunHooks = { progress: () => {}, checkpoint: () => Promise.resolve() };

const PLACE: Place = { id: 'p1', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' };
const V: VariantKey = { civil: 'tz', school: 'common', gender: 'female', place: 'p1' };
const FOREVER = [{ from: -2_000_000_000_000, to: 4_000_000_000_000, offset_s: 28_800 }];

const technique = (over: Partial<Technique> = {}): Technique => ({
  id: 'tech_w',
  kind: 'western.transit_to_angle',
  tradition: 'western',
  name: words,
  enabled_default: false,
  requires: ['kernel.angles', 'ephemeris.astronomy'],
  orb_by_precision: { day: 1, month: 1.5, year: 2 },
  rules: [
    {
      id: 'r_marriage',
      event: 'marriage',
      significators: ['planet:saturn', 'angle:asc', 'aspect:conjunction'],
      label: words,
    },
  ],
  source: 'a test',
  ...over,
});
const ZIWEI = technique({
  id: 'tech_z',
  kind: 'ziwei.liunian_sihua',
  tradition: 'ziwei',
  requires: ['chart.ziwei'],
  orb_by_precision: { day: 3, month: 15, year: 30 },
  rules: [
    { id: 'z_spouse', event: 'marriage', significators: ['palace:spouse'], label: words },
    { id: 'z_career', event: 'marriage', significators: ['palace:career'], label: words },
  ],
});
const BAZI = technique({
  id: 'tech_b',
  kind: 'bazi.dayun_liunian',
  tradition: 'bazi',
  requires: ['kernel.pillars'],
  orb_by_precision: { day: 1, month: 3, year: 7 },
  rules: [
    'friend',
    'rob_wealth',
    'eating_god',
    'hurting_officer',
    'indirect_wealth',
    'direct_wealth',
    'seven_killings',
    'direct_officer',
    'indirect_seal',
    'direct_seal',
  ].map((g) => ({
    id: `b_${g}`,
    event: 'marriage' as const,
    significators: [`ten_god:${g}`],
    label: words,
  })),
});

const packOf = (techniques: Technique[], base: QuestionPack | null = null): QuestionPack => {
  const b = base ?? {
    ref: 'soft-test@1.0.0',
    hash: '0123456789abcdef',
    name: words,
    questions: [],
    techniques: [],
    schools: [],
    default_school: null,
    margins: {},
    warnings: [],
  };
  return {
    ...b,
    questions: [
      ...b.questions,
      ...techniques.slice(0, 1).map((t) => ({
        id: 'marriage',
        category: 'events' as const,
        strength: 'soft' as const,
        predicate: { kind: 'technique_rule' as const, technique: t.id },
        repeat: 20,
        reliability: 0.6,
        effort: 3,
        text: words,
        why: words,
      })),
    ],
    techniques,
  };
};

const at = '2026-11-12T10:00:00+08:00';
const marriage = (date: string, extra: Partial<AnswerEntry> = {}): AnswerEntry => ({
  state: 'answered',
  value: { kind: 'event', category: 'marriage', date },
  answered_at: at,
  history: [],
  ...extra,
});
/** `marriage`, `marriage#2` ... one answer per date. */
const events = (...dates: string[]): AnswersMap =>
  Object.fromEntries(
    dates.map((d, i) => [i === 0 ? 'marriage' : `marriage#${i + 1}`, marriage(d)]),
  );

const win = (start: number, end: number, variants: VariantKey[] = [V]): TimeWindow => ({
  id: `${start}-${end}`,
  start,
  end,
  variants,
  local: [],
  supported_by: [],
});

function inputOf(o: {
  techniques: Technique[];
  answers: AnswersMap;
  windows: TimeWindow[];
  settings?: Partial<CaseSettings>;
  runner?: RunnerKind;
  segments?: typeof FOREVER;
}): DeriveInput {
  return buildDeriveInput({
    stage: 'soft',
    runner: o.runner ?? 'browser-worker',
    settings: CaseSettings.parse({
      places: [PLACE],
      gender: 'female',
      ...o.settings,
    }),
    answers: o.answers,
    pack: packOf(o.techniques),
    tz: { source: { kind: 'server' }, places: { p1: o.segments ?? FOREVER } },
    windows: o.windows,
    technique_ids: o.techniques.map((t) => t.id),
  });
}
const stage = (i: DeriveInput, hooks: RunHooks = NO_HOOKS) =>
  runSoftStage(i, i.windows ?? [], hooks);

/** A birth instant within a day of `from` at which the natal Ascendant is on `target` (the natal point sweeps 360 degrees a day). */
function birthOnAsc(target: number, from: number): number {
  for (let b = from; b < from + DAY; b += 5_000) {
    const asc = ascMc(b, PLACE.lat, PLACE.lon).asc as number;
    if (Math.abs(wrap180(asc - target)) <= 0.1) return b;
  }
  throw new Error('no birth instant on the target');
}
const EVENT_DAY = Date.UTC(2005, 2, 14);
const BIRTH = birthOnAsc(engineLongitude('saturn', EVENT_DAY + DAY / 2), Date.UTC(1990, 4, 15));
const HIT = win(BIRTH - MIN, BIRTH + MIN);
const MISS = win(BIRTH + 3 * 3_600_000 - MIN, BIRTH + 3 * 3_600_000 + MIN);

describe('holdoutStable', () => {
  const cell = (held: number, tried = 1) => ({ held, tried });
  it('cannot be tested with too few events, too few windows or nothing tried', () => {
    const row = (n: number) => Array.from({ length: n }, () => cell(1));
    expect(holdoutStable([row(HOLDOUT_MIN_EVENTS - 1), row(HOLDOUT_MIN_EVENTS - 1)])).toEqual([
      null,
      null,
    ]);
    expect(holdoutStable([row(6)])).toEqual([null]);
    expect(holdoutStable([row(6).map(() => cell(0, 0)), row(6).map(() => cell(0, 0))])).toEqual([
      null,
      null,
    ]);
    expect(holdoutStable([])).toEqual([]);
  });

  it('a window that wins on every event stays in front whichever two are dropped', () => {
    const a = [cell(1), cell(1), cell(1), cell(1), cell(1)];
    const b = [cell(0), cell(0), cell(0), cell(0), cell(0)];
    expect(holdoutStable([a, b])).toEqual([true, true]);
  });

  it('a ranking carried by two events does not hold when those two are dropped', () => {
    const a = [cell(1), cell(1), cell(0), cell(0), cell(0), cell(0)];
    const b = [cell(0), cell(0), cell(1), cell(0), cell(0), cell(0)];
    // Full: A 2 of 6 leads B 1 of 6. Dropping events 0 and 1 leaves A 0 of 4 behind B 1 of 4.
    expect(holdoutStable([a, b])).toEqual([false, false]);
  });

  it('tries every pair of events, not only neighbours', () => {
    const a = [cell(1), cell(0), cell(1), cell(0), cell(0), cell(0)];
    const b = [cell(0), cell(1), cell(0), cell(0), cell(0), cell(0)];
    // Dropping events 0 and 2 (not neighbours) leaves A 0 of 4 behind B 1 of 4.
    expect(holdoutStable([a, b])).toEqual([false, false]);
  });

  it('compares shares of tried, not held counts, and a window that tried nothing is never in front', () => {
    const a = [cell(1, 1), cell(1, 1), cell(1, 1), cell(1, 1)];
    const b = [cell(1, 2), cell(1, 2), cell(1, 2), cell(1, 2)];
    const none = [cell(0, 0), cell(0, 0), cell(0, 0), cell(0, 0)];
    expect(holdoutStable([a, b, none])).toEqual([true, true, true]);
  });

  it('is deterministic and does not depend on the order of the events', () => {
    const a = [cell(1), cell(0), cell(1), cell(0), cell(1)];
    const b = [cell(0), cell(1), cell(1), cell(1), cell(0)];
    const flip = (r: { held: number; tried: number }[]) => [...r].reverse();
    expect(holdoutStable([a, b])).toEqual(holdoutStable([flip(a), flip(b)]));
  });
});

describe('the control', () => {
  it('shifts every 20 minutes either side, twelve copies of the same width', () => {
    expect(CONTROL_SHIFTS_MIN).toEqual([-120, -100, -80, -60, -40, -20, 20, 40, 60, 80, 100, 120]);
  });
});

describe('the soft stage: known answers (Western transit to the Ascendant, built from the ephemeris)', () => {
  const dates = [iso(EVENT_DAY), iso(EVENT_DAY), iso(EVENT_DAY), iso(EVENT_DAY)];
  const run = () =>
    stage(inputOf({ techniques: [technique()], answers: events(...dates), windows: [HIT, MISS] }));

  it('the window the rule fits holds, the other and every shifted copy do not', async () => {
    const r = await run();
    const [hit, miss] = r.windows;
    expect(hit?.support?.held).toBe(4);
    expect(hit?.support?.tried).toBe(4);
    expect(hit?.support?.control.map((c) => c.shift_min)).toEqual([...CONTROL_SHIFTS_MIN]);
    expect(hit?.support?.control.every((c) => c.held === 0 && c.tried === 4)).toBe(true);
    expect(miss?.support).toMatchObject({ held: 0, tried: 4 });
    expect(miss?.support?.control.every((c) => c.held === 0 && c.tried === 4)).toBe(true);
    expect(r.charts).toEqual({ made: 0, skipped: 0 });
  });

  it('the hold-out holds when every event says the same, and is not asked for with fewer than four events', async () => {
    const r = await run();
    expect(r.windows.map((w) => w.support?.holdout_stable)).toEqual([true, true]);
    const few = await stage(
      inputOf({
        techniques: [technique()],
        answers: events(...dates.slice(0, 3)),
        windows: [HIT, MISS],
      }),
    );
    expect(few.windows.map((w) => w.support?.holdout_stable)).toEqual([null, null]);
  });

  it('the time ranges, ids, variants, clocks and supporting answers are exactly the ones given', async () => {
    const r = await run();
    const given = [HIT, MISS];
    expect(r.windows.map(({ support: _s, ...w }) => w)).toEqual(given);
  });

  it('the audit has one ranked row per event, with the same measure before and after', async () => {
    const r = await run();
    expect(r.audit.map((a) => [a.answer, a.role])).toEqual([
      ['marriage', 'ranked'],
      ['marriage#2', 'ranked'],
      ['marriage#3', 'ranked'],
      ['marriage#4', 'ranked'],
    ]);
    for (const a of r.audit) {
      expect(a.before).toEqual(a.after);
      expect(a.before.windows).toBe(2);
    }
  });

  it('is the same bytes for the same input, and for answers entered in another order', async () => {
    const a = JSON.stringify(await run());
    expect(JSON.stringify(await run())).toBe(a);
    const answers = events(...dates);
    const reversed = Object.fromEntries(Object.entries(answers).reverse());
    const again = await stage(
      inputOf({ techniques: [technique()], answers: reversed, windows: [HIT, MISS] }),
    );
    expect(JSON.stringify(again)).toBe(a);
  });
});

describe('the soft stage: what each answer does', () => {
  it('names an ignored event, a guess, an event no rule covers, and a rule that needs a place', async () => {
    const answers: AnswersMap = {
      ...events(iso(EVENT_DAY)),
      'marriage#2': marriage(iso(EVENT_DAY)),
      'marriage#3': marriage(iso(EVENT_DAY), { confidence: 'guess' }),
      'marriage#4': {
        state: 'answered',
        value: { kind: 'event', category: 'divorce', date: iso(EVENT_DAY) },
        answered_at: at,
        history: [],
      },
      'marriage#5': { state: 'skipped', answered_at: at, history: [] },
    };
    const i = inputOf({
      techniques: [technique()],
      answers,
      windows: [HIT],
      settings: { ignored_answers: ['marriage#2'] },
    });
    const r = await stage(i);
    expect(r.audit.map((a) => [a.answer, a.role, a.reason])).toEqual([
      ['marriage', 'ranked', undefined],
      ['marriage#2', 'ignored', undefined],
      ['marriage#3', 'inert', 'guess'],
      ['marriage#4', 'inert', 'no_rule'],
    ]);
    const noPlace = await stage(
      inputOf({
        techniques: [technique()],
        answers: events(iso(EVENT_DAY)),
        windows: [win(HIT.start, HIT.end, [{ ...V, place: null }])],
        settings: { places: [] },
      }),
    );
    expect(noPlace.audit.map((a) => [a.role, a.reason])).toEqual([['inert', 'no_place']]);
    expect(noPlace.windows[0]?.support).toMatchObject({ held: 0, tried: 0 });
  });

  it('leaves the windows untouched, with no support, when no event can be scored', async () => {
    const r = await stage(
      inputOf({
        techniques: [technique()],
        answers: { marriage: marriage(iso(EVENT_DAY), { confidence: 'guess' }) },
        windows: [HIT],
      }),
    );
    expect(r.windows).toEqual([HIT]);
    expect(r.audit.map((a) => a.reason)).toEqual(['guess']);
  });

  it('a window that fits two variants counts under both, the counts add', async () => {
    const f = { ...V, gender: 'female' as const };
    const m = { ...V, gender: 'male' as const };
    const mk = (v: VariantKey[]) =>
      stage(
        inputOf({
          techniques: [BAZI],
          answers: events('2008-05-20', '2011', '2015-09'),
          windows: [win(Date.UTC(1990, 4, 15, 3), Date.UTC(1990, 4, 15, 4), v)],
          settings: { gender: 'unknown' },
        }),
      );
    const [both, one, other] = await Promise.all([mk([f, m]), mk([f]), mk([m])]);
    const s = (r: typeof both) => r.windows[0]?.support;
    expect(s(both)?.tried).toBe((s(one)?.tried ?? 0) + (s(other)?.tried ?? 0));
    expect(s(both)?.held).toBe((s(one)?.held ?? 0) + (s(other)?.held ?? 0));
    expect(s(both)?.tried).toBeGreaterThan(0);
  });

  it('leaves out a control copy whose zone data is missing, and refuses a window it has none for', async () => {
    const edge = HIT.end + 30 * MIN;
    const r = await stage(
      inputOf({
        techniques: [technique()],
        answers: events(iso(EVENT_DAY)),
        windows: [HIT],
        segments: [{ from: HIT.start - 3 * 3_600_000, to: edge, offset_s: 28_800 }],
      }),
    );
    expect(r.windows[0]?.support?.control.map((c) => c.shift_min)).toEqual([
      -120, -100, -80, -60, -40, -20, 20,
    ]);
    await expect(
      stage(
        inputOf({
          techniques: [technique()],
          answers: events(iso(EVENT_DAY)),
          windows: [HIT],
          segments: [{ from: HIT.start + 1, to: HIT.end + DAY, offset_s: 28_800 }],
        }),
      ),
    ).rejects.toMatchObject({ code: 'INPUT_INVALID', detail: 'tz_coverage' });
  });

  it('reports progress by phase, checkpoints, and stops at a cancel without a partial result', async () => {
    const seen: Progress[] = [];
    let checkpoints = 0;
    await stage(
      inputOf({ techniques: [technique()], answers: events(iso(EVENT_DAY)), windows: [HIT, MISS] }),
      {
        progress: (p) => seen.push(p),
        checkpoint: () => {
          checkpoints++;
          return Promise.resolve();
        },
      },
    );
    expect(checkpoints).toBeGreaterThan(0);
    expect(seen[0]).toEqual({ phase: 'soft', done: 0, total: 2 + 2 * CONTROL_SHIFTS_MIN.length });
    expect(seen.at(-1)).toEqual({ phase: 'rank', done: 1, total: 1 });
    for (const p of seen) expect(p.done).toBeLessThanOrEqual(p.total);
    await expect(
      stage(
        inputOf({ techniques: [technique()], answers: events(iso(EVENT_DAY)), windows: [HIT] }),
        {
          progress: () => {},
          checkpoint: () => Promise.reject(new DeriveError('CANCELLED')),
        },
      ),
    ).rejects.toMatchObject({ code: 'CANCELLED' });
  });
});

describe('the soft stage: 紫微 charts and the cap', () => {
  // 03:10 to 03:50 on the UTC+8 clock: one 时辰 (寅). Shifts that stay inside it have their chart; the others need a second one.
  const local = (h: number, mi: number) => Date.UTC(2000, 2, 10, h - 8, mi);
  const w = win(local(3, 10), local(3, 50));
  const run = (max_charts: number) =>
    stage(
      inputOf({
        techniques: [ZIWEI],
        answers: events('2005-06'),
        windows: [w],
        settings: { max_charts },
      }),
    );

  it('charts the window first and says how many it could not make; a copy never takes a window its chart', async () => {
    const r = await run(1);
    expect(r.charts.made).toBe(1);
    expect(r.charts.skipped).toBeGreaterThan(0);
    const s = r.windows[0]?.support;
    expect(s?.tried).toBe(2);
    const control = s?.control ?? [];
    expect(control.filter((c) => c.tried === 0).length).toBeGreaterThan(0);
    expect(control.filter((c) => c.tried === 2).length).toBeGreaterThan(0);
  });

  it('with no budget nothing is charted, nothing is scored, and nothing is dropped silently', async () => {
    const r = await run(0);
    expect(r.charts.made).toBe(0);
    expect(r.charts.skipped).toBeGreaterThan(0);
    expect(r.windows[0]?.support).toMatchObject({ held: 0, tried: 0 });
    expect(r.audit.map((a) => [a.role, a.reason])).toEqual([['inert', 'no_rule']]);
  });

  it('with room for every chart nothing is skipped and every copy is counted', async () => {
    const r = await run(240);
    expect(r.charts.skipped).toBe(0);
    expect(r.windows[0]?.support?.control.every((c) => c.tried === 2)).toBe(true);
  });
});

// ---- through `derive`, with the hard stage's own windows

const KL = goldenPeople(1)[0] as ReturnType<typeof goldenPeople>[number];
const dayOf = (pad: number) => {
  const d = (n: number) =>
    new Date(Date.parse(`${KL.local.slice(0, 10)}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
  return { from: d(-pad), to: d(pad), entered_as: 'solar' as const };
};
const tzOfKl = {
  source: { kind: 'server' as const },
  places: { p1: buildTzSegments(KL.place.tz, Date.UTC(1899, 11, 1), Date.UTC(2031, 5, 1)) },
};
const WESTERN_KINDS: Technique['kind'][] = [
  'western.transit_to_angle',
  'western.secondary_progression',
  'western.solar_arc',
];
const throughDerive = (a: {
  stage: 'hard' | 'soft';
  runner: RunnerKind;
  windows?: TimeWindow[];
  techniques?: string[];
  answers?: AnswersMap;
}) => {
  const base = goldenPack();
  const pack = packOf(
    [
      ...WESTERN_KINDS.map((kind, n) =>
        technique({
          id: `w${n}`,
          kind,
          rules: [
            {
              id: 'r1',
              event: 'marriage',
              significators: ['planet:saturn', 'planet:jupiter', 'angle:asc', 'angle:mc'],
              label: words,
            },
          ],
        }),
      ),
      ZIWEI,
      BAZI,
    ],
    base,
  );
  const settings = CaseSettings.parse({
    range: dayOf(30),
    places: [KL.place],
    gender: KL.gender,
  });
  return derive(
    buildDeriveInput({
      stage: a.stage,
      runner: a.runner,
      settings,
      answers: { ...degrade(KL, ['pillar_day', 'hour_branch']), ...(a.answers ?? {}) },
      pack,
      tz: tzOfKl,
      ...(a.windows ? { windows: a.windows } : {}),
      ...(a.techniques ? { technique_ids: a.techniques } : {}),
    }),
  );
};
const EVENTS = events('2003-04-12', '2008-09', '2011', '2014-02-03', '2019-07');

describe('the soft stage through derive', () => {
  it('soft on and off leave the time ranges, the meter and the ids identical (no soft rule reaches the prune path)', async () => {
    const hard = await throughDerive({ stage: 'hard', runner: 'browser-worker' });
    expect(hard.windows.length).toBeGreaterThan(0);
    const run = (techniques: string[]) =>
      throughDerive({
        stage: 'soft',
        runner: 'browser-worker',
        windows: hard.windows,
        techniques,
        answers: EVENTS,
      });
    const on = await run(['w0', 'w1', 'w2', 'tech_z', 'tech_b']);
    const off = await run([]);
    const times = (r: DeriveResult) =>
      r.windows.map(({ id, start, end, variants, local, supported_by }) => ({
        id,
        start,
        end,
        variants,
        local,
        supported_by,
      }));
    expect(times(on)).toEqual(times(hard));
    expect(times(off)).toEqual(times(hard));
    expect(on.measure_after).toEqual(hard.measure_after);
    expect(on.windows_total).toBe(hard.windows_total);
    expect(on.windows.every((w) => w.support !== undefined)).toBe(true);
    expect(off.windows.every((w) => w.support === undefined)).toBe(true);
    expect(on.audit.map((a) => a.role)).toEqual(['ranked', 'ranked', 'ranked', 'ranked', 'ranked']);
    expect(on.charts.made).toBeGreaterThan(0);
    expect(DeriveResult.safeParse(on).success).toBe(true);
  });

  it.each([
    ['western transit', ['w0']],
    ['western progression', ['w1']],
    ['western solar arc', ['w2']],
    ['紫微', ['tech_z']],
    ['八字', ['tech_b']],
  ])(
    '%s: the browser worker and the server runner give the same result',
    async (_n, techniques) => {
      const hard = await throughDerive({ stage: 'hard', runner: 'browser-worker' });
      const run = (runner: RunnerKind) =>
        throughDerive({
          stage: 'soft',
          runner,
          windows: hard.windows,
          techniques,
          answers: EVENTS,
        });
      const [browser, server] = await Promise.all([run('browser-worker'), run('server')]);
      expect(browser.windows.every((w) => (w.support?.tried ?? 0) > 0)).toBe(true);
      expect(JSON.stringify(server)).toBe(JSON.stringify(browser));
    },
  );
});

describe('hard and soft by type', () => {
  it('a soft evaluation is not a prune input', () => {
    const soft: SoftEvaluation = { kind: 'soft', score: { held: 1, tried: 1 } };
    // @ts-expect-error a count cannot be handed to the prune path
    const prune: PruneInput = [soft];
    expect(prune).toHaveLength(1);
  });
});

// ------------------------------------------------------------------------------------------------ which rules held (brief D)

describe('the soft stage: which rules held', () => {
  const rule = (id: string, angle: string) => ({
    id,
    event: 'marriage' as const,
    significators: ['planet:saturn', `angle:${angle}`, 'aspect:conjunction'],
    label: words,
  });
  // Saturn on the Ascendant holds at the window built for it; Saturn on the Descendant (the opposite point) does not.
  const TWO = technique({ rules: [rule('r_asc', 'asc'), rule('r_dsc', 'dsc')] });
  const dates = [iso(EVENT_DAY), iso(EVENT_DAY)];
  const run = (windows: TimeWindow[] = [HIT, MISS]) =>
    stage(inputOf({ techniques: [TWO], answers: events(...dates), windows }));
  const REF = (answer: string, rule: string) => ({ answer, technique: 'tech_w', rule });

  /** The invariants of the brief: the lists add up to the counts, per window. */
  const adds = (r: Awaited<ReturnType<typeof run>>) => {
    expect(r.rules).toBeDefined();
    for (const w of r.windows) {
      const counts = ruleCounts(r.rules ?? [], w);
      expect(counts).not.toBeNull();
      expect(w.support?.held_rules?.length).toBe(w.support?.held);
      expect(counts?.reduce((n, c) => n + c.held, 0)).toBe(w.support?.held);
      expect(counts?.reduce((n, c) => n + c.tried, 0)).toBe(w.support?.tried);
    }
  };

  it('names the rule that held: one table, and per window the indices that held', async () => {
    const r = await run();
    expect(r.rules).toEqual([
      REF('marriage', 'r_asc'),
      REF('marriage', 'r_dsc'),
      REF('marriage#2', 'r_asc'),
      REF('marriage#2', 'r_dsc'),
    ]);
    const [hit, miss] = r.windows;
    expect(hit?.support).toMatchObject({ held: 2, tried: 4, held_rules: [0, 2] });
    expect(hit?.support?.untried_rules).toBeUndefined();
    expect(miss?.support).toMatchObject({ held: 0, tried: 4, held_rules: [] });
    adds(r);
  });

  it('the control copies carry counts only, and scoring with the record gives the very same counts', async () => {
    const r = await run();
    for (const w of r.windows)
      for (const c of w.support?.control ?? [])
        expect(Object.keys(c)).toEqual(['shift_min', 'held', 'tried']);
    const i = inputOf({ techniques: [TWO], answers: events(...dates), windows: [HIT, MISS] });
    const env: ScoreEnv = {
      events: [EVENT_DAY, EVENT_DAY].map((d, n) => ({
        key: n === 0 ? 'marriage' : `marriage#${n + 1}`,
        category: 'marriage' as const,
        value: { kind: 'event' as const, category: 'marriage' as const, date: iso(d) },
        precision: undefined,
      })),
      techniques: [TWO],
      predicates: softPredicates([TWO], NO_CHARTS(i.pack.hash)),
      capabilities: new Set(i.capabilities),
    };
    const combos = combosOf(i.settings, i.tz);
    const at = shiftedWindow(HIT, CONTROL_SHIFTS_MIN[0] as number);
    const made: RuleOutcome[] = [];
    const [plain, recorded] = [scoreWindow(env, at, combos), scoreWindow(env, at, combos, made)];
    expect(recorded).toEqual(plain);
    expect(made).toHaveLength(plain.evaluations);
    // The copies of the result are the counts scoreWindow gives for each shift.
    const control = r.windows[0]?.support?.control.find(
      (c) => c.shift_min === CONTROL_SHIFTS_MIN[0],
    );
    expect({ held: control?.held, tried: control?.tried }).toEqual({
      held: plain.cells.reduce((n, c) => n + c.held, 0),
      tried: plain.cells.reduce((n, c) => n + c.tried, 0),
    });
  });

  it('lists a rule that was not tried in some window, and leaves out a rule tried nowhere', async () => {
    // 2010 is after the event: nothing to test the event against, so nothing is tried there (SO3).
    const later = win(Date.UTC(2010, 0, 1, 3), Date.UTC(2010, 0, 1, 4));
    const r = await run([HIT, later]);
    const [hit, after] = r.windows;
    expect(hit?.support).toMatchObject({ held: 2, tried: 4 });
    expect(after?.support).toMatchObject({ held: 0, tried: 0, held_rules: [] });
    expect(after?.support?.untried_rules).toEqual([0, 1, 2, 3]);
    adds(r);

    const noPlace = await stage(
      inputOf({
        techniques: [TWO],
        answers: events(iso(EVENT_DAY)),
        windows: [win(HIT.start, HIT.end, [{ ...V, place: null }])],
        settings: { places: [] },
      }),
    );
    expect(noPlace.rules).toEqual([]);
    expect(noPlace.windows[0]?.support).toMatchObject({ held: 0, tried: 0, held_rules: [] });
  });

  it('a window that fits two variants lists an index once per variant it held in', async () => {
    const f = { ...V, gender: 'female' as const };
    const m = { ...V, gender: 'male' as const };
    const both = win(HIT.start, HIT.end, [f, m]);
    const r = await stage(
      inputOf({
        techniques: [TWO],
        answers: events(iso(EVENT_DAY)),
        windows: [both],
        settings: { gender: 'unknown' },
      }),
    );
    expect(r.windows[0]?.support).toMatchObject({ held: 2, tried: 4, held_rules: [0, 0] });
    adds(r);
    expect(ruleCounts(r.rules ?? [], r.windows[0] as TimeWindow)).toEqual([
      { held: 2, tried: 2 },
      { held: 0, tried: 2 },
    ]);
  });

  it('gives no rule data when no event can be scored, and the same bytes for the same input', async () => {
    const none = await stage(
      inputOf({
        techniques: [TWO],
        answers: { marriage: marriage(iso(EVENT_DAY), { confidence: 'guess' }) },
        windows: [HIT],
      }),
    );
    expect(none.rules).toBeUndefined();
    expect(ruleCounts([], none.windows[0] as TimeWindow)).toBeNull();
    expect(JSON.stringify(await run())).toBe(JSON.stringify(await run()));
  });

  it('parses as part of a result, and a result without the fields still parses', async () => {
    const r = await run();
    const w = r.windows[0] as TimeWindow;
    const {
      held_rules: _h,
      untried_rules: _u,
      ...old
    } = w.support as NonNullable<typeof w.support>;
    expect(DeriveResult.shape.rules.safeParse(r.rules).success).toBe(true);
    expect(TimeWindow.safeParse({ ...w, support: old }).success).toBe(true);
    expect(TimeWindow.safeParse(w).success).toBe(true);
    expect(TimeWindow.safeParse({ ...w, support: { ...old, held_rules: [-1] } }).success).toBe(
      false,
    );
    expect(TimeWindow.safeParse({ ...w, support: { ...old, extra: 1 } }).success).toBe(false);
  });

  it('through derive: the table and the lists add up for every technique kind, on either runner', async () => {
    const hard = await throughDerive({ stage: 'hard', runner: 'browser-worker' });
    const soft = await throughDerive({
      stage: 'soft',
      runner: 'server',
      windows: hard.windows,
      techniques: ['w0', 'w1', 'w2', 'tech_z', 'tech_b'],
      answers: EVENTS,
    });
    expect(DeriveResult.safeParse(soft).success).toBe(true);
    expect(soft.rules?.length).toBeGreaterThan(0);
    for (const w of soft.windows) {
      const counts = ruleCounts(soft.rules ?? [], w);
      expect(counts?.reduce((n, c) => n + c.held, 0)).toBe(w.support?.held);
      expect(counts?.reduce((n, c) => n + c.tried, 0)).toBe(w.support?.tried);
    }
  });
});

describe('the size of the per-rule outcome', () => {
  // The default pack: 51 rules over ten kinds of event (4 to 6 rules for each), five techniques. 30 dated entries, 500 windows.
  const PER_KIND = [5, 5, 5, 6, 6, 5, 4, 6, 4, 5];
  const techniques: Technique[] = Array.from({ length: 5 }, (_, t) =>
    technique({
      id: `t${t}`,
      rules: EVENT_CATEGORIES.flatMap((event, k) =>
        Array.from({ length: PER_KIND[k] as number }, (_, n) => n)
          .filter((n) => n % 5 === t)
          .map((n) => ({
            id: `r${k}_${n}`,
            event,
            significators: ['planet:saturn'],
            label: words,
          })),
      ),
    }),
  );
  const env: ScoreEnv = {
    events: Array.from({ length: 30 }, (_, i) => ({
      key: i === 0 ? 'marriage' : `marriage#${i + 1}`,
      category: EVENT_CATEGORIES[i % EVENT_CATEGORIES.length] as (typeof EVENT_CATEGORIES)[number],
      value: { kind: 'event' as const, category: 'marriage' as const, date: '2005-03-14' },
      precision: undefined,
    })),
    techniques,
    predicates: new Map(),
    capabilities: new Set(),
  };
  const extra = (heldIf: (w: number, k: number) => boolean, variants = 1) => {
    const next = mulberry32(7);
    const perWindow = Array.from({ length: 500 }, (_, w) => ({
      variants,
      outcomes: env.events.flatMap((ev, e) =>
        env.techniques.flatMap((t) =>
          t.rules
            .filter((r) => r.event === ev.category)
            .flatMap((r, k) =>
              Array.from({ length: variants }, (): RuleOutcome => {
                const held = heldIf(w, k + Math.floor(next() * 3)) ? 1 : 0;
                return { event: e, technique: t.id, rule: r.id, score: { held, tried: 1 } };
              }),
            ),
        ),
      ),
    }));
    const folded = foldOutcomes(env, perWindow);
    const windows = folded.windows.map((w) => ({ support: w }));
    return { folded, json: JSON.stringify({ rules: folded.rules, windows }).length };
  };

  it('holds 51 rules over the ten kinds: about 150 table entries for 30 entries', () => {
    expect(techniques.flatMap((t) => t.rules)).toHaveLength(51);
    expect(extra(() => false).folded.rules.length).toBeGreaterThan(120);
  });

  it('adds under 300 KB at 500 windows and 30 entries, a quarter of the rules held', () => {
    const { json } = extra((w, k) => (w * 7 + k * 13) % 4 === 0);
    expect(json).toBeLessThan(300_000);
  });

  it('adds under 300 KB even when every rule held in every window', () => {
    const { json } = extra(() => true);
    expect(json).toBeLessThan(300_000);
  });
});
