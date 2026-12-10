// The parts of the input rule that know about requests (ADR-0156): the escape prefilter, the JSON-RPC bytes, forms, `readJson` and
// `readMultipart` on real Requests, and the credential table against the route table. The walk itself is tested in core
// (`wellFormedDeep`), and the whole rule through the dispatcher in input-rule.test.ts.
import { AppError, type RouteKey, routes } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { readJson, readMultipart } from './body.js';
import {
  CREDENTIAL_FIELDS,
  CREDENTIAL_QUERY_FIELDS,
  cleanForm,
  cleanJsonBytes,
  cleanQuery,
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

describe('cleanQuery', () => {
  const query = (qs: string) => new URLSearchParams(qs);

  it('drops a NUL from every name and value of a query string', () => {
    const out = cleanQuery(
      'GET /api/readings',
      query('question_category=a%00b&pro%00vider=x&tags=y'),
    );
    expect([...out]).toEqual([
      ['question_category', 'ab'],
      ['provider', 'x'],
      ['tags', 'y'],
    ]);
  });

  it('leaves the token of the calendar feed as it was sent', () => {
    const out = cleanQuery('GET /api/feeds/checkins.ics', query('token=abc%00def&x=1%002'));
    expect(out.get('token')).toBe('abc\u0000def');
    expect(out.get('x')).toBe('12');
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

/** One object field of a schema: its name, how many object fields lie between it and the root (0 = a field of the body itself) and its path. */
interface Field {
  name: string;
  depth: number;
  path: string;
}
interface Def {
  shape?: Record<string, unknown>;
  innerType?: unknown;
  element?: unknown;
  valueType?: unknown;
  items?: unknown[];
  rest?: unknown;
  options?: unknown[];
  left?: unknown;
  right?: unknown;
  in?: unknown;
  out?: unknown;
  getter?: () => unknown;
}
const defOf = (schema: unknown): Def =>
  ((schema as { _zod?: { def?: Def } } | undefined)?._zod?.def ?? {}) as Def;

/**
 * Every object field of a zod schema at any depth: through optional, nullable, default and readonly wrappers, arrays, records,
 * tuples, unions, intersections, pipes and lazies. Only a hop from an object to one of its fields adds to `depth`, so a field of an
 * object in an array in the body is at depth 1, and one of the second branch of an intersection of the body is at depth 0.
 */
function fieldsOf(schema: unknown): Field[] {
  const out: Field[] = [];
  const ancestors = new Set<unknown>(); // a lazy that points back at itself must end
  const walk = (s: unknown, depth: number, path: string) => {
    if (!s || ancestors.has(s)) return;
    ancestors.add(s);
    const d = defOf(s);
    for (const [name, child] of Object.entries(d.shape ?? {})) {
      out.push({ name, depth, path: path ? `${path}.${name}` : name });
      walk(child, depth + 1, path ? `${path}.${name}` : name);
    }
    for (const same of [d.innerType, d.left, d.right, d.in, d.out, ...(d.options ?? [])])
      walk(same, depth, path);
    if (d.getter) walk(d.getter(), depth, path);
    for (const inner of [d.element, d.valueType, d.rest, ...(d.items ?? [])])
      walk(inner, depth, `${path}[]`);
    ancestors.delete(s);
  };
  walk(schema, 0, '');
  return out;
}
/** The fields of the body itself, the only ones `keep` protects. */
const fieldNames = (schema: unknown): string[] =>
  fieldsOf(schema)
    .filter((f) => f.depth === 0)
    .map((f) => f.name);

describe('the credential table', () => {
  const bodies = Object.entries(routes as Record<string, { body?: unknown }>).filter(
    ([, r]) => r.body,
  );
  /**
   * What a credential is called: a field named like one is exempt only when the table says so. `pin`, `otp` and `pwd` match as
   * whole words of a snake_case name (`step_up_pin`), not inside `pinyin` or `mapping`.
   */
  const SECRETISH =
    /pass|secret|token|code|key|current|bearer|credential|phrase|(?:^|_)(?:pin|otp|pwd)(?:_|$)/i;
  /** Fields that match the pattern and are not credentials, with the reason. */
  const NOT_CREDENTIALS = new Set(['max_tokens' /* a budget of tokens for a bundle, a number */]);
  /**
   * Names that match the pattern BELOW the top level of a body and are not credentials, with the reason. The exemption (`keep`)
   * protects the top-level fields of a body only, so a credential nested deeper would be cleaned and a login or a check would
   * disagree about it: the test below fails on a new nested name until someone decides which it is.
   */
  const NESTED_NOT_CREDENTIALS = new Map<string, string>([
    ['max_tokens', 'the token budget of a bundle, a number'],
    ['orientation_key', 'upright or reversed, a choice'],
    ['position_key', 'the name of a position of a spread'],
    ['keywords', 'the words of a card (matches `key` as a substring)'],
    ['keywords_add', 'the words of a card'],
    ['keywords_remove', 'the words of a card'],
  ]);
  const secretsBelowTop = (schema: unknown) =>
    fieldsOf(schema)
      .filter((f) => f.depth > 0 && SECRETISH.test(f.name) && !NESTED_NOT_CREDENTIALS.has(f.name))
      .map((f) => f.path);

  it('has no field that looks like a credential below the top level of a body', () => {
    const found = bodies.flatMap(([key, route]) =>
      secretsBelowTop(route.body).map((path) => `${key}: ${path}`),
    );
    expect(
      found,
      'the exemption covers top-level fields only: move the credential to the top level, or list the name in NESTED_NOT_CREDENTIALS with the reason',
    ).toEqual([]);
  });

  it('finds a credential wherever the schema keeps it, so a nested one cannot slip past the check (it proves itself)', () => {
    const inner = z.object({ passphrase: z.string() });
    const nested = {
      'an object': z.object({ step_up: inner }),
      'an optional object': z.object({ step_up: inner.optional() }),
      'a nullable object': z.object({ step_up: inner.nullable() }),
      'a default object': z.object({ step_up: inner.default({ passphrase: '' }) }),
      'an array of objects': z.object({ steps: z.array(inner) }),
      'a record of objects': z.object({ steps: z.record(z.string(), inner) }),
      'a union': z.object({ step_up: z.union([inner, z.null()]) }),
      'the second side of an intersection': z
        .object({ ok: z.boolean() })
        .and(z.object({ step_up: inner })),
      'a pipe': z.object({ step_up: inner }).transform((v) => v),
      'a lazy': z.object({ step_up: z.lazy(() => inner) }),
      'a second level': z.object({ a: z.object({ b: inner }) }),
    };
    for (const [how, schema] of Object.entries(nested))
      expect(
        secretsBelowTop(schema).map((path) => path.split('.').at(-1)),
        how,
      ).toEqual(['passphrase']);
    // and a field of the body itself, through the same wrappers, is seen as a top-level field
    const top = {
      'an intersection': z.object({ ok: z.boolean() }).and(z.object({ passphrase: z.string() })),
      'an optional body': z.object({ passphrase: z.string() }).optional(),
      'a union of bodies': z.union([
        z.object({ kind: z.literal('a'), passphrase: z.string() }),
        z.object({ kind: z.literal('b') }),
      ]),
      'a pipe': z.object({ passphrase: z.string() }).transform((v) => v),
    };
    for (const [how, schema] of Object.entries(top))
      expect(fieldNames(schema), how).toContain('passphrase');
    expect(secretsBelowTop(z.object({ passphrase: z.string() }))).toEqual([]);
  });

  it('knows the names of a secret: a pin, an otp, a pwd and a phrase, and not what only contains them', () => {
    for (const name of [
      'pin',
      'step_up_pin',
      'otp',
      'otp_code',
      'pwd',
      'new_pwd',
      'recovery_phrase',
      'passphrase',
    ])
      expect(SECRETISH.test(name), name).toBe(true);
    for (const name of ['pinyin', 'mapping', 'pinned', 'footprint', 'optional', 'spin', 'title'])
      expect(SECRETISH.test(name), name).toBe(false);
  });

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

  it('names the query field of every route that authenticates by one, and every query field that looks like a credential', () => {
    /** Query fields that match the pattern and are not credentials, with the reason. */
    const NOT_QUERY_CREDENTIALS = new Set([
      'orientation_key', // a card's orientation, a choice
      'pass', // which pass of a timing chart, a number
    ]);
    for (const [key, route] of Object.entries(
      routes as Record<string, { query?: unknown; auth?: string }>,
    )) {
      const listed = CREDENTIAL_QUERY_FIELDS[key as RouteKey] ?? [];
      if (route.auth === 'feed_token')
        expect(listed, `${key} authenticates by its query`).toContain('token');
      for (const field of fieldNames(route.query)) {
        if (!SECRETISH.test(field) || NOT_QUERY_CREDENTIALS.has(field)) continue;
        expect(
          listed,
          `${key} takes "${field}" in its query: if it is a credential list it in CREDENTIAL_QUERY_FIELDS, else in NOT_QUERY_CREDENTIALS`,
        ).toContain(field);
      }
    }
  });

  it('lists only query fields that exist', () => {
    const table = Object.entries(CREDENTIAL_QUERY_FIELDS) as [string, readonly string[]][];
    expect(table).toHaveLength(1);
    for (const [key, fields] of table) {
      const route = (routes as Record<string, { query?: unknown }>)[key];
      expect(route?.query, `${key} is not a route with a query`).toBeDefined();
      for (const field of fields)
        expect(fieldNames(route?.query), `${key} has no query field "${field}"`).toContain(field);
    }
  });

  it('has no credential in a path parameter (they are all cleaned)', () => {
    const NOT_PATH_CREDENTIALS = new Set(['card_key', 'key']); // ids of a card and of an answer, not secrets
    for (const [key, route] of Object.entries(routes as Record<string, { params?: unknown }>))
      for (const field of fieldNames(route.params))
        if (SECRETISH.test(field))
          expect(
            NOT_PATH_CREDENTIALS.has(field),
            `${key} has a path parameter "${field}" that looks like a credential: path parameters are cleaned, so it cannot be one`,
          ).toBe(true);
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
