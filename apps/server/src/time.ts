// Server-written timestamps are RFC 3339 with the offset the zone has now. Which zone: the caller's (`reqNow`), a given
// person's (`userTz`), or the instance's default (`serverNow(app)`, for stamps and jobs that have no caller).
import { toOffsetTimestamp } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import type { AppContext } from './context.js';
import { INSTANCE_ID, instanceSettings, settings } from './db/schema.js';
import type { Req } from './http/request.js';

/** The instance's default zone (`instance_settings.default_tz`), else the operator's `SESHATLAS_DEFAULT_TZ`. */
export /*@m11*/async function instanceTz(app: AppContext): Promise<string> {
  return (
    (await app.db.row(app.db
      .select({ tz: instanceSettings.default_tz })
      .from(instanceSettings)
      .where(eq(instanceSettings.id, INSTANCE_ID))))?.tz ?? app.config.defaultTz
  );
}

/** A person's zone from their settings, else the instance's. */
export /*@m11*/async function userTz(app: AppContext, userId: string | null | undefined): Promise<string> {
  const row = userId
    ? await app.db.row(app.db
        .select({ data: settings.data })
        .from(settings)
        .where(eq(settings.user_id, userId)))
    : undefined;
  return row?.data.tz ?? await instanceTz(app);
}

/** The caller's zone, read once per request. */
export /*@m11*/async function reqTz(req: Req): Promise<string> {
  req.tz ??= await userTz(req.app, req.session?.userId);
  return req.tz;
}

export /*@m11*/async function serverNow(app: AppContext, tz?: string): Promise<string> {
  return toOffsetTimestamp(app.clock(), tz ?? (await instanceTz(app)));
}

/**
 * Now, in a given person's zone: what a store or a job stamps on a row it writes for that person when no request is in
 * hand (`created_at`, `updated_at`, `deleted_at`). A null or unknown id gets the instance's zone.
 */
export /*@m11*/async function userNow(app: AppContext, userId: string | null | undefined): Promise<string> {
  return await serverNow(app, await userTz(app, userId));
}

/** Now, in the caller's zone: what a handler stamps on the record it writes for the caller. */
export /*@m11*/async function reqNow(req: Req): Promise<string> {
  return await serverNow(req.app, await reqTz(req));
}
