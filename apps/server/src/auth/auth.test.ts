// sqlite-only: raw SQLite handle (sqliteClient)
import {
  buildPath,
  CSRF_HEADER,
  PROBLEM_CONTENT_TYPE,
  Problem,
  routeEntries,
} from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { PASSPHRASE, type TestServer, testServer } from '../test/harness.js';
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS } from './session.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
});
afterEach(() => s.close());

async function problem(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
  const body = Problem.parse(await res.json());
  expect(body.code).toBe(code);
  expect(body.status).toBe(status);
  return body;
}

describe('session lifecycle', () => {
  it('needs setup, then sets up once and logs in', async () => {
    const c = s.client;
    const first = await c.ok<{ state: string; csrf_token: string }>(c.get('/api/session'));
    expect(first.state).toBe('needs_setup');
    expect(first.csrf_token.length).toBeGreaterThan(20);
    const info = await c.setup();
    expect(info).toMatchObject({ state: 'logged_in', user: { name: 'Ada', ui_locale: 'en' } });
    await problem(
      await c.post('/api/setup', { name: 'Eve', passphrase: 'another long passphrase', tz: 'UTC' }),
      409,
      'SETUP_ALREADY_DONE',
    );
    const settings = await c.ok<{ name: string; default_deck_id: string }>(c.get('/api/settings'));
    expect(settings).toMatchObject({ name: 'Ada', default_deck_id: 'rws-1909' });
  });

  it('rejects a short passphrase at setup with a field code', async () => {
    await s.client.get('/api/session');
    const p = await problem(
      await s.client.post('/api/setup', { name: 'A', passphrase: 'short', tz: 'UTC' }),
      422,
      'VALIDATION_FAILED',
    );
    expect(p.errors?.[0]).toMatchObject({
      code: 'PASSPHRASE_TOO_SHORT',
      pointer: '/body/passphrase',
    });
  });

  it('login rotates the session and CSRF token; logout revokes it', async () => {
    const c = s.client;
    await c.setup();
    const before = { cookie: c.cookies.get('seshatlas'), csrf: c.csrf };
    await c.ok(c.login());
    expect(c.cookies.get('seshatlas')).not.toBe(before.cookie);
    expect(c.csrf).not.toBe(before.csrf);
    // The old cookie no longer works.
    const stale = s.newClient();
    stale.cookies.set('seshatlas', before.cookie ?? '');
    await problem(await stale.get('/api/settings'), 401, 'UNAUTHENTICATED');
    const out = await c.ok<{ state: string }>(c.post('/api/logout'));
    expect(out.state).toBe('logged_out');
    await problem(await c.get('/api/settings'), 401, 'UNAUTHENTICATED');
  });

  it('only stores the SHA-256 of session tokens', async () => {
    await s.client.setup();
    const token = s.client.cookies.get('seshatlas') ?? '';
    const rows = sqliteClient(s.ctx.db).prepare('SELECT token_hash FROM sessions').all() as {
      token_hash: string;
    }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(rows)).not.toContain(token);
    const pass = sqliteClient(s.ctx.db).prepare('SELECT passphrase_hash FROM users').get() as {
      passphrase_hash: string;
    };
    expect(pass.passphrase_hash).toMatch(/^\$argon2id\$/);
  });

  it('expires idle and old sessions', async () => {
    await s.client.setup();
    s.advance(SESSION_IDLE_MS - 60_000);
    await s.client.ok(s.client.get('/api/settings')); // touch
    s.advance(SESSION_IDLE_MS - 60_000);
    await s.client.ok(s.client.get('/api/settings'));
    s.advance(SESSION_ABSOLUTE_MS);
    await problem(await s.client.get('/api/settings'), 401, 'UNAUTHENTICATED');
    const other = await testServer();
    try {
      await other.client.setup();
      other.advance(SESSION_IDLE_MS + 1);
      await problem(await other.client.get('/api/settings'), 401, 'UNAUTHENTICATED');
    } finally {
      await other.close();
    }
  });

  it('sets Secure __Host- cookies behind an https public URL', async () => {
    const secure = await testServer({ SESHATLAS_PUBLIC_URL: 'https://journal.example' });
    try {
      const res = await secure.app.request('/api/session');
      const cookie = res.headers.get('set-cookie') ?? '';
      expect(cookie).toMatch(/^__Host-seshatlas-pre=/);
      expect(cookie).toMatch(/Secure/);
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);
      expect(res.headers.get('strict-transport-security')).toContain('max-age=');
    } finally {
      await secure.close();
    }
  });
});

describe('passphrase change', () => {
  it('needs the current passphrase, revokes other sessions and rotates this one', async () => {
    const c = s.client;
    await c.setup();
    const other = s.newClient();
    await other.ok(other.login());
    await problem(
      await c.post('/api/session/passphrase', {
        current: 'wrong one!!',
        passphrase: 'a brand new passphrase',
      }),
      401,
      'AUTH_FAILED',
    );
    const before = c.cookies.get('seshatlas');
    const info = await c.ok<{ state: string }>(
      c.post('/api/session/passphrase', {
        current: PASSPHRASE,
        passphrase: 'a brand new passphrase',
      }),
    );
    expect(info.state).toBe('logged_in');
    expect(c.cookies.get('seshatlas')).not.toBe(before);
    await c.ok(c.get('/api/settings'));
    await problem(await other.get('/api/settings'), 401, 'UNAUTHENTICATED');
    await c.post('/api/logout');
    await problem(await c.login(PASSPHRASE), 401, 'AUTH_FAILED');
    await c.ok(c.login('a brand new passphrase'));
  });
});

describe('login throttling', () => {
  it('backs off exponentially per address and answers 429 with Retry-After', async () => {
    const c = s.client;
    await c.setup();
    await c.post('/api/logout');
    for (let i = 0; i < 3; i++)
      await problem(await c.login('wrong passphrase!'), 401, 'AUTH_FAILED');
    const limited = await c.login('wrong passphrase!');
    await problem(limited, 429, 'RATE_LIMITED');
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
    // Even the right passphrase waits.
    await problem(await c.login(PASSPHRASE), 429, 'RATE_LIMITED');
    s.advance(1500);
    await problem(await c.login('wrong again!!'), 401, 'AUTH_FAILED');
    const second = await c.login(PASSPHRASE);
    await problem(second, 429, 'RATE_LIMITED');
    expect(Number(second.headers.get('retry-after'))).toBeGreaterThanOrEqual(2);
    s.advance(5000);
    await c.ok(c.login(PASSPHRASE));
  });

  it('counts concurrent attempts before the passphrase check finishes', async () => {
    await s.client.setup();
    await s.client.post('/api/logout');
    await s.client.get('/api/session');
    const burst = await Promise.all(
      Array.from({ length: 12 }, () =>
        s.client.post('/api/login', { passphrase: 'wrong guess!!' }),
      ),
    );
    const statuses = burst.map((r) => r.status);
    expect(statuses.filter((x) => x === 401)).toHaveLength(3);
    expect(statuses.filter((x) => x === 429)).toHaveLength(9);
  });

  it('keys the throttle on the address the trusted proxy saw, not a client-sent X-Forwarded-For', async () => {
    const proxied = await testServer({ SESHATLAS_TRUST_PROXY: 'true' });
    try {
      const c = proxied.client;
      await c.setup();
      await c.post('/api/logout');
      await c.get('/api/session');
      // An append-style proxy (nginx `$proxy_add_x_forwarded_for`) puts the real peer last.
      for (let i = 0; i < 4; i++) {
        const res = await c.post(
          '/api/login',
          { passphrase: 'wrong guess!!' },
          { headers: { 'x-forwarded-for': `198.51.100.${i}, 203.0.113.7` } },
        );
        expect(res.status).toBe(i < 3 ? 401 : 429);
      }
    } finally {
      await proxied.close();
    }
  });

  it('gives the same generic failure for every wrong passphrase', async () => {
    await s.client.setup();
    await s.client.post('/api/logout');
    const a = await problem(await s.client.login('x'), 401, 'AUTH_FAILED');
    expect(a.detail).toBeUndefined();
  });
});

describe('cross-site request protection', () => {
  it('requires the CSRF header on every state-changing route', async () => {
    const c = s.client;
    await c.setup();
    await problem(await c.post('/api/logout', undefined, { noCsrf: true }), 403, 'CSRF_FAILED');
    await problem(
      await c.post('/api/logout', undefined, {
        noCsrf: true,
        headers: { [CSRF_HEADER]: 'forged' },
      }),
      403,
      'CSRF_FAILED',
    );
    // A token from another session does not work either.
    const other = s.newClient();
    await other.get('/api/session');
    await problem(
      await c.post('/api/logout', undefined, {
        noCsrf: true,
        headers: { [CSRF_HEADER]: other.csrf ?? '' },
      }),
      403,
      'CSRF_FAILED',
    );
  });

  it('refuses a foreign Origin or a cross-site Sec-Fetch-Site even with the token', async () => {
    const c = s.client;
    await c.setup();
    await problem(
      await c.post('/api/logout', undefined, { headers: { origin: 'https://evil.example' } }),
      403,
      'CSRF_FAILED',
    );
    await problem(
      await c.post('/api/logout', undefined, { headers: { 'sec-fetch-site': 'cross-site' } }),
      403,
      'CSRF_FAILED',
    );
    await problem(
      await c.post('/api/logout', undefined, { headers: { 'sec-fetch-site': 'same-site' } }),
      403,
      'CSRF_FAILED',
    );
    const ok = await c.post('/api/logout', undefined, {
      headers: { 'sec-fetch-site': 'same-origin' },
    });
    expect(ok.status).toBe(200);
  });

  it('accepts a configured dev origin', async () => {
    const dev = await testServer({ SESHATLAS_ALLOWED_ORIGINS: 'http://localhost:5173' });
    try {
      await dev.client.get('/api/session');
      const res = await dev.client.post(
        '/api/setup',
        { name: 'A', passphrase: PASSPHRASE, tz: 'UTC' },
        { headers: { origin: 'http://localhost:5173' } },
      );
      expect(res.status).toBe(201);
    } finally {
      await dev.close();
    }
  });

  it('protects setup and login with the pre-session token', async () => {
    const c = s.client;
    await c.get('/api/session');
    await problem(
      await c.post(
        '/api/setup',
        { name: 'A', passphrase: PASSPHRASE, tz: 'UTC' },
        { noCsrf: true },
      ),
      403,
      'CSRF_FAILED',
    );
  });
});

describe('every session route', () => {
  it('answers 401 problem+json without a session', async () => {
    const c = s.client;
    await c.setup();
    await c.post('/api/logout');
    const sample: Record<string, string> = {
      id: '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e',
      ref: 'rws-1909@1.0.0',
      card_key: 'major-00',
      deck_id: 'rws-1909',
      card: 'tarot:major:00',
      kind: 'blocks',
      scope: 'tarot',
      version: '1.0.0',
      locale: 'en',
      key: 'events#1',
      revision: '1',
      job: '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e',
      set: 'smoke-set',
    };
    const checked: string[] = [];
    for (const r of routeEntries) {
      if (r.spec.auth !== 'session') continue;
      const path = buildPath(r.path, sample);
      const res = await c.request(r.method, path, r.method === 'GET' ? {} : { json: {} });
      // State-changing routes check the session before CSRF and the body.
      await problem(res, 401, 'UNAUTHENTICATED');
      checked.push(r.key);
    }
    expect(checked.length).toBeGreaterThan(40);
  });

  it('serves security headers and problem+json for unknown paths', async () => {
    const res = await s.app.request('/api/does-not-exist');
    await problem(res, 404, 'NOT_FOUND');
    for (const h of [
      'x-content-type-options',
      'referrer-policy',
      'content-security-policy',
      'cross-origin-resource-policy',
    ])
      expect(res.headers.get(h)).toBeTruthy();
    const wrong = await s.app.request('/api/session', { method: 'DELETE' });
    await problem(wrong, 405, 'METHOD_NOT_ALLOWED');
    expect(wrong.headers.get('allow')).toBe('GET');
    expect((await s.app.request('/healthz')).status).toBe(200);
    expect((await s.app.request('/readyz')).status).toBe(200);
  });

  it('rejects oversized, non-JSON and malformed bodies with stable codes', async () => {
    const c = s.client;
    await c.setup();
    await problem(
      await c.request('PUT', '/api/settings', {
        body: 'name=x',
        headers: { 'content-type': 'text/plain' },
      }),
      415,
      'UNSUPPORTED_MEDIA_TYPE',
    );
    await problem(
      await c.request('PUT', '/api/settings', {
        body: '{',
        headers: { 'content-type': 'application/json' },
      }),
      400,
      'BAD_REQUEST',
    );
    const huge = JSON.stringify({ name: 'x'.repeat(3 * 1024 * 1024) });
    await problem(
      await c.request('PUT', '/api/settings', {
        body: huge,
        headers: { 'content-type': 'application/json' },
      }),
      413,
      'PAYLOAD_TOO_LARGE',
    );
    const p = await problem(
      await c.put('/api/settings', { name: 'x', extra: true }),
      422,
      'VALIDATION_FAILED',
    );
    expect(p.errors?.some((e) => e.code === 'UNRECOGNIZED_KEYS')).toBe(true);
    await problem(await c.get('/api/readings?nope=1'), 422, 'VALIDATION_FAILED');
  });
});
