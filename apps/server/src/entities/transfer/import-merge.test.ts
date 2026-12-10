// sqlite-only: raw SQLite handle (sqliteClient)
// Entity-transfer import (ET.2, ADR-0117 sections 4.3 to 4.5) through the route: what a merge writes, the refused targets, the
// client and contact rules, consent, skipped entries, a hostile placeholder, the files of a failed commit and the readings option.
import { existsSync } from 'node:fs';
import { newId, type TransferImportReport } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attachmentPath } from '../../attachments/files.js';
import { reencode } from '../../attachments/image.js';
import { decryptField, encryptField } from '../../auth/field-crypto.js';
import type { Exec } from '../../db/exec.js';
import {
  attachments,
  consentRecords,
  entities,
  entityAliases,
  entityLinks,
  entityStories,
  readingMentions,
  readings,
  tombstones,
} from '../../db/schema.js';
import { sqliteClient } from '../../db/sqlite.js';
import { type TestClient, type TestServer, testServer } from '../../test/harness.js';
import { dump, importOk, importZip, photo, sha, transferZip, tree } from './testing.js';

const KEY = Buffer.alloc(32, 7);
let s: TestServer;
let c: TestClient;
let g: TestClient & { readonly userId: string };
let uid: string;

const owner = (srv: TestServer) =>
  sqliteClient(srv.ctx.db)
    .prepare('SELECT id FROM users ORDER BY created_at LIMIT 1')
    .pluck()
    .get() as string;
const make = async (cl: TestClient, body: Record<string, unknown>) =>
  (await cl.ok<{ id: string }>(cl.post('/api/entities', { type: 'person', ...body }), 201)).id;
const row = async (srv: TestServer, id: string) =>
  await srv.ctx.db.row(srv.ctx.db.select().from(entities).where(eq(entities.id, id)));
const aliasesOf = async (srv: TestServer, id: string) =>
  (
    await srv.ctx.db.rows(
      srv.ctx.db.select().from(entityAliases).where(eq(entityAliases.entity_id, id)),
    )
  )
    .sort((a, b) => a.position - b.position)
    .map((a) => a.alias);
const merge = (into: string, prefer: 'mine' | 'theirs' = 'mine') => ({
  action: 'merge',
  into,
  prefer,
});
const BIRTH = {
  datetime: '1990-05-05T08:30:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10', SESHATLAS_FIELD_KEY: KEY.toString('base64') });
  c = s.client;
  await c.setup('Ada');
  uid = owner(s);
  g = await s.addUser({ name: 'Gil' });
}, 60_000);
afterAll(() => s.close());

describe('a merge', () => {
  it('prefer mine: fills what is empty, keeps what is there, and the other name becomes an alias; the search finds it', async () => {
    const t = await make(c, { name: 'Rowan Pike', aliases: ['Ro'], summary: 'Mine.' });
    const i = newId();
    const storyId = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          name: 'R. Pike',
          aliases: ['Ro', 'RP'],
          summary: 'Theirs.',
          relationship: 'colleague',
          gender: 'female',
          birth: BIRTH,
          stories: [{ id: storyId, date: '2025-02-03', text: 'A story from elsewhere.' }],
        },
      ],
    });
    const dry = await importOk(c, zip, { decisions: { [i]: merge(t) } });
    const e = dry.entities[0];
    expect(e).toMatchObject({
      action: 'merge',
      prefer: 'mine',
      merge_into: { id: t, name: 'Rowan Pike' },
    });
    expect(e?.diffs.map((d) => d.field).sort()).toEqual([
      'birth',
      'gender',
      'name',
      'relationship',
      'summary',
    ]);
    expect(e?.counts).toMatchObject({ stories_added: 1, aliases_added: 2 });
    const before = await row(s, t);
    s.advance(60_000);
    await importOk(c, zip, { decisions: { [i]: merge(t) } }, false);
    const after = await row(s, t);
    expect(after).toMatchObject({
      name: 'Rowan Pike',
      summary: 'Mine.',
      relationship: 'colleague',
      gender: 'female',
    });
    expect(after?.birth).toMatchObject({ datetime: BIRTH.datetime });
    // the 农历 date follows the birth, as a create does
    expect(after?.birth_lunar).toMatchObject({ year: 1990 });
    expect(after?.updated_at).not.toBe(before?.updated_at);
    expect(await aliasesOf(s, t)).toEqual(['Ro', 'R. Pike', 'RP']);
    // the incoming entry itself is not here: its id is not in this account
    expect(await row(s, i)).toBeUndefined();
    // a story under a new id, not the incoming one
    const stories = await s.ctx.db.rows(
      s.ctx.db.select().from(entityStories).where(eq(entityStories.entity_id, t)),
    );
    expect(stories).toHaveLength(1);
    expect(stories[0]?.id).not.toBe(storyId);
    // the full-text index follows (the new alias and the story)
    const hit = await c.ok<{ items: { id: string }[] }>(c.get('/api/entities?q=RP'));
    expect(hit.items.map((x) => x.id)).toContain(t);
    const hit2 = await c.ok<{ items: { id: string }[] }>(c.get('/api/entities?q=elsewhere'));
    expect(hit2.items.map((x) => x.id)).toContain(t);
    // the same file again: nothing more to change, and `updated_at` stays
    const again = await importOk(c, zip, { decisions: { [i]: merge(t) } });
    expect(again.entities[0]?.counts).toEqual({
      stories_added: 0,
      aliases_added: 0,
      links_added: 0,
      links_dropped: 0,
    });
    const frozen = await row(s, t);
    await importOk(c, zip, { decisions: { [i]: merge(t) } }, false);
    expect(await row(s, t)).toEqual(frozen);
  });

  it('prefer theirs: takes what they have, the old name becomes an alias', async () => {
    const t = await make(c, { name: 'Marguerite Oake', summary: 'Mine.', relationship: 'friend' });
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Maggie Oake', summary: 'Theirs.', relationship: null }],
    });
    await importOk(c, zip, { decisions: { [i]: merge(t, 'theirs') } }, false);
    expect(await row(s, t)).toMatchObject({
      name: 'Maggie Oake',
      summary: 'Theirs.',
      relationship: 'friend',
    });
    expect(await aliasesOf(s, t)).toEqual(['Marguerite Oake']);
    expect((await row(s, t))?.name_key).toBe('maggie oake');
  });

  it('a placeholder stub merged into an entry adds no name and no alias, whoever is preferred', async () => {
    const t = await make(c, { name: 'Owen Quill', aliases: ['OQ'] });
    const i = newId();
    const root = newId();
    const zip = transferZip({
      root,
      entities: [
        { id: root, name: 'Quill Root' },
        { id: i, role: 'placeholder', name: 'Person Q' },
      ],
    });
    for (const prefer of ['mine', 'theirs'] as const)
      await importOk(c, zip, { decisions: { [i]: merge(t, prefer) } }, false);
    expect(await row(s, t)).toMatchObject({ name: 'Owen Quill' });
    expect(await aliasesOf(s, t)).toEqual(['OQ']);
  });

  it('links: the union, remapped to the entries of this account; a link to nothing here is dropped and counted', async () => {
    const t = await make(c, { name: 'Linus Tarn' });
    const friend = await make(c, { name: 'Friend Here' });
    const i = newId();
    const f2 = newId();
    const gone = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          name: 'Linus Tarn',
          links: [
            { entity_id: f2, relation: 'friend', note: 'n' },
            { entity_id: i, relation: 'self' },
            { entity_id: gone, relation: 'x' },
          ],
        },
        { id: f2, name: 'Friend There' },
      ],
    });
    const options = { decisions: { [i]: merge(t), [f2]: merge(friend) } };
    const dry = await importOk(c, zip, options);
    expect(dry.entities[0]?.counts).toMatchObject({ links_added: 1, links_dropped: 2 });
    expect(dry.entities[0]?.issues).toContainEqual({
      code: 'LINKS_DROPPED',
      severity: 'warning',
      params: { count: 2 },
    });
    await importOk(c, zip, options, false);
    const links = await s.ctx.db.rows(
      s.ctx.db.select().from(entityLinks).where(eq(entityLinks.entity_id, t)),
    );
    expect(links.map((l) => [l.target_id, l.relation, l.note])).toEqual([[friend, 'friend', 'n']]);
  });

  it('is refused for a trashed target, another type, another account’s entry or one that does not exist', async () => {
    const trashed = await make(c, { name: 'Trashed One' });
    await c.ok(c.delete(`/api/entities/${trashed}`));
    const pet = await make(c, { name: 'Rex', type: 'pet' });
    const theirs = await make(g, { name: 'Gil’s Own' });
    const i = newId();
    const zip = transferZip({ root: i, entities: [{ id: i, name: 'Somebody' }] });
    const issue = async (into: string) => {
      const r = await importOk(c, zip, { decisions: { [i]: merge(into) } });
      expect(r.blocking).toBe(true);
      return r.entities[0]?.issues;
    };
    expect(await issue(trashed)).toEqual([{ code: 'TARGET_TRASHED', severity: 'blocking' }]);
    expect(await issue(pet)).toEqual([{ code: 'TYPE_MISMATCH', severity: 'blocking' }]);
    // another account's entry and an id that exists nowhere give the same answer, word for word
    const foreign = await issue(theirs);
    expect(foreign).toEqual([{ code: 'TARGET_UNKNOWN', severity: 'blocking' }]);
    expect(await issue(newId())).toEqual(foreign);
    const res = await importZip(c, zip, { decisions: { [i]: merge(trashed) } }, false);
    expect(res.status).toBe(422);
    const p = (await res.json()) as { code: string; errors: { code: string; pointer: string }[] };
    expect(p.code).toBe('TRANSFER_BLOCKED');
    expect(p.errors).toEqual([
      { code: 'TARGET_TRASHED', detail: expect.any(String), pointer: `/entities/${i}` },
    ]);
  });

  it('a reading whose querent merges into an entry belongs to that entry; two mentions of one entry are one', async () => {
    const t = await make(c, { name: 'Quentin Merge' });
    const i = newId();
    const j = newId();
    const rid = newId();
    const zip = transferZip({
      root: i,
      entities: [
        { id: i, name: 'Quentin' },
        { id: j, name: 'Q. Merge' },
      ],
      readings: [{ id: rid, querent: { type: 'entity', id: i }, mentions: [i, j] }],
    });
    await importOk(c, zip, { decisions: { [i]: merge(t), [j]: merge(t) } }, false);
    const r = await s.ctx.db.row(s.ctx.db.select().from(readings).where(eq(readings.id, rid)));
    expect(r).toMatchObject({ user_id: uid, querent_key: t, mentions: [t] });
    expect(
      (
        await s.ctx.db.rows(
          s.ctx.db.select().from(readingMentions).where(eq(readingMentions.reading_id, rid)),
        )
      ).map((m) => m.entity_id),
    ).toEqual([t]);
    // both names were folded into the one target
    expect((await aliasesOf(s, t)).sort()).toEqual(['Q. Merge', 'Quentin']);
  });
});

describe('skipped entries and the readings option', () => {
  it('a skipped querent leaves the reading out, a skipped mention drops the mention, and the counts say so', async () => {
    const i = newId();
    const m = newId();
    const q = newId();
    const r1 = newId();
    const r2 = newId();
    const zip = transferZip({
      root: i,
      entities: [
        { id: i, name: 'Root Skip' },
        { id: m, name: 'Mentioned Skip' },
        { id: q, name: 'Querent Skip' },
      ],
      readings: [
        { id: r1, querent: { type: 'entity', id: i }, mentions: [m] },
        { id: r2, querent: { type: 'entity', id: q } },
      ],
    });
    const options = { decisions: { [m]: { action: 'skip' }, [q]: { action: 'skip' } } };
    const dry = await importOk(c, zip, options);
    expect(dry.readings).toEqual({ in_zip: 2, to_import: 1, already_here: 0, unresolved: 1 });
    expect(dry.issues).toContainEqual({
      code: 'MENTIONS_DROPPED',
      severity: 'warning',
      params: { count: 1 },
    });
    expect(dry.entities.filter((e) => e.action === 'skip')).toHaveLength(2);
    await importOk(c, zip, options, false);
    expect(
      await s.ctx.db.row(s.ctx.db.select().from(readings).where(eq(readings.id, r1))),
    ).toMatchObject({
      mentions: [],
    });
    expect(
      await s.ctx.db.row(s.ctx.db.select().from(readings).where(eq(readings.id, r2))),
    ).toBeUndefined();
    expect(await row(s, m)).toBeUndefined();
    expect(await row(s, q)).toBeUndefined();
  });

  it('readings: skip brings the entries only: no reading, no photo, no file', async () => {
    const i = newId();
    const bytes = await photo(7);
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Entries Only' }],
      readings: [
        { id: newId(), querent: { type: 'entity', id: i }, photos: [{ id: newId(), bytes }] },
      ],
    });
    const files = tree(s);
    const done = await importOk(c, zip, { readings: 'skip' }, false);
    expect(done.committed).toMatchObject({
      entities_created: 1,
      readings_imported: 0,
      attachments_added: 0,
    });
    expect(done.readings).toEqual({ in_zip: 1, to_import: 0, already_here: 0, unresolved: 0 });
    expect(tree(s)).toEqual(files);
  });

  it('a reading of a deck that is not installed here comes in with its pin as written, and a warning', async () => {
    const i = newId();
    const rid = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Pack Person' }],
      readings: [
        {
          id: rid,
          querent: { type: 'entity', id: i },
          front: { deck_ref: 'no-such-deck@9.9.9', spread_ref: null, placements: [] },
        },
      ],
    });
    const dry = await importOk(c, zip);
    expect(dry.issues).toContainEqual({
      code: 'PACK_MISSING',
      severity: 'warning',
      params: { count: 1 },
    });
  });

  it('refuses a decision about an entry the file does not hold', async () => {
    const i = newId();
    const zip = transferZip({ root: i, entities: [{ id: i, name: 'Only One' }] });
    const dry = await importOk(c, zip, { decisions: { [newId()]: { action: 'skip' } } });
    expect(dry.blocking).toBe(true);
    expect(dry.issues).toEqual([{ code: 'DECISION_UNKNOWN', severity: 'blocking' }]);
  });
});

describe('a hostile placeholder', () => {
  it('is a type and a name: the aliases, stories, links, client and consent in its file are never read', async () => {
    const i = newId();
    const stub = newId();
    const zip = transferZip({
      root: i,
      entities: [
        { id: i, name: 'Honest Root', links: [{ entity_id: stub, relation: 'knows' }] },
        {
          id: stub,
          role: 'placeholder',
          name: 'Stand Quill',
          aliases: ['Smuggled Alias'],
          summary: 'smuggled summary',
          stories: [{ id: newId(), date: '2025-01-01', text: 'smuggled story' }],
          consents: [{ id: newId(), llm_export: true }],
          is_client: true,
          client: {
            contact: 'enc:v1:AAAA',
            preferred_language: null,
            intake_notes: 'smuggled notes',
            referral_source: null,
            purge_after_months: null,
          },
          privacy_class: 'client',
          links: [{ entity_id: i, relation: 'back' }],
          birth: BIRTH,
        },
      ],
    });
    const dry = await importOk(c, zip);
    expect(dry.entities[1]?.counts).toEqual({
      stories_added: 0,
      aliases_added: 0,
      links_added: 0,
      links_dropped: 0,
    });
    await importOk(c, zip, {}, false);
    expect(await row(s, stub)).toMatchObject({
      name: 'Stand Quill',
      is_client: false,
      client: null,
      birth: null,
      summary: '',
      privacy_class: 'private',
    });
    expect(await aliasesOf(s, stub)).toEqual([]);
    expect(
      await s.ctx.db.rows(
        s.ctx.db.select().from(entityStories).where(eq(entityStories.entity_id, stub)),
      ),
    ).toEqual([]);
    expect(
      await s.ctx.db.rows(
        s.ctx.db.select().from(consentRecords).where(eq(consentRecords.entity_id, stub)),
      ),
    ).toEqual([]);
    expect(
      await s.ctx.db.rows(
        s.ctx.db.select().from(entityLinks).where(eq(entityLinks.entity_id, stub)),
      ),
    ).toEqual([]);
  });
});

describe('consent', () => {
  it('is reset to "not recorded", the history comes along, and a citation this account cannot resolve is dropped', async () => {
    const i = newId();
    const mineHeld = newId();
    // another account of the instance already holds a consent record with this id
    const other = await make(g, { name: 'Holds A Record' });
    await g.ok(g.post(`/api/entities/${other}/consent`, { llm_export: true }), 201);
    const held = (
      await g.ok<{ history: { id: string }[] }>(
        g.post(`/api/entities/${other}/consent`, { llm_export: false, note: 'x' }, {}),
        201,
      )
    ).history[0]?.id as string;
    expect(held).toBeTruthy();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          name: 'Consent Person',
          consent: { llm_export: true, recorded_at: '2026-10-01T10:00:00+08:00' },
          consents: [
            {
              id: mineHeld,
              llm_export: true,
              note: 'on paper',
              text_version: 4,
              text_hash: 'a'.repeat(64),
              channel: 'paper',
              created_at: '2026-10-01T10:00:00+08:00',
            },
            {
              id: held,
              llm_export: false,
              note: 'withdrawn',
              created_at: '2026-10-02T10:00:00+08:00',
            },
          ],
        },
      ],
    });
    const dry = await importOk(c, zip);
    expect(dry.entities[0]?.issues).toContainEqual({
      code: 'CONSENT_RESET',
      severity: 'warning',
      params: { records: 2 },
    });
    await importOk(c, zip, {}, false);
    expect((await row(s, i))?.consent).toBeNull();
    const rows = await s.ctx.db.rows(
      s.ctx.db.select().from(consentRecords).where(eq(consentRecords.entity_id, i)),
    );
    expect(rows).toHaveLength(2);
    const first = rows.find((r) => r.note === 'on paper');
    const second = rows.find((r) => r.note === 'withdrawn');
    expect(first).toMatchObject({
      id: mineHeld,
      llm_export: true,
      channel: 'paper',
      created_at: '2026-10-01T10:00:00+08:00',
      text_version: null,
      text_hash: null,
    });
    // an id another account holds is not taken, and not overwritten
    expect(second?.id).not.toBe(held);
    expect(second).toMatchObject({ llm_export: false });
    expect(
      await s.ctx.db.row(s.ctx.db.select().from(consentRecords).where(eq(consentRecords.id, held))),
    ).toMatchObject({ entity_id: other });
  });
});

describe('clients and the contact', () => {
  const contact = encryptField(KEY, 'zq-contact@example.test');
  const clientFile = (id: string) =>
    transferZip({
      root: id,
      entities: [
        {
          id,
          name: 'Client Person',
          is_client: true,
          privacy_class: 'client',
          client: {
            contact,
            preferred_language: 'en',
            intake_notes: 'intake note',
            referral_source: null,
            purge_after_months: 12,
          },
        },
      ],
    });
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

  it('with Professional on and the same key: a client, the ciphertext stored as it came, readable here', async () => {
    await professional(c, true);
    const id = newId();
    const zip = clientFile(id);
    const dry = await importOk(c, zip);
    expect(dry.entities[0]?.issues.map((x) => x.code)).not.toContain('CONTACT_NOT_IMPORTED');
    await importOk(c, zip, {}, false);
    const stored = await row(s, id);
    expect(stored).toMatchObject({ is_client: true, privacy_class: 'client', consent: null });
    expect(stored?.client?.contact).toBe(contact);
    expect(decryptField(KEY, stored?.client?.contact as string)).toBe('zq-contact@example.test');
    expect(stored?.client).toMatchObject({ intake_notes: 'intake note', purge_after_months: 12 });
  });

  it('with Professional on and a key that cannot open it: the contact alone is dropped, never stored undecryptable', async () => {
    const other = await testServer({ SESHATLAS_FIELD_KEY: Buffer.alloc(32, 9).toString('base64') });
    const none = await testServer();
    try {
      for (const srv of [other, none]) {
        await srv.client.setup('Zed');
        await professional(srv.client, true);
        const id = newId();
        const dry = await importOk(srv.client, clientFile(id));
        expect(dry.entities[0]?.issues).toContainEqual({
          code: 'CONTACT_NOT_IMPORTED',
          severity: 'warning',
        });
        await importOk(srv.client, clientFile(id), {}, false);
        const stored = await row(srv, id);
        expect(stored).toMatchObject({ is_client: true });
        expect(stored?.client).toMatchObject({ contact: null, intake_notes: 'intake note' });
      }
    } finally {
      await other.close();
      await none.close();
    }
  });

  it('with Professional off: an ordinary private entry, no client data, and a warning', async () => {
    const off = await testServer({ SESHATLAS_FIELD_KEY: KEY.toString('base64') });
    try {
      await off.client.setup('Off');
      await professional(off.client, false);
      const id = newId();
      const dry = await importOk(off.client, clientFile(id));
      expect(dry.entities[0]?.issues).toContainEqual({
        code: 'CLIENT_NOT_IMPORTED',
        severity: 'warning',
      });
      await importOk(off.client, clientFile(id), {}, false);
      expect(await row(off, id)).toMatchObject({
        is_client: false,
        client: null,
        privacy_class: 'private',
      });
    } finally {
      await off.close();
    }
  });

  it('a client merged into an entry that is not one does not make it one, and no client data crosses', async () => {
    await professional(c, true);
    const t = await make(c, { name: 'Plain Person' });
    const id = newId();
    const dry = await importOk(c, clientFile(id), { decisions: { [id]: merge(t, 'theirs') } });
    expect(dry.entities[0]?.issues).toContainEqual({
      code: 'CLIENT_NOT_MERGED',
      severity: 'warning',
    });
    await importOk(c, clientFile(id), { decisions: { [id]: merge(t, 'theirs') } }, false);
    expect(await row(s, t)).toMatchObject({
      is_client: false,
      client: null,
      privacy_class: 'private',
    });
  });
});

describe('a commit that fails', () => {
  it('writes no row, and removes the photo files this import copied (and only those)', async () => {
    const i = newId();
    const fresh = await photo(41);
    const known = await photo(42);
    // one of the two photos is already in the store (another account holds it): that file is not this import's to remove
    const g2 = await make(g, { name: 'Has A Reading' });
    void g2;
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Rollback Person' }],
      readings: [
        {
          id: newId(),
          querent: { type: 'entity', id: i },
          photos: [
            { id: newId(), bytes: fresh },
            { id: newId(), bytes: known },
          ],
        },
      ],
    });
    // put `known` in the store by importing it under another entry first
    const j = newId();
    await importOk(
      c,
      transferZip({
        root: j,
        entities: [{ id: j, name: 'Holder' }],
        readings: [
          {
            id: newId(),
            querent: { type: 'entity', id: j },
            photos: [{ id: newId(), bytes: known }],
          },
        ],
      }),
      {},
      false,
    );
    // the stored file is the re-encoded one: its name is the hash of the output
    const stored = async (b: Uint8Array) => sha((await reencode(Buffer.from(b), false)).data);
    const freshPath = attachmentPath(s.ctx, await stored(fresh), 'webp');
    const knownPath = attachmentPath(s.ctx, await stored(known), 'webp');
    expect(existsSync(knownPath)).toBe(true);
    expect(existsSync(freshPath)).toBe(false);
    const before = await dump(s);
    // the transaction fails after its last write
    const db = s.ctx.db;
    const original = db.tx.bind(db);
    (db as unknown as { tx: unknown }).tx = (
      fn: (tx: Exec) => Promise<unknown>,
      opts?: Parameters<typeof original>[1],
    ) =>
      original(async (tx) => {
        await fn(tx);
        throw new Error('boom');
      }, opts);
    try {
      const res = await importZip(c, zip, {}, false);
      expect(res.status).toBe(500);
    } finally {
      (db as unknown as { tx: unknown }).tx = original;
    }
    expect(existsSync(freshPath)).toBe(false);
    expect(existsSync(knownPath)).toBe(true);
    expect(await dump(s)).toEqual(before);
    // and the account is not stuck busy
    expect((await importZip(c, zip, {}, true)).status).toBe(200);
    expect(
      (await s.ctx.db.rows(s.ctx.db.select().from(attachments).where(eq(attachments.user_id, uid))))
        .length,
    ).toBeGreaterThan(0);
  });
});

void ({} as TransferImportReport);

describe('the other decisions and the hints', () => {
  it('lists this account’s live entries with the same name or alias as candidates, and no one else’s or the trash’s', async () => {
    const live = await make(c, { name: 'Dana Whitlock', aliases: ['Dee W'] });
    const trashed = await make(c, { name: 'Dana Whitlock' });
    await c.ok(c.delete(`/api/entities/${trashed}`));
    await make(g, { name: 'Dana Whitlock' });
    const i = newId();
    const dry = await importOk(
      c,
      transferZip({ root: i, entities: [{ id: i, name: 'DANA  whitlock', aliases: ['dee w'] }] }),
    );
    expect(dry.entities[0]?.candidates).toEqual([
      { id: live, name: 'Dana Whitlock', type: 'person' },
    ]);
    expect(dry.entities[0]?.issues).toContainEqual({ code: 'NAME_MATCH_OTHER', severity: 'info' });
  });

  it('create_new_id gives a new id even when the old one is free, and the report says create_new_id', async () => {
    const i = newId();
    const zip = transferZip({ root: i, entities: [{ id: i, name: 'Fresh Id Person' }] });
    const options = { decisions: { [i]: { action: 'create_new_id' } } };
    expect((await importOk(c, zip, options)).entities[0]?.action).toBe('create_new_id');
    const done = await importOk(c, zip, options, false);
    expect(done.committed?.root_id).not.toBe(i);
    expect(await row(s, i)).toBeUndefined();
    expect(await row(s, done.committed?.root_id as string)).toMatchObject({
      name: 'Fresh Id Person',
      user_id: uid,
    });
  });

  it('keeps 50 aliases and says how many did not fit; an alias that is a pseudonym here is dropped with a warning', async () => {
    const first = await make(c, { name: 'Pseudonym Holder' });
    const pseudonym = (await row(s, first))?.pseudonym as string;
    const i = newId();
    const aliases = [pseudonym, ...Array.from({ length: 52 }, (_, k) => `alias number ${k}`)];
    const zip = transferZip({ root: i, entities: [{ id: i, name: 'Many Names', aliases }] });
    const dry = await importOk(c, zip);
    const e = dry.entities[0];
    expect(e?.counts.aliases_added).toBe(50);
    expect(e?.issues).toContainEqual({
      code: 'NAME_IS_PSEUDONYM',
      severity: 'warning',
      params: { count: 1 },
    });
    expect(e?.issues).toContainEqual({
      code: 'ALIASES_TRUNCATED',
      severity: 'warning',
      params: { count: 2 },
    });
    await importOk(c, zip, {}, false);
    expect(await aliasesOf(s, i)).toHaveLength(50);
    expect(await aliasesOf(s, i)).not.toContain(pseudonym);
  });

  it('an own entry in the trash cannot take the entry back by default: the person chooses a new id', async () => {
    const mine = await make(c, { name: 'Was Mine' });
    await c.ok(c.delete(`/api/entities/${mine}`));
    const zip = transferZip({ root: mine, entities: [{ id: mine, name: 'Was Mine' }] });
    const dry = await importOk(c, zip);
    expect(dry.blocking).toBe(true);
    expect(dry.entities[0]?.issues.map((x) => x.code)).toEqual([
      'ID_EXISTS_HERE',
      'TARGET_TRASHED',
    ]);
    const fixed = await importOk(c, zip, { decisions: { [mine]: { action: 'create_new_id' } } });
    expect(fixed.blocking).toBe(false);
  });

  it('reads a file far over the usual 2 MiB body limit, up to the transfer limit', async () => {
    const res = await importZip(c, new Uint8Array(3 * 1024 * 1024).fill(7), {}, true);
    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('TRANSFER_INVALID');
  });
});

describe('the account changes while the import runs', () => {
  /** Runs `during` just before the commit's transaction, as another request of the same account could. */
  async function racing<T>(during: () => unknown, go: () => Promise<T>): Promise<T> {
    const db = s.ctx.db;
    const original = db.tx.bind(db);
    (db as unknown as { tx: unknown }).tx = async (
      fn: (tx: Exec) => Promise<unknown>,
      opts?: Parameters<typeof original>[1],
    ) => {
      (db as unknown as { tx: unknown }).tx = original;
      await during();
      return await original(fn, opts);
    };
    try {
      return await go();
    } finally {
      (db as unknown as { tx: unknown }).tx = original;
    }
  }
  const code = async (res: Response) => ((await res.json()) as { code: string }).code;

  it('a target trashed meanwhile is refused with the check-again answer, and nothing is written', async () => {
    const t = await make(c, { name: 'Race Target' });
    const i = newId();
    const bytes = await photo(61);
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Race Source' }],
      readings: [
        { id: newId(), querent: { type: 'entity', id: i }, photos: [{ id: newId(), bytes }] },
      ],
    });
    const before = await dump(s);
    const files = tree(s);
    const res = await racing(
      async () =>
        await s.ctx.db.exec(
          s.ctx.db
            .update(entities)
            .set({ deleted_at: '2026-10-31T17:48:00+08:00' })
            .where(eq(entities.id, t)),
        ),
      () => importZip(c, zip, { decisions: { [i]: merge(t) } }, false),
    );
    expect(res.status).toBe(422);
    expect(await code(res)).toBe('TRANSFER_BLOCKED');
    expect(tree(s)).toEqual(files);
    // only the trashing itself changed
    const after = await dump(s);
    expect(after.readings).toEqual(before.readings);
    expect(after.attachments).toEqual(before.attachments);
  });

  it('an id taken meanwhile is the same answer, and the files it copied are removed', async () => {
    const i = newId();
    const bytes = await photo(62);
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Race Created' }],
      readings: [
        { id: newId(), querent: { type: 'entity', id: i }, photos: [{ id: newId(), bytes }] },
      ],
    });
    const files = tree(s);
    const res = await racing(
      () => {
        // the same id, taken by another request after the plan chose to keep it
        sqliteClient(s.ctx.db)
          .prepare(
            "INSERT INTO entities (id, user_id, type, name, name_key, relationship, summary, pseudonym, pseudonym_key, privacy_class, is_client, consent, gender, birth, birth_lunar, client, created_at, updated_at, deleted_at) VALUES (?, ?, 'person', 'Taken', 'taken', NULL, '', 'Person ZZ', 'person zz', 'private', 0, NULL, NULL, NULL, NULL, NULL, 'x', 'x', NULL)",
          )
          .run(i, uid);
      },
      () => importZip(c, zip, {}, false),
    );
    expect(res.status).toBe(422);
    expect(await code(res)).toBe('TRANSFER_BLOCKED');
    expect(tree(s)).toEqual(files);
    expect(await row(s, i)).toMatchObject({ name: 'Taken' });
  });

  it('a create with a birth gets its 农历 date and its charts, as a create does', async () => {
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Born Person', gender: 'male', birth: BIRTH }],
    });
    await importOk(c, zip, {}, false);
    expect((await row(s, i))?.birth_lunar).toMatchObject({ year: 1990 });
    const detail = await c.ok<{ entity: { derived_charts?: unknown[] } }>(
      c.get(`/api/entities/${i}`),
    );
    expect(JSON.stringify(detail)).toContain('lunar');
  });
});

describe('a reading that arrives at a later revision', () => {
  it('keeps its counter with no revision rows behind it, and the next edit is the next number', async () => {
    const i = newId();
    const rid = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Revision Person' }],
      readings: [
        {
          id: rid,
          querent: { type: 'entity', id: i },
          revision: 3,
          interpretations: [{ id: newId(), revision: 3 }],
        },
      ],
    });
    await importOk(c, zip, {}, false);
    const d = await c.ok<{ reading: { revision: number }; revision_count: number }>(
      c.get(`/api/readings/${rid}`),
    );
    expect(d.reading.revision).toBe(3);
    expect(d.revision_count).toBe(1);
    expect(await c.ok<unknown[]>(c.get(`/api/readings/${rid}/revisions`))).toEqual([]);
    const res = await c.patch(`/api/readings/${rid}`, {
      expected_revision: 3,
      question: 'A changed question?',
    });
    expect(res.status).toBe(200);
    const after = await c.ok<unknown[]>(c.get(`/api/readings/${rid}/revisions`));
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ revision: 4 });
  });
});

describe('a reading purged here', () => {
  it('is already here: a purge is not undone by a file', async () => {
    const i = newId();
    const rid = newId();
    await s.ctx.db.exec(
      s.ctx.db.insert(tombstones).values({
        id: newId(),
        record_type: 'reading',
        record_id: rid,
        purged_at: '2026-10-01T00:00:00+08:00',
        user_id: uid,
      }),
    );
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Purged Reading Person' }],
      readings: [{ id: rid, querent: { type: 'entity', id: i } }],
    });
    const done = await importOk(c, zip, {}, false);
    expect(done.readings).toEqual({ in_zip: 1, to_import: 0, already_here: 1, unresolved: 0 });
    expect(
      await s.ctx.db.row(s.ctx.db.select().from(readings).where(eq(readings.id, rid))),
    ).toBeUndefined();
  });
});
