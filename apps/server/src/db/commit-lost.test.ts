// A connection lost at the instant of COMMIT (ADR-0155 decision 3), or after a write outside a transaction was sent (review R4 B2):
// the change may or may not have committed, and nothing can ask the server any more. The driver says so with its own kind,
// `outcome_unknown`, which is not retryable, and the HTTP boundary answers 503 OUTCOME_UNKNOWN without Retry-After ("check before you
// try again"), never the outage's "try again in a moment". The fault is injected under the facade: the client's statement throws
// ECONNRESET, before it is sent or after the server ran it; a pool that cannot hand out a client fails before anything is sent.
import { PROBLEM_CONTENT_TYPE, Problem, type ReadingDetail } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import pg from 'pg';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../log.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { backend } from './backend.js';
import { DbError, isRetryable } from './exec.js';
import { predictions, tombstones } from './schema.js';

let s: TestServer | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  await s?.close();
  s = undefined;
});

const reset = () => Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });
const textOf = (q: unknown) =>
  typeof q === 'string' ? q : ((q as { text?: string } | null)?.text ?? '');

/**
 * The next statement on any pooled client whose text `match`es throws ECONNRESET: `before` it reaches the server, or `after` the
 * server ran it (and, outside a transaction, committed it). Both call forms of `pg`, the promise and the callback that `pool.query`
 * uses, so that the same fault also runs against the driver before review R4.
 */
function loseNext(
  match: (text: string) => boolean,
  when: 'before' | 'after',
): { fired: () => boolean } {
  const real = pg.Client.prototype.query;
  let fired = false;
  vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
    this: pg.Client,
    ...args: unknown[]
  ) {
    const cb = typeof args.at(-1) === 'function' ? (args.pop() as Callback) : undefined;
    const call = () => (real as (...a: unknown[]) => Promise<unknown>).apply(this, args);
    let out: Promise<unknown>;
    if (fired || !match(textOf(args[0]))) out = call();
    else {
      fired = true;
      out =
        when === 'before'
          ? Promise.reject(reset())
          : call().then(() => {
              throw reset();
            });
    }
    if (!cb) return out as never;
    out.then((r) => cb(undefined, r), cb);
    return undefined as never;
  });
  return { fired: () => fired };
}
type Callback = (e: unknown, r?: unknown) => void;
const loseNextCommit = (when: 'before' | 'after') => loseNext((t) => t === 'COMMIT', when);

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

  it('a statement inside a transaction that loses its connection is an outage (`unavailable`): the transaction never committed', async () => {
    s = await testServer();
    const lost = loseNext((t) => /^insert/i.test(t), 'after');
    const db = s.ctx.db;
    await expect(
      db.tx(async (tx) => {
        await tx.exec(tx.insert(tombstones).values(row('statement-lost')));
      }),
    ).rejects.toMatchObject({ kind: 'unavailable', code: 'ECONNRESET' });
    expect(lost.fired()).toBe(true);
    vi.restoreAllMocks();
    expect(
      await db.rows(db.select().from(tombstones).where(eq(tombstones.id, 'statement-lost'))),
    ).toHaveLength(0);
  });
});

describe.skipIf(backend !== 'pg')(
  'a statement outside a transaction on PostgreSQL (review R4 B2)',
  () => {
    const isInsertInto = (table: string) => (t: string) => t.startsWith(`insert into "${table}"`);

    it('is outcome_unknown when a write loses its connection after the server ran it: it committed on its own', async () => {
      s = await testServer();
      const db = s.ctx.db;
      const lost = loseNext(isInsertInto('tombstones'), 'after');
      const error = await db.exec(db.insert(tombstones).values(row('alone-lost'))).then(
        () => undefined,
        (e: unknown) => e,
      );
      expect(lost.fired()).toBe(true);
      expect(error).toBeInstanceOf(DbError);
      expect(error).toMatchObject({ kind: 'outcome_unknown', code: 'ECONNRESET', backend: 'pg' });
      expect(isRetryable(error)).toBe(false);
      vi.restoreAllMocks();
      expect(
        await db.rows(db.select().from(tombstones).where(eq(tombstones.id, 'alone-lost'))),
      ).toHaveLength(1);
    });

    it('stays `unavailable` when no client could be had: nothing was sent', async () => {
      s = await testServer();
      const db = s.ctx.db;
      const refused = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:1'), {
        code: 'ECONNREFUSED',
      });
      // both call forms: the callback is what `pool.query` used before review R4
      vi.spyOn(pg.Pool.prototype, 'connect').mockImplementationOnce(((cb?: Callback) => {
        if (!cb) return Promise.reject(refused);
        process.nextTick(cb, refused);
      }) as never);
      await expect(
        db.exec(db.insert(tombstones).values(row('alone-refused'))),
      ).rejects.toMatchObject({ kind: 'unavailable', code: 'ECONNREFUSED' });
      vi.restoreAllMocks();
      expect(
        await db.rows(db.select().from(tombstones).where(eq(tombstones.id, 'alone-refused'))),
      ).toHaveLength(0);
    });

    it('stays `unavailable` for a read that loses its connection: reading again is harmless', async () => {
      s = await testServer();
      const db = s.ctx.db;
      const lost = loseNext((t) => t.startsWith('select') && t.includes('"tombstones"'), 'after');
      await expect(db.rows(db.select().from(tombstones))).rejects.toMatchObject({
        kind: 'unavailable',
        code: 'ECONNRESET',
      });
      expect(lost.fired()).toBe(true);
    });

    it('answers a request whose write committed before its reply was lost 503 OUTCOME_UNKNOWN, without Retry-After', async () => {
      s = await testServer();
      const c = s.client;
      await c.setup('Ada');
      const made = await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201);
      const interp = await c.ok<{ interpretation: { id: string } }>(
        c.post(`/api/readings/${made.reading.id}/interpretations`, {
          channel: 'manual',
          body_markdown: 'body',
        }),
        201,
      );
      const id = interp.interpretation.id;
      const lost = loseNext(isInsertInto('predictions'), 'after');
      const res = await c.post(`/api/interpretations/${id}/predictions`, {
        text: 'once',
        horizon: { kind: 'relative', relative: '4-6 weeks' },
      });
      vi.restoreAllMocks();
      expect(lost.fired()).toBe(true);
      expect(res.status).toBe(503);
      expect(res.headers.get('retry-after')).toBeNull(); // the retry the outage invited saved it twice
      expect(Problem.parse(await res.json()).code).toBe('OUTCOME_UNKNOWN');
      const db = s.ctx.db;
      expect(
        await db.rows(db.select().from(predictions).where(eq(predictions.interpretation_id, id))),
      ).toHaveLength(1);
    });
  },
);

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
