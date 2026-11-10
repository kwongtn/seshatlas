// One requestAnimationFrame loop for a scene (plan 6.4): it runs only while something changes, stops at rest, pauses while
// the tab is hidden and picks up again on return. `step` returns true while there is more to draw.
import { documentVisibility, type Visibility } from './visibility.js';

export interface FrameHost {
  raf(cb: (timestamp: number) => void): number;
  caf(id: number): void;
}

const windowHost = (): FrameHost => ({
  raf: (cb) => requestAnimationFrame(cb),
  caf: (id) => cancelAnimationFrame(id),
});

export interface FrameLoop {
  /** Something changed: make sure the loop is running (or will run when the tab is visible again). */
  wake(): void;
  /** Stop for good until the next `wake`. */
  stop(): void;
  /** A frame is scheduled. */
  readonly running: boolean;
  destroy(): void;
}

export function createFrameLoop(
  step: (dtMs: number, timestamp: number) => boolean,
  host: FrameHost = windowHost(),
  visibility: Visibility = documentVisibility(),
): FrameLoop {
  let id: number | undefined;
  let wanted = false;
  let last: number | undefined;

  const frame = (ts: number) => {
    id = undefined;
    const dt = last === undefined ? 0 : Math.max(0, ts - last);
    last = ts;
    if (step(dt, ts)) schedule();
    else {
      wanted = false;
      last = undefined;
    }
  };
  const schedule = () => {
    if (id === undefined && !visibility.hidden) id = host.raf(frame);
  };
  const halt = () => {
    if (id !== undefined) host.caf(id);
    id = undefined;
    last = undefined;
  };
  // Hidden: no frames, and no time held against the next one. Visible again: run on if something was still changing.
  const unsubscribe = visibility.subscribe(() => {
    if (visibility.hidden) halt();
    else if (wanted) schedule();
  });

  return {
    wake() {
      wanted = true;
      schedule();
    },
    stop() {
      wanted = false;
      halt();
    },
    get running() {
      return id !== undefined;
    },
    destroy() {
      wanted = false;
      halt();
      unsubscribe();
    },
  };
}
