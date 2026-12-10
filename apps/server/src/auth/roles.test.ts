// Roles on the route table (MU.1, T5): every `access: 'admin'` route is for an admin only, enforced once by the dispatcher.
import { accessOf, type RouteKey, routes } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';

const ADMIN_ROUTES = (Object.entries(routes) as [RouteKey, (typeof routes)[RouteKey]][])
  .filter(([, spec]) => accessOf(spec) === 'admin')
  .map(([key]) => key);

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
});
afterEach(() => s.close());

it('the admin routes are the ones the instance owns', () => {
  expect(ADMIN_ROUTES.sort()).toEqual([
    'DELETE /api/glyph-sets/:id',
    'DELETE /api/people/:id',
    'DELETE /api/people/invites/:id',
    'GET /api/backups',
    'GET /api/instance-settings',
    'GET /api/people',
    'GET /api/people/invites',
    'GET /api/settings/storage',
    'PATCH /api/people/:id',
    'POST /api/backups/run',
    'POST /api/chart-diagrams/validate',
    'POST /api/glyph-sets',
    'POST /api/glyph-sets/validate',
    'POST /api/mirror/export',
    'POST /api/packs/import',
    'POST /api/people/:id/reset-link',
    'POST /api/people/invites',
    'PUT /api/instance-settings',
    'PUT /api/mcp/enabled',
  ]);
});

describe.each(ADMIN_ROUTES)('%s', (key) => {
  const [method, path] = key.split(' ') as [string, string];

  it('is refused 403 ADMIN_ONLY to a member, before anything is read from the request', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    const res = await bea.request(
      method,
      path,
      method === 'GET'
        ? {}
        : { body: '{not json', headers: { 'content-type': 'application/json' } },
    );
    expect(res.status).toBe(403);
    expect(((await res.json()) as { code: string }).code).toBe('ADMIN_ONLY');
  });

  it('is refused 401 to nobody before 403 to a member (a login is checked first)', async () => {
    const anon = s.newClient();
    await anon.get('/api/session');
    expect((await anon.request(method, path)).status).toBe(401);
  });

  it('is not refused for the admin', async () => {
    const res = await s.client.request(method, path, method === 'GET' ? {} : { json: {} });
    expect([401, 403]).not.toContain(res.status);
  });
});
