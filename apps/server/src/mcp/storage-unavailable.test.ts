// What /mcp answers while the database is busy or cannot be reached (ADR-0148): HTTP 503 with Retry-After and a JSON-RPC
// internal error, from every place in the request that reads the database, including the two the SDK would answer with a
// 500 of its own (its bearer gate and its server factory). A bug stays a 500. The database is made to fail by rejecting the
// facade's methods, so the same cases run on both backends; one case, PostgreSQL only, loses a real COMMIT in the driver.
import type { ReadingDetail } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import pg from 'pg'; // db-access-ok: the fault of a lost COMMIT is injected into the driver's client
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backend } from '../db/backend.js';
import { DbError, type DbErrorKind } from '../db/exec.js';
import { auditEvents, interpretations } from '../db/schema.js';
import { STORAGE_UNAVAILABLE_DETAIL } from '../http/dispatch.js';
import { createLogger } from '../log.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { callTool, localToken, rpc } from './testing.js';

const MARK = 'M4RK-9d3e-never-in-a-body';
// a DbError's message is fixed text by construction; a marker travels in the message of an error nobody classified
const failure = (kind: DbErrorKind, code: string) =>
  new DbError({ kind, code, backend: 'pg', message: 'the database failed' });

const lines: Record<string, unknown>[] = [];
let s: TestServer;
let token: string;
async function start(env: Record<string, string> = {}) {
  lines.length = 0;
  const log = createLogger('info', {
    write: (m: string) => void lines.push(JSON.parse(m) as Record<string, unknown>),
  });
  s = await testServer(env, { log });
  await s.client.setup();
  token = (await localToken(s.client, { scopes: ['readings:read', 'entities:read'] })).token;
}
afterEach(() => s.close());

type Method = (...args: unknown[]) => unknown;
const facade = () => s.ctx.db as unknown as Record<string, Method>;

/** Every way the facade runs a statement fails with `error` until the returned function is called. */
function failing(error: unknown): () => void {
  const spies = ['row', 'rows', 'exec', 'rawRow', 'rawRows', 'rawExec', 'tx'].map((method) =>
    vi.spyOn(facade(), method).mockRejectedValue(error),
  );
  return () => {
    for (const spy of spies) spy.mockRestore();
  };
}

const sqlOf = (query: unknown) => (query as { toSQL?: () => { sql: string } }).toSQL?.().sql ?? '';
/** The reads of one table fail with `error`; every other statement runs as it did. */
function failingReadsOf(table: string, error: unknown): () => void {
  const spies = ['row', 'rows'].map((method) => {
    const real = (facade()[method] as Method).bind(s.ctx.db);
    return vi
      .spyOn(facade(), method)
      .mockImplementation((query, ...rest) =>
        sqlOf(query).includes(`"${table}"`) ? Promise.reject(error) : real(query, ...rest),
      );
  });
  return () => {
    for (const spy of spies) spy.mockRestore();
  };
}

/** The 503 every place answers: status, Retry-After, one JSON-RPC internal error with the sentence of ADR-0148 and nothing more. */
async function outage(res: { status: number; headers: Headers; raw: string }, retryAfter: string) {
  expect(res.status, res.raw).toBe(503);
  expect(res.headers.get('retry-after')).toBe(retryAfter);
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(res.headers.get('content-type')).toBe('application/json');
  expect(res.headers.get('x-content-type-options')).toBe('nosniff'); // the same headers as any other answer
  expect(JSON.parse(res.raw)).toEqual({
    jsonrpc: '2.0',
    error: { code: -32603, message: STORAGE_UNAVAILABLE_DETAIL },
    id: null,
  });
  expect(res.raw).not.toMatch(/database failed|ECONN|SQLITE|57P01/); // what the driver said stays in the log
}

const warned = () => lines.filter((l) => /cannot be reached/.test(String(l.msg)));

describe('the endpoint while the database cannot be reached', () => {
  beforeEach(() => start());

  it.each([
    ['an outage', 'unavailable', 'ECONNREFUSED', '5'],
    ['contention', 'busy', 'SQLITE_BUSY', '1'],
  ] as const)(
    'is a 503 with Retry-After when the bearer token is read (%s): the SDK gate would say 500',
    async (_what, kind, code, retryAfter) => {
      const restore = failing(failure(kind, code));
      const res = await rpc(s.app, token, 'tools/list');
      restore();
      await outage(res, retryAfter);
      expect(warned()).toHaveLength(1);
      expect(warned()[0]).toMatchObject({ err: { kind, code } });
    },
  );

  it('is a 503 WITHOUT Retry-After when a COMMIT lost its connection: the outcome is unknown (ADR-0155)', async () => {
    const restore = failing(failure('outcome_unknown', 'ECONNRESET'));
    const res = await rpc(s.app, token, 'tools/list');
    restore();
    expect(res.status, res.raw).toBe(503);
    expect(res.headers.get('retry-after')).toBeNull(); // a blind retry may repeat what was saved
    const body = JSON.parse(res.raw) as { error: { code: number; message: string } };
    expect(body.error.code).toBe(-32603);
    expect(body.error.message).toMatch(/may or may not have been saved/);
    expect(res.raw).not.toMatch(/database failed|ECONN/);
    expect(lines.filter((l) => /outcome is unknown/.test(String(l.msg)))).toHaveLength(1);
  });

  it('answers again, with the same token, the moment the database does', async () => {
    const restore = failing(failure('unavailable', 'ECONNREFUSED'));
    expect((await rpc(s.app, token, 'tools/list')).status).toBe(503);
    restore();
    expect((await rpc(s.app, token, 'tools/list')).status).toBe(200);
  });

  it('is a 503 when the server for this caller cannot be built (the SDK would say 500)', async () => {
    const restore = failingReadsOf('entities', failure('unavailable', '57P01'));
    const res = await rpc(s.app, token, 'tools/list');
    restore();
    await outage(res, '5');
    expect(warned()).toHaveLength(1);
  });

  it('is a 503 for a request that is not JSON-RPC either: the bearer comes first', async () => {
    const restore = failing(failure('unavailable', 'ECONNREFUSED'));
    const res = await s.app.request('/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        host: 'localhost',
        authorization: `Bearer ${token}`,
      },
      body: `{"not": "rpc ${MARK}`,
    });
    restore();
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain(MARK);
  });

  it('leaves a tool that meets the outage after its answer began a tool error (the status line is gone by then)', async () => {
    const restore = failingReadsOf('predictions', failure('unavailable', '57P01'));
    const r = await callTool(s.app, token, 'list_open_predictions');
    restore();
    expect(r.status).toBe(200);
    expect(r.isError).toBe(true);
    expect(JSON.parse(r.text)).toEqual({
      error: 'INTERNAL',
      message: 'Something went wrong on the server.',
    });
    expect(r.rpc.headers.get('retry-after')).toBeNull();
  });
});

describe('the endpoint with the instance switch in the database', () => {
  // the operator's variable unset: the switch is a row, read before anything else (ADR-0029)
  beforeEach(() => start({ SESHATLAS_MCP_ENABLED: '' }));

  it('is a 503, not the 404 of an endpoint that is off, when the switch cannot be read', async () => {
    const restore = failing(failure('unavailable', 'ECONNREFUSED'));
    const res = await rpc(s.app, token, 'tools/list');
    restore();
    await outage(res, '5');
    expect(warned()).toHaveLength(1);
  });

  it.each([
    ['a facade misuse', failure('misuse', 'DB_CLOSED')],
    ['a constraint no code caught', failure('unique', '23505')],
    ['an error nobody classified', new Error(`broken ${MARK}`)],
  ])(
    'stays a 500 for %s, with no Retry-After and nothing of the error in the body',
    async (_what, error) => {
      const restore = failing(error);
      const res = await rpc(s.app, token, 'tools/list');
      restore();
      expect(res.status).toBe(500);
      expect(res.headers.get('retry-after')).toBeNull();
      expect(res.message?.error).toEqual({
        code: -32000,
        message: 'Something went wrong on the server.',
      });
      expect(res.raw).not.toContain(MARK);
      expect(warned()).toHaveLength(0);
      expect(lines.some((l) => l.msg === 'mcp request failed')).toBe(true);
    },
  );
});

describe('a bug met where the SDK answers for itself', () => {
  beforeEach(() => start());

  it.each([
    ['at the bearer gate', () => failing(failure('misuse', 'DB_CLOSED'))],
    ['in the factory', () => failingReadsOf('entities', failure('misuse', 'DB_CLOSED'))],
  ])('keeps the SDK 500 and no Retry-After %s', async (_where, breakIt) => {
    const restore = breakIt();
    const res = await rpc(s.app, token, 'tools/list');
    restore();
    expect(res.status).toBe(500);
    expect(res.headers.get('retry-after')).toBeNull();
    expect(res.raw).not.toMatch(/outage|busy|reached/);
    expect(warned()).toHaveLength(0);
  });
});

describe('a tool whose write lost its connection after it was sent (review R4 S1, ADR-0155)', () => {
  let writer: string;
  let reading: string;
  beforeEach(async () => {
    await start();
    writer = (await localToken(s.client, { scopes: ['interpretations:write'] })).token;
    reading = (await s.client.ok<ReadingDetail>(s.client.post('/api/readings', threeCard()), 201))
      .reading.id;
  });

  const add = () =>
    callTool(s.app, writer, 'add_interpretation', {
      reading_id: reading,
      body_markdown: 'An answer.',
      author: { provider: 'anthropic', model: 'claude-test-1' },
    });
  /** The tool error of an unknown outcome: the HTTP side's words, nothing that asks for a second call. */
  const saysUnknown = (r: Awaited<ReturnType<typeof add>>) => {
    expect(r.status, r.rpc.raw).toBe(200);
    expect(r.isError).toBe(true);
    expect(JSON.parse(r.text)).toEqual({
      error: 'OUTCOME_UNKNOWN',
      message: expect.stringMatching(/may or may not have been saved: check before you try again/),
    });
    expect(r.rpc.headers.get('retry-after')).toBeNull();
    expect(r.rpc.raw).not.toMatch(/went wrong|database failed|ECONN|cannot be reached/);
    expect(lines.filter((l) => /outcome is unknown/.test(String(l.msg)))).toHaveLength(1);
  };
  const stored = async () =>
    await s.ctx.db.rows(
      s.ctx.db.select().from(interpretations).where(eq(interpretations.reading_id, reading)),
    );

  it('answers OUTCOME_UNKNOWN, also when the record of the call cannot be written either', async () => {
    // recordCall is a write of its own: the outage it meets after the lost COMMIT must not become the answer ("try again")
    const exec = vi.spyOn(facade(), 'exec');
    vi.spyOn(facade(), 'tx').mockImplementation(() => {
      exec.mockRejectedValue(failure('unavailable', 'ECONNREFUSED'));
      return Promise.reject(failure('outcome_unknown', 'ECONNRESET'));
    });
    const r = await add();
    vi.restoreAllMocks();
    saysUnknown(r);
    expect(lines.some((l) => l.msg === 'mcp call not recorded')).toBe(true);
  });

  it.skipIf(backend !== 'pg')(
    'answers OUTCOME_UNKNOWN when its real COMMIT landed and the reply was lost: the interpretation is there once, the call is recorded',
    async () => {
      // the COMMIT of the transaction that inserted the interpretation, after the server committed it, throws ECONNRESET
      const real = pg.Client.prototype.query;
      const writers = new WeakSet<object>();
      let fired = false;
      vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
        this: pg.Client,
        ...args: unknown[]
      ) {
        const q = args[0];
        const text = typeof q === 'string' ? q : ((q as { text?: string } | null)?.text ?? '');
        const out = (real as (...a: unknown[]) => Promise<unknown>).apply(this, args);
        if (text.startsWith('insert into "interpretations"')) writers.add(this);
        // db-access-ok: the text of the statement the spied client was sent, not a transaction this test runs
        if (fired || text !== 'COMMIT' || !writers.has(this)) return out as never;
        fired = true;
        return out.then(() => {
          throw Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });
        }) as never;
      });
      const r = await add();
      vi.restoreAllMocks();
      expect(fired).toBe(true);
      saysUnknown(r);
      expect(await stored()).toHaveLength(1);
      const recorded = await s.ctx.db.rows(
        s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'mcp.tool_call')),
      );
      expect(recorded.map((e) => e.details)).toContainEqual(
        expect.objectContaining({ tool: 'add_interpretation', outcome: 'unknown' }),
      );
    },
  );
});
