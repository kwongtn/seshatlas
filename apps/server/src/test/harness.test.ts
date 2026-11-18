// The harness's own proof: `addUser()` gives a second, separately logged-in account (MU.0b).
import type { ReadingDetail, SessionInfo } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type TestServer, testServer, threeCard } from './harness.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
});
afterEach(() => s.close());

describe('addUser()', () => {
  it('logs in a second account that GET /api/session tells apart from the first', async () => {
    const a = s.client;
    await a.setup('Ada');
    const b = await s.addUser({ name: 'Bea' });
    const sa = await a.ok<SessionInfo>(a.get('/api/session'));
    const sb = await b.ok<SessionInfo>(b.get('/api/session'));
    expect(sa).toMatchObject({ state: 'logged_in', user: { name: 'Ada' } });
    expect(sb).toMatchObject({ state: 'logged_in', user: { name: 'Bea' } });
    expect(b.userId).toBeTruthy();
    expect(sa.csrf_token).not.toBe(sb.csrf_token);
    // A second account can also make a third; the jars do not mix.
    const c = await s.addUser();
    expect((await c.ok<{ user?: { name: string } }>(c.get('/api/session'))).user?.name).toBe(
      'User 3',
    );
    expect(c.userId).not.toBe(b.userId);
  });

  it('keeps one account out of another account reading, with the answer an unknown id gets', async () => {
    const a = s.client;
    await a.setup('Ada');
    const b = await s.addUser();
    const mine = (await a.ok<ReadingDetail>(a.post('/api/readings', threeCard()), 201)).reading.id;
    const own = await a.get(`/api/readings/${mine}`);
    expect(own.status).toBe(200);
    const foreign = await b.get(`/api/readings/${mine}`);
    const unknown = await b.get('/api/readings/019ae0a0-0000-7000-8000-000000000000');
    expect(foreign.status).toBe(404);
    expect(foreign.status).toBe(unknown.status);
    expect(await foreign.json()).toEqual(await unknown.json());
    // Writes carry B's CSRF token and are refused the same way.
    expect(
      (await b.patch(`/api/readings/${mine}`, { question: 'mine now', expected_revision: 1 }))
        .status,
    ).toBe(404);
    const list = await b.ok<{ items: unknown[] }>(b.get('/api/readings'));
    expect(list.items).toEqual([]);
  });

  it('also works for a logged-out first account: no cookie is shared', async () => {
    await s.client.setup('Ada');
    const b = await s.addUser();
    await b.post('/api/logout');
    expect((await s.client.get('/api/session')).status).toBe(200);
    expect((await s.client.get('/api/readings')).status).toBe(200);
    expect((await b.get('/api/readings')).status).toBe(401);
  });
});
