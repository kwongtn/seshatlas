// What left the system about an entry (SPEC 10.5): an export for another instance counts beside the subject-access export.
import { type EntityDetail, newId } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents } from '../../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../../test/harness.js';
import { exportZip } from './testing.js';

let s: TestServer;
let a: TestClient;
let b: TestClient & { readonly userId: string };
let entity: string;

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  a = s.client;
  await a.setup('Ada');
  b = await s.addUser({ name: 'Bea' });
  entity = (
    await a.ok<{ id: string }>(
      a.post('/api/entities', { type: 'person', name: 'Left Person' }),
      201,
    )
  ).id;
}, 60_000);
afterAll(() => s.close());

const page = (c: TestClient) => c.ok<EntityDetail>(c.get(`/api/entities/${entity}`));

describe('left_system.entity_exports', () => {
  it('counts the transfer export and keeps counting the old export', async () => {
    expect((await page(a)).left_system.entity_exports).toEqual([]);
    await a.get(`/api/entities/${entity}/export`);
    s.advance(60_000);
    const zip = await exportZip(a, entity);
    const list = (await page(a)).left_system.entity_exports;
    expect(list).toHaveLength(2);
    // newest first; only the transfer one says what it is
    expect(list[0]).toMatchObject({ kind: 'transfer', bytes: zip.byteLength });
    expect(list[1]?.kind).toBeUndefined();
    expect(list.every((e) => e.readings === 0 && e.attachments === 0)).toBe(true);
  });

  it('shows no export line of another account, either kind', async () => {
    for (const action of ['entity.export', 'entity.transfer_export'])
      await s.ctx.db.exec(s.ctx.db
        .insert(auditEvents)
        .values({
          id: newId(),
          user_id: b.userId,
          actor: 'user',
          action,
          target_type: 'entity',
          target_id: entity,
          details: { readings: 9, attachments: 9, bytes: 999 },
          created_at: '2026-11-19T10:00:00+08:00',
        }));
    const list = (await page(a)).left_system.entity_exports;
    expect(list).toHaveLength(2);
    expect(list.some((e) => e.bytes === 999)).toBe(false);
  });
});
