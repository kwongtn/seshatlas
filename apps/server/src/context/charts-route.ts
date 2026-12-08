// GET /api/entities/:id/charts (ADR-0047): the charts of one entity as of a date, with an ETag taken from the
// providers' cache keys, so a repeat request is answered without computing anything. Sensitive: private cache.
import { createHash } from 'node:crypto';
import type { EntityCharts, EntityChartsQuery } from '@seshatlas/core';
import type { z } from 'zod';
import type { EntityRow } from '../entities/store.js';
import { etagMatches } from '../fs.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { chartPackStatuses } from './chart-packs.js';
import { chartKeys, chartSource, chartsAsOf, noonOf, onIds, todayOf } from './charts.js';
import { storedSnapshots } from './snapshots.js';

export async function entityCharts(
  req: Req,
  row: EntityRow,
  query: z.output<typeof EntityChartsQuery>,
): Promise<EntityCharts | Response> {
  const { app } = req;
  const s = await chartSource(app, uid(req));
  const as_of = query.as_of ?? (await todayOf(app, s.tz));
  const as_of_at = noonOf(as_of, s.tz);
  const when = { at: as_of_at, tz: s.tz };
  const packs = chartPackStatuses(app, s.charts, s.method_packs?.active);
  const etag = `"${createHash('sha256')
    .update(JSON.stringify([as_of, packs, ...chartKeys(app, s, row, when)]))
    .digest('hex')
    .slice(0, 32)}"`;
  const headers = { etag, 'cache-control': 'private, no-cache' };
  if (etagMatches(req.c.req.header('if-none-match'), etag))
    return new Response(null, { status: 304, headers });
  const stored = await storedSnapshots(app, app.db, { type: 'entity', id: row.id }, onIds(s));
  const entries = await chartsAsOf(app, s, row, when, { stored });
  const body: EntityCharts = {
    entity_id: row.id,
    as_of,
    as_of_at,
    tz: s.tz,
    packs,
    charts: entries.map(({ state, snapshot }) => ({
      ...state,
      provider_version: snapshot?.provider_version ?? null,
      input_hash: snapshot?.input_hash ?? null,
      payload: snapshot?.payload ?? null,
      rendered_text: snapshot?.rendered_text ?? null,
    })),
  };
  return Response.json(body, { headers });
}
