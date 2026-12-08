// sqlite-only: raw SQLite handle (sqliteClient)
// Entity purge, ADR-0024: replacement of the person (placeholder or anonymous), the optional text scrub,
// the dry-run preview, the contract of the routes and atomicity. The byte-level checks (database file,
// WAL, backup) are in privacy.test.ts.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type EntityPurgePreview,
  type EntityPurgeResult,
  type EntityView,
  type ReadingDetail,
  shortId,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { placeholderFor } from './purge.js';
import { sqliteClient } from '../db/sqlite.js';

const NONE = { mentions: false, plain_names: false };
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const person = (name: string, extra: Record<string, unknown> = {}) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name, ...extra }), 201);
const reading = (extra: Record<string, unknown> = {}) =>
  c.ok<ReadingDetail>(c.post('/api/readings', threeCard(extra)), 201);
const get = (id: string) => c.ok<ReadingDetail>(c.get(`/api/readings/${id}`));
const trash = (id: string) => c.ok(c.delete(`/api/entities/${id}`));
const purge = (e: EntityView, replace_with: string, scrub = NONE) =>
  c.post(`/api/entities/${e.id}/purge`, { confirm: shortId(e.id), replace_with, scrub });
const purged = async (e: EntityView, replace_with: string, scrub = NONE) =>
  c.ok<EntityPurgeResult>(purge(e, replace_with, scrub));

async function problem(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get('content-type')).toMatch(/^application\/problem\+json/);
  const body = (await res.json()) as { code: string; errors?: { pointer?: string }[] };
  expect(body.code).toBe(code);
  return body;
}

/** Every value of every table, as text: equal before and after means nothing was written. */
function dump(): string {
  const db = sqliteClient(s.ctx.db);
  const names = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  return names
    .map(({ name }) => `${name}: ${JSON.stringify(db.prepare(`SELECT * FROM "${name}"`).all())}`)
    .join('\n');
}

describe('routes', () => {
  it('need a session, the CSRF token and both choices', async () => {
    const e = await person('Route Rae');
    await trash(e.id);
    const anon = s.newClient();
    for (const path of ['purge', 'purge-preview'])
      await problem(
        await anon.post(`/api/entities/${e.id}/${path}`, {
          confirm: 'x',
          replace_with: 'anonymous',
          scrub: NONE,
        }),
        401,
        'UNAUTHENTICATED',
      );
    // Missing or unknown choices are field errors, never a default.
    const bad = await problem(
      await c.post(`/api/entities/${e.id}/purge`, { confirm: shortId(e.id) }),
      422,
      'VALIDATION_FAILED',
    );
    expect(bad.errors?.map((x) => x.pointer).sort()).toEqual(['/body/replace_with', '/body/scrub']);
    const wrong = await problem(
      await c.post(`/api/entities/${e.id}/purge`, {
        confirm: shortId(e.id),
        replace_with: 'self',
        scrub: { mentions: true, plain_names: false, everything: true },
      }),
      422,
      'VALIDATION_FAILED',
    );
    expect(wrong.errors?.map((x) => x.pointer)).toEqual(
      expect.arrayContaining(['/body/replace_with']),
    );
    await problem(
      await c.post(`/api/entities/${e.id}/purge-preview`, {}),
      422,
      'VALIDATION_FAILED',
    );
    // Nothing above purged it.
    expect(
      (await c.ok<{ entity: EntityView }>(c.get(`/api/entities/${e.id}`))).entity.deleted_at,
    ).not.toBeNull();
    await problem(
      await c.request('POST', `/api/entities/${e.id}/purge`, {
        json: { confirm: shortId(e.id), replace_with: 'anonymous', scrub: NONE },
        noCsrf: true,
      }),
      403,
      'CSRF_FAILED',
    );
    await purged(e, 'anonymous');
  });

  it('refuse a live entity, a wrong confirmation and an unknown id', async () => {
    const e = await person('Live Lena');
    const body = { scrub: NONE };
    await problem(
      await c.post(`/api/entities/${e.id}/purge-preview`, body),
      409,
      'ENTITY_NOT_DELETED',
    );
    await problem(await purge(e, 'anonymous'), 409, 'ENTITY_NOT_DELETED');
    await trash(e.id);
    await problem(
      await c.post(`/api/entities/${e.id}/purge`, {
        confirm: 'nope',
        replace_with: 'anonymous',
        scrub: NONE,
      }),
      422,
      'PURGE_CONFIRMATION_MISMATCH',
    );
    const ghost = '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b';
    await problem(await c.post(`/api/entities/${ghost}/purge-preview`, body), 404, 'NOT_FOUND');
    await purged(e, 'anonymous');
  });
});

describe('the replacement', () => {
  it('derives a placeholder from the id and the install secret, never from the name', async () => {
    const a = await person('Twin Tess');
    const b = await person('Twin Tess', { pseudonym: 'Other Twin' });
    const id = a.id;
    const p = placeholderFor(s.ctx.secret, id);
    expect(p).toMatch(/^[0-9a-f]{8}$/);
    expect(placeholderFor(s.ctx.secret, id)).toBe(p);
    expect(placeholderFor(s.ctx.secret, id.toUpperCase())).toBe(p);
    expect(placeholderFor(Buffer.from('another install'), id)).not.toBe(p);
    expect(placeholderFor(s.ctx.secret, b.id)).not.toBe(p); // same name, other person
    expect(p).not.toBe(placeholderFor(s.ctx.secret, b.id));

    // One person, many readings: the same participant everywhere (patterns survive).
    const r1 = await reading({ querent: { type: 'entity', id } });
    const r2 = await reading({ querent: { type: 'entity', id } });
    await trash(id);
    const preview = await c.ok<EntityPurgePreview>(
      c.post(`/api/entities/${id}/purge-preview`, { scrub: NONE }),
    );
    expect(preview.placeholder).toBe(p);
    const done = await purged(a, 'placeholder');
    expect(done.replaced_with).toBe(p);
    for (const r of [r1, r2])
      expect((await get(r.reading.id)).reading.querent).toEqual({ type: 'anonymous', label: p });
    await trash(b.id);
    await purged(b, 'anonymous');
  });

  it('anonymous is the same label for everyone and links nothing', async () => {
    const a = await person('Anna One');
    const b = await person('Ben Two');
    const ra = await reading({ querent: { type: 'entity', id: a.id } });
    const rb = await reading({ querent: { type: 'entity', id: b.id } });
    await trash(a.id);
    await trash(b.id);
    expect((await purged(a, 'anonymous')).replaced_with).toBe('anonymous');
    expect((await purged(b, 'anonymous')).replaced_with).toBe('anonymous');
    for (const r of [ra, rb])
      expect((await get(r.reading.id)).reading.querent).toEqual({
        type: 'anonymous',
        label: 'anonymous',
      });
    // The querent filter now sees them as anonymous querents.
    const page = await c.ok<{ items: { id: string }[] }>(c.get('/api/readings?querent=anonymous'));
    expect(page.items.map((i) => i.id)).toEqual(
      expect.arrayContaining([ra.reading.id, rb.reading.id]),
    );
  });

  it('replaces a reader with an anonymous reader, never with self, and the reading stays editable', async () => {
    const mentor = await person('Mentor Mei');
    const r = await reading({ reader: { type: 'entity', id: mentor.id } });
    await trash(mentor.id);
    const done = await purged(mentor, 'placeholder');
    expect(done.changed).toMatchObject({ as_reader: 1, as_querent: 0, readings: 1 });
    const after = (await get(r.reading.id)).reading;
    expect(after.reader).toEqual({ type: 'anonymous', label: done.replaced_with });
    expect(after.reader.type).not.toBe('self');
    // PATCH re-validates the stored reader: it must still be accepted.
    const edited = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${r.reading.id}`, {
        expected_revision: 1,
        context_notes: 'edited later',
      }),
    );
    expect(edited.reading.reader).toEqual({ type: 'anonymous', label: done.replaced_with });
  });

  it('survives a mirror export and import', async () => {
    const mentor = await person('Mirror Mo');
    const r = await reading({
      reader: { type: 'entity', id: mentor.id },
      querent: { type: 'entity', id: mentor.id },
    });
    await trash(mentor.id);
    const done = await purged(mentor, 'placeholder');
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mirror-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      await importMirror(t.ctx, dir);
      const row = sqliteClient(t.ctx.db)
        .prepare('SELECT querent, reader, querent_key FROM readings WHERE id = ?')
        .get(r.reading.id) as { querent: string; reader: string; querent_key: string };
      const label = { type: 'anonymous', label: done.replaced_with };
      expect(JSON.parse(row.querent)).toEqual(label);
      expect(JSON.parse(row.reader)).toEqual(label);
      expect(row.querent_key).toBe('anonymous');
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('the scrub', () => {
  it('rewrites @mentions only, or plain names too, and never someone else', async () => {
    const sam = await person('Sam Lee', { aliases: ['Sam', 'Jo'] });
    const other = await person('Sam Wong', { aliases: ['Jo'] }); // shares "Jo", contains "Sam"
    const text = '@Sam Lee and @Sam asked; Sam Wong and @Sam Wong stay; sam lee, also Jo and @Jo.';
    const r = await reading({ question: text, context_notes: 'Note on Sam Lee and @sam.' });
    await trash(sam.id);

    const preview = await c.ok<EntityPurgePreview>(
      c.post(`/api/entities/${sam.id}/purge-preview`, {
        scrub: { mentions: true, plain_names: true },
      }),
    );
    const done = await purged(sam, 'placeholder', { mentions: true, plain_names: true });
    const p = done.replaced_with;
    expect(done.changed).toEqual(preview.changes); // the preview shows exactly what happened
    expect(done.changed).toMatchObject({ readings: 1, skipped_terms: 1 }); // "Jo" is shared
    const after = (await get(r.reading.id)).reading;
    expect(after.question).toBe(
      `@${p} and @${p} asked; Sam Wong and @Sam Wong stay; ${p}, also Jo and @Jo.`,
    );
    expect(after.context_notes).toBe(`Note on ${p} and @${p}.`);
    // Sam Wong keeps being found by name.
    expect(other.name).toBe('Sam Wong');
  });

  it('with mentions only, plain names stay as written', async () => {
    const kim = await person('Kim Park', { aliases: ['Kimmy'] });
    const r = await reading({ question: 'Does @Kimmy know? Kim Park might; kimmy too.' });
    await trash(kim.id);
    const done = await purged(kim, 'anonymous', { mentions: true, plain_names: false });
    expect((await get(r.reading.id)).reading.question).toBe(
      'Does @anonymous know? Kim Park might; kimmy too.',
    );
    expect(done.changed).toMatchObject({ readings: 1, mentioned_in: 1 });
  });

  it('with neither option, text is untouched and only the person is replaced', async () => {
    const nia = await person('Nia Roe');
    const r = await reading({
      querent: { type: 'entity', id: nia.id },
      question: 'Should @Nia Roe move?',
    });
    await trash(nia.id);
    const done = await purged(nia, 'anonymous');
    const after = (await get(r.reading.id)).reading;
    expect(after.question).toBe('Should @Nia Roe move?');
    expect(after.querent).toEqual({ type: 'anonymous', label: 'anonymous' });
    expect(done.changed).toMatchObject({ revisions: 1, interpretations: 0, other_entities: 0 });
  });

  it('matches CJK names as substrings and every spelling the importer links', async () => {
    const da = await person('陈大明', { aliases: ['大明', 'Ｊｏｅ'] });
    const r = await reading({
      question: '我和@陈大明去了，陈大明很好，大明说，@joe ok, ＠Ｊｏｅ。',
    });
    await trash(da.id);
    const done = await purged(da, 'placeholder', { mentions: true, plain_names: true });
    expect((await get(r.reading.id)).reading.question).toBe(
      `我和@${done.replaced_with}去了，${done.replaced_with}很好，${done.replaced_with}说，@${done.replaced_with} ok, @${done.replaced_with}。`,
    );
  });

  it('rewrites revisions, interpretations, predictions, follow-ups and trashed readings', async () => {
    const lou = await person('Lou Vega', { aliases: ['Louie'] });
    const r = await reading({ question: 'Is Louie honest?' });
    await c.ok(
      c.patch(`/api/readings/${r.reading.id}`, {
        expected_revision: 1,
        question: 'Is Louie still honest?',
      }),
    );
    const created = await c.ok<{ interpretation: { id: string } }>(
      c.post(`/api/readings/${r.reading.id}/interpretations`, {
        channel: 'manual',
        body_markdown: 'Louie hides something.',
      }),
      201,
    );
    await c.ok(
      c.post(`/api/interpretations/${created.interpretation.id}/predictions`, {
        text: 'Louie calls on Friday.',
        horizon: { kind: 'relative', relative: 'after Louie returns' },
      }),
      201,
    );
    await c.ok(
      c.post(`/api/readings/${r.reading.id}/followups`, {
        outcome: 'did_not',
        text: 'Louie did not call.',
      }),
      201,
    );
    const gone = await reading({ question: 'Where is Louie?' });
    await c.ok(c.delete(`/api/readings/${gone.reading.id}`));
    await trash(lou.id);
    const done = await purged(lou, 'placeholder', { mentions: false, plain_names: true });
    const p = done.replaced_with;
    expect(done.changed).toMatchObject({
      revisions: 3, // two of the first reading, one of the trashed one
      interpretations: 1,
      predictions: 1,
      followups: 1,
    });
    const revs = await c.ok<{ snapshot: { question: string } }[]>(
      c.get(`/api/readings/${r.reading.id}/revisions`),
    );
    expect(revs.map((v) => v.snapshot.question)).toEqual([
      `Is ${p} honest?`,
      `Is ${p} still honest?`,
    ]);
    const db = sqliteClient(s.ctx.db);
    const text = (sql: string) => (db.prepare(sql).get() as { t: string }).t;
    expect(
      text(
        `SELECT body_markdown AS t FROM interpretations WHERE id = '${created.interpretation.id}'`,
      ),
    ).toBe(`${p} hides something.`);
    expect(text('SELECT text AS t FROM predictions LIMIT 1')).toBe(`${p} calls on Friday.`);
    expect(JSON.parse(text('SELECT horizon AS t FROM predictions LIMIT 1'))).toMatchObject({
      relative: `after ${p} returns`,
    });
    expect(text('SELECT text AS t FROM followups LIMIT 1')).toBe(`${p} did not call.`);
    expect(text(`SELECT question AS t FROM readings WHERE id = '${gone.reading.id}'`)).toBe(
      `Where is ${p}?`,
    );
  });

  it('the preview counts exactly what the purge then changes, and writes nothing', async () => {
    const eve = await person('Eve Falk');
    await reading({ querent: { type: 'entity', id: eve.id }, question: 'Is @Eve Falk kind?' });
    await reading({ reader: { type: 'entity', id: eve.id }, mentions: [eve.id] });
    await reading({ question: 'Unrelated' });
    await trash(eve.id);
    const before = dump();
    const scrub = { mentions: true, plain_names: false };
    const preview = await c.ok<EntityPurgePreview>(
      c.post(`/api/entities/${eve.id}/purge-preview`, { scrub }),
    );
    expect(dump()).toBe(before);
    expect(preview.changes).toMatchObject({
      readings: 2,
      as_querent: 1,
      as_reader: 1,
      mentioned_in: 2, // the second names it as a mention, the first has @Eve Falk in its text
    });
    const done = await purged(eve, 'placeholder', scrub);
    expect(done.changed).toEqual(preview.changes);
    expect(done.purged).toMatchObject({
      stories: preview.removed.stories,
      snapshots: preview.removed.snapshots,
    });
  });
});

describe('atomicity', () => {
  it('a failure midway leaves nothing half-purged', async () => {
    const fay = await person('Fay Nolan', { aliases: ['Fayfay'] });
    const r = await reading({
      querent: { type: 'entity', id: fay.id },
      question: 'Does @Fayfay care?',
    });
    await trash(fay.id);
    const db = sqliteClient(s.ctx.db);
    const before = dump();
    // The tombstone is the last write of the transaction; every earlier write must roll back.
    db.exec(`CREATE TRIGGER boom BEFORE INSERT ON tombstones
      BEGIN SELECT RAISE(ABORT, 'boom'); END`);
    try {
      await problem(
        await purge(fay, 'placeholder', { mentions: true, plain_names: true }),
        500,
        'INTERNAL',
      );
    } finally {
      db.exec('DROP TRIGGER boom');
    }
    expect(dump()).toBe(before);
    const intact = (await get(r.reading.id)).reading;
    expect(intact.querent).toEqual({ type: 'entity', id: fay.id });
    expect(intact.question).toBe('Does @Fayfay care?');
    // The same purge works once the fault is gone.
    const done = await purged(fay, 'placeholder', { mentions: true, plain_names: true });
    expect((await get(r.reading.id)).reading.question).toBe(`Does @${done.replaced_with} care?`);
  });
});
