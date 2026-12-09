// M11.0 check-then-write races in entities/ (c3 H-H4a-*, review B F1 to F8, review E E-5). Before M11 every handler here ran its
// reads and its writes in one synchronous stretch. Now each statement is an await, so a request can run between a check and the
// write that depends on it. These tests start the competing requests in one tick (`Promise.all`), or, for a window that needs a real
// await, run a request just before the transaction of the first one (`before`), and assert the state, not only the statuses.
import { createHash } from 'node:crypto';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  CaseSettings,
  type EntityDetail,
  type EntityPurgePreview,
  type EntityPurgeResult,
  type EntityStoryView,
  type EntityView,
  newId,
  RECTIFY_ENGINE_VERSION,
  type ReadingDetail,
  shortId,
} from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attachmentPath } from '../attachments/files.js';
import { probeTx } from '../db/fixtures-tx.js';
import {
  attachments,
  auditEvents,
  entities,
  entityLinks,
  entityStories,
  readings,
  rectificationCases,
  tombstones,
} from '../db/schema.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

const NONE = { mentions: false, plain_names: false };
const ALL = { mentions: true, plain_names: true };
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup('Ada');
}, 60_000);
afterAll(() => s.close());

const db = () => s.ctx.db;
const person = (name: string, extra: Record<string, unknown> = {}) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name, ...extra }), 201);
const trash = (id: string) => c.ok(c.delete(`/api/entities/${id}`));
const purge = (id: string, scrub = NONE) =>
  c.post(`/api/entities/${id}/purge`, { confirm: shortId(id), replace_with: 'placeholder', scrub });
const restore = (id: string) => c.post(`/api/entities/${id}/restore`, {});

/** Status and problem code of an answer: `200`, `404 NOT_FOUND`, `409 ENTITY_NOT_DELETED`. */
async function answer(res: Response): Promise<string> {
  if (res.ok) return String(res.status);
  return `${res.status} ${((await res.json()) as { code: string }).code}`;
}

const entityOf = async (id: string) =>
  await db().row(
    db()
      .select({ id: entities.id, user_id: entities.user_id, deleted_at: entities.deleted_at })
      .from(entities)
      .where(eq(entities.id, id)),
  );
const countOf = async (rows: Promise<unknown[]>) => (await rows).length;
const tombstonesOf = (id: string) =>
  countOf(
    db().rows(
      db()
        .select({ id: tombstones.id })
        .from(tombstones)
        .where(and(eq(tombstones.record_type, 'entity'), eq(tombstones.record_id, id))),
    ),
  );
const auditsOf = (action: string, id: string) =>
  countOf(
    db().rows(
      db()
        .select({ id: auditEvents.id })
        .from(auditEvents)
        .where(and(eq(auditEvents.action, action), eq(auditEvents.target_id, id))),
    ),
  );
const readingOf = async (id: string) =>
  await db().row(
    db()
      .select({ querent: readings.querent, question: readings.question })
      .from(readings)
      .where(eq(readings.id, id)),
  );

/**
 * Runs `during` to completion just before the first transaction that `go` opens, so a write lands exactly where the old code
 * had already read its checks and its plan. It asserts that it fired: without that the test proves nothing.
 */
async function before<T>(during: () => Promise<unknown>, go: () => Promise<T>): Promise<T> {
  const original = db().tx.bind(db());
  let fired = false;
  const holder = db() as unknown as { tx: unknown };
  holder.tx = async (fn: never, opts?: never) => {
    holder.tx = original;
    fired = true;
    await during();
    return await original(fn, opts);
  };
  try {
    const out = await go();
    expect(fired).toBe(true);
    return out;
  } finally {
    holder.tx = original;
  }
}

/** A trashed and purged person, as the `during` of `before`. */
const gone = (id: string) => async () => {
  await trash(id);
  await c.ok(purge(id));
};

describe('entity purge (H-H4a-01, H-H5-09)', () => {
  for (const purgeFirst of [true, false])
    it(`a purge and a restore of one trashed person, started together (${purgeFirst ? 'purge' : 'restore'} first), end as one serial order`, async () => {
      const e = await person(`Race Rae ${purgeFirst ? 'P' : 'R'}`);
      const made = await c.ok<ReadingDetail>(
        c.post(
          '/api/readings',
          threeCard({ querent: { type: 'entity', id: e.id }, question: `Does @${e.name} care?` }),
        ),
        201,
      );
      await trash(e.id);
      const was = await readingOf(made.reading.id);
      const [x, y] = purgeFirst
        ? await Promise.all([purge(e.id, ALL), restore(e.id)])
        : (await Promise.all([restore(e.id), purge(e.id, ALL)])).reverse();
      const state = {
        purge: await answer(x as Response),
        restore: await answer(y as Response),
        gone: (await entityOf(e.id)) === undefined,
        tombstones: await tombstonesOf(e.id),
        audits: await auditsOf('entity.purge', e.id),
      };
      expect([
        { purge: '200', restore: '404 NOT_FOUND', gone: true, tombstones: 1, audits: 1 },
        { purge: '409 ENTITY_NOT_DELETED', restore: '200', gone: false, tombstones: 0, audits: 0 },
      ]).toContainEqual(state);
      // A refused purge changed nothing; a purge replaced the querent (and only a purge).
      const now = await readingOf(made.reading.id);
      if (state.gone) expect(now?.querent.type).toBe('anonymous');
      else expect(now).toEqual(was);
    });

  it('a double click on purge answers 200 then 404 and writes one tombstone and one audit row', async () => {
    const e = await person('Double Dee');
    await trash(e.id);
    const both = await Promise.all([purge(e.id), purge(e.id)]);
    expect((await Promise.all(both.map(answer))).sort()).toEqual(['200', '404 NOT_FOUND']);
    expect(await entityOf(e.id)).toBeUndefined();
    expect(await tombstonesOf(e.id)).toBe(1);
    expect(await auditsOf('entity.purge', e.id)).toBe(1);
  });

  it('a photo that lands after the purge was read is removed with its file', async () => {
    const e = await person('Photo Pia');
    await trash(e.id);
    const owner = (await entityOf(e.id))?.user_id ?? '';
    const bytes = Buffer.from(`bytes only the purge photo test writes ${e.id}`);
    const sha = createHash('sha256').update(bytes).digest('hex');
    const file = attachmentPath(s.ctx, sha, 'webp');
    const res = await before(
      async () => {
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, bytes);
        await db().exec(
          db().insert(attachments).values({
            id: newId(),
            user_id: owner,
            owner_type: 'entity',
            owner_id: e.id,
            kind: 'photo',
            mime: 'image/webp',
            bytes: bytes.length,
            sha256: sha,
            ext: 'webp',
            width: null,
            height: null,
            caption: null,
            exif_stripped: true,
            created_at: '2026-10-31T18:00:00+08:00',
            deleted_at: null,
          }),
        );
      },
      () => purge(e.id),
    );
    expect(await answer(res)).toBe('200');
    expect(
      await db().rows(
        db().select({ id: attachments.id }).from(attachments).where(eq(attachments.sha256, sha)),
      ),
    ).toEqual([]);
    await expect(access(file)).rejects.toThrow();
  });

  it('a case linked to the person after the purge was read is scrubbed with the rest', async () => {
    const e = await person('Hook Hana');
    await trash(e.id);
    const owner = (await entityOf(e.id))?.user_id ?? '';
    const id = newId();
    const res = await before(
      async () => {
        await db().exec(
          db()
            .insert(rectificationCases)
            .values({
              id,
              user_id: owner,
              entity_id: e.id,
              title: 'A case',
              answers: {},
              settings: CaseSettings.parse({}),
              engine_version: RECTIFY_ENGINE_VERSION,
              packs: { rectification: null },
              selection: null,
              notes: 'Notes about @Hook Hana and Hook Hana.',
              status: 'open',
              summary: null,
              input_hash: null,
              revision: 0,
              created_at: '2026-10-31T18:00:00+08:00',
              updated_at: '2026-10-31T18:00:00+08:00',
              updated_ms: 1,
              deleted_at: null,
            }),
        );
      },
      () => purge(e.id, ALL),
    );
    expect(await answer(res)).toBe('200');
    const kept = await db().row(
      db().select().from(rectificationCases).where(eq(rectificationCases.id, id)),
    );
    expect(kept?.entity_id).toBeNull();
    expect(kept?.notes).not.toContain('Hook Hana');
  });

  it('an edit of a linked case that lands after the purge was read is kept (scrubbed), not overwritten from the old read', async () => {
    const e = await person('Edit Eda');
    const owner = (await entityOf(e.id))?.user_id ?? '';
    const id = newId();
    const stamp = '2026-10-31T18:00:00+08:00';
    await db().exec(
      db()
        .insert(rectificationCases)
        .values({
          id,
          user_id: owner,
          entity_id: e.id,
          title: 'A case',
          answers: {},
          settings: CaseSettings.parse({}),
          engine_version: RECTIFY_ENGINE_VERSION,
          packs: { rectification: null },
          selection: null,
          notes: 'First note about Edit Eda.',
          status: 'open',
          summary: null,
          input_hash: null,
          revision: 0,
          created_at: stamp,
          updated_at: stamp,
          updated_ms: 1,
          deleted_at: null,
        }),
    );
    await trash(e.id);
    const res = await before(
      async () => {
        await db().exec(
          db()
            .update(rectificationCases)
            .set({ notes: 'Second note, written later, about Edit Eda.' })
            .where(eq(rectificationCases.id, id)),
        );
      },
      () => purge(e.id, ALL),
    );
    expect(await answer(res)).toBe('200');
    const kept = await db().row(
      db().select().from(rectificationCases).where(eq(rectificationCases.id, id)),
    );
    expect(kept?.notes).toContain('Second note, written later');
    expect(kept?.notes).not.toContain('Edit Eda');
  });
});

describe('patchEntity decides from the row inside its transaction (H-H4a-02)', () => {
  const stored = async (id: string) =>
    await db().row(db().select().from(entities).where(eq(entities.id, id)));

  it('a pseudonym patch and a name patch to the same word: one wins, the other is refused, the two never end equal', async () => {
    const e = await person('Old Ola');
    const both = await Promise.all([
      c.patch(`/api/entities/${e.id}`, { pseudonym: 'Zed Zane' }),
      c.patch(`/api/entities/${e.id}`, { name: 'Zed Zane' }),
    ]);
    expect((await Promise.all(both.map(answer))).sort()).toEqual(['200', '422 VALIDATION_FAILED']);
    const row = await stored(e.id);
    expect(row?.name).not.toBe(row?.pseudonym);
  });

  it('two patches of different client keys both survive', async () => {
    const e = await person('Cli Cleo', { is_client: true });
    const both = await Promise.all([
      c.patch(`/api/entities/${e.id}`, { client: { intake_notes: 'first key' } }),
      c.patch(`/api/entities/${e.id}`, { client: { referral_source: 'second key' } }),
    ]);
    expect(await Promise.all(both.map(answer))).toEqual(['200', '200']);
    expect((await stored(e.id))?.client).toMatchObject({
      intake_notes: 'first key',
      referral_source: 'second key',
    });
  });

  it('a type change and a property patch never leave a person with property facts', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'property',
        name: 'Hollowmere Villa',
        property: { period: 8 },
      }),
      201,
    );
    const both = await Promise.all([
      c.patch(`/api/entities/${e.id}`, { type: 'person', property: null }),
      c.patch(`/api/entities/${e.id}`, { property: { period: 9 } }),
    ]);
    const [a, b] = await Promise.all(both.map(answer));
    expect(a).toBe('200');
    expect(['200', '422 PROPERTY_NOT_ALLOWED']).toContain(b);
    const row = await stored(e.id);
    expect([row?.type, row?.property]).toEqual(['person', null]);
  });

  it('a patch of a person who was trashed meanwhile answers 404 and edits nothing', async () => {
    const e = await person('Trashed Tia');
    const res = await before(
      async () => {
        await trash(e.id);
      },
      () => c.patch(`/api/entities/${e.id}`, { summary: 'late words' }),
    );
    expect(await answer(res)).toBe('404 NOT_FOUND');
    expect((await stored(e.id))?.summary).toBe('');
  });

  it('a patch of a person who was purged meanwhile answers 404', async () => {
    const e = await person('Purged Pat');
    const res = await before(
      async () => {
        await trash(e.id);
        await c.ok(purge(e.id));
      },
      () => c.patch(`/api/entities/${e.id}`, { summary: 'late words' }),
    );
    expect(await answer(res)).toBe('404 NOT_FOUND');
    expect(await stored(e.id)).toBeUndefined();
  });
});

describe('stories (H-H4a-03, H-H4a-12, H-H4a-14)', () => {
  const story = (entityId: string, text = 'old') =>
    c.ok<EntityStoryView>(
      c.post(`/api/entities/${entityId}/stories`, { date: '2026-01-01', text, tags: [] }),
      201,
    );
  const stored = async (id: string) =>
    await db().row(db().select().from(entityStories).where(eq(entityStories.id, id)));
  it('a text edit and a tags edit of one story, started together, both survive', async () => {
    const e = await person('Story Sue');
    const st = await story(e.id);
    const both = await Promise.all([
      c.patch(`/api/stories/${st.id}`, { text: 'new text' }),
      c.patch(`/api/stories/${st.id}`, { tags: ['kept'] }),
    ]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    const row = await stored(st.id);
    expect([row?.text, row?.tags]).toEqual(['new text', ['kept']]);
    // The edit that committed last answers with the story as it then was, both edits in it.
    const seen = (await Promise.all(both.map((r) => r.json()))) as EntityStoryView[];
    expect(seen.some((v) => v.text === 'new text' && v.tags.includes('kept'))).toBe(true);
  });

  it('two deletes of one story, started together, answer 200 then 404', async () => {
    const e = await person('Story Stu');
    const st = await story(e.id);
    const both = await Promise.all([
      c.delete(`/api/stories/${st.id}`),
      c.delete(`/api/stories/${st.id}`),
    ]);
    expect((await Promise.all(both.map(answer))).sort()).toEqual(['200', '404 NOT_FOUND']);
  });

  it('an edit of a story that was deleted meanwhile answers 404 and edits nothing', async () => {
    const e = await person('Story Sid');
    const st = await story(e.id);
    const res = await before(
      async () => {
        await c.ok(c.delete(`/api/stories/${st.id}`));
      },
      () => c.patch(`/api/stories/${st.id}`, { text: 'late' }),
    );
    expect(await answer(res)).toBe('404 NOT_FOUND');
    expect((await stored(st.id))?.text).toBe('old');
  });

  it('a delete of a story whose person was purged meanwhile answers 404', async () => {
    const e = await person('Story Sam');
    const st = await story(e.id);
    const res = await before(gone(e.id), () => c.delete(`/api/stories/${st.id}`));
    expect(await answer(res)).toBe('404 NOT_FOUND');
  });

  it('a story added to a person purged after the check answers 404, not 500', async () => {
    const e = await person('Story Sol');
    const res = await before(gone(e.id), () =>
      c.post(`/api/entities/${e.id}/stories`, { date: '2026-01-01', text: 'late', tags: [] }),
    );
    expect(await answer(res)).toBe('404 NOT_FOUND');
  });
});

describe('links and consent (H-H4a-11, H-H4a-13)', () => {
  const link = (from: string, to: string) =>
    c.put(`/api/entities/${from}/links`, { links: [{ entity_id: to, relation: 'friend' }] });

  it('links to a target purged after the check answer 422 REFERENCE_INVALID, not 500', async () => {
    const a = await person('Link Lee');
    const t = await person('Target Tam');
    const res = await before(gone(t.id), () => link(a.id, t.id));
    expect(res.status).toBe(422);
    const body = (await res.json()) as { code: string; errors: { code: string }[] };
    expect([body.code, body.errors.map((e) => e.code)]).toEqual([
      'REFERENCE_INVALID',
      ['ENTITY_UNKNOWN'],
    ]);
  });

  it('links of a person purged after the check answer 404, not 500', async () => {
    const a = await person('Link Lou');
    const t = await person('Target Tia');
    const res = await before(gone(a.id), () => link(a.id, t.id));
    expect(await answer(res)).toBe('404 NOT_FOUND');
  });

  it('a consent for a person purged after the check answers 404, not 500', async () => {
    const e = await person('Consent Cal');
    const res = await before(gone(e.id), () =>
      c.post(`/api/entities/${e.id}/consent`, { llm_export: true }),
    );
    expect(await answer(res)).toBe('404 NOT_FOUND');
  });

  it('a grant held back while a refusal commits leaves the stored consent and the newest history row in agreement', async () => {
    const e = await person('Consent Cy');
    const held = await before(
      async () => {
        s.advance(60_000);
        await c.ok(c.post(`/api/entities/${e.id}/consent`, { llm_export: false }), 201);
      },
      () => c.post(`/api/entities/${e.id}/consent`, { llm_export: true }),
    );
    expect(await answer(held)).toBe('201');
    const { consent } = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(consent.history).toHaveLength(2);
    expect(consent.status).toBe(consent.history[0]?.llm_export ? 'granted' : 'refused');
  });
});

describe('trash and restore of an entity (H-H4a-14)', () => {
  it('a trash that meets a purge of the same person answers 404, not 200 for a person who is gone', async () => {
    const e = await person('Trash Tab');
    await trash(e.id);
    const res = await before(
      async () => {
        await c.ok(purge(e.id));
      },
      () => c.delete(`/api/entities/${e.id}`),
    );
    expect(await answer(res)).toBe('404 NOT_FOUND');
    expect(await entityOf(e.id)).toBeUndefined();
  });
});

// Found sound by the reviewer (allocatePseudonym runs inside the creating transaction); kept as a regression, it is cheap.
describe('pseudonyms of entities created together', () => {
  it('30 creates in one tick get 30 distinct generated pseudonyms', async () => {
    const all = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        c.post('/api/entities', { type: 'person', name: `Racer ${i}` }),
      ),
    );
    expect(all.map((r) => r.status)).toEqual(Array.from({ length: 30 }, () => 201));
    const made = (await Promise.all(all.map((r) => r.json()))) as EntityView[];
    expect(new Set(made.map((m) => m.pseudonym)).size).toBe(30);
  });

  it('10 creates that choose one pseudonym in one tick: exactly one wins, the others are refused', async () => {
    const all = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        c.post('/api/entities', {
          type: 'person',
          name: `Chooser ${i}`,
          pseudonym: 'Shared Alias',
        }),
      ),
    );
    const answers = await Promise.all(all.map(answer));
    expect(answers.filter((a) => a === '201')).toHaveLength(1);
    expect(new Set(answers.filter((a) => a !== '201'))).toEqual(new Set(['409 PSEUDONYM_TAKEN']));
  });
});

// Review R2 S1 (P7, older than M11): entity_links has no user_id column, so the user-scope guard cannot see a select over it. The
// scrub of a purge rewrote the link notes of EVERY account that named the purged person, and the preview counted them.
// Review R2 S1 (P7). entity_links has no user_id column, so the link-note statements of a purge are scoped through the entries of the
// caller at BOTH ends of a link, and neither the user-scope guard nor any route check would notice a missing clause.
describe("a purge reaches only the caller's own account (P7)", () => {
  const NOTE = 'Met Quillon Vex at the market.';
  let t: TestServer;
  let ada: TestClient;
  let bea: TestClient;
  beforeAll(async () => {
    t = await testServer();
    ada = t.client;
    await ada.setup('Ada');
    bea = await t.addUser({ name: 'Bea' });
  }, 60_000);
  afterAll(() => t.close());

  const mk = (cl: TestClient, name: string, extra: Record<string, unknown> = {}) =>
    cl.ok<EntityView>(cl.post('/api/entities', { type: 'person', name, ...extra }), 201);
  const link = (cl: TestClient, from: string, to: string) =>
    cl.ok(
      cl.put(`/api/entities/${from}/links`, {
        links: [{ entity_id: to, relation: 'friend', note: NOTE }],
      }),
    );
  /** The notes of one entry's outgoing links, by relation. */
  const notesOf = async (from: string) =>
    Object.fromEntries(
      (
        await t.ctx.db.rows(
          t.ctx.db
            .select({ relation: entityLinks.relation, note: entityLinks.note })
            .from(entityLinks)
            .where(eq(entityLinks.entity_id, from)),
        )
      ).map((x) => [x.relation, x.note]),
    );

  it("a purge and its preview with every scrub on rewrite and count only the caller's own link notes", async () => {
    // Each account has two people joined by a link whose note names "Quillon Vex"; Ada's person of that name is the one purged.
    const a1 = await mk(ada, 'Ada One');
    const a2 = await mk(ada, 'Ada Two');
    await link(ada, a1.id, a2.id);
    const b1 = await mk(bea, 'Bea One', { summary: 'Knows Quillon Vex.' });
    const b2 = await mk(bea, 'Bea Two');
    await link(bea, b1.id, b2.id);
    await bea.ok(
      bea.post(`/api/entities/${b1.id}/stories`, {
        date: '2026-01-01',
        text: 'Quillon Vex came by.',
        tags: [],
      }),
      201,
    );
    // Two rows that no route can write (every target is checked against the account) but a crafted file or a bug could: one from
    // Bea's entry to Ada's and one from Ada's to Bea's. A purge by Ada must leave the note of each as it is.
    for (const [from, to, relation] of [
      [b1.id, a2.id, 'into Ada'],
      [a1.id, b2.id, 'into Bea'],
    ] as const)
      await t.ctx.db.exec(
        t.ctx.db
          .insert(entityLinks)
          .values({ entity_id: from, target_id: to, relation, note: NOTE, position: 5 }),
      );
    const q = await mk(ada, 'Quillon Vex');
    const read = await ada.ok<ReadingDetail>(
      ada.post('/api/readings', threeCard({ question: 'Does @Quillon Vex care?' })),
      201,
    );
    const bread = await bea.ok<ReadingDetail>(
      bea.post('/api/readings', threeCard({ question: 'Does Quillon Vex care?' })),
      201,
    );
    await ada.ok(ada.delete(`/api/entities/${q.id}`));

    // The preview writes nothing and counts Ada's own entry only (it used to count Bea's as well: a read oracle across accounts).
    const preview = await ada.ok<EntityPurgePreview>(
      ada.post(`/api/entities/${q.id}/purge-preview`, { scrub: ALL }),
    );
    expect(preview.changes.other_entities).toBe(1);
    expect(await notesOf(a1.id)).toEqual({ friend: NOTE, 'into Bea': NOTE });
    expect(await notesOf(b1.id)).toEqual({ friend: NOTE, 'into Ada': NOTE });

    const done = await ada.ok<EntityPurgeResult>(
      ada.post(`/api/entities/${q.id}/purge`, {
        confirm: shortId(q.id),
        replace_with: 'placeholder',
        scrub: ALL,
      }),
    );
    // Ada's answer and her audit row count her own entry only ...
    expect(done.changed.other_entities).toBe(1);
    const audit = await t.ctx.db.row(
      t.ctx.db
        .select({ details: auditEvents.details })
        .from(auditEvents)
        .where(and(eq(auditEvents.action, 'entity.purge'), eq(auditEvents.target_id, q.id))),
    );
    expect(
      (audit?.details as { changed: { other_entities: number } } | undefined)?.changed
        .other_entities,
    ).toBe(1);
    // ... her note between her own entries lost the name (so the scrub ran), the one that leaves her account did not ...
    expect(await notesOf(a1.id)).toEqual({
      friend: `Met ${done.replaced_with} at the market.`,
      'into Bea': NOTE,
    });
    expect(
      (await ada.ok<ReadingDetail>(ada.get(`/api/readings/${read.reading.id}`))).reading.question,
    ).not.toContain('Quillon');
    // ... and nothing of Bea's changed: both link notes, her person's summary and story, its search row, her reading. (The search
    // row holds name, aliases, summary and stories, not link notes: a purge that reached her notes could not show there.)
    expect(await notesOf(b1.id)).toEqual({ friend: NOTE, 'into Ada': NOTE });
    const detail = await bea.ok<EntityDetail>(bea.get(`/api/entities/${b1.id}`));
    expect(detail.entity.summary).toBe('Knows Quillon Vex.');
    expect(detail.stories.map((x) => x.text)).toEqual(['Quillon Vex came by.']);
    expect(
      (await bea.ok<{ items: { id: string }[] }>(bea.get('/api/entities?q=Quillon'))).items.map(
        (x) => x.id,
      ),
    ).toContain(b1.id);
    expect(
      (await bea.ok<ReadingDetail>(bea.get(`/api/readings/${bread.reading.id}`))).reading.question,
    ).toBe('Does Quillon Vex care?');
  });
});

describe('the purge preview reads one snapshot in a read-only transaction (ADR-0149)', () => {
  it('a write on its transaction is refused as TX_READ_ONLY, and the preview answers and writes nothing', async () => {
    const p = await person('Previewed Person');
    await trash(p.id);
    const probe = probeTx(db());
    let preview: EntityPurgePreview | undefined;
    try {
      preview = await c.ok<EntityPurgePreview>(
        c.post(`/api/entities/${p.id}/purge-preview`, { scrub: ALL }),
      );
    } finally {
      probe.release();
    }
    expect(preview?.id).toBe(p.id);
    expect(probe.seen).toHaveLength(1); // the preview reads in one transaction, and the probe ran on it
    expect(probe.seen[0]?.refused).toMatchObject({ kind: 'misuse', code: 'TX_READ_ONLY' });
    expect((await entityOf(p.id))?.deleted_at).not.toBeNull(); // still in the trash, not purged
  });
});
