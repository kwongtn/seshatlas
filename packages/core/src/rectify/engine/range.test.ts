import { describe, expect, it } from 'vitest';
import { intIn, mulberry32 } from '../testing/prng.js';
import { CaseSettings, GOLDEN_SEED } from '../types.js';
import { answered, inert, settingsOf } from './e2a.fixtures.js';
import { RectifyRangeError } from './limits.js';
import { effectiveRange } from './range.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const range = (from: string, to: string) => ({ from, to, entered_as: 'solar' as const });
const withRange = (from: string, to: string) => settingsOf({ range: range(from, to) });
const noRange = CaseSettings.parse({});

describe('effectiveRange', () => {
  it('is null with no range and no date answer', () => {
    expect(effectiveRange(noRange, {})).toBeNull();
    expect(effectiveRange(noRange, { hour: answered({ kind: 'branches', branches: [3] }) })).toBe(
      null,
    );
  });

  it('is the case range, widened to cover every zone', () => {
    expect(effectiveRange(withRange('1982-01-01', '1982-01-31'), {})).toEqual({
      start: utc('1982-01-01') - 14 * HOUR,
      end: utc('1982-02-01') + 12 * HOUR,
    });
  });

  it('every instant of the civil days in any zone from -12 h to +14 h is inside it (seeded)', () => {
    const next = mulberry32(GOLDEN_SEED);
    for (let i = 0; i < 300; i++) {
      const first = utc('1900-01-01') + intIn(next, 0, 47_000) * DAY;
      const days = intIn(next, 1, 40);
      const r = effectiveRange(
        withRange(
          new Date(first).toISOString().slice(0, 10),
          new Date(first + (days - 1) * DAY).toISOString().slice(0, 10),
        ),
        {},
      );
      if (!r) throw new Error('expected a range');
      const offset = intIn(next, -12 * 60, 14 * 60) * 60_000;
      // Local midnight of the first day and the last second of the last day, in that zone.
      expect(first - offset).toBeGreaterThanOrEqual(r.start);
      expect(first + days * DAY - 1 - offset).toBeLessThan(r.end);
    }
  });

  it('a certain date answer bounds a case with no range, and narrows one that has it', () => {
    const y = answered(
      { kind: 'year_range', from_year: 1985, to_year: 1986 },
      { confidence: 'certain' },
    );
    expect(effectiveRange(noRange, { when: y })).toEqual({
      start: utc('1985-01-01') - 14 * HOUR,
      end: utc('1987-01-01') + 12 * HOUR,
    });
    expect(effectiveRange(withRange('1980-01-01', '1985-06-30'), { when: y })).toEqual({
      start: utc('1985-01-01') - 14 * HOUR,
      end: utc('1985-07-01') + 12 * HOUR,
    });
    const d = answered({ kind: 'date_range', from: '1985-03-01', to: '1985-03-31' });
    expect(effectiveRange(noRange, { when: y, other: d })).toEqual({
      start: utc('1985-03-01') - 14 * HOUR,
      end: utc('1985-04-01') + 12 * HOUR,
    });
  });

  it('age now: older than the age by a day is out, a birthday today is in', () => {
    // Aged 40 on 2026-11-12: born 1985-11-13 .. 1986-11-12.
    const r = effectiveRange(noRange, {
      age: answered({ kind: 'age_now', years: 40, as_of: '2026-11-12' }),
    });
    expect(r).toEqual({
      start: utc('1985-11-13') - 14 * HOUR,
      end: utc('1986-11-13') + 12 * HOUR,
    });
  });

  it('age now on 29 February does not skip a day', () => {
    const r = effectiveRange(noRange, {
      age: answered({ kind: 'age_now', years: 1, as_of: '2024-02-29' }),
    });
    expect(r).toEqual({
      start: utc('2022-03-01') - 14 * HOUR,
      end: utc('2023-03-01') + 12 * HOUR,
    });
  });

  it('ignored, inert, think_so and guess answers do not bound the range', () => {
    const y = { kind: 'year_range' as const, from_year: 1985, to_year: 1985 };
    const base = withRange('1980-01-01', '1989-12-31');
    const whole = effectiveRange(base, {});
    expect(effectiveRange(base, { when: answered(y, { confidence: 'think_so' }) })).toEqual(whole);
    expect(effectiveRange(base, { when: answered(y, { confidence: 'guess' }) })).toEqual(whole);
    for (const s of ['skipped', 'unknown', 'declined', 'cleared'] as const)
      expect(effectiveRange(base, { when: inert(s) })).toEqual(whole);
    const ignoring = settingsOf({ ...base, ignored_answers: ['when'] });
    expect(effectiveRange(ignoring, { when: answered(y) })).toEqual(whole);
    expect(effectiveRange(base, { when: answered(y) })).not.toEqual(whole);
  });

  it('answers that contradict each other give a zero-width interval, not null and not a throw', () => {
    const r = effectiveRange(withRange('1980-01-01', '1981-12-31'), {
      when: answered({ kind: 'year_range', from_year: 1990, to_year: 1991 }),
    });
    expect(r).not.toBeNull();
    expect(r?.end).toBe(r?.start);
  });

  it('refuses a range outside the measured span, and accepts the whole span', () => {
    const code = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return e instanceof RectifyRangeError && e instanceof RangeError ? e.code : 'other';
      }
      return null;
    };
    expect(code(() => effectiveRange(withRange('1900-01-01', '2030-12-31'), {}))).toBeNull();
    expect(code(() => effectiveRange(withRange('1899-12-31', '1950-01-01'), {}))).toBe(
      'RANGE_OUT_OF_SPAN',
    );
    expect(code(() => effectiveRange(withRange('2000-01-01', '2031-01-01'), {}))).toBe(
      'RANGE_OUT_OF_SPAN',
    );
    // A narrowing answer can bring a wide case range back inside the span.
    const narrowed = effectiveRange(withRange('1800-01-01', '2100-12-31'), {
      when: answered({ kind: 'year_range', from_year: 1985, to_year: 1985 }),
    });
    expect(narrowed?.start).toBe(utc('1985-01-01') - 14 * HOUR);
    // An answer outside the span is refused too.
    expect(
      code(() =>
        effectiveRange(noRange, {
          when: answered({ kind: 'year_range', from_year: 1850, to_year: 1860 }),
        }),
      ),
    ).toBe('RANGE_OUT_OF_SPAN');
  });
});
