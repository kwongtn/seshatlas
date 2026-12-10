// M11.4 (ADR-0155 decision 4): a session revocation and its audit row are one transaction. Before, the revocation committed
// through the root handle and `audit()` wrote afterwards, so a database that went away in between answered 503 for a
// revocation that had happened, with no audit row. The audit write is made to fail here as an outage would make it fail.
import { SessionList } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DbError } from '../db/exec.js';
import { PASSPHRASE, type TestClient, type TestServer, testServer } from '../test/harness.js';

const outage = vi.hoisted(() => ({ on: false }));
vi.mock('../jobs/audit.js', async (original) => {
  const real = await original<typeof import('../jobs/audit.js')>();
  return {
    ...real,
    audit: async (...a: Parameters<typeof real.audit>) => {
      if (outage.on)
        throw new DbError({
          kind: 'unavailable',
          code: 'ECONNREFUSED',
          backend: 'pg',
          message: 'The PostgreSQL server cannot be reached.',
        });
      return await real.audit(...a);
    },
  };
});

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup();
});
afterEach(async () => {
  outage.on = false;
  await s.close();
});

const list = async (c: TestClient) => SessionList.parse(await c.ok(c.get('/api/sessions'))).items;
async function otherDevice(): Promise<TestClient> {
  const c = s.newClient();
  await c.get('/api/session');
  await c.ok(c.post('/api/login', { passphrase: PASSPHRASE }));
  return c;
}

describe('a revocation whose audit row cannot be written is not made', () => {
  it('DELETE /api/sessions/:id: a 503, and the other device is still signed in', async () => {
    const other = await otherDevice();
    const target = (await list(s.client)).find((x) => !x.current);
    outage.on = true;
    const res = await s.client.delete(`/api/sessions/${target?.id ?? ''}`);
    outage.on = false;
    expect(res.status).toBe(503);
    expect((await other.get('/api/settings')).status).toBe(200);
    expect(await list(s.client)).toHaveLength(2);
  });

  it('POST /api/sessions/revoke-others: a 503, and the other device is still signed in', async () => {
    const other = await otherDevice();
    outage.on = true;
    const res = await s.client.post('/api/sessions/revoke-others');
    outage.on = false;
    expect(res.status).toBe(503);
    expect((await other.get('/api/settings')).status).toBe(200);
    expect(await list(s.client)).toHaveLength(2);
  });
});
