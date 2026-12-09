// Visibility rules shared by the tools (ADR-0022): readings that name an entity the client may not see
// do not exist for it; free text is redacted field by field, never by walking ids.
import type { Redactor } from '@seshatlas/core';
import { type SQL, sql } from 'drizzle-orm';
import { jsonAt } from '../db/fragments.js';

/** On `r` = readings: the reading names none of `ids` as querent, reader or mention. */
export function hiddenSql(ids: readonly string[]): SQL | undefined {
  if (!ids.length) return undefined;
  return sql`NOT (r.querent_key IN ${ids} OR coalesce(${jsonAt(sql`r.reader`, 'id')}, '') IN ${ids}
    OR EXISTS (SELECT 1 FROM reading_mentions m WHERE m.reading_id = r.id AND m.entity_id IN ${ids}))`;
}

const SKIP =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|sha256:[0-9a-f]{64}|\d{4}-\d{2}(?:-\d{2})?(?:T[\d:.+Z-]+)?)$/i;

/**
 * Redacts every free-text string in a value of known shape (a trailer, a statistics report). Ids, hashes
 * and timestamps are left alone, because the phone-number pattern would mangle long digit runs.
 */
export function redactStrings(r: Redactor, v: unknown): unknown {
  if (typeof v === 'string') return SKIP.test(v) ? r.date(v) : r.text(v);
  if (Array.isArray(v)) return v.map((x) => redactStrings(r, x));
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactStrings(r, x)]));
  return v;
}

/** Free-form JSON the person wrote (card correspondences): its keys are text too. */
export function redactJson(r: Redactor, v: unknown): unknown {
  if (typeof v === 'string') return r.text(v);
  if (Array.isArray(v)) return v.map((x) => redactJson(r, x));
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [r.text(k), redactJson(r, x)]));
  return v;
}

/** A nullable free-text field (question category, relationship) as the client may see it. */
export const redactNullable = (text: Redactor['text'], s: string | null | undefined) =>
  s ? text(s) : (s ?? null);

/** A date the owner asked to see by month only (`coarsen_dates`): `YYYY-MM-DD...` becomes `YYYY-MM`. */
export const redactDate = (r: Redactor, s: string | null | undefined) =>
  s ? r.date(s) : (s ?? null);

/** A prediction's horizon keeps the person's own phrase ("until Alex's birthday"): that is free text. */
export const redactHorizon = <
  H extends { from: string | null; to: string | null; relative: string | null },
>(
  r: Redactor,
  h: H,
): H => ({
  ...h,
  from: redactDate(r, h.from),
  to: redactDate(r, h.to),
  relative: redactNullable(r.text, h.relative),
});

export function defined<T extends object>(o: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as never;
}
