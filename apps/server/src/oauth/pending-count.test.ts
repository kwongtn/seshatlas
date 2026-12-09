// "Waiting for review" on a connected app (oauth/clients.ts `appView`): the pending, live interpretations whose AUTHOR is that app, read
// from the author JSON through a fragment of db/fragments.ts. Proved on the backend this project runs (SQLite in `server`, PostgreSQL 19
// in `server-pg`). Two apps share one reading: a filter that is dropped gives both the same total, one that is inverted swaps them.
import type { ConnectedApp, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { insertInterpretation, tokenFor } from '../mcp/fixtures-b.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let srv: TestServer;
let owner: TestClient;
let appA: { token: string; id: string };
let appB: { token: string; id: string };
let target: string;

beforeAll(async () => {
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  appA = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'App A' });
  appB = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'App B' });
  target = (await owner.ok<ReadingDetail>(owner.post('/api/readings', threeCard({})), 201)).reading
    .id;
}, 60_000);
afterAll(() => srv.close());

const waiting = async () =>
  Object.fromEntries(
    (await owner.ok<ConnectedApp[]>(owner.get('/api/connected-apps'))).map((a) => [
      a.id,
      a.pending_interpretations,
    ]),
  );

describe('a connected app counts its own waiting interpretations', () => {
  it('counts the pending ones of each app, none of the reviewed ones, and drops one when it is reviewed', async () => {
    expect(await waiting()).toEqual({ [appA.id]: 0, [appB.id]: 0 });
    const first = await insertInterpretation(srv, { reading_id: target, client_id: appA.id });
    await insertInterpretation(srv, { reading_id: target, client_id: appA.id });
    await insertInterpretation(srv, { reading_id: target, client_id: appA.id, status: 'rejected' });
    await insertInterpretation(srv, { reading_id: target, client_id: appA.id, status: 'accepted' });
    await insertInterpretation(srv, { reading_id: target, client_id: appB.id });
    expect(await waiting()).toEqual({ [appA.id]: 2, [appB.id]: 1 });
    await owner.ok(owner.post(`/api/interpretations/${first}/reject`, {}));
    expect(await waiting()).toEqual({ [appA.id]: 1, [appB.id]: 1 });
  });
});
