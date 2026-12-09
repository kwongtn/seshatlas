// sqlite-only: raw SQLite handle (sqliteClient)
// M4.1 independent review (findings J*). Each block names the attack; a test that fails is a confirmed hole.
import { Writable } from 'node:stream';
import { type ConnectedApp, type PermissionRequestView, routes } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { createLogger } from '../log.js';
import {
  authorize,
  connect,
  pkce,
  REDIRECT,
  RESOURCE,
  register,
  requestId,
  resetOAuth,
  token as tokenReq,
} from '../oauth/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { count, newReading, pinClock, sql, tick, tokenWith } from './fixtures-a.js';
import { localToken, rpc } from './testing.js';

const servers: TestServer[] = [];
afterAll(() => Promise.all(servers.map((s) => s.close())));

/** A server with the operator's variable unset (the default deployment): the owner's switch decides. */
async function owned(
  env: Record<string, string> = {},
): Promise<{ srv: TestServer; owner: TestClient }> {
  const srv = await testServer({ SESHATLAS_MCP_ENABLED: '', ...env });
  servers.push(srv);
  await srv.client.setup();
  return { srv, owner: srv.client };
}

describe('switch off: nothing answers differently from a path that does not exist', () => {
  const PATHS = [
    '/mcp',
    '/mcp/',
    '/mcp//',
    '/mcp?x=1',
    '/MCP',
    '/Mcp',
    '/%6dcp',
    '/mcp%2f',
    '/mcp/x',
    '//mcp',
    '/./mcp',
    '/oauth/register',
    '/oauth/register/',
    '/OAuth/register',
    '/oauth/authorize',
    '/oauth/authorize/',
    '/oauth/token',
    '/oauth/token/',
    '/oauth/revoke',
    '/oauth/%72egister',
    '/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource/',
    '/.well-known/oauth-protected-resource/mcp',
    '/.well-known/oauth-protected-resource/mcp/',
    '/.well-known/oauth-authorization-server',
    '/.well-known/oauth-authorization-server/mcp',
    '/.well-known/openid-configuration',
    '/.well-known/OAuth-Protected-Resource',
  ];
  const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

  it('every method on every path answers like a path that does not exist', async () => {
    const { srv } = await owned();
    const go = async (path: string, method: string) => {
      const res = await srv.app.request(path, {
        method,
        headers: {
          host: 'localhost',
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          authorization: 'Bearer abc',
          origin: 'http://localhost',
        },
        ...(method === 'GET' || method === 'HEAD' ? {} : { body: '{}' }),
      });
      const text = await res.text();
      return {
        status: res.status,
        type: res.headers.get('content-type'),
        www: res.headers.get('www-authenticate'),
        cors: res.headers.get('access-control-allow-origin'),
        allow: res.headers.get('allow'),
        text,
      };
    };
    const seen: string[] = [];
    for (const method of METHODS) {
      const ref = await go('/definitely-nothing-here', method);
      for (const path of PATHS) {
        const got = await go(path, method);
        const leak = got.www || got.cors || /oauth|bearer|mcp/i.test(got.text);
        // A non-GET to an unknown path is the generic 405, to a registered-but-off path a 404: neither says anything about MCP.
        const differs =
          ![404, 405].includes(got.status) ||
          (got.status !== ref.status && (method === 'GET' || method === 'HEAD'));
        if (leak || differs || got.type !== ref.type)
          seen.push(
            `${method} ${path} -> ${got.status} ${got.type} www=${got.www} (ref ${ref.status} ${ref.type})`,
          );
      }
    }
    expect(seen).toEqual([]);
  }, 60_000);

  it('the consent API is closed and DCR creates nothing', async () => {
    const { srv, owner } = await owned();
    const reg = await srv.app.request('/oauth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_name: 'x', redirect_uris: ['http://localhost:7777/cb'] }),
    });
    expect(reg.status).toBe(404);
    const n = sqliteClient(srv.ctx.db).prepare('select count(*) as n from oauth_clients').get() as {
      n: number;
    };
    expect(n.n).toBe(0);
    const r = await owner.get('/api/oauth/requests/01a1915b-e080-7257-b9b2-4b8f561d0000');
    expect(r.status).toBe(404);
  });
});

describe('who can reach the switch', () => {
  it('a bearer token (local or otherwise) is a 401, with or without a cookie-less request', async () => {
    const { srv, owner } = await owned();
    const lt = await localToken(owner, { scopes: ['context:read'] });
    for (const path of ['/api/mcp/enabled']) {
      const res = await srv.app.request(path, {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${lt.token}`,
          'content-type': 'application/json',
          origin: 'http://localhost',
        },
        body: JSON.stringify({ enabled: true }),
      });
      expect(res.status).toBe(401);
    }
    const status = await owner.ok<{ enabled: boolean }>(owner.get('/api/mcp/status'));
    expect(status.enabled).toBe(false);
  });
});

describe('regression sweep: no contract route accepts a bearer token', () => {
  it('every session route refuses an app token (local and OAuth) with a 401, whatever the method', async () => {
    const srv = await testServer();
    servers.push(srv);
    const owner = srv.client;
    await owner.setup();
    const lt = await localToken(owner, {
      scopes: [
        'context:read',
        'packs:read',
        'readings:read',
        'entities:read',
        'interpretations:write',
      ],
    });
    const oa = await connect(srv, owner, {});
    const id = '01a1915b-e080-7257-b9b2-4b8f561d0000';
    const bad: string[] = [];
    for (const [key, spec] of Object.entries(routes as Record<string, { auth: string }>)) {
      if (spec.auth !== 'session') continue;
      const [method, tpl] = key.split(' ') as [string, string];
      const path = tpl.replace(/:[a-z_]+/g, id);
      for (const tok of [lt.token, oa.access_token]) {
        const res = await srv.app.request(path, {
          method,
          headers: {
            authorization: `Bearer ${tok}`,
            origin: 'http://localhost',
            'content-type': 'application/json',
            'x-csrf-token': owner.csrf ?? '',
          },
          ...(method === 'GET' || method === 'DELETE' ? {} : { body: '{}' }),
        });
        if (res.status !== 401)
          bad.push(`${key} ${tok === lt.token ? 'pat' : 'oauth'} -> ${res.status}`);
      }
    }
    expect(bad).toEqual([]);
  }, 120_000);
});

describe('permission requests', () => {
  let srv: TestServer;
  let owner: TestClient;
  let r1: string;
  const logLines: string[] = [];
  beforeAll(async () => {
    pinClock();
    const sink = new Writable({
      write(chunk, _e, done) {
        logLines.push(String(chunk));
        done();
      },
    });
    srv = await testServer({}, { log: createLogger('trace', sink) });
    servers.push(srv);
    owner = srv.client;
    await owner.setup();
    r1 = await newReading(owner);
  }, 60_000);
  afterAll(() => vi.useRealTimers());

  const app = async (scopes: string[]) => {
    const t = await tokenWith(owner, scopes);
    await owner.ok(owner.patch(`/api/connected-apps/${t.id}`, { rate_limit_per_min: 6000 }));
    return t;
  };
  const pending = async () =>
    (
      await owner.ok<{ items: PermissionRequestView[] }>(
        owner.get('/api/permission-requests?status=all'),
      )
    ).items;
  const tools = (tok: string, name: string, args: Record<string, unknown> = {}) =>
    rpc(srv.app, tok, 'tools/call', { name, arguments: args });

  it('a hostile tool, resource or prompt name leaves no request, no audit text and no giant log line', async () => {
    const t = await app(['context:read']);
    const before = {
      rows: await count(srv, 'permission_requests'),
      audits: await count(srv, 'audit_events'),
    };
    logLines.length = 0;
    const huge = `${'x'.repeat(200_000)}‮<script>alert(1)</script>`;
    for (const name of [
      huge,
      'get_reading​',
      'GET_READING',
      'get_reading ',
      '../get_reading',
      'resource:x',
      '',
    ]) {
      const r = await tools(t.token, name, { reading_id: r1 });
      expect([200, 400, 403, 404]).toContain(r.status);
    }
    for (const uri of [
      `seshatlas://readings/${'a'.repeat(100_000)}`,
      'file:///etc/passwd',
      `seshatlas://${huge}`,
    ]) {
      const r = await rpc(srv.app, t.token, 'resources/read', { uri });
      expect([200, 400, 403, 404]).toContain(r.status);
    }
    await rpc(srv.app, t.token, 'prompts/get', { name: huge, arguments: {} });
    // A URI that fits a real resource template is a real refusal; the stored name is ours, never the caller's text.
    const tools_ = (
      await sql<{ tool: string }>(
        srv,
        'select tool from permission_requests where client_id = ?',
        t.id,
      )
    ).map((r) => r.tool);
    expect(tools_.every((x) => /^(resource:[a-z_]+|[a-z_]+)$/.test(x) && x.length < 40)).toBe(true);
    expect((await count(srv, 'permission_requests')) - before.rows).toBeLessThanOrEqual(2);
    const audits = await sql<{ details: string; target_id: string | null }>(
      srv,
      'select details, target_id from audit_events where actor = ? order by rowid desc',
      `mcp:${t.id}`,
    );
    for (const a of audits) {
      expect(a.details.length).toBeLessThan(2000);
      expect(a.details).not.toContain('xxxxxxxx');
    }
    expect(await count(srv, 'audit_events')).toBeLessThanOrEqual(before.audits + 10);
    for (const l of logLines) expect(l.length, l.slice(0, 200)).toBeLessThan(5000);
  });

  it('a burst of concurrent refusals leaves one row per missing set and counts every one', async () => {
    const t = await app(['context:read']);
    const calls = Array.from({ length: 150 }, (_, i) =>
      tools(t.token, i % 2 ? 'get_reading' : 'list_entities', i % 2 ? { reading_id: r1 } : {}),
    );
    const out = await Promise.all(calls);
    expect(out.every((r) => r.status === 403)).toBe(true);
    const mine = (await pending()).filter((r) => r.client.id === t.id);
    expect(mine.map((r) => r.scopes.join()).sort()).toEqual(['entities:read', 'readings:read']);
    expect(mine.reduce((n, r) => n + r.count, 0)).toBe(150);
  });

  it('a grant for app A never reaches app B, a revoked app, or a deleted app', async () => {
    const a = await app(['context:read']);
    const b = await app(['context:read']);
    const gone = await app(['context:read']);
    const rev = await app(['context:read']);
    for (const x of [a, b, gone, rev]) await tools(x.token, 'get_reading', { reading_id: r1 });
    const reqs = await pending();
    const of = (id: string) =>
      reqs.find((r) => r.client.id === id && r.scopes.join() === 'readings:read');
    await owner.ok(owner.post(`/api/connected-apps/${rev.id}/revoke`));
    await owner.ok(owner.delete(`/api/connected-apps/${gone.id}`));
    // the revoked and the deleted app have nothing left to grant
    for (const x of [gone, rev]) {
      const res = await owner.post(`/api/permission-requests/${of(x.id)?.id ?? 'x'}/grant`, {});
      expect([404, 422]).toContain(res.status);
    }
    expect((await pending()).filter((r) => [gone.id, rev.id].includes(r.client.id))).toEqual([]);
    await owner.ok(owner.post(`/api/permission-requests/${of(a.id)?.id}/grant`, {}));
    const apps = await owner.ok<ConnectedApp[]>(owner.get('/api/connected-apps'));
    expect(apps.find((x) => x.id === a.id)?.scopes).toContain('readings:read');
    expect(apps.find((x) => x.id === b.id)?.scopes).toEqual(['context:read']);
    expect((await tools(b.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    expect((await tools(rev.token, 'get_reading', { reading_id: r1 })).status).toBe(401);
  });

  it('replays, a stale second tab and an expired request cannot grant or deny twice', async () => {
    const t = await app(['context:read']);
    await tools(t.token, 'search_readings', {});
    const req = (await pending()).find(
      (r) => r.client.id === t.id && r.scopes.join() === 'readings:read',
    );
    expect(req).toBeTruthy();
    const first = await owner.post(`/api/permission-requests/${req?.id}/grant`, {
      scopes: ['readings:read'],
    });
    expect(first.status).toBe(200);
    expect(
      (await owner.post(`/api/permission-requests/${req?.id}/grant`, { scopes: ['readings:read'] }))
        .status,
    ).toBe(409);
    expect((await owner.post(`/api/permission-requests/${req?.id}/deny`, {})).status).toBe(409);
    // narrow it again: the next refusal re-opens the SAME request, it does not stack rows
    await owner.ok(owner.patch(`/api/connected-apps/${t.id}`, { scopes: ['context:read'] }));
    await tools(t.token, 'search_readings', {});
    const again = (await pending()).filter(
      (r) => r.client.id === t.id && r.scopes.join() === 'readings:read',
    );
    expect(again.length).toBe(1);
    expect(again[0]?.status).toBe('pending');
    // expiry: seven days later the old request is gone and cannot be granted
    tick(srv, 8 * 86_400_000);
    const late = await owner.post(`/api/permission-requests/${again[0]?.id}/grant`, {});
    expect(late.status).toBe(404);
  });

  it('only the owner session can widen: no CSRF, a foreign Origin, an unknown scope, an empty list', async () => {
    const t = await app(['context:read']);
    const patch = (body: unknown, sent = {}) =>
      owner.patch(`/api/connected-apps/${t.id}`, body as never, sent);
    expect(
      (await patch({ scopes: ['context:read', 'readings:read'] }, { noCsrf: true })).status,
    ).toBe(403);
    expect(
      (
        await patch(
          { scopes: ['context:read', 'readings:read'] },
          { headers: { origin: 'https://evil.example' } },
        )
      ).status,
    ).toBe(403);
    for (const bad of [
      ['admin'],
      ['readings:write'],
      ['followups:write'],
      ['*'],
      [],
      ['context:read', 'context:read '],
      ['CONTEXT:READ'],
    ])
      expect([422, 400], JSON.stringify(bad)).toContain((await patch({ scopes: bad })).status);
    const apps = await owner.ok<ConnectedApp[]>(owner.get('/api/connected-apps'));
    expect(apps.find((x) => x.id === t.id)?.scopes).toEqual(['context:read']);
  });
});

describe('OAuth grants against live tokens', () => {
  let srv: TestServer;
  let owner: TestClient;
  let r1: string;
  beforeAll(async () => {
    pinClock();
    srv = await testServer();
    servers.push(srv);
    owner = srv.client;
    await owner.setup();
    r1 = await newReading(owner);
  }, 60_000);
  const tools = (tok: string, name: string, args: Record<string, unknown> = {}) =>
    rpc(srv.app, tok, 'tools/call', { name, arguments: args });
  const refresh = (client_id: string, refresh_token: string, extra: Record<string, string> = {}) =>
    tokenReq(srv.app, {
      grant_type: 'refresh_token',
      client_id,
      refresh_token,
      resource: RESOURCE,
      ...extra,
    });
  const patch = (id: string, body: unknown) =>
    owner.patch(`/api/connected-apps/${id}`, body as never);

  it('narrowing and revoking cut access AND refresh tokens on the very next call', async () => {
    const g = await connect(srv, owner, {
      approve: { decision: 'approve', scopes: ['context:read', 'readings:read'] },
    });
    expect((await tools(g.access_token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    await owner.ok(patch(g.client_id, { scopes: ['context:read'] }));
    expect((await tools(g.access_token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    const r = await refresh(g.client_id, g.refresh_token);
    const body = (await r.json()) as { access_token: string; refresh_token: string; scope: string };
    expect(body.scope).toBe('context:read');
    expect((await tools(body.access_token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    // asking for more than the client holds on refresh is refused even though the first grant had it
    const greedy = await refresh(g.client_id, body.refresh_token, { scope: 'readings:read' });
    expect(greedy.status).toBe(400);
    await owner.ok(owner.post(`/api/connected-apps/${g.client_id}/revoke`));
    expect((await tools(body.access_token, 'tools/list')).status).toBe(401);
    expect((await refresh(g.client_id, body.refresh_token)).status).toBe(401);
  });

  it('a local token follows widening and narrowing on its next call, and a deleted app is gone', async () => {
    const t = await tokenWith(owner, ['context:read']);
    await owner.ok(patch(t.id, { rate_limit_per_min: 6000 }));
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    await owner.ok(patch(t.id, { scopes: ['context:read', 'readings:read'] }));
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    await owner.ok(patch(t.id, { scopes: ['context:read'] }));
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    await owner.ok(owner.delete(`/api/connected-apps/${t.id}`));
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(401);
  });

  it('widening reaches the refresh token too, but never past the client grant', async () => {
    const g = await connect(srv, owner, {
      approve: { decision: 'approve', scopes: ['context:read'] },
    });
    await owner.ok(patch(g.client_id, { scopes: ['context:read', 'readings:read'] }));
    const r = await refresh(g.client_id, g.refresh_token, { scope: 'readings:read' });
    expect(r.status).toBe(200);
    const body = (await r.json()) as { access_token: string; scope: string };
    expect(body.scope).toBe('readings:read');
    expect((await tools(body.access_token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    await owner.ok(patch(g.client_id, { scopes: ['context:read'] }));
    // the token was narrowed to readings:read alone, so nothing is left of it: refused as a bad token
    expect((await tools(body.access_token, 'get_reading', { reading_id: r1 })).status).toBe(401);
    // narrow-after-widen: the token row may still list the scope, the call may not use it
    await owner.ok(patch(g.client_id, { scopes: ['context:read', 'stats:read'] }));
    // write-through gave the (once narrowed) token the new stats:read; readings:read stays out of reach
    expect((await tools(body.access_token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    expect((await tools(body.access_token, 'get_statistics', {})).status).toBe(200);
  });

  it('the consent decision cannot carry anything but the screen: no extra keys, no other scopes than the catalogue', async () => {
    const reg = (await (await register(srv.app)).json()) as {
      client_id: string;
    };
    const { challenge } = pkce();
    const id = requestId(
      await authorize(srv.app, { client_id: reg.client_id, redirect_uri: REDIRECT, challenge }),
    );
    const base = { decision: 'approve', redaction_profile: 'pseudonymize', can_see_clients: false };
    for (const extra of [
      { scopes: ['context:read'], client_id: 'mcp_other' },
      { scopes: ['context:read'], request: 'x' },
      { scopes: ['context:read', 'readings:write'] },
      { scopes: ['*'] },
      { scopes: [] },
      { scopes: 'context:read' },
    ])
      expect(
        (await owner.post(`/api/oauth/requests/${id}/decision`, { ...base, ...extra })).status,
        JSON.stringify(extra),
      ).toBe(422);
    // still open after all those: a real decision works exactly once
    const ok = await owner.post(`/api/oauth/requests/${id}/decision`, {
      ...base,
      scopes: ['context:read'],
    });
    expect(ok.status).toBe(200);
    expect(
      (
        await owner.post(`/api/oauth/requests/${id}/decision`, {
          ...base,
          scopes: ['context:read', 'readings:read'],
        })
      ).status,
    ).toBe(409);
    const apps = await owner.ok<ConnectedApp[]>(owner.get('/api/connected-apps'));
    expect(apps.find((a) => a.id === reg.client_id)?.scopes).toEqual(['context:read']);
  });

  it('scope parameters: absent, empty, blank, duplicated and unknown', async () => {
    const reg = (await (await register(srv.app)).json()) as {
      client_id: string;
    };
    const view = async (scope: string | undefined) => {
      const { challenge } = pkce();
      const res = await authorize(srv.app, {
        client_id: reg.client_id,
        redirect_uri: REDIRECT,
        challenge,
        ...(scope !== undefined ? { scope } : {}),
      });
      if (res.status !== 302 || !(res.headers.get('location') ?? '').includes('/oauth/consent'))
        return `err ${res.headers.get('location')?.split('?')[1] ?? res.status}`;
      const v = await owner.ok<{ scopes_requested: { scope: string }[]; scope_source: string }>(
        owner.get(`/api/oauth/requests/${requestId(res)}`),
      );
      return `${v.scope_source}:${v.scopes_requested.map((s) => s.scope).join(',')}`;
    };
    expect(await view(undefined)).toBe('default:context:read');
    expect(await view('')).toBe('default:context:read');
    expect(await view('  ')).toBe('default:context:read');
    expect(await view('readings:read readings:read')).toBe('requested:readings:read');
    expect(await view('readings:read  stats:read')).toBe('requested:readings:read,stats:read');
    expect(await view('readings:read admin')).toMatch(/^err .*invalid_scope/);
    expect(await view('readings:write')).toMatch(/^err .*invalid_scope/);
    expect(await view('READINGS:READ')).toMatch(/^err .*invalid_scope/);
    expect(await view('x'.repeat(5000))).toMatch(/^err .*invalid_scope/);
  });
});

describe('owner exports: an unlinked name in every free-text field, every format', () => {
  it('is replaced under pseudonymize and strip in markdown, json and markdown_json, file and clipboard', async () => {
    const srv = await testServer();
    servers.push(srv);
    const c = srv.client;
    await c.setup();
    const ent = (b: Record<string, unknown>) =>
      c.ok<{ id: string }>(c.post('/api/entities', b), 201);
    const [n1, n2, n3, n4, n5, n6] = [
      'Zephyrine Okonkwo',
      'Quillon Vasquez',
      'Marguerite Tanaka',
      'Ottoline Brandt',
      'Wilhelmina Sato',
      'Barnaby Ngata',
    ];
    for (const [i, n] of [n1, n2, n3, n4, n5, n6].entries())
      await ent({ type: 'person', name: n, aliases: [`Alias${i}Nick`] });
    const base = threeCard({
      question: `Question names ${n1}`,
      context_notes: `Notes name ${n2} and Alias1Nick`,
      tags: [`tag-${n3}`],
      location: { name: `Cafe of ${n4}` },
      placements: threeCard().placements.map((p, i) => ({
        ...p,
        note: i === 0 ? `Card note: ${n5}` : null,
      })),
    });
    const prior = await c.ok<{ reading: { id: string } }>(
      c.post('/api/readings', threeCard({ question: `Earlier: ${n6} asked` })),
      201,
    );
    const rd = await c.ok<{ reading: { id: string } }>(c.post('/api/readings', base), 201);
    const id = rd.reading.id;
    await c
      .ok(
        c.post(`/api/readings/${id}/interpretations`, {
          body_markdown: `My own view mentions ${n3}.\n\n\`\`\`json\n{"seshatlas_trailer":1,"summary":"Summary of ${n4}"}\n\`\`\``,
          author: { type: 'human' },
        }),
        201,
      )
      .catch(() => undefined);
    const leaks: string[] = [];
    for (const profile of ['pseudonymize', 'strip'] as const)
      for (const destination of ['clipboard', 'file'] as const)
        for (const format of ['markdown', 'markdown_json', 'json'] as const) {
          const res = await c.ok<{ content: string }>(
            c.post(`/api/readings/${id}/exports`, {
              destination,
              format,
              redaction_profile: profile,
              toggles: { history: 5 },
            }),
            201,
          );
          for (const n of [n1, n2, n3, n4, n5, n6, 'Alias1Nick', 'Zephyrine', 'Okonkwo'])
            if (res.content.includes(n)) leaks.push(`${profile}/${destination}/${format}: ${n}`);
        }
    expect(prior.reading.id).not.toBe(id);
    expect(leaks).toEqual([]);
  });
});

describe("J1: a stale screen must not undo another change to an app's permissions", () => {
  it('add_scopes and remove_scopes change only what they name, whatever the stale screen thought', async () => {
    const srv = await testServer();
    servers.push(srv);
    const owner = srv.client;
    await owner.setup();
    const t = await tokenWith(owner, ['context:read', 'readings:read', 'entities:read_sensitive']);
    const patch = (body: unknown) => owner.patch(`/api/connected-apps/${t.id}`, body as never);
    const scopes = async () =>
      (await owner.ok<ConnectedApp[]>(owner.get('/api/connected-apps')))
        .find((a) => a.id === t.id)
        ?.scopes.slice()
        .sort();
    // Tab B takes the sensitive permission away.
    await owner.ok(patch({ remove_scopes: ['entities:read_sensitive'] }));
    // Tab A, stale, still shows it as granted and the owner allows something harmless there.
    await owner.ok(patch({ add_scopes: ['stats:read'] }));
    expect(await scopes()).toEqual(['context:read', 'readings:read', 'stats:read']);
    // Both at once, an unknown scope, an empty list, both lists naming one scope, and mixing with `scopes`.
    await owner.ok(patch({ add_scopes: ['packs:read'], remove_scopes: ['stats:read'] }));
    expect(await scopes()).toEqual(['context:read', 'packs:read', 'readings:read']);
    for (const bad of [
      { add_scopes: ['admin'] },
      { remove_scopes: [] },
      { add_scopes: ['stats:read'], remove_scopes: ['stats:read'] },
      { add_scopes: ['stats:read'], scopes: ['stats:read'] },
      { remove_scopes: ['context:read', 'packs:read', 'readings:read'] }, // the last permission cannot go
    ])
      expect([422, 400], JSON.stringify(bad)).toContain((await patch(bad)).status);
    expect(await scopes()).toEqual(['context:read', 'packs:read', 'readings:read']);
    // Removing something it does not hold, and adding what it holds, change nothing.
    await owner.ok(patch({ remove_scopes: ['stats:read'], add_scopes: ['readings:read'] }));
    expect(await scopes()).toEqual(['context:read', 'packs:read', 'readings:read']);
  });
});

describe("J3: an app cannot call itself a blank or reorder the owner's sentence", () => {
  it('names made of invisible or blank-looking characters are cleaned or replaced', async () => {
    const srv = await testServer();
    servers.push(srv);
    const cases: [string, string][] = [
      ['ㅤ', 'Unnamed app'], // Hangul filler: renders as nothing
      ['⠀⠀', 'Unnamed app'], // braille blank
      ['ᅟᅠ', 'Unnamed app'],
      ['ﾠ', 'Unnamed app'],
      ['‮evil‬', 'evil'],
      ['Cla؜ude', 'Claude'],
      ['Cla­ude', 'Claude'],
      ['Cla\u{E0041}ude', 'Claude'],
      ['Cla͏ude', 'Claude'],
      ['Cla️ude', 'Claude'],
      ['Line Break Here', 'Line Break Here'],
      ['<script>alert(1)</script>', '<script>alert(1)</script>'], // text, not markup: the web shows it as text
    ];
    for (const [raw, want] of cases) {
      await resetOAuth(srv); // ten registrations an hour per address
      const res = await register(srv.app, { client_name: raw });
      const body = (await res.json()) as { client_name: string };
      expect(body.client_name, JSON.stringify(raw)).toBe(want);
    }
  });
});

describe('migration 0006 on a populated database', () => {
  it('an owner who had MCP running before M4.1 starts with it off, and loses no client, token or setting', async () => {
    const { createApp } = await import('../app.js');
    const { loadConfig } = await import('../config.js');
    const { createContext } = await import('../context.js');
    const { PASSPHRASE, T0 } = await import('../test/harness.js');
    // 1. A populated "M4" database: an owner, a reading, an OAuth app with tokens, a local token.
    const first = await testServer(); // the harness is the operator who turned MCP on
    servers.push(first);
    await first.client.setup();
    const r = await newReading(first.client);
    const oauth = await connect(first, first.client, {
      approve: { decision: 'approve', scopes: ['context:read', 'readings:read'] },
    });
    const local = await tokenWith(first.client, ['context:read', 'packs:read']);
    const before = sqliteClient(first.ctx.db)
      .prepare('select id, scopes from oauth_clients order by id')
      .all();
    const doc = sqliteClient(first.ctx.db).prepare('select data from settings').get();
    const file = `${first.dir}/db.sqlite`;
    sqliteClient(first.ctx.db).close();
    // 2. Take the database back to how 0005 left it (what the owner's file looks like before the upgrade): 0006 and
    //    0007 (registered_from, ADR-0035), 0008 (user_prompts, ADR-0041) and 0009 (user_annotations, ADR-0043) undone,
    //    and their records removed so they run again.
    const Database = (await import('better-sqlite3')).default;
    const old = new Database(file);
    for (const stmt of [
      'DROP TABLE permission_requests',
      'DROP TABLE client_scope_usage',
      'DROP TABLE user_prompts',
      'DROP TABLE user_annotations', // 0009 (ADR-0043)
      'ALTER TABLE oauth_clients DROP COLUMN requested_scopes',
      'ALTER TABLE oauth_clients DROP COLUMN registered_from',
      'ALTER TABLE oauth_requests DROP COLUMN scope_defaulted',
      'ALTER TABLE settings DROP COLUMN mcp_enabled',
      'ALTER TABLE readings DROP COLUMN method_pack', // 0010 (ADR-0045)
      'ALTER TABLE export_records DROP COLUMN chart_ref', // 0011 (ADR-0050)
      'DROP TABLE rectification_case_revisions', // 0012 (MRE case tables)
      'DROP TABLE rectification_cases', // 0012
      'DROP TABLE consent_texts', // 0013 (M9 Professional)
      'DROP TABLE reports', // 0013
      'ALTER TABLE consent_records DROP COLUMN text_version', // 0013
      'ALTER TABLE consent_records DROP COLUMN text_hash', // 0013
      'ALTER TABLE consent_records DROP COLUMN channel', // 0013
      'DROP INDEX oauth_requests_user', // 0015 (MU.4: SQLite cannot drop an indexed column)
      'ALTER TABLE oauth_requests DROP COLUMN user_id', // 0015
      'DROP TABLE invites', // 0014 (MU.1 accounts and roles)
      'DROP TABLE identities', // 0014
      'DROP TABLE instance_settings', // 0014
      'DROP INDEX users_username_key', // 0014 (SQLite cannot drop an indexed column)
      'ALTER TABLE users DROP COLUMN username', // 0014
      'ALTER TABLE users DROP COLUMN username_key', // 0014
      'ALTER TABLE users DROP COLUMN role', // 0014
      'ALTER TABLE users DROP COLUMN status', // 0014
      'ALTER TABLE users DROP COLUMN last_login_ms', // 0014
      'ALTER TABLE users DROP COLUMN quota_bytes', // 0014
      'ALTER TABLE tombstones DROP COLUMN user_id', // 0014
      'ALTER TABLE entities DROP COLUMN property', // 0016 (MM.7.1)
      'ALTER TABLE entities DROP COLUMN spellings', // 0017 (MM.3c.1)
      // every record after 0005 (`when` of 0005_mcp_oauth in drizzle/meta/_journal.json): the migrator only looks at the
      // newest record, so each later migration needs its undo line above, and then they all run again
      'DELETE FROM __drizzle_migrations WHERE created_at > 1793524639829',
    ])
      old.prepare(stmt).run();
    old.close();
    // 3. Start the new code on that file, the way a deployment does (no operator variable).
    const now = T0;
    const config = loadConfig({
      SESHATLAS_ENV: 'test',
      SESHATLAS_DATA_DIR: first.dir,
      SESHATLAS_LOG_LEVEL: 'silent',
      SESHATLAS_DEFAULT_TZ: 'Asia/Kuala_Lumpur',
    });
    const ctx = await createContext(config, { clock: () => now });
    const app = createApp(ctx);
    try {
      const call = (tok: string, name: string, args: Record<string, unknown> = {}) =>
        rpc(app, tok, 'tools/call', { name, arguments: args });
      // off: every old token meets a plain 404, not a 401 that advertises OAuth
      for (const tok of [oauth.access_token, local.token])
        expect((await call(tok, 'get_policy')).status).toBe(404);
      expect((await app.request('/.well-known/oauth-protected-resource')).status).toBe(404);
      // nothing was lost
      expect(
        sqliteClient(ctx.db).prepare('select id, scopes from oauth_clients order by id').all(),
      ).toEqual(before);
      expect(sqliteClient(ctx.db).prepare('select data from settings').get()).toEqual(doc);
      expect(
        sqliteClient(ctx.db)
          .prepare('select requested_scopes from oauth_clients where id = ?')
          .get(local.id),
      ).toEqual({
        requested_scopes: '["context:read","packs:read"]',
      });
      for (const t of ['permission_requests', 'client_scope_usage'])
        expect(sqliteClient(ctx.db).prepare(`select count(*) as n from ${t}`).get()).toEqual({
          n: 0,
        });
      // 0007: an app registered before the column existed has no network label ("unknown"), never a made-up one.
      expect(
        sqliteClient(ctx.db)
          .prepare('select count(*) as n from oauth_clients where registered_from is not null')
          .get(),
      ).toEqual({ n: 0 });
      // the owner signs in, sees it off, switches it on: the old tokens work again with the scopes they had
      const owner = new (await import('../test/harness.js')).TestClient(app);
      expect((await owner.login(PASSPHRASE)).status).toBe(200);
      expect(
        await owner.ok<{ enabled: boolean; source: string }>(owner.get('/api/mcp/status')),
      ).toMatchObject({
        enabled: false,
        source: 'setting',
      });
      await owner.ok(owner.put('/api/mcp/enabled', { enabled: true }));
      expect((await call(local.token, 'get_policy')).status).toBe(200);
      expect((await call(local.token, 'get_reading', { reading_id: r })).status).toBe(403);
      const cat = await owner.ok<{ items: { scopes: string[] }[] }>(
        owner.get('/api/permission-requests'),
      );
      expect(cat.items.map((i) => i.scopes.join())).toEqual(['readings:read']);
      void now;
    } finally {
      sqliteClient(ctx.db).close();
    }
  }, 60_000);
});

describe('SESHATLAS_MCP_ENABLED', () => {
  it('true/false/1/0 in any case set the operator override, empty means unset, anything else stops the boot', async () => {
    const { loadConfig } = await import('../config.js');
    const cfg = (v: string) =>
      loadConfig({ SESHATLAS_ENV: 'test', SESHATLAS_DATA_DIR: '/tmp/x', SESHATLAS_MCP_ENABLED: v });
    for (const [v, want] of [
      ['TRUE', true],
      [' false ', false],
      ['1', true],
      ['0', false],
      ['', undefined],
      ['  ', undefined],
    ] as const)
      expect(cfg(v).mcp.enabledOverride, JSON.stringify(v)).toBe(want);
    for (const v of ['yes', 'on', 'off', '2', 'tru', 'enabled', 'null'])
      expect(() => cfg(v), v).toThrow();
  });
});
