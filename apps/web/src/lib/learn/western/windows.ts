// The windows the lab holds, and how it asks for them (plan 6.2): ONE request in flight, an AbortController for the one that is no
// longer needed, a small in-memory memo (never stored), a pause before the same failing request is sent again, and a 429 that waits
// as long as the server said. No Svelte, no clock of its own: the lab gives it `fetch` and a `Clock`.
import type { SkyWindowRequest } from '@seshatlas/core';
import type { Clock } from '../clock.js';
import { WindowSky } from './sky.js';
import type { FetchError, WindowFetcher } from './window-client.js';

export type Kind = 'time' | 'date' | 'latitude' | 'exact';

export const MEMO_SIZE = 8;
/** A request that failed is not sent again for this long, unless the person asks (a lab that is offline must not loop). */
export const RETRY_AFTER_FAILURE_MS = 5000;

export class SkyWindows {
  /** One slot per kind: the newest window of that kind. */
  readonly slots: Partial<Record<Kind, WindowSky>> = {};
  error: FetchError | undefined;
  /** Requests sent (a memo hit is not one). A test reads these. */
  sent: { kind: Kind; req: SkyWindowRequest }[] = [];
  private flying:
    | { key: string; kind: Kind; controller: AbortController; fromMs: number; toMs: number }
    | undefined;
  private readonly memo = new Map<string, WindowSky>();
  private readonly failed = new Map<string, number>();
  private cancelRetry: (() => void) | undefined;

  constructor(
    private readonly fetchIt: WindowFetcher,
    private readonly clock: Clock,
    private readonly changed: () => void,
  ) {}

  get busy(): boolean {
    return this.flying !== undefined;
  }
  /** What is on its way, if anything, and the instants it will cover (a window along time or dates; one instant for the rest). */
  get inFlight(): { kind: Kind; key: string; fromMs: number; toMs: number } | undefined {
    const f = this.flying;
    return f && { kind: f.kind, key: f.key, fromMs: f.fromMs, toMs: f.toMs };
  }

  /** The windows of these kinds that exist, in this order. */
  sources(kinds: readonly Kind[]): WindowSky[] {
    return kinds.flatMap((k) => (this.slots[k] ? [this.slots[k] as WindowSky] : []));
  }

  private install(kind: Kind, sky: WindowSky) {
    this.slots[kind] = sky;
    this.error = undefined;
    this.changed();
  }

  /** Ask for a window. Nothing is sent when the same one is loaded, in flight, in the memo or has just failed. */
  request(kind: Kind, req: SkyWindowRequest, fromMs: number): void {
    const key = JSON.stringify(req);
    if (this.slots[kind]?.req && JSON.stringify(this.slots[kind]?.req) === key) return;
    if (this.flying?.key === key) return;
    const hit = this.memo.get(key);
    if (hit) {
      this.memo.delete(key);
      this.memo.set(key, hit);
      this.install(kind, hit);
      return;
    }
    const last = this.failed.get(key);
    if (last !== undefined && this.clock.now() - last < RETRY_AFTER_FAILURE_MS) return;
    this.cancel();
    const controller = new AbortController();
    this.flying = {
      key,
      kind,
      controller,
      fromMs,
      toMs: fromMs + (req.span_s ?? 0) * 1000,
    };
    this.sent.push({ kind, req });
    this.changed();
    void this.fetchIt(req, controller.signal).then(
      (r) => {
        if (controller.signal.aborted) return;
        this.flying = undefined;
        if (r.ok) {
          const sky = new WindowSky(req, r.window, fromMs);
          this.memo.set(key, sky);
          if (this.memo.size > MEMO_SIZE) this.memo.delete(this.memo.keys().next().value as string);
          this.failed.delete(key);
          this.install(kind, sky);
          return;
        }
        this.error = r.error;
        if (r.error.kind === 'rate_limited') {
          this.cancelRetry = this.clock.after(r.error.retryAfterS * 1000, () => {
            this.cancelRetry = undefined;
            this.request(kind, req, fromMs);
          });
        } else this.failed.set(key, this.clock.now());
        this.changed();
      },
      () => {
        // An abort (the request was replaced) or a failure of the fetcher itself: the next need asks again.
        if (controller.signal.aborted) return;
        this.flying = undefined;
        this.error = { kind: 'offline' };
        this.failed.set(key, this.clock.now());
        this.changed();
      },
    );
  }

  /** Drop the request in flight (a newer need replaced it) and any wait for a 429. */
  cancel(): void {
    this.cancelRetry?.();
    this.cancelRetry = undefined;
    if (this.flying) {
      this.flying.controller.abort();
      this.flying = undefined;
    }
  }

  /** Forget that requests failed, so the next need asks again (the "Try again" button). */
  retryNow(): void {
    this.failed.clear();
    this.error = undefined;
    this.changed();
  }

  /** Forget the window of a kind (its place or options no longer fit). */
  drop(kind: Kind): void {
    delete this.slots[kind];
  }

  destroy(): void {
    this.cancel();
  }
}
