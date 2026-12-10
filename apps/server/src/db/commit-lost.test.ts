// A connection lost at the instant of COMMIT (ADR-0155 decision 3): the transaction may or may not have committed, and nothing can
// ask the server any more. The driver says so with its own kind, `outcome_unknown`, which is not retryable, and the HTTP boundary
// answers 503 OUTCOME_UNKNOWN without Retry-After ("check before you try again"), never the outage's "try again in a moment".
// The fault is injected under the facade: the client's COMMIT throws ECONNRESET, before it is sent or after the server committed.
import { PROBLEM_CONTENT_TYPE, Problem } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import pg from 'pg';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../log.js';
import { type TestServer, testServer } from '../test/harness.js';
import { backend } from './backend.js';
import { DbError, isRetryable } from './exec.js';
import { tombstones } from './schema.js';

let s: TestServer | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  await s?.close();
  s = undefined;
});

const reset = () => Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });

/** The next COMMIT on any pooled client throws ECONNRESET: `before` it reaches the server, or `after` the server committed. */
function loseNextCommit(when: 'before' | 'after'): { fired: () => boolean } {
  const real = pg.Client.prototype.query;
  let fired = false;
  vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
    this: pg.Client,
    ...args: unknown[]
  ) {
    const call = () => (real as (...a: unknown[]) => unknown).apply(this, args);
    if (fired || args[0] !== 'COMMIT') return call() as never;
    fired = true;
    if (when === 'before') return Promise.reject(reset()) as never;
    return (call() as Promise<unknown>).then(() => {
      throw reset();
    }) as never;
  });
  return { fired: () => fired };
}

const row = (id: string) => ({
  id,
  record_type: 'probe',
  record_id: id,
  purged_at: '2026-12-10T00:00:00Z',
  user_id: null,
});

describe.skipIf(backend !== 'pg')('a connection lost at COMMIT on PostgreSQL', () => {
  it.each([
    ['before the server received it: nothing was written', 'before', 0],
    ['after the server committed: the row is there', 'after', 1],
  ] as const)('is outcome_unknown, not retryable, %s', async (_what, when, kept) => {
    s = await testServer();
    const db = s.ctx.db;
    const lost = loseNextCommit(when);
    const error = await db
      .tx(async (tx) => {
        await tx.exec(tx.insert(tombstones).values(row('commit-lost')));
      })
      .then(
        () => undefined,
        (e: unknown) => e,
      );
    expect(lost.fired()).toBe(true);
    expect(error).toBeInstanceOf(DbError);
    expect(error).toMatchObject({ kind: 'outcome_unknown', code: 'ECONNRESET', backend: 'pg' });
    expect(isRetryable(error)).toBe(false);
    vi.restoreAllMocks();
    const found = await db.rows(
      db.select().from(tombstones).where(eq(tombstones.id, 'commit-lost')),
    );
    expect(found).toHaveLength(kept);
    // the facade is whole again: the next transaction commits
    await db.tx(async (tx) => {
      await tx.exec(tx.insert(tombstones).values(row('commit-after')));
    });
    expect(
      await db.rows(db.select().from(tombstones).where(eq(tombstones.id, 'commit-after'))),
    ).toHaveLength(1);
  });

  it('a statement that loses its connection is still an outage (`unavailable`): only COMMIT leaves the outcome open', async () => {
    s = await testServer();
    const real = pg.Client.prototype.query;
    let fired = false;
    vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
      this: pg.Client,
      ...args: unknown[]
    ) {
      const text = typeof args[0] === 'string' ? args[0] : (args[0] as { text?: string }).text;
      if (!fired && /^insert/i.test(text ?? '')) {
        fired = true;
        return Promise.reject(reset()) as never;
      }
      return (real as (...a: unknown[]) => unknown).apply(this, args) as never;
    });
    const db = s.ctx.db;
    await expect(
      db.tx(async (tx) => {
        await tx.exec(tx.insert(tombstones).values(row('statement-lost')));
      }),
    ).rejects.toMatchObject({ kind: 'unavailable', code: 'ECONNRESET' });
    expect(fired).toBe(true);
  });
});

describe('the answer to an unknown outcome', () => {
  const lines: Record<string, unknown>[] = [];

  it('is a 503 OUTCOME_UNKNOWN without Retry-After, and the log keeps the DbError', async () => {
    lines.length = 0;
    const log = createLogger('info', {
      write: (m: string) => void lines.push(JSON.parse(m) as Record<string, unknown>),
    });
    s = await testServer({}, { log });
    await s.client.setup();
    const lost = new DbError({
      kind: 'outcome_unknown',
      code: 'ECONNRESET',
      backend: 'pg',
      message: 'The connection to PostgreSQL was lost during COMMIT.',
    });
    // every way the facade runs a statement fails as a COMMIT that lost its connection would
    const db = s.ctx.db as unknown as Record<string, (...args: unknown[]) => unknown>;
    for (const method of ['row', 'rows', 'exec', 'rawRow', 'rawRows', 'rawExec', 'tx'])
      vi.spyOn(db, method).mockRejectedValue(lost);
    const res = await s.client.get('/api/settings');
    vi.restoreAllMocks();
    expect(res.status).toBe(503);
    expect(res.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
    expect(res.headers.get('retry-after')).toBeNull(); // a retry may save twice: nothing invites one
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = Problem.parse(await res.json());
    expect(body.code).toBe('OUTCOME_UNKNOWN');
    expect(body.title).toMatch(/may or may not have been saved/);
    expect(body.errors ?? []).toEqual([]);
    const warned = lines.filter((l) => /outcome is unknown/.test(String(l.msg)));
    expect(warned).toHaveLength(1);
    expect(warned[0]).toMatchObject({ err: { kind: 'outcome_unknown', code: 'ECONNRESET' } });
  });
});
