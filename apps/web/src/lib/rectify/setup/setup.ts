// Pure helpers of the Set-up screen (MRE.3 U2): the range arithmetic, the place drafts, the lists of clock rules and school
// conventions, and the runner order. No clock is read and nothing is random; every day is an ISO text compared as text.
import {
  type CivilVariant,
  type DateRangeSetting,
  Place,
  RECTIFY_LIMITS,
  type RunnerKind,
  type SchoolPreset,
  type SchoolVariant,
} from '@seshatlas/core';

const DAY = 86_400_000;
export const SPAN = RECTIFY_LIMITS.span;

// ------------------------------------------------------------------------------------------------ range

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const utcOf = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** `empty` = nothing typed; `invalid` = not a real day; `outside` = a real day outside 1900-2030; `ok`. */
export type DayCheck = 'empty' | 'invalid' | 'outside' | 'ok';
export function checkDay(text: string): DayCheck {
  if (text === '') return 'empty';
  const m = ISO.exec(text);
  if (!m) return 'invalid';
  const ms = utcOf(text);
  // A round trip catches 2023-02-31, which Date.parse would not refuse on every engine.
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== text) return 'invalid';
  return text < SPAN.from || text > SPAN.to ? 'outside' : 'ok';
}

/** The last day of a range of `years` calendar years that starts on `from` (2000-01-01 and 20 gives 2019-12-31). */
export function lastDayAfter(from: string, years: number): string {
  const [y, m, d] = from.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y + years, m - 1, d) - DAY).toISOString().slice(0, 10);
}

/** The end the screen proposes for a start: the default length (20 years), never past the span. */
export function defaultEnd(from: string): string {
  const end = lastDayAfter(from, RECTIFY_LIMITS.default_range_years);
  // biome-ignore lint/complexity/useMathMinMax: ISO days compare as text; Math.min would give NaN
  return end > SPAN.to ? SPAN.to : end;
}

export type RangeLevel = 'ok' | 'over20' | 'over60';
/** Over 20 years: a note; over 60: the stronger one (contracts 1, question 6). Calendar years, so the default length is exactly `ok`. */
export function rangeLevel(from: string, to: string): RangeLevel {
  if (to > lastDayAfter(from, RECTIFY_LIMITS.confirm_range_years)) return 'over60';
  if (to > lastDayAfter(from, RECTIFY_LIMITS.default_range_years)) return 'over20';
  return 'ok';
}

/** Days from `from` to `to`, both included. */
export const rangeDays = (from: string, to: string) =>
  Math.round((utcOf(to) - utcOf(from)) / DAY) + 1;
/** Years to one decimal (365.2425-day years), for the length line. */
export const rangeYears = (days: number) => Math.round((days / 365.2425) * 10) / 10;

export const sameRange = (a: DateRangeSetting | null, b: DateRangeSetting | null) =>
  a === b || (!!a && !!b && a.from === b.from && a.to === b.to && a.entered_as === b.entered_as);

/** The 农历 calendar of the lookup route runs 1901 to 2099; the span of this screen ends in 2030. */
export const LUNAR_YEARS = Object.freeze({ min: 1901, max: 2030 });
/** The zone the 农历 lookup is asked in; the answer is a calendar day, which the zone does not change. */
export const LUNAR_TZ = 'Asia/Shanghai';

// ------------------------------------------------------------------------------------------------ 农历 entry

export interface LunarDraft {
  /** A number input binds a number, or null when it is empty. */
  year: string | number | null;
  month: string;
  day: string;
  leap: boolean;
}
export const blankLunar = (): LunarDraft => ({ year: '', month: '1', day: '1', leap: false });
/** The typed year when it is a whole number the lookup can answer, else null. */
export function lunarYear(d: LunarDraft): number | null {
  const n = num(d.year);
  return Number.isInteger(n) && n >= LUNAR_YEARS.min && n <= LUNAR_YEARS.max ? n : null;
}
/** What the lookup said about one 农历 day. */
export type Resolved =
  | { state: 'idle' | 'busy' | 'failed' | 'missing' }
  | { state: 'ok'; date: string };

// ------------------------------------------------------------------------------------------------ places

/** What the fields hold: a number input binds a number, or null when it is empty or not a number. */
type Typed = string | number | null;
export interface PlaceDraft {
  id: string;
  name: string;
  lat: Typed;
  lon: Typed;
  tz: string;
}
export type PlaceField = 'lat' | 'lon' | 'tz' | 'name';

export const draftOfPlace = (p: Place): PlaceDraft => ({
  id: p.id,
  name: p.name ?? '',
  lat: p.lat,
  lon: p.lon,
  tz: p.tz,
});

const num = (v: Typed) =>
  typeof v === 'number' ? v : v === null || v.trim() === '' ? Number.NaN : Number(v);

/** The place a draft stands for, or the fields the contract refuses (the same Zod the server runs). */
export function placeOfDraft(d: PlaceDraft): { place: Place } | { bad: ReadonlySet<PlaceField> } {
  const name = d.name.trim();
  const r = Place.safeParse({
    id: d.id,
    ...(name ? { name } : {}),
    lat: num(d.lat),
    lon: num(d.lon),
    tz: d.tz,
  });
  if (r.success) return { place: r.data };
  return { bad: new Set(r.error.issues.map((i) => i.path[0] as PlaceField)) };
}

/** The lowest unused `p1` to `p5`, or null at the cap. */
export function freePlaceId(used: readonly string[]): string | null {
  for (let n = 1; n <= RECTIFY_LIMITS.max_places; n++) if (!used.includes(`p${n}`)) return `p${n}`;
  return null;
}

export const samePlaces = (a: readonly Place[], b: readonly Place[]) =>
  a.length === b.length &&
  a.every((p, i) => {
    const q = b[i] as Place;
    return (
      p.id === q.id && p.name === q.name && p.lat === q.lat && p.lon === q.lon && p.tz === q.tz
    );
  });

// ------------------------------------------------------------------------------------------------ clock rules

export const CIVIL_MAX = 4;
const MANUAL_MAX = 2;

/** `UTC+08:00`, `UTC-03:30`. */
export function utcLabel(minutes: number): string {
  const a = Math.abs(minutes);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `UTC${minutes < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

const kindOn = (civil: readonly CivilVariant[], kind: CivilVariant['kind']) =>
  civil.some((v) => v.kind === kind);

export const hasRule = (civil: readonly CivilVariant[], kind: 'tz_rule' | 'lmt') =>
  kindOn(civil, kind);
export const manualOffsets = (civil: readonly CivilVariant[]) =>
  civil.filter(
    (v): v is Extract<CivilVariant, { kind: 'manual_offset' }> => v.kind === 'manual_offset',
  );
export const canAddOffset = (civil: readonly CivilVariant[]) =>
  civil.length < CIVIL_MAX && manualOffsets(civil).length < MANUAL_MAX;

/** Ticks or unticks the tz rule or local mean time. The last rule cannot be unticked (a case needs one). */
export function toggleRule(
  civil: readonly CivilVariant[],
  kind: 'tz_rule' | 'lmt',
  on: boolean,
): CivilVariant[] {
  if (!on) return civil.length > 1 ? civil.filter((v) => v.kind !== kind) : [...civil];
  if (kindOn(civil, kind) || civil.length >= CIVIL_MAX) return [...civil];
  const added: CivilVariant = kind === 'tz_rule' ? { id: 'tz', kind } : { id: 'lmt', kind };
  return [...civil, added];
}

/** Adds a fixed offset of 0 minutes (UTC); the person types the real one. */
export function addOffset(civil: readonly CivilVariant[]): CivilVariant[] {
  if (!canAddOffset(civil)) return [...civil];
  const used = civil.map((v) => v.id);
  const id = ['off1', 'off2'].find((x) => !used.includes(x)) as string;
  return [...civil, { id, kind: 'manual_offset', minutes: 0 }];
}

export function removeRule(civil: readonly CivilVariant[], id: string): CivilVariant[] {
  return civil.length > 1 ? civil.filter((v) => v.id !== id) : [...civil];
}

export function setOffset(
  civil: readonly CivilVariant[],
  id: string,
  minutes: number,
): CivilVariant[] {
  return civil.map((v) => (v.id === id && v.kind === 'manual_offset' ? { ...v, minutes } : v));
}

/** A typed offset in minutes east of UTC: a whole number from -840 to 840, else null. */
export function parseMinutes(text: string): number | null {
  const n = num(text);
  return Number.isInteger(n) && n >= -840 && n <= 840 ? n : null;
}

// ------------------------------------------------------------------------------------------------ school conventions

export const SCHOOLS_MAX = 6;
export const CONVENTION_KEYS = ['late_zi_next_day', 'true_solar_time', 'year_divide'] as const;

/** A preset as a case's school: the id and the three conventions. No label: the pack names it, in the reader's language. */
export const variantOfPreset = (p: SchoolPreset): SchoolVariant => ({ id: p.id, ...p.conventions });

/**
 * The schools after ticking or unticking one, in the pack's order with any school the pack does not know after them.
 * The last school cannot be unticked and the sixth is the most.
 */
export function toggleSchool(
  schools: readonly SchoolVariant[],
  presets: readonly SchoolPreset[],
  id: string,
  on: boolean,
): SchoolVariant[] {
  if (!on) return schools.length > 1 ? schools.filter((s) => s.id !== id) : [...schools];
  const preset = presets.find((p) => p.id === id);
  if (!preset || schools.some((s) => s.id === id) || schools.length >= SCHOOLS_MAX)
    return [...schools];
  const next = [...schools, variantOfPreset(preset)];
  const order = (s: SchoolVariant) => {
    const i = presets.findIndex((p) => p.id === s.id);
    return i < 0 ? presets.length : i;
  };
  return next.sort((a, b) => order(a) - order(b));
}

// ------------------------------------------------------------------------------------------------ runner order

export const RUNNER_CHOICES = ['browser-server', 'server-browser', 'browser', 'server'] as const;
export type RunnerChoice = (typeof RUNNER_CHOICES)[number];

export const ORDER_OF: Readonly<Record<RunnerChoice, readonly RunnerKind[]>> = Object.freeze({
  'browser-server': ['browser-worker', 'server'],
  'server-browser': ['server', 'browser-worker'],
  browser: ['browser-worker'],
  server: ['server'],
});

export function choiceOfOrder(order: readonly RunnerKind[]): RunnerChoice {
  const key = order.join(',');
  return RUNNER_CHOICES.find((c) => ORDER_OF[c].join(',') === key) ?? 'browser-server';
}
