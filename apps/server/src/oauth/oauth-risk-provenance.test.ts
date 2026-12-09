// sqlite-only: raw SQLite handle (sqliteClient)
// M4.1b (ADR-0035): loopback redirect URIs match on any port, followed through the whole chain (registration, authorize,
// consent, the code's binding, token, refresh); powerful permissions are never pre-ticked and the server never gives
// more than the owner's decision names; the consent screen and the permission dialog carry where the app came from
// (a coarse network label, never an address) and when.
import type { OAuthRequestView, PermissionRequestView } from '@seshatlas/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { pinClock } from '../mcp/fixtures-a.js';
import { rpc } from '../mcp/testing.js';
import { type TestServer, testServer } from '../test/harness.js';
import {
  authorize,
  dbAll,
  decide,
  exchange,
  grantCode,
  pkce,
  REDIRECT,
  refresh,
  register,
  requestId,
  resetOAuth,
  tablesHolding,
} from './testing.js';

let srv: TestServer;
beforeAll(async () => {
  pinClock(); // the /mcp bearer gate reads the wall clock, the app the harness clock
  // Behind a trusted proxy, so a test can say which address a registration came from.
  srv = await testServer({ SESHATLAS_TRUST_PROXY: 'true' });
  await srv.client.setup();
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await srv.close();
});
beforeEach(() => resetOAuth(srv));

const owner = () => srv.client;
const view = (rid: string) =>
  owner().ok<OAuthRequestView>(owner().get(`/api/oauth/requests/${rid}`));
const clientOf = async (body: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
  ((await (await register(srv.app, body, headers)).json()) as { client_id: string }).client_id;
const ask = (client_id: string, redirect_uri: string, scope?: string) =>
  authorize(srv.app, {
    client_id,
    redirect_uri,
    challenge: pkce().challenge,
    state: 's',
    ...(scope ? { scope } : {}),
  });

describe('loopback any port, the whole chain', () => {
  const USED = 'http://localhost:54321/callback';

  /** Registered at :7777, authorized and approved at :54321. */
  async function atOtherPort() {
    const client_id = await clientOf();
    const { verifier, challenge } = pkce();
    const res = await authorize(srv.app, { client_id, redirect_uri: USED, state: 's', challenge });
    const rid = requestId(res);
    const out = await owner().ok<{ redirect_to: string }>(
      decide(owner(), rid, { decision: 'approve', scopes: ['context:read'] }),
    );
    const code = new URL(out.redirect_to).searchParams.get('code') as string;
    return { client_id, verifier, code, rid, redirect_to: out.redirect_to };
  }

  it('shows the host and port that were really asked for, and sends the browser exactly there', async () => {
    const client_id = await clientOf();
    const rid = requestId(await ask(client_id, USED));
    // The consent screen names the address the code will be sent to, not the registered one.
    expect(await view(rid)).toMatchObject({
      redirect_uri: USED,
      redirect_host: 'localhost:54321',
      redirect_is_loopback: true,
    });
    const out = await owner().ok<{ redirect_to: string }>(decide(owner(), rid));
    const u = new URL(out.redirect_to);
    expect(u.origin + u.pathname).toBe(USED);
    expect(u.searchParams.get('code')).toMatch(/^slc_/);
    // The request and the code are bound to the address that was used.
    expect(
      (await dbAll<{ redirect_uri: string }>(srv, 'SELECT redirect_uri FROM oauth_requests'))[0],
    ).toEqual({
      redirect_uri: USED,
    });
    expect(
      (await dbAll<{ redirect_uri: string }>(srv, 'SELECT redirect_uri FROM oauth_codes'))[0],
    ).toEqual({
      redirect_uri: USED,
    });
  });

  it('the token endpoint wants the very same redirect_uri, character for character', async () => {
    // Attack: a program on the same computer that got hold of a code and redeems it with another port, or the registered one.
    for (const wrong of [
      REDIRECT, // what the client registered: not what authorize used
      'http://localhost:54322/callback',
      'http://localhost/callback',
      `${USED}/`,
      'http://127.0.0.1:54321/callback',
      'HTTP://LOCALHOST:54321/callback',
    ]) {
      const g = await atOtherPort();
      const res = await exchange(srv.app, g, { redirect_uri: wrong });
      expect(res.status, wrong).toBe(400);
      expect(((await res.json()) as { error: string }).error, wrong).toBe('invalid_grant');
      // burned: the right address does not rescue it
      expect((await exchange(srv.app, g, { redirect_uri: USED })).status, wrong).toBe(400);
    }
    // Leaving it out cannot hide the difference: the one registered address is not the one that was used.
    const g = await atOtherPort();
    const omitted = await exchange(srv.app, g, { redirect_uri: undefined });
    expect(omitted.status).toBe(400);
    expect(((await omitted.json()) as { error: string }).error).toBe('invalid_request');
  });

  it('works with the address that was used, and refresh needs no redirect_uri at all', async () => {
    const g = await atOtherPort();
    const first = await exchange(srv.app, g, { redirect_uri: USED });
    expect(first.status).toBe(200);
    const t = (await first.json()) as { refresh_token: string; scope: string };
    expect(t.scope).toBe('context:read');
    const again = await refresh(srv.app, g.client_id, t.refresh_token);
    expect(again.status).toBe(200);
    expect(((await again.json()) as { scope: string }).scope).toBe('context:read');
  });

  it('the registered client id is not enough to use another path or host', async () => {
    // Attack: someone who learned the (public) client id asking for a code to be delivered elsewhere.
    const client_id = await clientOf();
    for (const uri of [
      'http://localhost:54321/other',
      'http://127.0.0.1:54321/callback',
      'http://[::1]:54321/callback',
      'https://localhost:54321/callback',
      'https://evil.example/callback',
    ])
      expect((await ask(client_id, uri)).status, uri).toBe(400);
    expect(await dbAll(srv, 'SELECT id FROM oauth_requests')).toEqual([]);
  });
});

describe('powerful permissions are never pre-ticked (the consent screen)', () => {
  const HIGH = ['entities:read_sensitive', 'interpretations:write'];

  it('leaves a high-risk permission the app asked for unticked, and says what the app asked', async () => {
    const client_id = await clientOf();
    const rid = requestId(
      await ask(client_id, REDIRECT, 'readings:read entities:read_sensitive interpretations:write'),
    );
    const v = await view(rid);
    // The screen still lists everything the app asked for, with the risk of each ...
    expect(v.scopes_requested.map((s) => [s.scope, s.risk])).toEqual([
      ['readings:read', 'medium'],
      ['entities:read_sensitive', 'high'],
      ['interpretations:write', 'high'],
    ]);
    expect(v.scopes_new).toEqual(['readings:read', ...HIGH]);
    // ... and ticks only the ones that are not powerful.
    expect(v.scopes_default).toEqual(['readings:read']);
  });

  it('can start with nothing ticked when the app asked only for powerful permissions', async () => {
    const client_id = await clientOf();
    const v = await view(requestId(await ask(client_id, REDIRECT, 'interpretations:write')));
    expect(v.scopes_requested.map((s) => s.scope)).toEqual(['interpretations:write']);
    expect(v.scopes_default).toEqual([]);
  });

  it('keeps ticked what a returning app already holds, but never ticks a new powerful one', async () => {
    const g = await grantCode(srv, owner(), {
      scope: 'readings:read entities:read_sensitive',
      approve: { decision: 'approve', scopes: ['readings:read', 'entities:read_sensitive'] },
    });
    const v = await view(
      requestId(
        await ask(
          g.client_id,
          REDIRECT,
          'readings:read entities:read_sensitive interpretations:write',
        ),
      ),
    );
    expect(v.scopes_default).toEqual(['readings:read', 'entities:read_sensitive']);
    expect(v.scopes_new).toEqual(['interpretations:write']);
  });

  it('gives the app only what was ticked, and the token response says so (RFC 6749 section 3.3)', async () => {
    // The app asked for three; the owner ticked one. The app must be told it got less.
    const g = await grantCode(srv, owner(), {
      scope: 'readings:read entities:read_sensitive interpretations:write',
      approve: { decision: 'approve', scopes: ['readings:read'] },
    });
    const res = await exchange(srv.app, g);
    expect(res.status).toBe(200);
    const t = (await res.json()) as { scope: string; refresh_token: string };
    expect(t.scope).toBe('readings:read');
    // The grant, the client record and the audit trail say the same.
    expect(
      (await dbAll<{ scopes: string }>(srv, 'SELECT scopes FROM oauth_clients'))[0]?.scopes,
    ).toBe('["readings:read"]');
    const audit = await dbAll<{ details: string }>(
      srv,
      "SELECT details FROM audit_events WHERE action = 'oauth.client_approved'",
    );
    expect(JSON.parse(audit.at(-1)?.details ?? '{}')).toMatchObject({
      scopes: ['readings:read'],
      left_out_by_owner: HIGH,
    });
    // Nothing widens later: not by a refresh that names what was left out, nor by one that names nothing.
    for (const scope of HIGH) {
      const wide = await refresh(srv.app, g.client_id, t.refresh_token, { scope });
      expect(wide.status, scope).toBe(400);
      expect(((await wide.json()) as { error: string }).error).toBe('invalid_scope');
    }
  });

  it('a powerful permission is given when the owner ticks it on purpose, and not otherwise', async () => {
    const g = await grantCode(srv, owner(), {
      scope: 'readings:read entities:read_sensitive',
      approve: { decision: 'approve', scopes: ['readings:read', 'entities:read_sensitive'] },
    });
    const t = (await (await exchange(srv.app, g)).json()) as { scope: string };
    expect(t.scope).toBe('readings:read entities:read_sensitive');
  });

  it('never trusts the screen: the decision is exactly the list it carries', async () => {
    // Attack: a tampered or stale page. The server grants the listed scopes and nothing else, whatever was asked.
    const client_id = await clientOf();
    const rid = requestId(await ask(client_id, REDIRECT, 'readings:read interpretations:write'));
    const send = (body: Record<string, unknown>) =>
      owner().post(`/api/oauth/requests/${rid}/decision`, {
        decision: 'approve',
        redaction_profile: 'pseudonymize',
        can_see_clients: false,
        ...body,
      });
    // an empty list is not "everything it asked for", and neither is a missing one
    expect((await send({ scopes: [] })).status).toBe(422);
    expect((await send({})).status).toBe(422);
    expect((await send({ scopes: ['readings:read', 'unlimited'] })).status).toBe(422);
    expect(await dbAll(srv, 'SELECT code_hash FROM oauth_codes')).toEqual([]);
    expect((await send({ scopes: ['readings:read'] })).status).toBe(200);
    expect(
      (await dbAll<{ scopes: string }>(srv, 'SELECT scopes FROM oauth_codes'))[0]?.scopes,
    ).toBe('["readings:read"]');
  });
});

describe('where the app came from, and when', () => {
  const FROM = { 'x-forwarded-for': '203.0.113.77' };

  it('records a coarse network at registration, never the address', async () => {
    const ids = [
      await clientOf({}, FROM),
      await clientOf({}, { 'x-forwarded-for': '2001:0db8:abcd:0012::1' }),
    ];
    const from = new Map(
      (
        await dbAll<{ id: string; registered_from: string | null }>(
          srv,
          'SELECT id, registered_from FROM oauth_clients',
        )
      ).map((r) => [r.id, r.registered_from]),
    );
    expect(ids.map((id) => from.get(id))).toEqual(['203.0.113.0/24', '2001:db8:abcd::/48']);
    // The full address is in no table (the audit log and the rate limiter's memory included).
    expect(await tablesHolding(srv, '203.0.113.77')).toEqual([]);
    expect(await tablesHolding(srv, '0012::1')).toEqual([]);
  });

  it('does not echo it to the app, and does not put it in the audit log', async () => {
    const res = await register(srv.app, {}, FROM);
    expect(await res.text()).not.toContain('203.0.113');
    expect(
      await dbAll(srv, "SELECT details FROM audit_events WHERE details LIKE '%203.0.113%'"),
    ).toEqual([]);
  });

  it('is empty ("unknown") when the caller cannot be placed', async () => {
    // Not an address at all (and no proxy header the server would believe): nothing is made up.
    await clientOf({}, { 'x-forwarded-for': 'not-an-address' });
    expect(await dbAll(srv, 'SELECT registered_from FROM oauth_clients')).toEqual([
      { registered_from: null },
    ]);
  });

  it('is on the consent screen with the times and the hosts the app registered', async () => {
    const client_id = await clientOf(
      { redirect_uris: [REDIRECT, 'http://127.0.0.1:9000/cb'] },
      FROM,
    );
    const first = await view(requestId(await ask(client_id, REDIRECT)));
    expect(first.provenance).toMatchObject({
      approved_at: null,
      last_used_at: null,
      registered_from: '203.0.113.0/24',
      redirect_hosts: ['localhost:7777', '127.0.0.1:9000'],
    });
    expect(first.provenance?.registered_at).toMatch(/^\d{4}-\d\d-\d\dT/);
    // After the owner approved it, "approved" is a time too.
    const rid = requestId(await ask(client_id, REDIRECT));
    await owner().ok(decide(owner(), rid));
    const again = await view(requestId(await ask(client_id, REDIRECT)));
    expect(again.provenance?.approved_at).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(again.provenance?.registered_from).toBe('203.0.113.0/24');
  });

  it('is on the app card, and absent for a token the owner made here', async () => {
    const g = await grantCode(srv, owner(), { reg: {} });
    await sqliteClient(srv.ctx.db)
      .prepare('UPDATE oauth_clients SET registered_from = ? WHERE id = ?')
      .run('198.51.100.0/24', g.client_id);
    const app = await owner().ok<{ registered_from: string | null }>(
      owner().get(`/api/connected-apps/${g.client_id}`),
    );
    expect(app.registered_from).toBe('198.51.100.0/24');
    const local = await owner().ok<{ app: { registered_from: string | null } }>(
      owner().post('/api/connected-apps/local-tokens', { name: 'Desk' }),
    );
    expect(local.app.registered_from).toBeNull();
  });

  it('is in the permission request, so the dialog can show it', async () => {
    const id = await clientOf({}, FROM);
    const g = await grantCode(srv, owner(), {
      client_id: id,
      scope: 'context:read',
      approve: { decision: 'approve', scopes: ['context:read'] },
    });
    const t = (await (await exchange(srv.app, g)).json()) as { access_token: string };
    // A tool the app has no permission for: refused, and the owner is asked.
    const r = await rpc(srv.app, t.access_token, 'tools/call', {
      name: 'search_readings',
      arguments: { query: 'x' },
    });
    expect(r.status).toBe(403);
    const { items } = await owner().ok<{ items: PermissionRequestView[] }>(
      owner().get('/api/permission-requests'),
    );
    expect(items[0]?.provenance).toMatchObject({
      registered_from: '203.0.113.0/24',
      redirect_hosts: ['localhost:7777'],
    });
    // The refused call itself counts as the app's last use.
    expect(items[0]?.provenance?.last_used_at).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(items[0]?.provenance?.approved_at).toMatch(/^\d{4}-\d\d-\d\dT/);
  });
});

describe('the permission dialog does not hand out powerful permissions by default', () => {
  const MISSING = '01a1915b-e080-7257-b9b2-4b8f561d0000';
  const waiting = async () =>
    (await owner().ok<{ items: PermissionRequestView[] }>(owner().get('/api/permission-requests')))
      .items;
  const clientScopes = async () =>
    (await dbAll<{ scopes: string }>(srv, 'SELECT scopes FROM oauth_clients'))[0]?.scopes;

  it('an answer that names nothing gives the ordinary permissions and leaves the powerful ones out', async () => {
    const g = await grantCode(srv, owner(), {
      scope: 'packs:read',
      approve: { decision: 'approve', scopes: ['packs:read'] },
    });
    const t = (await (await exchange(srv.app, g)).json()) as { access_token: string };
    // get_entity_chart needs a low-risk and a high-risk permission at once.
    const chart = () =>
      rpc(srv.app, t.access_token, 'tools/call', {
        name: 'get_entity_chart',
        arguments: { entity_id: MISSING },
      });
    expect((await chart()).status).toBe(403);
    const both = (await waiting())[0] as PermissionRequestView;
    expect(both.scopes).toEqual(['context:read', 'entities:read_sensitive']);
    expect(both.risk).toBe('high');
    await owner().ok(owner().post(`/api/permission-requests/${both.id}/grant`, {}));
    expect(await clientScopes()).toBe('["packs:read","context:read"]');
    // The call is still refused, now only for the powerful one, and asks the owner again.
    expect((await chart()).status).toBe(403);
    const only = (await waiting())[0] as PermissionRequestView;
    expect(only.scopes).toEqual(['entities:read_sensitive']);
    // Nothing ordinary left to give: an empty answer is refused rather than read as "everything".
    expect((await owner().post(`/api/permission-requests/${only.id}/grant`, {})).status).toBe(422);
    expect(await clientScopes()).toBe('["packs:read","context:read"]');
    // Naming the powerful permission gives exactly that.
    const done = await owner().ok<{ app: { scopes: string[] } }>(
      owner().post(`/api/permission-requests/${only.id}/grant`, {
        scopes: ['entities:read_sensitive'],
      }),
    );
    expect(done.app.scopes).toEqual(['packs:read', 'context:read', 'entities:read_sensitive']);
  });
});
