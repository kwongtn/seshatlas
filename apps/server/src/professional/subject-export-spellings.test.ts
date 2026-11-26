// MM.3c.1 (SPEC 10.5): the spellings typed on an entry are name terms in the subject-access zip too. A person who is not
// linked to the client is replaced by their pseudonym wherever a spelling of theirs is typed; a linked person keeps the
// name the client knows, and the client's own record carries the client's own spellings.
import type { EntityView } from '@seshatlas/core';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

const SAME_ORIGIN = { headers: { 'sec-fetch-site': 'same-origin' } };
const STRANGER_LATIN = 'Ludovic Penhallow-Strang';
const STRANGER_HEBREW = 'לודוביק';
const LINKED_LATIN = 'Marisol Tregarthen-Vey';

let s: TestServer;
let c: TestClient;
const person = (name: string, extra: Record<string, unknown> = {}) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name, ...extra }), 201);

let client: EntityView;
let stranger: EntityView;

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  client = await person('Alex Wong', {
    is_client: true,
    spellings: { latin: 'Alecks Wong', hebrew: 'אלכס' },
  });
  const linked = await person('Samira Linked', { spellings: { latin: LINKED_LATIN } });
  stranger = await person('Bobby Stranger', {
    spellings: { latin: STRANGER_LATIN, hebrew: STRANGER_HEBREW },
  });
  await c.ok(
    c.put(`/api/entities/${client.id}/links`, {
      links: [{ entity_id: linked.id, relation: 'sister' }],
    }),
  );
  await c.ok(
    c.post(`/api/entities/${client.id}/stories`, {
      date: '2026-09-12',
      text: `Moved house; ${STRANGER_LATIN} helped, and so did ל${STRANGER_HEBREW}. ${LINKED_LATIN} came too.`,
    }),
    201,
  );
}, 60_000);
afterAll(() => s?.close());

describe('the subject-access zip', () => {
  it('replaces a spelling of a person who is not linked by their pseudonym, and keeps a linked person’s', async () => {
    const res = await c.get(`/api/entities/${client.id}/subject-export`, SAME_ORIGIN);
    expect(res.status).toBe(200);
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const doc = parse(strFromU8(files['client.yaml'] ?? new Uint8Array()));
    // the stranger's spellings are gone from the client's story, replaced by the pseudonym; the linked one stays
    expect(doc.entity.stories[0].text).toBe(
      `Moved house; ${stranger.pseudonym} helped, and so did ל${stranger.pseudonym}. ${LINKED_LATIN} came too.`,
    );
    const everything = Object.values(files)
      .map((b) => strFromU8(b))
      .join('\n');
    for (const gone of ['Penhallow', 'Ludovic', STRANGER_HEBREW]) {
      expect(everything, gone).not.toContain(gone);
    }
    expect(everything).toContain('Tregarthen-Vey');
  });

  it('carries the client’s own spellings in their record', async () => {
    const res = await c.get(`/api/entities/${client.id}/subject-export`, SAME_ORIGIN);
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const doc = parse(strFromU8(files['client.yaml'] ?? new Uint8Array()));
    expect(doc.entity.spellings).toEqual({ latin: 'Alecks Wong', hebrew: 'אלכס' });
  });
});
