// sqlite-only: raw SQLite handle (sqliteClient)
import { describe, expect, it } from 'vitest';
import { testServer } from '../test/harness.js';
import { connect, exchange, grantCode, refresh, register } from './testing.js';
import { sqliteClient } from '../db/sqlite.js';

describe('oauth housekeeping and small RFC points', () => {
  it('accepts the Basic scheme in any case (RFC 7617)', async () => {
    const srv = await testServer();
    await srv.client.setup();
    const reg = (await (
      await register(srv.app, { token_endpoint_auth_method: 'client_secret_basic' })
    ).json()) as { client_id: string; client_secret: string };
    const g = await grantCode(srv, srv.client, { client_id: reg.client_id });
    const basic = `basic ${Buffer.from(`${reg.client_id}:${reg.client_secret}`).toString('base64')}`;
    const res = await exchange(srv.app, g, {}, { authorization: basic });
    expect(res.status).toBe(200);
    await srv.close();
  });

  it('counts only live tokens: a rotated refresh token is spent', async () => {
    const srv = await testServer();
    await srv.client.setup();
    const g = await connect(srv, srv.client);
    const r1 = (await (await refresh(srv.app, g.client_id, g.refresh_token)).json()) as {
      refresh_token: string;
    };
    await refresh(srv.app, g.client_id, r1.refresh_token);
    const apps = await srv.client.ok<{ id: string; active_tokens: number }[]>(
      srv.client.get('/api/connected-apps'),
    );
    // the original access token plus two more, and only the newest refresh token
    expect(apps.find((a) => a.id === g.client_id)?.active_tokens).toBe(4);
    await srv.close();
  });

  it('deletes old requests, codes and tokens when the list is read', async () => {
    const srv = await testServer();
    await srv.client.setup();
    await connect(srv, srv.client);
    const count = (t: string) =>
      (sqliteClient(srv.ctx.db).prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
    expect(count('oauth_tokens')).toBe(2);
    expect(count('oauth_codes')).toBe(1);
    srv.advance(8 * 24 * 3_600_000);
    await srv.client.ok(srv.client.get('/api/connected-apps'));
    expect(count('oauth_tokens')).toBe(1); // the refresh token lives 30 days
    expect(count('oauth_codes')).toBe(0);
    expect(count('oauth_requests')).toBe(0);
    srv.advance(40 * 24 * 3_600_000);
    await srv.client.login(); // the owner's session (30 days) ran out too
    await srv.client.ok(srv.client.get('/api/connected-apps'));
    expect(count('oauth_tokens')).toBe(0);
    await srv.close();
  });
});
