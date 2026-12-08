// sqlite-only: raw SQLite handle (sqliteClient)
// The nightly scheduler on a fake clock: nothing here sleeps; `tick()` is stepped by hand.
import { readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BackupStatus } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { Scheduler } from './scheduler.js';
import { sqliteClient } from '../db/sqlite.js';

// T0 in the harness is 2026-10-31 17:48 in Kuala Lumpur; the default slot is 03:30 there.
const HOUR = 3_600_000;
const until0330 = 9 * HOUR + 42 * 60_000; // 17:48 -> 03:30 next day

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup();
});
afterEach(() => s.close());

const make = (graceMs = 0) => new Scheduler(s.ctx, { graceMs });
const backups = async () => (await readdir(s.ctx.paths.backups).catch(() => [])).sort();
const status = (c: TestClient = s.client) => c.ok<BackupStatus>(c.get('/api/backups'));
async function putSettings(patch: Record<string, unknown>) {
  const cur = await s.client.ok<Record<string, unknown>>(s.client.get('/api/settings'));
  const { ics_feed_url: _f, providers: _p, updated_at: _u, ...rest } = cur;
  await s.client.ok(s.client.put('/api/settings', { ...rest, ...patch }));
}
const events = (action: string): ({ actor: string } & Record<string, unknown>)[] =>
  (
    sqliteClient(s.ctx.db)
      .prepare('SELECT actor, details FROM audit_events WHERE action = ? ORDER BY id')
      .all(action) as { actor: string; details: string }[]
  ).map((r) => ({ ...(JSON.parse(r.details) as Record<string, unknown>), actor: r.actor }));

describe('nightly backup and mirror', () => {
  test('waits for the slot, runs both jobs once, and not again that day', async () => {
    const sch = make();
    await sch.start();
    await sch.tick();
    expect(await backups()).toEqual([]); // setting up in the evening does not back up at once

    s.advance(until0330 - 60_000); // 03:29
    await sch.tick();
    expect(await backups()).toEqual([]);

    s.advance(60_000); // 03:30
    await sch.tick();
    expect(await backups()).toEqual(['seshatlas-backup-20261031T193000Z.tar.gz']);
    expect((await stat(join(s.ctx.paths.mirror, 'index.yaml'))).isFile()).toBe(true);
    const [b] = events('backup.created');
    expect(b).toMatchObject({ actor: 'system', trigger: 'schedule', encrypted: false });
    expect(typeof b?.slot).toBe('number');
    expect(events('mirror.export')).toHaveLength(1);

    s.advance(HOUR);
    await sch.tick();
    await sch.tick();
    expect(events('backup.created')).toHaveLength(1);
    expect(events('mirror.export')).toHaveLength(1);

    const st = await status();
    expect(st.backup).toMatchObject({ ok: true, trigger: 'schedule' });
    expect(st.mirror).toMatchObject({ ok: true, trigger: 'schedule' });
    expect(st.next_run_at).toBe('2026-11-02T03:30:00+08:00');

    s.advance(24 * HOUR - HOUR); // next night
    await sch.tick();
    expect(events('backup.created')).toHaveLength(2);
    expect(await backups()).toHaveLength(2);
  });

  test('a restart neither repeats a slot nor forgets a missed one', async () => {
    const first = make();
    await first.start();
    s.advance(until0330);
    await first.tick();
    expect(events('backup.created')).toHaveLength(1);
    first.stop();

    s.advance(HOUR); // restarted later the same day: slot already answered
    const second = make();
    await second.start();
    await second.tick();
    expect(events('backup.created')).toHaveLength(1);
    second.stop();

    s.advance(3 * 24 * HOUR); // the server was down for three nights
    const third = new Scheduler(s.ctx, { graceMs: 60_000 });
    await third.start();
    await third.tick();
    expect(events('backup.created')).toHaveLength(1); // boot grace: not during startup
    s.advance(61_000);
    await third.tick();
    await third.tick();
    expect(events('backup.created')).toHaveLength(2); // caught up once, not once per missed night
    expect(events('mirror.export')).toHaveLength(2);
  });

  test('off means off; switching on or moving the time never fires a slot the change itself made', async () => {
    const sch = make();
    await sch.start();
    await putSettings({ backup_enabled: false });
    await sch.tick();
    s.advance(until0330);
    await sch.tick();
    expect(await backups()).toEqual([]);

    // 03:30 + 2 h: switched on again; today's slot has passed and is not run retroactively
    s.advance(2 * HOUR);
    await putSettings({ backup_enabled: true });
    await sch.tick();
    expect(await backups()).toEqual([]);

    // moving the time to 09:00 (still in the future today)
    await putSettings({ backup_time: '09:00' }); // 05:30 local now
    await sch.tick();
    expect(await backups()).toEqual([]);
    s.advance(3 * HOUR + 31 * 60_000); // 09:01
    await sch.tick();
    expect(await backups()).toHaveLength(1);
    // moving it to a time that already passed today does not fire either
    await putSettings({ backup_time: '08:00' });
    s.advance(60_000);
    await sch.tick();
    expect(await backups()).toHaveLength(1);
  });

  test('a failed backup is audited once per slot (no retry storm); the mirror still runs; the next night recovers', async () => {
    const sch = make();
    await sch.start();
    await rm(s.ctx.paths.backups, { recursive: true, force: true });
    await writeFile(s.ctx.paths.backups, 'blocked');
    s.advance(until0330);
    await sch.tick();
    await sch.tick();
    s.advance(60_000);
    await sch.tick();
    const failed = events('backup.failed');
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatchObject({ actor: 'system', trigger: 'schedule' });
    expect(JSON.stringify(failed[0])).not.toContain(s.dir);
    expect(events('mirror.export')).toHaveLength(1);
    const st = await status();
    expect(st.backup).toMatchObject({ ok: false, trigger: 'schedule' });
    expect(st.mirror?.ok).toBe(true);

    await rm(s.ctx.paths.backups, { force: true });
    s.advance(24 * HOUR);
    await sch.tick();
    expect(events('backup.created')).toHaveLength(1);
    expect((await status()).backup?.ok).toBe(true);
  });

  test('a failed mirror export is recorded and does not stop the backup', async () => {
    const sch = make();
    await sch.start();
    await rm(s.ctx.paths.mirror, { recursive: true, force: true });
    await writeFile(s.ctx.paths.mirror, 'not a mirror'); // exportMirror refuses to replace it
    s.advance(until0330);
    await sch.tick();
    expect(events('backup.created')).toHaveLength(1);
    expect(events('mirror.failed')).toHaveLength(1);
    expect((await status()).mirror).toMatchObject({ ok: false, trigger: 'schedule' });
  });

  test('nothing runs before setup; a manual backup in progress is not run over', async () => {
    const bare = await testServer();
    try {
      const sch = new Scheduler(bare.ctx, { graceMs: 0 });
      await sch.start();
      bare.advance(until0330 * 2);
      await sch.tick();
      expect(await readdir(bare.ctx.paths.backups).catch(() => [])).toEqual([]);
    } finally {
      await bare.close();
    }

    const sch = make();
    await sch.start();
    s.advance(until0330);
    const manual = s.client.post('/api/backups/run');
    await sch.tick(); // same instant: the manual run holds the lock, the scheduled one steps aside
    expect((await manual).status).toBe(201);
    expect(await backups()).toHaveLength(1);
  });

  test('the timer loop re-arms itself and stop() ends it', async () => {
    const pending: (() => void)[] = [];
    const set = vi.fn((fn: () => void) => {
      pending.push(fn);
      return pending.length;
    });
    const clear = vi.fn();
    const sch = new Scheduler(s.ctx, { graceMs: 0, tickMs: 30_000, timers: { set, clear } });
    await sch.start();
    await sch.start(); // idempotent
    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenLastCalledWith(expect.any(Function), 30_000);
    s.advance(until0330);
    pending.shift()?.();
    await vi.waitFor(() => expect(set).toHaveBeenCalledTimes(2), { timeout: 15_000 });
    await vi.waitFor(async () => expect(await backups()).toHaveLength(1), { timeout: 15_000 });
    sch.stop();
    expect(clear).toHaveBeenCalledTimes(1);
    pending.shift()?.();
    await new Promise((r) => setImmediate(r));
    expect(set).toHaveBeenCalledTimes(2); // stopped: no third timer
  });
});

// M9: the monthly retention check. It rides on the backup slot of the first day of the month, only reads
// (a count and ids go to the audit log), and never deletes.
describe('monthly retention', () => {
  const clientDue = async (name = 'Retention Rae') => {
    const e = await s.client.ok<{ id: string }>(
      s.client.post('/api/entities', { type: 'person', name, is_client: true }),
      201,
    );
    sqliteClient(s.ctx.db)
      .prepare(
        `UPDATE entities SET created_at = '2024-01-01T09:00:00+08:00', client = ? WHERE id = ?`,
      )
      .run(
        JSON.stringify({
          contact: null,
          preferred_language: null,
          intake_notes: null,
          referral_source: null,
          purge_after_months: 12,
        }),
        e.id,
      );
    return e.id;
  };
  const entityCount = () =>
    (sqliteClient(s.ctx.db).prepare('SELECT count(*) FROM entities').pluck().get() as number) ?? 0;

  test('records retention.due once per month at the first backup slot, and never deletes', async () => {
    const id = await clientDue();
    const before = entityCount();
    const sch = make();
    await sch.start();
    await sch.tick();
    expect(events('retention.due')).toEqual([]); // October's slot was before we started

    s.advance(until0330 - 60_000); // 2026-11-01 03:29
    await sch.tick();
    expect(events('retention.due')).toEqual([]);
    s.advance(60_000); // 03:30
    await sch.tick();
    const rows = events('retention.due');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actor: 'system',
      trigger: 'schedule',
      count: 1,
      entity_ids: [id],
    });
    expect(typeof rows[0]?.slot).toBe('number');
    expect(JSON.stringify(rows)).not.toContain('Retention Rae');
    expect(entityCount()).toBe(before); // nothing deleted
    expect(
      (
        await s.client.ok<{ entity: { deleted_at: string | null } }>(
          s.client.get(`/api/entities/${id}`),
        )
      ).entity.deleted_at,
    ).toBeNull();

    // the same month: not again, also after a restart; the backup and the mirror ran as before
    s.advance(HOUR);
    await sch.tick();
    sch.stop();
    const again = make();
    await again.start();
    await again.tick();
    s.advance(24 * HOUR); // 2 Nov: a backup night, not a retention month
    await again.tick();
    expect(events('retention.due')).toHaveLength(1);
    expect(events('backup.created')).toHaveLength(2);

    s.advance(29 * 24 * HOUR); // 1 Dec 03:30 and a little more
    await again.tick();
    expect(events('retention.due')).toHaveLength(2);
    expect(events('backup.created')).toHaveLength(3);
    // one row per slot: November's and December's differ
    expect(new Set(events('retention.due').map((e) => e.slot)).size).toBe(2);
  });

  test('a month with nobody due leaves no row, and the backup is untouched', async () => {
    const sch = make();
    await sch.start();
    s.advance(until0330);
    await sch.tick();
    expect(events('retention.due')).toEqual([]);
    expect(events('backup.created')).toHaveLength(1);
  });

  test('follows the backup switch: no backups, no retention check', async () => {
    await clientDue('Retention Sol');
    const sch = make();
    await sch.start();
    await putSettings({ backup_enabled: false });
    await sch.tick();
    s.advance(until0330);
    await sch.tick();
    expect(events('retention.due')).toEqual([]);
  });

  test('a server that was down on the 1st still records it once when it comes back', async () => {
    await clientDue('Retention Tess');
    const first = make();
    await first.start();
    s.advance(until0330);
    await first.tick();
    expect(events('retention.due')).toHaveLength(1);
    first.stop();
    s.advance(35 * 24 * HOUR); // down for over a month: December's slot passed unseen
    const second = new Scheduler(s.ctx, { graceMs: 60_000 });
    await second.start();
    s.advance(61_000);
    await second.tick();
    await second.tick();
    expect(events('retention.due')).toHaveLength(2);
  });
});
