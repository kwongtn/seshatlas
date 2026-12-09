// sqlite-only: raw SQLite handle (sqliteClient)
// Entity-transfer import, the hardening round (ET.2 review): P10 for agent texts, a refusal of consent that survives, no client
// sessions, photos that are stored as an upload is stored, the files of a failed commit, and a reader that lets the server breathe.
import { existsSync, statSync } from 'node:fs';
import { newId } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attachmentPath } from '../../attachments/files.js';
import { reencode } from '../../attachments/image.js';
import type { Exec } from '../../db/exec.js';
import {
  attachments,
  consentRecords,
  entities,
  interpretations,
  readings,
} from '../../db/schema.js';
import { sqliteClient } from '../../db/sqlite.js';
import { type TestClient, type TestServer, testServer } from '../../test/harness.js';
import { dump, importOk, importZip, photo, sha, transferZip, tree } from './testing.js';
import { readTransferZip } from './zip-read.js';

let s: TestServer;
let c: TestClient;
let g: TestClient & { readonly userId: string };
let uid: string;

const row = async (id: string) =>
  await s.ctx.db.row(s.ctx.db.select().from(entities).where(eq(entities.id, id)));
const merge = (into: string, prefer: 'mine' | 'theirs' = 'mine') => ({
  action: 'merge',
  into,
  prefer,
});
const make = async (cl: TestClient, body: Record<string, unknown>) =>
  (await cl.ok<{ id: string }>(cl.post('/api/entities', { type: 'person', ...body }), 201)).id;
const professional = async (cl: TestClient, enabled: boolean) => {
  const settings = await cl.ok<Record<string, unknown>>(cl.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = settings;
  await cl.ok(
    cl.put('/api/settings', {
      ...doc,
      professional: { enabled, practitioner_name: null, disclaimers: [] },
    }),
  );
};
const tickWhile = async <T>(work: () => Promise<T>) => {
  let ticks = 0;
  let stop = false;
  const spin = () => {
    if (stop) return;
    ticks++;
    setImmediate(spin);
  };
  spin();
  try {
    return { out: await work(), ticks };
  } finally {
    stop = true;
  }
};

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  c = s.client;
  await c.setup('Ada');
  uid = sqliteClient(s.ctx.db)
    .prepare('SELECT id FROM users ORDER BY created_at LIMIT 1')
    .pluck()
    .get() as string;
  g = await s.addUser({ name: 'Gil' });
}, 60_000);
afterAll(() => s.close());

describe('P10: a text an agent wrote arrives pending', () => {
  it('whatever the file says: accepted, rejected, any channel; a person’s own text is left alone', async () => {
    const i = newId();
    const rid = newId();
    const ids = {
      human: newId(),
      agentAccepted: newId(),
      agentRejected: newId(),
      agentPending: newId(),
      agentManual: newId(),
    };
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Agent Texts' }],
      readings: [
        {
          id: rid,
          querent: { type: 'entity', id: i },
          interpretations: [
            { id: ids.human, status: 'accepted' },
            { id: ids.agentAccepted, status: 'accepted', channel: 'mcp', llm: true },
            { id: ids.agentRejected, status: 'rejected', channel: 'paste', llm: true },
            { id: ids.agentPending, status: 'pending', channel: 'mcp', llm: true },
            { id: ids.agentManual, status: 'accepted', channel: 'manual', llm: true },
          ],
        },
      ],
    });
    const dry = await importOk(c, zip);
    expect(dry.issues).toContainEqual({
      code: 'AGENT_TEXT_PENDING',
      severity: 'warning',
      params: { count: 4, changed: 3 },
    });
    const done = await importOk(c, zip, {}, false);
    expect(done.issues).toContainEqual({
      code: 'AGENT_TEXT_PENDING',
      severity: 'warning',
      params: { count: 4, changed: 3 },
    });
    const rows = await s.ctx.db.rows(
      s.ctx.db.select().from(interpretations).where(eq(interpretations.reading_id, rid)),
    );
    const by = (id: string) => rows.find((r) => r.id === id);
    expect(by(ids.human)).toMatchObject({ status: 'accepted', author_type: 'human' });
    for (const id of [ids.agentAccepted, ids.agentRejected, ids.agentPending, ids.agentManual])
      expect(by(id), id).toMatchObject({
        status: 'pending',
        author_type: 'llm',
        status_changed_at: null,
      });
    // and nothing of an agent reaches a read surface
    const d = await c.ok<{ interpretations: { id: string }[] }>(c.get(`/api/readings/${rid}`));
    expect(d.interpretations.map((x) => x.id)).toEqual([ids.human]);
  });

  it('says nothing when there is no agent text', async () => {
    const i = newId();
    const dry = await importOk(
      c,
      transferZip({
        root: i,
        entities: [{ id: i, name: 'Human Texts' }],
        readings: [
          { id: newId(), querent: { type: 'entity', id: i }, interpretations: [{ id: newId() }] },
        ],
      }),
    );
    expect(dry.issues.map((x) => x.code)).not.toContain('AGENT_TEXT_PENDING');
  });
});

describe('a refusal of consent', () => {
  const REFUSAL = {
    llm_export: false,
    redaction_min: 'strip',
    recorded_at: '2026-09-01T10:00:00+08:00',
    note: 'said no',
  };

  it('is kept as the current consent; a grant is reset', async () => {
    const refuser = newId();
    const granter = newId();
    const zip = transferZip({
      root: refuser,
      entities: [
        {
          id: refuser,
          name: 'Refuser',
          consent: REFUSAL,
          consents: [{ id: newId(), llm_export: false, note: 'said no' }],
        },
        {
          id: granter,
          name: 'Granter',
          consent: { llm_export: true, recorded_at: '2026-09-01T10:00:00+08:00' },
          consents: [{ id: newId(), llm_export: true }],
        },
      ],
    });
    const dry = await importOk(c, zip);
    expect(dry.entities[0]?.issues).toContainEqual({
      code: 'CONSENT_REFUSAL_KEPT',
      severity: 'info',
    });
    expect(dry.entities[0]?.issues.map((x) => x.code)).not.toContain('CONSENT_RESET');
    expect(dry.entities[1]?.issues).toContainEqual({
      code: 'CONSENT_RESET',
      severity: 'warning',
      params: { records: 1 },
    });
    expect(dry.entities[1]?.issues.map((x) => x.code)).not.toContain('CONSENT_REFUSAL_KEPT');
    await importOk(c, zip, {}, false);
    expect((await row(refuser))?.consent).toEqual(REFUSAL);
    expect((await row(granter))?.consent).toBeNull();
    // the history is carried for both
    expect(
      await s.ctx.db.rows(
        s.ctx.db.select().from(consentRecords).where(eq(consentRecords.entity_id, refuser)),
      ),
    ).toHaveLength(1);
    // the entry that refused is not exportable to a model here
    const view = await c.ok<{ entity: { consent: unknown } }>(c.get(`/api/entities/${refuser}`));
    expect(view.entity.consent).toMatchObject({ llm_export: false });
  });

  it('survives a client dropped for want of Professional, and is found in the history when the current consent is missing', async () => {
    await professional(c, false);
    const client = newId();
    const histOnly = newId();
    const zip = transferZip({
      root: client,
      entities: [
        {
          id: client,
          name: 'Dropped Client',
          is_client: true,
          privacy_class: 'client',
          client: {
            contact: null,
            preferred_language: null,
            intake_notes: 'n',
            referral_source: null,
            purge_after_months: null,
          },
          consent: REFUSAL,
        },
        {
          id: histOnly,
          name: 'History Only',
          consents: [
            {
              id: newId(),
              llm_export: false,
              note: 'old no',
              created_at: '2026-08-01T10:00:00+08:00',
            },
          ],
        },
      ],
    });
    const dry = await importOk(c, zip);
    expect(dry.entities[0]?.issues.map((x) => x.code)).toEqual(
      expect.arrayContaining(['CLIENT_NOT_IMPORTED', 'CONSENT_REFUSAL_KEPT']),
    );
    await importOk(c, zip, {}, false);
    expect(await row(client)).toMatchObject({ is_client: false, client: null, consent: REFUSAL });
    expect((await row(histOnly))?.consent).toMatchObject({ llm_export: false, note: 'old no' });
  });

  it('a merge never changes the target’s consent, a refusal in the file included', async () => {
    const t = await make(c, { name: 'Target Consent' });
    await c.ok(c.post(`/api/entities/${t}/consent`, { llm_export: true }), 201);
    const before = (await row(t))?.consent;
    expect(before).toMatchObject({ llm_export: true });
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Target Consent', consent: REFUSAL }],
    });
    await importOk(c, zip, { decisions: { [i]: merge(t, 'theirs') } }, false);
    expect((await row(t))?.consent).toEqual(before);
  });
});

describe('client sessions never travel', () => {
  it('a session reading in the file is left out and counted, whatever else is true of it', async () => {
    const i = newId();
    const session = {
      duration_min: 30,
      mode: 'online',
      fee: null,
      currency: null,
      booking_ref: null,
      client_visible_summary: 'for the client',
    };
    const sid = newId();
    const plain = newId();
    const bytes = await photo(31);
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Session Client' }],
      readings: [
        {
          id: sid,
          querent: { type: 'entity', id: i },
          front: { kind: 'session', session },
          photos: [{ id: newId(), bytes }],
        },
        { id: plain, querent: { type: 'entity', id: i } },
      ],
    });
    const dry = await importOk(c, zip);
    expect(dry.readings).toEqual({ in_zip: 2, to_import: 1, already_here: 0, unresolved: 0 });
    expect(dry.issues).toContainEqual({
      code: 'SESSIONS_NOT_IMPORTED',
      severity: 'warning',
      params: { count: 1 },
    });
    expect(dry.blocking).toBe(false);
    expect(dry.attachments).toEqual({ count: 0, bytes: 0 });
    await importOk(c, zip, {}, false);
    expect(
      await s.ctx.db.row(s.ctx.db.select().from(readings).where(eq(readings.id, sid))),
    ).toBeUndefined();
    expect(
      await s.ctx.db.row(s.ctx.db.select().from(readings).where(eq(readings.id, plain))),
    ).toMatchObject({
      kind: 'reading',
    });
    expect(
      (
        await s.ctx.db.rows(s.ctx.db.select().from(attachments).where(eq(attachments.user_id, uid)))
      ).some((a) => a.owner_id === sid),
    ).toBe(false);
  });
});

describe('photos', () => {
  const gps = () =>
    sharp({ create: { width: 20, height: 14, channels: 3, background: { r: 90, g: 5, b: 7 } } })
      .jpeg()
      .withExif({
        IFD0: { Make: 'Canary Camera' },
        IFD3: {
          GPSLatitudeRef: 'N',
          GPSLatitude: '3/1 7/1 0/1',
          GPSLongitudeRef: 'E',
          GPSLongitude: '101/1 41/1 0/1',
        },
      })
      .toBuffer();

  it('the dry run decodes them and writes nothing; the commit stores the re-encoded file and the row follows its hash', async () => {
    const i = newId();
    const rid = newId();
    const photoId = newId();
    const jpeg = await gps();
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Photo Person' }],
      readings: [
        {
          id: rid,
          querent: { type: 'entity', id: i },
          photos: [
            // the record claims it is stripped, small and a plain file
            { id: photoId, bytes: jpeg, mime: 'image/jpeg', ext: 'jpg', size: 3 },
            { id: newId(), bytes: html, mime: 'image/webp' },
          ],
        },
      ],
    });
    const before = { rows: await dump(s), files: tree(s) };
    const dry = await importOk(c, zip);
    expect({ rows: await dump(s), files: tree(s) }).toEqual(before);
    expect(dry.attachments.count).toBe(1);
    expect(dry.issues).toContainEqual({
      code: 'PHOTO_SKIPPED',
      severity: 'warning',
      params: { count: 1 },
    });
    expect(dry.readings.to_import).toBe(1);

    const done = await importOk(c, zip, {}, false);
    expect(done.committed).toMatchObject({ readings_imported: 1, attachments_added: 1 });
    const rows = await s.ctx.db.rows(
      s.ctx.db
        .select()
        .from(attachments)
        .where(and(eq(attachments.owner_id, rid), eq(attachments.user_id, uid))),
    );
    expect(rows).toHaveLength(1);
    const a = rows[0];
    const out = (await reencode(Buffer.from(jpeg), false)).data;
    expect(a).toMatchObject({
      id: photoId,
      mime: 'image/webp',
      ext: 'webp',
      width: 20,
      height: 14,
      exif_stripped: true,
      sha256: sha(out),
      bytes: out.length,
    });
    const path = attachmentPath(s.ctx, a?.sha256 as string, 'webp');
    expect(existsSync(path)).toBe(true);
    expect(statSync(path).size).toBe(a?.bytes);
    expect(existsSync(attachmentPath(s.ctx, sha(jpeg), 'jpg'))).toBe(false);
    // the file served has no EXIF and no word of the camera
    const served = Buffer.from(await (await c.get(`/api/attachments/${photoId}`)).arrayBuffer());
    expect((await sharp(served).metadata()).exif).toBeUndefined();
    expect(served.includes('Canary')).toBe(false);
  });
});

describe('readings left out', () => {
  it('their photos are not decoded and say nothing', async () => {
    const i = newId();
    const html = new TextEncoder().encode('<html></html>');
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'No Readings' }],
      readings: [
        { id: newId(), querent: { type: 'entity', id: i }, photos: [{ id: newId(), bytes: html }] },
      ],
    });
    const dry = await importOk(c, zip, { readings: 'skip' });
    expect(dry.issues).toEqual([]);
    expect(dry.attachments).toEqual({ count: 0, bytes: 0 });
    expect(dry.readings.to_import).toBe(0);
  });
});

describe('the files of a commit', () => {
  /** A commit whose transaction fails after its last write, with `before` run first (as another request could). */
  async function failing(go: () => Promise<Response>, before: () => unknown = () => undefined) {
    const db = s.ctx.db;
    const original = db.tx.bind(db);
    (db as unknown as { tx: unknown }).tx = async (
      fn: (tx: Exec) => Promise<unknown>,
      opts?: Parameters<typeof original>[1],
    ) => {
      (db as unknown as { tx: unknown }).tx = original;
      await before();
      return await original(async (tx) => {
        await fn(tx);
        throw new Error('boom');
      }, opts);
    };
    try {
      return await go();
    } finally {
      (db as unknown as { tx: unknown }).tx = original;
    }
  }
  const zipWith = async (n: number) => {
    const i = newId();
    const bytes = await photo(n);
    const out = (await reencode(Buffer.from(bytes), false)).data;
    return {
      zip: transferZip({
        root: i,
        entities: [{ id: i, name: `Files ${n}` }],
        readings: [
          { id: newId(), querent: { type: 'entity', id: i }, photos: [{ id: newId(), bytes }] },
        ],
      }),
      path: attachmentPath(s.ctx, sha(out), 'webp'),
      sha: sha(out),
    };
  };

  it('a failed commit removes the file it created, unless a row of any account uses it by then', async () => {
    const lone = await zipWith(71);
    expect((await failing(() => importZip(c, lone.zip, {}, false))).status).toBe(500);
    expect(existsSync(lone.path)).toBe(false);

    const claimed = await zipWith(72);
    const res = await failing(
      () => importZip(c, claimed.zip, {}, false),
      () => {
        // another account's photo row claims the same file after it was written
        sqliteClient(s.ctx.db)
          .prepare(
            "INSERT INTO attachments (id, user_id, owner_type, owner_id, kind, mime, bytes, sha256, ext, width, height, caption, exif_stripped, created_at, deleted_at) VALUES (?, ?, 'entity', ?, 'photo', 'image/webp', 1, ?, 'webp', 1, 1, NULL, 1, 'x', NULL)",
          )
          .run(newId(), g.userId, newId(), claimed.sha);
      },
    );
    expect(res.status).toBe(500);
    expect(existsSync(claimed.path)).toBe(true);
  });

  it('writes a file that is already there too, as an upload does, so the time taken says nothing about who holds the bytes', async () => {
    const one = await zipWith(73);
    await importOk(c, one.zip, {}, false);
    const first = statSync(one.path);
    // the same photo in another file: the store is written again (a new inode replaces the old one)
    const i = newId();
    const bytes = await photo(73);
    const again = transferZip({
      root: i,
      entities: [{ id: i, name: 'Same Photo Again' }],
      readings: [
        { id: newId(), querent: { type: 'entity', id: i }, photos: [{ id: newId(), bytes }] },
      ],
    });
    await importOk(c, again, {}, false);
    expect(statSync(one.path).ino).not.toBe(first.ino);
    expect(existsSync(one.path)).toBe(true);
  });
});

describe('a reader that lets the server breathe', () => {
  it('gives the event loop a turn between files', async () => {
    const root = newId();
    const entityIds = Array.from({ length: 40 }, () => newId());
    const zip = transferZip({
      root,
      entities: [
        { id: root, name: 'Many Files' },
        ...entityIds.map((id, k) => ({ id, name: `Bring ${k}` })),
      ],
      readings: Array.from({ length: 20 }, () => ({
        id: newId(),
        querent: { type: 'entity' as const, id: root },
      })),
    });
    const { ticks } = await tickWhile(() => readTransferZip(zip));
    // 41 entity files and 20 readings: the loop was served about once for each
    expect(ticks).toBeGreaterThanOrEqual(61);
  });

  it('refuses a cast nested 300 levels down instead of storing what no export could write again', async () => {
    let deep: unknown = 1;
    for (let k = 0; k < 300; k++) deep = { n: deep };
    const i = newId();
    const res = await importZip(
      c,
      transferZip({
        root: i,
        entities: [{ id: i, name: 'Deep' }],
        readings: [{ id: newId(), querent: { type: 'entity', id: i }, front: { cast: deep } }],
      }),
      {},
      false,
    );
    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('TRANSFER_INVALID');
    expect(await row(i)).toBeUndefined();
  });
});
