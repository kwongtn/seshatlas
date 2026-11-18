// The nightly jobs after MU.1: the schedule and the backup belong to the instance, the per-person loops visit every active
// account and one account's failure does not stop the others (docs/handoffs/mu-contracts.md section 3.9).
import type { BackupStatus } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import { backupStatus, runBackup, runMirror, runRetention } from './run.js';
import { Scheduler } from './scheduler.js';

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
  s.ctx.db.$client
    .prepare('SELECT user_id, actor, target_type FROM audit_events WHERE action = ? ORDER BY id')
    .all(action) as { user_id: string | null; actor: string; target_type: string }[];
const ids = () =>
  (
    s.ctx.db.$client.prepare('SELECT id FROM users ORDER BY created_at, id').all() as {
      id: string;
    }[]
  ).map((r) => r.id);

describe('the backup is the instance’s', () => {
  it('writes its audit rows to no account, manual or scheduled', async () => {
    await runBackup(s.ctx, 'manual');
    const sch = new Scheduler(s.ctx, { graceMs: 0 });
    sch.start();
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
    s.ctx.db.$client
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
    expect(runRetention(s.ctx, 'manual')).toBe(2);
    const [ada, bea] = ids();
    expect(events('retention.due').map((r) => r.user_id)).toEqual([ada, bea]);
  });

  it('a failure for one account is recorded for it, the others are still visited, and the run reports it', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    const cy = await s.addUser({ name: 'Cy' });
    failFor.id = bea.userId;
    expect(() => runRetention(s.ctx, 'schedule', 7)).toThrow('retention broke');
    expect(events('retention.failed').map((r) => r.user_id)).toEqual([bea.userId]);
    expect(events('retention.due').map((r) => r.user_id)).toEqual([ids()[0], cy.userId]);
  });

  it('the mirror refuses a second account for now, and tells every active account that it failed', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    await s.addUser({ name: 'Cy', status: 'disabled' });
    await expect(runMirror(s.ctx, 'schedule', 1)).rejects.toThrow(/More than one user/);
    expect(events('mirror.failed').map((r) => r.user_id)).toEqual([ids()[0], bea.userId]);
  });

  it('the scheduler goes on to the retention job after a mirror that refuses', async () => {
    await s.addUser({ name: 'Bea' });
    const sch = new Scheduler(s.ctx, { graceMs: 0 });
    sch.start();
    s.advance(24 * 3_600_000);
    await sch.tick();
    sch.stop();
    expect(events('backup.created')).toHaveLength(1);
    expect(events('mirror.failed')).toHaveLength(2);
  });
});
