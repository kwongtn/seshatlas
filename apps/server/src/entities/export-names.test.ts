// M0-3 (docs/handoffs/mu-0a-status.md, MU.5a): the per-entity export and the subject-access zip named their files from every
// account's entities, so another account's "Alex Tan" pushed this account's to `alex-tan-<id>` (and a name collision between two
// accounts changed what each person's own export looked like). The names now come from the one account.
import { strFromU8, unzipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

const open: TestServer[] = [];
afterEach(async () => {
  for (const s of open.splice(0)) await s.close();
});

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** One person's journal: a client called "Alex Tan" with a reading of theirs, and a second person with another name. */
async function journal(c: TestClient): Promise<{ client: string }> {
  const client = await c.ok<{ id: string }>(
    c.post('/api/entities', {
      type: 'person',
      name: 'Alex Tan',
      is_client: true,
      summary: 'a client',
    }),
    201,
  );
  const friend = await c.ok<{ id: string }>(
    c.post('/api/entities', { type: 'person', name: 'Sam Lee', summary: 'a friend' }),
    201,
  );
  await c.ok(
    c.put(`/api/entities/${friend.id}/links`, {
      links: [{ entity_id: client.id, relation: 'friend' }],
    }),
  );
  await c.ok(
    c.post(
      '/api/readings',
      threeCard({
        question: 'About Alex?',
        querent: { type: 'entity', id: client.id },
        mentions: [friend.id],
      }),
    ),
    201,
  );
  return { client: client.id };
}

/** Every file of a zip, with ids made comparable between two servers. */
async function zipOf(c: TestClient, path: string): Promise<Record<string, string>> {
  const res = await c.get(path);
  expect(res.status, path).toBe(200);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  const out: Record<string, string> = {};
  for (const [name, data] of Object.entries(files))
    out[name.replace(UUID, '<id>')] =
      name.endsWith('.png') || name.endsWith('.webp') ? '' : strFromU8(data).replace(UUID, '<id>');
  return out;
}

describe('file names of the per-entity and subject exports', () => {
  it('are the same as if no other account existed, even when the other account owns many entities with the same names', async () => {
    // the account alone
    const solo = await testServer();
    open.push(solo);
    await solo.client.setup('Ada');
    const alone = await journal(solo.client);

    // the same account on an instance where Bea, who started first, owns ten "Alex Tan" and ten "Sam Lee"
    const shared = await testServer();
    open.push(shared);
    await shared.client.setup('Ada');
    const bea = await shared.addUser({ name: 'Bea' });
    for (let i = 0; i < 10; i++) {
      await bea.ok(
        bea.post('/api/entities', { type: 'person', name: 'Alex Tan', summary: `b${i}` }),
        201,
      );
      await bea.ok(
        bea.post('/api/entities', { type: 'person', name: 'Sam Lee', summary: `b${i}` }),
        201,
      );
    }
    const withBea = await journal(shared.client);

    for (const path of ['export', 'subject-export']) {
      const one = await zipOf(solo.client, `/api/entities/${alone.client}/${path}`);
      const two = await zipOf(shared.client, `/api/entities/${withBea.client}/${path}`);
      expect(Object.keys(two).sort(), path).toEqual(Object.keys(one).sort());
      expect(two, path).toEqual(one);
    }
    // and the link the reading file shows is the plain one (the names are Ada's own)
    const own = await zipOf(shared.client, `/api/entities/${withBea.client}/export`);
    const readingFile = Object.entries(own).find(([n]) => n.startsWith('readings/'))?.[1] ?? '';
    expect(readingFile).toContain('Querent: [[entities/alex-tan]]');
    expect(readingFile).toContain('[[entities/sam-lee]]');
  });
});
