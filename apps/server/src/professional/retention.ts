// Retention (M9, docs/handoffs/m9-contracts.md section 6, D11): which clients have outlived the policy the person set
// for them (`client.purge_after_months`). Computed live from the data; nothing here deletes or edits anything.
//
// Reference date of a client = the latest of the `occurred_at` of any live reading or session that has the client as
// querent or mention, and the entity's `created_at`. Due when reference + purge_after_months (calendar months, the
// owner's zone) is on or before today; `upcoming` = due within the next 60 days.
import { epochMs, type RetentionList, toOffsetTimestamp, wallClock } from '@seshatlas/core';
import { and, eq, inArray, isNull, max } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { entities, readingMentions, readings } from '../db/schema.js';
import { settingsDoc } from '../settings/store.js';

export const UPCOMING_DAYS = 60;
const DAY_MS = 24 * 3_600_000;

const dateIn = (ms: number, tz: string) => wallClock(toOffsetTimestamp(ms, tz), tz).slice(0, 10);

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** `YYYY-MM-DD` plus calendar months; a day the month lacks becomes its last day (31 Jan + 1 = 28 Feb). */
export function addMonths(date: string, months: number): string {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const pad = (n: number, w: number) => String(n).padStart(w, '0');
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(Math.min(d, lastDay), 2)}`;
}

/** The clients of `userId` past (`due`) or near (`upcoming`) their retention policy, soonest first. */
export async function retentionOf(
  app: AppContext,
  userId: string,
  nowMs: number = app.clock(),
): Promise<RetentionList> {
  const db = app.db;
  const tz = (await settingsDoc(app, userId)).tz;
  const clients = (
    await db.rows(
      db
        .select({
          id: entities.id,
          name: entities.name,
          created_at: entities.created_at,
          client: entities.client,
        })
        .from(entities)
        .where(
          and(
            eq(entities.user_id, userId),
            eq(entities.is_client, true),
            isNull(entities.deleted_at),
          ),
        ),
    )
  ).flatMap((c) =>
    c.client?.purge_after_months ? [{ ...c, months: c.client.purge_after_months }] : [],
  );
  if (!clients.length) return { due: [], upcoming: [] };
  const ids = clients.map((c) => c.id);

  const latest = new Map<string, number>();
  const note = (id: string, ms: number | null) => {
    if (ms !== null && ms > (latest.get(id) ?? Number.NEGATIVE_INFINITY)) latest.set(id, ms);
  };
  for (const r of await db.rows(
    db
      .select({ id: readings.querent_key, ms: max(readings.occurred_ms) })
      .from(readings)
      .where(
        and(
          eq(readings.user_id, userId),
          isNull(readings.deleted_at),
          inArray(readings.querent_key, ids),
        ),
      )
      .groupBy(readings.querent_key),
  ))
    note(r.id, r.ms);
  for (const r of await db.rows(
    db
      .select({ id: readingMentions.entity_id, ms: max(readings.occurred_ms) })
      .from(readingMentions)
      .innerJoin(readings, eq(readings.id, readingMentions.reading_id))
      .where(
        and(
          eq(readings.user_id, userId),
          isNull(readings.deleted_at),
          inArray(readingMentions.entity_id, ids),
        ),
      )
      .groupBy(readingMentions.entity_id),
  ))
    note(r.id, r.ms);

  const today = dateIn(nowMs, tz);
  const horizon = addDays(today, UPCOMING_DAYS);
  const rows = clients
    .map((c) => {
      const reference = Math.max(
        epochMs(c.created_at),
        latest.get(c.id) ?? Number.NEGATIVE_INFINITY,
      );
      return {
        entity_id: c.id,
        name: c.name,
        purge_after_months: c.months,
        reference_at: toOffsetTimestamp(reference, tz),
        due_on: addMonths(dateIn(reference, tz), c.months),
      };
    })
    .sort((a, b) =>
      a.due_on === b.due_on ? (a.entity_id < b.entity_id ? -1 : 1) : a.due_on < b.due_on ? -1 : 1,
    );
  return {
    due: rows.filter((r) => r.due_on <= today),
    upcoming: rows.filter((r) => r.due_on > today && r.due_on <= horizon),
  };
}
