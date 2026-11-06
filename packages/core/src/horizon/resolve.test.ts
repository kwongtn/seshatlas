import { describe, expect, it } from 'vitest';
import { type Horizon, HorizonInput } from '../domain/prediction.js';
import {
  DEFAULT_CHECK_IN_DAYS,
  defaultCheckInAt,
  type HorizonAnchor,
  parseRelativeHorizon,
  resolveHorizon,
} from './index.js';

const KL = 'Asia/Kuala_Lumpur';
const NY = 'America/New_York';
const LONDON = 'Europe/London';
const A: HorizonAnchor = { occurred_at: '2026-11-04T10:00:00+08:00', tz: KL };

const resolved = (h: Parameters<typeof resolveHorizon>[0], anchor = A): Horizon => {
  const r = resolveHorizon(h, anchor);
  expect(HorizonInput.safeParse(r).success).toBe(true);
  return r;
};

describe('resolveHorizon', () => {
  it.each<[string, Parameters<typeof resolveHorizon>[0], Horizon]>([
    ['undefined', undefined, { kind: 'open', from: null, to: null, relative: null }],
    ['empty', {}, { kind: 'open', from: null, to: null, relative: null }],
    [
      'our parse wins over model dates',
      { kind: 'relative', relative: '2-3 weeks', from: '2020-01-01', to: '2020-02-01' },
      { kind: 'relative', from: '2026-11-18', to: '2026-11-25', relative: '2-3 weeks' },
    ],
    [
      'a parsable phrase under kind absolute',
      { kind: 'absolute', relative: 'by end of month', to: '2027-05-05' },
      { kind: 'relative', from: '2026-11-04', to: '2026-11-30', relative: 'by end of month' },
    ],
    [
      'trims the phrase',
      { kind: 'open', relative: '  next quarter  ' },
      { kind: 'relative', from: '2027-01-01', to: '2027-03-31', relative: 'next quarter' },
    ],
    [
      'Chinese phrase',
      { relative: '三个月内' },
      { kind: 'relative', from: '2026-11-04', to: '2027-02-04', relative: '三个月内' },
    ],
    [
      'absolute with swapped dates',
      { kind: 'absolute', from: '2027-02-01', to: '2027-01-01' },
      { kind: 'absolute', from: '2027-01-01', to: '2027-02-01', relative: null },
    ],
    [
      'absolute with only to',
      { kind: 'absolute', to: '2027-01-15' },
      { kind: 'absolute', from: null, to: '2027-01-15', relative: null },
    ],
    [
      'absolute with only from',
      { kind: 'absolute', from: '2027-01-15', to: null },
      { kind: 'absolute', from: '2027-01-15', to: null, relative: null },
    ],
    [
      'same day',
      { from: '2027-01-15', to: '2027-01-15' },
      { kind: 'absolute', from: '2027-01-15', to: '2027-01-15', relative: null },
    ],
    [
      'dates given under kind open',
      { kind: 'open', from: '2027-01-01' },
      { kind: 'absolute', from: '2027-01-01', to: null, relative: null },
    ],
    [
      'invalid date strings are dropped',
      { kind: 'absolute', from: '2027-02-30', to: 'soon' },
      { kind: 'open', from: null, to: null, relative: null },
    ],
    [
      'one invalid date is dropped, the other kept',
      { kind: 'absolute', from: '2027-13-01', to: '2027-03-01' },
      { kind: 'absolute', from: null, to: '2027-03-01', relative: null },
    ],
    [
      'datetimes are not dates',
      { kind: 'absolute', to: '2027-03-01T00:00:00Z' },
      { kind: 'open', from: null, to: null, relative: null },
    ],
    [
      'unparsed phrase with dates stays relative and keeps the phrase',
      { kind: 'relative', relative: 'when the moon is full', to: '2027-01-15' },
      { kind: 'relative', from: null, to: '2027-01-15', relative: 'when the moon is full' },
    ],
    [
      'unparsed phrase with swapped dates',
      { relative: 'around the solstice', from: '2026-12-31', to: '2026-12-01' },
      { kind: 'relative', from: '2026-12-01', to: '2026-12-31', relative: 'around the solstice' },
    ],
    [
      'unparsed phrase without dates is open and keeps the phrase',
      { kind: 'relative', relative: 'soon' },
      { kind: 'open', from: null, to: null, relative: 'soon' },
    ],
    [
      'absolute without dates is open',
      { kind: 'absolute' },
      { kind: 'open', from: null, to: null, relative: null },
    ],
    [
      'blank phrase is no phrase',
      { kind: 'relative', relative: '   ' },
      { kind: 'open', from: null, to: null, relative: null },
    ],
    [
      'null fields',
      { kind: 'open', from: null, to: null, relative: null },
      { kind: 'open', from: null, to: null, relative: null },
    ],
  ])('%s', (_, input, expected) => {
    expect(resolved(input)).toEqual(expected);
  });

  it('truncates the phrase to 100 characters after trimming', () => {
    const long = `  ${'x'.repeat(150)}  `;
    const r = resolved({ relative: long });
    expect(r).toEqual({ kind: 'open', from: null, to: null, relative: 'x'.repeat(100) });
  });

  it('parses what is left after truncation', () => {
    const r = resolved({ relative: `2-3 weeks${' '.repeat(200)}and then some` });
    expect(r).toEqual({
      kind: 'relative',
      from: '2026-11-18',
      to: '2026-11-25',
      relative: '2-3 weeks',
    });
  });

  it('does not leave half a surrogate pair at the cut', () => {
    const r = resolved({ relative: `${'x'.repeat(99)}😀y` });
    expect(r.relative).toBe('x'.repeat(99));
  });

  it('never throws for malformed horizon fields', () => {
    const junk = { kind: 'weird', from: 20270101, to: {}, relative: 42 } as unknown as Parameters<
      typeof resolveHorizon
    >[0];
    expect(resolved(junk)).toEqual({ kind: 'open', from: null, to: null, relative: null });
  });

  it('needs no valid anchor when there is no phrase', () => {
    const bad = { occurred_at: 'not a time', tz: 'Nowhere/Land' };
    expect(resolved({ to: '2027-01-01' }, bad)).toEqual({
      kind: 'absolute',
      from: null,
      to: '2027-01-01',
      relative: null,
    });
  });

  it('throws RangeError for an invalid anchor when a phrase needs it', () => {
    const bad = { occurred_at: 'not a time', tz: KL };
    expect(() => resolveHorizon({ relative: '2 weeks' }, bad)).toThrow(RangeError);
  });

  it('agrees with parseRelativeHorizon', () => {
    const p = parseRelativeHorizon('within a year', A);
    expect(resolved({ relative: 'within a year' })).toEqual({
      kind: 'relative',
      ...p,
      relative: 'within a year',
    });
  });
});

describe('defaultCheckInAt', () => {
  it('is 21 days', () => {
    expect(DEFAULT_CHECK_IN_DAYS).toBe(21);
  });

  it.each<[string, Pick<Horizon, 'to'>, HorizonAnchor, string]>([
    ['to at the wall-clock time', { to: '2026-11-30' }, A, '2026-11-30T10:00:00+08:00'],
    [
      'keeps seconds',
      { to: '2026-11-30' },
      { occurred_at: '2026-11-04T10:00:45+08:00', tz: KL },
      '2026-11-30T10:00:45+08:00',
    ],
    [
      'reads the wall clock in the reading tz, not the written offset',
      { to: '2026-11-30' },
      { occurred_at: '2026-11-04T02:00:00Z', tz: KL },
      '2026-11-30T10:00:00+08:00',
    ],
    ['no to: occurred_at + 21 days', { to: null }, A, '2026-11-25T10:00:00+08:00'],
    [
      'no to across the New York fall-back',
      { to: null },
      { occurred_at: '2026-10-20T09:00:00-04:00', tz: NY },
      '2026-11-10T09:00:00-05:00',
    ],
    [
      'no to across the London fall-back',
      { to: null },
      { occurred_at: '2026-10-20T12:00:00+01:00', tz: LONDON },
      '2026-11-10T12:00:00+00:00',
    ],
    [
      'no to across the New York spring-forward',
      { to: null },
      { occurred_at: '2027-03-01T09:00:00-05:00', tz: NY },
      '2027-03-22T09:00:00-04:00',
    ],
    [
      'to inside the New York DST gap moves forward',
      { to: '2027-03-14' },
      { occurred_at: '2027-03-01T02:30:00-05:00', tz: NY },
      '2027-03-14T03:30:00-04:00',
    ],
    [
      'to inside the London DST gap moves forward',
      { to: '2027-03-28' },
      { occurred_at: '2027-03-01T01:30:00Z', tz: LONDON },
      '2027-03-28T02:30:00+01:00',
    ],
    [
      'to inside the New York overlap takes the earlier instant',
      { to: '2026-11-01' },
      { occurred_at: '2026-10-20T01:30:00-04:00', tz: NY },
      '2026-11-01T01:30:00-04:00',
    ],
    [
      'to inside the London overlap takes the earlier instant',
      { to: '2026-10-25' },
      { occurred_at: '2026-10-01T01:30:00+01:00', tz: LONDON },
      '2026-10-25T01:30:00+01:00',
    ],
  ])('%s', (_, horizon, anchor, expected) => {
    expect(defaultCheckInAt(horizon, anchor)).toBe(expected);
  });

  it('follows a resolved horizon', () => {
    expect(defaultCheckInAt(resolved({ relative: 'next quarter' }), A)).toBe(
      '2027-03-31T10:00:00+08:00',
    );
    expect(defaultCheckInAt(resolved({ relative: 'soon' }), A)).toBe('2026-11-25T10:00:00+08:00');
    expect(defaultCheckInAt(resolved({ relative: 'after 2 weeks' }), A)).toBe(
      '2026-11-18T10:00:00+08:00',
    );
  });

  it('throws RangeError for an invalid anchor', () => {
    expect(() => defaultCheckInAt({ to: null }, { occurred_at: 'x', tz: KL })).toThrow(RangeError);
    expect(() => defaultCheckInAt({ to: '2027-01-01' }, { ...A, tz: 'Nope/Zone' })).toThrow(
      RangeError,
    );
  });
});
