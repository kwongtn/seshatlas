// R-3a4 (ADR-0133), the server side of the Dreamspell block of the Mesoamerican payload. The pack hash covers the new file, so a snapshot
// stored before the file came (the old hash, no `dreamspell` key) has another input hash and is computed again on the next read; a stored
// payload that is still current but has no key (a user pack without the file, made before this round) is served as stored, and the web
// draws the typed state for it (`MesoamericanChart.dreamspell.svelte.test.ts`; the render is tested in the core).
import type { EntityCharts, EntityDetail, EntityView } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextSnapshots } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};
type Payload = {
  dreamspell?: { kin: number | null; reason?: string };
  labels: Record<string, unknown>;
  pack: { hash: string };
};

const stored = async () =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, entityId),
          eq(contextSnapshots.provider_id, 'mesoamerican'),
        ),
      ),
  );
const read = async () =>
  (await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`))).derived_charts.find(
    (x) => x.provider_id === 'mesoamerican',
  );

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { mesoamerican: { enabled: true } }));
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Dream Stored', birth: BORN }),
      201,
    )
  ).id;
}, 60_000);
afterAll(() => s.close());

describe('the Dreamspell block and the stored snapshots', () => {
  it('a new snapshot has the block, and the pack hash of the payload is the hash that covers the file', async () => {
    const m = await read();
    const p = m?.payload as unknown as Payload;
    expect(p.dreamspell).toMatchObject({ count: 'dreamspell', kin: expect.any(Number) });
    expect(p.pack.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(p.pack.hash).not.toBe('2f01c9f8571479f7'); // the hash of the four files, as it was before the file
    expect(await stored()).toHaveLength(1);
  });

  it('a snapshot stored before the file (old pack hash, no key, another input hash) is recomputed, and the key arrives', async () => {
    const row = (await stored())[0];
    if (!row) throw new Error('no stored snapshot');
    const { dreamspell: _gone, ...rest } = row.payload as unknown as Payload;
    const { dreamspell: _labels, ...labels } = rest.labels as Record<string, unknown>;
    await s.ctx.db.exec(
      s.ctx.db
        .update(contextSnapshots)
        .set({
          input_hash: 'made-before-the-dreamspell-file',
          payload: { ...rest, labels, pack: { ...rest.pack, hash: '2f01c9f8571479f7' } } as never,
        })
        .where(eq(contextSnapshots.id, row.id)),
    );
    expect((await stored())[0]?.payload).not.toHaveProperty('dreamspell');
    const m = await read();
    const p = m?.payload as unknown as Payload;
    expect(p.dreamspell?.kin, 'computed again from the birth date').toEqual(expect.any(Number));
    expect(p.pack.hash).not.toBe('2f01c9f8571479f7');
    expect(await stored()).toHaveLength(1);
    const after = (await stored())[0];
    expect(after?.input_hash).not.toBe('made-before-the-dreamspell-file');
    expect((after?.payload as unknown as Payload | undefined)?.dreamspell?.kin).toBe(
      p.dreamspell?.kin,
    );
  });

  it('a stored payload that is still current but lacks the key (a user pack of before) is served as stored, not recomputed', async () => {
    const row = (await stored())[0];
    if (!row) throw new Error('no stored snapshot');
    const { dreamspell: _gone, ...rest } = row.payload as unknown as Payload;
    await s.ctx.db.exec(
      s.ctx.db
        .update(contextSnapshots)
        .set({ payload: rest as never })
        .where(eq(contextSnapshots.id, row.id)),
    );
    const m = await read();
    expect(m?.id).toBe(row.id);
    expect(m?.payload as unknown as Payload).not.toHaveProperty('dreamspell');
    const via = (await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`))).charts.find(
      (x) => x.provider_id === 'mesoamerican',
    );
    expect(via?.status).toBe('ok');
    expect(via?.payload).not.toHaveProperty('dreamspell');
  });
});
