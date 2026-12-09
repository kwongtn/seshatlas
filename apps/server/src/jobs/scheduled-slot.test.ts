// The scheduler on whichever backend this project runs (SQLite in `server`, PostgreSQL 19 in `server-pg`): `start()` reads the slot a
// job last answered from the audit log, through `details.trigger = 'schedule'` (jobs/run.ts `latest`, a portable JSON fragment),
// and a tick runs what is due. The test is about that read: a run by hand never counts as a slot, a newer row of another job
// never does either, and a restart after missed nights catches up exactly once. Nothing sleeps: the clock is the harness's.
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { auditEvents } from '../db/schema.js';
import { type TestServer, testServer } from '../test/harness.js';
import { audit } from './audit.js';
import { lastScheduledSlot, runMirror } from './run.js';
import { Scheduler } from './scheduler.js';

const HOUR = 3_600_000;
// T0 in the harness is 2026-10-31 17:48 in Kuala Lumpur; the default slot is 03:30 there.
const until0330 = 9 * HOUR + 42 * 60_000;

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup();
});
afterEach(() => s.close());

const mirrorRuns = async () =>
  (
    await s.ctx.db.rows(
      s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'mirror.export')),
    )
  ).map((r) => r.details as { trigger?: string; slot?: number });

describe('lastScheduledSlot (the slot a job last answered)', () => {
  const row = (action: string, details: Record<string, string | number>) =>
    audit(s.ctx, { userId: null, actor: 'system', action, target_type: 'mirror', details });

  it('is 0 before any scheduled run, whatever was run by hand', async () => {
    expect(await lastScheduledSlot(s.ctx, 'mirror')).toBe(0);
    await row('mirror.export', { trigger: 'manual' });
    expect(await lastScheduledSlot(s.ctx, 'mirror')).toBe(0);
  });

  it('is the slot of the newest SCHEDULED row of that job: a newer manual row and a newer row of another job do not count', async () => {
    await row('mirror.export', { trigger: 'schedule', slot: 1111 });
    await row('mirror.export', { trigger: 'manual' });
    await row('backup.created', { trigger: 'schedule', slot: 9999 });
    await row('mirror.failed', { trigger: 'manual', slot: 5555 });
    expect(await lastScheduledSlot(s.ctx, 'mirror')).toBe(1111);
    await row('mirror.failed', { trigger: 'schedule', slot: 2222 });
    expect(await lastScheduledSlot(s.ctx, 'mirror')).toBe(2222); // a failed attempt answers its slot too
  });
});

describe('Scheduler on this backend', () => {
  it('start() reads the log, a tick at the slot runs the mirror once, a restart does not repeat it and catches up once after missed nights', async () => {
    const first = new Scheduler(s.ctx, { graceMs: 0 });
    await first.start();
    await first.tick();
    expect(await mirrorRuns()).toHaveLength(0); // set up in the evening: nothing at once

    s.advance(until0330);
    await first.tick();
    await first.tick();
    expect(await mirrorRuns()).toMatchObject([{ trigger: 'schedule' }]);
    first.stop();

    await runMirror(s.ctx, 'manual'); // newer than the scheduled run, and not a slot
    s.advance(HOUR);
    const second = new Scheduler(s.ctx, { graceMs: 0 });
    await second.start();
    await second.tick();
    expect(await mirrorRuns()).toHaveLength(2); // the scheduled one and the manual one: the slot was not repeated
    second.stop();

    s.advance(3 * 24 * HOUR); // three nights down
    const third = new Scheduler(s.ctx, { graceMs: 0 });
    await third.start();
    await third.tick();
    await third.tick();
    const scheduled = (await mirrorRuns()).filter((r) => r.trigger === 'schedule');
    expect(scheduled).toHaveLength(2); // the missed nights are caught up once, not once each, and not forgotten
    third.stop();
  });
});
