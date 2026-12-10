// The mirror import and the search index, on the backend of the project (M11.2; ADR-0140, ADR-0150): `server` runs it on FTS5,
// `server-pg` on entities_search and readings_search. The index is derived data and never part of a mirror: an import into an
// empty database writes it again, row by row, through the same adapter as every other write, so a person and a reading that come
// in are findable, hold exactly the text the source indexed (P10: accepted, live interpretation text only), and no row is missing
// or left over. The rows are read straight from the tables (test/search-tables.ts) and compared with the source's by id.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { EntityView, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { entities as entitiesTable, readings as readingsTable } from '../db/schema.js';
import { addPending, tokenFor } from '../mcp/fixtures-b.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { ownerSeqs, type SearchKind, searchRowOf, searchSeqs } from '../test/search-tables.js';
import { exportMirror } from './export.js';
import { importMirror } from './import.js';

let a: TestServer;
let b: TestServer;
let dir: string;
const ids: Record<SearchKind, string[]> = { readings: [], entities: [] };
let person = '';
let reading = '';

beforeAll(async () => {
  a = await testServer();
  b = await testServer();
  dir = await mkdtemp(join(tmpdir(), 'seshatlas-mirror-search-'));
  const c = a.client;
  await c.setup('Ada');
  person = (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Mirrorperson Oswin',
        aliases: ['Oz', '奥斯温'],
        summary: 'weaver of nets',
      }),
      201,
    )
  ).id;
  await c.ok(
    c.post(`/api/entities/${person}/stories`, {
      date: '2026-04-05',
      text: 'mended the main sail',
      tags: ['canvaswork'],
    }),
    201,
  );
  const gone = (
    await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Trashedmirror Wendell' }),
      201,
    )
  ).id;
  reading = (
    await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({ question: 'Does the net hold?', mentions: [person, gone], tags: ['sea'] }),
      ),
      201,
    )
  ).reading.id;
  await c.ok(c.delete(`/api/entities/${gone}`)); // trashed after the reading named it: the reading's index drops the name
  const text = (body_markdown: string) =>
    c.ok<{ interpretation: { id: string } }>(
      c.post(`/api/readings/${reading}/interpretations`, { channel: 'manual', body_markdown }),
      201,
    );
  await text('The wavelength favours patience, glimmerfin.');
  const removed = await text('Soft-deleted words: stormpetrel.');
  await c.ok(c.delete(`/api/interpretations/${removed.interpretation.id}`));
  const app = await tokenFor(a, { scopes: ['readings:read', 'interpretations:write'] });
  await addPending(a, app.token, reading, 'An agent waits: duskwhale.');
  // a second reading, trashed: its row stays in the index of both databases
  const second = (
    await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ question: 'Was the quay sold?', tags: [] })),
      201,
    )
  ).reading.id;
  await c.ok(c.delete(`/api/readings/${second}`));

  await exportMirror(a.ctx, dir);
  await importMirror(b.ctx, dir);
  for (const [kind, table] of [
    ['readings', readingsTable],
    ['entities', entitiesTable],
  ] as const)
    ids[kind] = (await a.ctx.db.rows(a.ctx.db.select({ id: table.id }).from(table)))
      .map((r) => r.id)
      .sort();
  await b.client.setup('Ada'); // claims the account the import brought: the API answers now
}, 120_000);
afterAll(async () => {
  await a?.close();
  await b?.close();
  if (dir) await rm(dir, { recursive: true, force: true });
});

type Hits = { items: { id: string }[] };
const readingsFor = async (srv: TestServer, q: string) =>
  (await srv.client.ok<Hits>(srv.client.get(`/api/readings?q=${encodeURIComponent(q)}`))).items
    .map((i) => i.id)
    .sort();
const people = async (srv: TestServer, q: string, extra = '') =>
  (
    await srv.client.ok<Hits>(srv.client.get(`/api/entities?q=${encodeURIComponent(q)}${extra}`))
  ).items
    .map((i) => i.id)
    .sort();

describe('a mirror imported into an empty database', () => {
  it('has the rows the source has: every reading and person indexed with the same text, none missing and none left over', async () => {
    expect(ids.readings).toHaveLength(2);
    expect(ids.entities).toHaveLength(2);
    for (const kind of ['readings', 'entities'] as const) {
      for (const id of ids[kind]) {
        const fromSource = await searchRowOf(a.ctx.db, kind, id);
        expect(fromSource, `${kind} in the source`).toBeDefined();
        expect(await searchRowOf(b.ctx.db, kind, id), `${kind} after the import`).toEqual(
          fromSource,
        );
      }
      // the index of each database holds a row for every owner and for nothing else
      expect(await searchSeqs(a.ctx.db, kind)).toEqual(await ownerSeqs(a.ctx.db, kind));
      expect(await searchSeqs(b.ctx.db, kind)).toEqual(await ownerSeqs(b.ctx.db, kind));
    }
  });

  it('holds the person with name, aliases, summary and story, and the reading with the live accepted text only (P10)', async () => {
    expect(await searchRowOf(b.ctx.db, 'entities', person)).toEqual({
      name: 'Mirrorperson Oswin',
      aliases: 'Oz\n奥斯温',
      summary: 'weaver of nets',
      stories: 'mended the main sail\ncanvaswork',
    });
    const row = await searchRowOf(b.ctx.db, 'readings', reading);
    expect(row).toMatchObject({
      question: 'Does the net hold?',
      tags: 'sea',
      interpretations: 'The wavelength favours patience, glimmerfin.',
      // only the live person: the trashed one's name is not shown
      entities: 'Mirrorperson Oswin\nOz\n奥斯温',
    });
  });

  it('finds them through the API of the new database: by name, alias (also Chinese), summary, story, question and interpretation', async () => {
    for (const q of ['oswin', 'oz', '奥斯温', '奥', 'weaver', 'canvaswork', 'main sail'])
      expect(await people(b, q), q).toEqual([person]);
    for (const q of ['net hold', 'oswin', '奥斯温', 'glimmerfin', 'sea'])
      expect(await readingsFor(b, q), q).toEqual([reading]);
    // the trash list searches the trashed person; the live list does not
    expect(await people(b, 'wendell')).toEqual([]);
    expect(await people(b, 'wendell', '&deleted=only')).toHaveLength(1);
    // a text the person did not accept, or deleted, is not found (the source says the same)
    for (const q of ['duskwhale', 'stormpetrel']) {
      expect(await readingsFor(b, q), q).toEqual([]);
      expect(await readingsFor(a, q), q).toEqual([]);
    }
  });
});
