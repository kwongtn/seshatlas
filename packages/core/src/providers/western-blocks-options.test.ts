// The options of the extra Western blocks (SPEC §12.4 and §12.8, MM.4b): off unless the person sets them, a key that is not set is not
// passed on, the cache key changes with each option and with the table of a block only while the block is on, and the settings group
// takes the new keys with `null` clearing one like every key of the group. The byte-identity proof itself is western-blocks-off.test.ts.
import { afterEach, describe, expect, it } from 'vitest';
import {
  ChartSettings,
  ChartSettingsInput,
  DEFAULT_CHART_SETTINGS,
  explicitChartKeys,
  resolveChartSettings,
} from '../domain/settings.js';
import { setEphemerisBackend } from './ephemeris.js';
import { westernAstrologyProvider } from './registry.js';
import type { ProviderOptions } from './types.js';
import { resolveWesternOptions, westernFacts } from './western.js';
import { bodiesPack, chartInput, scripted } from './western-blocks-test-util.js';

afterEach(() => setEphemerisBackend(null));

const input = chartInput();
const key = (o: ProviderOptions) => westernAstrologyProvider.cacheKey(input, o);
const OLD_KEYS = [
  'house_system',
  'zodiac',
  'ayanamsa',
  'node',
  'lilith',
  'extra_bodies',
  'orb_preset',
  'minor_aspects',
];

describe('a key the person has not set is not passed through', () => {
  it('the resolved options of a chart with no block option are the old eight keys, whatever else the options say', () => {
    for (const o of [
      {},
      { lots: false, patterns: false, parallels: false },
      { lot_set: 'ptolemy-lilly', sect_rule: 'sun-horizon' },
    ])
      expect(Object.keys(resolveWesternOptions(o)), JSON.stringify(o)).toEqual(OLD_KEYS);
    expect(Object.keys(resolveWesternOptions({ withhold_place: true }))).toEqual([
      ...OLD_KEYS,
      'withhold_place',
    ]);
  });
  it("a block that is on adds its key (and the lot set and sect rule with the pack's defaults applied), in a fixed order", () => {
    expect(resolveWesternOptions({ lots: true, patterns: true, parallels: true })).toMatchObject({
      lots: true,
      lot_set: 'reversed',
      sect_rule: 'sun-house',
      patterns: true,
      parallels: true,
    });
    expect(
      Object.keys(resolveWesternOptions({ parallels: true, patterns: true, lots: true })).slice(
        OLD_KEYS.length,
      ),
    ).toEqual(['lots', 'lot_set', 'sect_rule', 'patterns', 'parallels']);
  });
  it('the payload is byte-identical with the options absent, false, or with lot_set and sect_rule set while lots is off', () => {
    setEphemerisBackend(scripted({ lon: { sun: 10, moon: 20 } }));
    const base = { chart_data: bodiesPack(['sun', 'moon']) };
    const plain = JSON.stringify(westernFacts(input, base));
    for (const o of [
      { lots: false },
      { patterns: false, parallels: false },
      { lot_set: 'ptolemy-lilly', sect_rule: 'sun-horizon' },
    ])
      expect(JSON.stringify(westernFacts(input, { ...base, ...o })), JSON.stringify(o)).toBe(plain);
  });
});

describe('the cache key', () => {
  const K0 = key({});
  it('does not change while every block is off, however the off options are written', () => {
    for (const o of [
      { lots: false },
      { patterns: false },
      { parallels: false },
      { lot_set: 'ptolemy-lilly' },
      { sect_rule: 'sun-horizon' },
      { lots: false, lot_set: 'ptolemy-lilly', sect_rule: 'sun-horizon' },
    ])
      expect(key(o), JSON.stringify(o)).toBe(K0);
    expect(K0).not.toContain('lot_set');
    expect(K0).not.toContain('lots');
  });
  it('changes with each block that is on, and with the lot set and the sect rule while lots is on', () => {
    const keys = [
      key({ lots: true }),
      key({ patterns: true }),
      key({ parallels: true }),
      key({ lots: true, lot_set: 'ptolemy-lilly' }),
      key({ lots: true, sect_rule: 'sun-horizon' }),
      key({ lots: true, patterns: true, parallels: true }),
    ];
    expect(new Set([K0, ...keys]).size).toBe(keys.length + 1);
    expect(key({ lots: true, lot_set: 'reversed', sect_rule: 'sun-house' })).toBe(
      key({ lots: true }),
    ); // the defaults written out
  });
  it('holds the table of a block only while the block is on, and a pack that changes one table moves only the keys that read it', () => {
    const pack = (over: Record<string, unknown>) => ({
      ...bodiesPack(['sun', 'moon', 'asc']),
      ...over,
    });
    const lots = (orb: number) => ({
      './lots.yaml': {
        lots: [
          {
            id: 'x',
            names: { en: 'X' },
            plus: 'asc',
            add: 'moon',
            subtract: 'sun',
            reverse_at_night: orb > 1,
          },
        ],
        lot_sets: [{ id: 's', default: true, names: { en: 'S' }, lots: ['x'] }],
      },
    });
    const parallels = (orb: number) => ({
      './patterns.yaml': {
        parallels: {
          orb,
          bodies: ['sun', 'moon'],
          out_of_bounds: { boundary: 'mean-obliquity', exclude: [] },
        },
      },
    });
    const k = (data: Record<string, unknown>, o: ProviderOptions) =>
      key({ chart_data: data, chart_pack: 'mine@1.0.0', ...o });
    const a = pack({ ...lots(1), ...parallels(1) });
    const b = pack({ ...lots(2), ...parallels(2) });
    expect(k(a, {})).toBe(k(b, {})); // blocks off: the extra tables are not in the key
    expect(k(a, { patterns: true })).toBe(k(b, { patterns: true })); // parallels.yaml's parallels table is not read by patterns
    expect(k(a, { lots: true })).not.toBe(k(b, { lots: true }));
    expect(k(a, { parallels: true })).not.toBe(k(b, { parallels: true }));
    expect(k(a, { lots: true })).toBe(k(pack({ ...lots(1), ...parallels(2) }), { lots: true })); // the lots key does not read parallels
  });
  it('is a key, not a throw, for an option the compute will refuse', () => {
    expect(() => key({ lots: true, lot_set: 'nope' })).not.toThrow();
    expect(key({ lots: true, lot_set: 'nope' })).not.toBe(K0);
  });
});

describe('the settings group (`charts.western`)', () => {
  it('takes the seven keys, optional, and null clears one like every key of the group', () => {
    const r = ChartSettingsInput.parse({
      western: {
        lots: true,
        lot_set: 'ptolemy-lilly',
        sect_rule: 'sun-horizon',
        patterns: false,
        parallels: null,
      },
    });
    expect(r.western).toEqual({
      lots: true,
      lot_set: 'ptolemy-lilly',
      sect_rule: 'sun-horizon',
      patterns: false,
      parallels: null,
    });
    expect(
      ChartSettingsInput.parse({ western: { lots: null, lot_set: null, sect_rule: null } }).western,
    ).toEqual({ lots: null, lot_set: null, sect_rule: null });
    expect(ChartSettingsInput.safeParse({ western: { lot_set: 'Bad Id' } }).success).toBe(false);
    expect(ChartSettingsInput.safeParse({ western: { lots: 'yes' } }).success).toBe(false);
    // The fixed-star block (MM.4b fixed stars) adds two keys of the same kind: a boolean and a pack-choice id.
    expect(
      ChartSettingsInput.parse({ western: { fixed_stars: true, star_set: 'behenian' } }).western,
    ).toEqual({ fixed_stars: true, star_set: 'behenian' });
    expect(
      ChartSettingsInput.parse({ western: { fixed_stars: null, star_set: null } }).western,
    ).toEqual({ fixed_stars: null, star_set: null });
    for (const bad of [
      { fixed_stars: 'yes' },
      { fixed_stars: 1 },
      { star_set: 'Bad Id' },
      { star_set: '' },
      { star_set: 7 },
    ])
      expect(ChartSettingsInput.safeParse({ western: bad }).success, JSON.stringify(bad)).toBe(
        false,
      );
    expect(ChartSettingsInput.safeParse({ western: { fixed_star: true } }).success).toBe(false); // the group is strict
  });
  it('has no default: the resolved settings and the defaults object carry none of the new keys until the person sets one', () => {
    expect(Object.keys(DEFAULT_CHART_SETTINGS.western)).toEqual([...OLD_KEYS, 'orbs']);
    expect(resolveChartSettings(undefined)).toEqual(DEFAULT_CHART_SETTINGS);
    expect(resolveChartSettings({ western: { lots: null, patterns: null } }).western).toEqual(
      DEFAULT_CHART_SETTINGS.western,
    );
    const set = resolveChartSettings({ western: { lots: true, lot_set: 'reversed' } });
    expect(set.western).toMatchObject({ lots: true, lot_set: 'reversed' });
    expect(set.western).not.toHaveProperty('patterns');
    expect(set.western).not.toHaveProperty('fixed_stars');
    expect(set.western).not.toHaveProperty('star_set');
    const stars = resolveChartSettings({ western: { fixed_stars: true, star_set: 'royal' } });
    expect(stars.western).toMatchObject({ fixed_stars: true, star_set: 'royal' });
    expect(
      resolveChartSettings({ western: { fixed_stars: null, star_set: null } }).western,
    ).toEqual(DEFAULT_CHART_SETTINGS.western);
    expect(ChartSettings.safeParse(stars).success).toBe(true);
    expect(ChartSettings.safeParse(set).success).toBe(true);
    expect(ChartSettings.safeParse(DEFAULT_CHART_SETTINGS).success).toBe(true);
  });
  it('counts as explicit only what the person set, so only that is passed to the provider', () => {
    expect(
      explicitChartKeys({
        western: { lots: true, patterns: false, parallels: null, lot_set: null },
      }),
    ).toEqual(['western.lots', 'western.patterns']);
    expect(explicitChartKeys({ western: { house_system: 'koch' } })).toEqual([
      'western.house_system',
    ]);
    expect(
      explicitChartKeys({
        western: { parallels: false, fixed_stars: true, star_set: 'behenian', lot_set: null },
      }),
    ).toEqual(['western.parallels', 'western.fixed_stars', 'western.star_set']); // what the person set, null left out
    expect(explicitChartKeys({ western: { fixed_stars: null, star_set: null } })).toEqual([]);
  });
});
