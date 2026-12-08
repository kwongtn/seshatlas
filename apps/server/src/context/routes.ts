// Context provider routes (SPEC §12): a reading's snapshots, recompute, and the wizard preview.
import { getProvider, type ProviderInput, type Reading } from '@seshatlas/core';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { ownReading } from '../readings/routes.js';
import { loadReading } from '../readings/store.js';
import { reqNow } from '../time.js';
import { entityTiming } from './charts-timing.js';
import { computeOrRefuse, ensureSnapshots, providerOptions } from './snapshots.js';

const inputOf = (r: Reading): ProviderInput => ({
  occurred_at: r.occurred_at,
  tz: r.tz,
  location: r.location,
});

async function readingContext(req: Req, id: string, live: boolean, force: boolean) {
  await ownReading(req, id, live);
  const r = await loadReading(req.app.db, id);
  if (!r) throw notFound('Reading');
  const snapshots = await ensureSnapshots(
    req.app,
    { type: 'reading', id },
    inputOf(r),
    await providerOptions(req.app, uid(req)),
    force,
    await reqNow(req),
  );
  return { providers: req.app.config.providers, snapshots };
}

export const contextHandlers = {
  'GET /api/readings/:id/context': ({ params }, req) =>
    readingContext(req, params.id, false, false),
  'POST /api/readings/:id/context/recompute': ({ params }, req) =>
    readingContext(req, params.id, true, true),

  // The Western timing view (SPEC §12.11): computed on request, never stored; off until `charts.western_timing.enabled`.
  'GET /api/entities/:id/charts/timing': ({ params, query }, req) =>
    entityTiming(req, params.id, query),

  'GET /api/context': async ({ query }, req) => {
    const input = { occurred_at: query.datetime, tz: query.tz, location: null };
    const opts = await providerOptions(req.app, uid(req));
    const now = await reqNow(req);
    const snapshots = [];
    for (const id of req.app.config.providers) {
      const p = getProvider(id);
      if (p) snapshots.push(await computeOrRefuse(p, input, opts, { now }));
    }
    return { providers: req.app.config.providers, snapshots };
  },
} satisfies Partial<Handlers>;
