// sqlite-only: raw SQLite handle (sqliteClient)
// Which zone a server-written stamp is in (MU.1): the caller's (`reqNow`), a given person's (`userTz`), or the instance's.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sqliteClient } from './db/sqlite.js';
import type { Req } from './http/request.js';
import { type TestClient, type TestServer, testServer } from './test/harness.js';
import { instanceTz, reqNow, reqTz, serverNow, userTz } from './time.js';

// The harness clock is 2026-10-31T09:48:00Z: 17:48 in Kuala Lumpur, 05:48 in New York (daylight time until 1 November).
let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
});
afterEach(() => s.close());

describe('reqNow', () => {
  it('stamps each caller in their own zone', async () => {
    const bea = await s.addUser({ name: 'Bea', tz: 'America/New_York' });
    const story = async (c: TestClient, who: string) => {
      const e = await c.ok<{ id: string }>(
        c.post('/api/entities', { type: 'pet', name: who }),
        201,
      );
      return c.ok<{ created_at: string }>(
        c.post(`/api/entities/${e.id}/stories`, { date: '2026-10-31', text: 'A note.' }),
        201,
      );
    };
    expect((await story(s.client, 'Rex')).created_at).toBe('2026-10-31T17:48:00+08:00');
    expect((await story(bea, 'Tom')).created_at).toBe('2026-10-31T05:48:00-04:00');
  });

  it('follows the person when they change their zone', async () => {
    const d = await s.client.ok<Record<string, unknown>>(s.client.get('/api/settings'));
    const { ics_feed_url: _f, providers: _p, updated_at: _u, ...rest } = d;
    await s.client.ok(s.client.put('/api/settings', { ...rest, tz: 'Europe/Paris' }));
    const e = await s.client.ok<{ id: string }>(
      s.client.post('/api/entities', { type: 'pet', name: 'Rex' }),
      201,
    );
    const story = await s.client.ok<{ created_at: string }>(
      s.client.post(`/api/entities/${e.id}/stories`, { date: '2026-10-31', text: 'A note.' }),
      201,
    );
    expect(story.created_at).toBe('2026-10-31T10:48:00+01:00');
  });

  it('reads the zone once per request', async () => {
    const user = sqliteClient(s.ctx.db).prepare('SELECT id FROM users').get() as { id: string };
    const req = { app: s.ctx, session: { userId: user.id, role: 'admin' } } as unknown as Req;
    expect(await reqTz(req)).toBe('Asia/Kuala_Lumpur');
    sqliteClient(s.ctx.db)
      .prepare("UPDATE settings SET data = json_set(data, '$.tz', 'UTC')")
      .run();
    expect(await reqNow(req)).toBe('2026-10-31T17:48:00+08:00'); // still the zone read first
    expect(await reqTz(req)).toBe('Asia/Kuala_Lumpur'); // cached on the request, not read again
    expect(await userTz(s.ctx, user.id)).toBe('UTC'); // a new request reads it afresh
  });

  it('falls back to the instance zone with no session or no settings', async () => {
    const anon = { app: s.ctx, session: null } as unknown as Req;
    expect(await reqTz(anon)).toBe('Asia/Kuala_Lumpur');
    expect(await userTz(s.ctx, null)).toBe('Asia/Kuala_Lumpur');
    expect(await userTz(s.ctx, 'nobody')).toBe('Asia/Kuala_Lumpur');
  });
});

describe('serverNow(app) uses the instance default zone', () => {
  it('is the zone the first account chose at setup, and follows the admin setting', async () => {
    expect(await instanceTz(s.ctx)).toBe('Asia/Kuala_Lumpur');
    expect(await serverNow(s.ctx)).toBe('2026-10-31T17:48:00+08:00');
    await s.client.ok(s.client.put('/api/instance-settings', { default_tz: 'Europe/Paris' }));
    expect(await serverNow(s.ctx)).toBe('2026-10-31T10:48:00+01:00');
    expect(await serverNow(s.ctx, 'UTC')).toBe('2026-10-31T09:48:00+00:00');
  });

  it('falls back to the operator zone while the instance row does not exist', async () => {
    sqliteClient(s.ctx.db).prepare('DELETE FROM instance_settings').run();
    expect(await instanceTz(s.ctx)).toBe(s.ctx.config.defaultTz);
  });
});
