// Helpers for MCP tests: call /mcp the way a client does and parse JSON or SSE replies.
import { createHash } from 'node:crypto';
import { type EntityView, GRANTABLE_SCOPES, type ReadingDetail } from '@seshatlas/core';
import type { Hono } from 'hono';
import { type TestClient, type TestServer, threeCard } from '../test/harness.js';
import { rowsOf as rawRowsOf } from '../test/raw.js';

export const HEADERS = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
  host: 'localhost',
};

export interface Rpc {
  status: number;
  headers: Headers;
  /** The JSON-RPC message in the reply (null when there was no body). */
  message: {
    id?: unknown;
    result?: Record<string, unknown>;
    error?: { code: number; message: string };
  } | null;
  raw: string;
}

export function parseReply(raw: string): Rpc['message'] {
  const t = raw.trim();
  if (!t) return null;
  if (t.startsWith('{')) return JSON.parse(t);
  const data = t
    .split('\n')
    .filter((l) => l.startsWith('data:'))
    .map((l) => l.slice(5).trim())
    .join('\n');
  return data ? JSON.parse(data) : null;
}

/** One JSON-RPC request in the 2025-06-18 shape (the server also speaks 2026-07-28). */
export async function rpc(
  app: Hono,
  token: string | null,
  method: string,
  params: Record<string, unknown> = {},
  o: { headers?: Record<string, string>; id?: number } = {},
): Promise<Rpc> {
  const res = await app.request('/mcp', {
    method: 'POST',
    headers: {
      ...HEADERS,
      'mcp-protocol-version': '2025-06-18',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...o.headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: o.id ?? 1, method, params }),
  });
  const raw = await res.text();
  let message: Rpc['message'] = null;
  try {
    message = parseReply(raw);
  } catch {
    /* not JSON: leave null */
  }
  return { status: res.status, headers: res.headers, message, raw };
}

/** The text of a tool result, and whether it is an error. */
export async function callTool(
  app: Hono,
  token: string,
  name: string,
  args: Record<string, unknown> = {},
): Promise<{ status: number; text: string; isError: boolean; rpc: Rpc }> {
  const r = await rpc(app, token, 'tools/call', { name, arguments: args });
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

export interface LocalToken {
  token: string;
  id: string;
}

export async function localToken(
  owner: TestClient,
  body: Record<string, unknown> = {},
): Promise<LocalToken> {
  const r = await owner.ok<{ token: string; app: { id: string } }>(
    owner.post('/api/connected-apps/local-tokens', body),
    201,
  );
  return { token: r.token, id: r.app.id };
}

// ---- helpers shared by the MCP test files ----

export const ALL_SCOPES: string[] = [...GRANTABLE_SCOPES];
export const scopesExcept = (...drop: string[]) => ALL_SCOPES.filter((s) => !drop.includes(s));

export const parse = <T>(text: string): T => JSON.parse(text) as T;
export const sha256 = (s: string) => `sha256:${createHash('sha256').update(s).digest('hex')}`;
export const bytes = (s: string) => Buffer.byteLength(s, 'utf8');

/** The `bundle_hash` in the metadata comment that get_context_bundle appends. */
export function bundleHashOf(text: string): string {
  const m = /"bundle_hash": "(sha256:[0-9a-f]{64})"/.exec(text);
  if (!m?.[1]) throw new Error('no bundle metadata in the response');
  return m[1];
}

/** The rows of a raw SELECT (`?` placeholders; write it so that it runs on both backends). */
export const rowsOf = <T = Record<string, unknown>>(
  srv: TestServer,
  text: string,
  ...args: unknown[]
): Promise<T[]> => rawRowsOf<T>(srv.ctx.db, text, ...args);

export interface ExportRow {
  id: string;
  reading_id: string | null;
  reading_revision: number | null;
  entity_ids: string;
  variant: string;
  redaction_profile: string;
  destination: string;
  bundle_hash: string;
  bytes: number;
  prompt_ref: string | null;
}
export const exportRows = (srv: TestServer) =>
  rowsOf<ExportRow>(srv, 'SELECT * FROM export_records ORDER BY id'); // ids are UUIDv7: creation order

export interface AuditRow {
  id: string;
  actor: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: string;
}
export const auditRows = (srv: TestServer, actor = 'mcp:') =>
  rowsOf<AuditRow>(srv, 'SELECT * FROM audit_events WHERE actor LIKE ? ORDER BY id', `${actor}%`);

/** One request in the 2026-07-28 shape: no handshake, the protocol version rides in `_meta` and headers. */
export async function modernRpc(
  app: Hono,
  token: string | null,
  method: string,
  params: Record<string, unknown> = {},
  o: { headers?: Record<string, string>; name?: string } = {},
): Promise<Rpc> {
  const meta = {
    'io.modelcontextprotocol/protocolVersion': '2026-07-28',
    'io.modelcontextprotocol/clientInfo': { name: 't', version: '1' },
    'io.modelcontextprotocol/clientCapabilities': {},
  };
  const res = await app.request('/mcp', {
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
  let message: Rpc['message'] = null;
  try {
    message = parseReply(raw);
  } catch {
    /* not JSON: leave null */
  }
  return { status: res.status, headers: res.headers, message, raw };
}

export async function newReading(
  owner: TestClient,
  over: Record<string, unknown> = {},
): Promise<string> {
  return (await owner.ok<ReadingDetail>(owner.post('/api/readings', threeCard(over)), 201)).reading
    .id;
}

export const newEntity = (owner: TestClient, body: Record<string, unknown>) =>
  owner.ok<EntityView>(owner.post('/api/entities', body), 201);

/** An accepted interpretation by the person (paste-back), with its predictions. */
export function pasteBack(owner: TestClient, readingId: string, body: string) {
  return owner.ok<{ interpretation: { id: string }; predictions: { id: string }[] }>(
    owner.post(`/api/readings/${readingId}/interpretations`, {
      channel: 'paste',
      body_markdown: body,
      author: { provider: 'anthropic', model: 'claude-test-1' },
    }),
    201,
  );
}

/** A markdown body with a fenced trailer carrying `extra` fields. */
export const withTrailer = (text: string, extra: Record<string, unknown> = {}) =>
  `${text}\n\n\`\`\`json\n${JSON.stringify({ seshatlas_trailer: 1, ...extra })}\n\`\`\`\n`;

export const AUTHOR = { provider: 'anthropic', model: 'claude-test-1' } as const;
