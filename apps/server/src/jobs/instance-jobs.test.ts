// sqlite-only: raw SQLite handle (sqliteClient)
// The nightly jobs after MU.1: the schedule and the backup belong to the instance, the per-person loops visit every active
// account and one account's failure does not stop the others (docs/handoffs/mu-contracts.md section 3.9).
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type BackupStatus, toOffsetTimestamp } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import { backupStatus, runBackup, runMirror, runRetention } from './run.js';
import { Scheduler } from './scheduler.js';
import { sqliteClient } from '../db/sqlite.js';

const failFor = vi.hoisted(() => ({ id: '' }));
vi.mock('../professional/retention.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../professional/retention.js')>();
  return {
    ...real,
    retentionOf: (_app: never, userId: string) => {
      if (userId === failFor.id) throw new Error('retention broke');
      return { due: [{ entity_id: `due-${userId}` }], upcoming: [] } as never;
    },
  };
});

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
  failFor.id = '';
});
afterEach(() => s.close());

const events = (action: string) =>
  sqliteClient(s.ctx.db)
    .prepare('SELECT user_id, actor, target_type FROM audit_events WHERE action = ? ORDER BY id')
    .all(action) as { user_id: string | null; actor: string; target_type: string }[];
const ids = () =>
  (
    sqliteClient(s.ctx.db).prepare('SELECT id FROM users ORDER BY created_at, id').all() as {
      id: string;
    }[]
  ).map((r) => r.id);

describe('the backup is the instance’s', () => {
  it('writes its audit rows to no account, manual or scheduled', async () => {
    await runBackup(s.ctx, 'manual');
    const sch = new Scheduler(s.ctx, { graceMs: 0 });
    await sch.start();
    s.advance(24 * 3_600_000);
    await sch.tick();
    sch.stop();
    const rows = events('backup.created');
    expect(rows.map((r) => r.actor)).toEqual(['user', 'system']);
    expect(rows.map((r) => r.user_id)).toEqual([null, null]);
  });

  it('follows the instance schedule, whatever any account has in its own document', async () => {
    const bea = await s.addUser({ name: 'Bea', tz: 'America/New_York' });
    // the member's stored document says otherwise; it is not read
    sqliteClient(s.ctx.db)
      .prepare(
        "UPDATE settings SET data = json_set(data, '$.backup_time', '11:11', '$.backup_enabled', json('false')) WHERE user_id = ?",
      )
      .run(bea.userId);
    await s.client.ok(
      s.client.put('/api/instance-settings', { backup_time: '05:00', default_tz: 'Europe/Paris' }),
    );
    const st = await s.client.ok<BackupStatus>(s.client.get('/api/backups'));
    expect(st).toMatchObject({ enabled: true, time: '05:00', tz: 'Europe/Paris' });
    expect(st.next_run_at).toBe('2026-11-01T05:00:00+01:00');
    const done = await runBackup(s.ctx, 'manual');
    expect(done.created_at).toBe('2026-10-31T10:48:00+01:00');
  });

  it('has no next run before anybody exists', async () => {
    const empty = await testServer();
    try {
      expect(await backupStatus(empty.ctx)).toMatchObject({
        next_run_at: null,
        tz: 'Asia/Kuala_Lumpur',
      });
    } finally {
      await empty.close();
    }
  });
});

describe('per-person loops', () => {
  it('retention visits every active account, writes each its own row, and skips a disabled one', async () => {
    await s.addUser({ name: 'Bea' });
    await s.addUser({ name: 'Cy', status: 'disabled' });
    expect(await runRetention(s.ctx, 'manual')).toBe(2);
    const [ada, bea] = ids();
    expect(events('retention.due').map((r) => r.user_id)).toEqual([ada, bea]);
  });

  it('a failure for one account is recorded for it, the others are still visited, and the run reports it', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    const cy = await s.addUser({ name: 'Cy' });
    failFor.id = bea.userId;
    await expect(runRetention(s.ctx, 'schedule', 7)).rejects.toThrow('retention broke');
    expect(events('retention.failed').map((r) => r.user_id)).toEqual([bea.userId]);
    expect(events('retention.due').map((r) => r.user_id)).toEqual([ids()[0], cy.userId]);
  });

  it('the mirror writes one folder per active account, each with its own mirror.export row, and skips a disabled one', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    await s.addUser({ name: 'Cy', status: 'disabled' });
    const result = await runMirror(s.ctx, 'manual', undefined, bea.userId);
    expect(result.path).toBe('mirror/bea'); // the answer is the caller's own
    expect((await readdir(s.ctx.paths.mirror)).sort()).toEqual(['ada', 'bea']);
    expect(events('mirror.export').map((r) => r.user_id)).toEqual([ids()[0], bea.userId]);
    expect(events('mirror.failed')).toEqual([]);
  });

  it('a mirror that fails for one account is recorded for it alone and the others are still written', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    const cy = await s.addUser({ name: 'Cyd' });
    // Bea's folder is somebody's own directory, not a mirror: the export refuses to swap it away
    await mkdir(join(s.ctx.paths.mirror, 'bea'), { recursive: true });
    await writeFile(join(s.ctx.paths.mirror, 'bea', 'mine.txt'), 'not a mirror');
    await expect(runMirror(s.ctx, 'schedule', 7)).rejects.toThrow(/not a Seshatlas mirror/);
    expect(events('mirror.failed').map((r) => r.user_id)).toEqual([bea.userId]);
    expect(
      events('mirror.export')
        .map((r) => r.user_id)
        .sort(),
    ).toEqual([ids().find((id) => id !== bea.userId && id !== cy.userId), cy.userId].sort());
    expect((await readdir(s.ctx.paths.mirror)).sort()).toEqual(['ada', 'bea', 'cyd']);
    // the person's name is in neither the record nor the log line: the folder is the username
    const failed = sqliteClient(s.ctx.db)
      .prepare("SELECT details FROM audit_events WHERE action = 'mirror.failed'")
      .get() as { details: string };
    expect(failed.details).not.toContain('bea');
    expect(failed.details).toContain('<user>');
    // the other two carry their own slot, and nobody's row is another's
    expect(
      sqliteClient(s.ctx.db)
        .prepare(
          "SELECT json_extract(details, '$.slot') AS slot FROM audit_events WHERE action = 'mirror.export'",
        )
        .all(),
    ).toEqual([{ slot: 7 }, { slot: 7 }]);
  });

  it('does not tell the administrator what went wrong for somebody else', async () => {
    await s.addUser({ name: 'Bea' });
    await mkdir(join(s.ctx.paths.mirror, 'bea'), { recursive: true });
    await writeFile(join(s.ctx.paths.mirror, 'bea', 'mine.txt'), 'not a mirror');
    const res = await s.client.post('/api/mirror/export');
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('bea');
  });

  it('the scheduler runs the mirror for everybody after the instance’s slot, and each row is stamped in its own person’s zone', async () => {
    await s.client.ok(s.client.put('/api/instance-settings', { default_tz: 'Europe/Paris' }));
    const bea = await s.addUser({ name: 'Bea', tz: 'America/New_York' });
    const sch = new Scheduler(s.ctx, { graceMs: 0 });
    await sch.start();
    s.advance(24 * 3_600_000);
    await sch.tick();
    sch.stop();
    expect(events('backup.created')).toHaveLength(1);
    const rows = sqliteClient(s.ctx.db)
      .prepare(
        "SELECT user_id, created_at, json_extract(details, '$.slot') AS slot FROM audit_events WHERE action = 'mirror.export' ORDER BY id",
      )
      .all() as { user_id: string; created_at: string; slot: number }[];
    const [ada] = ids().filter((id) => id !== bea.userId);
    expect(rows.map((r) => r.user_id).sort()).toEqual([ada, bea.userId].sort());
    // one slot, the instance zone's 03:30 (the 04:30 of a person in Paris would be another slot)
    expect(new Set(rows.map((r) => r.slot))).toEqual(new Set([Date.parse('2026-11-01T02:30:00Z')]));
    const offset = (tz: string) => toOffsetTimestamp(s.ctx.clock(), tz).slice(19);
    const stamp = (id: string | undefined) => rows.find((r) => r.user_id === id)?.created_at ?? '';
    expect(stamp(ada).endsWith(offset('Asia/Kuala_Lumpur'))).toBe(true);
    expect(stamp(bea.userId).endsWith(offset('America/New_York'))).toBe(true);
  });
});
