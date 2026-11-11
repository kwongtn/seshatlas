// MRE.2b R1 (docs/handoffs/mre-contracts.md 7.5): the explicit civil-time input of a browser derive. The server's offset segments are
// the first choice (one data set for both runners = parity); offline, this browser's own ICU makes them, and the result says so.
import {
  buildTzSegments,
  type CaseSettings,
  type Interval,
  type TzSegment,
  type TzSet,
  type TzSource,
  tzSetHash,
} from '@seshatlas/core';
import { call } from '../../api/client.svelte.js';

const DAY = 86_400_000;
/**
 * The zone data is requested this far beyond the search range. The engine clips its kernels' look-around (the widest is a 起运 walk,
 * 45 days, plus a year-precision answer, 183 days, plus its margin) to the zone data it was given, so data that stops at the range
 * would make the windows at the range's edge less exact. 400 days covers it.
 */
export const TZ_PAD_DAYS = 400;
const SESSION_ENTRIES = 40;

export type TzQuery = { tz: string; from: string; to: string };
/** The two fields of `TzSegmentsView` the runner reads (api.ts exports the schema but no type for it). */
export interface TzView {
  segments: readonly TzSegment[];
  data_version: string | null;
}
export type TzFetcher = (query: TzQuery) => Promise<TzView>;

export const apiTzFetcher: TzFetcher = (query) => call('GET /api/rectify/tz-segments', { query });

export interface ResolvedTz {
  tz: TzSet;
  /** True when another source than the one recorded in the case gave other segments: the web shows "civil-time data differs". */
  differs: boolean;
}

/** What the server told us this session, so editing an answer does not ask again (a failure is never kept). */
const fetched = new Map<string, Promise<TzView>>();
/** Tests only. */
export function forgetTzSession(): void {
  fetched.clear();
}

const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * The `TzSet` for a derive over `range` (the instants `effectiveRange` gives; null = nothing to search, nothing to fetch).
 * Zones come from the server per distinct IANA name; one that cannot be fetched (offline, refused) is built here by `buildTzSegments`,
 * and then `source.kind` is `browser`. Nothing is needed when no civil variant is a `tz_rule` (a manual offset or LMT brings its own).
 * shortcut: `differs` compares the whole set's hash with the recorded one only when the source kind changed, so a case that moved from
 * the server to this browser (or back) is told; a changed range or place list alone never raises it.
 */
export async function resolveTz(a: {
  settings: Pick<CaseSettings, 'places' | 'civil' | 'tz_source'>;
  range: Interval | null;
  fetchSegments?: TzFetcher;
}): Promise<ResolvedTz> {
  const { settings, range } = a;
  const fetchSegments = a.fetchSegments ?? apiTzFetcher;
  const needed = range !== null && settings.civil.some((c) => c.kind === 'tz_rule');
  if (!needed || !range) return { tz: { source: { kind: 'manual' }, places: {} }, differs: false };

  const from = isoDay(range.start - TZ_PAD_DAYS * DAY);
  const to = isoDay(range.end + TZ_PAD_DAYS * DAY);
  const zones = [...new Set(settings.places.map((p) => p.tz))].sort();
  let local = false;
  const versions = new Set<string>();
  const byZone = new Map<string, readonly TzSegment[]>();
  await Promise.all(
    zones.map(async (tz) => {
      const key = `${tz}|${from}|${to}`;
      let ask = fetched.get(key);
      if (!ask) {
        ask = fetchSegments({ tz, from, to });
        if (fetched.size >= SESSION_ENTRIES) fetched.clear();
        fetched.set(key, ask);
      }
      try {
        const view = await ask;
        if (view.data_version) versions.add(view.data_version);
        byZone.set(tz, view.segments);
      } catch {
        if (fetched.get(key) === ask) fetched.delete(key);
        local = true;
        byZone.set(tz, buildTzSegments(tz, Date.parse(from), Date.parse(to) + DAY));
      }
    }),
  );

  const places: TzSet['places'] = {};
  for (const p of settings.places) places[p.id] = [...(byZone.get(p.tz) ?? [])];
  const kind = local ? 'browser' : 'server';
  const hash = tzSetHash(places);
  const version = !local && versions.size === 1 ? [...versions][0] : undefined;
  const source: TzSource = { kind, hash, ...(version ? { data_version: version } : {}) };
  const was = settings.tz_source;
  const differs = !!was?.hash && was.kind !== kind && was.hash !== hash;
  return { tz: { source, places }, differs };
}
