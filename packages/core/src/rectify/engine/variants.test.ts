import { describe, expect, it } from 'vitest';
import { CaseSettings } from '../types.js';
import { settingsOf } from './e2a.fixtures.js';
import { RectifyRangeError } from './limits.js';
import { variantKey, variantsOf } from './variants.js';

const place = (id: string) => ({ id, lat: 1, lon: 100, tz: 'Asia/Kuala_Lumpur' });
const school = (id: string) => ({
  id,
  late_zi_next_day: true,
  true_solar_time: false,
  year_divide: 'lichun' as const,
});

describe('variantsOf', () => {
  it('multiplies civil x school x gender x place, sorted by key', () => {
    const s = settingsOf({
      places: [place('p2'), place('p1')],
      gender: 'unknown',
      civil: [
        { id: 'tz', kind: 'tz_rule' },
        { id: 'man', kind: 'manual_offset', minutes: 480 },
      ],
      schools: [school('late'), school('common')],
    });
    const vs = variantsOf(s);
    expect(vs).toHaveLength(2 * 2 * 2 * 2);
    const keys = vs.map(variantKey);
    expect(keys).toEqual([...keys].sort());
    expect(new Set(keys).size).toBe(16);
    expect(keys[0]).toBe('man|common|female|p1');
    expect(vs.filter((v) => v.gender === 'female')).toHaveLength(8);
  });

  it('a known gender is one gender', () => {
    expect(new Set(variantsOf(settingsOf({ gender: 'male' })).map((v) => v.gender))).toEqual(
      new Set(['male']),
    );
  });

  it('does not depend on the input order', () => {
    const a = variantsOf(settingsOf({ places: [place('p1'), place('p2')], gender: 'unknown' }));
    const b = variantsOf(settingsOf({ places: [place('p2'), place('p1')], gender: 'unknown' }));
    expect(a).toEqual(b);
  });

  it('a case without a place has place null and no lmt variant', () => {
    const s = CaseSettings.parse({
      civil: [
        { id: 'tz', kind: 'tz_rule' },
        { id: 'lmt', kind: 'lmt' },
      ],
    });
    const vs = variantsOf(s);
    expect(vs.map(variantKey)).toEqual(['tz|common|female|-', 'tz|common|male|-']);
    expect(vs.every((v) => v.place === null)).toBe(true);
    // Nothing left when every civil rule needs a place.
    expect(variantsOf(CaseSettings.parse({ civil: [{ id: 'lmt', kind: 'lmt' }] }))).toEqual([]);
  });

  it('keeps lmt where there is a place', () => {
    const s = settingsOf({ civil: [{ id: 'lmt', kind: 'lmt' }] });
    expect(variantsOf(s).map((v) => v.civil)).toEqual(['lmt']);
  });

  it('refuses more than max_variants with a coded RangeError, and allows exactly max_variants', () => {
    const civil = [
      { id: 'a', kind: 'tz_rule' as const },
      { id: 'b', kind: 'manual_offset' as const, minutes: 60 },
      { id: 'c', kind: 'manual_offset' as const, minutes: 120 },
      { id: 'd', kind: 'manual_offset' as const, minutes: 180 },
    ];
    const schools = ['s1', 's2', 's3', 's4', 's5', 's6'].map(school);
    const ok = settingsOf({
      civil,
      schools,
      gender: 'unknown',
      places: [place('p1'), place('p2')],
    });
    expect(variantsOf(ok)).toHaveLength(96);
    const tooMany = settingsOf({ ...ok, places: [place('p1'), place('p2'), place('p3')] });
    expect(() => variantsOf(tooMany)).toThrow(RangeError);
    try {
      variantsOf(tooMany);
    } catch (e) {
      expect(e).toBeInstanceOf(RectifyRangeError);
      expect((e as RectifyRangeError).code).toBe('VARIANTS_TOO_MANY');
    }
  });

  it('variantKey writes a missing place as a dash', () => {
    expect(variantKey({ civil: 'tz', school: 'common', gender: 'male', place: null })).toBe(
      'tz|common|male|-',
    );
  });
});
