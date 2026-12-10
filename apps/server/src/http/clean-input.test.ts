// The parts of the input rule that know about requests (ADR-0156): the escape prefilter, the JSON-RPC bytes, forms, `readJson` and
// `readMultipart` on real Requests, and the credential table against the route table. The walk itself is tested in core
// (`wellFormedDeep`), and the whole rule through the dispatcher in input-rule.test.ts.
import { AppError, type RouteKey, routes } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { readJson, readMultipart } from './body.js';
import {
  CREDENTIAL_FIELDS,
  cleanForm,
  cleanJsonBytes,
  credentialFields,
  ILL_FORMED_ESCAPE,
} from './clean-input.js';

const FFFD = '�';
const NASTY = 'a\u0000b\ud800c\udc00d';
const CLEAN = `ab${FFFD}c${FFFD}d`;
const LIMIT = 1024 * 1024;

const jsonRequest = (path: string, method: string, body: string) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body,
  });
const bytes = (text: string) => new TextEncoder().encode(text);
const text = (b: Uint8Array) => new TextDecoder().decode(b);

describe('the escape prefilter', () => {
  it('matches an escape of U+0000 and of every surrogate half, in either case of hex digit', () => {
    for (const esc of [
      '\\u0000',
      '\\ud800',
      '\\uD800',
      '\\udbff',
      '\\uDBFF',
      '\\udc00',
      '\\udfff',
      '\\uDFFF',
    ])
      expect(ILL_FORMED_ESCAPE.test(`"x${esc}y"`), esc).toBe(true);
  });

  it('does not match what cannot be a NUL or a surrogate half', () => {
    for (const esc of [
      '\\u0001',
      '\\u0041',
      '\\u00e9',
      '\\ud7ff',
      '\\ue000',
      '\\uffff',
      '\\n',
      '\\\\',
    ]) {
      expect(ILL_FORMED_ESCAPE.test(`"x${esc}y"`), esc).toBe(false);
    }
    expect(ILL_FORMED_ESCAPE.test('{"a":"plain 😀 灯塔"}')).toBe(false);
  });

  it('matches a typed backslash-u text as well, which only costs a walk that changes nothing', () => {
    expect(ILL_FORMED_ESCAPE.test('"typed \\\\u0000"')).toBe(true);
  });
});

describe('cleanJsonBytes (the MCP body)', () => {
  it('returns the very same bytes when there is nothing to clean, and when the body is not JSON', () => {
    const honest = bytes('{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"q":"😀 灯塔"}}');
    expect(cleanJsonBytes(honest)).toBe(honest);
    const broken = bytes('{"a":"\\u0000"');
    expect(cleanJsonBytes(broken)).toBe(broken);
  });

  it('cleans every string and key of a message and of a batch', () => {
    const message = `{"jsonrpc":"2.0","id":"i\\u0000d","method":"tools/call","params":{"name":"x","arguments":{"q":"a\\u0000b\\ud800c","k\\udc00":["\\u0000"]}}}`;
    const one = JSON.parse(text(cleanJsonBytes(bytes(message))));
    expect(one.id).toBe('id');
    expect(one.params.arguments).toEqual({ q: `ab${FFFD}c`, [`k${FFFD}`]: [''] });
    const batch = JSON.parse(text(cleanJsonBytes(bytes(`[${message},${message}]`))));
    expect(batch).toHaveLength(2);
    expect(batch[1].params.arguments.q).toBe(`ab${FFFD}c`);
  });

  it('keeps a valid pair written as two escapes', () => {
    const out = JSON.parse(text(cleanJsonBytes(bytes('{"a":"\\ud83d\\ude00 \\u0000"}'))));
    expect(out).toEqual({ a: '\u{1F600} ' });
  });
});

describe('cleanForm', () => {
  it('cleans names and values, and leaves a kept field exactly as sent', () => {
    const form = new URLSearchParams(
      'client_id=ab%00c&client_secret=s%00t&state=x%00&t%00oken=v%00',
    );
    const out = cleanForm(form, ['client_secret', 'token']);
    expect(out.get('client_id')).toBe('abc');
    expect(out.get('client_secret')).toBe('s\u0000t');
    expect(out.get('state')).toBe('x');
    // a credential sent under a name with a NUL in it is still that credential
    expect(out.get('token')).toBe('v\u0000');
    expect([...out.keys()]).toEqual(['client_id', 'client_secret', 'state', 'token']);
  });

  it('keeps repeated names (the caller refuses them) and an honest form as it was', () => {
    const honest = new URLSearchParams('a=1&a=2&q=%F0%9F%98%80+%E7%81%AF');
    expect(cleanForm(honest).toString()).toBe(honest.toString());
    expect([...cleanForm(new URLSearchParams('a=1&a%00=2'))]).toEqual([
      ['a', '1'],
      ['a', '2'],
    ]);
  });
});

describe('readJson', () => {
  it('returns an honest body as parsed', async () => {
    const body = await readJson(
      jsonRequest('/api/entities', 'POST', '{"name":"😀 灯塔","n":[1,2]}'),
      LIMIT,
    );
    expect(body).toEqual({ name: '😀 灯塔', n: [1, 2] });
  });

  it('cleans every string and key of the body of a route without credentials', async () => {
    const wire = JSON.stringify({ [NASTY]: [NASTY, { [NASTY]: NASTY }], passphrase: NASTY });
    const body = await readJson(jsonRequest('/api/entities', 'POST', wire), LIMIT);
    // a field named passphrase is a credential only on the routes that take one
    expect(body).toEqual({ [CLEAN]: [CLEAN, { [CLEAN]: CLEAN }], passphrase: CLEAN });
  });

  it('leaves the credential fields of the routes that take them, and cleans the rest', async () => {
    const login = JSON.stringify({ username: NASTY, passphrase: NASTY });
    expect(await readJson(jsonRequest('/api/login', 'POST', login), LIMIT)).toEqual({
      username: CLEAN,
      passphrase: NASTY,
    });
    // a route with a path parameter
    const patch = JSON.stringify({ role: 'admin', passphrase: NASTY });
    expect(await readJson(jsonRequest('/api/people/abc', 'PATCH', patch), LIMIT)).toEqual({
      role: 'admin',
      passphrase: NASTY,
    });
    const change = JSON.stringify({ current: NASTY, passphrase: NASTY });
    expect(await readJson(jsonRequest('/api/session/passphrase', 'POST', change), LIMIT)).toEqual({
      current: NASTY,
      passphrase: NASTY,
    });
  });

  it('answers a body that is not JSON, or not UTF-8, as before', async () => {
    for (const wire of ['{"a":', '{"a":"\u0000"}']) {
      await expect(readJson(jsonRequest('/api/entities', 'POST', wire), LIMIT)).rejects.toThrow(
        expect.objectContaining({ code: 'BAD_REQUEST' }),
      );
    }
    const notUtf8 = new Request('http://localhost/api/entities', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: new Uint8Array([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xed, 0xa0, 0x80, 0x22, 0x7d]),
    });
    await expect(readJson(notUtf8, LIMIT)).rejects.toBeInstanceOf(AppError);
  });

  it('does not walk a body nested 100000 levels deep unless it holds an escape, and survives one that does', async () => {
    const deep = (inner: string) => `${'['.repeat(100_000)}${inner}${']'.repeat(100_000)}`;
    expect(await readJson(jsonRequest('/api/entities', 'POST', deep('"x"')), LIMIT)).toBeInstanceOf(
      Array,
    );
    expect(
      await readJson(jsonRequest('/api/entities', 'POST', deep('"x\\u0000"')), LIMIT),
    ).toBeInstanceOf(Array);
  });
});

describe('readMultipart', () => {
  const multipart = (fill: (form: FormData) => void) => {
    const form = new FormData();
    fill(form);
    return new Request('http://localhost/api/readings/x/attachments', {
      method: 'POST',
      body: form,
    });
  };

  it('cleans the text fields and their names, and leaves a file as it is', async () => {
    const file = new File([new Uint8Array([1, 0, 2, 0])], 'a\u0000b.bin', {
      type: 'application/octet-stream',
    });
    const out = await readMultipart(
      multipart((f) => {
        f.set('file', file);
        f.set('caption', 'a\u0000b 😀 灯塔');
        f.set('na\u0000me', 'v\u0000');
      }),
      LIMIT,
    );
    expect(out.caption).toBe('ab 😀 灯塔');
    expect(out.name).toBe('v');
    const sent = out.file as File;
    expect(sent).toBeInstanceOf(File);
    expect([...new Uint8Array(await sent.arrayBuffer())]).toEqual([1, 0, 2, 0]);
  });

  it('refuses two fields that are one once cleaned, as it refuses a repeated field', async () => {
    const request = multipart((f) => {
      f.append('caption', 'one');
      f.append('capt\u0000ion', 'two');
    });
    await expect(readMultipart(request, LIMIT)).rejects.toThrow(
      expect.objectContaining({ code: 'VALIDATION_FAILED' }),
    );
  });
});

describe('the credential table', () => {
  /** The top-level field names of a route's body schema (an object, the options of a union, the input of a pipe). */
  const fieldNames = (schema: unknown): string[] => {
    const s = schema as { shape?: object; options?: unknown[]; in?: unknown } | undefined;
    if (s?.shape) return Object.keys(s.shape);
    if (s?.options) return s.options.flatMap(fieldNames);
    if (s?.in) return fieldNames(s.in);
    return [];
  };
  const bodies = Object.entries(routes as Record<string, { body?: unknown }>).filter(
    ([, r]) => r.body,
  );
  /** What a credential is called: a field named like one is exempt only when the table says so. */
  const SECRETISH = /pass|secret|token|code|key|current|bearer|credential/i;
  /** Fields that match the pattern and are not credentials, with the reason. */
  const NOT_CREDENTIALS = new Set(['max_tokens' /* a budget of tokens for a bundle, a number */]);

  it('names every top-level body field that looks like a credential, on every route', () => {
    expect(bodies.length).toBeGreaterThan(50);
    for (const [key, route] of bodies)
      for (const field of fieldNames(route.body)) {
        if (!SECRETISH.test(field) || NOT_CREDENTIALS.has(field)) continue;
        expect(
          CREDENTIAL_FIELDS[key as RouteKey] ?? [],
          `${key} takes "${field}": if it is a credential list it in CREDENTIAL_FIELDS, else in NOT_CREDENTIALS`,
        ).toContain(field);
      }
  });

  it('lists only routes and fields that exist (a rename would otherwise leave a credential cleaned)', () => {
    const table = Object.entries(CREDENTIAL_FIELDS) as [string, readonly string[]][];
    expect(table).toHaveLength(10);
    for (const [key, fields] of table) {
      const route = (routes as Record<string, { body?: unknown }>)[key];
      expect(route?.body, `${key} is not a route with a body`).toBeDefined();
      for (const field of fields)
        expect(fieldNames(route?.body), `${key} has no field "${field}"`).toContain(field);
    }
  });

  it('finds the credential fields of a request by the route the dispatcher matches', () => {
    const at = (method: string, path: string) =>
      credentialFields(new Request(`http://localhost${path}`, { method }));
    expect(at('POST', '/api/login')).toEqual(['passphrase']);
    expect(at('PATCH', '/api/people/0194d2a0-0000-7000-8000-000000000000')).toEqual(['passphrase']);
    expect(at('DELETE', '/api/me')).toEqual(['passphrase']);
    expect(at('POST', '/api/entities')).toEqual([]);
    expect(at('POST', '/api/not-a-route')).toEqual([]);
  });
});
