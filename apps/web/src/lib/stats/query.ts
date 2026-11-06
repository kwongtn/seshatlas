// The statistics filter lives in the URL query, in exactly the shape `GET /api/stats` takes, so a link
// and the request are one thing (like the timeline). Malformed keys in a hand-edited URL are dropped.
import {
  addDays,
  decodeQuery,
  encodeQuery,
  type PlacementRole,
  type RouteInput,
  StatsQuery,
  wallClock,
  zonedTimestamp,
} from '@seshatlas/core';
import { resolve } from '$app/paths';
import { shiftDate } from '../browse/calendar.js';
import { formatWhen, i18n, t } from '../i18n/index.svelte.js';

export type StatsParams = RouteInput<'GET /api/stats'>['query'];
export type Granularity = StatsParams['granularity'];

const KEYS = Object.keys(StatsQuery.shape) as (keyof typeof StatsQuery.shape)[];
export const ROLES: readonly PlacementRole[] = [
  'position',
  'jumper',
  'clarifier',
  'significator',
  'extra',
];

export function readStatsQuery(sp: URLSearchParams): StatsParams {
  const raw = decodeQuery(sp);
  const picked: Record<string, unknown> = {};
  for (const key of KEYS) {
    if (!(key in raw)) continue;
    const r = StatsQuery.shape[key].safeParse(raw[key]);
    if (r.success && r.data !== undefined) picked[key] = r.data;
  }
  let parsed = StatsQuery.safeParse(picked);
  if (!parsed.success) {
    // The only cross-field rule: `from` before `to`. Keep the start.
    delete picked.to;
    parsed = StatsQuery.safeParse(picked);
  }
  return parsed.success ? parsed.data : StatsQuery.parse({});
}

/** The query string (without `?`); the default granularity is implied. */
export function statsSearch(q: StatsParams): string {
  return encodeQuery({
    ...q,
    granularity: q.granularity === 'month' ? undefined : q.granularity,
  }).slice(1);
}

export function statsHref(q: StatsParams): string {
  const qs = statsSearch(q);
  return qs ? resolve(`/stats?${qs}`) : resolve('/stats');
}

export const isFiltered = (q: StatsParams) =>
  Object.entries(q).some(([k, v]) => k !== 'granularity' && v !== undefined);

/** The form's view of a query: plain strings for selects, inclusive local dates. */
export interface StatsDraft {
  method: string;
  deck: string;
  querent: string;
  from: string;
  to: string;
  tags: string[];
  roles: PlacementRole[];
  granularity: Granularity;
}

export function toDraft(q: StatsParams, tz: string): StatsDraft {
  let to = '';
  if (q.to) {
    const wall = wallClock(q.to, tz);
    to = wall.slice(11) === '00:00:00' ? shiftDate(wall.slice(0, 10), -1) : wall.slice(0, 10);
  }
  return {
    method: q.method ?? '',
    deck: q.deck ?? '',
    querent: q.querent ?? '',
    from: q.from ? wallClock(q.from, tz).slice(0, 10) : '',
    to,
    tags: [...(q.tags ?? [])],
    roles: [...(q.include_roles ?? ['position'])],
    granularity: q.granularity,
  };
}

/** The query a draft describes; `canonical` (set from a card page link) carries over from `base`. */
export function fromDraft(d: StatsDraft, base: StatsParams, tz: string): StatsParams {
  const defaultRoles = d.roles.length === 1 && d.roles[0] === 'position';
  return StatsQuery.parse({
    method: d.method || undefined,
    deck: d.deck || undefined,
    canonical: base.canonical,
    querent: d.querent || undefined,
    from: d.from ? zonedTimestamp(`${d.from}T00:00`, tz) : undefined,
    to: d.to ? zonedTimestamp(`${shiftDate(d.to, 1)}T00:00`, tz) : undefined,
    tags: d.tags.length ? [...d.tags] : undefined,
    include_roles: defaultRoles ? undefined : ROLES.filter((r) => d.roles.includes(r)),
    granularity: d.granularity,
  });
}

export interface StatsChip {
  id: string;
  label: string;
  /** The query with this chip removed. */
  without: StatsParams;
}

export interface ChipNames {
  tz: string;
  deck: (id: string) => string;
  card: (key: string) => string;
  /** An entity's name, when known. */
  entity: (id: string) => string | undefined;
}

/** Removable chips for the active filter, one per list value. Granularity is a view, not a filter. */
export function statsChips(q: StatsParams, names: ChipNames): StatsChip[] {
  const out: StatsChip[] = [];
  const day = (ts: string) => formatWhen(ts, names.tz, { dateStyle: 'medium' });
  const drop = (...keys: (keyof StatsParams)[]): StatsParams => {
    const next = { ...q };
    for (const k of keys) delete next[k];
    return next;
  };
  const each = (key: 'canonical' | 'tags', label: (v: string) => string) => {
    const values = q[key] ?? [];
    for (const v of values) {
      const rest = values.filter((x) => x !== v);
      out.push({
        id: `${key}:${v}`,
        label: label(v),
        without: { ...drop(key), ...(rest.length ? { [key]: rest } : {}) } as StatsParams,
      });
    }
  };

  if (q.method)
    out.push({
      id: 'method',
      label: t('browse.chip.method', { method: t('stats.method', { method: q.method }) }),
      without: drop('method'),
    });
  if (q.deck)
    out.push({
      id: 'deck',
      label: t('browse.chip.deck', { name: names.deck(q.deck) }),
      without: drop('deck'),
    });
  each('canonical', (v) => t('browse.chip.card', { name: names.card(v) }));
  if (q.querent) {
    const name =
      q.querent === 'self' || q.querent === 'anonymous' ? undefined : names.entity(q.querent);
    out.push({
      id: 'querent',
      label: name
        ? t('stats.chip.querent', { name })
        : t('browse.chip.querent', {
            who: q.querent === 'self' || q.querent === 'anonymous' ? q.querent : 'entity',
          }),
      without: drop('querent'),
    });
  }
  each('tags', (v) => t('browse.chip.tag', { tag: v }));
  if (q.from || q.to) {
    const label =
      q.from && q.to
        ? t('browse.chip.range', { from: day(q.from), to: day(addDays(q.to, -1, names.tz)) })
        : q.from
          ? t('browse.chip.from', { from: day(q.from) })
          : t('browse.chip.until', { to: day(addDays(q.to as string, -1, names.tz)) });
    out.push({ id: 'dates', label, without: drop('from', 'to') });
  }
  if (q.include_roles)
    out.push({
      id: 'roles',
      label: t('stats.chip.roles', { roles: roleList(q.include_roles) }),
      without: drop('include_roles'),
    });
  return out;
}

export function roleList(roles: readonly PlacementRole[]): string {
  return new Intl.ListFormat(i18n.locale, { type: 'conjunction' }).format(
    roles.map((role) => t('stats.role', { role })),
  );
}
