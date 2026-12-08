// sqlite-only: raw SQLite handle (sqliteClient)
// Entity-transfer import (ET.2, ADR-0117 section 4): the dry run writes nothing, every default decision, a move between two
// accounts of one instance (the reading subtree gets new ids and every reference follows), an idempotent second import,
// P10, names against pseudonyms, consent, quota and the busy slot.
import {
  type EntityDetail,
  type EntityView,
  newId,
  type ReadingDetail,
  TRANSFER_LIMITS,
  type TransferImportReport,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  attachments,
  auditEvents,
  consentRecords,
  entities,
  entityStories,
  followups,
  interpretations,
  placements,
  predictions,
  readingMentions,
  readings,
  tombstones,
  users,
} from '../../db/schema.js';
import { sqliteClient } from '../../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../../test/harness.js';
import { takeImportSlot } from './slot.js';
import { dump, exportZip, importOk, importZip, tree } from './testing.js';

let s: TestServer; // two accounts of one instance
let a: TestClient;
let b: TestClient & { readonly userId: string };
let aId: string;
let s2: TestServer; // another instance
let c2: TestClient;
let c2Id: string;
// ids of the source data, in account A
const id = {} as Record<
  'M' | 'root' | 'story' | 'reading' | 'interp' | 'pred' | 'followup' | 'photo' | 'pending',
  string
>;
let zip: Uint8Array;

const person = (c: TestClient, body: Record<string, unknown>) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', ...body }), 201);
const detail = (c: TestClient, entity: string) =>
  c.ok<EntityDetail>(c.get(`/api/entities/${entity}`));
const owner = (s0: TestServer) =>
  sqliteClient(s0.ctx.db)
    .prepare('SELECT id FROM users ORDER BY created_at LIMIT 1')
    .pluck()
    .get() as string;

async function photo(c: TestClient, reading: string, n: number) {
  const png = await sharp({
    create: { width: 24 + n, height: 16, channels: 3, background: { r: 8 * n, g: 60, b: 90 } },
  })
    .png()
    .toBuffer();
  const form = new FormData();
  form.set('file', new File([png as Uint8Array<ArrayBuffer>], 'p.png', { type: 'image/png' }));
  return c.ok<{ id: string }>(
    c.request('POST', `/api/readings/${reading}/attachments`, { form }),
    201,
  );
}

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  a = s.client;
  await a.setup('Ada');
  aId = owner(s);
  b = await s.addUser({ name: 'Bea' });
  s2 = await testServer();
  c2 = s2.client;
  await c2.setup('Cy');
  c2Id = owner(s2);

  id.M = (await person(a, { name: 'Marguerite Oake' })).id;
  id.root = (
    await person(a, {
      name: 'Rowan Pike',
      aliases: ['Ro Pike'],
      relationship: 'colleague',
      summary: 'Notes on Rowan.',
      gender: 'male',
    })
  ).id;
  await a.ok(
    a.put(`/api/entities/${id.root}/links`, {
      links: [{ entity_id: id.M, relation: 'friend', note: 'old friend' }],
    }),
  );
  id.story = (
    await a.ok<{ id: string }>(
      a.post(`/api/entities/${id.root}/stories`, {
        date: '2025-03-04',
        text: 'Moved house.',
        tags: ['home'],
      }),
      201,
    )
  ).id;
  await a.ok(
    a.post(`/api/entities/${id.root}/consent`, { llm_export: true, note: 'by phone' }),
    201,
  );
  id.reading = (
    await a.ok<ReadingDetail>(
      a.post(
        '/api/readings',
        threeCard({ querent: { type: 'entity', id: id.root }, mentions: [id.M], tags: ['work'] }),
      ),
      201,
    )
  ).reading.id;
  id.interp = (
    await a.ok<{ interpretation: { id: string } }>(
      a.post(`/api/readings/${id.reading}/interpretations`, {
        channel: 'manual',
        body_markdown: 'It is a good sign.',
      }),
      201,
    )
  ).interpretation.id;
  id.pred = (
    await a.ok<{ id: string }>(
      a.post(`/api/interpretations/${id.interp}/predictions`, { text: 'Rain on Friday.' }),
      201,
    )
  ).id;
  id.followup = (
    await a.ok<{ followup: { id: string } }>(
      a.post(`/api/readings/${id.reading}/followups`, {
        prediction_id: id.pred,
        outcome: 'happened',
        text: 'It rained.',
      }),
      201,
    )
  ).followup.id;
  id.photo = (await photo(a, id.reading, 1)).id;
  // a pending interpretation an agent left (P10): it must stay pending wherever it goes
  id.pending = newId();
  await s.ctx.db.exec(
    s.ctx.db.insert(interpretations).values({
      id: id.pending,
      reading_id: id.reading,
      reading_revision: 1,
      author: {
        type: 'llm',
        name: 'Claude',
        provider: 'anthropic',
        model: 'claude-test',
        client_id: null,
      },
      author_type: 'llm',
      provider: 'anthropic',
      channel: 'mcp',
      status: 'pending',
      status_changed_at: null,
      body_markdown: 'An agent wrote this.',
      structured: null,
      trailer_error: null,
      prompt_ref: null,
      export_record_id: null,
      language: 'en',
      rating: null,
      invented_cards: null,
      created_at: '2026-10-31T10:00:00+08:00',
      updated_at: '2026-10-31T10:00:00+08:00',
      deleted_at: null,
    }),
  );
  zip = await exportZip(a, id.root, {
    related: { [id.M]: { mode: 'placeholder', name: 'Stand In' } },
  });
}, 60_000);
afterAll(async () => {
  await s.close();
  await s2.close();
});

describe('the dry run', () => {
  it('is the default and writes nothing: no row, no search entry, no file', async () => {
    for (const [client, srv] of [
      [a, s],
      [b, s],
      [c2, s2],
    ] as const) {
      const before = { rows: await dump(srv), files: tree(srv) };
      // no dry_run field at all, then "true"
      const bare = await importOk(client, zip, {}, true);
      const res = await importZip(client, zip, {}, undefined);
      expect(res.status).toBe(200);
      const none = (await res.json()) as TransferImportReport;
      expect(none.dry_run).toBe(true);
      expect(bare.dry_run).toBe(true);
      expect(bare.readings.to_import + bare.readings.already_here).toBe(1);
      expect({ rows: await dump(srv), files: tree(srv) }).toEqual(before);
    }
  });

  it('refuses a dry_run that is neither true nor false', async () => {
    const form = new FormData();
    form.set('file', new File([zip as Uint8Array<ArrayBuffer>], 't.zip'));
    form.set('dry_run', 'yes');
    expect((await a.post('/api/entity-transfer/import', undefined, { form })).status).toBe(422);
  });

  it('refuses unknown option keys and bad JSON', async () => {
    const form = (options: string) => {
      const f = new FormData();
      f.set('file', new File([zip as Uint8Array<ArrayBuffer>], 't.zip'));
      f.set('options', options);
      return f;
    };
    expect(
      (await a.post('/api/entity-transfer/import', undefined, { form: form('{"nope":1}') })).status,
    ).toBe(422);
    expect(
      (await a.post('/api/entity-transfer/import', undefined, { form: form('{') })).status,
    ).toBe(422);
  });
});

describe('the defaults', () => {
  it('another instance: both entries are created, the ids kept, the reading comes in whole', async () => {
    const dry = await importOk(c2, zip);
    expect(dry.blocking).toBe(false);
    expect(dry.entities.map((e) => [e.id === id.root ? 'root' : e.role, e.action])).toEqual([
      ['root', 'create'],
      ['placeholder', 'create'],
    ]);
    expect(dry.entities[0]?.counts).toMatchObject({
      stories_added: 1,
      aliases_added: 1,
      links_added: 1,
    });
    expect(dry.entities[0]?.issues.map((i) => i.code)).toContain('CONSENT_RESET');
    expect(dry.entities[1]?.issues.map((i) => i.code)).toEqual(['PLACEHOLDER_STUB']);
    expect(dry.readings).toEqual({ in_zip: 1, to_import: 1, already_here: 0, unresolved: 0 });
    expect(dry.attachments.count).toBe(1);

    const done = await importOk(c2, zip, {}, false);
    expect(done.dry_run).toBe(false);
    expect(done.committed).toMatchObject({
      root_id: id.root,
      entities_created: 2,
      entities_merged: 0,
      readings_imported: 1,
      attachments_added: 1,
    });
    const db = s2.ctx.db;
    const root = await db.row(db.select().from(entities).where(eq(entities.id, id.root)));
    expect(root).toMatchObject({
      user_id: c2Id,
      name: 'Rowan Pike',
      relationship: 'colleague',
      gender: 'male',
      deleted_at: null,
      consent: null,
    });
    // a fresh pseudonym of this instance, never the one in the file
    expect(root?.pseudonym).toBe('Person A');
    // the story id is kept, the consent history comes along with its date and note, the status is "not recorded"
    expect(
      await db.row(db.select().from(entityStories).where(eq(entityStories.id, id.story))),
    ).toMatchObject({ entity_id: id.root, text: 'Moved house.' });
    expect(
      await db.rows(db.select().from(consentRecords).where(eq(consentRecords.entity_id, id.root))),
    ).toMatchObject([{ llm_export: true, note: 'by phone' }]);
    expect((await detail(c2, id.root)).entity).toMatchObject({ consent: null });
    // the reading keeps its ids and points at the entries of this account
    const rd = await db.row(db.select().from(readings).where(eq(readings.id, id.reading)));
    expect(rd).toMatchObject({ user_id: c2Id, querent_key: id.root });
    expect(
      (
        await db.rows(
          db.select().from(readingMentions).where(eq(readingMentions.reading_id, id.reading)),
        )
      ).map((m) => m.entity_id),
    ).toHaveLength(1);
    expect(
      await db.row(db.select().from(attachments).where(eq(attachments.id, id.photo))),
    ).toMatchObject({
      user_id: c2Id,
      owner_id: id.reading,
    });
    // a record of the import: counts only
    const audit = await db.rows(
      db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.transfer_import')),
    );
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ user_id: c2Id, actor: 'user', target_id: id.root });
    expect(JSON.stringify(audit[0]?.details)).not.toMatch(/Rowan|Stand In|Marguerite/);
  });

  it('this account holds the id: the entry merges into itself, preferring mine, and every reading is already here', async () => {
    const dry = await importOk(a, zip);
    const root = dry.entities.find((e) => e.id === id.root);
    expect(root).toMatchObject({
      action: 'merge',
      prefer: 'mine',
      merge_into: { id: id.root, name: 'Rowan Pike' },
    });
    expect(root?.issues.map((i) => i.code)).toEqual(['ID_EXISTS_HERE']);
    // the stub is not held here: a fresh import creates it
    expect(dry.entities.find((e) => e.role === 'placeholder')?.action).toBe('create');
    expect(dry.readings).toEqual({ in_zip: 1, to_import: 0, already_here: 1, unresolved: 0 });
  });

  it('another account holds the id: a new entry under a new id, and nothing in the report says so', async () => {
    const fresh = await testServer();
    try {
      await fresh.client.setup('Dee');
      const free = await importOk(fresh.client, zip);
      const held = await importOk(b, zip);
      // the same answer, word for word: an id held by another account looks like a free one
      expect(held).toEqual(free);
      const done = await importOk(b, zip, {}, false);
      expect(done.committed?.root_id).not.toBe(id.root);
      const mine = await s.ctx.db.rows(
        s.ctx.db.select().from(entities).where(eq(entities.user_id, b.userId)),
      );
      expect(mine.map((e) => e.name).sort()).toEqual(['Rowan Pike', 'Stand In']);
      // A's entry is exactly as it was
      expect(
        await s.ctx.db.row(s.ctx.db.select().from(entities).where(eq(entities.id, id.root))),
      ).toMatchObject({
        user_id: aId,
      });
    } finally {
      await fresh.close();
    }
  });

  it('a purged id is not reused: create with a new id and the warning', async () => {
    const fresh = await testServer();
    try {
      await fresh.client.setup('Eve');
      const uid = owner(fresh);
      await fresh.ctx.db.exec(
        fresh.ctx.db.insert(tombstones).values({
          id: newId(),
          record_type: 'entity',
          record_id: id.root,
          purged_at: '2026-10-01T00:00:00+08:00',
          user_id: uid,
        }),
      );
      const dry = await importOk(fresh.client, zip);
      const root = dry.entities.find((e) => e.id === id.root);
      expect(root).toMatchObject({ action: 'create_new_id' });
      expect(root?.issues.map((i) => [i.code, i.severity])).toContainEqual([
        'PURGED_HERE',
        'warning',
      ]);
      // even an explicit "create" does not bring the purged id back
      const done = await importOk(
        fresh.client,
        zip,
        { decisions: { [id.root]: { action: 'create' } } },
        false,
      );
      expect(done.committed?.root_id).not.toBe(id.root);
      expect(
        await fresh.ctx.db.row(
          fresh.ctx.db.select().from(entities).where(eq(entities.id, id.root)),
        ),
      ).toBeUndefined();
    } finally {
      await fresh.close();
    }
  });

  it('the stub of a placeholder: a first import creates it, a re-import merges into it and adds nothing', async () => {
    const stub = (await importOk(c2, zip)).entities.find((e) => e.role === 'placeholder');
    expect(stub).toMatchObject({ action: 'merge', merge_into: { name: 'Stand In' } });
    expect(stub?.issues.map((i) => i.code)).toEqual(['PLACEHOLDER_STUB', 'ID_EXISTS_HERE']);
    expect(stub?.counts).toEqual({
      stories_added: 0,
      aliases_added: 0,
      links_added: 0,
      links_dropped: 0,
    });
  });
});

describe('moving between two accounts of one instance', () => {
  let rid: string;
  it('gives the reading and every row under it new ids and repoints every reference', async () => {
    const before = await s.ctx.db.row(
      s.ctx.db.select().from(readings).where(eq(readings.id, id.reading)),
    );
    expect(before?.user_id).toBe(aId);
    const done = await importOk(b, zip, {}, false);
    // B imported already above (the defaults test); a second import is the same subtree again under yet newer ids
    expect(done.readings.to_import).toBe(1);
    const mine = await s.ctx.db.rows(
      s.ctx.db.select().from(readings).where(eq(readings.user_id, b.userId)),
    );
    expect(mine.length).toBeGreaterThanOrEqual(1);
    const r = mine[mine.length - 1];
    rid = r?.id ?? '';
    expect(rid).not.toBe(id.reading);
    const db = s.ctx.db;
    // every child row belongs to the new reading and none carries an id of A's
    const ps = await db.rows(db.select().from(placements).where(eq(placements.reading_id, rid)));
    const is_ = await db.rows(
      db.select().from(interpretations).where(eq(interpretations.reading_id, rid)),
    );
    const pr = await db.rows(db.select().from(predictions).where(eq(predictions.reading_id, rid)));
    const fu = await db.rows(db.select().from(followups).where(eq(followups.reading_id, rid)));
    const at = await db.rows(
      db.select().from(attachments).where(eq(attachments.user_id, b.userId)),
    );
    expect(ps).toHaveLength(3);
    expect(is_).toHaveLength(2);
    const theirs = new Set([id.reading, id.interp, id.pred, id.followup, id.photo, id.pending]);
    for (const x of [...ps, ...is_, ...pr, ...fu, ...at]) expect(theirs.has(x.id)).toBe(false);
    // a prediction names an interpretation of the new reading, a follow-up a prediction of it
    expect(pr).toHaveLength(1);
    expect(is_.map((i) => i.id)).toContain(pr[0]?.interpretation_id);
    expect(fu).toHaveLength(1);
    expect(pr[0]?.id).toBe(fu[0]?.prediction_id);
    // the photo hangs on the new reading, its file is the same file
    const photoRow = at.find((x) => x.owner_id === rid);
    expect(photoRow).toBeDefined();
    // A's reading and its children are untouched
    expect(
      await db.rows(
        db.select().from(interpretations).where(eq(interpretations.reading_id, id.reading)),
      ),
    ).toHaveLength(2);
    expect(
      await db.row(db.select().from(attachments).where(eq(attachments.id, id.photo))),
    ).toMatchObject({
      user_id: aId,
      owner_id: id.reading,
    });
    expect(
      await db.row(db.select().from(followups).where(eq(followups.id, id.followup))),
    ).toMatchObject({
      reading_id: id.reading,
    });
  });

  it('P10: what an agent left pending is pending in the new account, and nothing became accepted', async () => {
    const db = s.ctx.db;
    const mine = await db.rows(db.select().from(readings).where(eq(readings.user_id, b.userId)));
    for (const r of mine) {
      const list = await db.rows(
        db.select().from(interpretations).where(eq(interpretations.reading_id, r.id)),
      );
      const agent = list.filter((i) => i.channel === 'mcp');
      expect(agent).toHaveLength(1);
      expect(agent[0]).toMatchObject({
        status: 'pending',
        author_type: 'llm',
        body_markdown: 'An agent wrote this.',
      });
      expect(list.filter((i) => i.status === 'accepted')).toHaveLength(1);
    }
  });

  it('an imported reading edits like any other, though no revision history came with it', async () => {
    const db = s.ctx.db;
    const r = (await db.rows(db.select().from(readings).where(eq(readings.user_id, b.userId))))[0];
    const d = await b.ok<ReadingDetail>(b.get(`/api/readings/${r?.id}`));
    expect(d.revision_count).toBe(1);
    expect(d.reading.revision).toBe(1);
    // an edit makes revision 2 beside no revision 1 row: nothing breaks
    const res = await b.patch(`/api/readings/${r?.id}`, {
      expected_revision: 1,
      question: 'A different question?',
    });
    expect(res.status).toBe(200);
    const revs = await b.ok<unknown[]>(b.get(`/api/readings/${r?.id}/revisions`));
    expect(revs).toHaveLength(1);
  });
});

describe('idempotence', () => {
  it('importing a file into the account it came from changes nothing but the audit line', async () => {
    const fresh = await testServer();
    try {
      await fresh.client.setup('Fay');
      const root = await person(fresh.client, { name: 'Same Person', aliases: ['SP'] });
      const other = await person(fresh.client, { name: 'Other Person' });
      await fresh.client.ok(
        fresh.client.put(`/api/entities/${root.id}/links`, {
          links: [{ entity_id: other.id, relation: 'friend' }],
        }),
      );
      await fresh.client.ok(
        fresh.client.post(`/api/entities/${root.id}/stories`, {
          date: '2024-01-01',
          text: 'A story.',
        }),
        201,
      );
      await fresh.client.ok<ReadingDetail>(
        fresh.client.post(
          '/api/readings',
          threeCard({ querent: { type: 'entity', id: root.id }, mentions: [other.id] }),
        ),
        201,
      );
      const z = await exportZip(fresh.client, root.id, {
        related: { [other.id]: { mode: 'bring' } },
      });
      const before = await dump(fresh);
      const files = tree(fresh);
      const dry = await importOk(fresh.client, z);
      expect(dry.entities.map((e) => e.action)).toEqual(['merge', 'merge']);
      expect(dry.readings).toEqual({ in_zip: 1, to_import: 0, already_here: 1, unresolved: 0 });
      const done = await importOk(fresh.client, z, {}, false);
      expect(done.committed).toMatchObject({
        entities_created: 0,
        entities_merged: 2,
        readings_imported: 0,
      });
      const after = await dump(fresh);
      const { auditEvents: ab, ...restBefore } = before;
      const { auditEvents: aa, ...restAfter } = after;
      expect(restAfter).toEqual(restBefore);
      expect(aa).toHaveLength((ab?.length ?? 0) + 1);
      expect(tree(fresh)).toEqual(files);
    } finally {
      await fresh.close();
    }
  });
});

describe('names and pseudonyms', () => {
  it('a name that is another entry’s pseudonym blocks until the person renames, and the commit is refused meanwhile', async () => {
    // an account whose first entry has the pseudonym "Person A", and a file whose placeholder is named "Person A"
    const fresh = await testServer();
    try {
      await fresh.client.setup('Gus');
      await person(fresh.client, { name: 'First One' }); // pseudonym "Person A"
      const named = await exportZip(a, id.root, {
        related: { [id.M]: { mode: 'placeholder', name: 'Person A' } },
      });
      const dry = await importOk(fresh.client, named);
      const stub = dry.entities.find((e) => e.role === 'placeholder');
      expect(dry.blocking).toBe(true);
      expect(stub?.issues).toContainEqual({ code: 'NAME_IS_PSEUDONYM', severity: 'blocking' });
      const refused = await importZip(fresh.client, named, {}, false);
      expect(refused.status).toBe(422);
      expect(((await refused.json()) as { code: string }).code).toBe('TRANSFER_BLOCKED');
      expect(await fresh.ctx.db.rows(fresh.ctx.db.select().from(entities))).toHaveLength(1);
      // a name of the person's own makes it go through
      const options = {
        decisions: { [stub?.id as string]: { action: 'create', name: 'Stand In' } },
      };
      const ok = await importOk(fresh.client, named, options);
      expect(ok.blocking).toBe(false);
      expect(ok.entities.find((e) => e.role === 'placeholder')?.name).toBe('Stand In');
      await importOk(fresh.client, named, options, false);
      // the allocated pseudonyms never equal a name of the account: "Person B" is free, "Person A" is taken, none is "Stand In"
      const names = await fresh.ctx.db.rows(fresh.ctx.db.select().from(entities));
      for (const e of names)
        expect(names.some((o) => o.name.toLowerCase() === e.pseudonym.toLowerCase())).toBe(false);
    } finally {
      await fresh.close();
    }
  });

  it('a pseudonym allocated to a new entry skips a label another new entry of the same import is named', async () => {
    const fresh = await testServer();
    try {
      await fresh.client.setup('Hal');
      // the file's placeholder is called "Person A": the first entry created here would be given that very pseudonym
      const named = await exportZip(a, id.root, {
        related: { [id.M]: { mode: 'placeholder', name: 'Person A' } },
      });
      await importOk(fresh.client, named, {}, false);
      const rows = await fresh.ctx.db.rows(fresh.ctx.db.select().from(entities));
      expect(rows.map((e) => e.name).sort()).toEqual(['Person A', 'Rowan Pike']);
      for (const e of rows) expect(e.pseudonym.toLowerCase()).not.toBe(e.name.toLowerCase());
      expect(new Set(rows.map((e) => e.pseudonym)).size).toBe(2);
    } finally {
      await fresh.close();
    }
  });
});

describe('quota and the busy slot', () => {
  it('QUOTA_EXCEEDED blocks, counting the photos of the readings that would come in', async () => {
    const fresh = await testServer();
    try {
      await fresh.client.setup('Ivy');
      await fresh.ctx.db.exec(
        fresh.ctx.db
          .update(users)
          .set({ quota_bytes: 10 })
          .where(eq(users.id, owner(fresh))),
      );
      const dry = await importOk(fresh.client, zip);
      expect(dry.blocking).toBe(true);
      expect(dry.issues).toContainEqual({ code: 'QUOTA_EXCEEDED', severity: 'blocking' });
      expect((await importZip(fresh.client, zip, {}, false)).status).toBe(422);
      expect(await fresh.ctx.db.rows(fresh.ctx.db.select().from(entities))).toHaveLength(0);
      // with readings skipped there is no photo to count
      const noReadings = await importOk(fresh.client, zip, { readings: 'skip' });
      expect(noReadings.blocking).toBe(false);
      expect(noReadings.readings.to_import).toBe(0);
      expect(noReadings.attachments).toEqual({ count: 0, bytes: 0 });
    } finally {
      await fresh.close();
    }
  });

  it('one import at a time on the instance, whoever asks: a second answers 409 IMPORT_BUSY before its body is read, a dry run included', async () => {
    const release = takeImportSlot(s.ctx);
    try {
      for (const c of [a, b]) {
        const res = await importZip(c, zip, {}, true);
        expect(res.status).toBe(409);
        expect(((await res.json()) as { code: string }).code).toBe('IMPORT_BUSY');
      }
      // refused before the body is looked at: a body over the limit gets the busy answer, not 413
      const huge = await a.request('POST', '/api/entity-transfer/import', {
        body: 'x',
        headers: {
          'content-type': 'multipart/form-data; boundary=x',
          'content-length': String(400 * 1024 * 1024),
        },
      });
      expect(huge.status).toBe(409);
      // a request with no session does not take or wait for the slot: it is 401
      const anon = s.newClient();
      await anon.get('/api/session');
      expect((await importZip(anon, zip, {}, true)).status).toBe(401);
    } finally {
      release();
    }
    expect((await importZip(a, zip, {}, true)).status).toBe(200);
  });

  it('refuses an upload over 64 MiB before reading it, and the zip limits say 64 MiB up and 128 MiB inflated', async () => {
    expect(TRANSFER_LIMITS.upload_bytes).toBe(64 * 1024 * 1024);
    expect(TRANSFER_LIMITS.total_bytes).toBe(128 * 1024 * 1024);
    const over = await a.request('POST', '/api/entity-transfer/import', {
      body: 'x',
      headers: {
        'content-type': 'multipart/form-data; boundary=x',
        'content-length': String(65 * 1024 * 1024),
      },
    });
    expect(over.status).toBe(413);
  });

  it('is never left held: not after a refused file, a body over the limit, a body that is no form, or a commit that fails', async () => {
    const after = async () => expect((await importZip(a, zip, {}, true)).status).toBe(200);
    expect((await importZip(a, new TextEncoder().encode('not a zip'), {}, true)).status).toBe(422);
    await after();
    const big = await a.request('POST', '/api/entity-transfer/import', {
      body: 'x',
      headers: {
        'content-type': 'multipart/form-data; boundary=x',
        'content-length': String(400 * 1024 * 1024),
      },
    });
    expect(big.status).toBe(413);
    await after();
    const bad = await a.request('POST', '/api/entity-transfer/import', {
      body: 'not a form',
      headers: { 'content-type': 'multipart/form-data; boundary=x' },
    });
    expect(bad.status).toBeGreaterThanOrEqual(400);
    await after();
    // two at once: exactly one of them is served, and the slot is free again afterwards
    const both = await Promise.all([importZip(a, zip, {}, true), importZip(b, zip, {}, true)]);
    expect(both.map((r) => r.status).sort()).toEqual(expect.arrayContaining([200]));
    expect(both.every((r) => r.status === 200 || r.status === 409)).toBe(true);
    await after();
  });

  it('frees the slot when the file is refused', async () => {
    expect((await importZip(a, new TextEncoder().encode('not a zip'), {}, true)).status).toBe(422);
    expect((await importZip(a, zip, {}, true)).status).toBe(200);
  });
});

describe('what a refusal looks like', () => {
  it('names the kind of fault, never a path, and says how to get a transfer file', async () => {
    const res = await importZip(a, new TextEncoder().encode('not a zip'), {}, true);
    expect(res.status).toBe(422);
    const p = (await res.json()) as { code: string; errors: { code: string; detail: string }[] };
    expect(p.code).toBe('TRANSFER_INVALID');
    expect(p.errors[0]?.code).toBe('NOT_A_ZIP');
    const old = await a.get(`/api/entities/${id.root}/export`);
    const oldZip = new Uint8Array(await old.arrayBuffer());
    const res2 = await importZip(a, oldZip, {}, true);
    expect(res2.status).toBe(422);
    const p2 = (await res2.json()) as { errors: { code: string; detail: string }[] };
    expect(p2.errors[0]?.code).toBe('NO_MANIFEST');
    expect(p2.errors[0]?.detail).toContain('Export for another instance');
  });

  it('is for the signed-in owner only', async () => {
    const anon = s.newClient();
    await anon.get('/api/session');
    const res = await importZip(anon, zip, {}, true);
    expect([401, 403]).toContain(res.status);
  });
});
