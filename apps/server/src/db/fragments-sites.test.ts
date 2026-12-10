// The four sites where a wrong row set is a leak (P7), proved on the backend this project runs (SQLite in `server`, PostgreSQL 19
// in `server-pg`): which readings name an entity as querent, reader or mention, and which readings a client may not see.
// One account, one blocked entity (a client without consent) and one ordinary one, readings that name them in every role:
// the sets below fail if a filter is dropped (everything comes back) or inverted (only the others do). Each site runs through
// the fragments of db/fragments.ts; fragments.test.ts proves the fragments, this proves the sites that use them.
import type { BundleRender, EntityView, ReadingDetail } from '@seshatlas/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readingCounts, readingIdsOf } from '../entities/store.js';
import { hiddenSql } from '../mcp/visibility.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { users } from './schema.js';

let s: TestServer;
let c: TestClient;
let me: string;
let blocked: EntityView; // a client with no consent: nothing that names it may leave
let other: EntityView; // an ordinary person
const r: Record<string, string> = {};

const entity = (b: Record<string, unknown>) => c.ok<EntityView>(c.post('/api/entities', b), 201);
const reading = async (key: string, o: Record<string, unknown>) =>
  (r[key] = (
    await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ question: `marker-${key}`, tags: [], ...o })),
      201,
    )
  ).reading.id);
const ids = (...keys: string[]) => keys.map((k) => r[k] as string).sort();

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup('Ada');
  me = (await s.ctx.db.row(s.ctx.db.select({ id: users.id }).from(users)))?.id as string;
  blocked = await entity({
    type: 'person',
    name: 'Blocked Bea',
    aliases: ['Bea'],
    is_client: true,
  });
  other = await entity({ type: 'person', name: 'Other Olu', aliases: ['Olu'] });
  const named = { type: 'entity' } as const;
  // the blocked entity in every role, and trashed
  await reading('q', { querent: { ...named, id: blocked.id }, tags: ['shared'] });
  await reading('r', { reader: { ...named, id: blocked.id }, tags: ['shared'] });
  await reading('m', { mentions: [blocked.id], tags: ['shared'] });
  await reading('both', {
    querent: { ...named, id: blocked.id },
    reader: { ...named, id: blocked.id },
    mentions: [blocked.id],
    tags: ['shared'],
  });
  await reading('trashed', { querent: { ...named, id: blocked.id }, tags: ['shared'] });
  await c.ok(c.delete(`/api/readings/${r.trashed}`));
  // readings that do not name it
  await reading('ok', { mentions: [other.id], tags: ['shared'] });
  await reading('plain', { tags: ['shared'] });
  // the default related-readings path: a reading and what shares its mention of `other`
  await reading('around', { mentions: [other.id] });
  await reading('sharesMention', { mentions: [other.id] });
  await reading('sharesBoth', { mentions: [other.id, blocked.id] });
  await reading('unrelated', {});
}, 120_000);
afterAll(() => s.close());

const NAMES_BLOCKED = ['q', 'r', 'm', 'both', 'trashed', 'sharesBoth'];
const LIVE_NAMES_BLOCKED = ['q', 'r', 'm', 'both', 'sharesBoth'];
const ALL = [
  'q',
  'r',
  'm',
  'both',
  'trashed',
  'ok',
  'plain',
  'around',
  'sharesMention',
  'sharesBoth',
  'unrelated',
];

describe('readings/list.ts: the entity filter finds the readings that name the entity as querent, reader or mention', () => {
  it('lists those and only those (the trashed one stays out of the list)', async () => {
    const list = async (id: string) =>
      (await c.ok<{ items: { id: string }[] }>(c.get(`/api/readings?entity_id=${id}`))).items
        .map((i) => i.id)
        .sort();
    expect(await list(blocked.id)).toEqual(ids(...LIVE_NAMES_BLOCKED));
    expect(await list(other.id)).toEqual(ids('ok', 'around', 'sharesMention', 'sharesBoth'));
  });
});

describe('entities/store.ts: readingIdsOf and readingCounts', () => {
  it('readingIdsOf is every reading that names the entity in any role, trashed ones too', async () => {
    expect((await readingIdsOf(s.ctx.db, me, blocked.id)).sort()).toEqual(ids(...NAMES_BLOCKED));
    expect((await readingIdsOf(s.ctx.db, me, other.id)).sort()).toEqual(
      ids('ok', 'around', 'sharesMention', 'sharesBoth'),
    );
  });

  it('readingCounts counts each live reading once, whatever roles the entity has in it', async () => {
    const counts = await readingCounts(s.ctx.db, me, [blocked.id, other.id]);
    expect(counts.get(blocked.id)).toBe(LIVE_NAMES_BLOCKED.length); // `both` is one reading in three roles; `trashed` is not counted
    expect(counts.get(other.id)).toBe(4);
  });
});

describe('mcp/visibility.ts: hiddenSql leaves out the readings that name a hidden entity, and nothing else', () => {
  it('keeps exactly the readings that name none of the ids, trashed ones included', async () => {
    const kept = async (...hide: string[]) => {
      const where = hiddenSql(hide);
      if (!where) return undefined;
      return (
        await s.ctx.db.rawRows<{ id: string }>(
          sql`SELECT r.id AS id FROM readings r WHERE ${where}`,
        )
      )
        .map((x) => x.id)
        .sort();
    };
    expect(await kept()).toBeUndefined();
    expect(await kept(blocked.id)).toEqual(ids(...ALL.filter((k) => !NAMES_BLOCKED.includes(k))));
    expect(await kept(blocked.id, other.id)).toEqual(ids('plain', 'unrelated'));
    expect(await kept('no-such-entity')).toEqual(ids(...ALL));
  });
});

describe('llm/bundle.ts: related readings that name a blocked entity stay home, the rest are found', () => {
  const preview = async (id: string, body: Record<string, unknown>) =>
    (await c.ok<BundleRender>(c.post(`/api/readings/${id}/bundle-preview`, body))).markdown;

  it('a history by tag lists the readings that do not name the entity and none that do', async () => {
    const md = await preview(r.plain as string, {
      variant: 'history',
      history_filter: { tags: ['shared'] },
    });
    expect(md).toContain('marker-ok'); // the history of the tag holds it: it names `other`, not the blocked entity
    for (const k of NAMES_BLOCKED) expect(md, `marker-${k}`).not.toContain(`marker-${k}`);
  });

  it('the readings that share a mention are found (the mention is in the stored array), the one naming a blocked entity is not', async () => {
    const md = await preview(r.around as string, {});
    expect(md).toContain('marker-sharesMention');
    expect(md).toContain('marker-ok'); // mentions `other` too, though it shares nothing else with `around`
    expect(md).not.toContain('marker-sharesBoth'); // shares the mention of `other` but also names the blocked entity
    expect(md).not.toContain('marker-unrelated'); // shares nothing
    for (const k of ['q', 'r', 'm', 'both', 'trashed']) expect(md).not.toContain(`marker-${k}`);
  });
});
