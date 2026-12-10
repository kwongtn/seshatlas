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
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { activeUserIds, hasAnyUser } from '../auth/accounts.js';
import { backup, listBackups, pruneBackups } from '../backup/backup.js';
import type { AppContext } from '../context.js';
import { jsonAt } from '../db/fragments.js';
import { auditEvents, users } from '../db/schema.js';
import {
  exportMirror,
  type MirrorTarget,
  mirrorFolderOf,
  mirrorTargets,
} from '../mirror/export.js';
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
    const pruned = await pruneBackups(app.paths.backups, (await instanceDoc(app)).backup_keep);
    const name = basename(r.path);
    await audit(app, {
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
      created_at: toOffsetTimestamp(app.clock(), await instanceTz(app)),
    };
  } catch (e) {
    const error = safeError(app, e);
    app.log.error({ error, trigger }, 'backup failed');
    // The database may be the very reason the backup failed (an outage): a row that cannot be written must not hide the failure.
    await audit(app, {
      userId,
      actor,
      action: ACTIONS.backup.failed,
      target_type: 'backup',
      details: { error, trigger, ...slotDetail },
    }).catch(() =>
      app.log.error({ trigger }, 'the audit row of the failed backup was not written'),
    );
    throw new AppError('BACKUP_FAILED', { detail: error, cause: e });
  } finally {
    backupBusy.delete(app);
  }
}

/**
 * The nightly (or manual) mirror: one export per active account, each into its own folder (`mirrorTargets` decides the layout).
 * An account whose export fails gets its own `mirror.failed` row and the others still run; the first failure is rethrown
 * at the end, so the caller knows. The result is the one of `forUser` (the administrator who asked, whose counts are
 * their own) else the first account's; a person's error text never goes to anybody else (an unknown error is a bare 500).
 */
export async function runMirror(
  app: AppContext,
  trigger: Trigger,
  slot?: number,
  forUser?: string,
): Promise<MirrorExportResult> {
  const actor = trigger === 'schedule' ? 'system' : 'user';
  const slotDetail = slot === undefined ? {} : { slot };
  const root = app.paths.mirror;
  const failed = async (userId: string | null, e: unknown, folders: readonly string[] = []) => {
    // A folder is a username: neither the log nor the record keeps it.
    const error = folders.reduce((text, f) => text.replaceAll(f, '<user>'), safeError(app, e));
    app.log.error({ userId, error, trigger }, 'mirror export failed');
    await audit(app, {
      userId,
      actor,
      action: ACTIONS.mirror.failed,
      target_type: 'mirror',
      details: { error, trigger, ...slotDetail },
    });
  };
  let targets: MirrorTarget[];
  try {
    targets = await mirrorTargets(app, root);
  } catch (e) {
    // One text for every account: it must hold no account's name, whoever it is about.
    const folders = (
      await app.db.rows(app.db.select({ id: users.id, username: users.username }).from(users))
    )
      .map(mirrorFolderOf)
      .filter((f) => f.length > 0);
    const active = await activeUserIds(app); // read once: a second read could differ across the await
    for (const userId of active.length ? active : [null]) await failed(userId, e, folders);
    throw e;
  }
  if (targets.length === 0) return exportMirror(app, root, { actor, trigger, ...slotDetail });
  const results = new Map<string, MirrorExportResult>();
  let failure: unknown;
  for (const t of targets)
    try {
      results.set(
        t.userId,
        await exportMirror(app, t.dir, { userId: t.userId, actor, trigger, ...slotDetail }),
      );
    } catch (e) {
      await failed(t.userId, e, t.dir === root ? [] : [basename(t.dir)]);
      failure ??= e;
    }
  if (failure) throw failure;
  const mine = (forUser ? results.get(forUser) : undefined) ?? results.values().next().value;
  if (!mine) throw new AppError('INTERNAL');
  return mine;
}

/**
 * The monthly retention check (D11): records `retention.due` (a count and the ids of the clients past their policy)
 * when there are any, nothing otherwise. It only reads: no client, reading or report is ever deleted or edited
 * here; purging stays the person's typed confirmation. Returns the number of clients due.
 */
export async function runRetention(
  app: AppContext,
  trigger: Trigger,
  slot?: number,
): Promise<number> {
  const actor = trigger === 'schedule' ? 'system' : 'user';
  const slotDetail = slot === undefined ? {} : { slot };
  let due = 0;
  let failure: unknown;
  // One account's failure is recorded for that account and does not stop the others.
  for (const userId of await activeUserIds(app)) {
    const write = async (action: string, details: Record<string, unknown>) =>
      await app.db.exec(
        app.db.insert(auditEvents).values({
          id: newId(),
          user_id: userId,
          actor,
          action,
          target_type: 'retention',
          target_id: null,
          details: { ...details, trigger, ...slotDetail },
          created_at: await userNow(app, userId),
        }),
      );
    try {
      const ids = (await retentionOf(app, userId)).due.map((r) => r.entity_id);
      if (ids.length) await write(ACTIONS.retention.ok, { count: ids.length, entity_ids: ids });
      due += ids.length;
    } catch (e) {
      const error = safeError(app, e);
      app.log.error({ error, trigger }, 'retention check failed');
      await write(ACTIONS.retention.failed, { error });
      failure ??= e;
    }
  }
  if (failure) throw failure;
  return due;
}

type Details = { trigger?: Trigger; bytes?: number; error?: string; slot?: number };

/** The newest attempt of a job: of one account's (`userId`), or, for the scheduler's slot bookkeeping, of any account. */
async function latest(app: AppContext, kind: JobKind, scheduledOnly: boolean, userId?: string) {
  const { ok, failed } = ACTIONS[kind];
  const kinds = inArray(auditEvents.action, [ok, failed]);
  const wanted = [
    kinds,
    ...(scheduledOnly ? [sql`${jsonAt(auditEvents.details, 'trigger')} = 'schedule'`] : []),
    ...(userId === undefined ? [] : [eq(auditEvents.user_id, userId)]),
  ];
  // scope: the scheduler's slot lookup (no `userId`) reads the newest scheduled row of any account for its slot number only
  const row = await app.db.row(
    app.db
      .select()
      .from(auditEvents)
      .where(and(...wanted))
      .orderBy(desc(auditEvents.id)) // UUIDv7: newest first
      .limit(1),
  );
  return row && { row, ok: row.action === ok, details: row.details as Details };
}

/** The last attempt of a job, manual or scheduled; the mirror's is the one of the account asking. */
export async function lastRun(
  app: AppContext,
  kind: JobKind,
  userId?: string,
): Promise<JobRun | null> {
  const r = await latest(app, kind, false, userId);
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
export async function lastScheduledSlot(app: AppContext, kind: JobKind): Promise<number> {
  const slot = (await latest(app, kind, true))?.details.slot;
  return typeof slot === 'number' ? slot : 0;
}

export async function backupStatus(app: AppContext, userId?: string): Promise<BackupStatus> {
  const s = await instanceDoc(app);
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
      (await hasAnyUser(app.db)) && s.backup_enabled
        ? toOffsetTimestamp(nextSlot(app.clock(), tz, s.backup_time), tz)
        : null,
    backup: await lastRun(app, 'backup'),
    mirror: await lastRun(app, 'mirror', userId),
    items,
  };
}
