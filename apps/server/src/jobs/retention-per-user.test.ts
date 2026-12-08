// sqlite-only: raw SQLite handle (sqliteClient)
// The monthly retention check visits each account on its own (MU.5a, contract 3.9): each person's clients, each person's
// `purge_after_months`, each person's zone, and one account's row never names another account's client.
import { toOffsetTimestamp } from '@seshatlas/core';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { runRetention } from './run.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
});
afterEach(() => s.close());

const client = async (c: TestClient, name: string, months: number) =>
  (
    await c.ok<{ id: string }>(
      c.post('/api/entities', {
        type: 'person',
        name,
        is_client: true,
        client: { purge_after_months: months },
      }),
      201,
    )
  ).id;

it('uses each person’s own clients, own policy and own zone, and never another account’s', async () => {
  const bea = await s.addUser({ name: 'Bea', tz: 'America/New_York' });
  const ada1 = await client(s.client, 'Ada One', 1); // due after a month
  await client(s.client, 'Ada Long', 24); // not due
  const bea1 = await client(bea, 'Bea One', 2); // due after two months
  await client(bea, 'Bea Long', 36); // not due
  s.advance(70 * 24 * 3_600_000);
  expect(await runRetention(s.ctx, 'manual')).toBe(2);
  const rows = sqliteClient(s.ctx.db)
    .prepare(
      "SELECT user_id, created_at, details FROM audit_events WHERE action = 'retention.due' ORDER BY id",
    )
    .all() as { user_id: string; created_at: string; details: string }[];
  const adaId = (
    sqliteClient(s.ctx.db).prepare("SELECT id FROM users WHERE username = 'ada'").get() as {
      id: string;
    }
  ).id;
  const byUser = new Map(rows.map((r) => [r.user_id, r]));
  expect(JSON.parse(byUser.get(adaId)?.details ?? '{}').entity_ids).toEqual([ada1]);
  expect(JSON.parse(byUser.get(bea.userId)?.details ?? '{}').entity_ids).toEqual([bea1]);
  const offset = (tz: string) => toOffsetTimestamp(s.ctx.clock(), tz).slice(19);
  expect(byUser.get(adaId)?.created_at.endsWith(offset('Asia/Kuala_Lumpur'))).toBe(true);
  expect(byUser.get(bea.userId)?.created_at.endsWith(offset('America/New_York'))).toBe(true);
});
