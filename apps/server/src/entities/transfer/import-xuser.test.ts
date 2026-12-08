// sqlite-only: raw SQLite handle (sqliteClient)
// Entity-transfer import across accounts of one instance (ET.2, ADR-0117 sections 4.5 and 4.8): ids are global, so an id the
// file carries may be held by another account. Such a row is never overwritten, never attached to, and not told apart from a
// free id. Then the shared photo file: purging one holder must not take the other's photo away.
import { existsSync } from 'node:fs';
import { newId, type ReadingDetail } from '@seshatlas/core';
import { eq, inArray } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attachmentPath } from '../../attachments/files.js';
import {
  attachments,
  consentRecords,
  entities,
  entityStories,
  followups,
  interpretations,
  placements,
  predictions,
  readings,
} from '../../db/schema.js';
import { sqliteClient } from '../../db/sqlite.js';
import { purgeAccount } from '../../people/purge.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../../test/harness.js';
import { exportZip, importOk, importZip, photo, transferZip } from './testing.js';

let s: TestServer;
let a: TestClient;
let aId: string;
let b: TestClient & { readonly userId: string };
let cy: TestClient & { readonly userId: string };
const A = {} as Record<
  | 'entity'
  | 'story'
  | 'consent'
  | 'reading'
  | 'placement'
  | 'interp'
  | 'pred'
  | 'followup'
  | 'photo',
  string
>;
let aZip: Uint8Array;

const make = async (cl: TestClient, body: Record<string, unknown>) =>
  (await cl.ok<{ id: string }>(cl.post('/api/entities', { type: 'person', ...body }), 201)).id;
const png = (n: number) =>
  sharp({
    create: { width: 20 + n, height: 14, channels: 3, background: { r: 9 * n, g: 70, b: 120 } },
  })
    .png()
    .toBuffer();
async function upload(cl: TestClient, reading: string, n: number) {
  const form = new FormData();
  form.set(
    'file',
    new File([(await png(n)) as Uint8Array<ArrayBuffer>], 'p.png', { type: 'image/png' }),
  );
  return (
    await cl.ok<{ id: string }>(
      cl.request('POST', `/api/readings/${reading}/attachments`, { form }),
      201,
    )
  ).id;
}
/** A's rows under every id of A's, as plain data: what must be the same after anything B does. */
const aRows = async () => {
  const db = s.ctx.db;
  return JSON.stringify([
    await db.rows(db.select().from(entities).where(eq(entities.id, A.entity))),
    await db.rows(db.select().from(entityStories).where(eq(entityStories.id, A.story))),
    await db.rows(db.select().from(consentRecords).where(eq(consentRecords.id, A.consent))),
    await db.rows(db.select().from(readings).where(eq(readings.id, A.reading))),
    await db.rows(db.select().from(placements).where(eq(placements.id, A.placement))),
    await db.rows(db.select().from(interpretations).where(eq(interpretations.id, A.interp))),
    await db.rows(db.select().from(predictions).where(eq(predictions.id, A.pred))),
    await db.rows(db.select().from(followups).where(eq(followups.id, A.followup))),
    await db.rows(db.select().from(attachments).where(eq(attachments.id, A.photo))),
  ]);
};

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  a = s.client;
  await a.setup('Ada');
  aId = sqliteClient(s.ctx.db).prepare('SELECT id FROM users').pluck().get() as string;
  b = await s.addUser({ name: 'Bea' });
  cy = await s.addUser({ name: 'Cy' });

  A.entity = await make(a, { name: 'Anna Source' });
  A.story = (
    await a.ok<{ id: string }>(
      a.post(`/api/entities/${A.entity}/stories`, { date: '2025-01-01', text: 'Anna story.' }),
      201,
    )
  ).id;
  await a.ok(
    a.post(`/api/entities/${A.entity}/consent`, { llm_export: true, note: 'anna consent' }),
    201,
  );
  A.consent = (
    await s.ctx.db.row(
      s.ctx.db.select().from(consentRecords).where(eq(consentRecords.entity_id, A.entity)),
    )
  )?.id as string;
  A.reading = (
    await a.ok<ReadingDetail>(
      a.post('/api/readings', threeCard({ querent: { type: 'entity', id: A.entity } })),
      201,
    )
  ).reading.id;
  A.placement = (
    await s.ctx.db.row(
      s.ctx.db.select().from(placements).where(eq(placements.reading_id, A.reading)),
    )
  )?.id as string;
  A.interp = (
    await a.ok<{ interpretation: { id: string } }>(
      a.post(`/api/readings/${A.reading}/interpretations`, {
        channel: 'manual',
        body_markdown: 'Anna reading.',
      }),
      201,
    )
  ).interpretation.id;
  A.pred = (
    await a.ok<{ id: string }>(
      a.post(`/api/interpretations/${A.interp}/predictions`, { text: 'Anna prediction.' }),
      201,
    )
  ).id;
  A.followup = (
    await a.ok<{ followup: { id: string } }>(
      a.post(`/api/readings/${A.reading}/followups`, {
        prediction_id: A.pred,
        outcome: 'happened',
        text: 'Anna follow-up.',
      }),
      201,
    )
  ).followup.id;
  A.photo = await upload(a, A.reading, 3);
  aZip = await exportZip(a, A.entity);
}, 60_000);
afterAll(() => s.close());

describe('an id another account holds', () => {
  it('a story, a consent record, a reading and every row under it are never overwritten and never attached to', async () => {
    const before = await aRows();
    const report = await importOk(b, aZip);
    // not "already here": the reading is imported, as it would be if its id were free
    expect(report.readings).toEqual({ in_zip: 1, to_import: 1, already_here: 0, unresolved: 0 });
    expect(report.entities[0]).toMatchObject({ action: 'create' });
    const done = await importOk(b, aZip, {}, false);
    expect(done.committed).toMatchObject({
      entities_created: 1,
      readings_imported: 1,
      attachments_added: 1,
    });
    expect(await aRows()).toBe(before);

    const db = s.ctx.db;
    const mine = await db.rows(db.select().from(entities).where(eq(entities.user_id, b.userId)));
    expect(mine).toHaveLength(1);
    const e = mine[0];
    expect(e?.id).not.toBe(A.entity);
    const story = await db.rows(
      db
        .select()
        .from(entityStories)
        .where(eq(entityStories.entity_id, e?.id as string)),
    );
    expect(story.map((x) => x.text)).toEqual(['Anna story.']);
    expect(story[0]?.id).not.toBe(A.story);
    const consent = await db.rows(
      db
        .select()
        .from(consentRecords)
        .where(eq(consentRecords.entity_id, e?.id as string)),
    );
    expect(consent).toHaveLength(1);
    expect(consent[0]?.id).not.toBe(A.consent);
    const rd = await db.rows(db.select().from(readings).where(eq(readings.user_id, b.userId)));
    expect(rd).toHaveLength(1);
    expect(rd[0]?.id).not.toBe(A.reading);
    const rid = rd[0]?.id as string;
    // each child row is B's reading's, with an id of its own
    for (const [table, held] of [
      [placements, A.placement],
      [interpretations, A.interp],
      [predictions, A.pred],
      [followups, A.followup],
    ] as const) {
      const own = await db.rows(
        db.select({ id: table.id }).from(table).where(eq(table.reading_id, rid)),
      );
      expect(own.length).toBeGreaterThan(0);
      expect(own.map((r) => r.id)).not.toContain(held);
    }
    const photos = await db.rows(
      db.select().from(attachments).where(eq(attachments.user_id, b.userId)),
    );
    expect(photos).toHaveLength(1);
    expect(photos[0]).toMatchObject({ owner_id: rid });
    expect(photos[0]?.id).not.toBe(A.photo);
  });

  it('one child id is enough: a file whose reading id is free but whose interpretation id is A’s is imported under new ids', async () => {
    const root = newId();
    const rid = newId();
    const pid = newId();
    const zip = transferZip({
      root,
      entities: [{ id: root, name: 'Child Id Probe' }],
      readings: [
        {
          id: rid,
          querent: { type: 'entity', id: root },
          interpretations: [{ id: A.interp, body: 'Mine, not Anna’s.' }],
          predictions: [{ id: A.pred, interpretation_id: A.interp }],
          followups: [{ id: A.followup, prediction_id: A.pred }],
          placements: [
            { id: A.placement, sequence: 1, position_key: 'p1' },
            { id: pid, sequence: 2, position_key: 'p2' },
          ],
          photos: [{ id: A.photo, bytes: await photo(11) }],
        },
      ],
    });
    const before = await aRows();
    const report = await importOk(b, zip, {}, false);
    expect(report.committed).toMatchObject({ readings_imported: 1 });
    expect(await aRows()).toBe(before);
    const db = s.ctx.db;
    // the reading is B's under a new id (the file's id was free, the children were not)
    const mine = await db.rows(db.select().from(readings).where(eq(readings.user_id, b.userId)));
    const probe = (
      await db.row(db.select().from(entities).where(eq(entities.name, 'Child Id Probe')))
    )?.id as string;
    const imported = mine.find((r) => r.querent_key === probe);
    expect(imported).toBeDefined();
    expect(imported?.id).not.toBe(rid);
    const i = await db.rows(
      db
        .select()
        .from(interpretations)
        .where(eq(interpretations.reading_id, imported?.id as string)),
    );
    expect(i).toHaveLength(1);
    expect(i[0]).toMatchObject({ body_markdown: 'Mine, not Anna’s.' });
    expect(i[0]?.id).not.toBe(A.interp);
    const pr = await db.rows(
      db
        .select()
        .from(predictions)
        .where(eq(predictions.reading_id, imported?.id as string)),
    );
    expect(pr[0]?.interpretation_id).toBe(i[0]?.id);
  });

  it('a file that carries an id of A’s gets the same answer as one with a free id, and a dry run is no oracle', async () => {
    const fresh = await testServer();
    try {
      await fresh.client.setup('Dee');
      const probe = (id: string, story: string) =>
        transferZip({
          root: id,
          entities: [
            { id, name: 'Same Probe', stories: [{ id: story, date: '2025-01-01', text: 'x' }] },
          ],
        });
      const id = newId();
      const free = await importOk(fresh.client, probe(id, newId()));
      // the same file with the story id of A's: B cannot tell that A holds it
      const held = await importOk(b, probe(id, A.story));
      expect(held).toEqual(free);
      // and an entry id of A's is the same
      const heldEntity = await importOk(b, probe(A.entity, newId()));
      expect(heldEntity.entities[0]).toMatchObject({ action: 'create', issues: [] });
    } finally {
      await fresh.close();
    }
  });
});

describe('merge into another account’s entry', () => {
  it('is the same answer as an id that does not exist, and A’s entry is not touched', async () => {
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Anna Source', summary: 'overwritten?' }],
    });
    const before = await aRows();
    const foreign = await importOk(b, zip, {
      decisions: { [i]: { action: 'merge', into: A.entity, prefer: 'theirs' } },
    });
    const unknown = await importOk(b, zip, {
      decisions: { [i]: { action: 'merge', into: newId(), prefer: 'theirs' } },
    });
    expect(foreign).toEqual(unknown);
    expect(foreign.blocking).toBe(true);
    expect(foreign.entities[0]?.issues).toEqual([{ code: 'TARGET_UNKNOWN', severity: 'blocking' }]);
    const res = await importZip(
      b,
      zip,
      { decisions: { [i]: { action: 'merge', into: A.entity, prefer: 'theirs' } } },
      false,
    );
    expect(res.status).toBe(422);
    expect(await aRows()).toBe(before);
  });
});

describe('prefer theirs with a story id that belongs to another entry', () => {
  it('adds a new story to the target and leaves the other entry’s story alone', async () => {
    const e1 = await make(b, { name: 'Has The Story' });
    const story = (
      await b.ok<{ id: string }>(
        b.post(`/api/entities/${e1}/stories`, { date: '2025-05-05', text: 'The original text.' }),
        201,
      )
    ).id;
    const t = await make(b, { name: 'Target Entry' });
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          name: 'Target Entry',
          stories: [{ id: story, date: '2025-06-06', text: 'Overwrite attempt.' }],
        },
      ],
    });
    await importOk(
      b,
      zip,
      { decisions: { [i]: { action: 'merge', into: t, prefer: 'theirs' } } },
      false,
    );
    const db = s.ctx.db;
    expect(
      await db.row(db.select().from(entityStories).where(eq(entityStories.id, story))),
    ).toMatchObject({
      entity_id: e1,
      date: '2025-05-05',
      text: 'The original text.',
    });
    const mine = await db.rows(
      db.select().from(entityStories).where(eq(entityStories.entity_id, t)),
    );
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ text: 'Overwrite attempt.', date: '2025-06-06' });
    expect(mine[0]?.id).not.toBe(story);
  });
});

describe('a photo file two accounts hold', () => {
  it('stays for the other holder when one reading, then one account, is purged; goes when the last row goes', async () => {
    // Cy has a reading with a photo; Bea imports it: the same file, a row of each
    const cEntity = await make(cy, { name: 'Cy Subject' });
    const cReading = (
      await cy.ok<ReadingDetail>(
        cy.post('/api/readings', threeCard({ querent: { type: 'entity', id: cEntity } })),
        201,
      )
    ).reading.id;
    await upload(cy, cReading, 5);
    const sha = (
      await s.ctx.db.row(
        s.ctx.db.select().from(attachments).where(eq(attachments.owner_id, cReading)),
      )
    )?.sha256 as string;
    const path = attachmentPath(s.ctx, sha, 'webp');
    expect(existsSync(path)).toBe(true);
    const zip = await exportZip(cy, cEntity);
    const before = new Set(
      (
        await s.ctx.db.rows(
          s.ctx.db.select().from(attachments).where(eq(attachments.user_id, b.userId)),
        )
      ).map((x) => x.id),
    );
    const done = await importOk(b, zip, {}, false);
    expect(done.committed).toMatchObject({ readings_imported: 1, attachments_added: 1 });
    const rows = await s.ctx.db.rows(
      s.ctx.db.select().from(attachments).where(eq(attachments.sha256, sha)),
    );
    expect(rows.map((r) => r.user_id).sort()).toEqual([b.userId, cy.userId].sort());
    const mine = rows.find((r) => r.user_id === b.userId);
    expect(before.has(mine?.id as string)).toBe(false);

    // Cy purges the reading: the file is still referenced by Bea's row
    await cy.ok(cy.delete(`/api/readings/${cReading}`));
    const short = cReading.slice(0, 8);
    await cy.ok(cy.post(`/api/readings/${cReading}/purge`, { confirm: short }));
    expect(
      await s.ctx.db.rows(s.ctx.db.select().from(attachments).where(eq(attachments.sha256, sha))),
    ).toHaveLength(1);
    expect(existsSync(path)).toBe(true);
    const served = await b.get(`/api/attachments/${mine?.id}`);
    expect(served.status).toBe(200);
    expect(new Uint8Array(await served.arrayBuffer()).length).toBeGreaterThan(0);

    // and the whole of Cy's account
    await purgeAccount(s.ctx, cy.userId, { by: aId });
    expect(existsSync(path)).toBe(true);
    expect((await b.get(`/api/attachments/${mine?.id}`)).status).toBe(200);

    // the last row goes: the file goes with it
    const bReading = mine?.owner_id as string;
    await b.ok(b.delete(`/api/readings/${bReading}`));
    await b.ok(b.post(`/api/readings/${bReading}/purge`, { confirm: bReading.slice(0, 8) }));
    expect(
      await s.ctx.db.rows(
        s.ctx.db
          .select()
          .from(attachments)
          .where(inArray(attachments.sha256, [sha])),
      ),
    ).toHaveLength(0);
    expect(existsSync(path)).toBe(false);
  });
});
