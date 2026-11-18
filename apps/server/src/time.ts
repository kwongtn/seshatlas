// Server-written timestamps use the owner's zone (docs/handoffs/contract.md): RFC 3339 with the
// offset that zone has now.
import { toOffsetTimestamp } from '@seshatlas/core';
import type { AppContext } from './context.js';
import { settings } from './db/schema.js';

export function ownerTz(app: AppContext): string {
  // scope: single-user assumption, MU.1: ownerTz reads the first settings row
  return (
    app.db.select({ data: settings.data }).from(settings).limit(1).get()?.data.tz ??
    app.config.defaultTz
  );
}

export function serverNow(app: AppContext, tz: string = ownerTz(app)): string {
  return toOffsetTimestamp(app.clock(), tz);
}
