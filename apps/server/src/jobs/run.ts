// The nightly jobs and their manual twins: a backup (with retention) and a mirror export, plus the monthly
// retention check (M9). Each runs one at a time per process, records its outcome in the audit log, and never
// puts personal data in the record or the log (counts, sizes, file names, ids and an error code or message only).
import { basename } from 'node:path';
import {
  AppError,
  type BackupRunResult,
  type BackupStatus,
  type JobRun,
  type MirrorExportResult,
  newId,
  toOffsetTimestamp,
} from '@seshatlas/core';
import { and, desc, inArray, sql } from 'drizzle-orm';
import { activeUserIds, hasAnyUser } from '../auth/accounts.js';
import { backup, listBackups, pruneBackups } from '../backup/backup.js';
import type { AppContext } from '../context.js';
import { auditEvents } from '../db/schema.js';
import { exportMirror } from '../mirror/export.js';
import { retentionOf } from '../professional/retention.js';
import { instanceDoc } from '../settings/instance.js';
import { instanceTz, userNow } from '../time.js';
import { audit } from './audit.js';
import { nextSlot } from './schedule.js';

export type Trigger = 'schedule' | 'manual';
export type JobKind = 'backup' | 'mirror' | 'retention';

const ACTIONS: Record<JobKind, { ok: string; failed: string }> = {
  backup: { ok: 'backup.created', failed: 'backup.failed' },
  mirror: { ok: 'mirror.export', failed: 'mirror.failed' },
  // Written only when a client is due (a month with nothing due leaves no row).
  retention: { ok: 'retention.due', failed: 'retention.failed' },
};

const backupBusy = new WeakSet<AppContext>();

/** Error text safe to store and show: no stack, no paths below the data dir, at most 200 characters. */
function safeError(app: AppContext, e: unknown): string {
  const text = (e instanceof Error ? e.message : String(e)).replaceAll(app.paths.data, '<data>');
  const code = (e as NodeJS.ErrnoException | undefined)?.code;
  return (code && !text.startsWith(code) ? `${code}: ${text}` : text).slice(0, 200);
}

export async function runBackup(
  app: AppContext,
  trigger: Trigger,
  slot?: number,
): Promise<BackupRunResult> {
  if (backupBusy.has(app)) throw new AppError('JOB_RUNNING');
  backupBusy.add(app);
  // A backup is the instance's: its audit rows belong to no account (MU.1).
  const userId = null;
  const actor = trigger === 'schedule' ? 'system' : 'user';
  const slotDetail = slot === undefined ? {} : { slot };
  try {
    const r = await backup(app, app.paths.backups);
    const pruned = await pruneBackups(app.paths.backups, instanceDoc(app).backup_keep);
    const name = basename(r.path);
    audit(app, {
      userId,
      actor,
      action: ACTIONS.backup.ok,
      target_type: 'backup',
      target_id: name,
      details: {
        bytes: r.bytes,
        files: r.files,
        encrypted: r.encrypted,
        pruned,
        trigger,
        ...slotDetail,
      },
    });
    return {
      name,
      bytes: r.bytes,
      files: r.files,
      encrypted: r.encrypted,
      pruned,
      created_at: toOffsetTimestamp(app.clock(), instanceTz(app)),
    };
  } catch (e) {
    const error = safeError(app, e);
    app.log.error({ error, trigger }, 'backup failed');
    audit(app, {
      userId,
      actor,
      action: ACTIONS.backup.failed,
      target_type: 'backup',
      details: { error, trigger, ...slotDetail },
    });
    throw new AppError('BACKUP_FAILED', { detail: error, cause: e });
  } finally {
    backupBusy.delete(app);
  }
}

/** `exportMirror` already runs one export at a time; this adds the failure record. */
export async function runMirror(
  app: AppContext,
  trigger: Trigger,
  slot?: number,
): Promise<MirrorExportResult> {
  try {
    return await exportMirror(app, app.paths.mirror, {
      actor: trigger === 'schedule' ? 'system' : 'user',
      trigger,
      ...(slot === undefined ? {} : { slot }),
    });
  } catch (e) {
    const error = safeError(app, e);
    app.log.error({ error, trigger }, 'mirror export failed');
    // The mirror is per person (MU.5 splits it); until then every active account is told it failed.
    for (const userId of activeUserIds(app).length ? activeUserIds(app) : [null])
      audit(app, {
        userId,
        actor: trigger === 'schedule' ? 'system' : 'user',
        action: ACTIONS.mirror.failed,
        target_type: 'mirror',
        details: { error, trigger, ...(slot === undefined ? {} : { slot }) },
      });
    throw e;
  }
}

/**
 * The monthly retention check (D11): records `retention.due` (a count and the ids of the clients past their policy)
 * when there are any, nothing otherwise. It only reads: no client, reading or report is ever deleted or edited
 * here; purging stays the person's typed confirmation. Returns the number of clients due.
 */
export function runRetention(app: AppContext, trigger: Trigger, slot?: number): number {
  const actor = trigger === 'schedule' ? 'system' : 'user';
  const slotDetail = slot === undefined ? {} : { slot };
  let due = 0;
  let failure: unknown;
  // One account's failure is recorded for that account and does not stop the others.
  for (const userId of activeUserIds(app)) {
    const write = (action: string, details: Record<string, unknown>) =>
      app.db
        .insert(auditEvents)
        .values({
          id: newId(),
          user_id: userId,
          actor,
          action,
          target_type: 'retention',
          target_id: null,
          details: { ...details, trigger, ...slotDetail },
          created_at: userNow(app, userId),
        })
        .run();
    try {
      const ids = retentionOf(app, userId).due.map((r) => r.entity_id);
      if (ids.length) write(ACTIONS.retention.ok, { count: ids.length, entity_ids: ids });
      due += ids.length;
    } catch (e) {
      const error = safeError(app, e);
      app.log.error({ error, trigger }, 'retention check failed');
      write(ACTIONS.retention.failed, { error });
      failure ??= e;
    }
  }
  if (failure) throw failure;
  return due;
}

type Details = { trigger?: Trigger; bytes?: number; error?: string; slot?: number };

function latest(app: AppContext, kind: JobKind, scheduledOnly: boolean) {
  const { ok, failed } = ACTIONS[kind];
  // scope: single-user assumption, MU.5: job audit rows of the whole instance, not one user
  const row = app.db
    .select()
    .from(auditEvents)
    .where(
      scheduledOnly
        ? and(
            inArray(auditEvents.action, [ok, failed]),
            sql`json_extract(${auditEvents.details}, '$.trigger') = 'schedule'`,
          )
        : inArray(auditEvents.action, [ok, failed]),
    )
    .orderBy(desc(auditEvents.id)) // UUIDv7: newest first
    .limit(1)
    .get();
  return row && { row, ok: row.action === ok, details: row.details as Details };
}

/** The last attempt of a job, manual or scheduled. */
export function lastRun(app: AppContext, kind: JobKind): JobRun | null {
  const r = latest(app, kind, false);
  if (!r) return null;
  return {
    at: r.row.created_at,
    ok: r.ok,
    trigger: r.details.trigger ?? 'manual',
    bytes: r.ok && typeof r.details.bytes === 'number' ? r.details.bytes : null,
    error: r.ok ? null : (r.details.error ?? 'failed'),
  };
}

/** The slot (epoch ms) the last scheduled attempt answered; 0 when the job never ran on schedule. */
export function lastScheduledSlot(app: AppContext, kind: JobKind): number {
  const slot = latest(app, kind, true)?.details.slot;
  return typeof slot === 'number' ? slot : 0;
}

export async function backupStatus(app: AppContext): Promise<BackupStatus> {
  const s = instanceDoc(app);
  const tz = s.default_tz;
  const items = (await listBackups(app.paths.backups)).map((f) => ({
    name: f.name,
    bytes: f.bytes,
    created_at: toOffsetTimestamp(f.at, tz),
    encrypted: f.encrypted,
  }));
  return {
    enabled: s.backup_enabled,
    time: s.backup_time,
    keep: s.backup_keep,
    tz,
    encrypted: app.config.backupAgeRecipients.length > 0,
    next_run_at:
      hasAnyUser(app.db) && s.backup_enabled
        ? toOffsetTimestamp(nextSlot(app.clock(), tz, s.backup_time), tz)
        : null,
    backup: lastRun(app, 'backup'),
    mirror: lastRun(app, 'mirror'),
    items,
  };
}
