// A small in-memory LRU of serialised learners' responses (ADR-0094), per process. It holds the answer to a request that the same
// session is likely to repeat (a prefetch, a settle at the same instant, a scrub back and forth), keyed by a hash of the request,
// the backend version and the effective options. The value is the response text, so a hit is the same bytes as the miss.
// Birth data is part of a flow request: the key is a hash, nothing is written to disk, and the cache is gone with the process.
import { createHash } from 'node:crypto';
import type { AppContext } from '../context.js';

export class ResponseCache {
  private readonly entries = new Map<string, string>();
  private bytes = 0;

  constructor(
    private readonly maxEntries = 32,
    private readonly maxBytes = 16 * 1024 * 1024,
  ) {}

  get(key: string): string | undefined {
    const v = this.entries.get(key);
    if (v === undefined) return undefined;
    this.entries.delete(key); // re-insert: Map order is least-recently-used first
    this.entries.set(key, v);
    return v;
  }

  set(key: string, value: string): void {
    if (value.length > this.maxBytes / 2) return;
    this.bytes -= this.entries.get(key)?.length ?? 0;
    this.entries.delete(key);
    this.entries.set(key, value);
    this.bytes += value.length;
    while (this.entries.size > this.maxEntries || this.bytes > this.maxBytes) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.bytes -= this.entries.get(oldest)?.length ?? 0;
      this.entries.delete(oldest);
    }
  }

  get size() {
    return this.entries.size;
  }
}

const caches = new WeakMap<AppContext, ResponseCache>();
/** The cache of this server (one per context, so tests do not share). */
export function learnCache(app: AppContext): ResponseCache {
  const hit = caches.get(app);
  if (hit) return hit;
  const c = new ResponseCache();
  caches.set(app, c);
  return c;
}

/** Key of a request: everything the answer depends on, hashed. */
export const cacheKey = (parts: readonly unknown[]): string =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex');
