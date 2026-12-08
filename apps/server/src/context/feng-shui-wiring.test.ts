// MM.7 wiring: the entity's `type` and `property` reach the Feng Shui chart wherever a chart subject is built, so a facing is never
// dropped and never stale. Held against the DATABASE rows, not against a GET (a GET recomputes whenever the hash moves and would pass
// with a stale row): the PATCH of `property` refreshes the stored snapshot at once; a mirror import keeps a carried snapshot only
// when it equals the recomputation (a subject without `property` would drop it); an entity transfer writes the snapshot of a brought
// property and of a merge that changes only the facing. Values are computed, not published values.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { EntityDetail, EntityView } from '@seshatlas/core';
import { newId } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextSnapshots } from '../db/schema.js';
import { importOk, transferZip } from '../entities/transfer/testing.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let a: TestServer;
let b: TestServer;
let c: TestClient;
const BORN = {
  calendar: 'solar',
  datetime: '1981-06-15T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  time_known: 'exact',
};

beforeAll(async () => {
  [a, b] = [await testServer(), await testServer()];
  c = a.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { feng_shui: { enabled: true } }));
}, 60_000);
afterAll(async () => {
  await Promise.all([a, b].map((x) => x?.close()));
});

/** The stored Feng Shui snapshot rows of an entity, straight from the table. */
const stored = async (srv: TestServer, id: string) =>
  await srv.ctx.db.rows(
    srv.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, id),
          eq(contextSnapshots.provider_id, 'feng-shui'),
        ),
      ),
  );
const flying = (row: { payload: unknown } | undefined) =>
  (
    (row?.payload ?? {}) as {
      flying_stars: {
        status: string;
        facing?: { degrees: number; mountain: string };
        period?: { number: number };
      };
    }
  ).flying_stars;
const make = (body: Record<string, unknown>) =>
  c.ok<EntityView>(c.post('/api/entities', { name: 'Wired House', ...body }), 201);
const read = (id: string) => c.ok<EntityDetail>(c.get(`/api/entities/${id}`));

describe('a PATCH of `property` refreshes the stored chart at once', () => {
  it('replaces the stored snapshot (new facing, new period, new hash) before any read, and removes it when the facts are cleared', async () => {
    const e = await make({ type: 'property', property: { facing_degrees: 165, period: 9 } });
    await read(e.id); // the page stores the snapshot
    const before = await stored(a, e.id);
    expect(before).toHaveLength(1);
    expect(flying(before[0])).toMatchObject({
      status: 'ok',
      facing: { degrees: 165, mountain: 'bing' },
      period: { number: 9 },
    });

    await c.ok(c.patch(`/api/entities/${e.id}`, { property: { facing_degrees: 45, period: 8 } }));
    const after = await stored(a, e.id); // no GET in between
    expect(after).toHaveLength(1);
    expect(flying(after[0])).toMatchObject({
      status: 'ok',
      facing: { degrees: 45, mountain: 'gen' },
      period: { number: 8 },
    });
    expect(after[0]?.input_hash).not.toBe(before[0]?.input_hash);

    // a patch of a field that is not a chart input leaves the stored chart as it is
    const kept = after[0]?.id;
    await c.ok(c.patch(`/api/entities/${e.id}`, { summary: 'a note' }));
    expect((await stored(a, e.id))[0]?.id).toBe(kept);

    await c.ok(c.patch(`/api/entities/${e.id}`, { property: null }));
    expect(await stored(a, e.id), 'a cleared facing leaves no stale chart').toHaveLength(0);
    const page = await read(e.id);
    expect(page.chart_states.find((x) => x.provider_id === 'feng-shui')).toMatchObject({
      status: 'not_computable',
      code: 'FACING_REQUIRED',
      reason: 'facing_missing',
    });
  });

  it('a property with only a date as its period source follows the birth too (the period is read from it)', async () => {
    const e = await make({
      type: 'property',
      property: { facing_degrees: 165 },
      birth: { ...BORN, datetime: '2005-06-15T12:00:00+08:00', time_known: 'date_only' },
    });
    await read(e.id);
    expect(flying((await stored(a, e.id))[0])).toMatchObject({ period: { number: 8 } });
    await c.ok(
      c.patch(`/api/entities/${e.id}`, {
        birth: { ...BORN, datetime: '2024-06-15T12:00:00+08:00', time_known: 'date_only' },
      }),
    );
    expect(flying((await stored(a, e.id))[0])).toMatchObject({ period: { number: 9 } });
  });
});

describe('a mirror round trip keeps the carried chart of a property (the import recomputes it with the type and the property)', () => {
  it('imports into a fresh server with the same snapshot ids, payloads and texts', async () => {
    const prop = await make({
      name: 'Mirror House',
      type: 'property',
      property: { facing_degrees: 123.456, period: 8 },
    });
    const person = await make({
      name: 'Mirror Person',
      type: 'person',
      gender: 'male',
      birth: BORN,
    });
    await read(prop.id);
    await read(person.id);
    const [p0, q0] = [await stored(a, prop.id), await stored(a, person.id)];
    expect(p0).toHaveLength(1);
    expect(q0).toHaveLength(1);

    const dir = join(a.dir, 'mirror-fs');
    await mkdir(dir, { recursive: true });
    await exportMirror(a.ctx, dir);
    await importMirror(b.ctx, dir);

    for (const [id, was] of [
      [prop.id, p0],
      [person.id, q0],
    ] as const) {
      const now = await stored(b, id);
      expect(now, id).toHaveLength(1);
      // the same id: the carried snapshot equalled the recomputation, so it was kept and not replaced
      expect(now[0]?.id).toBe(was[0]?.id);
      expect(now[0]?.input_hash).toBe(was[0]?.input_hash);
      expect(now[0]?.payload).toEqual(was[0]?.payload);
      expect(now[0]?.rendered_text).toEqual(was[0]?.rendered_text);
    }
    expect(flying((await stored(b, prop.id))[0])).toMatchObject({
      facing: { degrees: 123.456 },
      period: { number: 8 },
    });
  });

  it('a mirror file whose carried feng-shui text was changed is not trusted: the recomputed chart replaces it', async () => {
    const prop = await make({
      name: 'Tamper House',
      type: 'property',
      property: { facing_degrees: 200, period: 7 },
    });
    await read(prop.id);
    const dir = join(a.dir, 'mirror-fs-tampered');
    await mkdir(dir, { recursive: true });
    await exportMirror(a.ctx, dir);
    const { readdir, readFile, writeFile } = await import('node:fs/promises');
    const files = await readdir(join(dir, 'entities'));
    let changed = 0;
    for (const f of files) {
      const text = await readFile(join(dir, 'entities', f), 'utf8');
      if (!text.includes('Tamper House')) continue;
      const edited = text.replace(/Facing: 200\.0 degrees/g, 'Facing: 111.0 degrees');
      changed += edited === text ? 0 : 1;
      await writeFile(join(dir, 'entities', f), edited);
    }
    expect(changed, 'the carried text held the facing').toBe(1);
    const t = await testServer();
    try {
      await importMirror(t.ctx, dir);
      const row = (await stored(t, prop.id))[0];
      const text = JSON.stringify(row?.rendered_text);
      expect(text).toContain('Facing: 200.0 degrees');
      expect(text).not.toContain('111.0');
    } finally {
      await t.close();
    }
  });
});

describe('an entity transfer writes the chart of a brought property and of a merge that changes only the facing', () => {
  const merge = (into: string, prefer: 'mine' | 'theirs') => ({ action: 'merge', into, prefer });

  it('creates the brought property with its chart computed from the file’s facts', async () => {
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          type: 'property',
          name: 'Brought House',
          front: { property: { facing_degrees: 287.5, period: 6 } },
        },
      ],
    });
    await importOk(c, zip, {}, false);
    expect(await stored(a, i)).toHaveLength(1);
    expect(flying((await stored(a, i))[0])).toMatchObject({
      status: 'ok',
      facing: { degrees: 287.5 },
      period: { number: 6 },
    });
  });

  it('a merge that changes only the facing leaves the target with the chart of the new facing, before any read', async () => {
    const target = (
      await make({
        name: 'Old Facing House',
        type: 'property',
        property: { facing_degrees: 200, period: 9 },
      })
    ).id;
    await read(target);
    expect(flying((await stored(a, target))[0])).toMatchObject({ facing: { degrees: 200 } });
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          type: 'property',
          name: 'Old Facing House',
          front: { property: { facing_degrees: 100, period: 9 } },
        },
      ],
    });
    await importOk(c, zip, { decisions: { [i]: merge(target, 'theirs') } }, false);
    const row = await stored(a, target);
    expect(row).toHaveLength(1);
    expect(flying(row[0])).toMatchObject({ facing: { degrees: 100 }, period: { number: 9 } });
  });
});
