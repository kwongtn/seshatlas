// MRE soft/ziwei: the 紫微 charts of the survivors (brief SO3, ADR-0110 item 4). A chart depends only on the (date, 时辰) iztro is given,
// the gender and the school's conventions, so the windows are turned into those keys first, each distinct key is charted once
// (cache), and at most `max_charts` NEW charts are made per run; the rest are counted as skipped, never dropped silently.
// A chart is kept as a small digest (where each stem's four 四化 stars sit), not the whole payload. Pure: no clock, no randomness.
import { ChartError } from '../../../providers/chart.js';
import {
  timeIndexOf,
  trueSolarShiftSeconds,
  type ZiweiPayload,
  ziweiFacts,
} from '../../../providers/ziwei.js';
import { utcToLocal, variantSegments } from '../../civil/index.js';
import type {
  CivilVariant,
  DeriveInput,
  Interval,
  Place,
  RunHooks,
  SchoolVariant,
  TzSegment,
} from '../../types.js';
import { chosenTechniques } from '../techniques/index.js';

const H = 3_600_000;
const DAY = 86_400_000;
/** Where the local clock (真太阳时 when the school asks) changes iztro's 时辰 index: 00:00, 01:00, 03:00 ... 21:00, 23:00 (晚子). */
const SLOT_STARTS = [0, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23].map((h) => h * H);
/** The twelve palace roles of iztro's zh-CN chart (`palace.key`) as the ids a rule uses. */
const PALACE_IDS: Readonly<Record<string, string>> = {
  命宫: 'life',
  兄弟: 'siblings',
  夫妻: 'spouse',
  子女: 'children',
  财帛: 'wealth',
  疾厄: 'health',
  迁移: 'travel',
  仆役: 'friends',
  交友: 'friends',
  官禄: 'career',
  田宅: 'property',
  福德: 'fortune',
  父母: 'parents',
};

/** What iztro is given, plus the pack: the cache key of the brief (date, 时辰, gender, school, pack hash). `date` is ISO. */
export interface ZiweiChartKey {
  readonly date: string;
  /** iztro's 时辰 index: 0 early 子, 1 丑 ... 11 亥, 12 late 子. */
  readonly time_index: number;
  readonly gender: 'female' | 'male';
  readonly school: string;
  readonly pack_hash: string;
}
export const ziweiChartId = (k: ZiweiChartKey): string =>
  `${k.date}|${k.time_index}|${k.gender}|${k.school}|${k.pack_hash}`;

/** For each heavenly stem (甲 ... 癸): the palace ids (sorted) holding the four 四化 stars of that stem in this chart. */
export type ZiweiDigest = Readonly<Record<string, readonly string[]>>;

/** The charts of one soft run. `digests` may be the cache the caller passed in; a key that is not in it was not charted. */
export interface ZiweiCharts {
  readonly pack_hash: string;
  readonly digests: ReadonlyMap<string, ZiweiDigest>;
  /** Distinct charts available for the windows (made now or taken from the cache). */
  readonly made: number;
  /** Distinct charts the windows need that were not made: over `max_charts`, or the library could not chart the date. */
  readonly skipped: number;
}

export const NO_CHARTS = (pack_hash: string): ZiweiCharts => ({
  pack_hash,
  digests: new Map(),
  made: 0,
  skipped: 0,
});

/**
 * The distinct charts a window needs under one variant, in time order: one per 时辰 slot the window touches, read on the variant's
 * clock (with 真太阳时 when the school asks, which needs the place's longitude). Steps slot by slot, so a window of a year is ~4,400
 * steps; `shortcut:` a 20-year window (95,000 slots) costs about 0.1 s, 0.5 s with 真太阳时, and is not chunked, upgrade if a checkpoint is ever missed.
 */
export function ziweiChartKeys(a: {
  window: Interval;
  civil: CivilVariant;
  place: Place | null;
  school: SchoolVariant;
  gender: 'female' | 'male';
  segments: readonly TzSegment[];
  pack_hash: string;
}): ZiweiChartKey[] {
  const solar = a.school.true_solar_time ? a.place : null;
  if (a.school.true_solar_time && !solar)
    throw new RangeError('True solar time needs the longitude of the place');
  const segs = variantSegments(a.civil, a.place, a.segments, a.window);
  const keys = new Map<string, ZiweiChartKey>();
  /** Records the slot holding `t` and returns the ms to the next slot boundary. */
  const visit = (t: number): number => {
    let wall = t + utcToLocal(t, segs).offset_s * 1000;
    if (solar) {
      const c = new Date(wall);
      const hours = c.getUTCHours() + c.getUTCMinutes() / 60 + c.getUTCSeconds() / 3600;
      wall += trueSolarShiftSeconds(t, solar.lon, hours) * 1000;
    }
    const d = new Date(wall);
    const key: ZiweiChartKey = {
      date: d.toISOString().slice(0, 10),
      time_index: timeIndexOf(d.getUTCHours()),
      gender: a.gender,
      school: a.school.id,
      pack_hash: a.pack_hash,
    };
    keys.set(ziweiChartId(key), key);
    const tod = wall - Math.floor(wall / DAY) * DAY;
    return (SLOT_STARTS.find((b) => b > tod) ?? DAY) - tod;
  };
  // At least a second per step: the shift moves a little between steps, so landing just short of a boundary must not loop.
  for (let t = a.window.start; t < a.window.end; t += Math.max(1000, Math.ceil(visit(t))));
  visit(a.window.end - 1);
  return [...keys.values()];
}

/** The digest of a chart payload. Throws when iztro names a palace or lacks the 四化 table (a library change, never case data). */
export function ziweiDigest(p: ZiweiPayload): ZiweiDigest {
  if (!p.mutagen_table) throw new Error('The 紫微 payload has no 四化 table');
  const home = new Map<string, string>();
  for (const pal of p.astrolabe.palaces) {
    const id = PALACE_IDS[pal.key ?? pal.name];
    if (!id) throw new Error('The 紫微 chart has a palace role this table does not know');
    for (const s of [...pal.majorStars, ...pal.minorStars, ...pal.adjectiveStars])
      home.set(s.key ?? s.name, id);
  }
  return Object.fromEntries(
    Object.entries(p.mutagen_table.stems).map(([stem, stars]) => [
      stem,
      [...new Set(stars.flatMap((s) => home.get(s) ?? []))].sort(),
    ]),
  );
}

/** The year convention of the school as iztro words it: 立春 is `exact`, 正月初一 is `normal`. */
export const divideOf = (school: Pick<SchoolVariant, 'year_divide'>) =>
  school.year_divide === 'lichun' ? ('exact' as const) : ('normal' as const);

async function chartOf(k: ZiweiChartKey, school: SchoolVariant): Promise<ZiweiDigest> {
  // The key is already the clock iztro reads (真太阳时 applied), so the chart is asked for as a plain UTC wall clock.
  const hour = k.time_index === 0 ? 0 : k.time_index === 12 ? 23 : 2 * k.time_index;
  const at = `${k.date}T${String(hour).padStart(2, '0')}:30:00Z`;
  return ziweiDigest(
    await ziweiFacts(
      {
        occurred_at: at,
        tz: 'UTC',
        gender: k.gender,
        birth: { datetime: at, tz: 'UTC', time_known: 'exact' },
      },
      {
        as_of: at,
        language: 'zh-CN',
        true_solar_time: false,
        late_zi_next_day: school.late_zi_next_day,
        year_divide: divideOf(school),
        horoscope_divide: divideOf(school),
      },
    ),
  );
}

/**
 * Charts every (date, 时辰, gender, school) the survivors need, when a 紫微 technique is selected; otherwise nothing (and `iztro` is
 * never loaded). The budget is spent on whole (window, variant) groups, the ones needing fewest new charts first (ties in window
 * order), so as many windows as possible can be scored in full; a group that does not fit is skipped whole.
 * `cache` lets a caller keep charts across runs; it only grows by what this run makes, and only new charts count against the cap.
 */
export async function prepareZiweiCharts(
  input: Pick<DeriveInput, 'settings' | 'pack' | 'tz'> &
    Partial<Pick<DeriveInput, 'windows' | 'technique_ids'>>,
  hooks?: RunHooks,
  cache: Map<string, ZiweiDigest> = new Map(),
): Promise<ZiweiCharts> {
  const { settings, pack } = input;
  const chosen = chosenTechniques(pack, input.technique_ids ?? settings.soft.techniques);
  if (!chosen.some((t) => t.tradition === 'ziwei')) return NO_CHARTS(pack.hash);

  const needed = new Map<string, { key: ZiweiChartKey; school: SchoolVariant }>();
  const groups: ZiweiChartKey[][] = [];
  for (const w of input.windows ?? [])
    for (const v of w.variants) {
      const civil = settings.civil.find((c) => c.id === v.civil);
      const school = settings.schools.find((s) => s.id === v.school);
      const place = v.place === null ? null : settings.places.find((p) => p.id === v.place);
      if (!civil || !school || place === undefined)
        throw new RangeError('A window names a variant the case settings do not have');
      const keys = ziweiChartKeys({
        window: w,
        civil,
        place,
        school,
        gender: v.gender,
        segments: (v.place && input.tz.places[v.place]) || [],
        pack_hash: pack.hash,
      });
      for (const key of keys) needed.set(ziweiChartId(key), { key, school });
      groups.push(keys);
    }
  const missing = (g: readonly ZiweiChartKey[]) =>
    g.filter((k) => !cache.has(ziweiChartId(k))).map(ziweiChartId);
  const order = groups
    .map((g, i) => ({ g, i, n: missing(g).length }))
    .sort((a, b) => a.n - b.n || a.i - b.i);
  const total = Math.min(
    settings.max_charts,
    missing([...needed.values()].map((n) => n.key)).length,
  );

  let built = 0;
  const failed = new Set<string>();
  for (const { g } of order) {
    const todo = missing(g).filter((id) => !failed.has(id));
    if (built + todo.length > settings.max_charts) continue;
    for (const id of todo) {
      const n = needed.get(id);
      if (!n) continue;
      try {
        cache.set(id, await chartOf(n.key, n.school));
      } catch (e) {
        if (!(e instanceof ChartError)) throw e;
        failed.add(id);
      }
      built++;
      hooks?.progress({ phase: 'charts', done: built, total });
      await hooks?.checkpoint();
    }
  }
  const made = [...needed.keys()].filter((id) => cache.has(id)).length;
  return { pack_hash: pack.hash, digests: cache, made, skipped: needed.size - made };
}
