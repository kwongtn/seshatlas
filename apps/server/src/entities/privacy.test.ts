// sqlite-only: raw SQLite handle (sqliteClient)
// Entity privacy (SPEC P7, §13; docs/security-review.md D1): after purge nothing about the entity is
// left in any table, FTS segment, the database file, its WAL or a backup snapshot; entity names never
// reach the log; trashed entities never show up on other surfaces.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import {
  type EntityDetail,
  type EntityPurgeResult,
  type EntityView,
  type ReadingDetail,
  type RouteResponse,
  type SearchResult,
  shortId,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

type ReadingPage = RouteResponse<'GET /api/readings'>;

const M = 'Qzxjvmarker'; // trigram `zxj` appears nowhere else
const lines: string[] = [];
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  s = await testServer({}, { log: createLogger('trace', sink) });
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

/** Names of the tables whose rows contain `needle` (as text). */
function tablesHolding(needle: string): string[] {
  const db = sqliteClient(s.ctx.db);
  const names = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  return names
    .filter(({ name }) =>
      (db.prepare(`SELECT * FROM "${name}"`).all() as object[]).some((r) =>
        Object.values(r).some((v) => String(v).includes(needle)),
      ),
    )
    .map((t) => t.name);
}

/** Every value of every table, as text. */
function rows(): string {
  const db = sqliteClient(s.ctx.db);
  const names = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  return names
    .flatMap(({ name }) => db.prepare(`SELECT * FROM "${name}"`).all() as object[])
    .map((r) => Object.values(r).map((v) => (Buffer.isBuffer(v) ? v.toString('latin1') : v)))
    .join('\n');
}

describe('entity purge', () => {
  it('leaves no trace in rows, FTS segments, the file, the WAL or a snapshot', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: `${M} Name`,
        aliases: [`${M}alias`],
        relationship: `${M}rel`,
        summary: `sum ${M}sum`,
        pseudonym: `${M}pseudo`,
        birth: {
          datetime: '1995-03-02T09:40:00+08:00',
          tz: 'Asia/Kuala_Lumpur',
          time_known: 'exact',
          source: `${M}src`,
          location: { name: `${M}place`, lat: 3.1, lon: 101.6 },
        },
      }),
      201,
    );
    const other = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Keeper' }),
      201,
    );
    await c.ok(
      c.post(`/api/entities/${e.id}/stories`, {
        date: '2026-09-12',
        text: `s ${M}s`,
        tags: [`${M}tag`],
      }),
      201,
    );
    const st = await c.ok<{ id: string }>(
      c.post(`/api/entities/${e.id}/stories`, { date: '2026-09-13', text: `t ${M}t` }),
      201,
    );
    await c.ok(c.delete(`/api/stories/${st.id}`));
    await c.ok(c.post(`/api/entities/${e.id}/consent`, { llm_export: true, note: `n ${M}n` }), 201);
    await c.ok(
      c.put(`/api/entities/${e.id}/links`, {
        links: [{ entity_id: other.id, relation: `${M}r`, note: `${M}note` }],
      }),
    );
    await c.ok(
      c.put(`/api/entities/${other.id}/links`, {
        links: [{ entity_id: e.id, relation: 'knows', note: `${M}in` }],
      }),
    );
    const r = await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ mentions: [e.id], tags: [] })),
      201,
    );
    await c.ok(c.post(`/api/readings/${r.reading.id}/exports`, { destination: 'clipboard' }), 201);
    expect(rows()).toContain(M);
    expect((await c.ok<ReadingPage>(c.get(`/api/readings?q=${M}alias`))).items).toHaveLength(1);

    await c.ok(c.delete(`/api/entities/${e.id}`));
    const done = await c.ok<EntityPurgeResult>(
      c.post(`/api/entities/${e.id}/purge`, {
        confirm: shortId(e.id),
        replace_with: 'placeholder',
        scrub: { mentions: true, plain_names: true },
      }),
    );

    expect(rows().toLowerCase()).not.toContain(M.toLowerCase());
    const db = sqliteClient(s.ctx.db);
    for (const t of ['entities_fts_data', 'readings_fts_data']) {
      const blobs = db.prepare(`SELECT block FROM ${t}`).all() as { block: Buffer }[];
      expect(
        blobs.filter((b) => b.block?.includes('zxj')),
        t,
      ).toEqual([]);
    }
    const file = join(s.dir, 'db.sqlite');
    for (const f of [file, `${file}-wal`])
      expect((await readFile(f).catch(() => Buffer.alloc(0))).includes('zxj'), f).toBe(false);
    const snap = join(s.dir, 'snapshot.sqlite');
    db.prepare('VACUUM INTO ?').run(snap);
    expect((await readFile(snap)).includes('zxj')).toBe(false);

    // The reading stays, unlinked; the export record keeps only the id; a tombstone and an audit
    // event with counts remain.
    const after = await c.ok<ReadingDetail>(c.get(`/api/readings/${r.reading.id}`));
    expect(after.reading.mentions).toEqual([]);
    const audit = db
      .prepare(`SELECT details FROM audit_events WHERE action = 'entity.purge'`)
      .get() as { details: string };
    // Counts and the two choices only.
    expect(JSON.parse(audit.details)).toEqual({
      stories: 2,
      links: 2,
      consent_records: 1,
      snapshots: 3, // lunar, moon and the western natal chart (no gender: no 紫微 or 八字)
      attachments: 0,
      cases_detached: 0,
      reports: 0,
      readings_unlinked: 1,
      replace_with: 'placeholder',
      scrub: { mentions: true, plain_names: true },
      changed: done.changed,
    });
    expect(done.replaced_with).toMatch(/^[0-9a-f]{8}$/);
    expect(db.prepare(`SELECT record_type FROM tombstones WHERE record_id = ?`).get(e.id)).toEqual({
      record_type: 'entity',
    });
    expect((await c.ok<EntityDetail>(c.get(`/api/entities/${other.id}`))).related).toEqual([]);
    // A new person never inherits the purged pseudonym slot.
    const next = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Newcomer' }),
      201,
    );
    expect(next.pseudonym).toBe('Person B'); // Keeper took A
  }, 60_000);
});

describe('purge with a replacement and a scrub (ADR-0024)', () => {
  const S = 'Qzxjvscrub'; // trigram `zxj` appears nowhere else once the scrub has run
  const purge = { replace_with: 'placeholder', scrub: { mentions: true, plain_names: true } };

  it('rewrites readings, revisions and text everywhere; no byte of the name survives', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: `${S} Lin`, aliases: [`${S}y`] }),
      201,
    );
    const friend = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Bystander', summary: `knows ${S}y well` }),
      201,
    );
    await c.ok(
      c.post(`/api/entities/${friend.id}/stories`, {
        date: '2026-09-12',
        text: `${S} Lin came by`,
      }),
      201,
    );
    await c.ok(
      c.put(`/api/entities/${friend.id}/links`, {
        links: [{ entity_id: e.id, relation: 'friend', note: `via @${S}y` }],
      }),
    );
    const r = await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          querent: { type: 'entity', id: e.id },
          reader: { type: 'entity', id: e.id },
          question: `Will @${S}y stay? ${S} Lin said so`,
          context_notes: `notes on ${S} Lin`,
          placements: threeCard().placements.map((p, i) => ({
            ...p,
            note: i === 0 ? `${S}y smiled` : null,
          })),
        }),
      ),
      201,
    );
    // Revision 2 keeps the old question (with the name) as revision 1; the querent moves on.
    await c.ok(
      c.patch(`/api/readings/${r.reading.id}`, { expected_revision: 1, querent: { type: 'self' } }),
    );
    const interpretation = await c.ok<{ interpretation: { id: string } }>(
      c.post(`/api/readings/${r.reading.id}/interpretations`, {
        channel: 'paste',
        author: { provider: 'local', model: 'llama3.1:8b' },
        body_markdown: `${S} Lin should wait.\n\n\`\`\`json\n{"seshatlas_trailer":1,"summary":"${S} Lin waits"}\n\`\`\``,
      }),
      201,
    );
    await c.ok(
      c.post(`/api/readings/${r.reading.id}/followups`, {
        outcome: 'happened',
        text: `${S}y came back`,
      }),
      201,
    );
    await c.ok(c.post(`/api/readings/${r.reading.id}/exports`, { destination: 'clipboard' }), 201);
    expect(interpretation.interpretation.id).toBeTruthy();
    expect(rows()).toContain(S);

    await c.ok(c.delete(`/api/entities/${e.id}`));
    const result = await c.ok<EntityPurgeResult>(
      c.post(`/api/entities/${e.id}/purge`, { confirm: shortId(e.id), ...purge }),
    );

    const text = rows().toLowerCase();
    expect(text).not.toContain(S.toLowerCase());
    // The id survives only where the purge itself is recorded (tombstone for the mirror, audit counts).
    expect(tablesHolding(e.id).sort()).toEqual(['audit_events', 'tombstones']);
    const db = sqliteClient(s.ctx.db);
    for (const t of ['entities_fts_data', 'readings_fts_data']) {
      const blobs = db.prepare(`SELECT block FROM ${t}`).all() as { block: Buffer }[];
      expect(
        blobs.filter((b) => b.block?.includes('zxj')),
        t,
      ).toEqual([]);
    }
    const file = join(s.dir, 'db.sqlite');
    for (const f of [file, `${file}-wal`])
      expect((await readFile(f).catch(() => Buffer.alloc(0))).includes('zxj'), f).toBe(false);
    const snap = join(s.dir, 'snapshot-scrub.sqlite');
    db.prepare('VACUUM INTO ?').run(snap);
    expect((await readFile(snap)).includes('zxj')).toBe(false);

    // The placeholder is where the person was: question, notes, card note, both revisions, the reader.
    const p = result.replaced_with;
    expect(p).toMatch(/^[0-9a-f]{8}$/);
    const after = await c.ok<ReadingDetail>(c.get(`/api/readings/${r.reading.id}`));
    expect(after.reading.question).toBe(`Will @${p} stay? ${p} said so`);
    expect(after.reading.context_notes).toBe(`notes on ${p}`);
    expect(after.reading.reader).toEqual({ type: 'anonymous', label: p });
    expect(after.reading.placements[0]?.note).toBe(`${p} smiled`);
    const revs = await c.ok<{ snapshot: { querent: unknown; question: string } }[]>(
      c.get(`/api/readings/${r.reading.id}/revisions`),
    );
    expect(revs.map((v) => v.snapshot.querent)).toEqual([
      { type: 'anonymous', label: p },
      { type: 'self' },
    ]);
    expect(revs[0]?.snapshot.question).toBe(`Will @${p} stay? ${p} said so`);
    // Search finds the reading by the placeholder and no longer by the name.
    expect((await c.ok<ReadingPage>(c.get(`/api/readings?q=${p}`))).items).toHaveLength(1);
    expect((await c.ok<ReadingPage>(c.get(`/api/readings?q=${S}`))).items).toHaveLength(0);
    // The other entry's own text lost the name; its record survived.
    const other = await c.ok<EntityDetail>(c.get(`/api/entities/${friend.id}`));
    expect(other.entity.summary).toBe(`knows ${p} well`);
    expect(other.stories[0]?.text).toBe(`${p} came by`);
    // Export records no longer list the id.
    const ids = db.prepare('SELECT entity_ids FROM export_records').all() as {
      entity_ids: string;
    }[];
    expect(ids.every((x) => !x.entity_ids.includes(e.id))).toBe(true);
  }, 60_000);
});

describe('logs', () => {
  it('never carry entity names, aliases or text, also on errors', async () => {
    const N = 'Wvbkqlogname';
    const e = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: N, aliases: [`${N}2`], summary: N }),
      201,
    );
    await c.post('/api/entities', { type: 'person', name: `${N}3`, pseudonym: `${N}3` }); // 422
    await c.post('/api/entities', { type: 'person', name: `${N}4`, pseudonym: e.pseudonym }); // 409
    await c.get(`/api/entities?q=${N}`);
    await c.get(`/api/entity-suggestions?q=${N}`);
    await c.post(`/api/entities/${e.id}/stories`, { date: '2026-01-01', text: N });
    const r = await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ question: `@${N} ok?` })),
      201,
    );
    await c.post(`/api/readings/${r.reading.id}/exports`, { destination: 'file' });
    await c.get(`/api/search?q=${N}`);
    await c.ok<SearchResult>(c.get(`/api/search?q=${N}`));
    await c.delete(`/api/entities/${e.id}`);
    await c.post(`/api/entities/${e.id}/purge`, {
      confirm: shortId(e.id),
      replace_with: 'anonymous',
      scrub: { mentions: true, plain_names: true },
    });
    expect(lines.length).toBeGreaterThan(5);
    expect(lines.join('\n')).not.toContain(N);
  });
});
