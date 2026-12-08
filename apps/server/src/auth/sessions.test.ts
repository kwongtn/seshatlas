// sqlite-only: raw SQLite handle (sqliteClient)
import { CSRF_HEADER, Problem, SessionList } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { PASSPHRASE, type TestClient, type TestServer, testServer } from '../test/harness.js';
import { coarsenIp, summarizeUserAgent } from './device.js';
import { SESSION_IDLE_MS } from './session.js';

const CHROME_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const FIREFOX_LINUX = 'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0';

let s: TestServer;
beforeEach(async () => {
  s = await testServer({ SESHATLAS_TRUST_PROXY: 'true' });
});
afterEach(() => s.close());

const list = async (c: TestClient) => SessionList.parse(await c.ok(c.get('/api/sessions'))).items;
async function problem(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(Problem.parse(await res.json()).code).toBe(code);
}
/** A second device logged in with the passphrase. */
async function otherDevice(ua = FIREFOX_LINUX, ip = '198.51.100.9'): Promise<TestClient> {
  const c = s.newClient();
  await c.get('/api/session');
  await c.ok(
    c.post(
      '/api/login',
      { passphrase: PASSPHRASE },
      { headers: { 'user-agent': ua, 'x-forwarded-for': ip } },
    ),
  );
  return c;
}

describe('GET /api/sessions', () => {
  test('lists this session as current, with a device summary and a coarse network, and no secrets', async () => {
    const c = s.client;
    await c.setup();
    // logging in again replaces the setup session; it carries the device and address headers
    await c.get('/api/session');
    await c.ok(
      c.post(
        '/api/login',
        { passphrase: PASSPHRASE },
        { headers: { 'user-agent': CHROME_MAC, 'x-forwarded-for': '203.0.113.77' } },
      ),
    );
    const res = await c.get('/api/sessions');
    const text = await res.text();
    const { items } = SessionList.parse(JSON.parse(text));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      current: true,
      browser: 'Chrome',
      os: 'macOS',
      network: '203.0.113.0/24',
      created_at: '2026-10-31T17:48:00+08:00',
      last_seen_at: '2026-10-31T17:48:00+08:00',
      expires_at: '2026-11-30T17:48:00+08:00',
    });
    expect(items[0]?.id).toMatch(/^[0-9a-f]{32}$/);

    // nothing that could be used as a credential, and never a full address
    const token = c.cookies.get('seshatlas') ?? '';
    const row = sqliteClient(s.ctx.db)
      .prepare('SELECT token_hash, ip_coarse FROM sessions')
      .get() as {
      token_hash: string;
      ip_coarse: string;
    };
    expect(text).not.toContain(token);
    expect(text).not.toContain(row.token_hash);
    expect(text).not.toContain('token_hash');
    expect(text).not.toContain('203.0.113.77');
    expect(items[0]?.id).not.toBe(row.token_hash.slice(0, 32));
    expect(row.ip_coarse).toBe('203.0.113.0/24');
    expect(
      JSON.stringify(sqliteClient(s.ctx.db).prepare('SELECT * FROM sessions').all()),
    ).not.toContain('203.0.113.77');
  });

  test('needs a session; ids are stable per session and differ between sessions', async () => {
    await problem(await s.app.request('/api/sessions'), 401, 'UNAUTHENTICATED');
    await s.client.setup();
    const phone = await otherDevice(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      '2001:db8:1234:5678::1',
    );
    const a = await list(s.client);
    const b = await list(s.client);
    expect(b.map((x) => x.id)).toEqual(a.map((x) => x.id));
    expect(new Set(a.map((x) => x.id)).size).toBe(2);
    expect(a.filter((x) => x.current)).toHaveLength(1);
    const theirs = (await list(phone)).find((x) => x.current);
    expect(theirs).toMatchObject({ browser: 'Safari', os: 'iOS', network: '2001:db8:1234::/48' });
    expect(a.find((x) => !x.current)?.id).toBe(theirs?.id);
  });

  test('expired sessions are not listed', async () => {
    await s.client.setup();
    const stale = await otherDevice();
    s.advance(SESSION_IDLE_MS - 3_600_000);
    await s.client.ok(s.client.get('/api/settings')); // this device keeps using the app
    s.advance(2 * 3_600_000);
    expect(await list(s.client)).toHaveLength(1);
    await problem(await stale.get('/api/settings'), 401, 'UNAUTHENTICATED');
  });
});

describe('DELETE /api/sessions/:id', () => {
  test('logs another device out and is recorded; the same id is then gone', async () => {
    await s.client.setup();
    const other = await otherDevice();
    const target = (await list(s.client)).find((x) => !x.current);
    expect(target).toBeDefined();
    const id = target?.id ?? '';
    expect(await s.client.ok(s.client.delete(`/api/sessions/${id}`))).toEqual({ id });
    await problem(await other.get('/api/settings'), 401, 'UNAUTHENTICATED');
    expect((await s.client.get('/api/settings')).status).toBe(200);
    expect(await list(s.client)).toHaveLength(1);
    await problem(await s.client.delete(`/api/sessions/${id}`), 404, 'NOT_FOUND');
    const ev = sqliteClient(s.ctx.db)
      .prepare("SELECT actor, details FROM audit_events WHERE action = 'session.revoked'")
      .all();
    expect(ev).toEqual([{ actor: 'user', details: '{"count":1}' }]);
  });

  test('the current session cannot be revoked here (log out instead); bad ids are refused', async () => {
    await s.client.setup();
    const me = (await list(s.client))[0];
    await problem(await s.client.delete(`/api/sessions/${me?.id}`), 409, 'SESSION_CURRENT');
    expect((await s.client.get('/api/settings')).status).toBe(200);
    await problem(await s.client.delete('/api/sessions/not-a-session'), 422, 'VALIDATION_FAILED');
    await problem(await s.client.delete(`/api/sessions/${'0'.repeat(32)}`), 404, 'NOT_FOUND');
  });

  test('needs the CSRF token and a same-site request; a logged-out caller gets 401', async () => {
    await s.client.setup();
    await otherDevice();
    const id = (await list(s.client)).find((x) => !x.current)?.id ?? '';
    await problem(
      await s.client.delete(`/api/sessions/${id}`, { noCsrf: true }),
      403,
      'CSRF_FAILED',
    );
    await problem(
      await s.client.delete(`/api/sessions/${id}`, {
        headers: {
          origin: 'https://evil.example',
          'sec-fetch-site': 'cross-site',
          [CSRF_HEADER]: s.client.csrf ?? '',
        },
      }),
      403,
      'CSRF_FAILED',
    );
    expect(await list(s.client)).toHaveLength(2);
    await s.client.ok(s.client.post('/api/logout'));
    await problem(await s.client.delete(`/api/sessions/${id}`), 401, 'UNAUTHENTICATED');
  });

  test('a session id from one login cannot be replayed as a cookie', async () => {
    await s.client.setup();
    await otherDevice();
    const id = (await list(s.client)).find((x) => !x.current)?.id ?? '';
    const forged = s.newClient();
    forged.cookies.set('seshatlas', id);
    await problem(await forged.get('/api/settings'), 401, 'UNAUTHENTICATED');
  });
});

describe('POST /api/sessions/revoke-others', () => {
  test('logs out everywhere else and keeps this session', async () => {
    await s.client.setup();
    const a = await otherDevice();
    const b = await otherDevice(CHROME_MAC);
    expect(await list(s.client)).toHaveLength(3);
    expect(await s.client.ok(s.client.post('/api/sessions/revoke-others'))).toEqual({ revoked: 2 });
    await problem(await a.get('/api/settings'), 401, 'UNAUTHENTICATED');
    await problem(await b.get('/api/settings'), 401, 'UNAUTHENTICATED');
    expect((await s.client.get('/api/settings')).status).toBe(200);
    expect(await s.client.ok(s.client.post('/api/sessions/revoke-others'))).toEqual({ revoked: 0 });
    expect(await list(s.client)).toHaveLength(1);
  });

  test('needs the CSRF token and a session', async () => {
    await s.client.setup();
    await otherDevice();
    await problem(
      await s.client.post('/api/sessions/revoke-others', undefined, { noCsrf: true }),
      403,
      'CSRF_FAILED',
    );
    expect(await list(s.client)).toHaveLength(2);
    await problem(
      await s.app.request('/api/sessions/revoke-others', { method: 'POST' }),
      401,
      'UNAUTHENTICATED',
    );
  });
});

describe('what a session remembers', () => {
  test('coarsenIp keeps a network, never an address', () => {
    expect(coarsenIp('203.0.113.77')).toBe('203.0.113.0/24');
    expect(coarsenIp('::ffff:203.0.113.77')).toBe('203.0.113.0/24');
    expect(coarsenIp('2001:0db8:ABCD:0012:0000:0000:0000:0001')).toBe('2001:db8:abcd::/48');
    expect(coarsenIp('2001:db8::1')).toBe('2001:db8:0::/48');
    expect(coarsenIp('::1')).toBe('0:0:0::/48');
    expect(coarsenIp('fe80::1%en0')).toBe('fe80:0:0::/48');
    for (const bad of [undefined, '', 'unknown', 'not-an-ip', '999.1.1.1/8', "1.2.3.4'; DROP"])
      expect(coarsenIp(bad)).toBeNull();
  });

  test('summarizeUserAgent names a browser and system, or nothing', () => {
    expect(summarizeUserAgent(CHROME_MAC)).toEqual({ browser: 'Chrome', os: 'macOS' });
    expect(summarizeUserAgent(FIREFOX_LINUX)).toEqual({ browser: 'Firefox', os: 'Linux' });
    expect(summarizeUserAgent(`${CHROME_MAC} Edg/130.0.0.0`).browser).toBe('Edge');
    expect(
      summarizeUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36',
      ),
    ).toEqual({
      browser: 'Chrome',
      os: 'Windows',
    });
    expect(summarizeUserAgent('HeadlessChrome/130.0.0.0 Linux').browser).toBe('Chrome');
    expect(summarizeUserAgent(null)).toEqual({ browser: null, os: null });
    expect(summarizeUserAgent('whatever')).toEqual({ browser: null, os: null });
  });
});
