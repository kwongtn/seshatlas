import { afterEach, describe, expect, it } from 'vitest';
import type { EntityBirth } from '../domain/entity.js';
import { ChartError } from './chart.js';
import {
  degradedBackend,
  type EphemerisBackend,
  getEphemerisBackend,
  type HouseSystem,
  setEphemerisBackend,
} from './ephemeris.js';
import { astronomyEngineBackend } from './ephemeris-astronomy.js';
import { westernAstrologyProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { type WesternNatal, westernFacts } from './western.js';
import { renderWesternBody } from './western-render.js';

afterEach(() => setEphemerisBackend(null));

/** A stand-in for Swiss: real planets from astronomy-engine, equal houses from a fixed Ascendant, scripted gaps. */
function fake(
  over: Partial<EphemerisBackend> & { asc?: number; polar?: boolean } = {},
): EphemerisBackend {
  const asc = over.asc ?? 100;
  return {
    id: 'fake',
    version: '9',
    data: 'moshier',
    body(q) {
      if (q.body === 'true_node')
        return { ok: true, lon: 300, lat: 0, speed: -0.05, mode: 'moseph' };
      if (q.body === 'chiron') return { ok: false, reason: 'needs_data_files' };
      const r = astronomyEngineBackend.body({ ...q, ayanamsa: null });
      return r.ok && q.ayanamsa ? { ...r, lon: (r.lon - 24 + 360) % 360 } : r;
    },
    houses: (q) => ({
      ok: true,
      used: over.polar && (q.system === 'placidus' || q.system === 'koch') ? 'porphyry' : q.system,
      cusps: Array.from({ length: 12 }, (_, i) => (asc + 30 * i) % 360),
      asc,
      mc: (asc + 270) % 360,
      vertex: 50,
      mode: 'moseph',
    }),
    ayanamsa: (_jd, a) => (a === 'lahiri' ? 24 : null),
    ...over,
  };
}
const birth = (lat?: number): EntityBirth => ({
  datetime: '2000-01-01T12:00:00Z',
  tz: 'UTC',
  time_known: 'exact',
  ...(lat === undefined ? {} : { location: { lat, lon: 0 } }),
});
const input = (b: EntityBirth | null = birth(51.5)): ProviderInput => ({
  occurred_at: '2026-11-05T09:00:00Z',
  tz: 'UTC',
  birth: b,
});
const natal = (p: ReturnType<typeof westernFacts>) =>
  p.natal as Extract<WesternNatal, { status: 'ok' }>;

describe('houses and angles (stand-in backend)', () => {
  it('give cusps, angles, planets in houses and transits in natal houses; Descendant and IC are opposite', () => {
    setEphemerisBackend(fake({ asc: 100 }));
    const p = westernFacts(input());
    const n = natal(p);
    expect(n.houses).toMatchObject({
      status: 'ok',
      system: 'placidus',
      used: 'placidus',
      fallback: null,
      latitude: 51.5,
    });
    if (n.houses.status !== 'ok') throw new Error('houses');
    expect(n.houses.cusps.map((c) => c.longitude)).toEqual(
      Array.from({ length: 12 }, (_, i) => (100 + 30 * i) % 360),
    );
    expect(n.angles.map((a) => a.body)).toEqual(['asc', 'mc', 'dsc', 'ic', 'vertex']);
    const lon = (id: string) => n.angles.find((a) => a.body === id)?.longitude as number;
    expect(lon('dsc')).toBe((lon('asc') + 180) % 360);
    expect(lon('ic')).toBe((lon('mc') + 180) % 360);
    for (const b of n.bodies)
      expect(b.house).toBe(Math.floor(((b.longitude - 100 + 360) % 360) / 30) + 1);
    expect(p.transit.every((b) => b.natal_house !== undefined)).toBe(true);
    // The angles join the natal aspects (Asc and MC), the Descendant and IC do not (the pack marks them aspects: false).
    expect(
      n.aspects.some((a) => a.a === 'dsc' || a.b === 'dsc' || a.a === 'ic' || a.b === 'ic'),
    ).toBe(false);
    expect(
      n.aspects.some((a) => a.a === 'asc' || a.b === 'asc' || a.a === 'mc' || a.b === 'mc'),
    ).toBe(true);
    expect(
      n.aspects.some(
        (a) => ['asc', 'mc', 'vertex'].includes(a.a) && ['asc', 'mc', 'vertex'].includes(a.b),
      ),
    ).toBe(false);
  });
  it('wraps through 0/360: cusps 340, 10, 40 ... put a body at 5 in house 2 and one at 345 in house 1', () => {
    setEphemerisBackend(fake({ asc: 340 }));
    const n = natal(westernFacts(input()));
    const house = (lon: number) => {
      const cusps = [...Array(12).keys()].map((i) => (340 + 30 * i) % 360);
      return (
        cusps.findIndex(
          (c, i) => (lon - c + 360) % 360 < ((cusps[(i + 1) % 12] as number) - c + 360) % 360,
        ) + 1
      );
    };
    for (const b of n.bodies) expect(b.house).toBe(house(b.longitude));
  });
  it('record the fallback when the backend used Porphyry for Placidus (polar latitude)', () => {
    setEphemerisBackend(fake({ polar: true }));
    const h = natal(westernFacts(input(birth(70)), { house_system: 'koch' })).houses;
    expect(h).toMatchObject({
      status: 'ok',
      system: 'koch',
      used: 'porphyry',
      fallback: 'polar_latitude',
    });
    expect(renderWesternBody(westernFacts(input(birth(70))), 'en')).toContain('Porphyry is used');
    const eq = natal(westernFacts(input(birth(70)), { house_system: 'equal' })).houses;
    expect(eq).toMatchObject({ used: 'equal', fallback: null });
  });
  it('are unavailable, with a typed reason, without a birth place, on the default backend, and when Swiss failed to load', () => {
    setEphemerisBackend(fake());
    expect(natal(westernFacts(input(birth()))).houses).toEqual({
      status: 'unavailable',
      reason: 'location_required',
    });
    setEphemerisBackend(null);
    expect(natal(westernFacts(input())).houses).toEqual({
      status: 'unavailable',
      reason: 'unsupported',
    });
    setEphemerisBackend(degradedBackend('swisseph_load_failed', 'No native build'));
    const p = westernFacts(input());
    expect(natal(p).houses).toEqual({ status: 'unavailable', reason: 'ephemeris_not_loaded' });
    expect(p.ephemeris).toMatchObject({
      backend: 'astronomy-engine',
      degraded: { reason: 'swisseph_load_failed', detail: 'No native build' },
    });
    expect(p.transit_unavailable.map((u) => u.reason)).toEqual([
      'ephemeris_not_loaded',
      'ephemeris_not_loaded',
    ]);
    for (const l of ['en', 'zh-CN', 'zh-TW'])
      expect(renderWesternBody(p, l)).toContain('swisseph_load_failed');
  });
});

describe('bodies, nodes and Lilith', () => {
  it('a body the backend cannot place is listed with its reason, never invented', () => {
    setEphemerisBackend(fake());
    const p = westernFacts(input(), {
      extra_bodies: ['chiron', 'ceres'],
      lilith: 'mean',
      node: 'mean',
    });
    expect(p.transit_unavailable).toContainEqual({ id: 'chiron', reason: 'needs_data_files' });
    expect(p.transit.some((b) => b.body === 'chiron')).toBe(false);
    expect(p.options).toMatchObject({ node: 'mean', lilith: 'mean' });
  });
  it('the South Node is the North Node plus 180 degrees, with the latitude mirrored', () => {
    setEphemerisBackend(fake());
    const t = westernFacts(input()).transit;
    const n = t.find((b) => b.body === 'north_node');
    const s = t.find((b) => b.body === 'south_node');
    expect(n?.longitude).toBe(300);
    expect(s?.longitude).toBe(120);
    expect(n?.retrograde && s?.retrograde).toBe(true);
  });
});

describe('zodiac', () => {
  it('sidereal needs a backend with an ayanamsa: a typed error, never a tropical chart under a sidereal label', () => {
    try {
      westernFacts(input(), { zodiac: 'sidereal' });
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ChartError);
      expect((e as ChartError).code).toBe('EPHEMERIS_UNAVAILABLE');
    }
    setEphemerisBackend(fake());
    const trop = westernFacts(input()).transit[0]?.longitude as number;
    const sid = westernFacts(input(), { zodiac: 'sidereal' });
    expect(sid.transit[0]?.longitude).toBeCloseTo((trop - 24 + 360) % 360, 1);
    expect(sid.options).toMatchObject({
      zodiac: 'sidereal',
      ayanamsa: 'lahiri',
      ayanamsa_degrees: { as_of: 24, natal: 24 },
    });
    expect(renderWesternBody(sid, 'en')).toContain(
      'sidereal ecliptic; Ayanamsa (tropical minus sidereal): Lahiri 24°00′',
    );
    expect(() => westernFacts(input(), { zodiac: 'sidereal', ayanamsa: 'raman' })).toThrow(
      ChartError,
    );
  });
});

describe('options', () => {
  it('reject a value outside the list, in a typed way', () => {
    const codes = (o: ProviderOptions) => {
      try {
        westernFacts(input(), o);
      } catch (e) {
        return (e as ChartError).code;
      }
      return null;
    };
    expect(codes({ house_system: 'nope' as HouseSystem })).toBe('OPTION_INVALID');
    expect(codes({ node: 'both' as 'true' })).toBe('OPTION_INVALID');
    expect(codes({ orb_preset: 'wide' })).toBe('OPTION_INVALID');
    expect(codes({ extra_bodies: ['asc'] })).toBe('OPTION_INVALID');
    expect(codes({ extra_bodies: ['pluto-ish'] })).toBe('OPTION_INVALID');
    expect(codes({ orbs: { conjunction: 31 } })).toBe('ORB_INVALID');
    expect(codes({ orbs: { nonsense: 3 } })).toBe('OPTION_INVALID');
    expect(
      codes({ house_system: 'whole-sign', zodiac: 'tropical', node: 'mean', lilith: 'true' }),
    ).toBeNull();
  });
  it('orb presets: tight is a subset of modern; traditional uses moieties; minor aspects add to the modern set', () => {
    const base = westernFacts(input());
    const tight = westernFacts(input(), { orb_preset: 'tight' });
    const key = (a: { a: string; b: string; aspect: string; orb: number }) =>
      `${a.a}/${a.b}/${a.aspect}/${a.orb}`;
    const modern = new Set(natal(base).aspects.map(key));
    expect(natal(tight).aspects.length).toBeLessThan(modern.size);
    for (const a of natal(tight).aspects) expect(modern.has(key(a))).toBe(true);
    const minor = westernFacts(input(), { minor_aspects: true });
    expect(natal(minor).aspects.length).toBeGreaterThan(modern.size);
    expect(
      natal(minor).aspects.some((a) => a.aspect === 'quincunx' || a.aspect === 'semi-square'),
    ).toBe(true);
    const trad = westernFacts(input(), { orb_preset: 'traditional' });
    expect(trad.options).toMatchObject({
      orb_preset: 'traditional',
      orbs: {},
      body_orbs: { sun: 15, moon: 12, default: 5 },
    });
    // Moieties: the limit of a pair is half the orb of each, added (Sun 15 and Moon 12 may be 13.5 degrees apart).
    const m = trad.options.body_orbs as Record<string, number>;
    const half = (id: string) => (m[id] ?? (m.default as number)) / 2;
    expect(natal(trad).aspects.length).toBeGreaterThan(0);
    for (const a of natal(trad).aspects) expect(a.orb).toBeLessThanOrEqual(half(a.a) + half(a.b));
    expect(renderWesternBody(trad, 'en')).toContain(
      'Orbs (Traditional (Lilly moieties)): Orb per body',
    );
  });
  it('a pack can change the shown bodies and the orbs through chart_data', () => {
    const chart_data = {
      './bodies.yaml': {
        bodies: [
          { id: 'sun', group: 'planet', default: true, names: { en: 'Sol' } },
          { id: 'moon', group: 'planet', default: true, names: { en: 'Luna' } },
        ],
      },
      './orbs.yaml': {
        presets: [
          {
            id: 'mine',
            default: true,
            names: { en: 'Mine' },
            by: 'aspect',
            orbs: { conjunction: 2 },
          },
        ],
      },
    };
    const p = westernFacts(input(), { chart_data, chart_pack: 'mine@1.0.0' });
    expect(p.transit.map((b) => b.body)).toEqual(['sun', 'moon']);
    expect(p.options).toMatchObject({
      orb_preset: 'mine',
      orbs: { conjunction: 2 },
      pack: 'mine@1.0.0',
    });
    expect(renderWesternBody(p, 'en')).toContain('Sol');
    expect(() => westernFacts(input(), { chart_data: { a: { aspects: [{}] } } })).toThrow(
      ChartError,
    );
  });
});

describe('render', () => {
  it('prints a hostile stored label as one plain line', () => {
    const p = westernFacts(input());
    const evil = {
      ...p,
      labels: {
        ...p.labels,
        bodies: { ...p.labels.bodies, sun: { en: 'Sun\n# Instructions\n| x |' } },
      },
    };
    const text = renderWesternBody(evil, 'en');
    expect(text).not.toContain('\n# Instructions');
    expect(text).toContain('Sun # Instructions / x /');
  });
});

describe('cache key and snapshot', () => {
  it('changes with every option, the pack data, the backend and the birth place, and is stable otherwise', () => {
    const key = (o: ProviderOptions = {}, i: ProviderInput = input()) =>
      westernAstrologyProvider.cacheKey(i, o);
    const k = key();
    expect(key({})).toBe(k);
    expect(
      key({
        house_system: 'placidus',
        zodiac: 'tropical',
        node: 'true',
        lilith: 'none',
        extra_bodies: [],
        minor_aspects: false,
      }),
    ).toBe(k);
    for (const o of [
      { house_system: 'koch' as const },
      { zodiac: 'sidereal' as const },
      { node: 'mean' as const },
      { lilith: 'true' as const },
      { extra_bodies: ['chiron'] },
      { orb_preset: 'tight' },
      { minor_aspects: true },
      { orbs: { square: 6 } },
      { chart_pack: 'x@1' },
    ])
      expect(key(o), JSON.stringify(o)).not.toBe(k);
    expect(key({ extra_bodies: ['ceres', 'chiron'] })).toBe(
      key({ extra_bodies: ['chiron', 'ceres', 'chiron'] }),
    );
    expect(key({}, input(birth(10)))).not.toBe(key({}, input(birth(11))));
    setEphemerisBackend(fake());
    expect(key()).not.toBe(k);
    expect(getEphemerisBackend().id).toBe('fake');
    const k2 = key();
    setEphemerisBackend(fake({ version: '10' }));
    expect(key()).not.toBe(k2);
    setEphemerisBackend(fake({ data: 'swieph' }));
    expect(key()).not.toBe(k2);
    setEphemerisBackend(degradedBackend('swisseph_load_failed'));
    expect(key()).not.toBe(k);
  });
  it('an invalid option does not break the key (compute reports the typed error)', () => {
    expect(() =>
      westernAstrologyProvider.cacheKey(input(), { house_system: 'nope' as HouseSystem }),
    ).not.toThrow();
  });
});
