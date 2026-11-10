// The learners' routes (M8.5 L1, ADR-0094): `POST /api/learn/sky-window` and `POST /api/learn/flow`. Typed values are not a person: nothing
// here names an entity, and the server stores nothing (no snapshot, no row, no export record). Numbers only; no word of interpretation (P2).
import { z } from 'zod';
import { IanaTz, IsoDate, ruleIssue, Timestamp } from '../../domain/common.js';
import { Gender } from '../../domain/entity.js';
import { LEARN_LIMITS } from '../../learn/tiers.js';
import type { BaziFlow } from '../../providers/bazi-flow.js';
import { AYANAMSAS, HOUSE_SYSTEMS } from '../../providers/ephemeris.js';
import type { ZiweiAxis, ZiweiFlow } from '../../providers/ziwei-flow.js';

const Place = z.strictObject({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

/** A body id of the active western pack's `bodies.yaml` (`chiron`, `ceres`, ...): the pack's own pattern. */
const BodyId = z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/);

/**
 * What a window may change about the person's own chart settings. Every field is optional and comes from an enumeration (or, for
 * `extra_bodies`, from the ids of the active pack, checked by the server); a field left out takes the person's active setting.
 */
export const SkyWindowOptions = z.strictObject({
  house_system: z.enum(HOUSE_SYSTEMS).optional(),
  node: z.enum(['true', 'mean']).optional(),
  lilith: z.enum(['none', 'mean', 'true']).optional(),
  zodiac: z.enum(['tropical', 'sidereal']).optional(),
  ayanamsa: z.enum(AYANAMSAS).optional(),
  extra_bodies: z.array(BodyId).max(16).optional(),
});
export type SkyWindowOptions = z.infer<typeof SkyWindowOptions>;

/**
 * `POST /api/learn/sky-window`. Steps are not part of the request: the error budget of ADR-0089 is only proved at its tiers, so the
 * server picks them (6 or 12 h for the Moon, nodes and Lilith, 1 day for the rest, 1, 2 or 4 minutes for the houses by latitude).
 *
 * - `axis: 'time'` (default): nodes along real time from `from` for `span_s` seconds; houses at most 36 hours.
 * - `axis: 'date'`: bodies as above; houses once per local day at the local clock time of `from` in `tz`, NOT to be interpolated
 *   (`houses.snap`); up to a year.
 * - `axis: 'latitude'`: houses only, one instant (`from`), longitude `place.lon`, nodes every 0.5 degree from 60 S to 60 N; `place.lat` is not read.
 * - `exact: true`: ONE instant, no `span_s`, numbers unrounded (the settle request: the readout then agrees with a saved chart).
 */
export const SkyWindowRequest = z
  .strictObject({
    from: Timestamp,
    span_s: z
      .int()
      .min(60)
      .max(LEARN_LIMITS.body_days * 86_400)
      .optional(),
    exact: z.boolean().optional(),
    series: z
      .array(z.enum(['bodies', 'houses']))
      .min(1)
      .max(2),
    axis: z.enum(['time', 'date', 'latitude']).optional(),
    place: Place.optional(),
    /** The zone of the local labels and of the whole days of a date axis. Default: the person's zone. */
    tz: IanaTz.optional(),
    options: SkyWindowOptions.optional(),
  })
  .superRefine((b, ctx) => {
    const axis = b.axis ?? 'time';
    if (new Set(b.series).size !== b.series.length)
      ruleIssue(ctx, 'SERIES_DUPLICATE', 'Each series is named once', ['series']);
    if (b.exact) {
      if (b.span_s !== undefined)
        ruleIssue(ctx, 'SPAN_UNEXPECTED', 'An exact request is one instant: no span_s', ['span_s']);
      if (axis !== 'time')
        ruleIssue(ctx, 'AXIS_UNEXPECTED', 'An exact request has no axis', ['axis']);
    } else if (axis === 'latitude') {
      if (b.span_s !== undefined)
        ruleIssue(ctx, 'SPAN_UNEXPECTED', 'A latitude axis is one instant: no span_s', ['span_s']);
      if (b.series.length !== 1 || b.series[0] !== 'houses')
        ruleIssue(ctx, 'SERIES_UNSUPPORTED', 'A latitude axis serves the houses only', ['series']);
    } else if (b.span_s === undefined)
      ruleIssue(ctx, 'SPAN_REQUIRED', 'A window needs span_s', ['span_s']);
    if (b.series.includes('houses') && !b.place)
      ruleIssue(ctx, 'PLACE_REQUIRED', 'The houses need a place', ['place']);
  });
export type SkyWindowRequest = z.input<typeof SkyWindowRequest>;

const Reason = z.enum(['unsupported', 'needs_data_files', 'out_of_range', 'error']);
export type SkyReason = z.infer<typeof Reason>;

/** One body: the nodes' ecliptic longitudes (unwrapped, continuous across 0/360), speeds in degrees per day, and where not to interpolate. */
export const SkyBodySeries = z.strictObject({
  lon: z.array(z.number()),
  speed: z.array(z.number()),
  /** `k` is listed when the curve is not continuous between node `k-1` and node `k` (the data mode changed). */
  breaks: z.array(z.int().nonnegative()),
  /** Runs of the data the nodes came from (`swieph`, `moseph`): `mode` holds from node `from` on. */
  modes: z.array(z.strictObject({ from: z.int().nonnegative(), mode: z.string() })),
});
export type SkyBodySeries = z.infer<typeof SkyBodySeries>;

/** Bodies that share their nodes (the fast tier and the slow tier are two blocks). `t` is the Julian day (UT) of each node. */
export const SkyBodyBlock = z.strictObject({
  t: z.array(z.number()),
  series: z.record(z.string(), SkyBodySeries),
});

/** The series of the houses block, in this order. */
export const SKY_HOUSE_SERIES = [
  'asc',
  'mc',
  'vertex',
  ...Array.from({ length: 12 }, (_, i) => `cusp${i + 1}`),
] as const;

export const SkyHouseSeries = z.strictObject({
  lon: z.array(z.number()),
  breaks: z.array(z.int().nonnegative()),
});

export const SkyHouses = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('ok'),
    /** Node abscissae: Julian days (UT) on the time and date axes, degrees of latitude on the latitude axis. */
    t: z.array(z.number()),
    /** True on a date axis: the nodes are whole local days and are NOT interpolated (the angles turn 361 degrees a day). */
    snap: z.boolean(),
    series: z.record(z.string(), SkyHouseSeries),
    /** Runs of the house system actually used: Placidus and Koch become Porphyry inside the polar circle. */
    used: z.array(z.strictObject({ from: z.int().nonnegative(), system: z.enum(HOUSE_SYSTEMS) })),
  }),
  z.strictObject({ status: z.literal('unavailable'), reason: Reason }),
]);
export type SkyHouses = z.infer<typeof SkyHouses>;

export const SkyWindow = z.strictObject({
  backend: z.strictObject({ id: z.string(), version: z.string(), data: z.string() }),
  /** The options in force after the person's settings and the request's overrides ("Options in use"). `bodies` are the backend bodies of `bodies.blocks`. */
  options: z.strictObject({
    house_system: z.enum(HOUSE_SYSTEMS),
    node: z.enum(['true', 'mean']),
    lilith: z.enum(['none', 'mean', 'true']),
    zodiac: z.enum(['tropical', 'sidereal']),
    ayanamsa: z.enum(AYANAMSAS).nullable(),
    extra_bodies: z.array(z.string()),
    pack: z.string().nullable(),
    bodies: z.array(z.string()),
  }),
  tz: z.string(),
  axis: z.enum(['time', 'date', 'latitude']),
  exact: z.boolean(),
  /** The zone's UTC offset from a Julian day on (the first entry starts the window): the browser formats local labels from it, without a tz database. */
  offsets: z.array(z.strictObject({ from_jd: z.number(), utc_offset_s: z.int() })),
  bodies: z
    .strictObject({
      blocks: z.array(SkyBodyBlock),
      /** A body the backend cannot give for this window (all of it, never a part). */
      unavailable: z.array(z.strictObject({ body: z.string(), reason: Reason })),
    })
    .optional(),
  houses: SkyHouses.optional(),
});
export type SkyWindow = z.infer<typeof SkyWindow>;

// ---- flow ----

const BirthBody = z.strictObject({
  date: IsoDate,
  /** `HH:mm` on the wall clock of `tz`; absent = date only. */
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm')
    .optional(),
  tz: IanaTz,
  place: Place.optional(),
});

/** The unit lists of a 紫微 scrubber (`ziweiAxis`, ADR-0091): which unit of which parent. */
export const LearnAxisSpec = z.discriminatedUnion('layer', [
  z.strictObject({ layer: z.literal('decadal') }),
  z.strictObject({ layer: z.literal('age'), decadal: z.int().min(0).max(40) }),
  z.strictObject({ layer: z.literal('yearly'), decadal: z.int().min(0).max(40) }),
  z.strictObject({ layer: z.literal('monthly'), year: z.int().min(1).max(9999) }),
  z.strictObject({
    layer: z.literal('daily'),
    year: z.int().min(1).max(9999),
    month: z.int().min(1).max(12),
    leap: z.boolean().exactOptional(),
  }),
  z.strictObject({ layer: z.literal('hourly'), date: IsoDate }),
]);
export type LearnAxisSpec = z.infer<typeof LearnAxisSpec>;

/**
 * `POST /api/learn/flow`. Exactly one of `at` (the layer items of up to 64 instants: `baziFlow` / `ziweiFlow`, ADR-0090/0091) and `axis`
 * (the unit lists of 紫微 only). The person's own settings and school decide the options; `as_of_tz` (default the person's zone)
 * is the zone the instants are read on. The birth is typed: it is not a person.
 */
export const LearnFlowBody = z
  .strictObject({
    chart: z.enum(['ziwei', 'bazi']),
    birth: BirthBody,
    gender: Gender.nullable().optional(),
    as_of_tz: IanaTz.optional(),
    at: z.array(Timestamp).max(LEARN_LIMITS.instants).optional(),
    axis: LearnAxisSpec.optional(),
  })
  .superRefine((b, ctx) => {
    if ((b.at === undefined) === (b.axis === undefined))
      ruleIssue(ctx, 'AT_OR_AXIS', 'Send either at or axis', ['at']);
    if (b.axis && b.chart !== 'ziwei')
      ruleIssue(ctx, 'AXIS_UNSUPPORTED', 'Unit lists exist for 紫微 only', ['axis']);
  });
export type LearnFlowBody = z.input<typeof LearnFlowBody>;

const isObject = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The provider outputs untouched (their types are the contract; a response check does not walk them). */
export const LearnFlow = z.union([
  z.strictObject({ chart: z.literal('ziwei'), flow: z.custom<ZiweiFlow>(isObject) }),
  z.strictObject({ chart: z.literal('bazi'), flow: z.custom<BaziFlow>(isObject) }),
  z.strictObject({ chart: z.literal('ziwei'), axis: z.custom<ZiweiAxis>(isObject) }),
]);
export type LearnFlow = z.infer<typeof LearnFlow>;
