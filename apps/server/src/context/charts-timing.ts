// GET /api/entities/:id/charts/timing (SPEC §12.11, MM.4a): one Western timing technique for a target the person typed. A view, not a
// chart: computed when asked, answered and forgotten. It writes nothing (no snapshot, no export record, no audit event), logs nothing
// of the request (the target, the place and the body stay out of every log), is never cached, and passes no egress gate because
// nothing leaves. While `charts.western_timing.enabled` is not true the route answers like an unknown route and computes nothing.
import {
  AppError,
  ChartError,
  type EntityTiming,
  type EntityTimingQuery,
  type ProviderOptions,
  timingEnabled,
  westernTimingProvider,
} from '@seshatlas/core';
import type { z } from 'zod';
import { ownEntity } from '../entities/store.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { timingOptionsFor } from './chart-options.js';
import { chartSource, REASON } from './charts.js';

/** The renderings of the answer: the two UI locales and Traditional, as for every chart. */
const LOCALES = ['zh-CN', 'zh-TW', 'en'] as const;

export async function entityTiming(
  req: Req,
  id: string,
  query: z.output<typeof EntityTimingQuery>,
): Promise<Response> {
  const { app } = req;
  const s = await chartSource(app, uid(req));
  // Off: the same answer as a path that does not exist, before the entity is looked at (so it says nothing about the entity either).
  if (!timingEnabled(s.charts)) throw new AppError('NOT_FOUND');
  const row = await ownEntity(req, id);
  const opts: ProviderOptions = {
    ...timingOptionsFor(app, s),
    technique: query.technique,
    ...(query.target !== undefined && { target: query.target }),
    ...(query.body !== undefined && { body: query.body }),
    ...(query.pass !== undefined && { pass: query.pass }),
    ...(query.lat !== undefined &&
      query.lon !== undefined && { place: { lat: query.lat, lon: query.lon } }),
  };
  // `occurred_at` is not read by the view (its moments come from the birth and the target); the birth's own instant keeps the input free of the clock.
  const input = {
    occurred_at: row.birth?.datetime ?? '',
    tz: s.tz,
    birth: row.birth,
    gender: row.gender,
  };
  const headers = { 'cache-control': 'private, no-store' };
  let body: EntityTiming;
  try {
    const payload = await westernTimingProvider.compute(input, opts);
    body = {
      status: 'ok',
      entity_id: row.id,
      technique: query.technique,
      provider_id: 'western-timing',
      provider_version: westernTimingProvider.version,
      approximate_time: row.birth?.time_known === 'approximate',
      payload,
      rendered_text: Object.fromEntries(
        LOCALES.map((l) => [l, westernTimingProvider.render(payload, l)]),
      ),
    };
  } catch (err) {
    // A ChartError is the entity's data or the typed request (no target, a date out of range); anything else is a bug and surfaces as a 500.
    if (!(err instanceof ChartError)) throw err;
    body = {
      status: 'not_computable',
      entity_id: row.id,
      technique: query.technique,
      code: err.code,
      reason: REASON[err.code],
      message: err.message,
    };
  }
  return Response.json(body, { headers });
}
