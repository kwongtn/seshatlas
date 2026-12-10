// The entity transfer import and the search index, on the backend of the project (M11.2; ADR-0140, ADR-0150): `server` runs it on
// FTS5, `server-pg` on entities_search and readings_search. What an import creates or merges is indexed by the same adapter as a
// write of the API: a brought person is found by name, alias, summary and story, a brought reading by its question, its
// accepted interpretation and the names of the people it mentions, a merge re-indexes its target and the readings that name it, and
// a dry run writes nothing to either index. The index rows are read straight from the tables (test/search-tables.ts).
import { newId } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../../test/harness.js';
import { searchRowOf } from '../../test/search-tables.js';
import { dump, importOk, transferZip } from './testing.js';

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
type Hits = { items: { id: string }[] };
const people = async (q: string, who: TestClient = c) =>
  (await who.ok<Hits>(who.get(`/api/entities?q=${encodeURIComponent(q)}`))).items
    .map((i) => i.id)
    .sort();
const readingsFor = async (q: string, who: TestClient = c) =>
  (await who.ok<Hits>(who.get(`/api/readings?q=${encodeURIComponent(q)}`))).items
    .map((i) => i.id)
    .sort();

describe('a brought person and reading', () => {
  it('are indexed with every field, and found by the list and the reading search', async () => {
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          name: 'Ottoline Brackenridge',
          aliases: ['Otti'],
          summary: 'lamplighter of the east pier',
          stories: [
            {
              id: newId(),
              date: '2026-01-02',
              text: 'repaired the beacon mirror',
              tags: ['glasswork'],
            },
          ],
        },
      ],
      readings: [
        {
          id: newId(),
          question: 'Will the foghorn sound at dawn?',
          mentions: [i],
          interpretations: [{ id: newId(), body: 'The skerrywind favours patience.' }],
        },
      ],
    });
    const done = await importOk(c, zip, {}, false);
    expect(done.committed).toMatchObject({ entities_created: 1, readings_imported: 1 });
    const person = done.committed?.root_id ?? '';

    expect(await searchRowOf(db(), 'entities', person)).toEqual({
      name: 'Ottoline Brackenridge',
      aliases: 'Otti',
      summary: 'lamplighter of the east pier',
      stories: 'repaired the beacon mirror\nglasswork',
    });
    for (const q of ['brackenridge', 'OTTI', 'lamplighter', 'beacon mirror', 'glasswork'])
      expect(await people(q), q).toEqual([person]);

    const [reading] = await readingsFor('foghorn');
    expect(reading).toBeDefined();
    const row = await searchRowOf(db(), 'readings', reading ?? '');
    expect(row).toMatchObject({
      question: 'Will the foghorn sound at dawn?',
      entities: 'Ottoline Brackenridge\nOtti',
      interpretations: 'The skerrywind favours patience.',
    });
    expect(row?.cards).toContain('rws-1909/major-18'); // the cards of the cast are indexed too
    // by the question, by a mentioned person's name and alias, and by the text of the accepted interpretation
    for (const q of ['foghorn', 'brackenridge', 'otti', 'skerrywind'])
      expect(await readingsFor(q), q).toEqual([reading]);
    // never by what the import brought into another account
    expect(await people('brackenridge', bea)).toEqual([]);
    expect(await readingsFor('foghorn', bea)).toEqual([]);
  });

  it('an agent text of the file arrives pending, and a pending text is not indexed (P10)', async () => {
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Agentwritten Pellam' }],
      readings: [
        {
          id: newId(),
          question: 'Is the ferry running?',
          querent: { type: 'entity', id: i },
          interpretations: [
            { id: newId(), body: 'An agent says: glimmerwhale.', llm: true, channel: 'mcp' },
            { id: newId(), body: 'The person says: duskherring.' },
          ],
        },
      ],
    });
    await importOk(c, zip, {}, false);
    const [reading] = await readingsFor('ferry');
    const row = await searchRowOf(db(), 'readings', reading ?? '');
    expect(row?.interpretations).toBe('The person says: duskherring.');
    expect(await readingsFor('glimmerwhale')).toEqual([]);
    expect(await readingsFor('duskherring')).toEqual([reading]);
  });
});

describe('a merge', () => {
  it('re-indexes the target with its new alias and story, and the readings that name it', async () => {
    const target = (
      await c.ok<{ id: string }>(
        c.post('/api/entities', {
          type: 'person',
          name: 'Rowan Pike',
          aliases: ['Ro'],
          summary: 'a ropemaker',
        }),
        201,
      )
    ).id;
    const reading = (
      await c.ok<{ reading: { id: string } }>(
        c.post(
          '/api/readings',
          threeCard({ question: 'Does the rope hold?', mentions: [target], tags: [] }),
        ),
        201,
      )
    ).reading.id;
    expect((await searchRowOf(db(), 'readings', reading))?.entities).toBe('Rowan Pike\nRo');

    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          name: 'R. Pike',
          aliases: ['Ro', 'Tillerman'],
          summary: 'Theirs.',
          stories: [{ id: newId(), date: '2026-02-03', text: 'tarred the hawsers' }],
        },
      ],
    });
    const options = { decisions: { [i]: { action: 'merge', into: target, prefer: 'mine' } } };
    expect(await people('tillerman')).toEqual([]);
    const done = await importOk(c, zip, options, false);
    expect(done.committed?.entities_merged).toBe(1);

    const row = await searchRowOf(db(), 'entities', target);
    expect(row).toMatchObject({ name: 'Rowan Pike', summary: 'a ropemaker' });
    expect(row?.aliases?.split('\n')).toEqual(expect.arrayContaining(['Ro', 'Tillerman']));
    expect(row?.stories).toBe('tarred the hawsers');
    expect(await people('tillerman')).toEqual([target]);
    expect(await people('hawsers')).toEqual([target]);
    // the reading that mentions the target shows the new alias, and is found by it
    expect((await searchRowOf(db(), 'readings', reading))?.entities).toContain('Tillerman');
    expect(await readingsFor('tillerman')).toEqual([reading]);
  });
});

describe('a dry run', () => {
  it('writes nothing to either index (nor to any table)', async () => {
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Drysail Wrenfield', summary: 'never written' }],
      readings: [{ id: newId(), question: 'A question that is never written?', mentions: [i] }],
    });
    const before = await dump(s);
    const dry = await importOk(c, zip);
    expect(dry.entities).toHaveLength(1);
    expect(await dump(s)).toEqual(before);
    expect(await people('wrenfield')).toEqual([]);
    expect(await readingsFor('never written')).toEqual([]);
  });
});
