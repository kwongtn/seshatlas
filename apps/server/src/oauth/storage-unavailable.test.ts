// What the OAuth endpoints answer while the database is busy or cannot be reached (ADR-0148, RFC 6749 section 5.2): HTTP 503,
// the OAuth error `temporarily_unavailable` with Retry-After, from register, authorize, token and revoke, and from the
// metadata when the instance switch has to be read. A bug stays a 500 `server_error`. A write whose outcome is unknown
// (ADR-0155) is a 503 `server_error` without Retry-After, never the outage's "retry later" code. The database is made to fail
// by rejecting the facade's methods, so the same cases run on both backends; two cases, PostgreSQL only, lose a real reply in
// the driver.
import { eq } from 'drizzle-orm';
import pg from 'pg'; // db-access-ok: the fault of a lost reply is injected into the driver's client
import { afterEach, describe, expect, it, vi } from 'vitest';
import { backend } from '../db/backend.js';
import { DbError, type DbErrorKind } from '../db/exec.js';
import { auditEvents, oauthCodes, oauthGrants } from '../db/schema.js';
import { STORAGE_UNAVAILABLE_DETAIL } from '../http/dispatch.js';
import { createLogger } from '../log.js';
import { type TestServer, testServer } from '../test/harness.js';
import {
  connect,
  exchange,
  expectOAuthError,
  grantCode,
  pkce,
  REDIRECT,
  RESOURCE,
  refresh,
  register,
} from './testing.js';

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

/** The answer to a write whose outcome is unknown (review R4 S2): not the outage's `temporarily_unavailable`, no Retry-After. */
async function outcomeUnknown(res: Response) {
  const body = await expectOAuthError(res, 503, 'server_error');
  expect(body.error_description).toMatch(/result is unknown\. Do not repeat this request blindly/);
  expect(body.error_description).toMatch(/^[\x20-\x21\x23-\x5B\x5D-\x7E]+$/); // RFC 6749 error-description grammar
  expect(res.headers.get('retry-after')).toBeNull(); // a blind retry may repeat what was saved
  expect(res.headers.get('location')).toBeNull();
  expect(JSON.stringify(body)).not.toMatch(/database failed|ECONN/);
  expect(lines.filter((l) => /outcome is unknown/.test(String(l.msg)))).toHaveLength(1);
}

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

  it('is a 503 server_error WITHOUT Retry-After when a write lost its connection: the outcome is unknown', async () => {
    await start();
    const restore = failing(failure('outcome_unknown', 'ECONNRESET'));
    const res = await call();
    restore();
    await outcomeUnknown(res);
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

describe.skipIf(backend !== 'pg')(
  'a lost reply at the token endpoint on PostgreSQL (review R4 S2)',
  () => {
    const textOf = (q: unknown) =>
      typeof q === 'string' ? q : ((q as { text?: string } | null)?.text ?? '');
    /**
     * The driver's client runs every statement; the first one `fail` picks throws ECONNRESET after the server ran it. `fail` sees
     * the text and whether that client ran a statement `mark` picked before, so a COMMIT can be told by what its transaction did.
     */
    function loseReply(
      fail: (text: string, marked: boolean) => boolean,
      mark = (_t: string) => false,
    ) {
      const real = pg.Client.prototype.query;
      const marked = new WeakSet<object>();
      let fired = false;
      vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
        this: pg.Client,
        ...args: unknown[]
      ) {
        const text = textOf(args[0]);
        const out = (real as (...a: unknown[]) => Promise<unknown>).apply(this, args);
        if (mark(text)) marked.add(this);
        if (fired || !fail(text, marked.has(this))) return out as never;
        fired = true;
        return out.then(() => {
          throw Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });
        }) as never;
      });
      return { fired: () => fired };
    }
    const audits = async (action: string) =>
      (
        await s.ctx.db.rows(
          s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, action)),
        )
      ).length;

    it('answers server_error when the code claim (its own statement) was saved and its reply lost: the code is spent', async () => {
      await start();
      const g = await grantCode(s, s.client);
      const lost = loseReply((t) => t.startsWith('update "oauth_codes"'));
      const res = await exchange(s.app, g);
      vi.restoreAllMocks();
      expect(lost.fired()).toBe(true);
      await outcomeUnknown(res);
      const code = await s.ctx.db.row(
        s.ctx.db.select().from(oauthCodes).where(eq(oauthCodes.client_id, g.client_id)),
      );
      expect(code?.used_ms).not.toBeNull();
      // what the description warns of: the same code again is a replay
      await expectOAuthError(exchange(s.app, g), 400, 'invalid_grant');
      expect(await audits('oauth.code_reuse')).toBe(1);
    });

    it('answers server_error when the rotation of a refresh token committed and its reply was lost: the old token is a replay', async () => {
      await start();
      const g = await connect(s, s.client);
      // the COMMIT of the transaction that claimed the old refresh token
      // db-access-ok: the text of the statement the spied client was sent, not a transaction this test runs
      const lost = loseReply(
        (t, rotated) => rotated && t === 'COMMIT',
        (t) => t.startsWith('update "oauth_tokens"'),
      );
      const res = await refresh(s.app, g.client_id, g.refresh_token);
      vi.restoreAllMocks();
      expect(lost.fired()).toBe(true);
      await outcomeUnknown(res);
      // the consequence ADR-0155 names: a retry with the old token revokes the grant and shows the owner a reuse
      await expectOAuthError(refresh(s.app, g.client_id, g.refresh_token), 400, 'invalid_grant');
      expect(await audits('oauth.refresh_reuse')).toBe(1);
      const grant = await s.ctx.db.row(
        s.ctx.db.select().from(oauthGrants).where(eq(oauthGrants.client_id, g.client_id)),
      );
      expect(grant?.revoked_ms).not.toBeNull();
    });
  },
);
