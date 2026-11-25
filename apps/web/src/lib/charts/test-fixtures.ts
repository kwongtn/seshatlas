// Test data for the chart screens (tests only): real payloads from the core providers (so the tables are
// checked against what the server sends) wrapped like `GET /api/entities/:id/charts`.
import {
  baziProvider,
  type ChartState,
  type EntityCharts,
  type EphemerisBackend,
  getEphemerisBackend,
  type ProviderInput,
  type StarResult,
  setEphemerisBackend,
  type WesternPayload,
  westernAstrologyProvider,
  ziweiProvider,
} from '@seshatlas/core';

export const ASOF = '2026-11-05';
const input: ProviderInput = {
  occurred_at: `${ASOF}T12:00:00+08:00`,
  tz: 'Asia/Kuala_Lumpur',
  birth: {
    datetime: '1990-03-15T08:30:00+08:00',
    tz: 'Asia/Shanghai',
    time_known: 'exact',
    calendar: 'solar',
  },
  gender: 'female',
};
const LOCALES = ['zh-CN', 'zh-TW', 'en'] as const;

type Language = 'zh-CN' | 'zh-TW' | 'en';
const cache = new Map<string, Promise<EntityCharts['charts']>>();

/** The three charts of a person born 1990-03-15 08:30 (Asia/Shanghai), read on `ASOF`. */
export function chartsFixture(language: Language = 'zh-CN'): Promise<EntityCharts['charts']> {
  let hit = cache.get(language);
  if (!hit) {
    const wrap = <P extends object>(
      p: {
        id: string;
        version: string;
        render(payload: P, locale: string): string;
      },
      payload: P,
    ) => ({
      ...ok(p.id as ChartState['provider_id']),
      provider_version: p.version,
      input_hash: 'hash',
      payload: JSON.parse(JSON.stringify(payload)),
      rendered_text: Object.fromEntries(LOCALES.map((l) => [l, p.render(payload, l)])),
    });
    hit = Promise.all([
      ziweiProvider.compute(input, { language }),
      baziProvider.compute(input, {}),
      westernAstrologyProvider.compute(input, {}),
    ]).then(([z, b, w]) => [
      wrap(ziweiProvider, z),
      wrap(baziProvider, b),
      wrap(westernAstrologyProvider, w),
    ]);
    cache.set(language, hit);
  }
  return hit;
}

export const ok = (id: ChartState['provider_id'], over: Partial<ChartState> = {}): ChartState => ({
  provider_id: id,
  status: 'ok',
  code: null,
  reason: null,
  message: null,
  approximate_time: false,
  ...over,
});

export const blocked = (
  id: ChartState['provider_id'],
  reason: NonNullable<ChartState['reason']>,
): ChartState => ({
  provider_id: id,
  status: 'not_computable',
  code: reason.toUpperCase(),
  reason,
  message: 'fixed English sentence',
  approximate_time: false,
});

export const allOk = (): ChartState[] => [ok('ziwei'), ok('bazi'), ok('western-astrology')];

/** Uneven cusps (Ascendant 100, Midheaven 10) so the houses are not simply 30 degrees each. */
export const CUSPS = [100, 128, 158, 190, 222, 252, 280, 308, 338, 10, 40, 70];

/**
 * The western chart of a person born in Kuala Lumpur-ish coordinates, with houses, the true node, Chiron and
 * Ceres asked for. The default astronomy-engine backend has no houses, so a stand-in supplies them (and says
 * Ceres needs data files); it is registered only while the payload is computed.
 */
export async function westernWithHouses(
  opts: Parameters<typeof westernAstrologyProvider.compute>[1] = {},
): Promise<WesternPayload> {
  const real = getEphemerisBackend();
  const standIn: EphemerisBackend = {
    ...real,
    id: 'stand-in',
    data: 'test',
    body(q) {
      if (q.body === 'true_node') return { ok: true, lon: 300, lat: 0, speed: -0.05, mode: 'test' };
      if (q.body === 'chiron') return { ok: true, lon: 25, lat: 0, speed: 0.01, mode: 'test' };
      if (q.body === 'ceres') return { ok: false, reason: 'needs_data_files' };
      return real.body({ ...q, ayanamsa: null }); // tropical numbers under a sidereal label: only the labels are tested
    },
    ayanamsa: () => 24,
    // Fixed stars (MM.4b), only asked for while the block is on: stand-in positions placed beside natal bodies, so each case of the
    // block exists (a body ahead of a star and one behind it, two magnitude classes, a star that cannot be placed, one far from all).
    star(q) {
      const beside = (body: 'sun' | 'moon' | 'mars' | 'venus', offset: number): StarResult => {
        const r = real.body({ body, jd: q.jd, ayanamsa: null });
        return r.ok
          ? { ok: true, lon: (r.lon + offset + 360) % 360, lat: -5.47, mag: 0.86, mode: 'test' }
          : r;
      };
      if (q.star.startsWith('Aldebaran')) return beside('sun', -1.25); // the Sun is 1.25 ahead of the star
      if (q.star.startsWith('Regulus')) return beside('moon', 0.4); // the Moon is 0.40 behind the star
      if (q.star.startsWith('Algol')) return beside('mars', 5); // a class 2 star: 5.00 is inside its orb (5.5)
      if (q.star.startsWith('Alcyone')) return beside('venus', -3); // a class 3 star: 3.00 is inside its orb (3.67)
      if (q.star.startsWith('Antares')) return { ok: false, reason: 'unsupported' };
      return { ok: true, lon: 200, lat: 0, mag: 1.2, mode: 'test' };
    },
    houses: () => ({
      ok: true,
      used: 'placidus',
      cusps: CUSPS,
      asc: 100,
      mc: 10,
      vertex: 50,
      mode: 'test',
    }),
  };
  setEphemerisBackend(standIn);
  try {
    const p = await westernAstrologyProvider.compute(
      {
        ...input,
        birth: {
          datetime: '1990-03-15T08:30:00+08:00',
          tz: 'Asia/Shanghai',
          time_known: 'exact',
          location: { lat: 3.139, lon: 101.6869 },
          calendar: 'solar',
        },
      },
      { extra_bodies: ['chiron', 'ceres'], ...opts },
    );
    return JSON.parse(JSON.stringify(p));
  } finally {
    setEphemerisBackend(null);
  }
}
