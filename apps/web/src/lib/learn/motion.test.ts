// Reduced motion: the system setting and the lab's own switch, which wins in either direction; the tween helpers; the frame loop.
import { describe, expect, it } from 'vitest';
import { createFrameLoop, type FrameHost } from './frame-loop.js';
import { createMotion } from './motion.svelte.js';
import { easings, lerp, makeTween, shortestTurn } from './tween.js';
import { manualVisibility } from './visibility.js';

function fakeQuery(matches: boolean) {
  const listeners = new Set<(e: { matches: boolean }) => void>();
  const query = {
    matches,
    addEventListener: (_: string, cb: (e: { matches: boolean }) => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: (e: { matches: boolean }) => void) => listeners.delete(cb),
  } as unknown as MediaQueryList;
  return {
    query,
    set(next: boolean) {
      (query as { matches: boolean }).matches = next;
      for (const cb of listeners) cb({ matches: next });
    },
  };
}
const motionWith = (os: boolean) => {
  const q = fakeQuery(os);
  return { q, motion: createMotion(() => q.query) };
};

describe('reduced motion', () => {
  it('follows the system setting, also when it changes', () => {
    const { q, motion } = motionWith(false);
    expect(motion.reduced).toBe(false);
    q.set(true);
    expect(motion.reduced).toBe(true);
    q.set(false);
    expect(motion.reduced).toBe(false);
  });

  it('the lab switch wins when the system allows motion', () => {
    const { motion } = motionWith(false);
    motion.lab = true;
    expect(motion.reduced).toBe(true);
  });

  it('the lab switch wins when the system asks for less: the person can turn motion back on', () => {
    const { q, motion } = motionWith(true);
    expect(motion.reduced).toBe(true);
    motion.lab = false;
    expect(motion.reduced).toBe(false);
    q.set(false);
    q.set(true);
    expect(motion.reduced).toBe(false);
  });

  it('back to the system setting when the switch is let go', () => {
    const { motion } = motionWith(true);
    motion.lab = false;
    motion.lab = undefined;
    expect(motion.reduced).toBe(true);
  });

  it('without matchMedia nothing is reduced until the switch says so', () => {
    const motion = createMotion(undefined);
    expect(motion.reduced).toBe(false);
    motion.lab = true;
    expect(motion.reduced).toBe(true);
  });
});

describe('tween helpers', () => {
  it('easings run 0 to 1 and are monotonic', () => {
    for (const ease of Object.values(easings)) {
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);
      let last = 0;
      for (let t = 0.05; t <= 1; t += 0.05) {
        const v = ease(t);
        expect(v).toBeGreaterThanOrEqual(last);
        last = v;
      }
    }
  });

  it('interpolates, deterministically', () => {
    expect(lerp(10, 20, 0.5)).toBe(15);
    const tween = makeTween(0, 100, { duration: 200, ease: 'linear' });
    expect([0, 50, 100, 150, 200, 999].map(tween.at)).toEqual([0, 25, 50, 75, 100, 100]);
    expect(tween.done(199)).toBe(false);
    expect(tween.done(200)).toBe(true);
    expect(makeTween(0, 100, { duration: 200 }).at(77)).toBe(
      makeTween(0, 100, { duration: 200 }).at(77),
    );
  });

  it('jumps at once when motion is reduced', () => {
    const tween = makeTween(0, 100, { duration: 400, reduced: true });
    expect(tween.duration).toBe(0);
    expect(tween.at(0)).toBe(100);
    expect(tween.done(0)).toBe(true);
    expect(makeTween(0, 100, { duration: 0 }).at(0)).toBe(100);
    expect(makeTween(0, 100, { duration: Number.NaN }).done(0)).toBe(true);
  });

  it('a negative elapsed time does not run backwards past the start', () => {
    expect(makeTween(10, 20, { duration: 100, ease: 'linear' }).at(-50)).toBe(10);
  });

  it('turns the short way round a wheel', () => {
    expect(shortestTurn(350, 10)).toBe(20);
    expect(shortestTurn(10, 350)).toBe(-20);
    expect(shortestTurn(0, 180)).toBe(180);
    expect(shortestTurn(0, 540)).toBe(180);
    expect(shortestTurn(90, 90)).toBe(0);
  });
});

function fakeHost() {
  const queue = new Map<number, (ts: number) => void>();
  let id = 0;
  let now = 0;
  const host: FrameHost = {
    raf: (cb) => {
      queue.set(++id, cb);
      return id;
    },
    caf: (i) => void queue.delete(i),
  };
  return {
    host,
    get waiting() {
      return queue.size;
    },
    frame(dt = 16) {
      now += dt;
      const [first] = [...queue.entries()];
      if (!first) return false;
      queue.delete(first[0]);
      first[1](now);
      return true;
    },
  };
}

describe('the frame loop', () => {
  it('does not run until something changes, and stops at rest', () => {
    const h = fakeHost();
    let left = 3;
    const loop = createFrameLoop(() => --left > 0, h.host, manualVisibility());
    expect(h.waiting).toBe(0);
    expect(loop.running).toBe(false);
    loop.wake();
    expect(loop.running).toBe(true);
    let frames = 0;
    while (h.frame()) frames++;
    expect(frames).toBe(3);
    expect(loop.running).toBe(false);
    expect(h.waiting).toBe(0);
    loop.destroy();
  });

  it('waking twice schedules one frame', () => {
    const h = fakeHost();
    const loop = createFrameLoop(() => false, h.host, manualVisibility());
    loop.wake();
    loop.wake();
    expect(h.waiting).toBe(1);
  });

  it('hands the step the time since the last frame, 0 for the first', () => {
    const h = fakeHost();
    const dts: number[] = [];
    const loop = createFrameLoop(
      (dt) => {
        dts.push(dt);
        return dts.length < 3;
      },
      h.host,
      manualVisibility(),
    );
    loop.wake();
    h.frame(16);
    h.frame(17);
    h.frame(33);
    expect(dts).toEqual([0, 17, 33]);
  });

  it('pauses while the tab is hidden and resumes on return', () => {
    const h = fakeHost();
    const vis = manualVisibility();
    const dts: number[] = [];
    const loop = createFrameLoop(
      (dt) => {
        dts.push(dt);
        return true;
      },
      h.host,
      vis,
    );
    loop.wake();
    h.frame();
    h.frame();
    vis.set(true);
    expect(h.waiting).toBe(0);
    expect(loop.running).toBe(false);
    expect(h.frame()).toBe(false);
    vis.set(false);
    expect(h.waiting).toBe(1);
    h.frame(5000); // no 5-second jump is handed to the step
    expect(dts.at(-1)).toBe(0);
    loop.stop();
    expect(h.waiting).toBe(0);
    vis.set(true);
    vis.set(false);
    expect(h.waiting).toBe(0); // stopped for good: a return does not restart it
    loop.destroy();
  });

  it('a wake while hidden waits for the tab', () => {
    const h = fakeHost();
    const vis = manualVisibility();
    const loop = createFrameLoop(() => false, h.host, vis);
    vis.set(true);
    loop.wake();
    expect(h.waiting).toBe(0);
    vis.set(false);
    expect(h.waiting).toBe(1);
  });

  it('a loop that rested while hidden does not restart on return', () => {
    const h = fakeHost();
    const vis = manualVisibility();
    const loop = createFrameLoop(() => false, h.host, vis);
    loop.wake();
    h.frame();
    vis.set(true);
    vis.set(false);
    expect(h.waiting).toBe(0);
  });
});
