import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { epochMs, toOffsetTimestamp, tzOffsetMinutes } from '../time.js';
import { type MoonOctant, moonFacts, moonOctant, moonOctantAt } from './moon.js';
import { renderMoonBody } from './moon-render.js';
import { moonProvider } from './registry.js';

type Event = [MoonOctant, string];
const fixture = parse(
  readFileSync(join(import.meta.dirname, '../../../../fixtures/providers/moon.yaml'), 'utf8'),
) as {
  usno_2026: Event[];
  cases: {
    name: string;
    at: string;
    tz: string;
    phase: MoonOctant;
    previous_new: string;
    next_new: string;
    previous_full: string;
    next_full: string;
  }[];
  sun_longitude: [number, string][];
  sign_checks: { event: 'new' | 'full'; at: string; sign: string }[];
};

/** USNO publishes minutes; see fixtures/providers/moon.yaml for the 2-minute justification. */
const TOLERANCE_MS = 2 * 60_000;
const near = (actual: string, want: string) =>
  expect(Math.abs(epochMs(actual) - epochMs(want))).toBeLessThanOrEqual(TOLERANCE_MS);
const utc = (ms: number) => toOffsetTimestamp(ms, 'UTC');

describe('moonOctant boundaries ([from, to) with 45° octants centred on the principal phases)', () => {
  const cases: [number, MoonOctant][] = [
    [0, 'new'],
    [22.49, 'new'],
    [22.5, 'waxing_crescent'],
    [67.49, 'waxing_crescent'],
    [67.5, 'first_quarter'],
    [90, 'first_quarter'],
    [112.5, 'waxing_gibbous'],
    [157.5, 'full'],
    [180, 'full'],
    [202.49, 'full'],
    [202.5, 'waning_gibbous'],
    [247.5, 'last_quarter'],
    [270, 'last_quarter'],
    [292.5, 'waning_crescent'],
    [337.49, 'waning_crescent'],
    [337.5, 'new'],
    [359.99, 'new'],
    [360, 'new'],
    [-10, 'new'],
    [-90, 'last_quarter'],
  ];
  for (const [angle, octant] of cases)
    it(`${angle}° -> ${octant}`, () => expect(moonOctant(angle)).toBe(octant));
});

describe('USNO 2026 principal phases', () => {
  it('each event instant falls in its own octant, with the expected illumination', () => {
    for (const [phase, at] of fixture.usno_2026) {
      const p = moonFacts({ occurred_at: at, tz: 'UTC' });
      expect(p.phase, at).toBe(phase);
      expect(moonOctantAt(at)).toBe(phase);
      if (phase === 'new') expect(p.illumination).toBeLessThan(0.01);
      else if (phase === 'full') expect(p.illumination).toBeGreaterThan(0.99);
      else expect(Math.abs(p.illumination - 0.5)).toBeLessThan(0.05);
    }
  });

  it('new and full moons are found within 2 minutes, from either side', () => {
    for (const [phase, at] of fixture.usno_2026) {
      if (phase !== 'new' && phase !== 'full') continue;
      const before = moonFacts({ occurred_at: utc(epochMs(at) - 3_600_000), tz: 'UTC' });
      const after = moonFacts({ occurred_at: utc(epochMs(at) + 3_600_000), tz: 'UTC' });
      near(phase === 'new' ? before.next_new : before.next_full, at);
      near(phase === 'new' ? after.previous_new : after.previous_full, at);
    }
  });

  it('midpoints between consecutive principal phases name the octant between them', () => {
    const between: Record<string, MoonOctant> = {
      'new>first_quarter': 'waxing_crescent',
      'first_quarter>full': 'waxing_gibbous',
      'full>last_quarter': 'waning_gibbous',
      'last_quarter>new': 'waning_crescent',
    };
    let checked = 0;
    fixture.usno_2026.forEach(([a, t1], i) => {
      const next = fixture.usno_2026[i + 1];
      const expected = next && between[`${a}>${next[0]}`];
      // The fixture skips April to September; only consecutive events (under 9 days apart) count.
      if (!next || !expected || epochMs(next[1]) - epochMs(t1) > 9 * 86_400_000) return;
      const mid = utc((epochMs(t1) + epochMs(next[1])) / 2);
      expect(moonOctantAt(mid), mid).toBe(expected);
      checked++;
    });
    expect(checked).toBeGreaterThanOrEqual(6);
  });
});

describe('reading cases', () => {
  for (const c of fixture.cases)
    it(c.name, () => {
      const p = moonFacts({ occurred_at: c.at, tz: c.tz });
      expect(p.phase).toBe(c.phase);
      for (const key of ['previous_new', 'next_new', 'previous_full', 'next_full'] as const) {
        near(p[key], c[key]);
        // Written with the offset the reading's zone has at that instant (DST-aware).
        const offset = tzOffsetMinutes(c.tz, epochMs(p[key]));
        expect(p[key]).toBe(toOffsetTimestamp(epochMs(p[key]), c.tz));
        expect(offset).toBe(tzOffsetMinutes(c.tz, epochMs(c[key])));
      }
      expect(epochMs(p.previous_new)).toBeLessThanOrEqual(epochMs(c.at));
      expect(epochMs(p.next_new)).toBeGreaterThan(epochMs(c.at));
    });
});

describe('tropical moon sign', () => {
  /** Sun longitude at `at`, interpolated between the NAOJ 节气 anchors around it. */
  function sunLongitude(at: string): number {
    const t = epochMs(at);
    const anchors = fixture.sun_longitude;
    for (let i = 0; i + 1 < anchors.length; i++) {
      const [l0, a0] = anchors[i] ?? [0, ''];
      const [l1, a1] = anchors[i + 1] ?? [0, ''];
      if (t >= epochMs(a0) && t <= epochMs(a1))
        return l0 + ((l1 - l0) * (t - epochMs(a0))) / (epochMs(a1) - epochMs(a0));
    }
    throw new Error(`no anchors around ${at}`);
  }

  for (const s of fixture.sign_checks)
    it(`${s.event} moon of ${s.at} is in ${s.sign}`, () => {
      const p = moonFacts({ occurred_at: s.at, tz: 'UTC' });
      const want = (sunLongitude(s.at) + (s.event === 'full' ? 180 : 0)) % 360;
      expect(Math.abs(p.moon_longitude - want)).toBeLessThan(1);
      expect(p.moon_sign).toBe(s.sign);
    });
});

describe('determinism', () => {
  const original = process.env.TZ;
  afterEach(() => {
    process.env.TZ = original;
  });

  it('gives the same payload whatever the machine time zone', () => {
    const run = () => fixture.cases.map((c) => moonFacts({ occurred_at: c.at, tz: c.tz }));
    const baseline = run();
    for (const tz of ['America/Los_Angeles', 'Asia/Kolkata', 'UTC']) {
      process.env.TZ = tz;
      expect(run()).toEqual(baseline);
    }
  });

  it('keys the cache on the instant and zone, not on the written offset', () => {
    const a = { occurred_at: '2026-02-17T12:00:00+08:00', tz: 'Asia/Kuala_Lumpur' };
    expect(moonProvider.cacheKey(a, {})).toBe(
      moonProvider.cacheKey({ ...a, occurred_at: '2026-02-17T04:00:00Z' }, {}),
    );
    expect(moonProvider.cacheKey(a, {})).not.toBe(
      moonProvider.cacheKey({ ...a, tz: 'Asia/Singapore' }, {}),
    );
  });
});

describe('render', () => {
  const p = moonFacts({ occurred_at: '2026-10-20T21:00:00-04:00', tz: 'America/Toronto' });

  it('zh-TW is the zh-CN text in Traditional characters', () => {
    const zh = moonProvider.render(p, 'zh-CN');
    const tw = moonProvider.render(p, 'zh-TW');
    expect(tw).toContain('月相：');
    expect(tw).toContain('滿月：');
    expect(zh).toContain('满月：');
    expect(tw.split('\n')[1]).toBe(zh.split('\n')[1]); // the English footer is the same
  });

  it('en and zh-CN are one line each, then the footer', () => {
    const en = moonProvider.render(p, 'en').split('\n');
    expect(en).toHaveLength(2);
    expect(en[0]).toMatch(
      /^Moon: waxing gibbous, \d+% illuminated \(phase angle \d+\.\d°\), in [A-Z][a-z]+ \(tropical\) · new moon: previous 2026-10-10 \d\d:\d\d, next 2026-11-09 \d\d:\d\d · full moon: previous 2026-09-26 \d\d:\d\d, next 2026-10-26 \d\d:\d\d$/,
    );
    expect(en[1]).toBe('Computed by moon v1.0. This is a calculation, not an interpretation.');
    expect(renderMoonBody(p, 'zh-CN')).toMatch(
      /^月相：盈凸月，照亮 \d+%（相位角 \d+\.\d°），月亮位于.+座（回归黄道） · 新月：上次 /,
    );
  });

  it('shows event times at the offset in force then (EDT before, EST after 2026-11-01)', () => {
    expect(p.next_new.slice(-6)).toBe('-05:00');
    expect(p.previous_new.slice(-6)).toBe('-04:00');
  });
});
