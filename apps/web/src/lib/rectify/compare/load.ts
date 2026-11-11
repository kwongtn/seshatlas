// The charts of one window, from the routes that already exist for typed values (M8.5, ADR-0094): `POST /api/learn/flow` for 八字 and 紫微,
// `POST /api/learn/sky-window` for the Western sky. They take a typed birth and store nothing, and they read the person's own chart
// settings (school, house system), so the pictures are the chart page's, not a second opinion. Each chart fails on its own: a missing one
// leaves the others. No network is opened here except through `Deps`, so a test passes fakes.
import type {
  BaziFlow,
  LearnFlowBody,
  ProviderOptions,
  SkyWindow,
  SkyWindowRequest,
  WesternPayload,
  ZiweiFlow,
} from '@seshatlas/core';
import {
  type FlowResult as BaziResult,
  fetchFlow as fetchBazi,
} from '../../learn/bazi/flow-client.js';
import { assemble, WindowSky } from '../../learn/western/sky.js';
import { fetchWindow, type FetchResult as SkyResult } from '../../learn/western/window-client.js';
import { isoUtc } from '../../learn/western/zone.js';
import {
  fetchFlow as fetchZiwei,
  type FlowResult as ZiweiResult,
} from '../../learn/ziwei/flow-client.js';
import type { Drawn } from './model.js';

/** Why a chart could not be had, in the four kinds the learners' clients tell apart. */
export type Failure =
  | { kind: 'offline' }
  | { kind: 'rate_limited'; retryAfterS: number }
  | { kind: 'typed'; code: string; status: number }
  | { kind: 'server'; status: number }
  /** The sky came back but could not be put into a chart. */
  | { kind: 'chart' };

export type Part<T> = { ok: true; value: T } | { ok: false; error: Failure };

export interface Charts {
  bazi: Part<BaziFlow>;
  ziwei: Part<ZiweiFlow>;
  western: Part<WesternPayload>;
}

export interface Deps {
  bazi: (body: LearnFlowBody, signal: AbortSignal) => Promise<BaziResult>;
  ziwei: (body: LearnFlowBody, signal: AbortSignal) => Promise<ZiweiResult>;
  sky: (req: SkyWindowRequest, signal: AbortSignal) => Promise<SkyResult>;
}

export const DEFAULT_DEPS: Deps = { bazi: fetchBazi, ziwei: fetchZiwei, sky: fetchWindow };

const flowBody = (chart: 'bazi' | 'ziwei', d: Drawn): LearnFlowBody => ({
  chart,
  birth: { date: d.date, time: d.time, tz: d.tz, ...(d.place ? { place: d.place } : {}) },
  gender: d.gender,
  at: [isoUtc(d.ms)],
});

/** The options the server resolved, as `westernFacts` reads them (the learners' lab does the same). */
const optionsOf = (w: SkyWindow): ProviderOptions => ({
  house_system: w.options.house_system,
  node: w.options.node,
  lilith: w.options.lilith,
  zodiac: w.options.zodiac,
  ...(w.options.ayanamsa ? { ayanamsa: w.options.ayanamsa } : {}),
});

async function western(d: Drawn, deps: Deps, signal: AbortSignal): Promise<Part<WesternPayload>> {
  const req: SkyWindowRequest = {
    from: isoUtc(d.ms),
    exact: true,
    series: d.place ? ['bodies', 'houses'] : ['bodies'],
    ...(d.place ? { place: d.place } : {}),
    tz: d.tz,
  };
  const r = await deps.sky(req, signal);
  if (!r.ok) return r;
  try {
    const frame = assemble([new WindowSky(req, r.window, d.ms)], {
      ms: d.ms,
      tz: d.tz,
      place: d.place ?? undefined,
      opts: optionsOf(r.window),
    });
    return { ok: true, value: frame.payload };
  } catch {
    return { ok: false, error: { kind: 'chart' } };
  }
}

/** The three charts of one window: asked together, answered one by one. A cancelled request rethrows (the caller asked for it). */
export async function loadCharts(d: Drawn, deps: Deps, signal: AbortSignal): Promise<Charts> {
  const [bazi, ziwei, west] = await Promise.all([
    deps.bazi(flowBody('bazi', d), signal),
    deps.ziwei(flowBody('ziwei', d), signal),
    western(d, deps, signal),
  ]);
  return {
    bazi: bazi.ok ? { ok: true, value: bazi.flow } : bazi,
    ziwei: ziwei.ok && 'flow' in ziwei ? { ok: true, value: ziwei.flow } : failed(ziwei),
    western: west,
  };
}

function failed(r: ZiweiResult): Part<never> {
  return r.ok ? { ok: false, error: { kind: 'server', status: 200 } } : r;
}
