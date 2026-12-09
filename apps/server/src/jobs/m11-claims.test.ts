// M11 claims in jobs/: `Scheduler.start()` awaits the database before it arms its timer, so since the async conversion a
// second `start()` or a `stop()` can run in that window. Serial order gives one timer chain after any number of starts and
// nothing armed after a stop.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import { Scheduler } from './scheduler.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup(); // `settle()` reads the schedule once an account exists
});
afterEach(() => s.close());

/** Counts armed and cleared timers without sleeping; `live` is what would still fire. */
function fakeTimers() {
  const live = new Set<symbol>();
  let armed = 0;
  return {
    live,
    armed: () => armed,
    set: () => {
      armed++;
      const h = Symbol('timer');
      live.add(h);
      return h;
    },
    clear: (h: unknown) => {
      live.delete(h as symbol);
    },
  };
}

describe('Scheduler.start() and stop() (A F3)', () => {
  it('two start() calls in one tick arm one timer chain, and stop() clears it', async () => {
    const timers = fakeTimers();
    const sch = new Scheduler(s.ctx, { timers });
    await Promise.all([sch.start(), sch.start()]);
    expect(timers.armed()).toBe(1);
    sch.stop();
    expect(timers.live.size).toBe(0);
  });

  it('stop() while start() is still reading leaves the scheduler stopped', async () => {
    const timers = fakeTimers();
    const sch = new Scheduler(s.ctx, { timers });
    const starting = sch.start();
    sch.stop();
    await starting;
    expect(timers.live.size).toBe(0);
  });

  it('start(), stop(), start() before the first one resumes arms exactly once', async () => {
    const timers = fakeTimers();
    const sch = new Scheduler(s.ctx, { timers });
    const first = sch.start();
    sch.stop();
    const second = sch.start();
    await Promise.all([first, second]);
    expect(timers.live.size).toBe(1);
    sch.stop();
    expect(timers.live.size).toBe(0);
  });

  it('a start() that fails does not block the next one', async () => {
    const timers = fakeTimers();
    const sch = new Scheduler(s.ctx, { timers });
    const spy = vi.spyOn(s.ctx.db, 'row').mockRejectedValueOnce(new Error('boom'));
    await expect(sch.start()).rejects.toThrow('boom');
    spy.mockRestore();
    await sch.start();
    expect(timers.live.size).toBe(1);
    sch.stop();
  });
});
