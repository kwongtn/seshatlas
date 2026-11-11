// MRE soft/western (brief SO2, ADR-0110 item 4): transits, secondary progressions and solar arc to the natal angles, one pack rule at a time.
// A rule HOLDS when, on a day of the event's span, a listed planet in the technique's position (transiting, secondary-progressed,
// solar-arc-directed) is within the orb of a listed aspect to a listed natal angle. The result is a count (`SoftScore`), never a
// probability and never a time range: it can rank windows and cannot prune them (types.ts, contracts 11.4).
//
// Which natal chart? The one of the window's MIDDLE instant (`ctx.window`). shortcut: a wide window is judged by its middle, not by every
// instant in it (an angle sweeps 1 degree per 4 minutes); SO5's shifted-window control shows how much that matters, upgrade: sample the window.
// Which ephemeris? By the technique's `requires`: `ephemeris.astronomy` reads astronomy-engine directly (the same on every runner, so a
// result never mixes ephemerides); `ephemeris.swiss` reads the registered backend, or, on a runner without it, the `accepts` alternative.
// Pure: no clock, no random source, no Node import. The cache only saves work; a result never depends on it.

import { getEphemerisBackend, julianDay } from '../../../providers/ephemeris.js';
import { ENGINE_BODY, engineLongitude } from '../../../providers/ephemeris-astronomy.js';
import { ASC_MAX_ABS_LAT, ascMc } from '../../angles/index.js';
import { type InertReason, PredicateError } from '../../predicates/index.js';
import type {
  Capability,
  SignificatorRule,
  SoftContext,
  SoftEvaluation,
  SoftPredicateFn,
  SoftScore,
  Technique,
} from '../../types.js';
import {
  eventWhen,
  NO_SCORE,
  orbFor,
  parseSignificator,
  rulesForEvent,
} from '../techniques/index.js';

type Planet = keyof typeof ENGINE_BODY;
type Angle = 'asc' | 'dsc' | 'mc' | 'ic';
type Longitude = (body: Planet, ms: number) => number;

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** A day of a person's life is one day of the ephemeris per tropical year (secondary progressions and the progressed Sun of the arc). */
const TROPICAL_YEAR_DAYS = 365.2422;
const ASPECT_DEG = {
  conjunction: 0,
  sextile: 60,
  square: 90,
  trine: 120,
  opposition: 180,
} as const;
/** Without an `aspect:` id a rule counts a conjunction and an opposition (ADR-0110 item 4). */
const DEFAULT_ASPECTS = [ASPECT_DEG.conjunction, ASPECT_DEG.opposition];
const ANGLES: readonly string[] = ['asc', 'dsc', 'mc', 'ic'];
/** Fastest apparent motion of each body in degrees per day, rounded up: it bounds the sampling step so a pass through an orb cannot fall between two samples. */
const MAX_SPEED: Record<Planet, number> = {
  sun: 1.02,
  moon: 15.4,
  mercury: 2.4,
  venus: 1.3,
  mars: 0.8,
  jupiter: 0.25,
  saturn: 0.14,
  uranus: 0.07,
  neptune: 0.04,
  pluto: 0.04,
};
const CACHE_SIZE = 256;

const norm360 = (x: number): number => ((x % 360) + 360) % 360;
const wrap180 = (x: number): number => norm360(x + 180) - 180;
const dayMs = (iso: string): number =>
  Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

interface ParsedRule {
  planets: Planet[];
  angles: Angle[];
  /** Offsets from the angle, degrees: +-aspect, so a trine tests both sides. */
  offsets: number[];
}

/** The significators a Western rule reads (`SIGNIFICATOR_VOCABULARY.western`); an id outside it is ignored here and refused by `techniqueIssues`. */
function parseRule(rule: Pick<SignificatorRule, 'significators'>): ParsedRule {
  const planets: Planet[] = [];
  const angles: Angle[] = [];
  const aspects: number[] = [];
  for (const id of rule.significators) {
    const s = parseSignificator(id);
    if (!s) continue;
    if (s.ns === 'planet' && Object.hasOwn(ENGINE_BODY, s.name)) planets.push(s.name as Planet);
    else if (s.ns === 'angle' && ANGLES.includes(s.name)) angles.push(s.name as Angle);
    else if (s.ns === 'aspect' && Object.hasOwn(ASPECT_DEG, s.name))
      aspects.push(ASPECT_DEG[s.name as keyof typeof ASPECT_DEG]);
  }
  const wanted = aspects.length ? aspects : DEFAULT_ASPECTS;
  const offsets = [...new Set(wanted.flatMap((a) => (a === 0 || a === 180 ? [a] : [a, -a])))];
  return { planets, angles, offsets };
}

/**
 * Why a rule cannot be tested for a window: every natal angle needs a place, and the Ascendant (and so the Descendant) is not
 * defined above `ASC_MAX_ABS_LAT`. The caller asks first and records the word; calling the evaluator anyway throws the same word.
 */
export function westernInertReason(
  rule: Pick<SignificatorRule, 'significators'>,
  ctx: Pick<SoftContext, 'place'>,
): InertReason | null {
  if (!ctx.place) return 'no_place';
  if (Math.abs(ctx.place.lat) <= ASC_MAX_ABS_LAT) return null;
  const { angles } = parseRule(rule);
  return angles.includes('asc') || angles.includes('dsc') ? 'polar_latitude' : null;
}

/** Where the planets' longitudes come from for this technique on this runner; `tag` keeps the cache from mixing ephemerides. */
function longitudeSource(
  t: Pick<Technique, 'requires' | 'accepts'>,
  caps: ReadonlySet<Capability>,
): { tag: string; at: Longitude } {
  if (t.requires.includes('ephemeris.swiss')) {
    if (caps.has('ephemeris.swiss')) {
      const b = getEphemerisBackend();
      if (b.id === 'astronomy-engine')
        throw new PredicateError(
          'missing_capability',
          'ephemeris.swiss is offered but no Swiss backend is registered',
        );
      return {
        tag: `${b.id}@${b.version}/${b.data}`,
        at: (body, ms) => {
          const r = b.body({ body, jd: julianDay(ms), ayanamsa: null });
          if (!r.ok)
            throw new PredicateError(
              'missing_capability',
              `the ephemeris backend refused ${body} (${r.reason})`,
            );
          return r.lon;
        },
      };
    }
    if (
      caps.has('ephemeris.astronomy') &&
      t.accepts?.some((a) => a.capability === 'ephemeris.astronomy')
    )
      return { tag: 'astronomy-engine', at: engineLongitude };
  } else if (t.requires.includes('ephemeris.astronomy') && caps.has('ephemeris.astronomy'))
    return { tag: 'astronomy-engine', at: engineLongitude };
  throw new PredicateError(
    'missing_capability',
    'the technique needs an ephemeris this runner lacks',
  );
}

/** `n + 1` instants from `from` to `to`, both included, at most `step` apart. */
function samples(from: number, to: number, step: number): number[] {
  const n = Math.max(1, Math.ceil((to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}

export function createWesternSoft(): SoftPredicateFn {
  /** Transit longitudes of one planet over one span: the same for every window, so computed once. */
  const cache = new Map<string, Float64Array>();
  const series = (
    src: { tag: string; at: Longitude },
    p: Planet,
    from: number,
    to: number,
    step: number,
  ) => {
    const key = `${src.tag}|${p}|${from}|${to}|${step}`;
    let s = cache.get(key);
    if (!s) {
      s = Float64Array.from(samples(from, to, step), (t) => src.at(p, t));
      if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value as string);
      cache.set(key, s);
    }
    return s;
  };

  function holds(
    t: Technique,
    rule: ParsedRule,
    a: {
      src: { tag: string; at: Longitude };
      natalMs: number;
      from: number;
      to: number;
      orb: number;
      angles: Record<Angle, number | null>;
    },
  ): boolean {
    const { src, natalMs, from, to, orb } = a;
    const targets = rule.angles.flatMap((n) => {
      const v = a.angles[n];
      return v === null ? [] : rule.offsets.map((o) => norm360(v + o));
    });
    const hit = (lon: number) => targets.some((x) => Math.abs(wrap180(lon - x)) <= orb);
    // One step per planet: the span in which it moves no more than the orb's width (2 x orb), so no pass is missed.
    const stepDays = (p: Planet) => (2 * orb) / MAX_SPEED[p];
    // The ephemeris time of the person's life on `ms` (a day for a year).
    const lifeMs = (ms: number) => natalMs + (ms - natalMs) / TROPICAL_YEAR_DAYS;

    if (t.kind === 'western.transit_to_angle')
      return rule.planets.some((p) =>
        series(src, p, from, to, Math.max(HOUR, stepDays(p) * DAY)).some(hit),
      );
    if (t.kind === 'western.secondary_progression')
      return rule.planets.some((p) =>
        samples(from, to, Math.max(DAY, stepDays(p) * TROPICAL_YEAR_DAYS * DAY)).some((ms) =>
          hit(src.at(p, lifeMs(ms))),
        ),
      );
    // western.solar_arc: the natal planet moved on by the arc the progressed Sun has made.
    const sunAtBirth = src.at('sun', natalMs);
    const arcs = samples(from, to, Math.max(DAY, stepDays('sun') * TROPICAL_YEAR_DAYS * DAY)).map(
      (ms) => norm360(src.at('sun', lifeMs(ms)) - sunAtBirth),
    );
    return rule.planets.some((p) => {
      const natal = src.at(p, natalMs);
      return arcs.some((arc) => hit(norm360(natal + arc)));
    });
  }

  return (value, spec, ctx): SoftEvaluation => {
    const t = ctx.technique;
    if (value.kind !== 'event' || spec.technique !== t.id || t.tradition !== 'western')
      throw new PredicateError(
        'value_refused',
        'a Western technique reads an event of its own technique',
      );
    if (!ctx.capabilities.has('kernel.angles'))
      throw new PredicateError('missing_capability', 'kernel.angles is missing');
    const when = eventWhen(value.date, ctx.precision);
    if (!when) throw new PredicateError('value_refused', 'the event date cannot be read');

    const rules = rulesForEvent(t, value.category).filter(
      (r) => spec.rule === undefined || r.id === spec.rule,
    );
    if (spec.rule !== undefined && !t.rules.some((r) => r.id === spec.rule))
      throw new PredicateError('value_refused', 'the technique has no such rule');
    if (!rules.length) return { kind: 'soft', score: NO_SCORE };

    for (const r of rules) {
      const why = westernInertReason(r, ctx);
      if (why) throw new PredicateError(why, 'the rule cannot be tested for this window');
    }
    const place = ctx.place as NonNullable<typeof ctx.place>;
    const src = longitudeSource(t, ctx.capabilities);
    const natalMs = Math.floor((ctx.window.start + ctx.window.end) / 2);
    // An event before the person was born has no natal chart to be tested against: nothing is tried.
    const to = dayMs(when.to) + DAY;
    if (to <= natalMs) return { kind: 'soft', score: NO_SCORE };
    const from = Math.max(dayMs(when.from), natalMs);
    const { asc, mc } = ascMc(natalMs, place.lat, place.lon);
    const angles: Record<Angle, number | null> = {
      asc,
      dsc: asc === null ? null : norm360(asc + 180),
      mc,
      ic: norm360(mc + 180),
    };
    const orb = orbFor(t, when.precision);
    let held = 0;
    for (const r of rules)
      if (holds(t, parseRule(r), { src, natalMs, from, to, orb, angles })) held++;
    const score: SoftScore = { held, tried: rules.length };
    return { kind: 'soft', score };
  };
}

/** The shared instance (its cache is bounded and only saves work). A runner that wants a private cache calls `createWesternSoft()`. */
export const westernSoft: SoftPredicateFn = createWesternSoft();
