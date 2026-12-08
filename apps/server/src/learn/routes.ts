// The learners' routes (M8.5 L1, ADR-0089, ADR-0094): `POST /api/learn/sky-window` and `POST /api/learn/flow`.
// A learner types values (a date, a place, a birth): they are not a person. Nothing is read from or written to an entity, no
// snapshot, no consent check (the owner's own screen), no audit or export record, no MCP tool, no database row. A request body is
// never logged (the request log has method, path, status and duration only; the one error line here carries a name, not a message).
// The response is `no-store` and the route is POST only, so the service worker (GET only) and Cache Storage never see it.
import {
  AppError,
  type Ayanamsa,
  type BackendBody,
  baziFlow,
  bodyStepDays,
  ChartError,
  type EntityBirth,
  type EphemerisBackend,
  epochMs,
  getEphemerisBackend,
  gridCount,
  type HouseSystem,
  houseStepMinutes,
  julianDay,
  LATITUDE_FROM_DEG,
  LATITUDE_STEP_DEG,
  LATITUDE_TO_DEG,
  LEARN_LIMITS,
  type LearnFlow,
  type LearnFlowBody,
  LIB_VERSIONS,
  type ProviderOptions,
  resolveWesternOptions,
  SKY_HOUSE_SERIES,
  type SkyBodySeries,
  type SkyHouses,
  type SkyWindow,
  type SkyWindowRequest,
  WESTERN_SPAN_MS,
  westernBackendBodies,
  ziweiAxis,
  ziweiFlow,
  zonedTimestamp,
} from '@seshatlas/core';
import { chartOptionsFor, skyOptions } from '../context/chart-options.js';
import { chartSource } from '../context/charts.js';
import { rateLimited } from '../http/dispatch.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { cacheKey, learnCache } from './cache.js';
import {
  type BodyNodes,
  type HouseNodes,
  type HouseQuery,
  localDays,
  packBody,
  packHouses,
  sampleBody,
  sampleHouses,
  yieldLoop,
  zoneOffsets,
} from './window.js';

const DAY_MS = 86_400_000;
const LATITUDE_NODES = Math.round((LATITUDE_TO_DEG - LATITUDE_FROM_DEG) / LATITUDE_STEP_DEG) + 1;

/** Estimated compute in milliseconds, for the per-session bucket (ADR-0094): a Swiss call about 10 us, an iztro cell about 10 ms. */
const COST = {
  swiss_call: 0.01,
  zone_day: 0.1,
  ziwei_chart: 40,
  ziwei_instant: 10,
  bazi_chart: 5,
  bazi_instant: 1,
  hit: 1,
  min: 1,
};

const problem = (code: string, detail: string, pointer: string) =>
  new AppError('VALIDATION_FAILED', { errors: [{ code, detail, pointer }] });

/** One bucket per session; a repeat answered from the cache costs one millisecond-token, not its compute. */
function charge(req: Req, cost: number) {
  const wait = req.app.learnLimit.take(
    req.session?.tokenHash ?? '',
    Math.max(COST.min, cost),
    req.app.clock(),
  );
  if (wait > 0) throw rateLimited(wait);
}

const json = (text: string) =>
  new Response(text, {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

/** The answer from the cache, or computed, stored and returned: either way the same bytes. */
async function serve(
  req: Req,
  key: string,
  cost: number,
  produce: () => Promise<unknown>,
): Promise<Response> {
  const cache = learnCache(req.app);
  const hit = cache.get(key);
  charge(req, hit === undefined ? cost : COST.hit);
  if (hit !== undefined) return json(hit);
  const text = JSON.stringify(await produce());
  cache.set(key, text);
  return json(text);
}

/** The event loop gets a turn after every `slice_calls` calls (ADR-0089: no worker thread in v1). */
function pacer() {
  let n = 0;
  return async (calls: number) => {
    n += calls;
    if (n >= LEARN_LIMITS.slice_calls) {
      n = 0;
      await yieldLoop();
    }
  };
}

const POINTER: Record<string, string> = {
  BIRTH_REQUIRED: '/body/birth',
  BIRTH_TIME_UNKNOWN: '/body/birth/time',
  LONGITUDE_REQUIRED: '/body/birth/place',
  GENDER_REQUIRED: '/body/gender',
  GENDER_UNSUPPORTED: '/body/gender',
  OPTION_INVALID: '/body',
  DATE_OUT_OF_RANGE: '/body',
};

/** A ChartError is the typed values' fault (or the person's pack): a typed 422. Anything else is a bug; its message may hold the values, so only its name is logged. */
function refuse(req: Req, route: string, e: unknown): never {
  if (e instanceof AppError) throw e;
  if (e instanceof ChartError) throw problem(e.code, e.message, POINTER[e.code] ?? '/body');
  if (e instanceof RangeError)
    throw problem('DATE_OUT_OF_RANGE', 'The calendars cannot read that date.', '/body');
  req.app.log.error({ route, err_name: e instanceof Error ? e.name : typeof e }, 'learn failed');
  throw new AppError('INTERNAL');
}

// ---------------------------------------------------------------- sky-window

const defined = <T extends object>(o: T | undefined): Partial<T> =>
  Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined)) as Partial<T>;

type Block = { t: number[]; bodies: BackendBody[] };

/** Bodies that share a step share their nodes; one block per step, in the order the bodies come. */
function bodyBlocks(bodies: readonly BackendBody[], jd0: number, spanDays: number): Block[] {
  if (spanDays === 0) return [{ bodies: [...bodies], t: [jd0] }]; // an exact instant: one node
  const steps = new Map<number, BackendBody[]>();
  for (const b of bodies) {
    const step = bodyStepDays(b, spanDays);
    steps.set(step, [...(steps.get(step) ?? []), b]);
  }
  return [...steps].map(([step, group]) => ({
    bodies: group,
    t: Array.from({ length: gridCount(spanDays, step) }, (_, k) => jd0 + k * step),
  }));
}

async function skyWindow(body: SkyWindowRequest, req: Req): Promise<Response> {
  const app = req.app;
  const s = await chartSource(app, uid(req));
  const tz = body.tz ?? s.tz;
  const exact = body.exact === true;
  const axis = exact ? 'time' : (body.axis ?? 'time');
  const fromMs = epochMs(body.from);
  const spanMs = exact || axis === 'latitude' ? 0 : (body.span_s ?? 0) * 1000;
  const wantBodies = body.series.includes('bodies');
  const wantHouses = body.series.includes('houses');

  // SPEC 12.4: the Western sky is computed for the years 1000 to 3000.
  if (fromMs < WESTERN_SPAN_MS.from || fromMs + spanMs >= WESTERN_SPAN_MS.to)
    throw problem(
      'DATE_OUT_OF_RANGE',
      'The Western sky is computed for the years 1000 to 3000 only; a window outside them is not served.',
      '/body/from',
    );

  // The person's own chart settings and pack, then the request's overrides (each from an enumeration, the bodies from the pack).
  const effective: ProviderOptions = {
    ...skyOptions(chartOptionsFor(app, 'western-astrology', s)),
    ...defined(body.options),
  };
  let o: ReturnType<typeof resolveWesternOptions>;
  let bodies: BackendBody[];
  try {
    o = resolveWesternOptions(effective);
    bodies = westernBackendBodies(effective);
  } catch (e) {
    if (e instanceof ChartError) throw problem(e.code, e.message, '/body/options');
    throw e;
  }
  const ayanamsa: Ayanamsa | null = o.zodiac === 'sidereal' ? o.ayanamsa : null;
  const backend = getEphemerisBackend();
  const jd0 = julianDay(fromMs);
  if (ayanamsa && backend.ayanamsa(jd0, ayanamsa) === null)
    throw problem(
      'EPHEMERIS_UNAVAILABLE',
      'The sidereal zodiac needs the Swiss Ephemeris backend, which is not loaded.',
      '/body/options/zodiac',
    );

  // ---- the plan: nodes first, counted before anything is allocated or computed
  const spanDays = spanMs / DAY_MS;
  const blocks = wantBodies ? bodyBlocks(bodies, jd0, spanDays) : [];
  const place = body.place;
  let houseNodes = 0;
  let houseStep = 0;
  if (wantHouses && place) {
    if (exact) houseNodes = 1;
    else if (axis === 'latitude') houseNodes = LATITUDE_NODES;
    else if (axis === 'date') houseNodes = Math.floor(spanMs / DAY_MS) + 1;
    else {
      if (spanMs > LEARN_LIMITS.house_hours * 3_600_000)
        throw problem(
          'WINDOW_TOO_LARGE',
          `Houses along time are served for at most ${LEARN_LIMITS.house_hours} hours; use a date axis for longer.`,
          '/body/span_s',
        );
      houseStep = houseStepMinutes(place.lat) / 1440;
      houseNodes = gridCount(spanDays, houseStep);
    }
  }
  const calls = blocks.reduce((n, b) => n + b.t.length * b.bodies.length, 0) + houseNodes;
  const numbers =
    blocks.reduce((n, b) => n + b.t.length * (1 + 2 * b.bodies.length), 0) +
    houseNodes * (1 + SKY_HOUSE_SERIES.length);
  if (calls > LEARN_LIMITS.swiss_calls || numbers > LEARN_LIMITS.numbers)
    throw problem(
      'WINDOW_TOO_LARGE',
      `The window needs ${calls} ephemeris calls and ${numbers} numbers; at most ${LEARN_LIMITS.swiss_calls} and ${LEARN_LIMITS.numbers} are served. Ask for a shorter window or fewer bodies.`,
      '/body/span_s',
    );

  const key = cacheKey([
    'window',
    fromMs,
    spanMs,
    exact,
    axis,
    [...body.series].sort(),
    place ? [place.lat, place.lon] : null,
    tz,
    [
      backend.id,
      backend.version,
      backend.data,
      backend.files ?? [],
      backend.degraded?.reason ?? null,
    ],
    [
      o.house_system,
      o.node,
      o.lilith,
      o.zodiac,
      ayanamsa,
      o.extra_bodies,
      effective.chart_pack ?? null,
    ],
    bodies,
  ]);
  const zoneDays = axis === 'date' || spanDays > 1 ? Math.ceil(spanDays) : 0;
  const cost = calls * COST.swiss_call + zoneDays * COST.zone_day;

  return serve(req, key, cost, async () => {
    const pace = pacer();
    const out: SkyWindow = {
      backend: { id: backend.id, version: backend.version, data: backend.data },
      options: {
        house_system: o.house_system,
        node: o.node,
        lilith: o.lilith,
        zodiac: o.zodiac,
        ayanamsa,
        extra_bodies: o.extra_bodies,
        pack: effective.chart_pack ?? null,
        bodies,
      },
      tz,
      axis,
      exact,
      offsets: zoneOffsets(tz, fromMs, fromMs + spanMs),
    };
    if (wantBodies) {
      const done: { t: number[]; series: Record<string, SkyBodySeries> }[] = [];
      const unavailable: { body: string; reason: Extract<BodyNodes, { ok: false }>['reason'] }[] =
        [];
      for (const blk of blocks) {
        const series: Record<string, SkyBodySeries> = {};
        for (const b of blk.bodies) {
          const r = sampleBody(backend, b, blk.t, ayanamsa);
          if (r.ok) series[b] = packBody(r, exact);
          else unavailable.push({ body: b, reason: r.reason });
          await pace(blk.t.length);
        }
        if (Object.keys(series).length) done.push({ t: blk.t, series });
      }
      out.bodies = { blocks: done, unavailable };
    }
    if (wantHouses && place)
      out.houses = await housesBlock(
        {
          backend,
          system: o.house_system,
          ayanamsa,
          place,
          axis,
          exact,
          tz,
          fromMs,
          jd0,
          nodes: houseNodes,
          step: houseStep,
        },
        pace,
      );
    return out;
  });
}

interface HousePlan {
  backend: EphemerisBackend;
  system: HouseSystem;
  ayanamsa: Ayanamsa | null;
  place: { lat: number; lon: number };
  axis: 'time' | 'date' | 'latitude';
  exact: boolean;
  tz: string;
  fromMs: number;
  jd0: number;
  /** Node count and, along time, the step in days. */
  nodes: number;
  step: number;
}

/** The houses block: the nodes of the axis, asked of the backend in slices, then packed. */
async function housesBlock(p: HousePlan, pace: (n: number) => Promise<void>): Promise<SkyHouses> {
  const { place, jd0 } = p;
  let t: number[];
  let qs: HouseQuery[];
  if (p.exact) {
    t = [jd0];
    qs = [{ jd: jd0, lat: place.lat, lon: place.lon }];
  } else if (p.axis === 'latitude') {
    t = Array.from({ length: LATITUDE_NODES }, (_, k) => LATITUDE_FROM_DEG + k * LATITUDE_STEP_DEG);
    qs = t.map((lat) => ({ jd: jd0, lat, lon: place.lon }));
  } else {
    t =
      p.axis === 'date'
        ? localDays(p.tz, p.fromMs, p.nodes).map(julianDay)
        : Array.from({ length: p.nodes }, (_, k) => jd0 + k * p.step);
    qs = t.map((jd) => ({ jd, lat: place.lat, lon: place.lon }));
  }
  const acc: Extract<HouseNodes, { ok: true }> = {
    ok: true,
    cols: SKY_HOUSE_SERIES.map((): number[] => []),
    used: [],
    mode: [],
  };
  for (let i = 0; i < qs.length; i += LEARN_LIMITS.slice_calls) {
    const r = sampleHouses(
      p.backend,
      qs.slice(i, i + LEARN_LIMITS.slice_calls),
      p.system,
      p.ayanamsa,
    );
    if (!r.ok) return { status: 'unavailable', reason: r.reason };
    r.cols.forEach((c, j) => {
      acc.cols[j]?.push(...c);
    });
    acc.used.push(...r.used);
    acc.mode.push(...r.mode);
    await pace(r.used.length);
  }
  return packHouses(t, acc, { exact: p.exact, snap: p.axis === 'date' });
}

// ---------------------------------------------------------------- flow

/** The birth the lab typed, as the providers take it. No time is `date_only` (read at noon: the providers' own rule for a birth without a time). */
function birthOf(b: LearnFlowBody['birth']): EntityBirth {
  return {
    datetime: zonedTimestamp(`${b.date}T${b.time ?? '12:00'}:00`, b.tz),
    tz: b.tz,
    time_known: b.time ? 'exact' : 'date_only',
    calendar: 'solar',
    ...(b.place ? { location: { lat: b.place.lat, lon: b.place.lon } } : {}),
  };
}

async function flow(body: LearnFlowBody, req: Req): Promise<Response> {
  const app = req.app;
  const s = await chartSource(app, uid(req));
  // The person's own settings and school decide the options; the request may only say which zone the instants are read on.
  const opts = {
    ...chartOptionsFor(app, body.chart, s),
    ...(body.as_of_tz ? { as_of_tz: body.as_of_tz } : {}),
  };
  const { chart_data: _pack, ...optsKey } = opts;
  const at = body.at ?? [];
  const key = cacheKey([
    'flow',
    body.chart,
    body.birth,
    body.gender ?? null,
    s.tz,
    body.at ?? null,
    body.axis ?? null,
    LIB_VERSIONS,
    optsKey,
  ]);
  const ziwei = body.chart === 'ziwei';
  const cost = body.axis
    ? COST.ziwei_chart * 3
    : ziwei
      ? COST.ziwei_chart + at.length * COST.ziwei_instant
      : COST.bazi_chart + at.length * COST.bazi_instant;

  return serve(req, key, cost, async () => {
    try {
      const chartOf = { tz: s.tz, birth: birthOf(body.birth), gender: body.gender ?? null };
      if (body.axis)
        return {
          chart: 'ziwei',
          axis: await ziweiAxis(chartOf, body.axis, opts),
        } satisfies LearnFlow;
      if (ziwei)
        return {
          chart: 'ziwei',
          flow: await ziweiFlow(chartOf, at, opts, yieldLoop),
        } satisfies LearnFlow;
      return { chart: 'bazi', flow: baziFlow(chartOf, at, opts) } satisfies LearnFlow;
    } catch (e) {
      return refuse(req, 'POST /api/learn/flow', e);
    }
  });
}

export const learnHandlers = {
  'POST /api/learn/sky-window': ({ body }, req) =>
    skyWindow(body, req).catch((e) => refuse(req, 'POST /api/learn/sky-window', e)),
  'POST /api/learn/flow': ({ body }, req) => flow(body, req),
} satisfies Partial<Handlers>;
