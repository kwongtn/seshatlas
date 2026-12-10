// What the OAuth endpoints answer while the database is busy or cannot be reached (ADR-0148, RFC 6749 section 5.2): HTTP 503,
// the OAuth error `temporarily_unavailable` with Retry-After, from register, authorize, token and revoke, and from the
// metadata when the instance switch has to be read. A bug stays a 500 `server_error`. The database is made to fail by
// rejecting the facade's methods, so the same cases run on both backends.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DbError, type DbErrorKind } from '../db/exec.js';
import { STORAGE_UNAVAILABLE_DETAIL } from '../http/dispatch.js';
import { createLogger } from '../log.js';
import { type TestServer, testServer } from '../test/harness.js';
import { expectOAuthError, pkce, REDIRECT, RESOURCE, register } from './testing.js';

const MARK = 'M4RK-51fa-never-in-a-body';
// a DbError's message is fixed text by construction; a marker travels in the message of an error nobody classified
const failure = (kind: DbErrorKind, code: string) =>
  new DbError({ kind, code, backend: 'pg', message: 'the database failed' });

const lines: Record<string, unknown>[] = [];
let s: TestServer;
/** A fresh server per case: the register limiter and the five-second warning throttle must not carry over. */
async function start(env: Record<string, string> = {}) {
  lines.length = 0;
  const log = createLogger('info', {
    write: (m: string) => void lines.push(JSON.parse(m) as Record<string, unknown>),
  });
  s = await testServer(env, { log });
  await s.client.setup();
}
afterEach(() => s.close());

/** Every way the facade runs a statement fails with `error` until the returned function is called. */
function failing(error: unknown): () => void {
  const db = s.ctx.db as unknown as Record<string, (...args: unknown[]) => unknown>;
  const spies = ['row', 'rows', 'exec', 'rawRow', 'rawRows', 'rawExec', 'tx'].map((method) =>
    vi.spyOn(db, method).mockRejectedValue(error),
  );
  return () => {
    for (const spy of spies) spy.mockRestore();
  };
}

const form = (fields: Record<string, string>) => ({
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(fields).toString(),
});
/** One call to each endpoint that reads the database; none needs a registered app or a valid code, the first statement fails first. */
const ENDPOINTS: [string, () => Response | Promise<Response>][] = [
  ['register', () => register(s.app)],
  [
    'authorize',
    () =>
      s.app.request(
        `/oauth/authorize?${new URLSearchParams({
          client_id: 'no-such-app',
          redirect_uri: REDIRECT,
          response_type: 'code',
          code_challenge: pkce().challenge,
          code_challenge_method: 'S256',
          resource: RESOURCE,
        })}`,
      ),
  ],
  [
    'token',
    () =>
      s.app.request(
        '/oauth/token',
        form({ grant_type: 'authorization_code', client_id: 'no-such-app', code: MARK }),
      ),
  ],
  ['revoke', () => s.app.request('/oauth/revoke', form({ client_id: 'no-such-app', token: MARK }))],
];

async function unavailable(res: Response, retryAfter: string) {
  const body = await expectOAuthError(res, 503, 'temporarily_unavailable');
  expect(body.error_description).toBe(STORAGE_UNAVAILABLE_DETAIL);
  expect(res.headers.get('retry-after')).toBe(retryAfter);
  expect(res.headers.get('content-type')).toBe('application/json');
  expect(res.headers.get('location')).toBeNull(); // nothing to redirect to: the redirect URI was never checked
  expect(res.headers.get('x-content-type-options')).toBe('nosniff'); // the same headers as any other answer
  expect(JSON.stringify(body)).not.toMatch(/database failed|ECONN|SQLITE|57P01|Nothing was shared/);
}

const warned = () => lines.filter((l) => /cannot be reached/.test(String(l.msg)));

describe.each(ENDPOINTS)('/oauth/%s while the database cannot be reached', (_name, call) => {
  it('is a 503 temporarily_unavailable with Retry-After, and the log keeps the DbError', async () => {
    await start();
    const restore = failing(failure('unavailable', 'ECONNREFUSED'));
    const res = await call();
    restore();
    await unavailable(res, '5');
    expect(warned()).toHaveLength(1);
    expect(warned()[0]).toMatchObject({ err: { kind: 'unavailable', code: 'ECONNREFUSED' } });
    expect(JSON.stringify(lines)).not.toContain(MARK);
  });

  it('asks for a retry sooner when the database is only busy', async () => {
    await start();
    const restore = failing(failure('busy', 'SQLITE_BUSY'));
    const res = await call();
    restore();
    await unavailable(res, '1');
  });

  it('is a 503 temporarily_unavailable WITHOUT Retry-After when a COMMIT lost its connection: the outcome is unknown', async () => {
    await start();
    const restore = failing(failure('outcome_unknown', 'ECONNRESET'));
    const res = await call();
    restore();
    const body = await expectOAuthError(res, 503, 'temporarily_unavailable');
    expect(body.error_description).toMatch(/may or may not have been saved/);
    expect(res.headers.get('retry-after')).toBeNull(); // a blind retry may repeat what was saved
    expect(res.headers.get('location')).toBeNull();
    expect(JSON.stringify(body)).not.toMatch(/database failed|ECONN/);
    expect(lines.filter((l) => /outcome is unknown/.test(String(l.msg)))).toHaveLength(1);
  });

  it.each([
    ['a facade misuse', failure('misuse', 'DB_CLOSED')],
    ['an error nobody classified', new Error(`broken ${MARK}`)],
  ])('stays a 500 server_error for %s, with no Retry-After', async (_what, error) => {
    await start();
    const restore = failing(error);
    const res = await call();
    restore();
    const body = await expectOAuthError(res, 500, 'server_error');
    expect(body.error_description).toBe('Something went wrong on the server.');
    expect(res.headers.get('retry-after')).toBeNull();
    expect(JSON.stringify(body)).not.toContain(MARK);
    expect(warned()).toHaveLength(0);
  });
});

describe('the metadata', () => {
  const documents = [
    ['/.well-known/oauth-authorization-server', 'issuer'],
    ['/.well-known/oauth-protected-resource', 'authorization_servers'],
    ['/.well-known/oauth-protected-resource/mcp', 'authorization_servers'],
  ] as const;

  it.each(documents)(
    'needs no database when the operator forces MCP on: %s is served during an outage',
    async (path, key) => {
      await start();
      const restore = failing(failure('unavailable', 'ECONNREFUSED'));
      const res = await s.app.request(path);
      restore();
      expect(res.status).toBe(200);
      expect(await res.json()).toHaveProperty(key);
    },
  );

  it.each(documents)(
    'needs the instance switch otherwise, so %s is a 503 while that cannot be read',
    async (path, key) => {
      await start({ SESHATLAS_MCP_ENABLED: '' });
      expect((await s.client.put('/api/mcp/enabled', { enabled: true })).status).toBe(200);
      expect((await s.app.request(path)).status).toBe(200);
      const restore = failing(failure('unavailable', 'ECONNREFUSED'));
      const res = await s.app.request(path);
      restore();
      await unavailable(res, '5');
      const again = await s.app.request(path); // and it is served as soon as the database answers
      expect(again.status).toBe(200);
      expect(await again.json()).toHaveProperty(key);
    },
  );
});
