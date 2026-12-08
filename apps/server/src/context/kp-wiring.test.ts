// MM.5c wiring: the birth reaches the KP chart wherever a chart subject is built, so the stored chart is never stale. Held against the
// DATABASE rows, not against a GET (a GET recomputes whenever the hash moves and would pass with a stale row), the way the MM.7 and
// MM.3c wiring tests hold `property` and `spellings`: the PATCH of the birth (the instant, then the place alone) refreshes the stored
// snapshot at once; a PATCH of the settings moves the key and the next read replaces the row; a mirror import keeps a carried snapshot
// only when it equals the recomputation, and a text that was changed in the file is not trusted; an entity transfer writes the
// snapshot of a brought entity and of a merge that changes only the place. Values are computed, not published values.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { EntityDetail, EntityView, KpPayload } from '@seshatlas/core';
import { newId, setEphemerisBackend } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextSnapshots } from '../db/schema.js';
import { importOk, transferZip } from '../entities/transfer/testing.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let a: TestServer;
let b: TestServer;
let c: TestClient;
const AYODHYA = { lat: 26.7922, lon: 82.1998 };
const COIMBATORE = { lat: 11.0201, lon: 76.9832 };
const BORN = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: AYODHYA,
};

beforeAll(async () => {
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  [a, b] = [await testServer(), await testServer()];
  c = a.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { kp: { enabled: true } }));
  // `b` is left empty: a mirror is imported into a new, empty data directory, and it carries the settings (the switch) with it
}, 60_000);
afterAll(async () => {
  setEphemerisBackend(null);
  await Promise.all([a, b].map((x) => x?.close()));
});

/** The stored KP snapshot rows of an entity, straight from the table. */
const stored = async (srv: TestServer, id: string) =>
  await srv.ctx.db.rows(
    srv.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, id),
          eq(contextSnapshots.provider_id, 'kp'),
        ),
      ),
  );
const kp = (row: { payload: unknown } | undefined) => (row?.payload ?? {}) as KpPayload;
const cusp1 = (row: { payload: unknown } | undefined) => {
  const k = kp(row).cusps;
  return k.status === 'ok' ? (k.rows[0]?.longitude ?? null) : k.reason;
};
const moon = (row: { payload: unknown } | undefined) =>
  kp(row).planets.find((x) => x.body === 'moon');
const make = (body: Record<string, unknown>) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name: 'Wired Person', ...body }), 201);
const read = (id: string) => c.ok<EntityDetail>(c.get(`/api/entities/${id}`));

describe('a PATCH of the birth refreshes the stored chart at once', () => {
  it('replaces the stored snapshot (new longitudes, new hash) before any read, and removes it when the birth is cleared', async () => {
    const e = await make({ birth: BORN });
    await read(e.id); // the page stores the snapshot
    const before = await stored(a, e.id);
    expect(before).toHaveLength(1);
    expect(moon(before[0])).toMatchObject({ rashi: 'simha', sub_lord: 'jupiter' });
    expect(cusp1(before[0])).toBeCloseTo(9.12, 3);

    // a birth a day later: the Moon has moved about 13 degrees
    await c.ok(
      c.patch(`/api/entities/${e.id}`, {
        birth: { ...BORN, datetime: '1990-01-16T12:00:00+05:30' },
      }),
    );
    const after = await stored(a, e.id); // no GET in between
    expect(after).toHaveLength(1);
    expect(after[0]?.input_hash).not.toBe(before[0]?.input_hash);
    expect(moon(after[0])?.longitude).toBeGreaterThan((moon(before[0])?.longitude ?? 0) + 10);
    expect(kp(after[0]).planets).toHaveLength(9);

    // a patch of a field that is not a chart input leaves the stored chart as it is
    const kept = after[0]?.id;
    await c.ok(c.patch(`/api/entities/${e.id}`, { summary: 'a note', name: 'Renamed Person' }));
    expect((await stored(a, e.id))[0]?.id).toBe(kept);

    await c.ok(c.patch(`/api/entities/${e.id}`, { birth: null }));
    expect(await stored(a, e.id), 'a cleared birth leaves no stale chart').toHaveLength(0);
    const page = await read(e.id);
    expect(page.chart_states.find((x) => x.provider_id === 'kp')).toMatchObject({
      status: 'not_computable',
      code: 'BIRTH_REQUIRED',
      reason: 'birth_missing',
    });
  });

  it('a birth place alone moves the cusps and nothing else; clearing the place leaves `location_required` and the same nine bodies', async () => {
    const e = await make({ birth: BORN });
    await read(e.id);
    const at0 = (await stored(a, e.id))[0];
    expect(cusp1(at0)).toBeCloseTo(9.12, 3);

    await c.ok(c.patch(`/api/entities/${e.id}`, { birth: { ...BORN, location: COIMBATORE } }));
    const at1 = await stored(a, e.id);
    expect(at1).toHaveLength(1);
    expect(at1[0]?.input_hash).not.toBe(at0?.input_hash);
    expect(cusp1(at1[0])).not.toBeCloseTo(9.12, 1);
    expect(kp(at1[0]).planets).toEqual(kp(at0).planets); // the lords of the nine bodies never depend on the place

    const { location: _l, ...noPlace } = BORN;
    await c.ok(c.patch(`/api/entities/${e.id}`, { birth: noPlace }));
    const at2 = await stored(a, e.id);
    expect(cusp1(at2[0])).toBe('location_required');
    expect(kp(at2[0]).planets).toEqual(kp(at0).planets);
  });

  it('a PATCH of the settings moves the key: the stored row is replaced by the next read, with the new option in it', async () => {
    const e = await make({ birth: BORN });
    await read(e.id);
    const before = (await stored(a, e.id))[0];
    expect(kp(before).options.node).toBe('true');
    await c.ok(c.patch('/api/settings/charts', { kp: { node: 'mean' } }));
    try {
      await read(e.id);
      const after = await stored(a, e.id);
      expect(after).toHaveLength(1);
      expect(after[0]?.input_hash).not.toBe(before?.input_hash);
      expect(kp(after[0]).options.node).toBe('mean');
      expect(kp(after[0]).planets.find((x) => x.body === 'rahu')?.nakshatra).toBe('dhanishta');
    } finally {
      await c.ok(c.patch('/api/settings/charts', { kp: { node: null } }));
    }
    await read(e.id);
    expect((await stored(a, e.id))[0]?.input_hash).toBe(before?.input_hash);
  });
});

describe('a mirror round trip keeps the carried chart (the import recomputes it with the birth)', () => {
  it('imports into a fresh server with the same snapshot ids, payloads and texts, and the switch', async () => {
    const e = await make({ name: 'Mirror Person', birth: BORN });
    await read(e.id);
    const was = await stored(a, e.id);
    expect(was).toHaveLength(1);

    const dir = join(a.dir, 'mirror-kp');
    await mkdir(dir, { recursive: true });
    await exportMirror(a.ctx, dir);
    await importMirror(b.ctx, dir);

    const now = await stored(b, e.id);
    expect(now).toHaveLength(1);
    // the same id: the carried snapshot equalled the recomputation, so it was kept and not replaced
    expect(now[0]?.id).toBe(was[0]?.id);
    expect(now[0]?.input_hash).toBe(was[0]?.input_hash);
    expect(now[0]?.payload).toEqual(was[0]?.payload);
    expect(now[0]?.rendered_text).toEqual(was[0]?.rendered_text);
    expect(cusp1(now[0])).toBeCloseTo(9.12, 3);
  });

  it('a mirror file whose carried KP text was changed is not trusted: the recomputed chart replaces it', async () => {
    const e = await make({ name: 'Tamper Person', birth: BORN });
    await read(e.id);
    const dir = join(a.dir, 'mirror-kp-tampered');
    await mkdir(dir, { recursive: true });
    await exportMirror(a.ctx, dir);
    const files = await readdir(join(dir, 'entities'));
    let changed = 0;
    for (const f of files) {
      const text = await readFile(join(dir, 'entities', f), 'utf8');
      if (!text.includes('Tamper Person')) continue;
      const edited = text.replace(/\| Sun \| 271\.2203 \|/g, '| Sun | 111.0000 |');
      changed += edited === text ? 0 : 1;
      await writeFile(join(dir, 'entities', f), edited);
    }
    expect(changed, 'the carried text held the Sun').toBe(1);
    const t = await testServer();
    try {
      await importMirror(t.ctx, dir);
      const row = (await stored(t, e.id))[0];
      const text = JSON.stringify(row?.rendered_text);
      expect(text).toContain('| Sun | 271.2203 |');
      expect(text).not.toContain('111.0000');
    } finally {
      await t.close();
    }
  });
});

describe('an entity transfer writes the chart of a brought entity and of a merge that changes only the place', () => {
  const merge = (into: string, prefer: 'mine' | 'theirs') => ({ action: 'merge', into, prefer });

  it('creates the brought entity with its chart computed from the file’s birth', async () => {
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, type: 'person', name: 'Brought Person', birth: BORN }],
    });
    await importOk(c, zip, {}, false);
    expect(await stored(a, i)).toHaveLength(1);
    expect(moon((await stored(a, i))[0])).toMatchObject({ rashi: 'simha', sub_lord: 'jupiter' });
    expect(cusp1((await stored(a, i))[0])).toBeCloseTo(9.12, 3);
  });

  it('a merge that changes only the place leaves the target with the cusps of the new place, before any read', async () => {
    const target = (await make({ name: 'Old Place Person', birth: BORN })).id;
    await read(target);
    expect(cusp1((await stored(a, target))[0])).toBeCloseTo(9.12, 3);
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          type: 'person',
          name: 'Old Place Person',
          birth: { ...BORN, location: COIMBATORE },
        },
      ],
    });
    await importOk(c, zip, { decisions: { [i]: merge(target, 'theirs') } }, false);
    const row = await stored(a, target);
    expect(row).toHaveLength(1);
    expect(cusp1(row[0])).not.toBeCloseTo(9.12, 1);
    expect(cusp1(row[0])).toEqual(expect.any(Number));
  });
});
