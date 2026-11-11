import { describe, expect, it } from 'vitest';
import { DeriveInput, RECTIFY_ENGINE_VERSION, RECTIFY_LIMITS, RUNNER_PROVIDES } from '../types.js';
import { inputOf, settingsOf } from './e2a.fixtures.js';
import { limitsOf } from './limits.js';

describe('buildDeriveInput', () => {
  it('builds an input the schema accepts and a structured clone keeps', () => {
    for (const runner of ['browser-worker', 'server'] as const) {
      const i = inputOf({ runner });
      expect(DeriveInput.safeParse(i).success).toBe(true);
      expect(structuredClone(i)).toEqual(i);
      expect(JSON.parse(JSON.stringify(i))).toEqual(i);
    }
  });

  it('takes the engine version, the sorted capabilities of the runner and the limits of the settings', () => {
    const i = inputOf({ runner: 'browser-worker', settings: settingsOf({ max_charts: 7 }) });
    expect(i.engine_version).toBe(RECTIFY_ENGINE_VERSION);
    expect(i.capabilities).toEqual([...RUNNER_PROVIDES['browser-worker']].sort());
    expect(inputOf({ runner: 'server' }).capabilities).toContain('ephemeris.swiss');
    expect(i.limits).toEqual({
      max_charts: 7,
      max_listed_windows: RECTIFY_LIMITS.max_listed_windows,
      next_questions: 5,
    });
    expect(limitsOf(settingsOf())).toEqual({ ...limitsOf(settingsOf()), max_charts: 240 });
  });

  it('keeps windows and technique ids off the input unless given', () => {
    expect('windows' in inputOf()).toBe(false);
    expect('technique_ids' in inputOf()).toBe(false);
    expect(inputOf({ stage: 'soft', technique_ids: ['transit'] }).technique_ids).toEqual([
      'transit',
    ]);
  });

  it('does not change the RUNNER_PROVIDES table when it sorts', () => {
    const before = [...RUNNER_PROVIDES.server];
    inputOf({ runner: 'server' });
    expect([...RUNNER_PROVIDES.server]).toEqual(before);
  });
});
