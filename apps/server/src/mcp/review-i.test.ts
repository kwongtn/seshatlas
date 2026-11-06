// M4 independent security review (docs/security-review.md, "M4 independent review"): regression tests for
// what the first review's canary journal did not populate, and for the rate limit.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { buildWorld, call, tokenFor } from './fixtures-b.js';
import { callTool, HEADERS, newEntity, pasteBack, rpc, withTrailer } from './testing.js';

let srv: TestServer;
beforeAll(async () => {
  srv = await testServer();
  await srv.client.setup();
}, 60_000);
afterAll(() => srv.close());

describe('I2/I3: free text the first canary journal did not fill', () => {
  const NAME = 'Zephyrine Okonkwo';
  const ALIAS = 'Zephy';
  const leaks = (s: string) => /zephy|okonkwo/i.test(s);

  it.each(['pseudonymize', 'strip'] as const)(
    '%s: a name in the question category, a horizon phrase or a relationship never leaves',
    async (profile) => {
      const c = srv.client;
      const ent = await newEntity(c, {
        type: 'person',
        name: NAME,
        aliases: [ALIAS],
        relationship: `${NAME}'s sister-in-law, mail zeph@example.org`,
        summary: 'a friend',
      });
      const { reading } = await c.ok<{ reading: { id: string } }>(
        c.post(
          '/api/readings',
          threeCard({
            question: 'A question',
            question_category: `${ALIAS} love`,
            querent: { type: 'entity', id: ent.id },
          }),
        ),
        201,
      );
      await pasteBack(
        c,
        reading.id,
        withTrailer('An answer.', {
          summary: 's',
          predictions: [
            {
              text: 'p',
              horizon: { kind: 'relative', relative: `until ${NAME} birthday` },
              check_in_after_days: 3,
            },
          ],
        }),
      );
      const { token } = await tokenFor(srv, { redaction_profile: profile });
      const bodies: Record<string, string> = {};
      const grab = async (name: string, args: Record<string, unknown> = {}) => {
        const r = await call(srv, token, name, args);
        expect(r.isError, `${name}: ${r.text}`).toBe(false);
        bodies[name] = r.rpc.raw;
      };
      await grab('search_readings');
      await grab('get_reading', {
        reading_id: reading.id,
        include: ['interpretations', 'followups', 'facts', 'snapshots'],
      });
      await grab('get_entity', { entity_id: ent.id });
      await grab('list_entities');
      await grab('get_context_bundle', { reading_id: reading.id, format: 'both' });
      await grab('list_open_predictions', { until: '2030-01-01T00:00:00Z' });
      await grab('get_statistics');
      expect(Object.keys(bodies)).toHaveLength(7);
      expect(Object.entries(bodies).filter(([, raw]) => leaks(raw))).toEqual([]);
    },
  );
});

describe('I1 (HIGH): cursors do not carry names or times', () => {
  let srv: TestServer;
  let world: Awaited<ReturnType<typeof buildWorld>>;
  beforeAll(async () => {
    srv = await testServer();
    world = await buildWorld(srv);
  }, 60_000);
  afterAll(() => srv.close());

  const decodes = (cursor: string) => {
    for (const enc of ['base64url', 'base64'] as const) {
      const text = Buffer.from(cursor, enc).toString('utf8');
      if (/alexandra|quill|"k"|\d{10}/i.test(text)) return text;
    }
    return undefined;
  };

  it('the entity list cursor holds no real name, and paging by it still walks every visible entity', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
      const r = await call(srv, token, 'list_entities', {
        limit: 1,
        ...(cursor ? { cursor } : {}),
      });
      const j = JSON.parse(r.text) as { items: { id: string }[]; next_cursor: string | null };
      seen.push(...j.items.map((i) => i.id));
      if (j.next_cursor) expect(decodes(j.next_cursor)).toBeUndefined();
      if (!j.next_cursor) break;
      cursor = j.next_cursor;
    }
    // Alexandra and the project; Clara is a client, Zeno is in the trash
    expect(seen.sort()).toEqual([world.alex.id, world.project.id].sort());
    // an edited or foreign cursor is refused, not interpreted
    const bad = await callTool(srv.app, token, 'list_entities', { cursor: `${cursor}x` });
    expect(JSON.parse(bad.text).error).toBe('INVALID_ARGUMENT');
    const old = Buffer.from(
      JSON.stringify({ f: 'x', k: ['alexandra quill', world.alex.id] }),
    ).toString('base64url');
    expect(
      JSON.parse((await callTool(srv.app, token, 'list_entities', { cursor: old })).text).error,
    ).toBe('INVALID_ARGUMENT');
  });

  it('a page whose stored matches are all hidden has no cursor: no count of real names', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    // "alexandra" is stored in Alexandra's own entity, in the project summary and in a story; the client sees
    // none of those words, so it must learn nothing, not even that more than one entity matches.
    for (const limit of [1, 2]) {
      const r = await call(srv, token, 'list_entities', { query: 'alexandra', limit });
      expect(JSON.parse(r.text)).toEqual({ items: [], next_cursor: null });
    }
  });

  it('open predictions: paging by one loses nothing and never returns an empty page with a cursor', async () => {
    for (const days of [1, 2])
      await pasteBack(
        srv.client,
        (
          await srv.client.ok<{ reading: { id: string } }>(
            srv.client.post('/api/readings', threeCard({ question: `Plain ${days}` })),
            201,
          )
        ).reading.id,
        withTrailer('Plain.', {
          summary: 's',
          predictions: [{ text: `plain ${days}`, check_in_after_days: days }],
        }),
      );
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    const until = '2030-01-01T00:00:00Z';
    const all = JSON.parse(
      (await call(srv, token, 'list_open_predictions', { until, limit: 50 })).text,
    ) as {
      items: { prediction: { id: string } }[];
      next_cursor: string | null;
    };
    expect(all.items.length).toBeGreaterThan(1);
    expect(all.next_cursor).toBeNull();
    const walked: string[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 10; i++) {
      const r = JSON.parse(
        (
          await call(srv, token, 'list_open_predictions', {
            until,
            limit: 1,
            ...(cursor ? { cursor } : {}),
          })
        ).text,
      ) as typeof all;
      if (r.next_cursor) expect(r.items).toHaveLength(1);
      walked.push(...r.items.map((x) => x.prediction.id));
      if (!r.next_cursor) break;
      cursor = r.next_cursor;
    }
    expect(walked).toEqual(all.items.map((x) => x.prediction.id));
    // the client reading (Clara) is invisible to this app: her prediction is on no page
    expect(walked).not.toContain(world.pred.rClara);
  });

  it('reading and prediction cursors are sealed too', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    const page = JSON.parse((await call(srv, token, 'search_readings', { limit: 1 })).text) as {
      next_cursor: string | null;
    };
    expect(page.next_cursor).toBeTruthy();
    expect(decodes(page.next_cursor as string)).toBeUndefined();
    expect(Buffer.from(page.next_cursor as string, 'base64url').toString('latin1')).not.toMatch(
      /\d{10,}/,
    );
    const again = await call(srv, token, 'search_readings', { limit: 1, cursor: page.next_cursor });
    expect(JSON.parse(again.text).items).toHaveLength(1);
    const bad = await callTool(srv.app, token, 'search_readings', { cursor: 'MXxhYWE' });
    expect(JSON.parse(bad.text).error).toBe('INVALID_ARGUMENT');
  });
});

describe('I6: "show dates by month" (coarsen_dates) applies to the tools too', () => {
  it('rounds every date a redacted client receives, and leaves a client with profile none alone', async () => {
    const c = srv.client;
    const { reading } = await c.ok<{ reading: { id: string } }>(
      c.post('/api/readings', threeCard({ question: 'Dates?' })),
      201,
    );
    await pasteBack(
      c,
      reading.id,
      withTrailer('Answer.', {
        summary: 's',
        predictions: [
          {
            text: 'p',
            horizon: { kind: 'absolute', from: '2027-02-03', to: '2027-02-20' },
            check_in_after_days: 3,
          },
        ],
      }),
    );
    const settings = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = settings;
    await c.ok(
      c.put('/api/settings', {
        ...doc,
        redaction_options: {
          keep_birth_data: false,
          keep_locations: false,
          coarsen_dates: 'month',
        },
      }),
    );
    try {
      const day = /\d{4}-\d{2}-\d{2}/;
      const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
      const seen = [
        (await call(srv, token, 'search_readings')).rpc.raw,
        (
          await call(srv, token, 'get_reading', {
            reading_id: reading.id,
            include: ['interpretations', 'followups', 'snapshots'],
          })
        ).rpc.raw,
        (await call(srv, token, 'list_open_predictions', { until: '2030-01-01T00:00:00Z' })).rpc
          .raw,
      ];
      for (const raw of seen) expect(raw).not.toMatch(day);
      expect(seen[1]).toContain('"occurred_at\\": \\"2026-10\\"');
      const plain = await tokenFor(srv, { redaction_profile: 'none' });
      expect(
        (await call(srv, plain.token, 'get_reading', { reading_id: reading.id })).rpc.raw,
      ).toMatch(day);
    } finally {
      await c.ok(c.put('/api/settings', doc));
    }
  });
});

describe('I2: the free-form JSON in a personal card overlay', () => {
  it.each(['pseudonymize', 'strip'] as const)(
    '%s: correspondences are redacted, keys included',
    async (profile) => {
      const c = srv.client;
      await newEntity(c, {
        type: 'person',
        name: 'Kestrel Voss',
        aliases: ['Kes'],
        relationship: 'friend',
      });
      await c.ok(
        c.put('/api/overlays/personal/rws-1909', {
          locale: 'en',
          cards: {
            'pentacles-08': {
              correspondences: {
                'Kestrel Voss': 'a card for Kes',
                people: ['Kestrel Voss', { who: 'Kes' }],
              },
            },
          },
          position_meanings: {},
        }),
      );
      const { token } = await tokenFor(srv, { redaction_profile: profile });
      const r = await call(srv, token, 'get_card', { card_ref: 'rws-1909/pentacles-08' });
      expect(r.rpc.raw).not.toMatch(/kestrel|voss|\bkes\b/i);
      expect(r.rpc.raw).toContain('people');
    },
  );
});

describe('I4: a JSON-RPC batch is not a way around the rate limit', () => {
  it('counts every message of a batch', async () => {
    const { token, id } = await tokenFor(srv, { name: 'Batcher' });
    await srv.client.ok(srv.client.patch(`/api/connected-apps/${id}`, { rate_limit_per_min: 5 }));
    const batch = (n: number) =>
      srv.app.request('/mcp', {
        method: 'POST',
        headers: {
          ...HEADERS,
          'mcp-protocol-version': '2025-06-18',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          Array.from({ length: n }, (_, i) => ({
            jsonrpc: '2.0',
            id: i + 1,
            method: 'tools/call',
            params: { name: 'get_policy', arguments: {} },
          })),
        ),
      });
    expect((await batch(3)).status).toBe(200);
    const second = await batch(3); // 3 + 3 > 5
    expect(second.status).toBe(429);
    expect(Number(second.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('still counts a plain call as one', async () => {
    const fresh = await tokenFor(srv, { name: 'Single' });
    await srv.client.ok(
      srv.client.patch(`/api/connected-apps/${fresh.id}`, { rate_limit_per_min: 5 }),
    );
    for (let i = 0; i < 5; i++) expect((await rpc(srv.app, fresh.token, 'ping')).status).toBe(200);
    expect((await rpc(srv.app, fresh.token, 'ping')).status).toBe(429);
  });

  it('refuses a body over 1 MiB even when it arrives without a Content-Length', async () => {
    const { token } = await tokenFor(srv, { name: 'Chunked' });
    const big = JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'ping',
      params: { x: 'a'.repeat(1_200_000) },
    });
    const body = new ReadableStream<Uint8Array>({
      start(ctl) {
        ctl.enqueue(new TextEncoder().encode(big));
        ctl.close();
      },
    });
    const res = await srv.app.request('/mcp', {
      method: 'POST',
      headers: { ...HEADERS, authorization: `Bearer ${token}` },
      body,
      duplex: 'half',
    } as RequestInit);
    expect(res.status).toBe(413);
  });
});

describe('a caller mistake is an INVALID_ARGUMENT, not an INTERNAL error with a stack in the log', () => {
  it.each([
    ['list_entities', { cursor: 'garbage' }],
    ['list_entities', { cursor: 'e30' }],
    ['list_open_predictions', { cursor: 'garbage' }],
    ['get_astro_context', { datetime: '9999-12-31T10:00:00+08:00', tz: 'Asia/Kuala_Lumpur' }],
    ['get_astro_context', { datetime: '0001-01-01T00:00:00+00:00', tz: 'UTC' }],
  ] as const)('%s %j', async (name, args) => {
    const { token } = await tokenFor(srv);
    const r = await callTool(srv.app, token, name, args);
    expect(r.isError).toBe(true);
    expect(JSON.parse(r.text).error).toBe('INVALID_ARGUMENT');
  });
});
