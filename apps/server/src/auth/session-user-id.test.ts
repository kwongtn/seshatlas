// MU.3: the session names the account id, which the browser uses to namespace its personal keys and to notice a switch.
import type { SessionInfo } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
});
afterEach(() => s.close());

describe('GET /api/session carries user.id', () => {
  it('is the id of the signed-in account, different for each account, and absent when logged out', async () => {
    await s.client.setup('Ada');
    const bea = await s.addUser({ name: 'Bea' });
    const ada = await s.client.ok<SessionInfo>(s.client.get('/api/session'));
    const beaInfo = await bea.ok<SessionInfo>(bea.get('/api/session'));
    if (ada.state !== 'logged_in' || beaInfo.state !== 'logged_in')
      throw new Error('not logged in');
    expect(ada.user.id).toBeTruthy();
    expect(beaInfo.user.id).toBe(bea.userId);
    expect(ada.user.id).not.toBe(beaInfo.user.id);
    const out = s.newClient();
    expect(await out.ok<SessionInfo>(out.get('/api/session'))).not.toHaveProperty('user');
  });
});
