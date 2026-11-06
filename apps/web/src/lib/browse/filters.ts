// The timeline filter lives in the URL query (linkable; the back button undoes a change). The query
// form is exactly the API's (`encodeQuery` of a ReadingFilter), so a saved filter, a link and the
// request are one shape. Unknown or malformed keys in a hand-edited URL are dropped, not fatal.
import {
  addDays,
  compareTimestamps,
  decodeQuery,
  encodeQuery,
  type FollowUpOutcome,
  ReadingFilter,
  readingFilterShape,
  wallClock,
  zonedTimestamp,
} from '@seshatlas/core';
import { resolve } from '$app/paths';
import { formatWhen, t } from '../i18n/index.svelte.js';
import { shiftDate } from './calendar.js';

export type Sort = 'occurred_desc' | 'occurred_asc' | 'relevance';
export interface TimelineQuery {
  filter: ReadingFilter;
  sort: Sort;
}

const KEYS = Object.keys(readingFilterShape) as (keyof typeof readingFilterShape)[];

export function readTimelineQuery(sp: URLSearchParams): TimelineQuery {
  const raw = decodeQuery(sp);
  const picked: Record<string, unknown> = {};
  for (const key of KEYS) {
    if (!(key in raw)) continue;
    const r = readingFilterShape[key].safeParse(raw[key]);
    if (r.success && r.data !== undefined) picked[key] = r.data;
  }
  let parsed = ReadingFilter.safeParse(picked);
  if (!parsed.success) {
    // The only cross-field rule: `from` before `to`. Keep the start.
    delete picked.to;
    parsed = ReadingFilter.safeParse(picked);
  }
  const filter = parsed.success ? parsed.data : {};
  const s = sp.get('sort');
  const sort: Sort = s === 'occurred_asc' || (s === 'relevance' && filter.q) ? s : 'occurred_desc';
  return { filter, sort };
}

/** The query string (without `?`); `relevance` is dropped without `q`, the default sort is implied. */
export function timelineSearch(filter: ReadingFilter, sort: Sort = 'occurred_desc'): string {
  const keep = sort === 'occurred_asc' || (sort === 'relevance' && filter.q);
  return encodeQuery({ ...filter, sort: keep ? sort : undefined }).slice(1);
}

export function timelineHref(filter: ReadingFilter, sort?: Sort): string {
  const qs = timelineSearch(filter, sort);
  return qs ? resolve(`/timeline?${qs}`) : resolve('/timeline');
}

export function isEmptyFilter(filter: ReadingFilter): boolean {
  return Object.values(filter).every((v) => v === undefined);
}

/** One local day in `tz` as a `from`/`to` pair (`to` exclusive). */
export function dayRange(date: string, tz: string): { from: string; to: string } {
  return {
    from: zonedTimestamp(`${date}T00:00`, tz),
    to: zonedTimestamp(`${shiftDate(date, 1)}T00:00`, tz),
  };
}

/** The day the filter is narrowed to, when it is exactly one local day. */
export function selectedDay(filter: ReadingFilter, tz: string): string | null {
  if (!filter.from || !filter.to) return null;
  const wall = wallClock(filter.from, tz);
  if (wall.slice(11) !== '00:00:00') return null;
  const day = wall.slice(0, 10);
  return compareTimestamps(dayRange(day, tz).to, filter.to) === 0 ? day : null;
}

/** The form's view of a filter: plain strings for selects, inclusive dates for the date inputs. */
export interface FilterDraft {
  kind: string;
  incomplete: boolean;
  deck_id: string;
  spread_id: string;
  canonical: string[];
  orientation_key: string;
  querent: string;
  tags: string[];
  from: string;
  to: string;
  /** '' (any), 'true' or 'false'. */
  has_photo: string;
  has_followup: string;
  outcome: FollowUpOutcome[];
  author_type: string;
  provider: string;
}

const flag = (v: boolean | undefined) => (v === undefined ? '' : String(v));

export function toDraft(f: ReadingFilter, tz: string): FilterDraft {
  let to = '';
  if (f.to) {
    const wall = wallClock(f.to, tz);
    to = wall.slice(11) === '00:00:00' ? shiftDate(wall.slice(0, 10), -1) : wall.slice(0, 10);
  }
  return {
    kind: f.kind?.[0] ?? '',
    incomplete: f.status === 'incomplete',
    deck_id: f.deck_id ?? '',
    spread_id: f.spread_id ?? '',
    canonical: [...(f.canonical ?? [])],
    orientation_key: f.orientation_key ?? '',
    querent: f.querent ?? '',
    tags: [...(f.tags ?? [])],
    from: f.from ? wallClock(f.from, tz).slice(0, 10) : '',
    to,
    has_photo: flag(f.has_photo),
    has_followup: flag(f.has_followup),
    outcome: [...(f.outcome ?? [])],
    author_type: f.author_type ?? '',
    provider: f.provider ?? '',
  };
}

/**
 * The filter a draft describes. Keys the form does not edit (`q`, `method`, `card_ref`, …) carry over
 * from `base`. Throws on an invalid draft (the form checks the date order first).
 */
export function fromDraft(d: FilterDraft, base: ReadingFilter, tz: string): ReadingFilter {
  const { q, method, card_ref, mentions_entity_id, question_category } = base;
  const list = <T>(xs: readonly T[]) => (xs.length ? [...xs] : undefined);
  return ReadingFilter.parse({
    q,
    method,
    card_ref,
    mentions_entity_id,
    question_category,
    kind: d.kind ? [d.kind] : undefined,
    status: d.incomplete ? 'incomplete' : undefined,
    deck_id: d.deck_id || undefined,
    spread_id: d.spread_id || undefined,
    canonical: list(d.canonical),
    orientation_key: d.orientation_key || undefined,
    querent: d.querent || undefined,
    tags: list(d.tags),
    from: d.from ? zonedTimestamp(`${d.from}T00:00`, tz) : undefined,
    to: d.to ? zonedTimestamp(`${shiftDate(d.to, 1)}T00:00`, tz) : undefined,
    has_photo: d.has_photo || undefined,
    has_followup: d.has_followup || undefined,
    outcome: list(d.outcome),
    author_type: d.author_type || undefined,
    provider: d.provider.trim() || undefined,
  });
}

export interface FilterChip {
  id: string;
  label: string;
  /** The filter with this chip removed. */
  without: ReadingFilter;
}

export interface ChipNames {
  tz: string;
  card?: (key: string) => string | undefined;
  deck?: (id: string) => string | undefined;
  spread?: (id: string) => string | undefined;
  orientation?: (key: string) => string | undefined;
}

type ListKey = 'kind' | 'canonical' | 'card_ref' | 'tags' | 'outcome';

/** Removable chips for the active filter, one per value of a list. */
export function filterChips(f: ReadingFilter, names: ChipNames): FilterChip[] {
  const out: FilterChip[] = [];
  const day = (ts: string) => formatWhen(ts, names.tz, { dateStyle: 'medium' });
  const drop = (...keys: (keyof ReadingFilter)[]): ReadingFilter => {
    const next = { ...f };
    for (const k of keys) delete next[k];
    return next;
  };
  const single = (key: keyof ReadingFilter, label: string) =>
    out.push({ id: key, label, without: drop(key) });
  const each = (key: ListKey, label: (v: string) => string) => {
    const values: readonly string[] = f[key] ?? [];
    for (const v of values) {
      const rest = values.filter((x) => x !== v);
      out.push({
        id: `${key}:${v}`,
        label: label(v),
        without: { ...drop(key), ...(rest.length ? { [key]: rest } : {}) } as ReadingFilter,
      });
    }
  };

  if (f.q) single('q', t('browse.chip.q', { q: f.q }));
  each('kind', (v) => t('browse.kind', { kind: v }));
  if (f.status) single('status', t('browse.chip.status', { status: f.status }));
  if (f.method) single('method', t('browse.chip.method', { method: f.method }));
  if (f.deck_id)
    single('deck_id', t('browse.chip.deck', { name: names.deck?.(f.deck_id) ?? f.deck_id }));
  if (f.spread_id)
    single(
      'spread_id',
      t('browse.chip.spread', { name: names.spread?.(f.spread_id) ?? f.spread_id }),
    );
  each('canonical', (v) => t('browse.chip.card', { name: names.card?.(v) ?? v }));
  each('card_ref', (v) => t('browse.chip.card', { name: names.card?.(v) ?? v }));
  if (f.orientation_key)
    single(
      'orientation_key',
      t('browse.chip.orientation', {
        label: names.orientation?.(f.orientation_key) ?? f.orientation_key,
      }),
    );
  if (f.querent)
    single(
      'querent',
      t('browse.chip.querent', {
        who: f.querent === 'self' || f.querent === 'anonymous' ? f.querent : 'entity',
      }),
    );
  if (f.mentions_entity_id) single('mentions_entity_id', t('browse.chip.mentions'));
  each('tags', (v) => t('browse.chip.tag', { tag: v }));
  if (f.question_category)
    single('question_category', t('browse.chip.category', { category: f.question_category }));
  if (f.from || f.to) {
    const label =
      f.from && f.to
        ? selectedDay(f, names.tz)
          ? day(f.from)
          : t('browse.chip.range', { from: day(f.from), to: day(addDays(f.to, -1, names.tz)) })
        : f.from
          ? t('browse.chip.from', { from: day(f.from) })
          : t('browse.chip.until', { to: day(addDays(f.to as string, -1, names.tz)) });
    out.push({ id: 'dates', label, without: drop('from', 'to') });
  }
  if (f.has_photo !== undefined)
    single('has_photo', t('browse.chip.photo', { has: String(f.has_photo) }));
  if (f.has_followup !== undefined)
    single('has_followup', t('browse.chip.followup', { has: String(f.has_followup) }));
  each('outcome', (v) => t('browse.chip.outcome', { outcome: v }));
  if (f.author_type) single('author_type', t('browse.chip.author', { author: f.author_type }));
  if (f.provider) single('provider', t('browse.chip.provider', { provider: f.provider }));
  return out;
}
