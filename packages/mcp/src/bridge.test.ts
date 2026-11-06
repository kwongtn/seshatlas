import {
  createServer,
  type IncomingHttpHeaders,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type BridgeOptions, encodeHeaderValue, runBridge } from './bridge.js';

const TOKEN = 'slk_abcdefghijklmnopqrstuvwxyz0123';
const META = 'io.modelcontextprotocol/protocolVersion';

interface Seen {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    await new Promise((resolve) => s.close(resolve));
  }
});

async function serve(handler: (req: Seen, res: ServerResponse) => void) {
  const seen: Seen[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const entry = {
        method: req.method ?? '',
        url: req.url ?? '',
        headers: req.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      };
      seen.push(entry);
      handler(entry, res);
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
}

function json(
  res: ServerResponse,
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body, null, 2)); // pretty-printed on purpose: the bridge must flatten it
}

function lineInput() {
  const queue: (string | Uint8Array)[] = [];
  let wake: (() => void) | undefined;
  let ended = false;
  async function* gen(): AsyncGenerator<string | Uint8Array> {
    for (;;) {
      const next = queue.shift();
      if (next !== undefined) {
        yield next;
      } else if (ended) {
        return;
      } else {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
    }
  }
  return {
    iterable: gen(),
    push(chunk: string | Uint8Array) {
      queue.push(chunk);
      wake?.();
    },
    end() {
      ended = true;
      wake?.();
    },
  };
}

function start(url: string, extra: Partial<BridgeOptions> = {}) {
  const input = lineInput();
  const out: string[] = [];
  const logs: string[] = [];
  const done = runBridge({
    url,
    token: TOKEN,
    input: input.iterable,
    output: { write: (s) => out.push(s) },
    log: (m) => logs.push(m),
    userAgent: 'test/1',
    ...extra,
  });
  return {
    input,
    out,
    logs,
    done,
    messages: () => out.map((l) => JSON.parse(l) as Record<string, unknown>),
  };
}

async function exchange(url: string, lines: string[], extra: Partial<BridgeOptions> = {}) {
  const b = start(url, extra);
  for (const l of lines) b.input.push(`${l}\n`);
  b.input.end();
  await b.done;
  return b;
}

const rpc = (id: number | string, method: string, params?: unknown) =>
  JSON.stringify({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) });
const modern = (extra: Record<string, unknown> = {}) => ({
  ...extra,
  _meta: { [META]: '2026-07-28' },
});
const errorOf = (m: Record<string, unknown>) => m.error as { code: number; message: string };

function expectClean(b: { out: string[]; logs: string[] }, seen: Seen[] = []) {
  for (const line of b.out) expect(line.indexOf('\n')).toBe(line.length - 1); // one line per write
  expect(JSON.stringify([b.out, b.logs])).not.toContain(TOKEN);
  for (const s of seen) expect(s.url).not.toContain(TOKEN);
}

describe('transport', () => {
  it('forwards one POST per line with auth headers and writes the JSON reply as a single line', async () => {
    const { url, seen } = await serve((_, res) =>
      json(res, { jsonrpc: '2.0', id: 1, result: { tools: [] } }),
    );
    const b = await exchange(url, [rpc(1, 'tools/list'), '', '   ']);
    expect(seen).toHaveLength(1);
    const req = seen[0];
    expect(req?.method).toBe('POST');
    expect(req?.url).toBe('/mcp');
    expect(req?.headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(req?.headers['content-type']).toBe('application/json');
    expect(req?.headers.accept).toBe('application/json, text/event-stream');
    expect(req?.headers['user-agent']).toBe('test/1');
    expect(req?.body).toBe(rpc(1, 'tools/list'));
    expect(b.out).toEqual(['{"jsonrpc":"2.0","id":1,"result":{"tools":[]}}\n']);
    expectClean(b, seen);
  });

  it('keeps a path prefix and ignores a trailing slash in the base URL', async () => {
    const { url, seen } = await serve((_, res) => json(res, { jsonrpc: '2.0', id: 1, result: {} }));
    await exchange(`${url}/`, [rpc(1, 'ping')]);
    expect(seen[0]?.url).toBe('/mcp');
  });

  it('parses an SSE reply in order, skipping comments and non-message events', async () => {
    const { url } = await serve((_, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write(': keepalive\n\n');
      res.write('event: ping\ndata: {"ignored":true}\n\n');
      res.write('id: 1\ndata: {"jsonrpc":"2.0","method":"notifications/progress",\r\n');
      res.write('data: "params":{}}\r\n\r\n');
      res.write('data: {"jsonrpc":"2.0","id":7,');
      res.end('"result":{"ok":true}}\n\n');
    });
    const b = await exchange(url, [rpc(7, 'tools/call', { name: 'x' })]);
    expect(b.out).toEqual([
      '{"jsonrpc":"2.0","method":"notifications/progress","params":{}}\n',
      '{"jsonrpc":"2.0","id":7,"result":{"ok":true}}\n',
    ]);
  });

  it('handles CRLF split across chunks and an unterminated last event (injected fetch)', async () => {
    const enc = new TextEncoder();
    const chunks = ['data: {"a":1}\r', '\n\r', '\ndata: {"b":2}\n\n', 'data: {"c":3}'];
    const fakeFetch = (async () =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(c) {
            for (const chunk of chunks) c.enqueue(enc.encode(chunk));
            c.close();
          },
        }),
        { headers: { 'content-type': 'text/event-stream' } },
      )) as unknown as typeof fetch;
    const b = await exchange('http://example.invalid', [rpc(1, 'ping')], { fetch: fakeFetch });
    expect(b.out).toEqual(['{"a":1}\n', '{"b":2}\n', '{"c":3}\n']);
  });

  it('writes nothing for 202 and 204 replies to notifications', async () => {
    let n = 0;
    const { url } = await serve((_, res) => {
      res.writeHead(n++ === 0 ? 202 : 204).end();
    });
    const b = await exchange(url, [
      JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: {} }),
    ]);
    expect(b.out).toEqual([]);
    expect(b.logs).toEqual([]);
  });

  it('forwards a batch line as is and answers a failing batch per request', async () => {
    const { url, seen } = await serve((_, res) => res.writeHead(503).end('<html>down</html>'));
    const batch = `[${rpc(1, 'ping')},${rpc(2, 'ping')},{"jsonrpc":"2.0","method":"notifications/x"}]`;
    const b = await exchange(url, [batch]);
    expect(seen[0]?.body).toBe(batch);
    const [arr] = b.messages();
    expect(arr).toBeInstanceOf(Array);
    expect((arr as unknown as { id: number }[]).map((e) => e.id)).toEqual([1, 2]);
  });

  it('copes with multi-byte characters split across stdin chunks and CRLF line ends', async () => {
    const { url, seen } = await serve((_, res) => json(res, { jsonrpc: '2.0', id: 1, result: {} }));
    const bytes = new TextEncoder().encode(`${rpc(1, 'tools/call', { name: '塔罗' })}\r\n`);
    const at = bytes.indexOf(0xe5) + 1; // inside the first CJK character
    const b = start(url);
    b.input.push(bytes.slice(0, at));
    b.input.push(bytes.slice(at));
    b.input.end();
    await b.done;
    expect(JSON.parse(seen[0]?.body ?? '').params.name).toBe('塔罗');
    expect(b.out).toHaveLength(1);
  });

  it('stops on abort even when stdin is idle and a request is in flight', async () => {
    const { url, seen } = await serve(() => {}); // never answers
    const ac = new AbortController();
    const b = start(url, { signal: ac.signal });
    b.input.push(`${rpc(1, 'ping')}\n`);
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    ac.abort();
    await b.done;
    expect(b.out).toEqual([]);
  });
});

describe('header mirroring', () => {
  const reply = (_: Seen, res: ServerResponse) => json(res, { jsonrpc: '2.0', id: 1, result: {} });

  it('modern era: version, method and name headers', async () => {
    const { url, seen } = await serve(reply);
    await exchange(url, [
      rpc(1, 'tools/call', modern({ name: 'get_reading', arguments: {} })),
      rpc(2, 'resources/read', modern({ uri: 'seshatlas://decks' })),
      rpc(3, 'prompts/get', modern({ name: 'interpret' })),
      rpc(4, 'tools/list', modern()),
    ]);
    const byId = (id: number) => seen.find((s) => JSON.parse(s.body).id === id)?.headers;
    expect(byId(1)).toMatchObject({
      'mcp-protocol-version': '2026-07-28',
      'mcp-method': 'tools/call',
      'mcp-name': 'get_reading',
    });
    expect(byId(2)).toMatchObject({
      'mcp-method': 'resources/read',
      'mcp-name': 'seshatlas://decks',
    });
    expect(byId(3)).toMatchObject({ 'mcp-method': 'prompts/get', 'mcp-name': 'interpret' });
    expect(byId(4)?.['mcp-method']).toBe('tools/list');
    expect(byId(4)?.['mcp-name']).toBeUndefined();
  });

  it('base64-wraps a non-ASCII or look-alike name', async () => {
    const { url, seen } = await serve(reply);
    await exchange(url, [
      rpc(1, 'tools/call', modern({ name: '塔罗牌' })),
      rpc(2, 'tools/call', modern({ name: '=?base64?abc?=' })),
    ]);
    const name = (id: number) =>
      seen.find((s) => JSON.parse(s.body).id === id)?.headers['mcp-name'];
    expect(name(1)).toBe(`=?base64?${Buffer.from('塔罗牌').toString('base64')}?=`);
    expect(name(2)).toBe(`=?base64?${Buffer.from('=?base64?abc?=').toString('base64')}?=`);
  });

  it('legacy era: the version from the initialize result is sent afterwards, a session id never', async () => {
    const { url, seen } = await serve((req, res) => {
      const isInit = JSON.parse(req.body).method === 'initialize';
      json(
        res,
        { jsonrpc: '2.0', id: 1, result: isInit ? { protocolVersion: '2025-06-18' } : {} },
        200,
        isInit ? { 'mcp-session-id': 'abc' } : {},
      );
    });
    const b = start(url);
    b.input.push(`${rpc(1, 'initialize', { protocolVersion: '2025-11-25' })}\n`);
    await vi.waitFor(() => expect(b.out).toHaveLength(1));
    b.input.push(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
    b.input.push(`${rpc(2, 'tools/list')}\n`);
    b.input.end();
    await b.done;
    expect(seen[0]?.headers['mcp-protocol-version']).toBeUndefined();
    for (const s of seen.slice(1)) {
      expect(s.headers['mcp-protocol-version']).toBe('2025-06-18');
      expect(s.headers['mcp-session-id']).toBeUndefined();
      expect(s.headers['mcp-method']).toBeUndefined();
    }
    expect(seen).toHaveLength(3);
  });

  it('encodeHeaderValue', () => {
    expect(encodeHeaderValue('get_reading')).toBe('get_reading');
    expect(encodeHeaderValue('')).toBe('');
    expect(encodeHeaderValue(' padded')).toBe(
      `=?base64?${Buffer.from(' padded').toString('base64')}?=`,
    );
    expect(encodeHeaderValue('a\nb')).toMatch(/^=\?base64\?.+\?=$/);
  });
});

describe('failures', () => {
  const failing = (status: number, headers: Record<string, string> = {}) =>
    serve((_, res) => {
      res.writeHead(status, { 'content-type': 'text/html', ...headers });
      res.end(`<html>SECRET-BODY ${TOKEN}</html>`);
    });

  it.each([
    [
      401,
      {},
      'Seshatlas rejected the token (expired, revoked or wrong). Create a new local token in Seshatlas > Connected apps.',
    ],
    [
      403,
      {},
      'The token does not have the permission this call needs. Seshatlas has asked its owner; try again after they allow it (Settings, Connected apps).',
    ],
    [
      404,
      {},
      'Seshatlas does not answer at this address. If the server is yours, MCP may be switched off: the owner turns it on in Settings, Connected apps (it is off until they do).',
    ],
    [429, { 'retry-after': '7' }, 'Rate limited by Seshatlas; retry after 7 seconds.'],
    [429, { 'retry-after': 'tomorrow' }, 'Rate limited by Seshatlas; retry later.'],
    [500, {}, 'Seshatlas answered HTTP 500.'],
  ])(
    'HTTP %i becomes a JSON-RPC error without echoing the body',
    async (status, headers, message) => {
      const { url, seen } = await failing(status, headers);
      const b = await exchange(url, [rpc('abc', 'tools/list')]);
      expect(b.messages()).toEqual([
        { jsonrpc: '2.0', id: 'abc', error: { code: -32000, message } },
      ]);
      expect(JSON.stringify(b.out)).not.toContain('SECRET-BODY');
      expectClean(b, seen);
    },
  );

  it('never follows a redirect: the message and the token stay with the configured server (M4 review I5)', async () => {
    const elsewhere = await serve((_, res) => json(res, { jsonrpc: '2.0', id: 1, result: {} }));
    const moved = await serve((_, res) => {
      res.writeHead(307, { location: `${elsewhere.url}/mcp` });
      res.end();
    });
    const b = await exchange(moved.url, [rpc(1, 'tools/list')]);
    expect(elsewhere.seen).toHaveLength(0);
    expect(b.messages()).toEqual([
      {
        jsonrpc: '2.0',
        id: 1,
        error: { code: -32000, message: expect.stringContaining('Cannot reach Seshatlas') },
      },
    ]);
    expectClean(b, moved.seen);
  });

  it('forwards a JSON-RPC error body from a non-2xx reply', async () => {
    const error = { jsonrpc: '2.0', id: 3, error: { code: -32602, message: 'Unknown tool' } };
    const { url } = await serve((_, res) => json(res, error, 400));
    const b = await exchange(url, [rpc(3, 'tools/call', { name: 'nope' })]);
    expect(b.messages()).toEqual([error]);
  });

  it('logs, and does not answer, when a notification fails', async () => {
    const { url } = await failing(401);
    const b = await exchange(url, [
      JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    ]);
    expect(b.out).toEqual([]);
    expect(b.logs).toEqual([expect.stringContaining('rejected the token')]);
    expectClean(b);
  });

  it('answers a request that got a 200 without a JSON-RPC reply', async () => {
    const { url } = await serve((_, res) =>
      res.writeHead(200, { 'content-type': 'text/plain' }).end('hi'),
    );
    const b = await exchange(url, [rpc(5, 'ping')]);
    expect(errorOf(b.messages()[0] ?? {}).message).toBe(
      'Seshatlas answered HTTP 200 without a JSON-RPC response.',
    );
  });

  it('reports an unreachable server by origin, with no token or stack', async () => {
    const { url } = await serve(() => {});
    await new Promise((resolve) => servers.pop()?.close(resolve)); // port is now closed
    const b = await exchange(`${url}/`, [rpc(1, 'ping')]);
    expect(b.messages()).toEqual([
      {
        jsonrpc: '2.0',
        id: 1,
        error: { code: -32000, message: `Cannot reach Seshatlas at ${url}.` },
      },
    ]);
    expect(b.logs).toEqual(['Request to Seshatlas failed (ECONNREFUSED).']);
    expectClean(b);
  });

  it('answers a line that is not JSON with a parse error and never logs its content', async () => {
    const { url, seen } = await serve(() => {});
    const b = await exchange(url, [`not json ${TOKEN} {`]);
    expect(b.messages()).toEqual([
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } },
    ]);
    expect(seen).toEqual([]);
    expect(b.logs).toHaveLength(1);
    expectClean(b);
  });

  it('drops a line over 4 MiB, answers with its id when it can, and keeps going', async () => {
    const { url, seen } = await serve((_, res) => json(res, { jsonrpc: '2.0', id: 2, result: {} }));
    const big = `{"jsonrpc":"2.0","method":"tools/call","params":{"pad":"${'x'.repeat(4 * 1024 * 1024)}"},"id":9}`;
    const noId = `{"params":{"pad":"${'y'.repeat(4 * 1024 * 1024)}"},"jsonrpc":"2.0","method":"notifications/x"}`;
    const b = start(url);
    for (const piece of [
      big.slice(0, 3_000_000),
      big.slice(3_000_000),
      '\n',
      noId,
      '\n',
      `${rpc(2, 'ping')}\n`,
    ]) {
      b.input.push(piece);
    }
    b.input.end();
    await b.done;
    expect(seen).toHaveLength(1);
    expect(seen[0]?.body).toBe(rpc(2, 'ping'));
    const messages = b.messages();
    expect(messages).toHaveLength(2);
    expect(messages[0]).toMatchObject({ id: 9, error: { code: -32600 } });
    expect(messages[1]).toMatchObject({ id: 2, result: {} });
    expect(b.logs).toHaveLength(2);
    expect(b.logs.join()).not.toContain('xxxx');
    expectClean(b, seen);
  });
});
