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

/**
 * `GET /api/settings/storage` (M11.4): where the diary lives, for an administrator. Never a user, a password, a connection
 * string or a path: a PostgreSQL host, port and database name are the most it names (`storageSummary` in the server's config).
 */
export const StorageInfo = z.discriminatedUnion('backend', [
  z.object({
    backend: z.literal('sqlite'),
    /** The size of the database file in bytes; null when it cannot be read. */
    file_bytes: z.int().min(0).nullable(),
  }),
  z.object({
    backend: z.literal('postgres'),
    host: z.string(),
    port: z.int().min(0).max(65_535),
    database: z.string(),
    /** `SESHATLAS_DATABASE_SSL` as configured (`verify-full`, `off`, ...): any string, so a new mode never breaks the answer. */
    tls: z.string(),
    pool_max: z.int().min(1),
    /** The database answered while this request was served. The fields below are null when it did not. */
    reachable: z.boolean(),
    /** `19.0`, from `server_version_num`. */
    server_version: z.string().nullable(),
    /** How many migrations the database has applied; null when the login may not read the journal. */
    migrations: z.int().min(0).nullable(),
    /** Some session holds the one-server lock of this database (ADR-0143); the server holds it from boot, so false means none does. */
    server_lock_held: z.boolean().nullable(),
  }),
]);
export type StorageInfo = z.infer<typeof StorageInfo>;
