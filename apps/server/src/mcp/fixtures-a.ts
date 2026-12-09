// Helpers for tools.test.ts, access.test.ts and architecture.test.ts (the other MCP test files have their own).
import { vi } from 'vitest';
import { T0, type TestClient, type TestServer, threeCard } from '../test/harness.js';
import { rowsOf } from '../test/raw.js';
import { type callTool, HEADERS, localToken, parseReply, type rpc } from './testing.js';

export type Reply = Awaited<ReturnType<typeof rpc>>;
export type Tool = Awaited<ReturnType<typeof callTool>>;

/** The `result` of a reply, typed by the caller (undefined when the reply was a JSON-RPC error). */
export const result = <T>(r: Reply) => r.message?.result as T;

export const ALL_GRANTABLE = [
  'packs:read',
  'readings:read',
  'entities:read',
  'entities:read_sensitive',
  'context:read',
  'stats:read',
  'interpretations:write',
];
export const without = (...drop: string[]) => ALL_GRANTABLE.filter((s) => !drop.includes(s));

/**
 * The SDK's bearer gate compares token expiry with the wall clock while the app runs on the harness clock
 * (T0, a few days in the past), so fake only `Date`, start at T0 and move both together.
 */
export function pinClock() {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
}
export function tick(srv: TestServer, ms: number) {
  srv.advance(ms);
  vi.setSystemTime(Date.now() + ms);
}

/** One request in the 2026-07-28 shape: the protocol version rides in `_meta` and in headers, no handshake. */
export async function modern(
  srv: TestServer,
  token: string | null,
  method: string,
  params: Record<string, unknown> = {},
  o: { name?: string; headers?: Record<string, string> } = {},
): Promise<Reply> {
  const meta = {
    'io.modelcontextprotocol/protocolVersion': '2026-07-28',
    'io.modelcontextprotocol/clientInfo': { name: 't', version: '1' },
    'io.modelcontextprotocol/clientCapabilities': {},
  };
  const res = await srv.app.request('/mcp', {
    method: 'POST',
    headers: {
      ...HEADERS,
      'mcp-protocol-version': '2026-07-28',
      'mcp-method': method,
      ...(o.name ? { 'mcp-name': o.name } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...o.headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: meta } }),
  });
  const raw = await res.text();
  let message: Reply['message'] = null;
  try {
    message = parseReply(raw);
  } catch {
    /* not JSON: leave null */
  }
  return { status: res.status, headers: res.headers, message, raw };
}

/** Modern-era tools/call, flattened like `callTool`. */
export async function modernTool(
  srv: TestServer,
  token: string,
  name: string,
  args: Record<string, unknown> = {},
): Promise<Tool> {
  const r = await modern(srv, token, 'tools/call', { name, arguments: args }, { name });
  const result = r.message?.result as
    | { content?: { text: string }[]; isError?: boolean }
    | undefined;
  return {
    status: r.status,
    text: result?.content?.map((c) => c.text).join('\n') ?? '',
    isError: result?.isError === true,
    rpc: r,
  };
}

/** `{error, message}` of a failed tool call. */
export function failure(t: Tool): { error: string; message: string } {
  expectErr(t);
  return JSON.parse(t.text) as { error: string; message: string };
}
function expectErr(t: Tool) {
  if (!t.isError) throw new Error(`expected a tool error, got: ${t.text.slice(0, 200)}`);
}
/** The JSON of a successful tool call (fails with the error text when the call failed). */
export function okJson<T = Record<string, unknown>>(t: Tool): T {
  if (t.status !== 200 || t.isError)
    throw new Error(`tool failed: HTTP ${t.status} ${t.text.slice(0, 300)}`);
  return JSON.parse(t.text) as T;
}

/** The rows of a raw SELECT (`?` placeholders; write it so that it runs on both backends). */
export const sql = <T = Record<string, unknown>>(srv: TestServer, q: string, ...args: unknown[]) =>
  rowsOf<T>(srv.ctx.db, q, ...args);
export const count = async (srv: TestServer, table: string, where = '1=1', ...args: unknown[]) =>
  Number(
    (await sql<{ n: number }>(srv, `SELECT count(*) AS n FROM ${table} WHERE ${where}`, ...args))[0]
      ?.n,
  );
/** Rows a tool body leaves behind: content records, the interpretation table and tool-call audit events. */
export const footprint = async (srv: TestServer) => ({
  exports: await count(srv, 'export_records'),
  interpretations: await count(srv, 'interpretations'),
  audits: await count(srv, 'audit_events', "action = 'mcp.tool_call'"),
});

export async function newReading(
  owner: TestClient,
  over: Record<string, unknown> = {},
): Promise<string> {
  const r = await owner.ok<{ reading: { id: string } }>(
    owner.post('/api/readings', threeCard(over)),
    201,
  );
  return r.reading.id;
}

/** The `bundle_hash` in the metadata comment that get_context_bundle appends. */
export function bundleHash(text: string): string {
  const m = /"bundle_hash": "(sha256:[0-9a-f]{64})"/.exec(text);
  if (!m?.[1]) throw new Error('no bundle metadata in the response');
  return m[1];
}

/** A local token limited to `scopes` (the client record keeps them; PATCH narrows them later). */
export const tokenWith = (
  owner: TestClient,
  scopes: string[],
  extra: Record<string, unknown> = {},
) => localToken(owner, { scopes, ...extra });

export const withTrailer = (text: string, extra: Record<string, unknown> = {}) =>
  `${text}\n\n\`\`\`json\n${JSON.stringify({ seshatlas_trailer: 1, ...extra })}\n\`\`\`\n`;

export const AUTHOR = { provider: 'anthropic', model: 'claude-test-1' } as const;
