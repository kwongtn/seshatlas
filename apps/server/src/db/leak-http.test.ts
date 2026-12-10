// A driver error under a running server, on PostgreSQL (ADR-0154). The server of `testServer()` runs on a scratch database; the
// driver is made to fail below the facade (`pg.Client.query` throws a `pg.DatabaseError` that holds the marker in every field a
// real server fills: DETAIL, HINT, CONTEXT, the statement it was running), for a request that carries the marker as a name, a
// question, a passphrase or a token. Whatever the request and whichever error, the answer, its headers and every log line must
// hold no marker, in each of the three wire forms the server speaks (Problem, JSON-RPC at /mcp, OAuth error at /oauth/*).
// db/leak-pg.test.ts runs the errors of a real server through the facade; this runs the facade's answers through HTTP.
import { PROBLEM_CONTENT_TYPE } from '@seshatlas/core';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { backend } from './backend.js';

/** What a person typed: the same text in every request below. */
const MARK = 'LEAK-5d41c0-sentinel';

/** The error PostgreSQL raises, as `pg` builds it, with its text where a real server puts values. */
function serverError(code: string, message: string): pg.DatabaseError {
  return Object.assign(new pg.DatabaseError(message, 0, 'error'), {
    code,
    severity: 'ERROR',
    detail: `Key (secret)=(${MARK}) already exists. Failing row contains (${MARK}, ${MARK}).`,
    hint: `try ${MARK}`,
    where: `SQL statement "SELECT '${MARK}'"\nPL/pgSQL function f() line 3 at RAISE`,
    internalQuery: `SELECT '${MARK}'`,
    table: 'users',
    constraint: 'users_username_key',
  });
}

interface Fault {
  code: string;
  /** The server's message: identifiers only for a constraint, the value itself where a real server quotes it. */
  message: string;
  status: 500 | 503;
  retryAfter: string | null;
}
const FAULTS: Fault[] = [
  {
    code: '23505',
    message: 'duplicate key value violates unique constraint "users_username_key"',
    status: 500,
    retryAfter: null,
  },
  {
    code: '22P02',
    message: `invalid input syntax for type integer: "${MARK}"`,
    status: 500,
    retryAfter: null,
  },
  { code: 'P0001', message: `refused ${MARK}`, status: 500, retryAfter: null },
  {
    code: '40001',
    message: 'could not serialize access due to concurrent update',
    status: 503,
    retryAfter: '1',
  },
  {
    code: '57P01',
    message: 'terminating connection due to administrator command',
    status: 503,
    retryAfter: '5',
  },
];

/** Statements that are not the request's own: the transaction, its locks and its settings. */
const CONTROL =
  /^\s*(?:BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|ROLLBACK TO|SELECT set_config|SELECT setting FROM pg_settings|SELECT pg_advisory_xact_lock)/i;

describe.skipIf(backend !== 'pg')('a driver error under a running server', () => {
  const lines: string[] = [];
  let s: TestServer;
  let owner: TestClient;
  /** What the next matching statement fails with, once. */
  let armed: { fault: Fault; where: 'marked' | 'first' } | undefined;
  let fired = 0;

  beforeAll(async () => {
    const log = createLogger('debug', { write: (m: string) => void lines.push(m) });
    s = await testServer({}, { log });
    owner = s.client;
    await owner.setup();
    const original = pg.Client.prototype.query;
    // pg.Pool asks with a callback, drizzle's transactions with a promise: both forms are answered with the error
    vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
      this: pg.Client,
      ...args: unknown[]
    ) {
      const first = args[0];
      const text = typeof first === 'string' ? first : ((first as { text?: string })?.text ?? '');
      // a config object may hold the values, or they come second (drizzle: `query({ text }, params)`)
      const values =
        (typeof first === 'object' && first !== null
          ? (first as { values?: unknown[] }).values
          : undefined) ?? (Array.isArray(args[1]) ? args[1] : []);
      const callback = args.find((a) => typeof a === 'function') as
        | ((e: unknown) => void)
        | undefined;
      const hit =
        armed !== undefined &&
        !CONTROL.test(text) &&
        (armed.where === 'first' || values.some((v) => String(v).includes(MARK)));
      if (!hit || !armed) return (original as (...a: unknown[]) => unknown).apply(this, args);
      const error = serverError(armed.fault.code, armed.fault.message);
      armed = undefined;
      fired++;
      if (callback) {
        queueMicrotask(() => callback(error));
        return undefined;
      }
      return Promise.reject(error);
    } as never);
  }, 120_000);
  afterEach(() => {
    armed = undefined;
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    await s?.close();
  });

  interface Request {
    name: string;
    /** `marked`: the statement that carries the marker as a parameter; `first`: the first statement of the request. */
    where: 'marked' | 'first';
    /** The wire form of the answer. */
    form: 'problem' | 'rpc' | 'oauth';
    /** Sends the request; calls `arm` right before it, so that what is done to get ready cannot take the fault. */
    send: (arm: () => void) => Promise<Response>;
  }
  const requests: Request[] = [
    {
      name: 'a name saved to the profile',
      where: 'marked',
      form: 'problem',
      send: async (arm) => {
        const doc = await owner.ok<Record<string, unknown>>(owner.get('/api/settings'));
        const { ics_feed_url: _f, providers: _p, updated_at: _u, ...rest } = doc;
        arm();
        return owner.put('/api/settings', { ...rest, name: MARK });
      },
    },
    {
      name: 'a question written down',
      where: 'marked',
      form: 'problem',
      send: async (arm) => {
        arm();
        return owner.post('/api/readings', threeCard({ question: MARK }));
      },
    },
    {
      name: 'a passphrase typed at login',
      where: 'first',
      form: 'problem',
      send: async (arm) => {
        const stranger = s.newClient();
        await stranger.get('/api/session');
        arm();
        return stranger.post('/api/login', { passphrase: MARK });
      },
    },
    {
      name: 'a token presented to the MCP endpoint',
      where: 'first',
      form: 'rpc',
      send: async (arm) => {
        arm();
        return s.app.request('/mcp', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json, text/event-stream',
            host: 'localhost',
            'mcp-protocol-version': '2025-06-18',
            authorization: `Bearer ${MARK}`,
          },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
        });
      },
    },
    {
      name: 'a code presented to the OAuth token endpoint',
      where: 'first',
      form: 'oauth',
      send: async (arm) => {
        arm();
        return s.app.request('/oauth/token', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded', host: 'localhost' },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            code: MARK,
            client_id: MARK,
            redirect_uri: 'http://localhost/cb',
            code_verifier: MARK,
          }).toString(),
        });
      },
    },
  ];

  for (const r of requests)
    describe(r.name, () => {
      it.for(FAULTS)('when the database answers $code', async (f) => {
        lines.length = 0;
        fired = 0;
        s.advance(6000); // the warning of an outage is given once per five seconds of the server's clock
        const res = await r.send(() => {
          armed = { fault: f, where: r.where };
        });
        expect(fired, 'the fault was not reached: the request never used the database').toBe(1);
        const text = await res.text();

        expect(res.status, text).toBe(f.status);
        expect(res.headers.get('retry-after')).toBe(f.retryAfter);
        const headers = [...res.headers].map(([k, v]) => `${k}: ${v}`).join('\n');
        expect(text + headers, 'the answer').not.toContain(MARK);
        // The failure is in the log, so the log has an error to be checked. Not at /mcp for an error that is not an outage: the
        // SDK's bearer gate answers that one with a 500 of its own and the server logs nothing (mcp/http.ts, t4-H1b.md).
        if (!(r.form === 'rpc' && f.status === 500))
          expect(
            lines.some((l) => /"level":(?:40|50)/.test(l)),
            'the failure was logged',
          ).toBe(true);
        expect(lines.join(''), 'the log').not.toContain(MARK);

        // the wire form of a failure of the database
        const body = JSON.parse(text) as Record<string, unknown>;
        if (r.form === 'problem') {
          expect(res.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
          expect(body).toMatchObject(
            f.status === 503
              ? { code: 'SERVICE_UNAVAILABLE', errors: [{ code: 'STORAGE_UNAVAILABLE' }] }
              : { code: 'INTERNAL' },
          );
        } else if (r.form === 'rpc' && f.status === 503) {
          expect(body).toMatchObject({ jsonrpc: '2.0', error: { message: expect.any(String) } });
        } else if (r.form === 'oauth') {
          expect(body).toMatchObject({
            error: f.status === 503 ? 'temporarily_unavailable' : 'server_error',
          });
        } else {
          expect(body).toHaveProperty('error'); // a 500 at /mcp is the SDK's own answer or ours, both without detail
        }
        // a failure of the database is not a lasting state of the server: the next request is answered
        expect((await owner.get('/api/settings')).status).toBe(200);
      });
    });
});
