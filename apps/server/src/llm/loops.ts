// Open loops and the read-only ICS feed (SPEC §8.7). Both read only open predictions of accepted,
// non-deleted interpretations of live readings (P10).
import { AppError, epochMs, type OpenLoopsQuery } from '@seshatlas/core';
import { and, asc, eq, gte, isNotNull, isNull, lte, type SQL, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { safeEqual } from '../auth/crypto.js';
import { interpretations, predictions, readings, settings, users } from '../db/schema.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { acceptedInterpretation, predictionView } from '../readings/views.js';
import { icsToken } from '../settings/routes.js';

const WEEK_MS = 7 * 86_400_000;

/** Open predictions with a check-in, from accepted interpretations of live readings. */
async function openPredictions(req: Req, userId: string, extra: SQL[] = [], limit?: number) {
  const q = req.app.db
    .select({
      p: predictions,
      kind: readings.kind,
      occurred_at: readings.occurred_at,
      tz: readings.tz,
      question: readings.question,
      author: interpretations.author,
    })
    .from(predictions)
    .innerJoin(interpretations, eq(interpretations.id, predictions.interpretation_id))
    .innerJoin(readings, eq(readings.id, predictions.reading_id))
    .where(
      and(
        eq(readings.user_id, userId),
        isNull(readings.deleted_at),
        acceptedInterpretation,
        isNull(predictions.deleted_at),
        eq(predictions.status, 'open'),
        isNotNull(predictions.check_in_ms),
        ...extra,
      ),
    )
    .orderBy(asc(predictions.check_in_ms), asc(predictions.id));
  return limit === undefined ? await req.app.db.rows(q) : await req.app.db.rows(q.limit(limit));
}

export async function openLoops(req: Req, q: z.output<typeof OpenLoopsQuery>) {
  const userId = uid(req);
  const until = q.until ? epochMs(q.until) : req.app.clock() + WEEK_MS;
  const extra: SQL[] = [lte(predictions.check_in_ms, until)];
  if (q.cursor) {
    const [ms, id] = Buffer.from(q.cursor, 'base64url').toString('utf8').split('|');
    // a NUL means somebody edited the cursor: refused, never cleaned (ADR-0156)
    if (!ms || !id || !/^\d+$/.test(ms) || id.includes('\0'))
      throw new AppError('BAD_REQUEST', { detail: 'Bad cursor' });
    extra.push(
      sql`(${predictions.check_in_ms} > ${Number(ms)} OR (${predictions.check_in_ms} = ${Number(ms)} AND ${predictions.id} > ${id}))`,
    );
  }
  const rows = await openPredictions(req, userId, extra, q.limit + 1);
  const page = rows.slice(0, q.limit);
  const last = page.at(-1);
  return {
    items: page.map((r) => ({
      prediction: predictionView(r.p),
      reading: {
        id: r.p.reading_id,
        kind: r.kind,
        occurred_at: r.occurred_at,
        tz: r.tz,
        question: r.question,
      },
      author: r.author,
    })),
    next_cursor:
      rows.length > q.limit && last
        ? Buffer.from(`${last.p.check_in_ms}|${last.p.id}`).toString('base64url')
        : null,
  };
}

/** RFC 5545 text value: escape `\ ; , ` and newlines. */
function icsText(s: string): string {
  return s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
}

/** Folds a content line at 75 octets (RFC 5545 §3.1), never inside a UTF-8 sequence. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch, 'utf8');
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const utc = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/**
 * The check-in feed, and since M9 the sessions. Event text stays generic on purpose: calendar apps sync to
 * third parties, so the journal's words stay home (P7); the event links back to the reading.
 */
export async function checkinsFeed(req: Req, token: string): Promise<Response> {
  // scope: feed-token lookup before the user is known; the owner found by it scopes every later read
  // A disabled account has no live secret: its calendar link answers like an unknown one until it is enabled again (MU.6).
  const rows = await req.app.db.rows(
    req.app.db
      .select({ user_id: settings.user_id, feed: settings.ics_feed_id })
      .from(settings)
      .innerJoin(users, eq(users.id, settings.user_id))
      .where(eq(users.status, 'active')),
  );
  const owner = rows.find(
    (r) => r.feed !== null && safeEqual(token, icsToken(req.app.secret, r.feed)),
  );
  if (!owner) throw new AppError('NOT_FOUND');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Seshatlas//Check-ins//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Seshatlas check-ins',
  ];
  for (const { p } of await openPredictions(req, owner.user_id)) {
    const start = p.check_in_ms ?? 0;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${p.id}@seshatlas`,
      `DTSTAMP:${utc(epochMs(p.updated_at))}`,
      `DTSTART:${utc(start)}`,
      `DTEND:${utc(start + 30 * 60_000)}`,
      `SUMMARY:${icsText('Seshatlas check-in')}`,
      `DESCRIPTION:${icsText(`Record what happened: ${req.origin}/readings/${p.reading_id}`)}`,
      `URL:${req.origin}/readings/${p.reading_id}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  // M9 6.1: one event per live session from a week ago on. Nothing of it leaves but the time, the length and a
  // link back (no name, question, fee or summary: calendar apps sync to third parties, P7).
  const sessions = await req.app.db.rows(
    req.app.db
      .select({
        id: readings.id,
        ms: readings.occurred_ms,
        session: readings.session,
        updated_at: readings.updated_at,
      })
      .from(readings)
      .where(
        and(
          eq(readings.user_id, owner.user_id),
          eq(readings.kind, 'session'),
          isNull(readings.deleted_at),
          gte(readings.occurred_ms, req.app.clock() - WEEK_MS),
        ),
      )
      .orderBy(asc(readings.occurred_ms), asc(readings.id)),
  );
  for (const s of sessions) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${s.id}@seshatlas-session`,
      `DTSTAMP:${utc(epochMs(s.updated_at))}`,
      `DTSTART:${utc(s.ms)}`,
      `DTEND:${utc(s.ms + (s.session?.duration_min ?? 30) * 60_000)}`,
      `SUMMARY:${icsText('Seshatlas session')}`,
      `DESCRIPTION:${icsText(`Open the session: ${req.origin}/readings/${s.id}`)}`,
      `URL:${req.origin}/readings/${s.id}`,
      'TRANSP:OPAQUE',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return new Response(`${lines.map(fold).join('\r\n')}\r\n`, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="seshatlas-checkins.ics"',
      'cache-control': 'private, max-age=300',
    },
  });
}
