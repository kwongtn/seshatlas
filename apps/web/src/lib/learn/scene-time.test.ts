// The scene-time controller on a fake clock (plan 5.5, 12): cadence per active layer, drift-free scheduling, grabbing a control,
// Follow now, Pause, a hidden tab, a clock set backward, a long sleep.
import { describe, expect, it } from 'vitest';
import { FakeClock } from './fake-clock.js';
import { type LiveLayers, SceneTime, type TickEvent } from './scene-time.svelte.js';
import { manualVisibility } from './visibility.js';

/** 2027-01-15 08:00:00 UTC: a whole minute, so offsets read as seconds into the minute. */
const T0 = 1_800_000_000_000;
const SEC = 1000;
const MIN = 60 * SEC;

function setup(layers: LiveLayers, startOffset = 0) {
  const clock = new FakeClock(T0 + startOffset);
  const visibility = manualVisibility();
  const events: (TickEvent & { at: number })[] = [];
  const scene = new SceneTime({
    clock,
    visibility,
    layers,
    onTick: (e) => events.push({ ...e, at: clock.wall }),
  });
  return { clock, visibility, events, scene };
}

describe('cadence by the finest active layer', () => {
  it('50-second slices tick every second', () => {
    const { clock, events, scene } = setup({ unit: 'slice50s' }, 250);
    clock.advance(10 * MIN);
    expect(events).toHaveLength(600);
    expect(events.every((e) => e.reason === 'tick')).toBe(true);
    expect(events.every((e) => e.at % SEC === 0)).toBe(true);
    expect(scene.cadence).toBe('second');
  });

  it.each([
    ['10-minute slices', { unit: 'slice10m' as const }],
    ['时辰', { unit: 'shichen' as const }],
    ['a time of day shown (the Western lab)', { unit: null, timeOfDay: true }],
  ])('%s tick on the minute', (_, layers) => {
    const { clock, events, scene } = setup(layers, 17 * SEC);
    clock.advance(10 * MIN);
    expect(events).toHaveLength(10);
    expect(events.every((e) => e.at % MIN === 0)).toBe(true);
    expect(events.map((e) => e.value)).toEqual(events.map((e) => e.at));
    expect(scene.cadence).toBe('minute');
  });

  it.each([
    ['a date alone', { unit: 'day' as const }],
    ['a decade', { unit: 'decade' as const }],
    ['nothing', {}],
  ])('%s does not tick and keeps no timer', (_, layers) => {
    const { clock, events, scene } = setup(layers, 17 * SEC);
    expect(clock.pending).toBe(0);
    clock.advance(60 * MIN);
    expect(events).toHaveLength(0);
    expect(scene.value).toBe(T0 + 17 * SEC);
    expect(scene.mode).toBe('live');
    expect(scene.ticking).toBe(false);
  });

  it('the scene opens at now, in live mode', () => {
    const { scene } = setup({ unit: 'shichen' }, 5 * SEC);
    expect(scene.value).toBe(T0 + 5 * SEC);
    expect(scene.mode).toBe('live');
    expect(scene.ticking).toBe(true);
  });
});

describe('scheduling is drift-free', () => {
  it('ticks land on the boundary however long the handler took', () => {
    const clock = new FakeClock(T0 + 250);
    const landed: number[] = [];
    const scene = new SceneTime({
      clock,
      visibility: manualVisibility(),
      layers: { unit: 'slice50s' },
      onTick: () => {
        landed.push(clock.wall);
        clock.suspend(300); // the handler (a scene build) took 300 ms
      },
    });
    clock.advance(30 * SEC);
    expect(landed.length).toBeGreaterThan(15);
    // The handler's delay moves the wall clock, never the boundaries: every tick is still on a whole second.
    expect(landed.every((at) => at % SEC === 0)).toBe(true);
    scene.destroy();
  });

  it('a tick a hair early waits for the rest and does not tick twice', () => {
    const { clock, events } = setup({ unit: 'shichen' });
    expect(clock.nextIn).toBe(MIN);
    clock.setWall(clock.wall - 3); // the wall clock reads 3 ms behind the timer's own scale
    clock.advance(MIN);
    expect(events).toHaveLength(0); // woke 3 ms early: no tick, re-armed
    expect(clock.nextIn).toBe(3);
    clock.advance(3);
    expect(events).toHaveLength(1);
    expect(events[0]?.reason).toBe('tick');
    expect(clock.nextIn).toBe(MIN);
  });

  it('the first tick is at the NEXT boundary, not a full period away', () => {
    const { clock, events } = setup({ unit: 'shichen' }, 59 * SEC + 500);
    clock.advance(499);
    expect(events).toHaveLength(0);
    clock.advance(1);
    expect(events).toHaveLength(1);
    expect(events[0]?.value).toBe(T0 + MIN);
  });
});

describe('grabbing a control, Follow now, Pause, Freeze', () => {
  it('grabbing any time control switches to manual at the current value and stops the clock', () => {
    const { clock, events, scene } = setup({ unit: 'shichen' });
    clock.advance(2 * MIN);
    expect(events).toHaveLength(2);
    const held = scene.value;
    scene.grab();
    expect(scene.mode).toBe('manual');
    expect(scene.value).toBe(held);
    expect(clock.pending).toBe(0);
    expect(scene.ticking).toBe(false);
    clock.advance(10 * MIN);
    expect(events).toHaveLength(2);
    expect(scene.value).toBe(held);
  });

  it('set() grabs and applies the value', () => {
    const { clock, events, scene } = setup({ unit: 'shichen' });
    scene.set(T0 - 86_400_000);
    expect(scene.mode).toBe('manual');
    expect(scene.value).toBe(T0 - 86_400_000);
    clock.advance(5 * MIN);
    expect(events).toHaveLength(0);
  });

  it('grab twice is harmless', () => {
    const { scene } = setup({ unit: 'shichen' });
    scene.grab();
    scene.grab();
    expect(scene.mode).toBe('manual');
  });

  it('Follow now jumps to the clock and goes live again', () => {
    const { clock, events, scene } = setup({ unit: 'shichen' });
    scene.set(T0 - 5 * MIN);
    clock.advance(7 * MIN + 20 * SEC);
    scene.followNow();
    expect(scene.mode).toBe('live');
    expect(scene.value).toBe(T0 + 7 * MIN + 20 * SEC);
    expect(events.at(-1)?.reason).toBe('follow');
    const before = events.length;
    clock.advance(40 * SEC);
    expect(events).toHaveLength(before + 1);
    expect(scene.value).toBe(T0 + 8 * MIN);
  });

  it('Pause holds the value and stops the ticks; Follow now resumes with a jump to now', () => {
    const { clock, events, scene } = setup({ unit: 'shichen' });
    clock.advance(3 * MIN);
    const held = scene.value;
    scene.pause();
    expect(scene.mode).toBe('paused');
    expect(clock.pending).toBe(0);
    clock.advance(10 * MIN);
    expect(events).toHaveLength(3);
    expect(scene.value).toBe(held);
    scene.followNow();
    expect(scene.value).toBe(T0 + 13 * MIN);
    expect(scene.mode).toBe('live');
  });

  it('Pause does nothing when the scene is manual', () => {
    const { scene } = setup({ unit: 'shichen' });
    scene.grab();
    scene.pause();
    expect(scene.mode).toBe('manual');
  });

  it('grabbing while paused makes it manual', () => {
    const { scene } = setup({ unit: 'shichen' });
    scene.pause();
    scene.grab();
    expect(scene.mode).toBe('manual');
  });

  it('Freeze this moment turns live into a manual scene at the instant and returns it', () => {
    const { clock, scene } = setup({ unit: 'shichen' }, 10 * SEC);
    clock.advance(30 * SEC);
    const at = scene.freeze();
    expect(at).toBe(T0 + 40 * SEC);
    expect(scene.mode).toBe('manual');
    expect(scene.value).toBe(at);
    clock.advance(5 * MIN);
    expect(scene.value).toBe(at);
  });

  it('a manual scene freezes at the value it has', () => {
    const { clock, scene } = setup({ unit: 'shichen' });
    scene.set(T0 - 1);
    clock.advance(MIN);
    expect(scene.freeze()).toBe(T0 - 1);
  });
});

describe('the layers shown change the cadence', () => {
  it('choosing 时辰 on a date-only live scene starts the clock', () => {
    const { clock, events, scene } = setup({ unit: 'day' }, 5 * SEC);
    expect(clock.pending).toBe(0);
    clock.advance(30 * SEC);
    scene.configure({ unit: 'shichen' });
    expect(events.at(-1)?.reason).toBe('configure');
    expect(scene.value).toBe(T0 + 35 * SEC);
    expect(scene.ticking).toBe(true);
    clock.advance(25 * SEC);
    expect(events.at(-1)?.reason).toBe('tick');
    expect(scene.cadence).toBe('minute');
  });

  it('switching the 50-second slice on and off moves between every second and the minute', () => {
    const { clock, events, scene } = setup({ unit: 'shichen' });
    scene.configure({ unit: 'slice50s' });
    const n = events.length;
    clock.advance(5 * SEC);
    expect(events.length - n).toBe(5);
    scene.configure({ unit: 'shichen' }); // the toggle went off and the selector fell back to 时辰
    const m = events.length;
    clock.advance(2 * MIN);
    expect(events.length - m).toBe(2);
  });

  it('going back to a date alone stops the timer', () => {
    const { clock, scene } = setup({ unit: 'shichen' });
    scene.configure({ unit: 'month' });
    expect(clock.pending).toBe(0);
    expect(scene.ticking).toBe(false);
  });

  it('a manual scene stays put when the layers change', () => {
    const { clock, events, scene } = setup({ unit: 'shichen' });
    scene.set(T0 - 99);
    scene.configure({ unit: 'slice50s' });
    expect(scene.value).toBe(T0 - 99);
    expect(clock.pending).toBe(0);
    clock.advance(MIN);
    expect(events).toHaveLength(0);
  });
});

describe('a hidden tab', () => {
  it('gives zero ticks, no catch-up replay, and one jump to now on return', () => {
    const { clock, events, visibility, scene } = setup({ unit: 'slice50s' }, 100);
    clock.advance(3 * SEC);
    expect(events).toHaveLength(3);
    visibility.set(true);
    expect(clock.pending).toBe(0);
    expect(scene.ticking).toBe(false);
    clock.advance(10 * MIN);
    expect(events).toHaveLength(3);
    visibility.set(false);
    expect(events).toHaveLength(4);
    expect(events.at(-1)).toMatchObject({ reason: 'return', value: T0 + 10 * MIN + 3 * SEC + 100 });
    // Then it follows the clock again from the next boundary.
    clock.advance(2 * SEC);
    expect(events).toHaveLength(6);
    expect(events.at(-1)?.reason).toBe('tick');
  });

  it('a hidden tab that was not live stays as it was on return', () => {
    const { clock, events, visibility, scene } = setup({ unit: 'shichen' });
    scene.set(T0 + 123);
    visibility.set(true);
    clock.advance(5 * MIN);
    visibility.set(false);
    expect(events).toHaveLength(0);
    expect(scene.value).toBe(T0 + 123);
  });

  it('a paused scene stays paused on return', () => {
    const { clock, visibility, scene } = setup({ unit: 'shichen' });
    scene.pause();
    visibility.set(true);
    clock.advance(MIN);
    visibility.set(false);
    expect(scene.mode).toBe('paused');
    expect(clock.pending).toBe(0);
  });

  it('a timer that was already due when the tab hid makes no tick', () => {
    const { clock, events, visibility } = setup({ unit: 'shichen' });
    clock.advance(MIN - 1);
    visibility.set(true);
    clock.advance(5);
    expect(events).toHaveLength(0);
  });

  it('a date-only scene also jumps to now on return', () => {
    const { clock, events, visibility, scene } = setup({ unit: 'day' });
    visibility.set(true);
    clock.advance(24 * 60 * MIN);
    visibility.set(false);
    expect(events).toHaveLength(1);
    expect(scene.value).toBe(T0 + 24 * 60 * MIN);
    expect(clock.pending).toBe(0);
  });
});

describe('the clock changes under the scene', () => {
  it('a clock set BACKWARD gives one resync to the new time and follows it from there', () => {
    const { clock, events } = setup({ unit: 'shichen' }, 20 * SEC);
    clock.advance(40 * SEC); // the minute tick
    expect(events).toHaveLength(1);
    clock.setWall(clock.wall - 60 * MIN + 13 * SEC); // set back an hour (and a few seconds)
    const back = clock.wall;
    clock.advance(MIN); // the next timer fires on the old scale
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({ reason: 'resync' });
    expect(events[1]?.value).toBeLessThan(events[0]?.value ?? 0);
    expect(events[1]?.value).toBe(back + MIN);
    // Back on the minute boundaries of the new clock.
    clock.advance(MIN);
    expect(events[2]?.reason).toBe('tick');
    expect((events[2]?.value ?? 1) % MIN).toBe(0);
  });

  it('a clock set FORWARD gives one resync, not a replay', () => {
    const { clock, events } = setup({ unit: 'slice50s' });
    clock.advance(2 * SEC);
    clock.setWall(clock.wall + 3 * 60 * MIN);
    clock.advance(SEC);
    expect(events).toHaveLength(3);
    expect(events[2]?.reason).toBe('resync');
  });

  it('a long sleep gives one resync (the timers did not run while asleep)', () => {
    const { clock, events, scene } = setup({ unit: 'shichen' }, 30 * SEC);
    clock.advance(10 * SEC);
    clock.suspend(8 * 60 * MIN);
    clock.advance(50 * SEC);
    expect(events).toHaveLength(1);
    expect(events[0]?.reason).toBe('resync');
    expect(scene.value).toBe(T0 + MIN + 8 * 60 * MIN);
    clock.advance(MIN);
    expect(events).toHaveLength(2);
    expect(events[1]?.reason).toBe('tick');
  });

  it('a daylight-saving change in the display does not touch the instant', () => {
    // Instants are UTC: only a lab\'s formatter sees an offset change, the controller never does.
    const { clock, events } = setup({ unit: 'shichen' });
    clock.advance(30 * 60 * MIN);
    expect(events).toHaveLength(30 * 60);
    expect(events.every((e) => e.reason === 'tick' && e.value % MIN === 0)).toBe(true);
  });
});

describe('teardown and options', () => {
  it('destroy cancels the timer and the listener', () => {
    const { clock, events, visibility, scene } = setup({ unit: 'shichen' });
    scene.destroy();
    expect(clock.pending).toBe(0);
    visibility.set(true);
    visibility.set(false);
    clock.advance(5 * MIN);
    expect(events).toHaveLength(0);
  });

  it('can start manual at a given instant (a shared link, a lesson)', () => {
    const clock = new FakeClock(T0);
    const scene = new SceneTime({
      clock,
      visibility: manualVisibility(),
      layers: { unit: 'shichen' },
      mode: 'manual',
      value: T0 - 1234,
    });
    expect(scene.mode).toBe('manual');
    expect(scene.value).toBe(T0 - 1234);
    expect(clock.pending).toBe(0);
  });

  it('reads the clock only through the injected service', () => {
    const { clock } = setup({ unit: 'shichen' });
    const before = clock.calls.now;
    clock.advance(5 * MIN);
    // One reading per arm and one per tick: nothing polls.
    expect(clock.calls.now - before).toBe(10);
  });
});
