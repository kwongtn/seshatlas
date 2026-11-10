// Test helpers only (nothing in the app imports this file): real flows from the core provider for the sandbox person and a fake `FlowFetcher`
// that answers like the route does (the provider output, as JSON) and counts what it was asked. Real data, not hand-made fixtures, so the lab
// is tested against the shapes the server really sends.
import {
  type BaziFlow,
  type BaziFlowChart,
  type BaziFlowOptions,
  baziFlow,
  epochMs,
  type LearnFlowBody,
  toOffsetTimestamp,
  zonedTimestamp,
} from '@seshatlas/core';
import type { FlowFetcher } from './flow-client.js';

/** The zone the fake server uses as the person's own (`chart.tz`); the lab always sends `as_of_tz` explicitly. */
export const OWNER_TZ = 'Asia/Shanghai';

export const chartOf = (body: Pick<LearnFlowBody, 'birth' | 'gender'>): BaziFlowChart => ({
  tz: OWNER_TZ,
  birth: {
    datetime: zonedTimestamp(`${body.birth.date}T${body.birth.time ?? '12:00'}:00`, body.birth.tz),
    tz: body.birth.tz,
    time_known: body.birth.time ? 'exact' : 'date_only',
    ...(body.birth.place ? { location: body.birth.place } : {}),
  },
  gender: body.gender ?? null,
});

/** The sandbox person's birth as the request body the lab sends. */
export const sampleBody = (
  patch: Partial<LearnFlowBody['birth']> = {},
  asOf = OWNER_TZ,
): Pick<LearnFlowBody, 'chart' | 'birth' | 'gender' | 'as_of_tz'> => ({
  chart: 'bazi',
  birth: { date: '1990-03-15', time: '08:30', tz: 'Asia/Shanghai', ...patch },
  gender: 'female',
  as_of_tz: asOf,
});

/** A real flow for the sandbox person at the given instants (epoch ms), read on `asOf`, as the browser receives it (through JSON). */
export function realFlow(
  at: number[],
  asOf = OWNER_TZ,
  body = sampleBody({}, asOf),
  opts: BaziFlowOptions = {},
): BaziFlow {
  const flow = baziFlow(
    chartOf(body),
    at.map((m) => toOffsetTimestamp(m, asOf)),
    { ...opts, as_of_tz: asOf },
  );
  return JSON.parse(JSON.stringify(flow)) as BaziFlow;
}

export interface FakeServer {
  fetch: FlowFetcher;
  /** What was asked, in order. */
  log: LearnFlowBody[];
  readonly calls: number;
  /** Instants asked for, in epoch ms, per request. */
  readonly atCalls: number[][];
  /** Make calls fail like the network or the server. */
  fail: ((body: LearnFlowBody) => Awaited<ReturnType<FlowFetcher>> | undefined) | undefined;
}

/** Answers like `POST /api/learn/flow`: the provider output, as JSON, for the birth in the body, with the person's options. */
export function fakeServer(opts: BaziFlowOptions = {}): FakeServer {
  const server: FakeServer = {
    fail: undefined,
    log: [],
    atCalls: [],
    get calls() {
      return server.log.length;
    },
    fetch: async (body) => {
      server.log.push(body);
      const bad = server.fail?.(body);
      if (bad) return bad;
      const at = body.at ?? [];
      server.atCalls.push(at.map(epochMs));
      try {
        const flow = baziFlow(chartOf(body), at, { ...opts, as_of_tz: body.as_of_tz });
        return { ok: true, flow: JSON.parse(JSON.stringify(flow)) as BaziFlow };
      } catch (e) {
        const code = (e as { code?: string }).code ?? 'server';
        return { ok: false, error: { kind: 'typed', code, status: 422 } };
      }
    },
  };
  return server;
}
