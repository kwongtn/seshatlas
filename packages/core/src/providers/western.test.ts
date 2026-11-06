import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { EntityBirth } from '../domain/entity.js';
import { epochMs } from '../time.js';
import { ChartError } from './chart.js';
import { moonFacts, zodiacSignOf } from './moon.js';
import { westernAstrologyProvider } from './registry.js';
import { computeSnapshot } from './snapshot.js';
import type { ProviderInput } from './types.js';
import {
  aspectBetween,
  DEFAULT_ORBS,
  isRetrograde,
  positionsAt,
  type WesternBody,
  westernFacts,
} from './western.js';
import { renderWesternBody } from './western-render.js';

const fixture = parse(
  readFileSync(join(import.meta.dirname, '../../../../fixtures/providers/western.yaml'), 'utf8'),
) as {
  tolerance_degrees: number;
  longitudes: ({ at: string; note: string } & Record<WesternBody, number>)[];
  motion: [WesternBody, string, number, string, number, boolean][];
};

const circular = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const birth = (
  datetime: string,
  tz: string,
  time_known: EntityBirth['time_known'],
): EntityBirth => ({
  datetime,
  tz,
  time_known,
});
const at = (occurred_at: string, extra: Partial<ProviderInput> = {}): ProviderInput => ({
  occurred_at,
  tz: 'UTC',
  ...extra,
});

describe('ecliptic longitudes against JPL Horizons (fixtures/providers/western.yaml)', () => {
  for (const row of fixture.longitudes)
    it(`${row.note} (${row.at})`, () => {
      const got = westernFacts(at(row.at)).transit;
      expect(got.map((p) => p.body)).toEqual([
        'sun',
        'moon',
        'mercury',
        'venus',
        'mars',
        'jupiter',
        'saturn',
        'uranus',
        'neptune',
        'pluto',
      ]);
      for (const p of got) {
        expect(circular(p.longitude, row[p.body as WesternBody]), `${p.body}`).toBeLessThanOrEqual(
          fixture.tolerance_degrees,
        );
        expect(p.sign).toBe(zodiacSignOf(p.longitude));
        expect(p.degree).toBeCloseTo(p.longitude % 30, 2);
      }
    });

  it('the Moon at Meeus example 47.a (1992-04-12 0h TD = 23:59:02 UT the day before): 133.167265', () => {
    const moon = positionsAt(epochMs('1992-04-11T23:59:02Z'))[1];
    expect(circular(moon?.longitude ?? 0, 133.167265)).toBeLessThanOrEqual(0.01);
  });
});

describe('signs', () => {
  it('change at multiples of 30 degrees, and the Sun enters Aries at the March equinox', () => {
    expect(zodiacSignOf(0)).toBe('aries');
    expect(zodiacSignOf(29.99)).toBe('aries');
    expect(zodiacSignOf(30)).toBe('taurus');
    expect(zodiacSignOf(359.99)).toBe('pisces');
    // 2024 equinox: 03:06 UTC (USNO). Ten minutes either side the Sun is 0.007 degrees from 0.
    expect(positionsAt(epochMs('2024-03-20T02:56:00Z'))[0]?.sign).toBe('pisces');
    expect(positionsAt(epochMs('2024-03-20T03:16:00Z'))[0]?.sign).toBe('aries');
  });
  it('the Moon sign is the one the moon provider reports', () => {
    for (const ts of ['2000-01-01T12:00:00Z', '2024-04-08T18:00:00Z', '1992-04-12T00:00:00Z']) {
      const m = positionsAt(epochMs(ts))[1];
      expect(m?.sign).toBe(moonFacts({ occurred_at: ts, tz: 'UTC' }).moon_sign);
    }
  });
});

describe('aspects', () => {
  it('measure the shortest arc, also across 0/360', () => {
    expect(aspectBetween(358, 4)).toEqual({ aspect: 'conjunction', orb: 6 });
    expect(aspectBetween(1, 359)).toEqual({ aspect: 'conjunction', orb: 2 });
    expect(aspectBetween(355, 85)).toEqual({ aspect: 'square', orb: 0 });
    expect(aspectBetween(350, 170)).toEqual({ aspect: 'opposition', orb: 0 });
    expect(aspectBetween(359, 120)).toEqual({ aspect: 'trine', orb: 1 });
    expect(aspectBetween(10, 190.5)).toEqual({ aspect: 'opposition', orb: 0.5 });
    expect(aspectBetween(400, 100)).toEqual({ aspect: 'sextile', orb: 0 }); // 400 = 40 degrees: 60 away
  });
  it('use the default orbs (8, 8, 8, 7, 5) inclusively', () => {
    expect(DEFAULT_ORBS).toEqual({
      conjunction: 8,
      opposition: 8,
      trine: 8,
      square: 7,
      sextile: 5,
    });
    expect(aspectBetween(0, 8)?.aspect).toBe('conjunction');
    expect(aspectBetween(0, 8.01)).toBeNull();
    expect(aspectBetween(0, 97)).toEqual({ aspect: 'square', orb: 7 });
    expect(aspectBetween(0, 97.01)).toBeNull();
    expect(aspectBetween(0, 65)).toEqual({ aspect: 'sextile', orb: 5 });
    expect(aspectBetween(0, 65.01)).toBeNull();
    expect(aspectBetween(0, 128)).toEqual({ aspect: 'trine', orb: 8 });
  });
  it('follow configured orbs, and refuse a nonsense orb', () => {
    expect(aspectBetween(0, 10, { ...DEFAULT_ORBS, conjunction: 12 })?.aspect).toBe('conjunction');
    expect(() => westernFacts(at('2000-01-01T12:00:00Z'), { orbs: { trine: -1 } })).toThrow(
      ChartError,
    );
    expect(() => westernFacts(at('2000-01-01T12:00:00Z'), { orbs: { trine: 31 } })).toThrow(
      /trine/,
    );
  });
});

describe('retrograde (Horizons positions two days apart)', () => {
  for (const [body, t1, l1, t2, l2, retro] of fixture.motion)
    it(`${body} ${t1}`, () => {
      expect(l2 < l1).toBe(retro); // the fixture is self-consistent
      expect(isRetrograde(body, epochMs(t1))).toBe(retro);
      expect(positionsAt(epochMs(t1)).find((p) => p.body === body)?.retrograde).toBe(retro);
      expect(isRetrograde(body, epochMs(t2))).toBe(retro);
    });
  it('the Sun and Moon never are', () => {
    expect(isRetrograde('sun', epochMs('2024-04-10T12:00:00Z'))).toBe(false);
    expect(isRetrograde('moon', epochMs('2024-04-10T12:00:00Z'))).toBe(false);
  });
});

describe('natal chart and transit-to-natal table', () => {
  const asOf = '2026-11-05T09:00:00+08:00';
  const person = at(asOf, { tz: 'Asia/Kuala_Lumpur' });

  it('is absent without birth data, flagged when approximate, and not computable without a time', () => {
    expect(westernFacts(person).natal).toBeNull();
    expect(westernFacts(person).transit_to_natal).toBeNull();
    const approx = westernFacts({
      ...person,
      birth: birth('1990-07-01T12:00:00+01:00', 'Europe/London', 'approximate'),
    });
    expect(approx.natal).toMatchObject({ status: 'ok', approximate_time: true });
    for (const known of ['date_only', 'unknown'] as const) {
      const p = westernFacts({
        ...person,
        birth: birth('1990-07-01T12:00:00+01:00', 'Europe/London', known),
      });
      expect(p.natal).toEqual({ status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' });
      expect(p.transit_to_natal).toBeNull();
      expect(p.transit).toHaveLength(10); // the transit part does not depend on the birth
    }
  });

  it('is the same for the same instant written in different zones and across DST', () => {
    const london = westernFacts({
      ...person,
      birth: birth('1990-07-01T12:00:00+01:00', 'Europe/London', 'exact'),
    });
    const utc = westernFacts({ ...person, birth: birth('1990-07-01T11:00:00Z', 'UTC', 'exact') });
    expect(london.natal).toMatchObject({ status: 'ok' });
    expect((london.natal as { bodies: unknown }).bodies).toEqual(
      (utc.natal as { bodies: unknown }).bodies,
    );
    expect(london.transit_to_natal).toEqual(utc.transit_to_natal);
    // Winter in the same zone: 12:00 GMT is an hour later in UTC than 12:00 BST.
    const winter = westernFacts({
      ...person,
      birth: birth('1990-01-01T12:00:00+00:00', 'Europe/London', 'exact'),
    });
    expect(
      (winter.natal as { bodies: { body: string; longitude: number }[] }).bodies[1]?.longitude,
    ).toBeCloseTo(positionsAt(epochMs('1990-01-01T12:00:00Z'))[1]?.longitude ?? 0, 5);
  });

  it('puts every body in conjunction with itself when the reading is at the birth instant', () => {
    const p = westernFacts({
      occurred_at: '2000-01-01T12:00:00Z',
      tz: 'UTC',
      birth: birth('2000-01-01T12:00:00Z', 'UTC', 'exact'),
    });
    const same = (p.transit_to_natal ?? []).filter((a) => a.a === a.b);
    expect(same).toHaveLength(10);
    expect(same.every((a) => a.aspect === 'conjunction' && a.orb === 0)).toBe(true);
    // 45 pairs at most among 10 bodies, none repeated.
    const natal = (p.natal as { aspects: { a: string; b: string }[] }).aspects;
    expect(new Set(natal.map((a) => [a.a, a.b].sort().join())).size).toBe(natal.length);
    expect(natal.every((a) => a.a !== a.b)).toBe(true);
  });

  it('marks houses and nodes unsupported by the default backend and records zodiac, orbs and the library', () => {
    const p = westernFacts(
      { ...person, birth: birth('1990-07-01T12:00:00+01:00', 'Europe/London', 'exact') },
      { orbs: { sextile: 4 } },
    );
    expect(p.options).toMatchObject({
      zodiac: 'tropical',
      houses: 'placidus',
      node: 'true',
      orb_preset: 'modern',
      orbs: { ...DEFAULT_ORBS, sextile: 4 },
    });
    expect(p.library).toEqual({ name: 'astronomy-engine', version: '2.1.19' });
    expect(p.ephemeris).toMatchObject({ backend: 'astronomy-engine', degraded: null });
    expect(p.transit_unavailable).toEqual([
      { id: 'north_node', reason: 'unsupported' },
      { id: 'south_node', reason: 'unsupported' },
    ]);
    expect(p.natal).toMatchObject({
      houses: { status: 'unavailable', reason: 'location_required' },
    });
  });
});

describe('provider', () => {
  const input = at('2026-11-05T09:00:00+08:00', {
    tz: 'Asia/Kuala_Lumpur',
    birth: birth('1990-07-01T12:00:00+01:00', 'Europe/London', 'exact'),
  });
  it('is deterministic: the same input gives the same bytes', async () => {
    const a = await computeSnapshot(
      westernAstrologyProvider,
      input,
      {},
      { now: '2026-11-05T00:00:00Z' },
    );
    const b = await computeSnapshot(
      westernAstrologyProvider,
      input,
      {},
      { now: '2026-11-05T00:00:00Z' },
    );
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(Object.keys(a.rendered_text)).toEqual(['zh-CN', 'en']);
  });
  it('keys the cache on id, version, libraries, instant, birth and orbs', () => {
    const key = westernAstrologyProvider.cacheKey;
    expect(key(input, {})).toBe(key({ ...input }, { orbs: { ...DEFAULT_ORBS } }));
    expect(key(input, {})).not.toBe(key(input, { orbs: { square: 6 } }));
    expect(key(input, {})).not.toBe(key({ ...input, birth: null }, {}));
    expect(key(input, {})).not.toBe(key(input, { as_of: '2026-11-06T09:00:00+08:00' }));
    expect(key(input, {})).toContain('"astronomy-engine":"2.1.19"');
    expect(westernAstrologyProvider).toMatchObject({ id: 'western-astrology', version: '1' });
  });
  it('ends every render with the footer', async () => {
    const p = await westernAstrologyProvider.compute(input, {});
    for (const l of ['en', 'zh-CN', 'zh-TW'])
      expect(
        westernAstrologyProvider
          .render(p, l)
          .trimEnd()
          .endsWith(
            'Computed by western-astrology v1. This is a calculation, not an interpretation.',
          ),
      ).toBe(true);
  });
  it('renders golden text in en, zh-CN and zh-TW', async () => {
    const p = westernFacts(input);
    const dir = join(import.meta.dirname, '../../../../fixtures/providers/golden');
    for (const l of ['en', 'zh-CN', 'zh-TW'])
      await expect(renderWesternBody(p, l)).toMatchFileSnapshot(join(dir, `western.${l}.md`));
  });
});
