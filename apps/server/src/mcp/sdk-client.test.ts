// The official MCP client SDK (@modelcontextprotocol/client) driven against this app in-process: custom
// `fetch` routes every request to `app.request`, and the OAuthClientProvider plays the browser and the owner.
// It shows that a real client discovers, registers, runs PKCE, refreshes, is cut off on revoke and sends
// the RFC 8707 resource, for the legacy 2025 handshake and the 2026-07-28 one.
import {
  Client,
  IssuerMismatchError,
  type OAuthClientInformationMixed,
  type OAuthClientMetadata,
  type OAuthClientProvider,
  type OAuthDiscoveryState,
  OAuthError,
  OAuthErrorCode,
  type OAuthTokens,
  StreamableHTTPClientTransport,
  UnauthorizedError,
  type VersionNegotiationOptions,
} from '@modelcontextprotocol/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL, dbAll, pkce, REDIRECT, RESOURCE, resetOAuth } from '../oauth/testing.js';
import { T0, type TestServer, testServer } from '../test/harness.js';

let srv: TestServer;
// The SDK's bearer gate (mcp/http.ts) re-checks `expiresAt` against the wall clock, while the app runs on the
// harness clock (T0, in the past). Fake only `Date` so both agree, and move both together.
const advance = (ms: number) => {
  srv.advance(ms);
  vi.setSystemTime(Date.now() + ms);
};
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
  srv = await testServer();
  await srv.client.setup();
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await srv.close();
});
beforeEach(() => resetOAuth(srv));

interface Seen {
  method: string;
  path: string;
  status: number;
  /** The OAuth `error` code of a refused OAuth request. */
  error?: string;
  /** Form or JSON body of the OAuth endpoints (never of /mcp). */
  body?: Record<string, string>;
}

/** The transport's `fetch`: every request goes to the app; `host` is what a real connection would carry. */
function appFetch(seen: Seen[]) {
  return async (input: string | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(input);
    const headers = new Headers(init?.headers);
    headers.set('host', url.host);
    let body: Record<string, string> | undefined;
    if (url.pathname.startsWith('/oauth/') && init?.body) {
      const raw = String(init.body); // the SDK sends a URLSearchParams (form) or a JSON string
      body = (headers.get('content-type') ?? '').includes('json')
        ? JSON.parse(raw)
        : Object.fromEntries(new URLSearchParams(raw));
    }
    const res = await srv.app.request(url.toString(), { ...init, headers });
    let error: string | undefined;
    if (url.pathname.startsWith('/oauth/') && res.status >= 400)
      error = (
        (await res
          .clone()
          .json()
          .catch(() => ({}))) as { error?: string }
      ).error;
    seen.push({
      method: init?.method ?? 'GET',
      path: url.pathname,
      status: res.status,
      ...(error ? { error } : {}),
      ...(body ? { body } : {}),
    });
    return res;
  };
}

/** A public client with in-memory credentials whose "browser" is the owner's session on the app. */
class Provider implements OAuthClientProvider {
  readonly seen: Seen[] = [];
  readonly authorizeUrls: URL[] = [];
  /** Authorize requests that did not lead to the consent screen (status of the error page). */
  readonly refusals: number[] = [];
  readonly approvals: { client_status: string; first_time: boolean; db_status: unknown }[] = [];
  info?: OAuthClientInformationMixed;
  stored?: OAuthTokens;
  callback?: URLSearchParams | undefined;
  /** Set by a test to tamper with the callback's `iss`. */
  tamperIss?: string;
  private creds = new Map<string, OAuthClientInformationMixed>();
  private verifier?: string;
  private discovery?: OAuthDiscoveryState;
  private lastState?: string;

  constructor(readonly redirectUrl: string = REDIRECT) {}

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: 'SDK Test Client',
      redirect_uris: [this.redirectUrl],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      application_type: 'native',
    };
  }
  clientInformation(ctx?: { issuer: string }) {
    return ctx ? this.creds.get(ctx.issuer) : undefined;
  }
  saveClientInformation(info: OAuthClientInformationMixed, ctx?: { issuer: string }) {
    if (ctx) this.creds.set(ctx.issuer, info);
    this.info = info;
  }
  tokens() {
    return this.stored;
  }
  saveTokens(tokens: OAuthTokens) {
    this.stored = tokens;
  }
  state() {
    this.lastState = pkce().verifier; // any unguessable string; randomness lives in oauth/ (P1 guard)
    return this.lastState;
  }
  saveDiscoveryState(state: OAuthDiscoveryState) {
    this.discovery = state;
  }
  discoveryState() {
    return this.discovery;
  }
  saveCodeVerifier(v: string) {
    this.verifier = v;
  }
  codeVerifier() {
    if (!this.verifier) throw new Error('no code verifier');
    return this.verifier;
  }

  /** What the browser and the owner do: open the URL, see the consent page, approve every scope. */
  async redirectToAuthorization(url: URL) {
    this.authorizeUrls.push(url);
    const res = await srv.app.request(url.toString(), { headers: { host: url.host } });
    const loc = res.headers.get('location') ?? '';
    const id = new URL(loc, RESOURCE).searchParams.get('request');
    if (res.status !== 302 || !loc.startsWith('/oauth/consent?request=') || !id) {
      this.refusals.push(res.status); // an error page: the person closes the tab
      this.callback = undefined;
      return;
    }
    const owner = srv.client;
    const view = await owner.ok<{ client_status: string; first_time: boolean }>(
      owner.get(`/api/oauth/requests/${id}`),
    );
    const row = (
      await dbAll<{ status: string }>(
        srv,
        'SELECT status FROM oauth_clients WHERE id = ?',
        this.info?.client_id,
      )
    )[0];
    this.approvals.push({
      client_status: view.client_status,
      first_time: view.first_time,
      db_status: row?.status,
    });
    const decision = await owner.ok<{ redirect_to: string }>(
      owner.post(`/api/oauth/requests/${id}/decision`, {
        decision: 'approve',
        scopes: ALL,
        redaction_profile: 'pseudonymize',
        can_see_clients: false,
      }),
    );
    this.callback = new URL(decision.redirect_to).searchParams;
    if (this.tamperIss) this.callback.set('iss', this.tamperIss);
    expect(this.callback.get('state')).toBe(this.lastState); // the SDK does not check `state`: the app does
  }
}

/** First connect: UnauthorizedError after the redirect, finishAuth with the callback, then a fresh transport. */
async function connect(provider: Provider, versionNegotiation?: VersionNegotiationOptions) {
  const client = new Client(
    { name: 'sdk-test', version: '1.0.0' },
    versionNegotiation ? { versionNegotiation } : {},
  );
  const make = () =>
    new StreamableHTTPClientTransport(new URL(RESOURCE), {
      authProvider: provider,
      fetch: appFetch(provider.seen),
    });
  const first = make();
  try {
    await client.connect(first);
    return client; // already authorized
  } catch (e) {
    if (!(e instanceof UnauthorizedError)) throw e;
  }
  if (!provider.callback)
    throw new Error('the provider was not sent to the authorization endpoint');
  await first.finishAuth(provider.callback);
  await client.connect(make());
  return client;
}

const text = (r: { content?: { type: string; text?: string }[] }) =>
  (r.content ?? []).map((c) => c.text ?? '').join('\n');
const calls = (p: Provider, path: string) => p.seen.filter((s) => s.path === path);
const tokenRows = () =>
  dbAll<{
    kind: string;
    resource: string | null;
    used_ms: number | null;
    revoked_ms: number | null;
  }>(
    srv,
    "SELECT kind, resource, used_ms, revoked_ms FROM oauth_tokens WHERE kind IN ('access', 'refresh') ORDER BY created_ms, kind",
  );

describe('official client SDK against the app', () => {
  it('discovers from the 401 challenge, registers (pending until approval), runs PKCE and calls tools', async () => {
    const p = new Provider();
    const client = await connect(p);

    // First request is refused with a challenge naming the metadata; the SDK follows it.
    const first = p.seen[0];
    expect(first).toMatchObject({ method: 'POST', path: '/mcp', status: 401 });
    const paths = p.seen.map((s) => s.path);
    expect(paths).toContain('/.well-known/oauth-protected-resource/mcp');
    expect(paths).toContain('/.well-known/oauth-authorization-server');
    expect(calls(p, '/oauth/register')).toMatchObject([{ status: 201 }]);
    expect(calls(p, '/oauth/token')).toMatchObject([{ status: 200 }]);

    // Registered, then pending until the owner decides; approved afterwards.
    expect(p.approvals).toEqual([
      { client_status: 'pending', first_time: true, db_status: 'pending' },
    ]);
    const clientId = p.info?.client_id as string;
    expect(
      (
        await dbAll<{ status: string }>(
          srv,
          'SELECT status FROM oauth_clients WHERE id = ?',
          clientId,
        )
      )[0]?.status,
    ).toBe('approved');

    // PKCE S256 on the authorize URL, and the state came back.
    const auth = p.authorizeUrls[0] as URL;
    expect(auth.searchParams.get('code_challenge_method')).toBe('S256');
    expect(auth.searchParams.get('client_id')).toBe(clientId);
    expect(auth.searchParams.get('redirect_uri')).toBe(REDIRECT);
    expect(calls(p, '/oauth/token')[0]?.body).toMatchObject({
      grant_type: 'authorization_code',
      client_id: clientId,
      redirect_uri: REDIRECT,
    });
    expect(calls(p, '/oauth/token')[0]?.body?.code_verifier).toBeTruthy();

    // The app sets `iss` (RFC 9207) on the callback and the SDK checked it in finishAuth.
    expect(p.callback?.get('iss')).toBe('http://localhost');
    expect(client.getProtocolEra()).toBe('legacy');

    const tools = await client.listTools();
    expect(tools.tools).toHaveLength(16);
    const policy = await client.callTool({ name: 'get_policy', arguments: {} });
    expect(policy.isError).not.toBe(true);
    expect(text(policy as never)).not.toBe('');
    const decks = await client.callTool({ name: 'list_decks', arguments: {} });
    expect(decks.isError).not.toBe(true);
    expect(text(decks as never)).toContain('rws-1909');
    await client.close();
  });

  it('refreshes by itself when the access token has expired, and the refresh token rotates', async () => {
    const p = new Provider();
    const client = await connect(p);
    await client.listTools();
    const before = p.stored;
    expect(before?.refresh_token).toBeTruthy();
    expect(calls(p, '/oauth/token')).toHaveLength(1);

    advance(3_700_000); // past the one hour access token
    const decks = await client.callTool({ name: 'list_decks', arguments: {} });
    expect(decks.isError).not.toBe(true);

    const tokenCalls = calls(p, '/oauth/token');
    expect(tokenCalls).toHaveLength(2);
    expect(tokenCalls[1]).toMatchObject({
      status: 200,
      body: { grant_type: 'refresh_token', refresh_token: before?.refresh_token },
    });
    expect(p.stored?.access_token).not.toBe(before?.access_token);
    expect(p.stored?.refresh_token).not.toBe(before?.refresh_token);
    expect(p.authorizeUrls).toHaveLength(1); // no second consent: the SDK refreshed silently

    const refresh = (await tokenRows()).filter((r) => r.kind === 'refresh');
    expect(refresh).toHaveLength(2);
    expect(refresh[0]?.used_ms).not.toBeNull(); // the old one is spent
    expect(refresh[1]?.used_ms).toBeNull();
    await client.close();
  });

  it('is cut off when the owner revokes the app: the call fails and the refresh fails too', async () => {
    const p = new Provider();
    const client = await connect(p);
    await client.listTools();
    const clientId = p.info?.client_id as string;
    await srv.client.ok(srv.client.post(`/api/connected-apps/${clientId}/revoke`));

    const tokenCallsBefore = calls(p, '/oauth/token').length;
    // 401 at /mcp, then the SDK tries the refresh grant. It is refused (invalid_client: the app is revoked),
    // the SDK retries once and surfaces the OAuth error; it never opens a browser for a refused client.
    const err = await client.callTool({ name: 'list_decks', arguments: {} }).catch((e) => e);
    expect(err).toBeInstanceOf(OAuthError);
    expect(err.code).toBe(OAuthErrorCode.InvalidClient);
    const refresh = calls(p, '/oauth/token').slice(tokenCallsBefore);
    expect(refresh.length).toBeGreaterThan(0);
    for (const r of refresh)
      expect(r).toMatchObject({
        status: 401,
        error: 'invalid_client',
        body: { grant_type: 'refresh_token', client_id: clientId },
      });
    expect(p.refusals).toEqual([]); // the SDK gave up before opening a browser
    expect(p.approvals).toHaveLength(1); // no second consent screen
    // And the old access token is dead at /mcp for anyone.
    const direct = await srv.app.request('/mcp', {
      method: 'POST',
      headers: {
        host: 'localhost',
        authorization: `Bearer ${p.stored?.access_token}`,
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(direct.status).toBe(401);
  });

  it('cannot register a redirect URL outside the allow-list', async () => {
    const p = new Provider('https://evil.example/cb');
    const client = new Client({ name: 'sdk-test', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(RESOURCE), {
      authProvider: p,
      fetch: appFetch(p.seen),
    });
    await expect(client.connect(transport)).rejects.toThrow();
    expect(calls(p, '/oauth/register')).toMatchObject([
      { status: 400, error: 'invalid_redirect_uri' },
    ]);
    expect(p.authorizeUrls).toHaveLength(0);
    expect(await dbAll(srv, 'SELECT id FROM oauth_clients')).toHaveLength(0);
    expect(p.stored).toBeUndefined();
  });

  it('sends the RFC 8707 resource and the app binds the token to it', async () => {
    const p = new Provider();
    const client = await connect(p);
    await client.listTools();
    await client.close();

    expect((p.authorizeUrls[0] as URL).searchParams.get('resource')).toBe(RESOURCE);
    expect(calls(p, '/oauth/token')[0]?.body?.resource).toBe(RESOURCE);
    const rows = await tokenRows();
    expect(rows.map((r) => r.kind)).toEqual(['access', 'refresh']);
    expect(rows.every((r) => r.resource === RESOURCE)).toBe(true);
  });

  it('refuses a callback whose `iss` is not the issuer (mix-up defence is in the SDK)', async () => {
    const p = new Provider();
    p.tamperIss = 'https://attacker.example';
    const client = new Client({ name: 'sdk-test', version: '1.0.0' });
    const first = new StreamableHTTPClientTransport(new URL(RESOURCE), {
      authProvider: p,
      fetch: appFetch(p.seen),
    });
    await expect(client.connect(first)).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(first.finishAuth(p.callback as URLSearchParams)).rejects.toBeInstanceOf(
      IssuerMismatchError,
    );
    expect(calls(p, '/oauth/token')).toHaveLength(0); // the code was never redeemed
  });

  // The v2 client defaults to the legacy handshake; `versionNegotiation` opts into the 2026-07-28 one.
  describe.each([
    ['legacy handshake (the client default)', undefined, 'legacy', '2025-11-25'],
    ['auto negotiation', { mode: 'auto' }, 'modern', '2026-07-28'],
    ['pinned to 2026-07-28', { mode: { pin: '2026-07-28' } }, 'modern', '2026-07-28'],
  ] satisfies [string, VersionNegotiationOptions | undefined, string, string][])(
    '%s',
    (_name, negotiation, era, version) => {
      it('authorizes and calls tools', async () => {
        const p = new Provider();
        const client = await connect(p, negotiation);
        expect(client.getProtocolEra()).toBe(era);
        expect(client.getNegotiatedProtocolVersion()).toBe(version);
        expect((await client.listTools()).tools).toHaveLength(16);
        const decks = await client.callTool({ name: 'list_decks', arguments: {} });
        expect(decks.isError).not.toBe(true);
        expect((await client.listResourceTemplates()).resourceTemplates.length).toBeGreaterThan(0);
        expect(p.authorizeUrls).toHaveLength(1);
        await client.close();
      });
    },
  );
});
