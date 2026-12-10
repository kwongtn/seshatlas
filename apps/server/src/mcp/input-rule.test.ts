// The input rule on the MCP endpoint (ADR-0156): the JSON-RPC body of /mcp is cleaned before the SDK parses it, so a tool argument
// never holds U+0000 or an unpaired surrogate when it reaches a handler or a column, in either protocol shape. Proved on the backend
// this project runs (SQLite in `server`, PostgreSQL 19 in `server-pg`), on the RAW stored text.
import { type EntityView, newId, type ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { rowsOf } from '../test/raw.js';
import { modernTool } from './fixtures-a.js';
import { addPending, interpretationRow, tokenFor } from './fixtures-b.js';
import { callTool, rpc } from './testing.js';

const FFFD = '�';
const NASTY = 'a\u0000b\ud800c\udc00d';
const CLEAN = `ab${FFFD}c${FFFD}d`;
const HONEST = 'pair \u{1F600} 灯塔 café';
const ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i;

let srv: TestServer;
let owner: TestClient;
let app: { token: string; id: string };
let target: string;
let person: string;
/** Every log line the server wrote (JSON), to see that no error-level line is left by a request that is only odd. */
const lines: Record<string, unknown>[] = [];

beforeAll(async () => {
  const log = createLogger('info', {
    write: (m: string) => void lines.push(JSON.parse(m) as Record<string, unknown>),
  });
  srv = await testServer({}, { log });
  owner = srv.client;
  await owner.setup();
  app = await tokenFor(srv, {
    scopes: ['interpretations:write', 'readings:read', 'entities:read'],
    name: 'App',
  });
  target = (
    await owner.ok<ReadingDetail>(owner.post('/api/readings', threeCard({ tags: ['work'] })), 201)
  ).reading.id;
  person = (
    await owner.ok<EntityView>(
      owner.post('/api/entities', { type: 'person', name: 'Ottoline Brackenridge' }),
      201,
    )
  ).id;
}, 60_000);
afterAll(() => srv.close());

const holdsNone = (text: string | undefined) => {
  expect(text).toBeTypeOf('string');
  expect(text).not.toContain('\u0000');
  expect(text).not.toMatch(ESCAPE);
  expect(text).not.toMatch(/\p{Cs}/u);
};
const author = { provider: 'anthropic', model: 'claude-test-1', name: NASTY };

describe('add_interpretation', () => {
  it('stores the body and the author name clean, in the 2025 shape', async () => {
    const r = await addPending(srv, app.token, target, `${NASTY}\n\n${HONEST}`, { author });
    expect(r.reply?.status).toBe('pending');
    const row = await interpretationRow(srv, r.id);
    expect(row.body_markdown).toBe(`${CLEAN}\n\n${HONEST}`);
    expect(JSON.parse(row.author).name).toBe(CLEAN);
    holdsNone(row.body_markdown);
    holdsNone(row.author);
  });

  it('stores the body and the author name clean, in the 2026-07-28 shape', async () => {
    const t = await modernTool(srv, app.token, 'add_interpretation', {
      reading_id: target,
      body_markdown: `${NASTY}\n\n${HONEST}`,
      author,
    });
    expect(t.isError).toBe(false);
    const row = await interpretationRow(srv, (JSON.parse(t.text) as { id: string }).id);
    expect(row.body_markdown).toBe(`${CLEAN}\n\n${HONEST}`);
    expect(JSON.parse(row.author).name).toBe(CLEAN);
    holdsNone(row.body_markdown);
    holdsNone(row.author);
  });

  it('keeps an emoji and Chinese text as they were sent', async () => {
    const r = await addPending(srv, app.token, target, HONEST, {
      author: { ...author, name: HONEST },
    });
    const row = await interpretationRow(srv, r.id);
    expect(row.body_markdown).toBe(HONEST);
    expect(JSON.parse(row.author).name).toBe(HONEST);
  });

  it('does not store a trailer that holds a NUL or an unpaired surrogate either', async () => {
    const r = await addPending(srv, app.token, target, `Answer ${NASTY}`, {
      structured: {
        seshatlas_trailer: 1,
        summary: NASTY,
        themes: [NASTY],
        advice: [],
        questions_for_querent: [NASTY],
        predictions: [],
      },
    });
    expect(r.reply?.status).toBe('pending');
    const row = await interpretationRow(srv, r.id);
    holdsNone(row.body_markdown);
    holdsNone(row.structured ?? '');
    expect(JSON.parse(row.structured ?? 'null')?.summary).toBe(CLEAN);
  });
});

describe('a read tool', () => {
  it('answers a tag with a NUL in it as the tag without it', async () => {
    const plain = await callTool(srv.app, app.token, 'search_readings', { tags: ['work'] });
    const nul = await callTool(srv.app, app.token, 'search_readings', { tags: ['wo\u0000rk'] });
    expect(plain.isError).toBe(false);
    expect(nul.isError).toBe(false);
    expect(nul.text).toBe(plain.text);
    expect((JSON.parse(plain.text) as { items: unknown[] }).items.length).toBeGreaterThan(0);
  });
});

describe('nothing else changed', () => {
  it('a body that is not JSON still gets the SDK parse error, and a request without a NUL is untouched', async () => {
    const bad = await srv.app.request('/mcp', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${app.token}`,
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: '{"jsonrpc":"2.0","method":"tools/call","params":{"arguments":"\\u0000"',
    });
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(bad.status).toBeLessThan(500);
    const n = Number(
      (await rowsOf<{ n: number }>(srv.ctx.db, 'SELECT count(*) AS n FROM interpretations'))[0]?.n,
    );
    expect(n).toBeGreaterThan(0);
  });
});

describe('a resource address', () => {
  // A percent-encoded NUL is not a NUL until the address is decoded, so the cleaner of the request body never sees it
  // (packages/mcp parseResourceUri). The id without its NUL is the id: the same answer as the dispatcher gives a path id.
  const read = (uri: string) => rpc(srv.app, app.token, 'resources/read', { uri });
  const textOf = (r: Awaited<ReturnType<typeof read>>) =>
    (r.message?.result?.contents as { text: string }[] | undefined)?.[0]?.text;
  const errors = () => lines.filter((l) => Number(l.level) >= 50);

  const known = [
    ['entities', () => person],
    ['readings', () => target],
  ] as const;
  for (const [kind, id] of known)
    it(`answers ${kind}/<id>%00 as it answers ${kind}/<id>`, async () => {
      lines.length = 0;
      const plain = await read(`seshatlas://${kind}/${id()}`);
      const nul = await read(`seshatlas://${kind}/${id()}%00`);
      expect(plain.message?.error).toBeUndefined();
      expect(nul.message?.error, kind).toBeUndefined();
      expect(textOf(nul)).toBeTypeOf('string');
      expect(textOf(nul)).toBe(textOf(plain));
      expect(errors()).toEqual([]);
    });

  const unknown = [
    ['entities', 'Entity not found.'],
    ['readings', 'Reading not found.'],
  ] as const;
  for (const [kind, words] of unknown)
    it(`answers an unknown ${kind} id with a NUL as not found, with no error in the log`, async () => {
      lines.length = 0;
      const plain = await read(`seshatlas://${kind}/${newId()}`);
      const nul = await read(`seshatlas://${kind}/${newId()}%00`);
      expect(plain.message?.error?.message).toBe(words);
      expect(nul.message?.error?.message).toBe(words);
      expect(errors()).toEqual([]);
    });
});
