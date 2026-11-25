// Test data for the Western timing panel (tests only): the answers of `GET /api/entities/:id/charts/timing` made by the real core
// provider (so the tables and the lines are checked against what the server sends). The default astronomy-engine backend has no
// houses, so a stand-in supplies them, as `westernWithHouses` does; it is registered only while the answer is computed.
import {
  ChartError,
  type ChartReason,
  type EntityTiming,
  type EntityTimingQuery,
  type EphemerisBackend,
  getEphemerisBackend,
  type ProviderInput,
  setEphemerisBackend,
  westernTimingProvider,
} from '@seshatlas/core';
import { CUSPS } from './test-fixtures.js';

/** A made-up birth (not anyone's), with a place, so every technique can give houses. */
export const TIMING_INPUT: ProviderInput = {
  occurred_at: '2026-06-15T12:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  birth: {
    datetime: '1990-03-15T08:30:00+08:00',
    tz: 'Asia/Shanghai',
    time_known: 'exact',
    location: { lat: 3.139, lon: 101.6869 },
    calendar: 'solar',
  },
};

const REASON: Partial<Record<string, ChartReason>> = {
  BIRTH_REQUIRED: 'birth_missing',
  LONGITUDE_REQUIRED: 'longitude_missing',
  DATE_OUT_OF_RANGE: 'date_out_of_range',
  OPTION_INVALID: 'option_invalid',
  TARGET_REQUIRED: 'target_required',
  RETURN_NOT_FOUND: 'return_not_found',
};

/** What the server answers for `query`: the view, or the typed state of the `ChartError` the provider threw. */
export async function timingAnswer(
  entityId: string,
  query: EntityTimingQuery,
  input: ProviderInput = TIMING_INPUT,
): Promise<EntityTiming> {
  const real = getEphemerisBackend();
  const standIn: EphemerisBackend = {
    ...real,
    id: 'stand-in',
    data: 'test',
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
    const place =
      query.lat !== undefined ? { lat: Number(query.lat), lon: Number(query.lon) } : undefined;
    const payload = await westernTimingProvider.compute(input, {
      technique: query.technique,
      ...(query.target !== undefined && { target: query.target }),
      ...(query.body && { body: query.body }),
      ...(query.pass !== undefined && { pass: Number(query.pass) }),
      ...(place && { place }),
    });
    return {
      status: 'ok',
      entity_id: entityId,
      technique: query.technique,
      provider_id: 'western-timing',
      provider_version: westernTimingProvider.version,
      approximate_time: false,
      payload: JSON.parse(JSON.stringify(payload)),
      rendered_text: Object.fromEntries(
        ['en', 'zh-CN', 'zh-TW'].map((l) => [l, westernTimingProvider.render(payload, l)]),
      ),
    };
  } catch (e) {
    if (!(e instanceof ChartError)) throw e;
    return {
      status: 'not_computable',
      entity_id: entityId,
      technique: query.technique,
      code: e.code,
      reason: REASON[e.code] ?? 'option_invalid',
      message: e.message,
    };
  } finally {
    setEphemerisBackend(null);
  }
}
