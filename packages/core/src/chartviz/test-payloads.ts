// Payloads for the chart scene tests (tests only): real output of the western provider. The default
// astronomy-engine backend has no houses, nodes or Chiron, so a stand-in supplies them while a payload is computed
// (as apps/web/src/lib/charts/test-fixtures.ts does for the screens).
import {
  type EphemerisBackend,
  getEphemerisBackend,
  setEphemerisBackend,
} from '../providers/ephemeris.js';
import { westernAstrologyProvider } from '../providers/registry.js';
import type { ProviderInput } from '../providers/types.js';
import type { WesternPayload } from '../providers/western.js';

const base: ProviderInput = {
  occurred_at: '2026-11-05T12:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  birth: {
    datetime: '1990-03-15T08:30:00+08:00',
    tz: 'Asia/Shanghai',
    time_known: 'exact',
    calendar: 'solar',
  },
  gender: 'female',
};

/** Uneven cusps (Ascendant 100, Midheaven 10) so the houses are not simply 30 degrees each. */
export const CUSPS = [100, 128, 158, 190, 222, 252, 280, 308, 338, 10, 40, 70];

function standIn(): EphemerisBackend {
  const real = getEphemerisBackend();
  return {
    ...real,
    id: 'stand-in',
    data: 'test',
    body(q) {
      if (q.body === 'true_node') return { ok: true, lon: 300, lat: 0, speed: -0.05, mode: 'test' };
      if (q.body === 'chiron') return { ok: true, lon: 25, lat: 0, speed: 0.01, mode: 'test' };
      return real.body(q);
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
}

const clone = (p: WesternPayload): WesternPayload => JSON.parse(JSON.stringify(p));

/** A natal chart with houses, angles, the true node, Chiron, minor aspects and retrograde bodies. */
export async function westernWithHouses(): Promise<WesternPayload> {
  setEphemerisBackend(standIn());
  try {
    return clone(
      await westernAstrologyProvider.compute(
        {
          ...base,
          birth: { ...base.birth, location: { lat: 3.139, lon: 101.6869 } },
        } as ProviderInput,
        { minor_aspects: true, extra_bodies: ['chiron'] },
      ),
    );
  } finally {
    setEphemerisBackend(null);
  }
}

/** The same person without a birth place: no houses, so the planets-only wheel. */
export async function westernPlanetsOnly(): Promise<WesternPayload> {
  return clone(await westernAstrologyProvider.compute(base, {}));
}

/** A birth place was given but must not leave (N1): the provider answers `place_withheld`, no cusps, no angles, no house numbers. */
export async function westernWithheld(): Promise<WesternPayload> {
  return clone(
    await westernAstrologyProvider.compute(
      {
        ...base,
        birth: { ...base.birth, location: { lat: 3.139, lon: 101.6869 } },
      } as ProviderInput,
      { withhold_place: true, minor_aspects: true },
    ),
  );
}
