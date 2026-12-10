// P10 / SPEC §15 "Human presence": an agent's interpretation is pending, creates no prediction or check-in,
// is on no surface, and only the person (cookie session + CSRF) can accept or reject it.
import type { EntityView, ReadingDetail } from '@seshatlas/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { jsonAt } from '../db/fragments.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { rowsOf } from '../test/raw.js';
import { searchFinds, searchRowOf } from '../test/search-tables.js';
import {
  addPending,
  countOf,
  insertInterpretation,
  interpretationRow,
  tokenFor,
} from './fixtures-b.js';
import { callTool, newEntity, parse, pasteBack, rpc, withTrailer } from './testing.js';

const MARK = 'zebraquokka';
let srv: TestServer;
let owner: TestClient;
let sam: EntityView;
let R: string; // the reading the agent answers
let writer: { token: string; id: string };
let feedPath: string;
let baseline: Record<string, string>;

const reading = async (over: Record<string, unknown> = {}) =>
  (await owner.ok<ReadingDetail>(owner.post('/api/readings', threeCard(over)), 201)).reading.id;

const pendingBody = withTrailer(`The ${MARK} pattern shows hesitation.`, {
  summary: `${MARK} summary`,
  predictions: [
    { text: `${MARK} will answer`, check_in_after_days: 2, confidence: 0.6 },
    { text: `${MARK} second`, horizon: { kind: 'absolute', from: '2026-11-05', to: '2026-11-20' } },
  ],
  cards_referenced: ['The Moon', 'The Tower'],
});

/** The owner's own GET surfaces, as text: none may change while only pending or rejected items exist. */
async function ownerSurfaces(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const paths = {
    detail: `/api/readings/${R}`,
    interpretations: `/api/readings/${R}/interpretations`,
    list_marker: `/api/readings?q=${MARK}`,
    list_beacon: '/api/readings?q=beacon',
    search_marker: `/api/search?q=${MARK}`,
    search_beacon: '/api/search?q=beacon',
    stats: '/api/stats',
    card: '/api/cards/tarot:major:18',
    calendar: '/api/calendar?from=2026-10-01&to=2026-11-30',
    entity: `/api/entities/${sam.id}`,
    loops: '/api/open-loops?until=2028-01-01T00:00:00Z',
    tags: '/api/tags',
  };
  for (const [k, p] of Object.entries(paths)) {
    const res = await owner.get(p);
    let text = await res.text();
    // What an app read is on the record (exports): that changes with every bundle, and is not the point here.
    if (k === 'entity') text = JSON.stringify({ ...JSON.parse(text), left_system: undefined });
    out[k] = `${res.status} ${text}`;
  }
  const bundle = await owner.post(`/api/readings/${R}/bundle-preview`, {
    variant: 'continue',
    question: 'And now?',
  });
  out.bundle = ((await bundle.json()) as { markdown: string }).markdown;
  const ics = await srv.newClient().get(feedPath);
  out.ics = `${ics.status} ${(await ics.text()).replace(/DTSTAMP:\S+/g, '')}`;
  return out;
}

/** What an app reads: get_reading with everything, search, bundle, statistics, open predictions. */
async function appSurfaces(token: string): Promise<string[]> {
  const call = async (name: string, args: Record<string, unknown>) =>
    (await callTool(srv.app, token, name, args)).text;
  return [
    await call('get_reading', {
      reading_id: R,
      include: ['interpretations', 'followups', 'facts', 'snapshots'],
    }),
    await call('search_readings', { query: MARK }),
    await call('search_readings', { query: 'beacon' }),
    await call('get_context_bundle', { reading_id: R, variant: 'continue', question: 'And now?' }),
    await call('get_context_bundle', { reading_id: R }),
    await call('get_statistics', {}),
    await call('list_open_predictions', { until: '2028-01-01T00:00:00Z' }),
  ];
}

/** The interpretation text the index holds for a reading (empty while only pending or rejected items exist). */
const ftsInterpretations = async (id: string) =>
  (await searchRowOf(srv.ctx.db, 'readings', id))?.interpretations;
/** How many readings the index finds for `q`. */
const ftsHits = async (q: string) => (await searchFinds(srv.ctx.db, 'readings', q)).length;
/** The pending items of one client (the per-client cap counts these). */
const waitingOf = async (clientId: string) =>
  Number(
    (
      await srv.ctx.db.rawRows<{ n: number | string }>(
        sql`SELECT count(*) AS n FROM interpretations WHERE status = 'pending' AND ${jsonAt(sql`author`, 'client_id')} = ${clientId}`,
      )
    )[0]?.n,
  );

beforeAll(async () => {
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  sam = await newEntity(owner, { type: 'person', name: 'Sam Rowe', aliases: ['Sam'] });
  R = await reading({
    question: 'Will the beacon project ship?',
    querent: { type: 'entity', id: sam.id },
    tags: ['p10'],
  });
  const feed = await owner.ok<{ url: string }>(owner.post('/api/settings/ics-feed'));
  feedPath = new URL(feed.url).pathname + new URL(feed.url).search;
  writer = await tokenFor(srv, {
    scopes: ['readings:read', 'interpretations:write', 'stats:read'],
    name: 'Writer',
  });
  baseline = await ownerSurfaces();
}, 60_000);
afterAll(() => srv.close());

describe('add_interpretation queues a pending item', () => {
  let id: string;
  it('creates channel mcp, status pending, the client as author, and tells the agent so', async () => {
    const r = await addPending(srv, writer.token, R, pendingBody);
    expect(r.isError).toBe(false);
    id = r.id;
    expect(r.reply?.status).toBe('pending');
    expect(r.reply?.message).toMatch(/pending/i);
    expect(r.reply?.message).toMatch(/person must accept/i);
    expect(r.reply?.message).toMatch(/no predictions or check-ins/i);
    const row = await interpretationRow(srv, id);
    expect(row).toMatchObject({
      channel: 'mcp',
      status: 'pending',
      status_changed_at: null,
      reading_id: R,
    });
    expect(JSON.parse(row.author)).toMatchObject({
      type: 'llm',
      provider: 'anthropic',
      model: 'claude-test-1',
      name: 'Test Agent',
      client_id: writer.id,
    });
    expect(row.body_markdown).toBe(`The ${MARK} pattern shows hesitation.`); // the trailer is parsed out
    expect(JSON.parse(row.structured as string)).toMatchObject({
      seshatlas_trailer: 1,
      summary: `${MARK} summary`,
    });
  });

  it('creates no prediction and no check-in', async () => {
    expect(await countOf(srv, 'predictions')).toBe(0);
    const loops = await owner.ok<{ items: unknown[] }>(
      owner.get('/api/open-loops?until=2028-01-01T00:00:00Z'),
    );
    expect(loops.items).toEqual([]);
    const ics = await (await srv.newClient().get(feedPath)).text();
    expect(ics).not.toContain('BEGIN:VEVENT');
  });

  it('flags invented cards at queue time, stores them, and the queue shows them', async () => {
    expect(JSON.parse((await interpretationRow(srv, id)).invented_cards as string)).toEqual([
      'The Tower',
    ]);
    const r = await addPending(srv, writer.token, R, pendingBody);
    expect(r.reply?.invented_cards).toEqual(['The Tower']);
    expect(r.text).toMatch(/not in the draw/);
    const q = await owner.ok<{
      items: { id: string; invented_cards: string[]; warnings: string[] }[];
    }>(owner.get('/api/pending'));
    const mine = q.items.find((i) => i.id === id);
    expect(mine?.invented_cards).toEqual(['The Tower']);
    expect(mine?.warnings).toContain('invented_card');
    // Not a rewrite: the second call is a second pending item; remove it so later counts stay simple.
    await owner.ok(owner.post(`/api/interpretations/${r.id}/reject`, {}));
  });

  it('links the answer to the exact bundle the app read (provenance), only its own', async () => {
    const bundle = await callTool(srv.app, writer.token, 'get_context_bundle', { reading_id: R });
    const hash = /"bundle_hash": "(sha256:[0-9a-f]{64})"/.exec(bundle.text)?.[1] as string;
    const exp = (
      await rowsOf<{ id: string; reading_revision: number }>(
        srv.ctx.db,
        'SELECT id, reading_revision FROM export_records WHERE bundle_hash = ?',
        hash,
      )
    )[0] as { id: string; reading_revision: number };
    const mine = await addPending(srv, writer.token, R, 'With a bundle hash.', {
      bundle_hash: hash,
    });
    expect(await interpretationRow(srv, mine.id)).toMatchObject({
      export_record_id: exp.id,
      reading_revision: exp.reading_revision,
    });
    // Attack: another client names the first client's bundle to borrow its provenance.
    const other = await tokenFor(srv, { scopes: ['interpretations:write'] });
    const theirs = await addPending(srv, other.token, R, 'Borrowed hash.', { bundle_hash: hash });
    expect((await interpretationRow(srv, theirs.id)).export_record_id).toBeNull();
    for (const x of [mine.id, theirs.id])
      await owner.ok(owner.post(`/api/interpretations/${x}/reject`, {}));
  });
});

describe('a pending item is on no surface', () => {
  it('leaves every owner surface exactly as it was', async () => {
    const now = await ownerSurfaces();
    for (const [k, v] of Object.entries(now)) expect(v, k).toBe(baseline[k]);
    for (const [k, v] of Object.entries(now)) expect(v, k).not.toContain(MARK);
  });

  it('is not in the reading, its interpretation list, search, the index or the calendar', async () => {
    const detail = await owner.ok<ReadingDetail>(owner.get(`/api/readings/${R}`));
    expect(detail.interpretations).toEqual([]);
    expect(detail.predictions).toEqual([]);
    expect(await owner.ok(owner.get(`/api/readings/${R}/interpretations`))).toEqual([]);
    expect(
      (await owner.ok<{ items: unknown[] }>(owner.get(`/api/readings?q=${MARK}`))).items,
    ).toEqual([]);
    expect(JSON.stringify(await owner.ok(owner.get(`/api/search?q=${MARK}`)))).not.toContain(R);
    expect(await ftsInterpretations(R)).toBe('');
    expect(await ftsHits(MARK)).toBe(0);
    const list = await owner.ok<{
      items: { id: string; interpretation_count: number; open_prediction_count: number }[];
    }>(owner.get('/api/readings?q=beacon'));
    expect(list.items.find((i) => i.id === R)).toMatchObject({
      interpretation_count: 0,
      open_prediction_count: 0,
    });
  });

  it('is not in the continue bundle, statistics, cards, entity pages or what a connected app reads', async () => {
    for (const text of await appSurfaces(writer.token)) expect(text).not.toContain(MARK);
    const reading = parse<{ interpretations: unknown[]; predictions: unknown[] }>(
      (
        await callTool(srv.app, writer.token, 'get_reading', {
          reading_id: R,
          include: ['interpretations'],
        })
      ).text,
    );
    expect(reading.interpretations).toEqual([]);
    expect(reading.predictions).toEqual([]);
    const stats = await owner.ok<Record<string, unknown>>(owner.get('/api/stats'));
    expect(JSON.stringify(stats)).not.toContain(MARK);
  });

  it('is on the queue, and only there', async () => {
    const q = await owner.ok<{
      items: { body_markdown: string; client: { id: string; name: string } | null }[];
    }>(owner.get('/api/pending'));
    expect(q.items).toHaveLength(1);
    expect(q.items[0]?.body_markdown).toContain(MARK);
    expect(q.items[0]?.client).toMatchObject({ id: writer.id, name: 'Writer' });
  });
});

describe('the trailer is parsed like a paste-back', () => {
  const field = (id: string) => interpretationRow(srv, id);

  it('keeps the text and flags a trailer that is not JSON', async () => {
    const body = 'Honest reading.\n\n```json\n{"seshatlas_trailer": 1, "summary": \n```\n';
    const r = await addPending(srv, writer.token, R, body);
    expect(r.reply?.trailer_error).toMatch(/could not be parsed/);
    expect((await field(r.id)).body_markdown).toBe(body);
    expect((await field(r.id)).structured).toBeNull();
    expect((await field(r.id)).trailer_error).toMatch(/could not be parsed/);
  });

  it('keeps the text and flags a trailer that does not match the schema', async () => {
    const r = await addPending(srv, writer.token, R, withTrailer('Text.', { predictions: 'soon' }));
    expect(r.reply?.trailer_error).toMatch(/does not match the schema/);
    expect((await field(r.id)).structured).toBeNull();
    expect((await field(r.id)).body_markdown).toContain('"predictions"'); // nothing is lost
  });

  it('stores a valid explicit structured argument, and flags an invalid one', async () => {
    const ok = await addPending(srv, writer.token, R, 'Plain text.', {
      structured: { seshatlas_trailer: 1, summary: 'from the argument' },
    });
    expect(JSON.parse((await field(ok.id)).structured as string)).toMatchObject({
      summary: 'from the argument',
    });
    expect((await field(ok.id)).trailer_error).toBeNull();
    const bad = await addPending(srv, writer.token, R, 'Plain text.', {
      structured: { seshatlas_trailer: 2, predictions: [{ nothing: true }] },
    });
    expect(bad.reply?.trailer_error).toMatch(/did not validate/);
    expect((await field(bad.id)).structured).toBeNull();
  });

  it('stores a text without a trailer as such', async () => {
    const r = await addPending(srv, writer.token, R, 'No trailer here.');
    expect(r.reply?.trailer_error).toBeUndefined();
    expect(await field(r.id)).toMatchObject({ structured: null, trailer_error: null });
  });

  it('refuses a body above 100000 characters and any extra field, writing nothing', async () => {
    const before = await countOf(srv, 'interpretations');
    const long = await addPending(srv, writer.token, R, 'x'.repeat(100_001));
    expect(long.isError).toBe(true);
    expect(long.text).toMatch(/validation|too_big|at most 100000/i);
    // Attack: a field the tool does not define, to claim a status, a channel or another client.
    for (const extra of [
      { status: 'accepted' },
      { channel: 'paste' },
      { author: { provider: 'anthropic', model: 'm', client_id: 'someone-else' } },
      { client_id: 'someone-else' },
    ]) {
      const r = await addPending(srv, writer.token, R, 'sneaky', extra);
      expect(r.isError, JSON.stringify(extra)).toBe(true);
    }
    expect(await addPending(srv, writer.token, R, '')).toMatchObject({ isError: true });
    expect(await countOf(srv, 'interpretations')).toBe(before);
    const edge = await addPending(srv, writer.token, R, 'y'.repeat(100_000));
    expect(edge.isError).toBe(false);
    await owner.ok(owner.post(`/api/interpretations/${edge.id}/reject`, {}));
  });

  it('refuses unknown, trashed and malformed readings, writing nothing', async () => {
    const before = await countOf(srv, 'interpretations');
    const gone = await reading({ question: 'about to be trashed' });
    await owner.ok(owner.delete(`/api/readings/${gone}`));
    for (const id of [gone, '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e']) {
      const r = await addPending(srv, writer.token, id, 'text');
      expect(JSON.parse(r.text)).toMatchObject({ error: 'NOT_FOUND' });
    }
    expect((await addPending(srv, writer.token, 'not-an-id', 'text')).isError).toBe(true);
    expect(await countOf(srv, 'interpretations')).toBe(before);
  });
});

describe('a reading that names a client entity', () => {
  it('cannot be written to by an app that may not see clients', async () => {
    const clara = await newEntity(owner, {
      type: 'person',
      name: 'Clara Client',
      aliases: ['Clara'],
      is_client: true,
    });
    const rc = await reading({ question: 'About a client', mentions: [clara.id] });
    const before = await countOf(srv, 'interpretations');
    const r = await addPending(srv, writer.token, rc, 'text');
    expect(JSON.parse(r.text)).toMatchObject({ error: 'NOT_FOUND' });
    expect(await countOf(srv, 'interpretations')).toBe(before);
  });
});

describe('rejecting', () => {
  let id: string;
  it('keeps the row, sets the time, and leaves every surface as before', async () => {
    const before = await ownerSurfaces();
    id = (await addPending(srv, writer.token, R, pendingBody)).id;
    const res = await owner.ok<{ id: string; status: string; status_changed_at: string }>(
      owner.post(`/api/interpretations/${id}/reject`, {}),
    );
    expect(res).toMatchObject({ id, status: 'rejected' });
    expect(await interpretationRow(srv, id)).toMatchObject({
      status: 'rejected',
      status_changed_at: res.status_changed_at,
    });
    const now = await ownerSurfaces();
    for (const [k, v] of Object.entries(now)) {
      expect(v, k).toBe(before[k]);
      expect(v, k).not.toContain(MARK);
    }
    for (const text of await appSurfaces(writer.token)) expect(text).not.toContain(MARK);
    expect(await ftsInterpretations(R)).toBe('');
    expect(await countOf(srv, 'predictions')).toBe(0);
    const q = await owner.ok<{ items: { id: string }[] }>(owner.get('/api/pending'));
    expect(q.items.map((i) => i.id)).not.toContain(id);
  });

  it('cannot be undone by accepting, or repeated', async () => {
    for (const verb of ['accept', 'reject']) {
      const res = await owner.post(`/api/interpretations/${id}/${verb}`, {});
      expect(res.status, verb).toBe(409);
      expect(((await res.json()) as { code: string }).code).toBe('INTERPRETATION_NOT_PENDING');
    }
    expect((await interpretationRow(srv, id)).status).toBe('rejected');
    expect(await countOf(srv, 'predictions')).toBe(0);
  });

  it('is invisible in the mirror-independent places too: entity page, ICS feed, card page', async () => {
    const entity = await owner.ok<{ readings: unknown }>(owner.get(`/api/entities/${sam.id}`));
    expect(JSON.stringify(entity)).not.toContain(MARK);
    expect(await (await srv.newClient().get(feedPath)).text()).not.toContain('BEGIN:VEVENT');
    expect(JSON.stringify(await owner.ok(owner.get('/api/cards/tarot:major:18')))).not.toContain(
      MARK,
    );
  });
});

describe("the person's other routes only touch accepted items", () => {
  it('rating, editing, trashing or adding predictions to a pending or rejected item is a 404', async () => {
    const target = await reading({ question: 'Routes on pending' });
    const pending = (await addPending(srv, writer.token, target, 'Pending text.')).id;
    const rejected = (await addPending(srv, writer.token, target, 'Rejected text.')).id;
    await owner.ok(owner.post(`/api/interpretations/${rejected}/reject`, {}));
    for (const id of [pending, rejected])
      for (const [method, path, json] of [
        ['PATCH', `/api/interpretations/${id}`, { rating: 5 }],
        ['DELETE', `/api/interpretations/${id}`, undefined],
        ['POST', `/api/interpretations/${id}/restore`, {}],
        [
          'POST',
          `/api/interpretations/${id}/predictions`,
          { text: 'sneak', horizon: { kind: 'open' } },
        ],
      ] as const) {
        const res = await owner.request(method, path, json === undefined ? {} : { json });
        expect(res.status, `${method} ${path}`).toBe(404);
      }
    expect(await interpretationRow(srv, pending)).toMatchObject({ status: 'pending' });
    expect(await countOf(srv, 'predictions WHERE reading_id = ?', target)).toBe(0);
  });
});

describe('accepting', () => {
  it('creates the predictions paste-back would, a check-in, search and the app view', async () => {
    const accepted = await reading({ question: 'Accept path: lighthouse again' });
    const twin = await reading({ question: 'Accept path: lighthouse again' });
    const id = (await addPending(srv, writer.token, accepted, pendingBody)).id;
    expect(await countOf(srv, 'predictions')).toBe(0);
    const res = await owner.ok<{
      interpretation: { id: string; body_markdown: string };
      predictions: {
        id: string;
        text: string;
        horizon: unknown;
        confidence: number | null;
        check_in_at: string | null;
        status: string;
      }[];
    }>(owner.post(`/api/interpretations/${id}/accept`, {}));
    const reference = await pasteBack(owner, twin, pendingBody);
    const shape = (ps: typeof res.predictions) =>
      ps.map(({ text, horizon, confidence, check_in_at, status }) => ({
        text,
        horizon,
        confidence,
        check_in_at,
        status,
      }));
    const viaPaste = await owner.ok<ReadingDetail>(owner.get(`/api/readings/${twin}`));
    expect(res.predictions).toHaveLength(2);
    expect(shape(res.predictions)).toEqual(shape(viaPaste.predictions as never));
    expect(reference.predictions).toHaveLength(2);
    expect(await interpretationRow(srv, id)).toMatchObject({ status: 'accepted' });
    expect((await interpretationRow(srv, id)).status_changed_at).not.toBeNull();
    // The check-in is an open loop, and the ICS feed has events now.
    const loops = await owner.ok<{ items: { prediction: { id: string } }[] }>(
      owner.get('/api/open-loops?until=2028-01-01T00:00:00Z'),
    );
    for (const p of res.predictions)
      expect(loops.items.map((i) => i.prediction.id)).toContain(p.id);
    expect(await (await srv.newClient().get(feedPath)).text()).toContain('BEGIN:VEVENT');
    // Searchable now.
    const list = await owner.ok<{ items: { id: string; interpretation_count: number }[] }>(
      owner.get(`/api/readings?q=${MARK}`),
    );
    expect(list.items.find((i) => i.id === accepted)).toMatchObject({ interpretation_count: 1 });
    expect(JSON.stringify(await owner.ok(owner.get(`/api/search?q=${MARK}`)))).toContain(accepted);
    expect(await ftsInterpretations(accepted)).toContain(MARK);
    // The app now reads it (as an accepted item of channel mcp).
    const got = parse<{
      interpretations: { id: string; channel: string; body_markdown: string }[];
      predictions: unknown[];
    }>(
      (
        await callTool(srv.app, writer.token, 'get_reading', {
          reading_id: accepted,
          include: ['interpretations'],
        })
      ).text,
    );
    expect(got.interpretations).toHaveLength(1);
    expect(got.interpretations[0]).toMatchObject({ id, channel: 'mcp' });
    expect(got.predictions).toHaveLength(2);
    const found = parse<{ items: { id: string }[] }>(
      (await callTool(srv.app, writer.token, 'search_readings', { query: MARK })).text,
    );
    expect(found.items.map((i) => i.id)).toContain(accepted);
    // Accepting twice is a conflict and creates nothing more.
    const again = await owner.post(`/api/interpretations/${id}/accept`, {});
    expect(again.status).toBe(409);
    expect(((await again.json()) as { code: string }).code).toBe('INTERPRETATION_NOT_PENDING');
    expect(await countOf(srv, 'predictions WHERE interpretation_id = ?', id)).toBe(2);
  });

  it('with an edited body: the edited text is stored, the original trailer stands unless the edit has its own', async () => {
    const r1 = await reading({ question: 'Edit path one' });
    const a = (
      await addPending(
        srv,
        writer.token,
        r1,
        withTrailer('Original wording opalfoxglove.', {
          predictions: [{ text: 'original prediction' }],
        }),
      )
    ).id;
    const accepted = await owner.ok<{
      interpretation: { body_markdown: string };
      predictions: { text: string }[];
    }>(
      owner.post(`/api/interpretations/${a}/accept`, {
        body_markdown: 'Edited wording hazelmarten.',
      }),
    );
    expect(accepted.interpretation.body_markdown).toBe('Edited wording hazelmarten.');
    expect(accepted.predictions.map((p) => p.text)).toEqual(['original prediction']);
    expect((await interpretationRow(srv, a)).body_markdown).toBe('Edited wording hazelmarten.');
    expect(await ftsHits('hazelmarten')).toBe(1);
    expect(await ftsHits('opalfoxglove')).toBe(0);

    const r2 = await reading({ question: 'Edit path two' });
    const b = (
      await addPending(
        srv,
        writer.token,
        r2,
        withTrailer('Draft.', { predictions: [{ text: 'draft prediction' }] }),
      )
    ).id;
    const own = await owner.ok<{ predictions: { text: string }[] }>(
      owner.post(`/api/interpretations/${b}/accept`, {
        body_markdown: withTrailer('Final wording.', {
          predictions: [{ text: 'final prediction' }],
        }),
      }),
    );
    expect(own.predictions.map((p) => p.text)).toEqual(['final prediction']);
    expect((await interpretationRow(srv, b)).body_markdown).toBe('Final wording.');
  });

  it('indexes the accepted item only: a waiting item of the same reading stays out when the other is accepted', async () => {
    const r = await reading({ question: 'Sibling path' });
    const waiting = (await addPending(srv, writer.token, r, 'Waiting: pinewarbler.')).id;
    const taken = (await addPending(srv, writer.token, r, 'Taken: coppersparrow.')).id;
    await owner.ok(owner.post(`/api/interpretations/${taken}/accept`, {}));
    expect(await ftsInterpretations(r)).toContain('coppersparrow');
    expect(await ftsInterpretations(r)).not.toContain('pinewarbler');
    expect(await ftsHits('coppersparrow')).toBe(1);
    expect(await ftsHits('pinewarbler')).toBe(0);
    const found = await owner.ok<{ items: unknown[] }>(owner.get('/api/readings?q=pinewarbler'));
    expect(found.items).toEqual([]);
    expect(await interpretationRow(srv, waiting)).toMatchObject({ status: 'pending' });
  });
});

describe('an app cannot move its own item', () => {
  let id: string;
  let token: string;
  beforeAll(async () => {
    token = writer.token;
    id = (
      await addPending(srv, token, await reading({ question: 'Cannot self-accept' }), 'Waiting.')
    ).id;
  });

  it('has no tool that changes a status: accept_interpretation does not exist', async () => {
    const tools = await rpc(srv.app, token, 'tools/list');
    const list = (tools.message?.result?.tools ?? []) as { name: string }[];
    const names = list.map((t) => t.name);
    expect(names).toContain('add_interpretation');
    expect(
      names.filter((n) =>
        /accept|reject|approve|status|delete|trash|edit|update|rate|restore/i.test(n),
      ),
    ).toEqual([]);
    for (const name of [
      'accept_interpretation',
      'reject_interpretation',
      'update_interpretation',
      'delete_interpretation',
    ]) {
      const r = await callTool(srv.app, token, name, { interpretation_id: id });
      expect(r.isError || r.rpc.message?.error !== undefined, name).toBe(true);
      expect(r.text + (r.rpc.message?.error?.message ?? ''), name).toMatch(
        /not found|unknown|invalid/i,
      );
    }
    expect((await interpretationRow(srv, id)).status).toBe('pending');
  });

  it('is refused at the accept, reject and queue routes with a bearer token (401)', async () => {
    const anon = srv.newClient();
    for (const [method, path] of [
      ['POST', `/api/interpretations/${id}/accept`],
      ['POST', `/api/interpretations/${id}/reject`],
      ['GET', '/api/pending'],
      ['GET', '/api/pending/count'],
      ['GET', '/api/audit-events'],
    ] as const) {
      const res = await anon.request(method, path, {
        headers: { authorization: `Bearer ${token}` },
        ...(method === 'POST' ? { json: {} } : {}),
        noCsrf: true,
      });
      expect(res.status, `${method} ${path}`).toBe(401);
    }
    // Even a token granted every scope, and even when it is sent with a stolen CSRF-looking header.
    const all = await tokenFor(srv);
    const res = await anon.request('POST', `/api/interpretations/${id}/accept`, {
      headers: { authorization: `Bearer ${all.token}`, 'x-csrf-token': 'x' },
      json: {},
      noCsrf: true,
    });
    expect(res.status).toBe(401);
    expect((await interpretationRow(srv, id)).status).toBe('pending');
    expect(await countOf(srv, 'predictions')).toBeGreaterThanOrEqual(0);
  });

  it('is refused for a cookie request without the CSRF header or from another site (403 CSRF_FAILED)', async () => {
    const attempts: Record<string, Record<string, string>> = {
      'no csrf header': {},
      'foreign origin': { origin: 'https://evil.example' },
      'cross-site fetch': { 'sec-fetch-site': 'cross-site' },
    };
    for (const verb of ['accept', 'reject'])
      for (const [label, headers] of Object.entries(attempts)) {
        const res = await owner.request('POST', `/api/interpretations/${id}/${verb}`, {
          json: {},
          headers,
          ...(label === 'no csrf header' ? { noCsrf: true } : {}),
        });
        expect(res.status, `${verb} ${label}`).toBe(403);
        expect(((await res.json()) as { code: string }).code, `${verb} ${label}`).toBe(
          'CSRF_FAILED',
        );
      }
    expect((await interpretationRow(srv, id)).status).toBe('pending');
  });

  it('does not let one app touch the queue of another, and a pending item has no id an app can read', async () => {
    // The id only appears in the reply to the app that wrote it; no read tool lists pending items.
    const other = await tokenFor(srv);
    for (const text of await appSurfaces(other.token)) expect(text).not.toContain(id);
  });
});

describe('the per-client cap', () => {
  it('allows 100 waiting items per client; the 101st call is UNAVAILABLE; others and the person are unaffected', async () => {
    const target = await reading({ question: 'Cap target' });
    const capped = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'Chatty' });
    const bystander = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'Quiet' });
    // 99 pending + rejected + accepted ones: only the pending count.
    for (let i = 0; i < 99; i++)
      await insertInterpretation(srv, { reading_id: target, client_id: capped.id });
    for (const status of ['rejected', 'accepted'] as const)
      for (let i = 0; i < 5; i++)
        await insertInterpretation(srv, { reading_id: target, client_id: capped.id, status });
    const hundredth = await addPending(srv, capped.token, target, 'The 100th.');
    expect(hundredth.isError).toBe(false);
    const over = await addPending(srv, capped.token, target, 'The 101st.');
    expect(over.isError).toBe(true);
    expect(JSON.parse(over.text)).toMatchObject({ error: 'UNAVAILABLE' });
    expect(JSON.parse(over.text).message).toMatch(/waiting for review/);
    expect(await waitingOf(capped.id)).toBe(100);
    expect((await addPending(srv, bystander.token, target, 'Still fine.')).isError).toBe(false);
    // Reviewing one frees a slot.
    await owner.ok(owner.post(`/api/interpretations/${hundredth.id}/reject`, {}));
    expect((await addPending(srv, capped.token, target, 'Room again.')).isError).toBe(false);
    // The person can always reject in bulk: the queue is paged, count shows all.
    const count = await owner.ok<{ count: number }>(owner.get('/api/pending/count'));
    expect(count.count).toBeGreaterThanOrEqual(100);
  });
});
