// Operations: backups and the nightly jobs (SPEC §14.2), sessions (docs/IMPLEMENTATION.md §6), and two
// small lookups the web asked for (names by id, a dry-run 农历 to 公历 conversion). All additive.
import { z } from 'zod';
import { IanaTz, Timestamp } from '../../domain/common.js';
import { count, flag, many } from '../../domain/wire.js';
import { Id } from '../../ids.js';
import { EntitySuggestion } from './entities.js';

// ---- Backups and nightly jobs ----

/** One archive in `<data>/backups`. */
export const BackupItem = z.object({
  name: z.string(),
  bytes: z.int().min(0),
  /** From the stamp in the name, written in the owner's zone. */
  created_at: Timestamp,
  /** `.age`: written for the configured `age` recipient; unreadable without the private key. */
  encrypted: z.boolean(),
});
export type BackupItem = z.infer<typeof BackupItem>;

/** The last attempt of a job, read from the audit log. */
export const JobRun = z.object({
  at: Timestamp,
  ok: z.boolean(),
  trigger: z.enum(['schedule', 'manual']),
  /** Archive size for a backup. */
  bytes: z.int().min(0).nullable(),
  /** A short, personal-data-free reason when `ok` is false (an error code or message), else null. */
  error: z.string().nullable(),
});
export type JobRun = z.infer<typeof JobRun>;

export const BackupStatus = z.object({
  enabled: z.boolean(),
  /** `HH:mm`, local time in `tz`. */
  time: z.string(),
  keep: z.int().min(1),
  tz: z.string(),
  /** An `age` recipient is configured: every backup is encrypted. The key itself never leaves the server. */
  encrypted: z.boolean(),
  /** The next scheduled run; null while switched off or before setup. */
  next_run_at: Timestamp.nullable(),
  backup: JobRun.nullable(),
  mirror: JobRun.nullable(),
  items: z.array(BackupItem),
});
export type BackupStatus = z.infer<typeof BackupStatus>;

export const BackupRunResult = BackupItem.extend({
  files: z.int().min(0),
  /** Older archives removed to keep the newest `keep`. */
  pruned: z.int().min(0),
});
export type BackupRunResult = z.infer<typeof BackupRunResult>;

// ---- Sessions ----

/** Opaque, derived from the server's secret; it is not the cookie and not a hash of it. */
export const SessionId = z.string().regex(/^[0-9a-f]{32}$/, 'Not a session id');

export const SessionView = z.object({
  id: SessionId,
  created_at: Timestamp,
  last_seen_at: Timestamp,
  expires_at: Timestamp,
  /** Summarised from the user agent at login ("Chrome", "Firefox"); null when unrecognised. */
  browser: z.string().nullable(),
  os: z.string().nullable(),
  /** The network the session was started from, coarsened (IPv4 /24, IPv6 /48); null when unknown. */
  network: z.string().nullable(),
  /** The session making this request. */
  current: z.boolean(),
});
export type SessionView = z.infer<typeof SessionView>;

export const SessionList = z.object({ items: z.array(SessionView) });
export type SessionList = z.infer<typeof SessionList>;

export const SessionParams = z.strictObject({ id: SessionId });
export const RevokedSession = z.object({ id: SessionId });
export const RevokedSessions = z.object({ revoked: z.int().min(0) });

// ---- Lookups for the web ----

/** `GET /api/entity-names?ids=a&ids=b`: names for chips, one request. At most 50 ids. */
export const EntityNamesQuery = z.strictObject({ ids: many(Id, 50) });
/** Trashed entities are included (their own page opens too); `deleted` says which. */
export const EntityName = EntitySuggestion.extend({ deleted: z.boolean() });
export type EntityName = z.infer<typeof EntityName>;
export const EntityNames = z.array(EntityName);

/** `GET /api/birth/lunar-to-solar`: the 公历 day of a 农历 date, nothing stored. */
export const LunarToSolarQuery = z.strictObject({
  year: count(1901, 2099),
  month: count(1, 12),
  day: count(1, 30),
  leap_month: flag().default(false),
  /** Local wall time (default 00:00). */
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm')
    .optional(),
  tz: IanaTz,
});
export const LunarToSolar = z.object({
  /** False when the calendar has no such day (a 闰月 the year lacks, day 30 of a short month). */
  found: z.boolean(),
  solar_date: z.iso.date().nullable(),
  datetime: Timestamp.nullable(),
});
export type LunarToSolar = z.infer<typeof LunarToSolar>;
