// The entity side of the search index, on the backend of the project (M11.2; ADR-0140, ADR-0150): `server` runs it on FTS5,
// `server-pg` on entities_search and readings_search. Every path that creates, edits, trashes, restores or purges a person leaves
// the index row it should, read straight from the table (test/search-tables.ts), and a text search through the API that finds, or
// no longer finds, the person and the readings that name them. The last block is the people list with a text filter on the cases
// of ADR-0140 decision 9: the same ids on both backends, except where the ADR names the difference (class (a) the fold goes
// further, class (b) FTS5 falls short of its own contract) and the test says which.
import {
  type EntityPurgeResult,
  type EntityView,
  type ReadingDetail,
  shortId,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backend } from '../db/backend.js';
import { entities } from '../db/schema.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { searchRowOf, searchRows, searchSeqs } from '../test/search-tables.js';

let s: TestServer;
let c: TestClient;
let bea: TestClient & { readonly userId: string };
beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  c = s.client;
  await c.setup('Ada');
  bea = await s.addUser({ name: 'Bea' });
}, 60_000);
afterAll(() => s.close());

const db = () => s.ctx.db;
type Hits = { items: { id: string }[]; next_cursor: string | null };
/** The ids a text search of the people list finds, sorted (the order of the list is not what is under test). */
const people = async (q: string, who: TestClient = c, extra = '') =>
  (await who.ok<Hits>(who.get(`/api/entities?q=${encodeURIComponent(q)}${extra}`))).items
    .map((i) => i.id)
    .sort();
/** The same for the readings list. */
const readingsFor = async (q: string, who: TestClient = c) =>
  (await who.ok<Hits>(who.get(`/api/readings?q=${encodeURIComponent(q)}`))).items
    .map((i) => i.id)
    .sort();
const person = async (body: Record<string, unknown>, who: TestClient = c) =>
  (await who.ok<EntityView>(who.post('/api/entities', { type: 'person', ...body }), 201)).id;
const readingAbout = async (id: string, over: Record<string, unknown> = {}) =>
  (
    await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ mentions: [id], tags: [], ...over })),
      201,
    )
  ).reading.id;
const seqOf = async (id: string) =>
  (await db().row(db().select({ seq: entities.seq }).from(entities).where(eq(entities.id, id))))
    ?.seq as number;
const indexed = async (kind: 'entities' | 'readings') => await searchSeqs(db(), kind);

describe('create', () => {
  it('indexes the name, the aliases and the summary, and the list finds the person by each', async () => {
    const id = await person({
      name: 'Zyrkan Ostmere',
      aliases: ['Zy Ostie', '佐克安'],
      summary: 'keeper of the quillfisher lamp',
    });
    expect(await searchRowOf(db(), 'entities', id)).toEqual({
      name: 'Zyrkan Ostmere',
      aliases: 'Zy Ostie\n佐克安',
      summary: 'keeper of the quillfisher lamp',
      stories: '',
    });
    // a word of each field; case; a Chinese alias by one, two and three characters; two tokens that must both match
    for (const q of ['ostmere', 'ZYRKAN', 'ostie', '佐', '克安', '佐克安', 'quillfisher lamp'])
      expect(await people(q), q).toEqual([id]);
    expect(await people('zyrkan quillfisher')).toEqual([id]);
    expect(await people('zyrkan nowhereword')).toEqual([]);
  });

  it('is private to the account: a person of the same name in another account is never found', async () => {
    const mine = await person({ name: 'Sharedname Xandrel', summary: 'adas notes' });
    const theirs = await person({ name: 'Sharedname Xandrel', summary: 'beas notes' }, bea);
    expect(await people('xandrel')).toEqual([mine]);
    expect(await people('xandrel', bea)).toEqual([theirs]);
    expect(await people('beas')).toEqual([]);
    expect(await people('adas', bea)).toEqual([]);
    expect(await indexed('entities')).toEqual(
      expect.arrayContaining([await seqOf(mine), await seqOf(theirs)]),
    );
  });
});

describe('edit', () => {
  it('replaces the row: the old name stops finding the person, and the readings that name them are re-indexed', async () => {
    const id = await person({ name: 'Mirabelle Quenth', aliases: ['Mimsy'] });
    const reading = await readingAbout(id, { question: 'Will she stay?' });
    expect((await searchRowOf(db(), 'readings', reading))?.entities).toBe(
      'Mirabelle Quenth\nMimsy',
    );
    expect(await readingsFor('quenth')).toEqual([reading]);
    expect(await people('quenth')).toEqual([id]);

    await c.ok(
      c.patch(`/api/entities/${id}`, { name: 'Mirabelle Vandrel', aliases: ['Mimsy', 'Zinnia'] }),
    );
    expect(await searchRowOf(db(), 'entities', id)).toMatchObject({
      name: 'Mirabelle Vandrel',
      aliases: 'Mimsy\nZinnia',
    });
    expect(await people('quenth')).toEqual([]);
    expect(await people('vandrel')).toEqual([id]);
    expect(await people('zinnia')).toEqual([id]);
    expect((await searchRowOf(db(), 'readings', reading))?.entities).toBe(
      'Mirabelle Vandrel\nMimsy\nZinnia',
    );
    expect(await readingsFor('quenth')).toEqual([]);
    expect(await readingsFor('zinnia')).toEqual([reading]);

    // a patch that leaves the names alone still re-indexes the summary
    await c.ok(c.patch(`/api/entities/${id}`, { summary: 'now a sailmaker' }));
    expect(await searchRowOf(db(), 'entities', id)).toMatchObject({ summary: 'now a sailmaker' });
    expect(await people('sailmaker')).toEqual([id]);
  });
});

describe('stories', () => {
  it('a story is indexed with its tags, and leaves the index when it is edited, deleted, and comes back on restore', async () => {
    const id = await person({ name: 'Storykeeper Alder' });
    const add = async (text: string, date: string, tags: string[] = []) =>
      await c.ok<{ id: string }>(c.post(`/api/entities/${id}/stories`, { date, text, tags }), 201);
    const stories = async () => (await searchRowOf(db(), 'entities', id))?.stories;

    const first = await add('met at the saltmarsh', '2026-03-02', ['harbour']);
    expect(await stories()).toBe('met at the saltmarsh\nharbour');
    expect(await people('saltmarsh')).toEqual([id]);
    expect(await people('harbour')).toEqual([id]);

    // an older date sorts first, stories are separated by a blank line
    const second = await add('sold the fogbell', '2026-01-05');
    expect(await stories()).toBe('sold the fogbell\n\nmet at the saltmarsh\nharbour');

    await c.ok(c.patch(`/api/stories/${first.id}`, { text: 'met at the reedbed' }));
    expect(await people('saltmarsh')).toEqual([]);
    expect(await people('reedbed')).toEqual([id]);

    await c.ok(c.delete(`/api/stories/${second.id}`));
    expect(await stories()).toBe('met at the reedbed\nharbour');
    expect(await people('fogbell')).toEqual([]);

    await c.ok(c.post(`/api/stories/${second.id}/restore`));
    expect(await stories()).toBe('sold the fogbell\n\nmet at the reedbed\nharbour');
    expect(await people('fogbell')).toEqual([id]);
  });
});

describe('trash and restore', () => {
  it('a trashed person leaves the live list and reading search, stays findable in the trash, and comes back on restore', async () => {
    const id = await person({ name: 'Trashable Orrin', aliases: ['Orrie'], summary: 'a tinsmith' });
    const reading = await readingAbout(id, { question: 'Is the shop open?' });
    const names = async () => (await searchRowOf(db(), 'readings', reading))?.entities;
    expect(await names()).toBe('Trashable Orrin\nOrrie');
    expect(await readingsFor('orrie')).toEqual([reading]);

    await c.ok(c.delete(`/api/entities/${id}`));
    expect(await people('orrin')).toEqual([]);
    expect(await people('orrin', c, '&deleted=only')).toEqual([id]);
    // the person's own row stays (the trash list searches it); the reading no longer shows the name
    expect(await searchRowOf(db(), 'entities', id)).toMatchObject({ name: 'Trashable Orrin' });
    expect(await names()).toBe('');
    expect(await readingsFor('orrie')).toEqual([]);

    await c.ok(c.post(`/api/entities/${id}/restore`));
    expect(await people('orrin')).toEqual([id]);
    expect(await people('orrin', c, '&deleted=only')).toEqual([]);
    expect(await names()).toBe('Trashable Orrin\nOrrie');
    expect(await readingsFor('orrie')).toEqual([reading]);
  });
});

describe('purge', () => {
  const N = 'Quillon';

  it("drops the person's row and re-indexes what the scrub rewrote: no row of either index holds the name", async () => {
    const e = await person({ name: `${N} Marsh`, aliases: [`${N}y`], summary: `${N} keeps bees` });
    const friend = await person({ name: 'Bystander Pell', summary: `knows ${N}y well` });
    await c.ok(
      c.post(`/api/entities/${friend}/stories`, { date: '2026-09-12', text: `${N} Marsh came by` }),
      201,
    );
    const reading = await readingAbout(e, {
      querent: { type: 'entity', id: e },
      mentions: [],
      question: `Will @${N}y stay? ${N} Marsh said so`,
      context_notes: `notes on ${N} Marsh`,
    });
    await c.ok(
      c.post(`/api/readings/${reading}/interpretations`, {
        channel: 'manual',
        body_markdown: `${N} Marsh should wait.`,
      }),
      201,
    );
    const seq = await seqOf(e);
    expect(await indexed('entities')).toContain(seq);
    expect(await people(N)).toEqual([e, friend].sort());
    expect(await readingsFor(N)).toEqual([reading]);

    await c.ok(c.delete(`/api/entities/${e}`));
    const done = await c.ok<EntityPurgeResult>(
      c.post(`/api/entities/${e}/purge`, {
        confirm: shortId(e),
        replace_with: 'placeholder',
        scrub: { mentions: true, plain_names: true },
      }),
    );
    const p = done.replaced_with;

    // the row is gone; nothing of the name is findable; the placeholder is where the person was
    expect(await indexed('entities')).not.toContain(seq);
    expect(await people(N)).toEqual([]);
    expect(await readingsFor(N)).toEqual([]);
    expect(await readingsFor(p)).toEqual([reading]);
    expect(await people(p)).toEqual([friend]);
    expect(await searchRowOf(db(), 'entities', friend)).toMatchObject({
      summary: `knows ${p} well`,
      stories: `${p} came by`,
    });
    expect((await searchRowOf(db(), 'readings', reading))?.interpretations).toBe(
      `${p} should wait.`,
    );
    // both tables, as stored: not one row holds the name
    const rows = JSON.stringify([
      ...(await searchRows(db(), 'readings')),
      ...(await searchRows(db(), 'entities')),
    ]);
    expect(rows.toLowerCase()).not.toContain(N.toLowerCase());
  });

  it('a purge without a scrub still drops the row, and leaves the other readings alone', async () => {
    const e = await person({ name: 'Plainpurge Harwick' });
    const reading = await readingAbout(e, { question: 'Plainpurge asks nothing' });
    const seq = await seqOf(e);
    await c.ok(c.delete(`/api/entities/${e}`));
    await c.ok(
      c.post(`/api/entities/${e}/purge`, {
        confirm: shortId(e),
        replace_with: 'anonymous',
        scrub: { mentions: false, plain_names: false },
      }),
    );
    expect(await indexed('entities')).not.toContain(seq);
    expect(await people('harwick')).toEqual([]);
    // the reading's own words stay, its entity names are the live ones (none now)
    expect(await readingsFor('plainpurge')).toEqual([reading]);
    expect((await searchRowOf(db(), 'readings', reading))?.entities).toBe('');
  });
});

describe('what the index never holds', () => {
  it('the facts of a property and the spellings of a person are not indexed', async () => {
    const FACING = 287.654321; // digits that appear nowhere else
    const house = await person({
      type: 'property',
      name: 'Hollowmere Villa',
      property: { facing_degrees: FACING, period: 3 },
    });
    const speller = await person({
      name: 'Pelham Ashgrove',
      spellings: { latin: 'Quorvath Illimbrook', hebrew: 'גבריאל פרלמוטר' },
    });
    expect(await people('hollowmere')).toEqual([house]);
    expect(await people('pelham')).toEqual([speller]);
    for (const q of ['287', String(FACING), 'Quorvath', 'Illimbrook', 'גבריאל', 'פרלמוטר'])
      expect(await people(q), q).toEqual([]);
    const rows = JSON.stringify(await searchRows(db(), 'entities'));
    for (const secret of ['654321', 'Quorvath', 'Illimbrook', 'גבריאל'])
      expect(rows).not.toContain(secret);
  });
});

describe('the people list with a text filter and its other filters', () => {
  it('filters by type and client flag, and pages by cursor, with the text filter on', async () => {
    const a = await person({ name: 'Pagemark Alpha' });
    const b = await person({ name: 'Pagemark Bravo', is_client: true });
    const pet = await person({ type: 'pet', name: 'Pagemark Biscuit' });
    expect(await people('pagemark')).toEqual([a, b, pet].sort());
    expect(await people('pagemark', c, '&type=pet')).toEqual([pet]);
    expect(await people('pagemark', c, '&is_client=true')).toEqual([b]);
    expect(await people('pagemark', c, '&is_client=false')).toEqual([a, pet].sort());

    // pages of one, in the order of the list (name, then id), until the cursor runs out
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < 5; i++) {
      const page: Hits = await c.ok<Hits>(
        c.get(`/api/entities?q=pagemark&limit=1${cursor ? `&cursor=${cursor}` : ''}`),
      );
      seen.push(...page.items.map((x) => x.id));
      cursor = page.next_cursor;
      if (!cursor) break;
    }
    expect(seen).toEqual([a, pet, b]); // Alpha, Biscuit, Bravo: by name
  });
});

// ADR-0140 decision 9: what the two backends do with the same query over the same people. The default is "the same ids";
// a case that differs names its class: (a) the PostgreSQL fold goes further by design (compatibility forms, ß, ...), (b) FTS5 falls
// short of its own contract (a LIKE on a 1 or 2 character token ignores accents). The difference is always "PostgreSQL finds more".
describe('the people list: the same ids on both backends (ADR-0140 decision 9)', () => {
  let t: TestServer;
  let k: TestClient;
  const id: Record<string, string> = {};
  const FIXTURES: Record<string, Record<string, unknown>> = {
    cafe: { name: 'Café Noirmont' },
    han: { name: '龙飞凤舞' },
    wide: { name: 'ＺＥＮＯＬＩＴＨ Gallowmere' },
    mixed: { name: 'McTavish Brightwater', aliases: ['qx Dobbin'] },
    german: { name: 'Straße Wendlow' },
    umlaut: { name: 'Jürgen Fallowby' },
    plain: { name: 'Gunther Plainfield' },
  };
  beforeAll(async () => {
    t = await testServer();
    k = t.client;
    await k.setup('Ada');
    for (const [key, body] of Object.entries(FIXTURES))
      id[key] = (
        await k.ok<EntityView>(k.post('/api/entities', { type: 'person', ...body }), 201)
      ).id;
  }, 60_000);
  afterAll(() => t.close());

  const find = async (q: string) =>
    (await k.ok<Hits>(k.get(`/api/entities?q=${encodeURIComponent(q)}`))).items
      .map((i) => i.id)
      .sort();
  const ids = (keys: string[]) => keys.map((key) => id[key] ?? key).sort();

  it('finds the same people for Latin, accents (3 characters or more), Chinese of 1, 2, 3 and 4 characters, case and full width', async () => {
    const same: [string, string[]][] = [
      ['noirmont', ['cafe']],
      ['cafe', ['cafe']], // the accent is folded on both: trigram with remove_diacritics, and the fold
      ['café', ['cafe']],
      ['CAFÉ', ['cafe']],
      ['CAFE noir', ['cafe']], // two tokens, both must match
      ['龙', ['han']],
      ['飞凤', ['han']],
      ['龙飞凤', ['han']],
      ['龙飞凤舞', ['han']],
      ['龙凤', []], // a substring, not a set of characters
      ['龍', []], // Simplified and Traditional are not unified
      ['mctavish', ['mixed']],
      ['BRIGHTWATER', ['mixed']],
      ['qx', ['mixed']], // a short token: ASCII case does not matter
      ['QX', ['mixed']],
      ['ＺＥＮＯ', ['wide']], // full width against the same full width
      ['wendlow', ['german']],
      ['nowhereword', []],
    ];
    for (const [q, keys] of same) expect(await find(q), q).toEqual(ids(keys));
  });

  it('differs only where the ADR says so, and then PostgreSQL finds more', async () => {
    const pg = backend === 'pg';
    // (a) the fold goes further: full width and ß are read as the letters they stand for
    expect(await find('zenolith'), 'full-width name, ASCII query').toEqual(ids(pg ? ['wide'] : []));
    expect(await find('strasse'), 'ß against ss').toEqual(ids(pg ? ['german'] : []));
    // (b) FTS5 falls short: the LIKE of a 1 or 2 character token ignores no accent, so `u` misses ü and `ü` misses u
    expect(await find('ü'), 'umlaut').toEqual(ids(pg ? ['umlaut', 'plain'] : ['umlaut']));
    expect(await find('u'), 'u').toEqual(ids(pg ? ['umlaut', 'plain'] : ['plain']));
  });
});
