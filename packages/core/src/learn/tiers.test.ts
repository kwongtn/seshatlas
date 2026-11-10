import { describe, expect, it } from 'vitest';
import {
  bodyStepDays,
  FAST_BODIES,
  gridCount,
  houseStepMinutes,
  LATITUDE_FROM_DEG,
  LATITUDE_STEP_DEG,
  LATITUDE_TO_DEG,
  LEARN_LIMITS,
} from './tiers.js';

describe('step tiers (ADR-0089)', () => {
  it('the Moon, nodes and Lilith move every 6 hours up to 31 days and every 12 hours beyond, the rest daily', () => {
    expect([...FAST_BODIES].sort()).toEqual([
      'mean_lilith',
      'mean_node',
      'moon',
      'true_lilith',
      'true_node',
    ]);
    expect(bodyStepDays('moon', 1)).toBe(0.25);
    expect(bodyStepDays('true_lilith', 31)).toBe(0.25);
    expect(bodyStepDays('true_lilith', 31.5)).toBe(0.5);
    expect(bodyStepDays('moon', 366)).toBe(0.5);
    for (const b of ['sun', 'mercury', 'pluto', 'chiron', 'vesta'] as const)
      expect(bodyStepDays(b, 366)).toBe(1);
  });

  it('the houses step follows the latitude band, in both hemispheres', () => {
    expect([0, 51.5, 60, -60].map(houseStepMinutes)).toEqual([4, 4, 4, 4]);
    expect([60.01, 64.1, 66, -66].map(houseStepMinutes)).toEqual([2, 2, 2, 2]);
    expect([66.01, 67, 85, -90].map(houseStepMinutes)).toEqual([1, 1, 1, 1]);
  });

  it('a grid covers both ends of the window', () => {
    expect(gridCount(1, 0.25)).toBe(5);
    expect(gridCount(1.01, 0.25)).toBe(6);
    expect(gridCount(0, 1)).toBe(2);
    expect(gridCount(26 / 24, 1 / 360)).toBe(26 * 60 * 0.25 + 1);
  });

  it('the caps are the measured ones', () => {
    expect(LEARN_LIMITS).toMatchObject({
      swiss_calls: 6000,
      numbers: 60_000,
      slice_calls: 500,
      house_hours: 36,
      instants: 64,
    });
    expect((LATITUDE_TO_DEG - LATITUDE_FROM_DEG) / LATITUDE_STEP_DEG + 1).toBe(241);
  });
});
