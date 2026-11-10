// Tests only: a lab on a fake clock, a fake frame host and a fake server that answers with the recorded windows.
import {
  julianDay,
  makeAngleSeries,
  SKY_HOUSE_SERIES,
  type SkyWindow,
  type SkyWindowRequest,
  sampleAngleSeries,
} from '@seshatlas/core';
import { FakeClock } from '../fake-clock.js';
import type { FrameHost } from '../frame-loop.js';
import { manualVisibility } from '../visibility.js';
import { type LabDeps, WesternLab } from './lab.svelte.js';
import { type FixtureName, fixture } from './test-fixtures.js';
import type { FetchResult, WindowFetcher } from './window-client.js';

/** Frames are run by hand. */
export class Frames implements FrameHost {
  private next = 1;
  private cbs = new Map<number, (t: number) => void>();
  ts = 0;
  raf(cb: (t: number) => void): number {
    const id = this.next++;
    this.cbs.set(id, cb);
    return id;
  }
  caf(id: number): void {
    this.cbs.delete(id);
  }
  get waiting(): number {
    return this.cbs.size;
  }
  /** Run the frames that are due, up to `max` of them, `dt` ms apart. */
  run(max = 10, dt = 16): number {
    let n = 0;
    while (this.cbs.size && n < max) {
      const batch = [...this.cbs];
      this.cbs.clear();
      this.ts += dt;
      for (const [, cb] of batch) cb(this.ts);
      n++;
    }
    return n;
  }
}

export interface Sent {
  req: SkyWindowRequest;
  signal: AbortSignal;
}

/**
 * An exact answer for any instant: the recorded time window read at that instant, one node per series. (The recorded exact window is for
 * one instant only; the lab asks for whatever instant the test moved to.)
 */
export function exactAnswer(req: SkyWindowRequest): SkyWindow {
  const rec = fixture('sandbox-time').window;
  const jd = julianDay(Date.parse(req.from));
  const blocks = (rec.bodies?.blocks ?? []).map((b) => ({
    t: [jd],
    series: Object.fromEntries(
      Object.entries(b.series).map(([name, s]) => {
        const made = makeAngleSeries({
          t: b.t,
          lon: s.lon,
          speed: s.speed,
          breaks: b.t.map(() => false),
        });
        const r = made.ok ? sampleAngleSeries(made.series, jd) : undefined;
        return [
          name,
          { lon: [r?.ok ? r.lon : 0], speed: [r?.ok ? r.speed : 0], breaks: [], modes: [] },
        ];
      }),
    ),
  }));
  const h = rec.houses?.status === 'ok' ? rec.houses : undefined;
  const houses =
    h && req.series.includes('houses')
      ? {
          status: 'ok' as const,
          t: [jd],
          snap: false,
          used: [{ from: 0, system: h.used[0]?.system ?? 'placidus' }],
          series: Object.fromEntries(
            SKY_HOUSE_SERIES.map((name) => {
              const made = makeAngleSeries({
                t: h.t,
                lon: (h.series[name] as { lon: number[] }).lon,
                breaks: h.t.map(() => false),
              });
              const r = made.ok ? sampleAngleSeries(made.series, jd) : undefined;
              return [name, { lon: [r?.ok ? r.lon : 0], breaks: [] }];
            }),
          ),
        }
      : undefined;
  return {
    ...rec,
    exact: true,
    axis: 'time',
    offsets: rec.offsets.slice(0, 1),
    bodies: { blocks, unavailable: [] },
    ...(houses ? { houses } : {}),
  };
}

export function fixtureFor(req: SkyWindowRequest): FixtureName {
  if (req.exact) return 'sandbox-exact';
  if (req.axis === 'latitude') return 'sandbox-latitude';
  if (req.axis === 'date') return 'sandbox-date';
  return 'sandbox-time';
}

/** A server that answers each request with the recorded window of its kind, one microtask later, and keeps what it was asked. */
export function fakeServer(answer?: (req: SkyWindowRequest) => FetchResult | undefined) {
  const sent: Sent[] = [];
  const fetcher: WindowFetcher = async (req, signal) => {
    sent.push({ req, signal });
    await Promise.resolve();
    return (
      answer?.(req) ?? {
        ok: true,
        window: req.exact ? exactAnswer(req) : fixture(fixtureFor(req)).window,
      }
    );
  };
  const count = (kind: 'exact' | 'time' | 'date' | 'latitude') =>
    sent.filter(({ req }) =>
      kind === 'exact'
        ? req.exact
        : kind === 'time'
          ? !req.exact && (req.axis ?? 'time') === 'time'
          : !req.exact && req.axis === kind,
    ).length;
  return { sent, fetcher, count };
}

export const flush = async (n = 4) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};

/** 2026-03-01 12:00:00 UTC: inside every recorded window, and the instant of the recorded exact answer. */
export const NOON = Date.UTC(2026, 2, 1, 12);

export function makeLab(
  over: Partial<LabDeps> & { answer?: Parameters<typeof fakeServer>[0]; start?: number } = {},
) {
  const clock = new FakeClock(over.start ?? NOON);
  const frames = new Frames();
  const visibility = manualVisibility();
  const server = fakeServer(over.answer);
  const lab = new WesternLab({
    clock,
    fetch: server.fetcher,
    frameHost: frames,
    visibility,
    viewerZone: 'Asia/Kuala_Lumpur',
    motion: { reduced: false } as never,
    ...over,
  });
  /** Frames and microtasks until nothing more happens. */
  const settleAll = async (rounds = 6) => {
    for (let i = 0; i < rounds; i++) {
      frames.run();
      await flush();
    }
  };
  return { lab, clock, frames, visibility, server, settleAll };
}
