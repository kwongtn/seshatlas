// Server-written timestamps are RFC 3339 with the offset the zone has now. Which zone: the caller's (`reqNow`), a given
// person's (`userTz`), or the instance's default (`serverNow(app)`, for stamps and jobs that have no caller).
import { toOffsetTimestamp } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import type { AppContext } from './context.js';
import { INSTANCE_ID, instanceSettings, settings } from './db/schema.js';
import type { Req } from './http/request.js';

/** The instance's default zone (`instance_settings.default_tz`), else the operator's `SESHATLAS_DEFAULT_TZ`. */
export function instanceTz(app: AppContext): string {
  return (
    (await app.db.row(app.db
      .select({ tz: instanceSettings.default_tz })
      .from(instanceSettings)
      .where(eq(instanceSettings.id, INSTANCE_ID))))?.tz ?? app.config.defaultTz
  );
}

/** A person's zone from their settings, else the instance's. */
export function userTz(app: AppContext, userId: string | null | undefined): string {
  const row = userId
    ? await app.db.row(app.db
        .select({ data: settings.data })
        .from(settings)
        .where(eq(settings.user_id, userId)))
    : undefined;
  return row?.data.tz ?? instanceTz(app);
}

/** The caller's zone, read once per request. */
export function reqTz(req: Req): string {
  req.tz ??= userTz(req.app, req.session?.userId);
  return req.tz;
}

export /*@m11*/async function serverNow(app: AppContext, tz?: string): Promise<string> {
  return toOffsetTimestamp(app.clock(), tz ?? (await instanceTz(app)));
}

/**
 * Now, in a given person's zone: what a store or a job stamps on a row it writes for that person when no request is in
 * hand (`created_at`, `updated_at`, `deleted_at`). A null or unknown id gets the instance's zone.
 */
export function userNow(app: AppContext, userId: string | null | undefined): string {
  return serverNow(app, userTz(app, userId));
}

/** Now, in the caller's zone: what a handler stamps on the record it writes for the caller. */
export function reqNow(req: Req): string {
  return serverNow(req.app, reqTz(req));
}
