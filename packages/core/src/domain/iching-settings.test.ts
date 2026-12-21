import { describe, expect, it } from 'vitest';
import { DEFAULT_ICHING, IChingSettings } from './iching-settings.js';
import { SettingsInput } from './settings.js';

describe('the iching settings group', () => {
  it('defaults to the traditional way, so an absent or empty group changes nothing', () => {
    expect(DEFAULT_ICHING).toEqual({
      hexagram_order: 'king-wen',
      hexagram_sequence: ['primary', 'relating', 'nuclear'],
      hexagram_flow: 'column',
      changing_mark: 'traditional',
      changing_lines: 'usual',
      entry_from: 'bottom',
    });
    expect(IChingSettings.parse({})).toEqual(DEFAULT_ICHING);
  });

  it('places each of the three hexagrams exactly once', () => {
    expect(
      IChingSettings.safeParse({ hexagram_sequence: ['nuclear', 'primary', 'relating'] }).success,
    ).toBe(true);
    expect(
      IChingSettings.safeParse({ hexagram_sequence: ['primary', 'primary', 'relating'] }).success,
    ).toBe(false);
    expect(IChingSettings.safeParse({ hexagram_sequence: ['primary', 'relating'] }).success).toBe(
      false,
    );
  });

  it('refuses a value it does not know and a key it does not have', () => {
    expect(IChingSettings.safeParse({ hexagram_order: 'jing-fang' }).success).toBe(false);
    expect(IChingSettings.safeParse({ changing_lines: 'all' }).success).toBe(false);
    expect(IChingSettings.safeParse({ mark: 'dot' }).success).toBe(false);
  });

  it('is an optional group of the settings document, so older documents are valid', () => {
    expect(SettingsInput.shape.iching.safeParse(undefined).success).toBe(true);
    expect(SettingsInput.shape.iching.parse({ entry_from: 'top' })?.entry_from).toBe('top');
  });
});
