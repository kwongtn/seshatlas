// M11 parallel claims in mcp/: since the async conversion another request can run at every await, so the cap on one app's
// waiting interpretations (100) and the interpretation that uses a slot must be decided in one transaction. Each test starts its
// calls in one tick (`Promise.all`) and expects what a serial order gives.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { interpretations } from '../db/schema.js';
import { type TestServer, testServer } from '../test/harness.js';
import { addPending, insertInterpretation, tokenFor } from './fixtures-b.js';
import { newReading } from './testing.js';

let srv: TestServer;
beforeAll(async () => {
  srv = await testServer();
  await srv.client.setup();
}, 60_000);
afterAll(() => srv.close());

/** The pending, live interpretations one app has waiting (portable: the JSON is read in TypeScript). */
const waiting = async (clientId: string) =>
  (await srv.ctx.db.rows(srv.ctx.db.select().from(interpretations))).filter(
    (r) =>
      r.status === 'pending' &&
      r.deleted_at === null &&
      r.author.type === 'llm' &&
      r.author.client_id === clientId,
  ).length;

describe('the per-client cap of waiting interpretations (H-H3-01)', () => {
  it('8 calls of one app in one tick with 98 waiting: two are stored, six are UNAVAILABLE, another app is not touched', async () => {
    const target = await newReading(srv.client, { question: 'Parallel cap' });
    const chatty = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'Chatty' });
    const quiet = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'Quiet' });
    for (let i = 0; i < 98; i++)
      await insertInterpretation(srv, { reading_id: target, client_id: chatty.id });

    const replies = await Promise.all([
      ...Array.from({ length: 8 }, (_, i) =>
        addPending(srv, chatty.token, target, `Parallel ${i}.`),
      ),
      ...Array.from({ length: 2 }, (_, i) => addPending(srv, quiet.token, target, `Beside ${i}.`)),
    ]);
    const chattyReplies = replies.slice(0, 8);
    const quietReplies = replies.slice(8);
    expect(chattyReplies.filter((r) => !r.isError)).toHaveLength(2);
    const refused = chattyReplies.filter((r) => r.isError);
    expect(refused).toHaveLength(6);
    for (const r of refused) {
      expect(JSON.parse(r.text)).toMatchObject({ error: 'UNAVAILABLE' });
      expect(JSON.parse(r.text).message).toMatch(/waiting for review/);
    }
    expect(quietReplies.map((r) => r.isError)).toEqual([false, false]);
    expect(await waiting(chatty.id)).toBe(100);
    expect(await waiting(quiet.id)).toBe(2);
  });

  it('the same race with the other app’s calls in the same tick: each app keeps its own count', async () => {
    const target = await newReading(srv.client, { question: 'Two apps at once' });
    const a = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'A' });
    const b = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'B' });
    for (let i = 0; i < 99; i++) {
      await insertInterpretation(srv, { reading_id: target, client_id: a.id });
      if (i < 98) await insertInterpretation(srv, { reading_id: target, client_id: b.id });
    }
    const replies = await Promise.all(
      [a, b, a, b, a, b].map((t, i) => addPending(srv, t.token, target, `Mixed ${i}.`)),
    );
    // A has one slot (99 waiting), B has two (98 waiting): of A's three calls one is stored, of B's three two are.
    expect(replies.filter((r, i) => i % 2 === 0 && !r.isError)).toHaveLength(1);
    expect(replies.filter((r, i) => i % 2 === 1 && !r.isError)).toHaveLength(2);
    expect(await waiting(a.id)).toBe(100);
    expect(await waiting(b.id)).toBe(100);
  });
});
