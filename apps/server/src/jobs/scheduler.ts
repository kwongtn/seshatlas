// The in-process scheduler for the nightly backup and mirror export (SPEC §14.2, §14.3, owner Q9:
// nightly only) and the monthly retention check (M9: the backup slot on the first day of the month, same
// `backup_enabled` gate; it only records which clients are due, it never deletes). No dependency: one
// self-rescheduling timer that wakes every `tickMs` and compares the clock with the daily slot, so a
// laptop that slept, a changed clock or a changed setting need no special handling (drift cannot
// accumulate: nothing counts elapsed time). Each scheduled attempt is recorded in the audit log with the
// slot it answered, so a restart neither repeats a slot nor forgets one that was missed while the server
// was down.
import { hasAnyUser } from '../auth/accounts.js';
import type { AppContext } from '../context.js';
import { instanceDoc } from '../settings/instance.js';
import { type JobKind, lastScheduledSlot, runBackup, runMirror, runRetention } from './run.js';
import { lastMonthlySlot, lastSlot } from './schedule.js';

export interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface SchedulerOptions {
  /** How often the clock is compared with the slot. Default 30 s. */
  tickMs?: number;
  /** After boot, wait this long before the first run (a missed slot is caught up then). Default 60 s. */
  graceMs?: number;
  /** Tests inject a fake timer; the default is `setTimeout` (unref'd, so it never keeps the process up). */
  timers?: Timers;
}

const realTimers: Timers = {
  set: (fn, ms) => {
    const h = setTimeout(fn, ms);
    h.unref();
    return h;
  },
  clear: (h) => clearTimeout(h as NodeJS.Timeout),
};

// Retention runs last, so it never moves the backup or the mirror.
const JOBS: readonly JobKind[] = ['backup', 'mirror', 'retention'];

export class Scheduler {
  private readonly tickMs: number;
  private readonly graceMs: number;
  private readonly timers: Timers;
  private handle: unknown = null;
  /** Bumped by every `start()` and by `stop()`: a `start()` overtaken while it reads the database must not arm. */
  private epoch = 0;
  private startedAt = 0;
  private running = false;
  /** The last slot each job has answered (epoch ms). */
  private done: Record<JobKind, number> = { backup: 0, mirror: 0, retention: 0 };
  /** What the schedule looked like at the previous tick; a change rebases instead of catching up. */
  private key: string | null = null;

  constructor(
    private readonly app: AppContext,
    o: SchedulerOptions = {},
  ) {
    this.tickMs = o.tickMs ?? 30_000;
    this.graceMs = o.graceMs ?? 60_000;
    this.timers = o.timers ?? realTimers;
  }

  async start(): Promise<void> {
    if (this.handle !== null) return;
    const mine = ++this.epoch;
    this.startedAt = this.app.clock();
    for (const j of JOBS) this.done[j] = await lastScheduledSlot(this.app, j);
    await this.settle();
    if (mine === this.epoch) this.arm();
  }

  stop(): void {
    this.epoch++;
    if (this.handle !== null) this.timers.clear(this.handle);
    this.handle = null;
  }

  private arm(): void {
    this.handle = this.timers.set(() => {
      this.tick()
        .catch((err: unknown) => this.app.log.error({ err }, 'scheduler tick failed'))
        .finally(() => {
          if (this.handle !== null) this.arm();
        });
    }, this.tickMs);
  }

  /**
   * Reads the schedule. A job that has never run on schedule starts from the current slot (setting up
   * at noon must not back up at once); a changed schedule (switched on, moved, other zone) does the
   * same, so a slot the change itself made is never run retroactively. Null before setup.
   */
  private async settle() {
    // The schedule is the instance's (MU.1); it runs once any account exists, as it did once any user row existed.
    if (!(await hasAnyUser(this.app.db))) return null;
    const s = await instanceDoc(this.app);
    const now = this.app.clock();
    const slot = lastSlot(now, s.default_tz, s.backup_time);
    const slots: Record<JobKind, number> = {
      backup: slot,
      mirror: slot,
      retention: lastMonthlySlot(now, s.default_tz, s.backup_time),
    };
    const key = `${s.backup_enabled}|${s.backup_time}|${s.default_tz}`;
    const changed = this.key !== null && key !== this.key;
    for (const j of JOBS)
      if (changed || this.done[j] === 0) this.done[j] = Math.max(this.done[j], slots[j]);
    this.key = key;
    return { enabled: s.backup_enabled, slots, now };
  }

  /** One look at the clock; runs what is due. Exposed so tests can step it. */
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const due = await this.settle();
      if (!due?.enabled || due.now - this.startedAt < this.graceMs) return;
      for (const job of JOBS) {
        const slot = due.slots[job];
        if (this.done[job] >= slot) continue;
        this.done[job] = slot; // one attempt per slot, whatever the outcome: no retry storms
        try {
          if (job === 'backup') await runBackup(this.app, 'schedule', slot);
          else if (job === 'mirror') await runMirror(this.app, 'schedule', slot);
          else await runRetention(this.app, 'schedule', slot);
        } catch {
          // already recorded in the audit log and the application log by the run itself
        }
      }
    } finally {
      this.running = false;
    }
  }
}
