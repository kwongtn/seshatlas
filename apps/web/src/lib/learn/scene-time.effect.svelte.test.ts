// A lab drives the controller from `$effect`s (its layers follow its selector, a control grabs it). The controller reads the value
// it writes, so its methods must not make the calling effect depend on it: found by the real-browser harness as
// `effect_update_depth_exceeded`.
import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { FakeClock } from './fake-clock.js';
import type { Unit } from './granularity.js';
import { SceneTime } from './scene-time.svelte.js';
import { manualVisibility } from './visibility.js';

describe('SceneTime inside effects', () => {
  it('configure() from an effect runs once per change and does not loop', () => {
    const clock = new FakeClock(1_800_000_000_000);
    const scene = new SceneTime({ clock, visibility: manualVisibility(), layers: { unit: 'day' } });
    let unit = $state<Unit>('day');
    let runs = 0;
    const stop = $effect.root(() => {
      $effect(() => {
        runs++;
        scene.configure({ unit });
      });
    });
    flushSync();
    expect(runs).toBe(1);
    unit = 'shichen';
    flushSync();
    expect(runs).toBe(2);
    expect(scene.cadence).toBe('minute');
    expect(scene.ticking).toBe(true);
    clock.advance(120_000);
    flushSync();
    expect(runs).toBe(2); // a tick moves the value; the effect does not depend on it
    stop();
    scene.destroy();
  });

  it('grab(), pause(), followNow(), freeze() and set() from an effect do not loop either', () => {
    const clock = new FakeClock(1_800_000_000_000);
    const scene = new SceneTime({
      clock,
      visibility: manualVisibility(),
      layers: { unit: 'shichen' },
    });
    let step = $state(0);
    let runs = 0;
    const stop = $effect.root(() => {
      $effect(() => {
        runs++;
        if (step === 1) scene.grab();
        if (step === 2) scene.followNow();
        if (step === 3) scene.pause();
        if (step === 4) scene.freeze();
        if (step === 5) scene.set(1_800_000_000_000 - 5);
      });
    });
    for (step = 1; step <= 5; step++) flushSync();
    expect(runs).toBe(5); // one run per step, none extra
    stop();
    scene.destroy();
  });
});
