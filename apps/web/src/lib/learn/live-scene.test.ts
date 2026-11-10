// The pieces together, on a fake clock: an hour of live ticks gives at most one announcement a minute and none for a slice or a
// minute, the URL is written once, and Freeze writes the instant (plan 5.5, 12).
import { describe, expect, it, vi } from 'vitest';
import { Announcer } from './announcer.svelte.js';
import { FakeClock } from './fake-clock.js';
import type { Unit } from './granularity.js';
import {
  createFragmentWriter,
  decodeScene,
  freezeScene,
  type SceneState,
} from './scene-fragment.js';
import { SceneTime } from './scene-time.svelte.js';
import { manualVisibility } from './visibility.js';

const T0 = 1_800_000_000_000;
const HOUR = 3_600_000;

function lab(
  layers: { unit?: Unit | null; timeOfDay?: boolean },
  changed: (v: number) => Unit | 'minute',
) {
  const clock = new FakeClock(T0 + 12_345);
  const announcer = new Announcer(clock);
  const write = vi.fn();
  const writer = createFragmentWriter(write);
  const state: SceneState = {
    lab: 'ziwei',
    time: { kind: 'live' },
    ...(layers.unit ? { unit: layers.unit } : {}),
  };
  const scene = new SceneTime({
    clock,
    visibility: manualVisibility(),
    layers,
    onTick: (e) => {
      announcer.live(changed(e.value), `at ${e.value}`);
      writer.update(state); // the lab re-encodes on every tick; the writer decides
    },
  });
  writer.update(state);
  return { clock, announcer, write, scene, state, writer };
}

describe('an hour of live ticks', () => {
  it('at most one announcement a minute even if every tick claimed a 时辰 change', () => {
    const { clock, announcer } = lab({ unit: 'slice50s' }, () => 'shichen');
    clock.advance(HOUR);
    expect(announcer.spoken.live).toBeLessThanOrEqual(60);
    expect(announcer.spoken.live).toBe(60);
  });

  it('no announcement for a slice or a minute, at any cadence', () => {
    for (const [layers, changed] of [
      [{ unit: 'slice50s' as const }, 'slice50s' as const],
      [{ unit: 'slice10m' as const }, 'slice10m' as const],
      [{ unit: null, timeOfDay: true }, 'minute' as const],
    ] as const) {
      const { clock, announcer } = lab(layers, () => changed);
      clock.advance(HOUR);
      expect(announcer.spoken, changed).toEqual({ settle: 0, live: 0, read: 0 });
      expect(announcer.message).toBe('');
    }
  });

  it('a 时辰 change every two hours is announced when it happens', () => {
    const { clock, announcer } = lab({ unit: 'shichen' }, (v) =>
      (v - T0) % (2 * HOUR) === 0 ? 'shichen' : 'minute',
    );
    clock.advance(6 * HOUR);
    expect(announcer.spoken.live).toBe(3);
  });

  it('the URL is written once, however long it ticks', () => {
    const { clock, write } = lab({ unit: 'slice50s' }, () => 'minute');
    clock.advance(HOUR);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]?.[0]).toContain('live=1');
    expect(write.mock.calls[0]?.[0]).not.toContain('&at=');
  });

  it('Freeze this moment writes the instant and the link then opens at that moment', () => {
    const { clock, write, scene, state, writer } = lab({ unit: 'shichen' }, () => 'minute');
    clock.advance(10 * 60_000);
    const at = scene.freeze();
    writer.update(freezeScene(state, at));
    expect(write).toHaveBeenCalledTimes(2);
    const hash = write.mock.calls[1]?.[0] as string;
    expect(hash).toContain(`&at=${at}`);
    expect(hash).not.toContain('live');
    expect(decodeScene(hash)?.time).toEqual({ kind: 'fixed', at });
    clock.advance(HOUR);
    expect(write).toHaveBeenCalledTimes(2); // manual: no ticks, no writes
  });
});
