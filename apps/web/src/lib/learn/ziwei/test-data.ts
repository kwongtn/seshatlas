// Test helpers only (nothing in the app imports this file): real flows and unit lists from the core providers for the sandbox person, a
// fake `FlowFetcher` that answers like the route does (the provider output, as JSON) and counts what it was asked. Real data, not
// hand-made fixtures, so the lab is tested against the shapes the server really sends.
import {
  epochMs,
  type LearnFlowBody,
  toOffsetTimestamp,
  type ZiweiFlow,
  type ZiweiFlowChart,
  ziweiAxis,
  ziweiFlow,
  zonedTimestamp,
} from '@seshatlas/core';
import { SHICHEN_TIME } from '../sandbox.js';
import type { FlowFetcher } from './flow-client.js';

/** The zone the fake server uses as the person's own (`chart.tz`); the lab always sends `as_of_tz` explicitly. */
export const OWNER_TZ = 'Asia/Shanghai';

export const chartOf = (body: Pick<LearnFlowBody, 'birth' | 'gender'>): ZiweiFlowChart => ({
  tz: OWNER_TZ,
  birth: {
    datetime: zonedTimestamp(`${body.birth.date}T${body.birth.time ?? '12:00'}:00`, body.birth.tz),
    tz: body.birth.tz,
    time_known: 'exact',
    ...(body.birth.place ? { location: body.birth.place } : {}),
  },
  gender: body.gender ?? null,
});

const cache = new Map<string, unknown>();
const once = async <T>(key: unknown, make: () => Promise<T>): Promise<T> => {
  const k = JSON.stringify(key);
  if (!cache.has(k)) cache.set(k, JSON.stringify(await make()));
  return JSON.parse(cache.get(k) as string) as T;
};

/** The sandbox person's birth as the request body the lab sends. */
export const sampleBody = (
  patch: Partial<LearnFlowBody['birth']> = {},
  asOf = OWNER_TZ,
): Pick<LearnFlowBody, 'chart' | 'birth' | 'gender' | 'as_of_tz'> => ({
  chart: 'ziwei',
  birth: { date: '1990-03-15', time: SHICHEN_TIME[4], tz: 'Asia/Shanghai', ...patch },
  gender: 'female',
  as_of_tz: asOf,
});

/** A real flow for the sandbox person at the given instants (epoch ms), read on `asOf`. */
export function realFlow(
  at: number[],
  asOf = OWNER_TZ,
  body = sampleBody({}, asOf),
): Promise<ZiweiFlow> {
  return once(['flow', body, at], () =>
    ziweiFlow(
      chartOf(body),
      at.map((m) => toOffsetTimestamp(m, asOf)),
      { as_of_tz: asOf },
    ),
  );
}

export interface FakeServer {
  fetch: FlowFetcher;
  /** What was asked, in order. */
  log: LearnFlowBody[];
  readonly items: number;
  readonly axes: number;
  /** Instants asked for in `at` requests, in epoch ms, per request. */
  readonly atCalls: number[][];
  /** Make the next calls fail like the network or the server. */
  fail?: (body: LearnFlowBody) => Awaited<ReturnType<FlowFetcher>> | undefined;
}

/** Answers like `POST /api/learn/flow`: the provider output, as JSON, for the birth in the body. */
export function fakeServer(): FakeServer {
  const log: LearnFlowBody[] = [];
  const server: FakeServer = {
    log,
    atCalls: [],
    get items() {
      return log.filter((b) => b.at).length;
    },
    get axes() {
      return log.filter((b) => b.axis).length;
    },
    fetch: async (body, signal) => {
      log.push(body);
      if (body.at) server.atCalls.push(body.at.map(epochMs));
      const failed = server.fail?.(body);
      if (failed) return failed;
      await Promise.resolve();
      if (signal.aborted) throw new DOMException('aborted', 'AbortError');
      const chart = chartOf(body);
      const opts = body.as_of_tz ? { as_of_tz: body.as_of_tz } : {};
      try {
        if (body.axis) {
          const axis = await once(['axis', body.birth, body.gender, body.as_of_tz, body.axis], () =>
            ziweiAxis(chart, body.axis as never, opts),
          );
          return { ok: true, axis };
        }
        const flow = await once(['flow', body.birth, body.gender, body.as_of_tz, body.at], () =>
          ziweiFlow(chart, body.at ?? [], opts),
        );
        return { ok: true, flow };
      } catch (e) {
        const code = (e as { code?: string }).code ?? 'INTERNAL';
        return { ok: false, error: { kind: 'typed', code, status: 422 } };
      }
    },
  };
  return server;
}
