// The cursor of the readings list is made by the server (readings/list.ts `decodeCursor`). A key that holds U+0000 was edited, and
// PostgreSQL text cannot hold one (22021 on the bound id), so it is the 400 of any cursor that does not belong, on both backends.
import type { ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  for (const day of ['01', '02', '03'])
    await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ occurred_at: `2026-02-${day}T10:00:00+08:00` })),
      201,
    );
}, 60_000);
afterAll(() => s.close());

type Made = { k: [number, string] } & Record<string, unknown>;
const decode = (cursor: string) =>
  JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as Made;
const encode = (made: unknown) => Buffer.from(JSON.stringify(made)).toString('base64url');

it('refuses a cursor whose id was edited to hold U+0000 with the 400 of any foreign cursor, not a 500', async () => {
  const page = await c.ok<{ next_cursor: string }>(c.get('/api/readings?limit=1'));
  const made = decode(page.next_cursor);
  const get = (cursor: string) => c.get(`/api/readings?limit=1&cursor=${cursor}`);
  expect((await get(page.next_cursor)).status).toBe(200); // the cursor as the server made it
  const id = made.k[1];
  for (const edited of [
    `${id}\u0000`,
    `\u0000${id}`,
    `${id.slice(0, 4)}\u0000${id.slice(4)}`,
    '\u0000',
  ]) {
    const res = await get(encode({ ...made, k: [made.k[0], edited] }));
    expect(res.status, `the edited id of ${edited.length} units`).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'BAD_REQUEST' });
  }
});
