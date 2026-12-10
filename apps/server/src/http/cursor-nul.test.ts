// The list cursors that a client can edit (ADR-0156, cursors): a cursor is base64url, so the request rule never sees what it holds, and a
// text with U+0000 in it reaches a bound value after the handler decodes it. PostgreSQL refuses a NUL there (22021, a 500); SQLite
// answers a page. A cursor is made by the server, so a NUL means somebody edited it: it is REFUSED with the 400 the decoder already has
// for a cursor that is not its own, never cleaned (stripping it would page from another key). Run on SQLite (`server`) and PostgreSQL 19
// (`server-pg`), for every decoder that is not sealed: the entity list, the open loops, the pending queue, the audit events, the timeline
// of a client and the rectification cases. (The reading list is S2's, `readings/list-cursor.test.ts`; the MCP `search_readings` cursor
// is sealed with AES-GCM and cannot be edited.)
import type { EntityView, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addPending, tokenFor } from '../mcp/fixtures-b.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

const NUL = '\u0000';
const encode = (text: string) => Buffer.from(text).toString('base64url');
const decode = (cursor: string) => Buffer.from(cursor, 'base64url').toString('utf8');
/** An edit of the JSON a cursor holds. */
const json = (edit: (o: { k: string[]; t: string; id: string }) => void) => (text: string) => {
  const o = JSON.parse(text) as { k: string[]; t: string; id: string };
  edit(o);
  return JSON.stringify(o);
};

let srv: TestServer;
let c: TestClient;
let client: string;

beforeAll(async () => {
  srv = await testServer();
  c = srv.client;
  await c.setup();
  const person = (name: string, extra: object = {}) =>
    c.ok<EntityView>(c.post('/api/entities', { type: 'person', name, ...extra }), 201);
  await person('Ada');
  await person('Bo');
  // a client with two consent records: two entries in its timeline
  client = (await person('Client', { is_client: true })).id;
  await c.ok(c.post(`/api/entities/${client}/consent`, { llm_export: false, note: 'wait' }), 201);
  await c.ok(c.post(`/api/entities/${client}/consent`, { llm_export: true }), 201);
  // two open predictions, with a check-in each
  const reading = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201)).reading.id;
  const written = await c.ok<{ interpretation: { id: string } }>(
    c.post(`/api/readings/${reading}/interpretations`, {
      channel: 'manual',
      body_markdown: 'My own reading of it.',
    }),
    201,
  );
  for (const text of ['One thing.', 'Another thing.'])
    await c.ok(
      c.post(`/api/interpretations/${written.interpretation.id}/predictions`, {
        text,
        horizon: { kind: 'relative', relative: '4-6 weeks' },
      }),
      201,
    );
  // two waiting interpretations of an app (the queue) and the audit events they leave
  const app = await tokenFor(srv, { scopes: ['interpretations:write', 'readings:read'] });
  for (const body of ['First answer.', 'Second answer.'])
    expect((await addPending(srv, app.token, reading, body)).reply?.status).toBe('pending');
  // two rectification cases
  for (const title of ['One case', 'Another case'])
    await c.ok(c.post('/api/rectify/cases', { title }), 201);
}, 120_000);
afterAll(() => srv.close());

interface Decoder {
  route: string;
  /** The first page, one row long. */
  url: () => string;
  /** What edit of the decoded cursor puts a NUL into a text the decoder binds, by the name of that text. */
  edits: Record<string, (text: string) => string>;
  /** The JSON cursors carry a key text that a person's own text could hold: a typed backslash-u in it is not a NUL. */
  typed?: (text: string) => string;
}
const DECODERS: Decoder[] = [
  {
    route: 'GET /api/entities',
    url: () => '/api/entities?limit=1',
    edits: {
      'sort key': json((o) => {
        o.k[0] += NUL;
      }),
      id: json((o) => {
        o.k[1] += NUL;
      }),
    },
    typed: json((o) => {
      o.k[0] += '\\u0000';
    }),
  },
  {
    route: 'GET /api/open-loops',
    url: () => '/api/open-loops?until=2028-01-01T00:00:00Z&limit=1',
    edits: { id: (text) => text + NUL },
  },
  {
    route: 'GET /api/pending',
    url: () => '/api/pending?limit=1',
    edits: {
      instant: json((o) => {
        o.t += NUL;
      }),
      id: json((o) => {
        o.id += NUL;
      }),
    },
    typed: json((o) => {
      o.id += '\\u0000';
    }),
  },
  {
    route: 'GET /api/audit-events',
    url: () => '/api/audit-events?limit=1',
    edits: {
      instant: json((o) => {
        o.t += NUL;
      }),
      id: json((o) => {
        o.id += NUL;
      }),
    },
  },
  {
    route: 'GET /api/entities/:id/audit',
    url: () => `/api/entities/${client}/audit?limit=1`,
    edits: {
      'row id': json((o) => {
        o.k[1] += NUL;
      }),
    },
  },
  {
    route: 'GET /api/rectify/cases',
    url: () => '/api/rectify/cases?limit=1',
    edits: {
      id: json((o) => {
        o.k[1] += NUL;
      }),
    },
    typed: json((o) => {
      o.k[1] += '\\u0000';
    }),
  },
];

const firstCursor = async (d: Decoder): Promise<string> => {
  const page = await c.ok<{ next_cursor: string | null }>(c.get(d.url()));
  expect(page.next_cursor, `${d.route} needs a second row to have a next page`).toBeTypeOf(
    'string',
  );
  return page.next_cursor as string;
};
const page = (d: Decoder, cursor: string) => c.get(`${d.url()}&cursor=${cursor}`);

describe('a cursor with a NUL in a text it binds', () => {
  for (const d of DECODERS)
    describe(d.route, () => {
      it('pages with the cursor as the server made it', async () => {
        const res = await page(d, await firstCursor(d));
        expect(res.status, d.route).toBe(200);
      });

      for (const [what, edit] of Object.entries(d.edits))
        it(`is refused with a 400 when the ${what} holds a NUL, not cleaned and not a 500`, async () => {
          const edited = encode(edit(decode(await firstCursor(d))));
          const res = await page(d, edited);
          expect(res.status, d.route).toBe(400);
          expect(res.headers.get('content-type')).toMatch(/^application\/problem\+json/);
          expect(((await res.json()) as { code: string }).code).toBe('BAD_REQUEST');
        });

      if (d.typed)
        it('does not refuse a text that only spells a NUL (a typed backslash-u is a person text)', async () => {
          const res = await page(d, encode(d.typed?.(decode(await firstCursor(d))) as string));
          expect(res.status, d.route).toBe(200);
        });
    });
});
