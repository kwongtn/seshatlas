// The instance settings (MU.1, ADR-0116): backups, the default zone and language, quota and MCP availability. One row, id `instance`.
// The row may be absent (a database nobody has set up yet, or one a tool opened without the boot step): readers fall back to
// the operator's configuration and the documented defaults, and the first write creates it.
import {
  type InstanceSettings,
  type InstanceSettingsInput,
  toOffsetTimestamp,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { INSTANCE_ID, instanceSettings } from '../db/schema.js';
import { instanceTz } from '../time.js';

/** The three fields that used to live in every person's settings document (`backup_*`). */
export const BACKUP_FIELDS = ['backup_enabled', 'backup_time', 'backup_keep'] as const;

/** The three backup fields of an instance document, as the per-person settings document carries them. */
export const backupFieldsOf = (d: Pick<InstanceSettings, (typeof BACKUP_FIELDS)[number]>) => ({
  backup_enabled: d.backup_enabled,
  backup_time: d.backup_time,
  backup_keep: d.backup_keep,
});

export async function instanceDoc(app: AppContext): Promise<InstanceSettings> {
  const row = await app.db.row(
    app.db.select().from(instanceSettings).where(eq(instanceSettings.id, INSTANCE_ID)),
  );
  if (row) {
    const { id: _id, ...rest } = row;
    return rest;
  }
  return {
    backup_enabled: true,
    backup_time: '03:30',
    backup_keep: 7,
    default_tz: app.config.defaultTz,
    default_locale: app.config.uiLocale,
    default_quota_bytes: null,
    mcp_available: null,
    updated_at: toOffsetTimestamp(app.clock(), app.config.defaultTz),
  };
}

/** Writes the fields the patch names (a missing key keeps its value) and returns the document. */
export async function saveInstance(
  app: AppContext,
  patch: InstanceSettingsInput,
): Promise<InstanceSettings> {
  const given = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  const next: InstanceSettings = {
    ...(await instanceDoc(app)),
    ...given,
    updated_at: toOffsetTimestamp(app.clock(), await instanceTz(app)),
  };
  await app.db.exec(
    app.db
      .insert(instanceSettings)
      .values({ ...next, id: INSTANCE_ID })
      // Only the named keys: `next` is a copy read before this statement, and writing all of it back would undo a save
      // (or the "MCP off" switch) that committed since.
      .onConflictDoUpdate({
        target: instanceSettings.id,
        set: { ...given, updated_at: next.updated_at },
      }),
  );
  return await instanceDoc(app);
}
