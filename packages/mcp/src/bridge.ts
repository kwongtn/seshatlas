// Transparent MCP stdio -> Streamable HTTP forwarder (one POST per JSON-RPC line). No process globals here:
// main.ts injects stdin/stdout/stderr, the token and the URL. The token only ever goes into the
// Authorization header; no log line or output line contains it.

const MAX_LINE = 4 * 1024 * 1024; // UTF-16 units, close enough to bytes for a size guard
const PROTOCOL_META = 'io.modelcontextprotocol/protocolVersion';
// Methods whose target is mirrored into Mcp-Name (modern era), and the param that holds it.
const NAME_PARAM = new Map([
  ['tools/call', 'name'],
  ['prompts/get', 'name'],
  ['resources/read', 'uri'],
]);

type RpcId = string | number;
type Obj = Record<string, unknown>;

export interface BridgeOptions {
  /** Server base URL, e.g. http://localhost:8787; the endpoint is `<url>/mcp`. */
  url: string;
  token: string;
  fetch?: typeof fetch;
  input: AsyncIterable<string | Uint8Array>;
  output: { write(s: string): void };
  log: (msg: string) => void;
  userAgent: string;
  signal?: AbortSignal;
}

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Plain printable ASCII goes as is; anything else (or a look-alike of the wrapper) is base64-wrapped. */
export function encodeHeaderValue(value: string): string {
  const plain = /^[\x20-\x7e]*$/.test(value) && value === value.trim();
  if (plain && !/^=\?base64\?.*\?=$/i.test(value)) return value;
  return `=?base64?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

/** Ids of the requests in a message (or batch); responses and notifications have none. */
function requestIds(msg: unknown): RpcId[] {
  const items = Array.isArray(msg) ? msg : [msg];
  return items.flatMap((m) =>
    isObj(m) &&
    typeof m.method === 'string' &&
    (typeof m.id === 'string' || typeof m.id === 'number')
      ? [m.id]
      : [],
  );
}

/** Headers for a modern-era message (protocol version in `_meta`), else undefined. */
function modernHeaders(msg: unknown): Record<string, string> | undefined {
  if (!isObj(msg) || typeof msg.method !== 'string') return undefined;
  const params = isObj(msg.params) ? msg.params : {};
  const version = isObj(params._meta) ? params._meta[PROTOCOL_META] : undefined;
  if (typeof version !== 'string') return undefined;
  const headers: Record<string, string> = {
    'MCP-Protocol-Version': encodeHeaderValue(version),
    'Mcp-Method': encodeHeaderValue(msg.method),
  };
  const key = NAME_PARAM.get(msg.method);
  const name = key === undefined ? undefined : params[key];
  if (typeof name === 'string') headers['Mcp-Name'] = encodeHeaderValue(name);
  return headers;
}

function errorMessage(res: Response): string {
  switch (res.status) {
    case 401:
      return 'Seshatlas rejected the token (expired, revoked or wrong). Create a new local token in Seshatlas > Connected apps.';
    case 403:
      return 'The token does not have the permission this call needs. Seshatlas has asked its owner; try again after they allow it (Settings, Connected apps).';
    case 404:
      // MCP is off until the owner switches it on (ADR-0029): every local client that worked before meets this.
      return 'Seshatlas does not answer at this address. If the server is yours, MCP may be switched off: the owner turns it on in Settings, Connected apps (it is off until they do).';
    case 429: {
      const after = res.headers.get('retry-after') ?? '';
      return /^\d{1,7}$/.test(after)
        ? `Rate limited by Seshatlas; retry after ${after} seconds.`
        : 'Rate limited by Seshatlas; retry later.';
    }
    default:
      return `Seshatlas answered HTTP ${res.status}.`;
  }
}

const rpcError = (id: RpcId | null, message: string, code = -32000) => ({
  jsonrpc: '2.0',
  id,
  error: { code, message },
});

/** Cause code of a failed fetch (e.g. ECONNREFUSED), safe to log; never the message or stack. */
function failureCode(err: unknown): string {
  const cause = isObj(err) ? err.cause : undefined;
  return isObj(cause) && typeof cause.code === 'string' ? cause.code : 'unknown';
}

/** Splits input into lines. A line over MAX_LINE is dropped; only its head and tail are kept to find an id. */
async function* readLines(
  input: AsyncIterable<string | Uint8Array>,
  onOversize: (head: string, tail: string) => void,
): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let buf = '';
  let over: { head: string; tail: string } | undefined;
  const add = (seg: string) => {
    if (over) {
      over.tail = (over.tail + seg).slice(-1024);
      return;
    }
    buf += seg;
    if (buf.length > MAX_LINE) {
      over = { head: buf.slice(0, 1024), tail: buf.slice(-1024) };
      buf = '';
    }
  };
  const end = (): string | undefined => {
    const line = buf;
    buf = '';
    if (!over) return line;
    onOversize(over.head, over.tail);
    over = undefined;
    return undefined;
  };
  for await (const chunk of input) {
    const text = typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    const parts = text.split('\n');
    for (const [i, part] of parts.entries()) {
      add(part);
      if (i < parts.length - 1) {
        const line = end();
        if (line !== undefined) yield line;
      }
    }
  }
  add(decoder.decode());
  const last = end();
  if (last !== undefined) yield last;
}

/** Yields the joined `data` of each SSE message event, in order. Comments and other events are ignored. */
async function* sseMessages(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let data: string[] = [];
  let event = 'message';
  let afterCR = false;
  const feed = (line: string): string | undefined => {
    if (line === '') {
      const out = data.length > 0 && event === 'message' ? data.join('\n') : undefined;
      data = [];
      event = 'message';
      return out;
    }
    if (line.startsWith(':')) return undefined;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
    if (field === 'data') data.push(value);
    else if (field === 'event') event = value;
    return undefined;
  };
  for (;;) {
    const { done, value } = await reader.read();
    let text = decoder.decode(value, { stream: !done });
    if (afterCR && text.startsWith('\n')) text = text.slice(1); // CRLF split across chunks
    afterCR = text.endsWith('\r');
    buf += text;
    const lines = buf.split(/\r\n|\n|\r/);
    buf = lines.pop() ?? '';
    if (done) lines.push(...(buf === '' ? [''] : [buf, ''])); // tolerate a final unterminated event
    for (const line of lines) {
      const out = feed(line);
      if (out !== undefined) yield out;
    }
    if (done) return;
  }
}

export async function runBridge(opts: BridgeOptions): Promise<void> {
  const doFetch = opts.fetch ?? globalThis.fetch;
  const base = opts.url.replace(/\/+$/, '');
  const endpoint = `${base}/mcp`;
  const origin = new URL(opts.url).origin;
  let protocolVersion: string | undefined; // legacy era: learned from the initialize response

  const emit = (msg: unknown) => opts.output.write(`${JSON.stringify(msg)}\n`);
  const emitErrors = (ids: RpcId[], batch: boolean, message: string) => {
    const errors = ids.map((id) => rpcError(id, message));
    if (errors.length > 0) emit(batch ? errors : errors[0]);
  };

  // Re-serialises a server message to one line; remembers the version from an initialize result.
  const relay = (text: string, wasInitialize: boolean) => {
    let msg: unknown;
    try {
      msg = JSON.parse(text);
    } catch {
      opts.log('Dropped a server message that is not valid JSON.');
      return;
    }
    if (wasInitialize && isObj(msg) && isObj(msg.result)) {
      const v = msg.result.protocolVersion;
      if (typeof v === 'string') protocolVersion = v;
    }
    emit(msg);
  };

  async function forward(line: string, msg: unknown): Promise<void> {
    const ids = requestIds(msg);
    const batch = Array.isArray(msg);
    const isInit = isObj(msg) && msg.method === 'initialize';
    const mirrored = modernHeaders(msg);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${opts.token}`,
      'User-Agent': opts.userAgent,
      ...(mirrored ??
        (protocolVersion !== undefined && !isInit
          ? { 'MCP-Protocol-Version': encodeHeaderValue(protocolVersion) }
          : {})),
    };
    const fail = (message: string) => {
      if (ids.length === 0) opts.log(message);
      else emitErrors(ids, batch, message);
    };
    try {
      const res = await doFetch(endpoint, {
        method: 'POST',
        headers,
        body: line,
        // The URL is the one the person configured: a redirect (307/308 would replay the message, and its
        // text, elsewhere) is an error, never followed.
        redirect: 'error',
        ...(opts.signal ? { signal: opts.signal } : {}),
      });
      const type = res.headers.get('content-type') ?? '';
      if (!res.ok) {
        const text = await res.text();
        const parsed = tryParse(text);
        if (isObj(parsed) && 'error' in parsed && ids.length > 0) relay(text, false);
        else fail(errorMessage(res));
      } else if (type.includes('text/event-stream') && res.body) {
        for await (const data of sseMessages(res.body)) relay(data, isInit);
      } else if (type.includes('application/json')) {
        relay(await res.text(), isInit);
      } else {
        await res.body?.cancel(); // 202/204: an accepted notification or response has no body
        if (ids.length > 0)
          fail(`Seshatlas answered HTTP ${res.status} without a JSON-RPC response.`);
      }
    } catch (err) {
      if (opts.signal?.aborted) return;
      opts.log(`Request to Seshatlas failed (${failureCode(err)}).`);
      fail(`Cannot reach Seshatlas at ${origin}.`);
    }
  }

  function handleLine(line: string): Promise<void> {
    const msg = tryParse(line);
    if (msg === undefined) {
      opts.log(
        `Input line is not valid JSON (${line.length} characters); answered with a parse error.`,
      );
      emit(rpcError(null, 'Parse error', -32700));
      return Promise.resolve();
    }
    return forward(line, msg);
  }

  function oversize(head: string, tail: string) {
    // Only a top-level id at the very start or end of the line is trusted; a nested "id" is not.
    const id =
      /"id"\s*:\s*(-?\d+|"(?:[^"\\]|\\.)*")\s*\}\s*$/.exec(tail) ??
      /^\s*\{\s*"id"\s*:\s*(-?\d+|"(?:[^"\\]|\\.)*")\s*,/.exec(head);
    opts.log('Input line over 4 MiB dropped.');
    const parsedId = id?.[1] === undefined ? undefined : (tryParse(id[1]) as RpcId | undefined);
    if (parsedId !== undefined)
      emit(rpcError(parsedId, 'Message too large (limit 4 MiB).', -32600));
  }

  const inflight = new Set<Promise<void>>();
  const aborted = new Promise<'aborted'>((resolve) => {
    if (opts.signal?.aborted) resolve('aborted');
    opts.signal?.addEventListener('abort', () => resolve('aborted'), { once: true });
  });
  const lines = readLines(opts.input, oversize);
  for (;;) {
    const next = await Promise.race([lines.next(), aborted]);
    if (next === 'aborted' || next.done) break;
    const line = next.value.trim();
    if (line === '') continue;
    const task = handleLine(line).finally(() => inflight.delete(task));
    inflight.add(task);
  }
  await Promise.all(inflight);
}

function tryParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
