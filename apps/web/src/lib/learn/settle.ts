// Settle logic (plan 6.2, 7): a value that keeps changing (a drag, a held key) schedules ONE callback after a quiet period.
// A new change cancels the wait and starts it again. Used for the exact request and for the one polite live-region message.
import type { Clock } from './clock.js';

export const SETTLE_MS = 250;

export interface Settle<T> {
  /** A value changed: (re)start the quiet period. */
  change(value: T): void;
  /** Drop a waiting callback. */
  cancel(): void;
  /** Run a waiting callback now (the person left the control). */
  flush(): void;
  readonly waiting: boolean;
}

export function createSettle<T>(
  clock: Pick<Clock, 'after'>,
  onSettle: (value: T) => void,
  quietMs = SETTLE_MS,
): Settle<T> {
  let cancelTimer: (() => void) | undefined;
  let latest: { value: T } | undefined;
  const run = () => {
    cancelTimer = undefined;
    const pending = latest;
    latest = undefined;
    if (pending) onSettle(pending.value);
  };
  return {
    change(value) {
      cancelTimer?.();
      latest = { value };
      cancelTimer = clock.after(quietMs, run);
    },
    cancel() {
      cancelTimer?.();
      cancelTimer = undefined;
      latest = undefined;
    },
    flush() {
      cancelTimer?.();
      run();
    },
    get waiting() {
      return latest !== undefined;
    },
  };
}
