// M4 helpers: a server that can issue OAuth tokens, and the parts of a connector the tests play
// themselves (dynamic registration, PKCE, the token request, calls to /mcp), so the browser only ever
// does what the owner does: log in, read the consent screen, press a button.
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { expect } from '@playwright/test';

export const CALLBACK = 'http://localhost:7777/callback';
/** An app that sends no `scope` gets only the minimal defaults (decision 12); screens that tick every scope ask for all. */
export const ALL_SCOPES =
  'packs:read readings:read entities:read entities:read_sensitive context:read stats:read interpretations:write';

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}

/** Remote OAuth needs a public URL; a loopback http one is accepted, so the server names itself. */
export async function oauthEnv(): Promise<Record<string, string>> {
  const port = await freePort();
  return { SESHATLAS_PORT: String(port), SESHATLAS_PUBLIC_URL: `http://127.0.0.1:${port}` };
}

export function pkce() {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

export async function register(origin: string, name: string, redirect = CALLBACK) {
  const res = await fetch(`${origin}/oauth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: name,
      redirect_uris: [redirect],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    }),
  });
  expect(res.status, await res.clone().text()).toBe(201);
  return ((await res.json()) as { client_id: string }).client_id;
}

export function authorizeUrl(
  origin: string,
  clientId: string,
  challenge: string,
  o: { redirect?: string; state?: string; scope?: string } = {},
) {
  const q = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: o.redirect ?? CALLBACK,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: `${origin}/mcp`,
    state: o.state ?? 'state-1',
  });
  if (o.scope) q.set('scope', o.scope);
  return `${origin}/oauth/authorize?${q}`;
}

export interface Tokens {
  access_token: string;
  refresh_token: string;
  scope: string;
}

export async function exchange(
  origin: string,
  clientId: string,
  code: string,
  verifier: string,
  redirect = CALLBACK,
) {
  return fetch(`${origin}/oauth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      redirect_uri: redirect,
      code_verifier: verifier,
      resource: `${origin}/mcp`,
    }),
  });
}

/** One JSON-RPC call to /mcp with a bearer token (the 2025-06-18 shape; the server needs no session). */
export async function rpc(
  origin: string,
  token: string | null,
  method: string,
  params: Record<string, unknown> = {},
) {
  const res = await fetch(`${origin}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const raw = await res.text();
  const t = raw.trim();
  const data = t.startsWith('{')
    ? t
    : t
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .join('\n');
  const message = data
    ? (JSON.parse(data) as {
        result?: { content?: { text: string }[]; isError?: boolean };
        error?: { code: number; message: string };
      })
    : null;
  return { status: res.status, message, raw };
}

export async function callTool(
  origin: string,
  token: string,
  name: string,
  args: Record<string, unknown> = {},
) {
  const r = await rpc(origin, token, 'tools/call', { name, arguments: args });
  return {
    status: r.status,
    isError: r.message?.result?.isError === true,
    text: r.message?.result?.content?.map((c) => c.text).join('\n') ?? '',
    raw: r.raw,
  };
}

/** The text a model would send back: prose, then the JSON trailer (SPEC 10.2). */
export function reply(prose: string, prediction?: string, cards = ['The Star']) {
  const trailer = {
    seshatlas_trailer: 1,
    summary: 'A slow, steady restoration.',
    cards_referenced: cards,
    ...(prediction
      ? {
          predictions: [
            {
              text: prediction,
              // A date in the past: the check-in is overdue, so open loops shows it whatever day this runs.
              horizon: { kind: 'absolute', to: '2026-11-01' },
              confidence: 0.6,
            },
          ],
        }
      : {}),
  };
  return `${prose}\n\n\`\`\`json\n${JSON.stringify(trailer, null, 2)}\n\`\`\`\n`;
}

export const AUTHOR = { provider: 'anthropic', model: 'claude-e2e-1', name: 'Claude E2E' };
