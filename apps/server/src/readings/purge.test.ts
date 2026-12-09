// sqlite-only: raw SQLite handle (sqliteClient)
// Purge is a hard delete (SPEC §8.3): after it, the reading's words must not be recoverable from the
// database file, its WAL, the FTS index or a backup snapshot, and only the tombstone remains.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type ReadingDetail, shortId } from '@seshatlas/core';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { otherProcess } from '../db/fixtures-tx.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const M = 'Qzxjvmarker';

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

describe('purge', () => {
  it('leaves no trace of the text in rows, FTS segments, the file or a snapshot', async () => {
    const keep = await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ tags: ['shared'] })),
      201,
    );
    const r = await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({ question: `q ${M}q`, context_notes: `n ${M}n`, tags: ['shared', `${M}tag`] }),
      ),
      201,
    );
    const id = r.reading.id;
    await c.ok(
      c.patch(`/api/readings/${id}`, { expected_revision: 1, question: `e ${M}e`, reason: M }),
    );
    await c.ok(
      c.post(`/api/readings/${id}/interpretations`, {
        channel: 'manual',
        body_markdown: `i ${M}i`,
      }),
      201,
    );
    await c.ok(c.post(`/api/readings/${id}/followups`, { outcome: 'happened', text: `f ${M}f` }));
    expect(rows()).toContain(M);
    await c.ok(c.delete(`/api/readings/${id}`));
    await c.ok(c.post(`/api/readings/${id}/purge`, { confirm: shortId(id) }));

    expect(rows().toLowerCase()).not.toContain(M.toLowerCase());
    const db = sqliteClient(s.ctx.db);
    const blobs = db.prepare('SELECT block FROM readings_fts_data').all() as { block: Buffer }[];
    expect(blobs.filter((b) => b.block?.includes('zxj'))).toEqual([]); // a trigram of M
    const file = join(s.dir, 'db.sqlite');
    for (const f of [file, `${file}-wal`])
      expect((await readFile(f).catch(() => Buffer.alloc(0))).includes(M), f).toBe(false);
    const snap = join(s.dir, 'snapshot.sqlite');
    db.prepare('VACUUM INTO ?').run(snap);
    expect((await readFile(snap)).includes('zxj')).toBe(false);
    // The shared tag and the other reading are untouched.
    expect(await c.ok<{ name: string }[]>(c.get('/api/tags'))).toEqual([
      expect.objectContaining({ name: 'shared', count: 1 }),
    ]);
    await c.ok(c.get(`/api/readings/${keep.reading.id}`));
  }, 60_000);

  it('also removes photos attached to its interpretations (a mirror can carry those)', async () => {
    const id = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201)).reading.id;
    const { interpretation: interp } = await c.ok<{ interpretation: { id: string } }>(
      c.post(`/api/readings/${id}/interpretations`, { channel: 'manual', body_markdown: 'x' }),
      201,
    );
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#3c3' } })
      .png()
      .toBuffer();
    const f = new FormData();
    f.set('file', new File([png as Uint8Array<ArrayBuffer>], 'p.png', { type: 'image/png' }));
    const a = await c.ok<{ id: string }>(
      c.request('POST', `/api/readings/${id}/attachments`, { form: f }),
      201,
    );
    const db = sqliteClient(s.ctx.db);
    db.prepare(
      `UPDATE attachments SET owner_type = 'interpretation', owner_id = ? WHERE id = ?`,
    ).run(interp.id, a.id);
    await c.ok(c.delete(`/api/readings/${id}`));
    await c.ok(c.post(`/api/readings/${id}/purge`, { confirm: shortId(id) }));
    expect(db.prepare('SELECT id FROM attachments WHERE id = ?').get(a.id)).toBeUndefined();
    const files = await readdir(join(s.dir, 'attachments'), { recursive: true });
    expect(files.filter((n) => n.endsWith('.webp'))).toEqual([]);
  });

  // A reader in another process that began before the purge (an export, `seshatctl`) holds the write-ahead log back: the checkpoint
  // that follows the commit cannot empty it. The purge is done, so it must not fail (a retry would be a 404); it warns, without a
  // word of what was purged, and the database empties the log by itself once the read ends.
  it('a read in another process holds the log back: the purge still answers 200 and warns without a value; the log is emptied after', async () => {
    const MARK = 'Qzxjwalmarker';
    const wal = `${s.ctx.paths.db}-wal`;
    const id = (
      await c.ok<ReadingDetail>(
        c.post('/api/readings', threeCard({ question: `${MARK} question` })),
        201,
      )
    ).reading.id;
    await c.ok(c.delete(`/api/readings/${id}`));
    const other = await otherProcess(s.ctx);
    // a read transaction on the second handle, begun by hand (a facade transaction may not wait for the test): its snapshot is old
    const reader = sqliteClient(other.db);
    reader.exec('BEGIN'); // db-access-ok: the other process's read, held open by hand until the test ends it
    reader.prepare('SELECT count(*) FROM readings').get(); // the snapshot starts here and has the reading
    const warn = vi.spyOn(s.ctx.log, 'warn');
    try {
      await c.ok(c.post(`/api/readings/${id}/purge`, { confirm: shortId(id) }));
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]).toHaveLength(1); // one line, no object of values
      expect(JSON.stringify(warn.mock.calls)).not.toContain(MARK);
      expect(JSON.stringify(warn.mock.calls)).not.toContain(id);
      expect((await readFile(wal)).includes(MARK)).toBe(true); // the problem is real: still readable in the log
      reader.exec('COMMIT'); // db-access-ok: the read ends; the facade's retry (1 s) then empties the log
      const end = Date.now() + 8000;
      while ((await readFile(wal)).length > 0 && Date.now() < end)
        await new Promise((resolve) => setTimeout(resolve, 50));
      expect((await readFile(wal)).includes(MARK)).toBe(false);
    } finally {
      if (reader.inTransaction) reader.exec('COMMIT'); // db-access-ok: the read ends even when an assertion failed
      warn.mockRestore();
      await other.db.close();
    }
  }, 30_000);
});
