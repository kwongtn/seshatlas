// Instance settings (MU.1, ADR-0116): what belongs to the instance, not to one person. Admin only. Additive.
import { z } from 'zod';
import { IanaTz, Timestamp } from '../../domain/common.js';
import { UiLocale } from '../../domain/settings.js';

const BackupTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm');

export const InstanceSettings = z.object({
  backup_enabled: z.boolean(),
  /** `HH:mm`, local time in `default_tz`. */
  backup_time: BackupTime,
  /** How many backup archives to keep (the newest N). */
  backup_keep: z.int().min(1).max(60),
  /** The zone of the nightly slot and of server-written stamps that have no caller. */
  default_tz: IanaTz,
  /** The interface language a new account starts with. */
  default_locale: UiLocale,
  /** Attachment bytes an account may hold; null = no limit. */
  default_quota_bytes: z.int().min(1).nullable(),
  /** The admin's MCP switch; null follows the operator's `SESHATLAS_MCP_ENABLED`. */
  mcp_available: z.boolean().nullable(),
  updated_at: Timestamp,
});
export type InstanceSettings = z.infer<typeof InstanceSettings>;

/** `PUT /api/instance-settings`: a field left out keeps its stored value; `null` clears the two nullable ones. */
export const InstanceSettingsInput = z.strictObject({
  backup_enabled: InstanceSettings.shape.backup_enabled.optional(),
  backup_time: InstanceSettings.shape.backup_time.optional(),
  backup_keep: InstanceSettings.shape.backup_keep.optional(),
  default_tz: InstanceSettings.shape.default_tz.optional(),
  default_locale: InstanceSettings.shape.default_locale.optional(),
  default_quota_bytes: InstanceSettings.shape.default_quota_bytes.optional(),
  mcp_available: InstanceSettings.shape.mcp_available.optional(),
});
export type InstanceSettingsInput = z.input<typeof InstanceSettingsInput>;
