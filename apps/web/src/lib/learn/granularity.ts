// The granularity ladder (plan 5.3, 5.4, 5.5): which controls and which step units a view can use, given what is known
// about the birth, and the plain reason (a catalog key) for each one that is off. Pure: no Svelte, no clock, no network.
// Every string it returns is a catalog key; the words live in the `learn` area. Nothing here says what a placement means.

/** The step units, coarse to fine. The last two exist only while the extension toggle is on (plan 5.4). */
export const UNITS = ['decade', 'year', 'month', 'day', 'shichen', 'slice10m', 'slice50s'] as const;
export type Unit = (typeof UNITS)[number];

export const EXTENSION_UNITS = ['slice10m', 'slice50s'] as const satisfies readonly Unit[];
export const isExtensionUnit = (u: Unit): boolean =>
  (EXTENSION_UNITS as readonly Unit[]).includes(u);
export const isUnit = (v: unknown): v is Unit =>
  typeof v === 'string' && (UNITS as readonly string[]).includes(v);

/** True for a unit finer than a day: 时辰 and the two slices. */
export const finerThanDay = (u: Unit): boolean => UNITS.indexOf(u) > UNITS.indexOf('day');

/** Turning the extension off while a slice is selected falls back to 时辰. */
export function fallbackUnit(unit: Unit, extension: boolean): Unit {
  return !extension && isExtensionUnit(unit) ? 'shichen' : unit;
}

/** Whether a change of this layer, seen on a live tick, may be announced (plan 5.5): 时辰 and coarser, never a slice. */
export const announcesLiveChange = (u: Unit): boolean => !isExtensionUnit(u);

export type Cadence = 'second' | 'minute' | 'none';
/** Ticks by the finest active layer: 50-second slices every second, 10-minute slices, 时辰 or a shown time of day on the minute, a date alone not at all. */
export function cadenceOf(layers: {
  unit?: Unit | null | undefined;
  timeOfDay?: boolean | undefined;
}): Cadence {
  if (layers.unit === 'slice50s') return 'second';
  if (layers.unit === 'slice10m' || layers.unit === 'shichen' || layers.timeOfDay) return 'minute';
  return 'none';
}
export const CADENCE_MS: Record<Cadence, number> = { second: 1000, minute: 60_000, none: 0 };

// ---- what is known, what a view needs ----

export const FACTS = ['date', 'time', 'place', 'zone', 'gender', 'shichen'] as const;
export type Fact = (typeof FACTS)[number];
export type Known = Partial<Record<Fact, boolean>>;

export const VIEWS = [
  'western-planets',
  'western-houses',
  'western-sky',
  'bazi-natal',
  'bazi-luck',
  'bazi-flow',
  'ziwei-natal',
  'ziwei-periods',
  'ziwei-month-day',
  'ziwei-hour',
  'ziwei-fine',
] as const;
export type View = (typeof VIEWS)[number];

export const CONTROLS = [
  'date',
  'time',
  'shichen',
  'zone',
  'place',
  'gender',
  'houseSystem',
  'nodeType',
  'extraBodies',
  'trueSolarTime',
  'lateZi',
  'asOfDate',
  'asOfTime',
  'asOfSecond',
] as const;
export type ControlId = (typeof CONTROLS)[number];

/** The catalog keys of the reasons (the words are in the `learn` area). `needsFacts` takes the missing facts as `{facts}`. */
export type ReasonKey = (typeof R)[keyof typeof R];

export interface ControlPlan {
  id: ControlId;
  enabled: boolean;
  /** Catalog key of the plain reason; present exactly when `enabled` is false. */
  reasonKey?: ReasonKey;
}
export interface UnitPlan {
  unit: Unit;
  enabled: boolean;
  reasonKey?: ReasonKey;
}
export interface ViewPlan {
  view: View;
  /** The facts the view cannot run without that are not known. */
  missing: Fact[];
  /** Why the view cannot run; `BIRTH_TIME_UNKNOWN` is the provider's own code for a 紫微 chart without a 时辰. Never a guess. */
  blocked?: { code: 'BIRTH_TIME_UNKNOWN' | 'NEEDS_FACTS'; reasonKey: ReasonKey };
  controls: ControlPlan[];
  units: UnitPlan[];
  /** Whether the "Show 流分 and 流秒" toggle belongs to this view. */
  extensionToggle: boolean;
}

type Chart = 'western' | 'bazi' | 'ziwei';
interface ControlSpec {
  id: ControlId;
  /** Facts the control needs; off, with `reason`, while one is unknown. */
  needs?: Fact[];
  /** Never usable in this view: shown off with this reason (a place changes nothing for the planets). */
  never?: boolean;
  reason?: ReasonKey;
}
interface ViewSpec {
  chart: Chart;
  needs: Fact[];
  controls: ControlSpec[];
  /** The deepest unit of the ladder; the ladder is UNITS up to it, 'none' for a natal view with no as-of axis. */
  depth: Unit | 'none';
}

const R = {
  needsTime: 'learn.reason.needsTime',
  needsPlaceTime: 'learn.reason.needsPlaceAndTime',
  needsFacts: 'learn.reason.needsFacts',
  needsHouseInputs: 'learn.reason.needsHouseInputs',
  zoneNeedsTime: 'learn.reason.zoneNeedsTime',
  geocentric: 'learn.reason.planetsGeocentric',
  birthTimeUnknown: 'learn.reason.birthTimeUnknown',
  baziNoSlices: 'learn.reason.baziNoSlices',
} as const;

const c = (id: ControlId, rest: Omit<ControlSpec, 'id'> = {}): ControlSpec => ({ id, ...rest });
const WESTERN_FULL = ['date', 'time', 'place', 'zone'] as const satisfies readonly Fact[];

const SPECS: Record<View, ViewSpec> = {
  'western-planets': {
    chart: 'western',
    needs: ['date'],
    controls: [
      c('date'),
      c('time'),
      c('zone', { needs: ['time'], reason: R.zoneNeedsTime }),
      c('place', { never: true, reason: R.geocentric }),
    ],
    depth: 'day',
  },
  'western-houses': {
    chart: 'western',
    needs: [...WESTERN_FULL],
    controls: [
      c('date'),
      c('time'),
      c('zone'),
      c('place'),
      c('houseSystem', { needs: [...WESTERN_FULL], reason: R.needsHouseInputs }),
      c('nodeType', { needs: [...WESTERN_FULL], reason: R.needsHouseInputs }),
      c('extraBodies', { needs: [...WESTERN_FULL], reason: R.needsHouseInputs }),
    ],
    depth: 'day',
  },
  'western-sky': {
    chart: 'western',
    needs: [...WESTERN_FULL],
    controls: [
      c('date'),
      c('time'),
      c('zone'),
      c('place'),
      c('houseSystem', { needs: [...WESTERN_FULL], reason: R.needsHouseInputs }),
      c('nodeType', { needs: [...WESTERN_FULL], reason: R.needsHouseInputs }),
      c('extraBodies', { needs: [...WESTERN_FULL], reason: R.needsHouseInputs }),
      c('asOfDate'),
      c('asOfTime'),
    ],
    depth: 'day',
  },
  'bazi-natal': {
    chart: 'bazi',
    needs: ['date', 'gender'],
    controls: [
      c('date'),
      c('gender'),
      c('time'),
      c('shichen'),
      c('zone', { needs: ['time'], reason: R.zoneNeedsTime }),
      c('lateZi', { needs: ['time'], reason: R.needsTime }),
      c('place'),
      c('trueSolarTime', { needs: ['time', 'place'], reason: R.needsPlaceTime }),
    ],
    depth: 'none',
  },
  'bazi-luck': {
    chart: 'bazi',
    needs: ['date', 'gender'],
    controls: [
      c('date'),
      c('gender'),
      c('time'),
      c('zone', { needs: ['time'], reason: R.zoneNeedsTime }),
    ],
    depth: 'year',
  },
  'bazi-flow': {
    chart: 'bazi',
    needs: ['date', 'gender'],
    controls: [
      c('date'),
      c('gender'),
      c('time'),
      c('shichen'),
      c('zone', { needs: ['time'], reason: R.zoneNeedsTime }),
      c('lateZi', { needs: ['time'], reason: R.needsTime }),
      c('asOfDate'),
      c('asOfTime'),
    ],
    depth: 'shichen',
  },
  'ziwei-natal': {
    chart: 'ziwei',
    needs: ['date', 'shichen', 'gender'],
    controls: [
      c('date'),
      c('shichen'),
      c('gender'),
      c('time'),
      c('zone', { needs: ['time'], reason: R.zoneNeedsTime }),
      c('place'),
      c('trueSolarTime', { needs: ['time', 'place'], reason: R.needsPlaceTime }),
    ],
    depth: 'none',
  },
  'ziwei-periods': {
    chart: 'ziwei',
    needs: ['date', 'shichen', 'gender'],
    controls: [
      c('date'),
      c('shichen'),
      c('gender'),
      c('time'),
      c('zone', { needs: ['time'], reason: R.zoneNeedsTime }),
      c('place'),
    ],
    depth: 'year',
  },
  'ziwei-month-day': {
    chart: 'ziwei',
    needs: ['date', 'shichen', 'gender'],
    controls: [
      c('date'),
      c('shichen'),
      c('gender'),
      c('time'),
      c('zone', { needs: ['time'], reason: R.zoneNeedsTime }),
      c('place'),
      c('asOfDate'),
    ],
    depth: 'day',
  },
  'ziwei-hour': {
    chart: 'ziwei',
    needs: ['date', 'shichen', 'gender'],
    controls: [
      c('date'),
      c('shichen'),
      c('gender'),
      c('time'),
      c('zone', { needs: ['time'], reason: R.zoneNeedsTime }),
      c('place'),
      c('asOfDate'),
      c('asOfTime'),
    ],
    depth: 'shichen',
  },
  'ziwei-fine': {
    chart: 'ziwei',
    needs: ['date', 'shichen', 'gender'],
    controls: [
      c('date'),
      c('shichen'),
      c('gender'),
      c('time'),
      c('zone', { needs: ['time'], reason: R.zoneNeedsTime }),
      c('place'),
      c('asOfDate'),
      c('asOfTime'),
      c('asOfSecond'),
    ],
    depth: 'slice50s',
  },
};

/**
 * The controls and units a view can use, given the known facts and the extension toggle (plan 5.3 as code). A 时辰 is known
 * when a birth time is. Nothing is guessed: a fact that is missing blocks the view (and the controls that depend on it) with
 * the reason, and a 紫微 chart without a 时辰 says `BIRTH_TIME_UNKNOWN`.
 */
export function planView(view: View, known: Known, extension = false): ViewPlan {
  const spec = SPECS[view];
  const has = (f: Fact) => (f === 'shichen' ? !!(known.shichen || known.time) : !!known[f]);
  const missing = spec.needs.filter((f) => !has(f));
  const blocked: ViewPlan['blocked'] =
    missing.length === 0
      ? undefined
      : spec.chart === 'ziwei' && missing.includes('shichen')
        ? { code: 'BIRTH_TIME_UNKNOWN', reasonKey: R.birthTimeUnknown }
        : { code: 'NEEDS_FACTS', reasonKey: R.needsFacts };

  const controls: ControlPlan[] = spec.controls
    // The second-of-the-day control belongs to the 流秒 layer, which exists only while the extension is on.
    .filter((s) => s.id !== 'asOfSecond' || extension)
    .map((s) => {
      // The inputs that fill the facts have no `needs`, so they stay on while the view is blocked.
      if (s.never || (s.needs ?? []).some((f) => !has(f)))
        return { id: s.id, enabled: false, reasonKey: s.reason ?? R.needsFacts };
      return { id: s.id, enabled: true };
    });

  const ladder: Unit[] =
    spec.depth === 'none'
      ? []
      : spec.depth === 'slice50s'
        ? UNITS.filter((u) => extension || !isExtensionUnit(u))
        : UNITS.slice(0, UNITS.indexOf(spec.depth) + 1);
  const units: UnitPlan[] = ladder.map((unit) =>
    blocked ? { unit, enabled: false, reasonKey: blocked.reasonKey } : { unit, enabled: true },
  );
  // 八字 stops at the hour pillar (plan 5.4): with the extension on, its slices are listed off, with the plain reason.
  if (spec.chart === 'bazi' && extension && spec.depth === 'shichen')
    for (const unit of EXTENSION_UNITS)
      units.push({ unit, enabled: false, reasonKey: R.baziNoSlices });

  return {
    view,
    missing,
    ...(blocked ? { blocked } : {}),
    controls,
    units,
    extensionToggle: ladder.includes('shichen'),
  };
}

/** The view a chart shows for the selected unit (the layer bar picks the unit; this picks what the controls are). */
export function viewForUnit(chart: 'ziwei' | 'bazi', unit: Unit | null | undefined): View {
  if (chart === 'bazi') return unit ? 'bazi-flow' : 'bazi-natal';
  if (!unit) return 'ziwei-natal';
  if (isExtensionUnit(unit)) return 'ziwei-fine';
  if (unit === 'shichen') return 'ziwei-hour';
  return unit === 'decade' || unit === 'year' ? 'ziwei-periods' : 'ziwei-month-day';
}
