// sqlite-only: raw SQLite handle (sqliteClient)
// MU.5b: the storage quota and the free-disk guard (plan T12, T14). A photo is refused with QUOTA_EXCEEDED when the account's attachment
// rows plus the new file pass its limit (its own, else the instance default), and with DISK_LOW when the data directory has under
// 1 GiB free; neither answer may depend on whether another account already holds the same file.
import { routes } from '@seshatlas/core';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { disk, MIN_FREE_BYTES } from './files.js';
import { sqliteClient } from '../db/sqlite.js';

let s: TestServer;
let admin: TestClient;
let bea: TestClient & { readonly userId: string };
let adminReading: string;
let beaReading: string;

const png = (n: number) =>
  sharp({
    create: {
      width: 30 + n,
      height: 20 + n,
      channels: 3,
      background: { r: 10 * n, g: 90, b: 160 },
    },
  })
    .png()
    .toBuffer();

const send = (c: TestClient, readingId: string, bytes: Uint8Array) => {
  const f = new FormData();
  f.set('file', new File([bytes as Uint8Array<ArrayBuffer>], 'p.png', { type: 'image/png' }));
  return c.request('POST', `/api/readings/${readingId}/attachments`, { form: f });
};
const code = async (r: Response) => ((await r.json()) as { code?: string }).code;
const rowBytes = (userId: string) =>
  (
    sqliteClient(s.ctx.db)
      .prepare('SELECT COALESCE(SUM(bytes), 0) AS n FROM attachments WHERE user_id = ?')
      .get(userId) as { n: number }
  ).n;

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  admin = s.client;
  await admin.setup('Ada');
  bea = await s.addUser({ name: 'Bea' });
  adminReading = (
    await admin.ok<{ reading: { id: string } }>(admin.post('/api/readings', threeCard()), 201)
  ).reading.id;
  beaReading = (
    await bea.ok<{ reading: { id: string } }>(bea.post('/api/readings', threeCard()), 201)
  ).reading.id;
}, 60_000);
afterAll(() => s.close());

describe('quota', () => {
  it('is none by default; the instance default and then an own limit refuse the photo that does not fit', async () => {
    const first = await admin.ok<{ bytes: number }>(send(admin, adminReading, await png(1)), 201);
    const second = await png(2);
    expect((await send(admin, adminReading, second)).status).toBe(201); // no limit yet
    await admin.ok(admin.put('/api/instance-settings', { default_quota_bytes: first.bytes + 5 }));
    const refused = await send(admin, adminReading, await png(20));
    expect(refused.status).toBe(413);
    expect(await code(refused)).toBe('QUOTA_EXCEEDED');
    // an own limit beats the default; a quota-only PATCH is accepted (no role, no status)
    await admin.ok(admin.patch(`/api/people/${bea.userId}`, { quota_bytes: 10_000_000 }));
    expect((await send(bea, beaReading, await png(3))).status).toBe(201);
    // clearing it returns Bea to the default, which her photo already passes
    const cleared = await admin.ok<{ quota_bytes: number | null }>(
      admin.patch(`/api/people/${bea.userId}`, { quota_bytes: null }),
    );
    expect(cleared.quota_bytes).toBe(first.bytes + 5);
    expect(await code(await send(bea, beaReading, await png(21)))).toBe('QUOTA_EXCEEDED');
    await admin.ok(admin.put('/api/instance-settings', { default_quota_bytes: null }));
    expect((await send(admin, adminReading, await png(22))).status).toBe(201);
  });

  it('counts trashed photos too, and the member sees the change in their own trail', async () => {
    const before = rowBytes(bea.userId);
    expect(before).toBeGreaterThan(0);
    await admin.ok(admin.patch(`/api/people/${bea.userId}`, { quota_bytes: before + 1 }));
    const detail = await bea.ok<{ attachments: { id: string }[] }>(
      bea.get(`/api/readings/${beaReading}`),
    );
    await bea.ok(bea.delete(`/api/attachments/${detail.attachments[0]?.id}`)); // in the trash, still on disk, still counted
    const refused = await send(bea, beaReading, await png(4));
    expect(refused.status).toBe(413);
    expect(await code(refused)).toBe('QUOTA_EXCEEDED');
    const log = await bea.ok<{ items: { action: string; details: Record<string, unknown> }[] }>(
      bea.get('/api/audit-events'),
    );
    const line = log.items.find((e) => e.action === 'account.quota_changed');
    expect(line?.details).toMatchObject({ to: before + 1 });
    await admin.ok(admin.patch(`/api/people/${bea.userId}`, { quota_bytes: null }));
  });

  it('answers a photo another account already holds exactly as it answers a new one (T14)', async () => {
    const held = await png(7);
    await admin.ok(send(admin, adminReading, held), 201); // the administrator holds it
    await admin.ok(
      admin.patch(`/api/people/${bea.userId}`, { quota_bytes: rowBytes(bea.userId) + 1 }),
    );
    const same = await send(bea, beaReading, held);
    const fresh = await send(bea, beaReading, await png(8));
    expect([same.status, await code(same)]).toEqual([fresh.status, await code(fresh)]);
    expect(same.status).toBe(413);
    // with room, both answer with the same keys
    await admin.ok(admin.patch(`/api/people/${bea.userId}`, { quota_bytes: null }));
    const a = (await (await send(bea, beaReading, held)).json()) as Record<string, unknown>;
    const b = (await (await send(bea, beaReading, await png(9))).json()) as Record<string, unknown>;
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
  });
});

describe('the free-disk guard', () => {
  it('refuses an upload and a pack import when under 1 GiB is free, and lets them through at the line', async () => {
    const spy = vi.spyOn(disk, 'freeBytes');
    try {
      spy.mockResolvedValue(MIN_FREE_BYTES - 1);
      const held = await png(7); // a photo the instance already holds: the same answer as for any other
      for (const bytes of [held, await png(11)]) {
        const r = await send(admin, adminReading, bytes);
        expect(r.status).toBe(507);
        expect(await code(r)).toBe('DISK_LOW');
      }
      const zip = new FormData();
      zip.set(
        'file',
        new File(
          [new Uint8Array([80, 75, 5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
          'p.zip',
          { type: 'application/zip' },
        ),
      );
      zip.set('on_conflict', 'rename');
      const imp = await admin.request('POST', '/api/packs/import', { form: zip });
      expect(imp.status).toBe(507);
      expect(await code(imp)).toBe('DISK_LOW');
      expect(spy).toHaveBeenCalledWith(s.ctx.paths.data);
      spy.mockResolvedValue(MIN_FREE_BYTES);
      expect((await send(admin, adminReading, await png(12))).status).toBe(201);
    } finally {
      spy.mockRestore();
    }
  });

  it('lets an upload through when the filesystem cannot say how much is free', async () => {
    const spy = vi.spyOn(disk, 'freeBytes').mockRejectedValue(new Error('no statfs'));
    try {
      expect((await send(admin, adminReading, await png(13))).status).toBe(201);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('backups are never downloaded through the app (restore is the operator, with seshatctl)', () => {
  it('has no route that returns a backup archive', async () => {
    const backupRoutes = Object.keys(routes).filter((k) => /backup/i.test(k));
    expect(backupRoutes.sort()).toEqual(['GET /api/backups', 'POST /api/backups/run']);
    for (const k of backupRoutes)
      expect(
        (routes as Record<string, { responseType?: string }>)[k]?.responseType,
      ).toBeUndefined();
    await admin.ok(admin.post('/api/backups/run'), 201);
    const res = await admin.get('/api/backups');
    expect(res.headers.get('content-type')).toContain('application/json');
    const body = await res.text();
    expect(body).not.toContain('PK\u0003\u0004');
    expect(body.length).toBeLessThan(20_000);
  }, 60_000);
});
