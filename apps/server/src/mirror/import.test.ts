// Mirror import against a mirror that was tampered with or merged by a sync tool.
import { cp, mkdtemp, readdir, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type EntityView, type ReadingDetail, shortId } from '@seshatlas/core';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextSnapshots, entities, readings } from '../db/schema.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { exportMirror } from './export.js';
import { MirrorError } from './format.js';
import { importMirror } from './import.js';

let s: TestServer;
let out: string;
beforeAll(async () => {
  s = await testServer();
  await s.client.setup();
  out = await mkdtemp(join(tmpdir(), 'seshatlas-mirror-'));
}, 60_000);
afterAll(async () => {
  await s.close();
  await rm(out, { recursive: true, force: true });
});

describe('mirror import', () => {
  it('refuses a reading that index.yaml lists as purged', async () => {
    const c = s.client;
    const r = await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201);
    const before = join(out, 'before');
    const after = join(out, 'after');
    await exportMirror(s.ctx, before);
    await c.ok(c.delete(`/api/readings/${r.reading.id}`));
    await c.ok(c.post(`/api/readings/${r.reading.id}/purge`, { confirm: shortId(r.reading.id) }));
    await exportMirror(s.ctx, after);
    // A stale copy of the purged reading's file comes back (old backup, sync conflict).
    await cp(join(before, 'journal'), join(after, 'journal'), { recursive: true });
    const t = await testServer();
    try {
      await expect(importMirror(t.ctx, after)).rejects.toThrow(MirrorError);
      expect(await t.ctx.db.rows(t.ctx.db.select().from(readings))).toEqual([]);
    } finally {
      await t.close();
    }
  }, 60_000);

  it('refuses an entity that index.yaml lists as purged', async () => {
    const c = s.client;
    const e = await c.ok<EntityView>(c.post('/api/entities', { type: 'pet', name: 'Gone' }), 201);
    const before = join(out, 'e-before');
    const after = join(out, 'e-after');
    await exportMirror(s.ctx, before);
    await c.ok(c.delete(`/api/entities/${e.id}`));
    await c.ok(
      c.post(`/api/entities/${e.id}/purge`, {
        confirm: shortId(e.id),
        replace_with: 'anonymous',
        scrub: { mentions: false, plain_names: false },
      }),
    );
    await exportMirror(s.ctx, after);
    await cp(join(before, 'entities'), join(after, 'entities'), { recursive: true });
    const t = await testServer();
    try {
      await expect(importMirror(t.ctx, after)).rejects.toThrow(/was purged/);
      expect(await t.ctx.db.rows(t.ctx.db.select().from(entities))).toEqual([]);
    } finally {
      await t.close();
    }
  }, 60_000);

  it('refuses a reading that names an entity missing from the mirror', async () => {
    const c = s.client;
    const e = await c.ok<EntityView>(c.post('/api/entities', { type: 'person', name: 'Zed' }), 201);
    await c.ok(c.post('/api/readings', threeCard({ mentions: [e.id] })), 201);
    const dir = join(out, 'missing');
    await exportMirror(s.ctx, dir);
    await unlink(join(dir, 'entities/zed.md'));
    const t = await testServer();
    try {
      await expect(importMirror(t.ctx, dir)).rejects.toThrow(/names entity .* not in the mirror/);
    } finally {
      await t.close();
    }
  }, 60_000);

  describe('carried context snapshots (ADR-0018)', () => {
    const readingFile = async (dir: string) => {
      const folder = join(dir, 'journal/2026');
      const name = (await readdir(folder)).find((f) => f.endsWith('.md')) as string;
      return join(folder, name);
    };
    const snapshotsOf = /*@m11*/async (t: TestServer, id: string) =>
      (await t.ctx.db.rows(t.ctx.db
        .select()
        .from(contextSnapshots)))
        .filter((x) => x.owner_id === id)
        .sort((x, y) => x.provider_id.localeCompare(y.provider_id));

    async function mirrorOfOneReading(name: string) {
      const c = testServer();
      const one = await c;
      await one.client.setup();
      const r = await one.client.ok<ReadingDetail>(
        one.client.post('/api/readings', threeCard()),
        201,
      );
      const dir = join(out, name);
      await exportMirror(one.ctx, dir);
      const rows = await snapshotsOf(one, r.reading.id);
      await one.close();
      return { dir, id: r.reading.id, rows };
    }

    it('keeps a current snapshot as it was and recomputes a stale or missing one', async () => {
      const { dir, id, rows } = await mirrorOfOneReading('carried');
      expect(rows.map((x) => x.provider_id)).toEqual(['lunar', 'moon']);
      const file = await readingFile(dir);
      const text = await readFile(file, 'utf8');
      expect(text).toContain('## Context');
      expect(text).toContain(`<!-- snapshot id=${rows[0]?.id} -->`);

      const t = await testServer();
      try {
        await importMirror(t.ctx, dir);
        expect(await snapshotsOf(t, id)).toEqual(rows);
      } finally {
        await t.close();
      }

      // A hand-edited input hash makes the moon snapshot stale; the lunar one is still current.
      const moon = rows[1];
      await writeFile(file, text.replace(moon?.input_hash as string, `sha256:${'0'.repeat(64)}`));
      const u = await testServer();
      try {
        await importMirror(u.ctx, dir);
        const [lunar, newMoon] = await snapshotsOf(u, id);
        expect(lunar).toEqual(rows[0]);
        expect(newMoon?.id).not.toBe(moon?.id);
        expect(newMoon?.input_hash).toBe(moon?.input_hash);
        expect(newMoon?.payload).toEqual(moon?.payload);
      } finally {
        await u.close();
      }

      // A mirror written before snapshots were carried has no Context blocks: all are recomputed.
      await writeFile(file, text.replace(/\n## Context[\s\S]*$/, '\n'));
      const v = await testServer();
      try {
        await importMirror(v.ctx, dir);
        const fresh = await snapshotsOf(v, id);
        expect(fresh.map((x) => x.input_hash)).toEqual(rows.map((x) => x.input_hash));
        expect(fresh.map((x) => x.payload)).toEqual(rows.map((x) => x.payload));
        expect(fresh.map((x) => x.id)).not.toEqual(rows.map((x) => x.id));
      } finally {
        await v.close();
      }
    }, 60_000);

    it('refuses a snapshot id used twice and a block that does not match its marker', async () => {
      const { dir, rows } = await mirrorOfOneReading('dup');
      const file = await readingFile(dir);
      const text = await readFile(file, 'utf8');
      const [a, b] = rows;
      await writeFile(file, text.replaceAll(`"id": "${b?.id}"`, `"id": "${a?.id}"`));
      let t = await testServer();
      try {
        await expect(importMirror(t.ctx, dir)).rejects.toThrow(/does not match its marker id/);
      } finally {
        await t.close();
      }
      await writeFile(
        file,
        text
          .replaceAll(`snapshot id=${b?.id}`, `snapshot id=${a?.id}`)
          .replaceAll(`"id": "${b?.id}"`, `"id": "${a?.id}"`),
      );
      t = await testServer();
      try {
        await expect(importMirror(t.ctx, dir)).rejects.toThrow(/appears twice/);
        expect(await t.ctx.db.rows(t.ctx.db.select().from(readings))).toEqual([]);
      } finally {
        await t.close();
      }
    }, 60_000);
  });

  describe('carried entity charts (ADR-0026)', () => {
    const chartsOf = /*@m11*/async (t: TestServer, id: string) =>
      (await t.ctx.db.rows(t.ctx.db
        .select()
        .from(contextSnapshots)))
        .filter((x) => x.owner_type === 'entity' && x.owner_id === id)
        .sort((x, y) => x.provider_id.localeCompare(y.provider_id));
    const birth = {
      calendar: 'solar',
      datetime: '1990-05-17T09:30:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
    };

    async function mirrorOfOnePerson(name: string) {
      const one = await testServer();
      await one.client.setup();
      const e = await one.client.ok<EntityView>(
        one.client.post('/api/entities', { type: 'person', name: 'Born Exact', birth }),
        201,
      );
      const dir = join(out, name);
      await exportMirror(one.ctx, dir);
      const rows = await chartsOf(one, e.id);
      await one.close();
      return { dir, id: e.id, rows, file: join(dir, 'entities/born-exact.md') };
    }

    it('writes the charts in the entity file and keeps current ones, ids and times included', async () => {
      const { dir, id, rows, file } = await mirrorOfOnePerson('charts-carried');
      expect(rows.map((x) => x.provider_id)).toEqual(['lunar', 'moon', 'western-astrology']);
      const text = await readFile(file, 'utf8');
      expect(text).toContain('derived_charts:');
      expect(text).toContain(rows[0]?.id as string);
      const t = await testServer();
      try {
        await importMirror(t.ctx, dir);
        expect(await chartsOf(t, id)).toEqual(rows);
      } finally {
        await t.close();
      }
    }, 60_000);

    it('recomputes a stale chart, and all of them for a mirror that carries none', async () => {
      const { dir, id, rows, file } = await mirrorOfOnePerson('charts-stale');
      const text = await readFile(file, 'utf8');
      const moon = rows[1];
      await writeFile(file, text.replace(moon?.input_hash as string, `sha256:${'0'.repeat(64)}`));
      const u = await testServer();
      try {
        await importMirror(u.ctx, dir);
        const [lunar, newMoon] = await chartsOf(u, id);
        expect(lunar).toEqual(rows[0]);
        expect(newMoon?.id).not.toBe(moon?.id);
        expect(newMoon?.payload).toEqual(moon?.payload);
      } finally {
        await u.close();
      }
      // a mirror written before the charts were carried
      await writeFile(file, text.replace(/^derived_charts:[\s\S]*?(?=^created_at:)/m, ''));
      const v = await testServer();
      try {
        await importMirror(v.ctx, dir);
        const fresh = await chartsOf(v, id);
        expect(fresh.map((x) => x.payload)).toEqual(rows.map((x) => x.payload));
        expect(fresh.map((x) => x.id)).not.toEqual(rows.map((x) => x.id));
      } finally {
        await v.close();
      }
    }, 60_000);

    it('refuses a chart id that the mirror uses twice', async () => {
      const { dir, rows, file } = await mirrorOfOnePerson('charts-dup');
      const text = await readFile(file, 'utf8');
      const [a, b] = rows;
      await writeFile(file, text.replaceAll(b?.id as string, a?.id as string));
      const t = await testServer();
      try {
        await expect(importMirror(t.ctx, dir)).rejects.toThrow(/appears twice/);
        expect(await t.ctx.db.rows(t.ctx.db.select().from(entities))).toEqual([]);
      } finally {
        await t.close();
      }
    }, 60_000);

    it('does not put the charts in the per-entity export', async () => {
      const e = await s.client.ok<EntityView>(
        s.client.post('/api/entities', { type: 'person', name: 'Exported Exact', birth }),
        201,
      );
      const res = await s.client.get(`/api/entities/${e.id}/export`);
      expect(res.status).toBe(200);
      const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
      const texts = Object.entries(files).map(([name, data]) => [name, strFromU8(data)] as const);
      expect(
        texts.some(([name, text]) => name.endsWith('.md') && text.includes('Exported Exact')),
      ).toBe(true);
      expect(texts.filter(([, text]) => text.includes('derived_charts'))).toEqual([]);
    }, 60_000);
  });
});
