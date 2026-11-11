// MRE E5b: the golden-case properties of the hard-fact engine (plan section 11, contracts brief E5b). Seeded synthetic people with a known
// true instant (testing/golden.ts, facts from the PRODUCTION providers) are degraded to subsets of their true facts and fed to `derive`
// in several orders. The Ascendant and Midheaven facts are added here from K3's `ascMc`: core has no houses backend (E5a), and K3's own
// server test checks that kernel against Swiss. Every random choice is `mulberry32`; the ranges are short so a run takes seconds.
import { describe, expect, it } from 'vitest';
import { ascMc } from '../angles/index.js';
import { buildTzSegments } from '../civil/index.js';
import { measure, normalize, subtract } from '../interval/index.js';
import { selectNext, settleList } from '../questions/index.js';
import {
  degrade,
  falseFact,
  GOLDEN_FACT_KEYS,
  type GoldenPerson,
  goldenEntry,
  goldenPack,
  goldenPeople,
  permute,
} from '../testing/golden.js';
import { mulberry32 } from '../testing/prng.js';
import {
  type AnswersMap,
  type AnswerValue,
  CaseSettings,
  type DeriveInput,
  DeriveResult,
  type IntervalSetByVariant,
  type TimeWindow,
  type TzSegment,
} from '../types.js';
import { derive } from './derive.js';
import { canonicalJson, deriveInputHash } from './hash.js';
import { buildDeriveInput } from './input.js';
import { effectiveRange } from './range.js';
import { variantKey, variantsOf } from './variants.js';

const DAY = 86_400_000;
const MINUTE = 60_000;
/** A sign fact is left out when the angle sits this close (degrees) to a sign edge: a remembered sign at an edge is E1's margin test. */
const ANGLE_EDGE_DEG = 0.02;
const ALL_KEYS = [...GOLDEN_FACT_KEYS, 'asc_sign', 'mc_sign'];
/** Long enough to compile every subset size of every person in seconds; the real range of a case is E2b's and the benchmark's. */
const RANGE_PAD_DAYS = 30;
const SLOW = 300_000;

const signOf = (lon: number | null): AnswerValue | null =>
  lon === null || lon % 30 < ANGLE_EDGE_DEG || lon % 30 > 30 - ANGLE_EDGE_DEG
    ? null
    : { kind: 'sign', sign: Math.floor(lon / 30) };

/** The person with the Ascendant and Midheaven facts of K3 (none where the angle is undefined or too near a sign edge). */
function withAngles(p: GoldenPerson): GoldenPerson {
  const { asc, mc } = ascMc(p.instant, p.place.lat, p.place.lon);
  const a = signOf(asc);
  const m = signOf(mc);
  return { ...p, facts: { ...p.facts, ...(a && { asc_sign: a }), ...(m && { mc_sign: m }) } };
}

const PEOPLE = goldenPeople(12).map(withAngles);
const [KL, SHANGHAI, HAMMERFEST, NEW_YORK] = PEOPLE as [
  GoldenPerson,
  GoldenPerson,
  GoldenPerson,
  GoldenPerson,
];
const keysOf = (p: GoldenPerson): string[] => ALL_KEYS.filter((k) => p.facts[k] !== undefined);

const tzCache = new Map<string, TzSegment[]>();
const tzFor = (p: GoldenPerson) => {
  const segs =
    tzCache.get(p.place.tz) ??
    buildTzSegments(p.place.tz, Date.UTC(1899, 11, 1), Date.UTC(2031, 5, 1));
  tzCache.set(p.place.tz, segs);
  return { source: { kind: 'server' as const }, places: { p1: segs } };
};
const day = (p: GoldenPerson, n: number) =>
  new Date(Date.parse(`${p.local.slice(0, 10)}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

interface Over {
  keys?: readonly string[];
  order?: readonly string[];
  answers?: AnswersMap;
  settings?: Partial<CaseSettings>;
  places?: boolean;
}
/** Odd-numbered people do not state their gender: the engine tries both, as it does for a person who does not know. */
const genderOf = (p: GoldenPerson): CaseSettings['gender'] =>
  Number(p.id.slice(1)) % 2 === 1 ? 'unknown' : p.gender;

function inputFor(p: GoldenPerson, o: Over = {}): DeriveInput {
  const settings = CaseSettings.parse({
    range: { from: day(p, -RANGE_PAD_DAYS), to: day(p, RANGE_PAD_DAYS), entered_as: 'solar' },
    places: o.places === false ? [] : [p.place],
    gender: genderOf(p),
    ...o.settings,
  });
  return buildDeriveInput({
    stage: 'hard',
    runner: 'browser-worker',
    settings,
    answers: o.answers ?? degrade(p, o.keys ?? [], o.order),
    pack: goldenPack(),
    tz: tzFor(p),
  });
}

const inside = (r: DeriveResult, t: number) => r.windows.some((w) => w.start <= t && t < w.end);
const bytes = (r: DeriveResult) => canonicalJson(r);
/** The windows as one normal-form set (a window is a stretch where the variant set is constant, so one instant set may be several). */
const setOf = (ws: readonly TimeWindow[]) =>
  normalize(ws.map((w) => ({ start: w.start, end: w.end })));

/** Runs the first `k` answers of `order`, for k = 0..n, and returns the results. Every window is listed (the check says so). */
async function chain(p: GoldenPerson, order: readonly string[]) {
  const out: DeriveResult[] = [];
  for (let k = 0; k <= order.length; k++) {
    const r = await derive(inputFor(p, { keys: order.slice(0, k) }));
    expect(r.windows_total, `${p.label}: every window listed at k=${k}`).toBe(r.windows.length);
    out.push(r);
  }
  return out;
}

describe('the golden people carry what the tests need', () => {
  it('the forced cases are the first four, and the angle facts come from K3 where they are defined', () => {
    expect(PEOPLE.slice(0, 4).map((p) => p.label)).toEqual([
      'kl-1982',
      'shanghai-1988',
      'hammerfest-1995',
      'new-york-1957',
    ]);
    expect(HAMMERFEST.place.lat).toBeGreaterThan(66.5);
    expect(HAMMERFEST.facts.asc_sign).toBeUndefined();
    expect(HAMMERFEST.facts.mc_sign).toBeDefined();
    expect(NEW_YORK.instant).toBeLessThan(0);
    // The facts of the people with a defined Ascendant include both angles for most of them (not all: an edge is left out).
    const withBoth = PEOPLE.filter((p) => p.facts.asc_sign && p.facts.mc_sign);
    expect(withBoth.length).toBeGreaterThanOrEqual(6);
  });
});

describe('the truth stays inside, whatever true subset is known and in whatever order', () => {
  it(
    'every subset size of every person, in several seeded orders: the true instant is in a window',
    async () => {
      for (const [i, p] of PEOPLE.entries()) {
        const next = mulberry32(1000 + i);
        const keys = keysOf(p);
        for (const order of [keys, permute(keys, next), permute(keys, next)]) {
          const results = await chain(p, order);
          for (const [k, r] of results.entries())
            expect(inside(r, p.instant), `${p.label} with ${order.slice(0, k).join(',')}`).toBe(
              true,
            );
        }
      }
    },
    SLOW,
  );

  it(
    'a result is a valid DeriveResult and says which answers it used',
    async () => {
      for (const p of PEOPLE.slice(0, 6)) {
        const keys = keysOf(p);
        const r = await derive(inputFor(p, { keys }));
        expect(DeriveResult.safeParse(r).success).toBe(true);
        expect(r.audit.map((a) => a.answer)).toEqual(
          expect.arrayContaining(keys.filter((k) => k !== 'asc_sign' || p.facts.asc_sign)),
        );
        expect(r.input_hash).toBe(deriveInputHash(inputFor(p, { keys })));
        expect(r.conflicts).toEqual([]);
      }
    },
    SLOW,
  );
});

describe('adding a true fact never grows the feasible time', () => {
  it(
    'along an order the measure never grows and each result lies inside the one before',
    async () => {
      for (const [i, p] of PEOPLE.entries()) {
        const order = permute(keysOf(p), mulberry32(2000 + i));
        const results = await chain(p, order);
        for (let k = 1; k < results.length; k++) {
          const before = results[k - 1] as DeriveResult;
          const after = results[k] as DeriveResult;
          const what = `${p.label} adding ${order[k - 1]}`;
          expect(after.measure_after.total_ms, what).toBeLessThanOrEqual(
            before.measure_after.total_ms,
          );
          expect(measure(subtract(setOf(after.windows), setOf(before.windows))), what).toBe(0);
          // The audit shows the same: no answer widens what it was given.
          for (const row of after.audit)
            expect(row.after.total_ms, what).toBeLessThanOrEqual(row.before.total_ms);
        }
        // All of the facts leave less than one day of the 61 asked about.
        const last = results.at(-1) as DeriveResult;
        expect(last.measure_after.total_ms, p.label).toBeLessThan(DAY);
        expect(last.measure_before.total_ms, p.label).toBeGreaterThan(2 * RANGE_PAD_DAYS * DAY);
      }
    },
    SLOW,
  );
});

describe('the answers in any order give byte-identical output', () => {
  it(
    'three sizes of every person, five orders each: the same bytes and the same hash',
    async () => {
      for (const [i, p] of PEOPLE.entries()) {
        const next = mulberry32(3000 + i);
        const keys = keysOf(p);
        for (const size of [3, Math.ceil(keys.length / 2), keys.length]) {
          const subset = permute(keys, next).slice(0, size);
          const first = await derive(inputFor(p, { keys: subset, order: subset }));
          for (let n = 0; n < 4; n++) {
            const order = permute(subset, next);
            const input = inputFor(p, { keys: subset, order });
            expect(Object.keys(input.answers).join(), 'the insertion order differs').toBe(
              order.filter((k) => p.facts[k]).join(),
            );
            const again = await derive(input);
            expect(bytes(again), `${p.label} ${subset.join(',')}`).toBe(bytes(first));
            expect(deriveInputHash(input)).toBe(deriveInputHash(inputFor(p, { keys: subset })));
          }
        }
      }
    },
    SLOW,
  );
});

describe('question selection is deterministic', () => {
  /** What `derive` hands the selector at the start: the whole range, per variant. */
  const startSpace = (input: DeriveInput): IntervalSetByVariant => {
    const range = effectiveRange(input.settings, input.answers);
    if (!range) throw new Error('the golden cases all have a range');
    return new Map(variantsOf(input.settings).map((v) => [variantKey(v), [range]]));
  };

  it(
    'selectNext and settleList give the same list twice, and for any insertion order of the answers',
    () => {
      const next = mulberry32(4000);
      for (const p of [KL, SHANGHAI, NEW_YORK, PEOPLE[5] as GoldenPerson]) {
        const keys = ['pillar_year', 'pillar_day', 'weekday'];
        const base = inputFor(p, { keys });
        const feasible = startSpace(base);
        const want = selectNext({ input: base, feasible, n: 5 });
        expect(want.length).toBeGreaterThan(0);
        expect(want.length).toBeLessThanOrEqual(5);
        expect(selectNext({ input: base, feasible, n: 5 })).toEqual(want);
        const settle = settleList({ input: base, feasible });
        for (let n = 0; n < 3; n++) {
          const input = inputFor(p, { keys, order: permute(keys, next) });
          expect(selectNext({ input, feasible, n: 5 })).toEqual(want);
          expect(settleList({ input, feasible })).toEqual(settle);
        }
        // A question already answered is not asked again; the best of the rest is first by rank.
        expect(want.map((w) => w.question)).not.toContain('weekday');
        const ranks = want.map((w) => w.rank);
        expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
      }
    },
    SLOW,
  );

  it(
    'derive proposes the same next questions twice, and a longer list begins with the shorter one',
    async () => {
      const input = inputFor(KL, { keys: ['pillar_year', 'weekday'] });
      const a = await derive(input);
      const b = await derive(input);
      expect(b.next_questions).toEqual(a.next_questions);
      expect(b.settle).toEqual(a.settle);
      const more = await derive({ ...input, limits: { ...input.limits, next_questions: 2 } });
      expect(more.next_questions).toEqual(a.next_questions.slice(0, 2));
    },
    SLOW,
  );
});

describe('a false fact is named, and ignoring it restores the truth', () => {
  const pinning = ['pillar_year', 'pillar_month', 'pillar_day', 'hour_branch'];
  it(
    'for every person: no crash, no silent empty list, the weekday is in the conflict, ignoring it brings the truth back',
    async () => {
      for (const p of PEOPLE) {
        const answers = degrade(p, pinning);
        const f = falseFact(p);
        answers[f.key] = f.entry;
        const input = inputFor(p, { answers });
        const r = await derive(input);
        const what = p.label;
        expect(DeriveResult.safeParse(r).success, what).toBe(true);
        expect(r.windows_total, what).toBe(0);
        expect(r.measure_after.total_ms, what).toBe(0);
        expect(r.conflicts.length, `${what}: an empty result names a conflict`).toBeGreaterThan(0);
        const named = r.conflicts.flatMap((c) => c.answers);
        expect(named, what).toContain('weekday');
        expect(r.conflicts[0]?.likely_causes, what).toContain('memory');
        // "Ignore this answer" restores the truth and the audit says why the answer did nothing.
        const ignored = await derive({
          ...input,
          settings: { ...input.settings, ignored_answers: ['weekday'] },
        });
        expect(inside(ignored, p.instant), what).toBe(true);
        expect(ignored.conflicts, what).toEqual([]);
        expect(ignored.audit.find((a) => a.answer === 'weekday')?.role, what).toBe('ignored');
      }
    },
    SLOW,
  );

  it('the same wrong answer with a loose set only moves the search: no conflict is invented', async () => {
    const answers = degrade(KL, ['hour_branch']);
    const f = falseFact(KL);
    answers[f.key] = f.entry;
    const r = await derive(inputFor(KL, { answers }));
    expect(r.conflicts).toEqual([]);
    expect(r.windows_total).toBeGreaterThan(0);
  });
});

describe('low input: nothing blocks, nothing errors', () => {
  const lowOf = (p: GoldenPerson, o: Over) => {
    const base = inputFor(p, { ...o, settings: { range: null, ...o.settings } });
    return derive(base);
  };
  it(
    'the table of plan 6.2 holds for every person',
    async () => {
      for (const p of PEOPLE) {
        const year = Number(p.local.slice(0, 4));
        const what = p.label;

        // Nothing at all: a place and a gender, no range. Nothing is searched; the cheapest bounding question is first.
        const none = await lowOf(p, { keys: [] });
        expect(DeriveResult.safeParse(none).success, what).toBe(true);
        expect(none.low_input.state, what).toBe('nothing');
        expect(none.low_input.missing, what).toEqual(['range']);
        expect(none.low_input.offer_whole_span, what).toBe(true);
        expect(none.windows, what).toEqual([]);
        expect(
          none.next_questions.map((q) => q.question),
          what,
        ).toEqual(['date_span']);

        // A place only (the same, without a gender): the same state, still no error.
        const placeOnly = await lowOf(p, { keys: [], settings: { gender: 'unknown' } });
        expect(placeOnly.low_input.state, what).toBe('nothing');

        // No place either: nothing to say but the range.
        const bare = await lowOf(p, { keys: [], places: false });
        expect(bare.low_input.state, what).toBe('nothing');
        expect(bare.windows, what).toEqual([]);

        // A 时辰 only: the time of day narrows to 2 of 24 hours, the date stays open.
        const hour = await lowOf(p, { keys: ['hour_branch'] });
        expect(hour.low_input.state, what).toBe('time_axis_only');
        expect(hour.low_input.axes.time_of_day_minutes, what).toBe(120);
        expect(hour.low_input.axes.date_days, what).toBeNull();
        expect(hour.windows, what).toEqual([]);

        // A pillar only repeats about every 60 years: nothing bounds the search.
        const pillar = await lowOf(p, { keys: ['pillar_year'] });
        expect(pillar.low_input.state, what).toBe('no_range');
        expect(pillar.windows_total, what).toBe(0);
        expect(pillar.low_input.bounding_questions, what).toEqual(['date_span']);

        // A year only: that year is the range, it runs at once and the truth is in it; a further fact narrows it.
        const yearAnswer = {
          date_span: goldenEntry({ kind: 'year_range', from_year: year, to_year: year }),
        };
        const ofYear = await lowOf(p, { answers: yearAnswer });
        expect(ofYear.low_input.state, what).toBe('ok');
        expect(ofYear.low_input.axes.date_days, what).toBeGreaterThanOrEqual(365);
        expect(ofYear.low_input.axes.date_days, what).toBeLessThanOrEqual(366);
        expect(inside(ofYear, p.instant), what).toBe(true);
        const narrowed = await lowOf(p, {
          answers: { ...yearAnswer, ...degrade(p, ['pillar_day', 'hour_branch']) },
        });
        expect(inside(narrowed, p.instant), what).toBe(true);
        expect(narrowed.measure_after.total_ms, what).toBeLessThan(ofYear.measure_after.total_ms);
      }
    },
    SLOW,
  );

  it('a Sun fact with no place says what is missing and still derives', async () => {
    const p = SHANGHAI;
    const r = await derive(
      inputFor(p, { answers: degrade(p, ['sun_state', 'pillar_day']), places: false }),
    );
    expect(r.low_input.missing).toEqual(['place']);
    expect(r.audit.find((a) => a.answer === 'sun_state')).toMatchObject({
      role: 'inert',
      reason: 'no_place',
    });
    expect(r.windows_total).toBeGreaterThan(0);
  });
});

describe('the forced cases each get a run', () => {
  const clockOf = (r: DeriveResult, t: number) =>
    (r.windows.find((w) => w.start <= t && t < w.end) as TimeWindow).local[0];

  it(
    'Kuala Lumpur, 1 January 1982: the clocks moved to UTC+8 that morning, and the window reads the new clock',
    async () => {
      const r = await derive(inputFor(KL, { keys: keysOf(KL) }));
      expect(inside(r, KL.instant)).toBe(true);
      expect(clockOf(r, KL.instant)?.offset_s).toBe(8 * 3600);
      expect(r.measure_after.total_ms).toBeLessThan(3 * 60 * MINUTE);
      // The same case on the old clock too (UTC+7:30): both rules are searched and the right one fits the true instant.
      const input = inputFor(KL, {
        keys: ['pillar_day', 'hour_branch', 'clock_span'],
        settings: {
          gender: KL.gender,
          civil: [
            { id: 'rule', kind: 'tz_rule' },
            { id: 'old', kind: 'manual_offset', minutes: 450 },
          ],
        },
      });
      const both = await derive(input);
      const w = both.windows.find((x) => x.start <= KL.instant && KL.instant < x.end) as TimeWindow;
      expect(w.variants.map((v) => v.civil)).toContain('rule');
      expect(w.local.map((l) => l.civil)).toContain('rule');
    },
    SLOW,
  );

  it(
    'Shanghai, July 1988: summer time (UTC+9) is the clock in force',
    async () => {
      const r = await derive(inputFor(SHANGHAI, { keys: keysOf(SHANGHAI) }));
      expect(inside(r, SHANGHAI.instant)).toBe(true);
      expect(clockOf(r, SHANGHAI.instant)?.offset_s).toBe(9 * 3600);
      expect(r.measure_after.total_ms).toBeLessThan(3 * 60 * MINUTE);
    },
    SLOW,
  );

  it(
    '70 N at midsummer: the Midheaven prunes, the Ascendant is set aside by name, the Sun cannot cut',
    async () => {
      expect(HAMMERFEST.facts.sun_state).toEqual({ kind: 'choice', option: 'light' });
      const answers = degrade(HAMMERFEST, keysOf(HAMMERFEST));
      // The Ascendant is not defined here; a person who states one anyway is not allowed to cut the search.
      answers.asc_sign = goldenEntry({ kind: 'sign', sign: 3 });
      const r = await derive(inputFor(HAMMERFEST, { answers }));
      expect(inside(r, HAMMERFEST.instant)).toBe(true);
      const by = Object.fromEntries(r.audit.map((a) => [a.answer, a]));
      expect(by.asc_sign).toMatchObject({ role: 'inert', reason: 'polar_latitude' });
      expect(by.mc_sign?.role).toBe('pruned');
      expect(by.sun_state?.after.total_ms).toBe(by.sun_state?.before.total_ms);
      expect(r.measure_after.total_ms).toBeLessThan(3 * 60 * MINUTE);
      expect(DeriveResult.safeParse(r).success).toBe(true);
    },
    SLOW,
  );

  it(
    'New York, August 1957 (before 1970): a negative epoch, summer time (UTC-4)',
    async () => {
      const r = await derive(inputFor(NEW_YORK, { keys: keysOf(NEW_YORK) }));
      expect(inside(r, NEW_YORK.instant)).toBe(true);
      expect(clockOf(r, NEW_YORK.instant)?.offset_s).toBe(-4 * 3600);
      expect(r.measure_after.total_ms).toBeLessThan(3 * 60 * MINUTE);
    },
    SLOW,
  );
});
