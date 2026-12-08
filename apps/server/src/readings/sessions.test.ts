// M9 sessions (contract D9): `kind: session` with `session` fields, a client as the querent, and a session that
// is a reading in every other respect (revisions, trash, list filter, search).
import {
  type EntityView,
  newId,
  Problem,
  type ReadingDetail,
  type SearchResult,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readings } from '../db/schema.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

type Page = { items: { id: string; kind: string }[] };
let s: TestServer;
let c: TestClient;
let client: EntityView;
let friend: EntityView;

const SESSION = {
  duration_min: 60,
  mode: 'in_person',
  fee: 98765.43,
  currency: 'MYR',
  booking_ref: 'BOOKREFCANARY',
  client_visible_summary: 'SUMMARYCANARY',
};
const draft = (over: Record<string, unknown> = {}) =>
  threeCard({
    kind: 'session',
    querent: { type: 'entity', id: client.id },
    session: SESSION,
    ...over,
  });
const create = (over: Record<string, unknown> = {}) =>
  c.ok<ReadingDetail>(c.post('/api/readings', draft(over)), 201);
async function problem(res: Response, status = 422) {
  expect(res.status).toBe(status);
  return Problem.parse(await res.json());
}

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  client = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Clara Client', is_client: true }),
    201,
  );
  friend = await c.ok<EntityView>(c.post('/api/entities', { type: 'person', name: 'Fay' }), 201);
}, 60_000);
afterAll(() => s.close());

describe('writing a session', () => {
  it('stores the session fields and returns them to the owner', async () => {
    const r = await create();
    expect(r.reading.kind).toBe('session');
    expect(r.reading.session).toEqual(SESSION);
    const again = await c.ok<ReadingDetail>(c.get(`/api/readings/${r.reading.id}`));
    expect(again.reading.session).toEqual(SESSION);
    // Fee, booking reference and summary are optional; the mode is not.
    const bare = await create({ session: { mode: 'online' } });
    expect(bare.reading.session).toEqual({
      duration_min: null,
      mode: 'online',
      fee: null,
      currency: null,
      booking_ref: null,
      client_visible_summary: null,
    });
  });

  it('refuses a querent that is not a client (SESSION_CLIENT_REQUIRED)', async () => {
    for (const querent of [{ type: 'self' }, { type: 'entity', id: friend.id }]) {
      const p = await problem(await c.post('/api/readings', draft({ querent })));
      expect(p.code).toBe('SESSION_CLIENT_REQUIRED');
      expect(p.errors?.[0]?.pointer).toBe('/body/querent');
    }
    // An unknown entity is still a bad reference, not a missing client.
    const unknown = await problem(
      await c.post('/api/readings', draft({ querent: { type: 'entity', id: newId() } })),
    );
    expect(unknown.code).toBe('REFERENCE_INVALID');
  });

  it('keeps the schema rules: fields required for a session, refused for anything else', async () => {
    const codes = async (body: unknown) =>
      (await problem(await c.post('/api/readings', body))).errors?.map((e) => e.code);
    expect(await codes(draft({ session: null }))).toContain('SESSION_FIELDS_REQUIRED');
    expect(await codes(threeCard({ session: SESSION }))).toContain('SESSION_ONLY');
    expect(await codes(draft({ session: { ...SESSION, fee: 1.005 } }))).toContain('FEE_PRECISION');
  });

  it('writes no session for another kind', async () => {
    const r = await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201);
    expect(r.reading.session).toBeNull();
  });
});

describe('a session is a reading in every other respect', () => {
  it('keeps `session` through a patch of something else, and revisions follow the core only', async () => {
    const r = await create();
    const id = r.reading.id;
    const tagged = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${id}`, { expected_revision: 1, tags: ['kept'] }),
    );
    expect(tagged.reading.session).toEqual(SESSION);
    expect(tagged.reading.revision).toBe(1);
    // A session field is not a core field: no new revision (the interpretations stay current).
    const fee = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${id}`, {
        expected_revision: 1,
        session: { ...SESSION, fee: 120, booking_ref: null },
      }),
    );
    expect(fee.reading.session).toMatchObject({ fee: 120, booking_ref: null, mode: 'in_person' });
    expect(fee.reading.revision).toBe(1);
    // A core edit writes the revision and the session survives it.
    const core = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${id}`, { expected_revision: 1, question: 'A new question?' }),
    );
    expect(core.reading.revision).toBe(2);
    expect(core.reading.session).toMatchObject({ fee: 120 });
    const revs = await c.ok<{ revision: number }[]>(c.get(`/api/readings/${id}/revisions`));
    expect(revs.map((x) => x.revision)).toEqual([1, 2]);
  });

  it('checks the client again only when the kind or the querent changes', async () => {
    const id = (await create()).reading.id;
    const p = await problem(
      await c.patch(`/api/readings/${id}`, { expected_revision: 1, querent: { type: 'self' } }),
    );
    expect(p.code).toBe('SESSION_CLIENT_REQUIRED');
    // An ordinary reading becomes a session only with fields and a client.
    const plain = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201)).reading.id;
    const bad = await problem(
      await c.patch(`/api/readings/${plain}`, { expected_revision: 1, kind: 'session' }),
    );
    expect(bad.errors?.map((e) => e.code)).toContain('SESSION_FIELDS_REQUIRED');
    const noClient = await problem(
      await c.patch(`/api/readings/${plain}`, {
        expected_revision: 1,
        kind: 'session',
        session: SESSION,
      }),
    );
    expect(noClient.code).toBe('SESSION_CLIENT_REQUIRED');
    const ok = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${plain}`, {
        expected_revision: 1,
        kind: 'session',
        session: SESSION,
        querent: { type: 'entity', id: client.id },
      }),
    );
    expect(ok.reading.kind).toBe('session');
    // A purge leaves an anonymous querent behind: such a session stays editable.
    await s.ctx.db.exec(
      s.ctx.db
        .update(readings)
        .set({ querent: { type: 'anonymous', label: 'anonymous' }, querent_key: 'anonymous' })
        .where(eq(readings.id, id)),
    );
    const edited = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${id}`, { expected_revision: 1, tags: ['still-editable'] }),
    );
    expect(edited.reading.tags).toEqual(['still-editable']);
    expect(edited.reading.session).toEqual(SESSION);
  });

  it('lists, filters, trashes and restores; search never reads the session fields', async () => {
    const r = await create({ question: 'Zorblax session question?' });
    const id = r.reading.id;
    const list = await c.ok<Page>(c.get('/api/readings?kind=session'));
    expect(list.items.some((x) => x.id === id)).toBe(true);
    expect(list.items.every((x) => x.kind === 'session')).toBe(true);
    // The list rows never carry the session fields.
    expect(JSON.stringify(list)).not.toMatch(/BOOKREFCANARY|SUMMARYCANARY|98765/);
    const hits = (q: string) =>
      c.ok<SearchResult>(c.get(`/api/search?q=${q}`)).then((x) => JSON.stringify(x.readings));
    expect(await hits('Zorblax')).toContain(id);
    for (const canary of ['BOOKREFCANARY', 'SUMMARYCANARY'])
      expect(await hits(canary)).not.toContain(id);
    await c.ok(c.delete(`/api/readings/${id}`));
    const after = await c.ok<Page>(c.get('/api/readings?kind=session'));
    expect(after.items.some((x) => x.id === id)).toBe(false);
    await c.ok(c.post(`/api/readings/${id}/restore`));
    const back = await c.ok<ReadingDetail>(c.get(`/api/readings/${id}`));
    expect(back.reading.session).toEqual(SESSION);
  });
});
