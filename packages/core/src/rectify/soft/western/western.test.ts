import { afterEach, describe, expect, it } from 'vitest';
import { setEphemerisBackend } from '../../../providers/ephemeris.js';
import { astronomyEngineBackend, engineLongitude } from '../../../providers/ephemeris-astronomy.js';
import { ASC_MAX_ABS_LAT, ascMc } from '../../angles/index.js';
import { PredicateError } from '../../predicates/index.js';
import { intIn, mulberry32 } from '../../testing/prng.js';
import type {
  AnswerValue,
  Capability,
  Place,
  SignificatorRule,
  SoftContext,
  SoftPredicateSpec,
  Technique,
} from '../../types.js';
import { NO_SCORE } from '../techniques/index.js';
import { createWesternSoft, westernInertReason, westernSoft } from './index.js';

const DAY = 86_400_000;
const norm360 = (x: number) => ((x % 360) + 360) % 360;
const wrap180 = (x: number) => norm360(x + 180) - 180;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const words = { en: 'Text' };
const PLACE: Place = { id: 'p1', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' };
const ASTRONOMY = new Set<Capability>(['kernel.angles', 'ephemeris.astronomy']);

type Kind = Technique['kind'];
const technique = (
  kind: Kind,
  significators: string[],
  over: Partial<Technique> = {},
  orbs = { day: 1, month: 1.5, year: 2 },
): Technique => ({
  id: 'tech_w',
  kind,
  tradition: 'western',
  name: words,
  enabled_default: false,
  requires: ['kernel.angles', 'ephemeris.astronomy'],
  orb_by_precision: orbs,
  rules: [{ id: 'r_marriage', event: 'marriage', significators, label: words }],
  source: 'a test',
  ...over,
});
const TRANSIT: Kind = 'western.transit_to_angle';
const PROGRESSION: Kind = 'western.secondary_progression';
const ARC: Kind = 'western.solar_arc';

const ctx = (
  t: Technique,
  birth: number,
  over: Partial<SoftContext> = {},
  halfWidthMin = 1,
): SoftContext => ({
  variant: { civil: 'tz', school: 'common', gender: 'female', place: 'p1' },
  space: [],
  place: PLACE,
  civil: { id: 'tz', kind: 'tz_rule' },
  school: { id: 'common', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
  segments: [],
  margin: 0,
  precision: undefined,
  capabilities: ASTRONOMY,
  technique: t,
  window: { start: birth - halfWidthMin * 60_000, end: birth + halfWidthMin * 60_000 },
  ...over,
});
const event = (date: string, category: 'marriage' | 'divorce' = 'marriage'): AnswerValue => ({
  kind: 'event',
  category,
  date,
});
const spec = (t: Technique, rule?: string): SoftPredicateSpec => ({
  kind: 'technique_rule',
  technique: t.id,
  ...(rule ? { rule } : {}),
});
const score = (t: Technique, birth: number, date: string, over: Partial<SoftContext> = {}) => {
  const out = westernSoft(event(date), spec(t), ctx(t, birth, over));
  expect(out.kind).toBe('soft');
  return out.score;
};

/** A birth instant within a day of `from` (5 s steps) at which the natal angle is on the target: the natal point sweeps 360 degrees a day, so one exists. */
function birthWhere(angle: 'asc' | 'mc', target: (birth: number) => number, from: number) {
  for (let b = from; b < from + DAY; b += 5_000) {
    const v = ascMc(b, PLACE.lat, PLACE.lon)[angle] as number;
    if (Math.abs(wrap180(v - target(b))) <= 0.1) return b;
  }
  throw new Error('no birth instant on the target');
}
const AGE_DAYS = 365.2422;
const B0 = Date.UTC(1990, 4, 15);

afterEach(() => setEphemerisBackend(null));

describe('known answers, built from the ephemeris and not from the evaluator', () => {
  it('transit: a planet on the natal Ascendant on the event day holds; another year, another birth minute or a shifted hour do not', () => {
    const t = technique(TRANSIT, ['planet:saturn', 'angle:asc', 'aspect:conjunction']);
    const day = Date.UTC(2005, 2, 14);
    const sat = engineLongitude('saturn', day + DAY / 2);
    const birth = birthWhere('asc', () => sat, B0);
    expect(score(t, birth, iso(day))).toEqual({ held: 1, tried: 1 });
    expect(score(t, birth, iso(day + 400 * DAY))).toEqual({ held: 0, tried: 1 });
    expect(score(t, birth + 2 * 3_600_000, iso(day))).toEqual({ held: 0, tried: 1 });
  });

  it('transit: the Moon passes an angle between two whole hours and is still found', () => {
    const t = technique(TRANSIT, ['planet:moon', 'angle:mc', 'aspect:conjunction']);
    const day = Date.UTC(2011, 8, 3);
    const moonAt = engineLongitude('moon', day + 17.2 * 3_600_000);
    const birth = birthWhere('mc', () => moonAt, B0);
    expect(score(t, birth, iso(day))).toEqual({ held: 1, tried: 1 });
    expect(score(t, birth, iso(day + 3 * DAY))).toEqual({ held: 0, tried: 1 });
  });

  it('transit: the Descendant and an opposition are the other side of the Ascendant, a square is neither', () => {
    const day = Date.UTC(2005, 2, 14);
    const sat = engineLongitude('saturn', day + DAY / 2);
    // The Ascendant is put opposite Saturn: Saturn is on the Descendant and in opposition to the Ascendant.
    const birth = birthWhere('asc', () => sat + 180, B0);
    const held = (...sig: string[]) =>
      score(technique(TRANSIT, ['planet:saturn', ...sig]), birth, iso(day)).held;
    expect(held('angle:dsc', 'aspect:conjunction')).toBe(1);
    expect(held('angle:asc', 'aspect:opposition')).toBe(1);
    expect(held('angle:asc', 'aspect:conjunction')).toBe(0);
    expect(held('angle:asc', 'aspect:square')).toBe(0);
    expect(held('angle:asc')).toBe(1); // no aspect named: a conjunction and an opposition
  });

  it('secondary progression: the progressed Moon is the Moon 25 days after birth for a person of 25', () => {
    const t = technique(PROGRESSION, ['planet:moon', 'angle:mc', 'aspect:conjunction']);
    const birth = birthWhere('mc', (b) => engineLongitude('moon', b + 25 * DAY), B0);
    const at = (years: number) => iso(birth + years * AGE_DAYS * DAY);
    expect(score(t, birth, at(25))).toEqual({ held: 1, tried: 1 });
    expect(score(t, birth, at(27))).toEqual({ held: 0, tried: 1 });
  });

  it('solar arc: the natal planet plus the arc the progressed Sun made', () => {
    const t = technique(ARC, ['planet:venus', 'angle:asc', 'aspect:conjunction']);
    const arc = (b: number) => engineLongitude('sun', b + 25 * DAY) - engineLongitude('sun', b);
    const birth = birthWhere('asc', (b) => engineLongitude('venus', b) + arc(b), B0);
    const at = (years: number) => iso(birth + years * AGE_DAYS * DAY);
    expect(score(t, birth, at(25))).toEqual({ held: 1, tried: 1 });
    expect(score(t, birth, at(28))).toEqual({ held: 0, tried: 1 });
  });

  it('the orb follows the precision of the date, and a coarser stated precision widens the span', () => {
    const day = Date.UTC(2005, 6, 1);
    const sat = engineLongitude('saturn', day + DAY / 2);
    const birth = birthWhere('asc', () => sat, B0);
    const t = technique(TRANSIT, ['planet:saturn', 'angle:asc', 'aspect:conjunction']);
    // Move the natal point about 1.3 degrees off: held with an orb of 1.5 degrees, not with 1.
    let off = birth;
    for (let b = birth; b < birth + 3_600_000; b += 5_000) {
      const d = Math.abs(wrap180((ascMc(b, PLACE.lat, PLACE.lon).asc as number) - sat));
      if (d >= 1.2 && d <= 1.4) {
        off = b;
        break;
      }
    }
    expect(off).not.toBe(birth);
    expect(score(t, off, iso(day))).toEqual({ held: 0, tried: 1 }); // day orb 1
    expect(
      score({ ...t, orb_by_precision: { day: 1.5, month: 1.5, year: 2 } }, off, iso(day)),
    ).toEqual({ held: 1, tried: 1 });
    expect(score(t, off, '2005-07')).toEqual({ held: 1, tried: 1 }); // month precision: orb 1.5, span the whole month
    // A date three months early is out of reach by day, in reach when the person only knew the year.
    expect(score(t, birth, '2005-04-01')).toEqual({ held: 0, tried: 1 });
    expect(score(t, birth, '2005-04-01', { precision: 'year' })).toEqual({ held: 1, tried: 1 });
  });
});

/** The reference: sample finely, take the closest approach of any listed planet to any listed target, compare it with the orb. */
function closest(
  kind: Kind,
  planets: string[],
  angles: ('asc' | 'dsc' | 'mc' | 'ic')[],
  offsets: number[],
  birth: number,
  from: number,
  to: number,
  stepMs: number,
) {
  const { asc, mc } = ascMc(birth, PLACE.lat, PLACE.lon);
  const at = { asc: asc as number, dsc: (asc as number) + 180, mc, ic: mc + 180 };
  const targets = angles.flatMap((a) => offsets.map((o) => norm360(at[a] + o)));
  const life = (ms: number) => birth + (ms - birth) / AGE_DAYS;
  const sun0 = engineLongitude('sun', birth);
  let best = 360;
  for (let ms = from; ms <= to + 1; ms += stepMs) {
    for (const p of planets) {
      const lon = engineLongitude(
        p as 'sun',
        kind === TRANSIT ? ms : kind === PROGRESSION ? life(ms) : birth,
      );
      const placed = kind === ARC ? norm360(lon + engineLongitude('sun', life(ms)) - sun0) : lon;
      for (const x of targets) best = Math.min(best, Math.abs(wrap180(placed - x)));
    }
  }
  return best;
}

describe('against a brute-force reference on seeded cases', () => {
  const orbs = { day: 8, month: 8, year: 8 };
  const PLANETS = ['sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus'];
  const ASPECTS = [
    ['aspect:conjunction', 0],
    ['aspect:opposition', 180],
    ['aspect:square', 90],
    ['aspect:trine', 120],
    ['aspect:sextile', 60],
  ] as const;
  const kinds: Kind[] = [TRANSIT, PROGRESSION, ARC];

  it('agrees wherever the reference is not within 0.4 degrees of the orb edge', () => {
    const next = mulberry32(20_261_112);
    let held = 0;
    let notHeld = 0;
    for (let i = 0; i < 45; i++) {
      const kind = kinds[i % 3] as Kind;
      const planets = PLANETS.slice(intIn(next, 0, 4), intIn(next, 5, 7));
      const angles = (['asc', 'dsc', 'mc', 'ic'] as const).filter(() => next() < 0.5);
      if (!angles.length) angles.push('mc');
      const aspects = ASPECTS.filter(() => next() < 0.5);
      const names = aspects.length ? aspects : ASPECTS.slice(0, 2);
      const offsets = [
        ...new Set(names.flatMap(([, a]) => (a === 0 || a === 180 ? [a] : [a, -a]))),
      ];
      const t = technique(
        kind,
        [
          ...planets.map((p) => `planet:${p}`),
          ...angles.map((a) => `angle:${a}`),
          ...names.map(([n]) => n),
        ],
        {},
        orbs,
      );
      const birth = Date.UTC(1950, 0, 1) + intIn(next, 0, 18_000) * DAY + intIn(next, 0, DAY - 1);
      const eventDay = birth + intIn(next, 400, 20_000) * DAY;
      const shape = i % 3;
      const date =
        shape === 0
          ? iso(eventDay)
          : shape === 1
            ? iso(eventDay).slice(0, 7)
            : iso(eventDay).slice(0, 4);
      const when =
        shape === 0
          ? [eventDay, eventDay + DAY]
          : shape === 1
            ? monthSpan(date)
            : [Date.UTC(Number(date), 0, 1), Date.UTC(Number(date) + 1, 0, 1)];
      const from = Math.max(when[0] as number, Math.floor(birth));
      const to = when[1] as number;
      if (to <= birth) continue;
      const ref = closest(
        kind,
        planets,
        angles,
        offsets,
        Math.floor(birth),
        from,
        to,
        6 * 3_600_000,
      );
      const got = score(t, Math.floor(birth), date, {
        window: { start: Math.floor(birth) - 1, end: Math.floor(birth) + 1 },
      }).held;
      if (ref <= 8 - 0.4) {
        expect(got, `case ${i} ${kind} ${date} closest ${ref}`).toBe(1);
        held++;
      } else if (ref >= 8 + 0.4) {
        expect(got, `case ${i} ${kind} ${date} closest ${ref}`).toBe(0);
        notHeld++;
      }
    }
    expect(held).toBeGreaterThan(5);
    expect(notHeld).toBeGreaterThan(5);
  });
});

function monthSpan(ym: string): [number, number] {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  return [Date.UTC(y, m - 1, 1), Date.UTC(y, m, 1)];
}

describe('what a call refuses and what it does not try', () => {
  const t = technique(TRANSIT, ['planet:saturn', 'angle:asc', 'aspect:conjunction']);
  const birth = Date.UTC(1990, 4, 15, 4);
  const rule0 = t.rules[0] as SignificatorRule;
  const run = (over: Partial<SoftContext>, value: AnswerValue = event('2005-03-14'), s = spec(t)) =>
    westernSoft(value, s, ctx(t, birth, over));

  it('names why it cannot run, the same word the question audit uses', () => {
    expect(() => run({ place: null })).toThrow(PredicateError);
    expect(() => run({ place: null })).toThrow(/cannot be tested/);
    try {
      run({ place: null });
    } catch (e) {
      expect((e as PredicateError).code).toBe('no_place');
    }
    const north = { ...PLACE, lat: ASC_MAX_ABS_LAT + 1 };
    try {
      run({ place: north });
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as PredicateError).code).toBe('polar_latitude');
    }
    // The Midheaven and the Imum Coeli have no latitude limit.
    const mc = technique(TRANSIT, ['planet:saturn', 'angle:mc', 'angle:ic']);
    expect(
      westernSoft(event('2005-03-14'), spec(mc), ctx(mc, birth, { place: north })).score.tried,
    ).toBe(1);
    expect(westernInertReason(rule0, { place: north })).toBe('polar_latitude');
    expect(westernInertReason(mc.rules[0] as SignificatorRule, { place: north })).toBeNull();
    expect(westernInertReason(rule0, { place: null })).toBe('no_place');
    expect(westernInertReason(rule0, { place: PLACE })).toBeNull();
  });

  it('refuses a missing capability, a value that is not an event and a rule it does not have', () => {
    const code = (f: () => unknown) => {
      try {
        f();
      } catch (e) {
        return (e as PredicateError).code;
      }
      return null;
    };
    expect(code(() => run({ capabilities: new Set<Capability>(['ephemeris.astronomy']) }))).toBe(
      'missing_capability',
    );
    expect(code(() => run({ capabilities: new Set<Capability>(['kernel.angles']) }))).toBe(
      'missing_capability',
    );
    expect(code(() => run({}, { kind: 'text', text: 'x' }))).toBe('value_refused');
    expect(code(() => run({}, event('2005-03-14'), spec(t, 'no_such_rule')))).toBe('value_refused');
    expect(code(() => run({}, event('2005-03-14'), { ...spec(t), technique: 'other' }))).toBe(
      'value_refused',
    );
    expect(code(() => run({}, event('2005-03-14'), spec(t, 'r_marriage')))).toBeNull();
  });

  it('tries nothing for an event of another kind or before the birth, and counts every rule of the event without a rule id', () => {
    const two = technique(TRANSIT, ['planet:saturn', 'angle:asc'], {
      rules: [
        { id: 'a', event: 'marriage', significators: ['planet:saturn', 'angle:asc'], label: words },
        { id: 'b', event: 'marriage', significators: ['planet:venus', 'angle:mc'], label: words },
        { id: 'c', event: 'divorce', significators: ['planet:mars', 'angle:ic'], label: words },
      ],
    });
    const c = ctx(two, birth);
    expect(westernSoft(event('2005-03-14'), spec(two), c).score.tried).toBe(2);
    expect(westernSoft(event('2005-03-14', 'divorce'), spec(two), c).score.tried).toBe(1);
    expect(westernSoft(event('2005-03-14'), spec(two, 'c'), c).score).toEqual(NO_SCORE);
    expect(westernSoft(event('1980-01-01'), spec(two), c).score).toEqual(NO_SCORE);
    expect(westernSoft(event('1990-05-15'), spec(two), c).score.tried).toBe(2); // the day of the birth counts
  });

  it('gives the same answer from a fresh instance, in any order, and for the same call twice', () => {
    const a = technique(TRANSIT, ['planet:venus', 'planet:jupiter', 'angle:asc', 'angle:mc']);
    const calls: [string, number][] = [
      ['2003-02-01', birth],
      ['2003', birth + 3_600_000],
      ['2003-06', birth],
      ['2003-02-01', birth + 7_200_000],
    ];
    const first = createWesternSoft();
    const out = calls.map(([d, b]) => first(event(d), spec(a), ctx(a, b)));
    const second = createWesternSoft();
    const rev = [...calls].reverse().map(([d, b]) => second(event(d), spec(a), ctx(a, b)));
    expect(rev.reverse()).toEqual(out);
    expect(calls.map(([d, b]) => first(event(d), spec(a), ctx(a, b)))).toEqual(out);
  });
});

describe('the ephemeris follows the technique, never the registry alone', () => {
  const fake = {
    ...astronomyEngineBackend,
    id: 'swisseph',
    body: (q: Parameters<typeof astronomyEngineBackend.body>[0]) => {
      const r = astronomyEngineBackend.body(q);
      return r.ok ? { ...r, lon: norm360(r.lon + 10) } : r;
    },
  };
  const day = Date.UTC(2005, 2, 14);
  const sat = engineLongitude('saturn', day + DAY / 2);
  const birth = birthWhere('asc', () => sat, B0);
  const sig = ['planet:saturn', 'angle:asc', 'aspect:conjunction'];
  const swissOrAstronomy = technique(TRANSIT, sig, {
    requires: ['kernel.angles', 'ephemeris.swiss'],
    accepts: [{ capability: 'ephemeris.astronomy', error_budget_deg: 0.02 }],
  });
  const astronomyOnly = technique(TRANSIT, sig);
  const caps = (...c: Capability[]) => ({ capabilities: new Set<Capability>(c) });

  it('a technique that requires astronomy reads astronomy-engine even when another backend is registered', () => {
    setEphemerisBackend(fake);
    expect(score(astronomyOnly, birth, iso(day))).toEqual({ held: 1, tried: 1 });
  });

  it('a technique that requires Swiss reads the registered backend, or its accepted alternative where Swiss is absent', () => {
    setEphemerisBackend(fake); // ten degrees off: the Swiss reading does not hold, the astronomy one does
    const both = caps('kernel.angles', 'ephemeris.swiss', 'ephemeris.astronomy');
    expect(score(swissOrAstronomy, birth, iso(day), both)).toEqual({ held: 0, tried: 1 });
    expect(
      score(swissOrAstronomy, birth, iso(day), caps('kernel.angles', 'ephemeris.astronomy')),
    ).toEqual({ held: 1, tried: 1 });
  });

  it('says so when neither is there', () => {
    const code = (f: () => unknown) => {
      try {
        f();
      } catch (e) {
        return (e as PredicateError).code;
      }
      return null;
    };
    expect(code(() => score(swissOrAstronomy, birth, iso(day), caps('kernel.angles')))).toBe(
      'missing_capability',
    );
    const noAlt = technique(TRANSIT, sig, { requires: ['kernel.angles', 'ephemeris.swiss'] });
    expect(
      code(() => score(noAlt, birth, iso(day), caps('kernel.angles', 'ephemeris.astronomy'))),
    ).toBe('missing_capability');
    // Swiss is offered by the runner but nothing registered it: astronomy-engine is not passed off as Swiss.
    expect(
      code(() =>
        score(swissOrAstronomy, birth, iso(day), caps('kernel.angles', 'ephemeris.swiss')),
      ),
    ).toBe('missing_capability');
  });
});
