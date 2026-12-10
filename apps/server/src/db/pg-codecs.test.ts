// The JSON codec of the PostgreSQL schema (db/pg-codecs.ts). PostgreSQL's jsonb refuses a document that holds U+0000 or an
// unpaired surrogate escape in a string, a text column keeps one, and the fragments of db/fragments.ts cast whole columns: one
// reading whose reader label is a lone surrogate would fail the entity pages of every account. The codec cleans every string
// VALUE on the way in, so a document of any column is safe; an honest document is exactly what JSON.stringify gives (the mirror
// and the dump stay byte for byte). SQLite never casts and its codec is untouched. The first two tests need no database; the
// third runs on the backend this project runs (SQLite in `server`, PostgreSQL 19 in `server-pg`).
import type { EntityView, ReadingDetail } from '@seshatlas/core';
import { getTableColumns } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { problemOf } from '../dbtool/format.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { rowsOf } from '../test/raw.js';
import { backend } from './backend.js';
import { toJsonText } from './pg-codecs.js';
import { readings } from './schema.pg.js';

const ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i;
const column = getTableColumns(readings).reader;
const both = (value: unknown) => [toJsonText(value), column.mapToDriverValue(value)];

describe('the codec on an honest document', () => {
  it.each<[string, unknown]>([
    [
      'nested objects and arrays',
      { z: 1, a: ['灯塔', null, true, 1.5], nested: { y: 'x', b: [], c: {} } },
    ],
    [
      'an emoji pair, as a character and as two code units',
      { a: 'x \u{1F600} y', b: '\ud83d\ude00' },
    ],
    [
      'typed backslash-u text',
      { label: 'type \\ud800 or \\u0000 here', path: 'C:\\users', n: '\\\\u0000' },
    ],
    ['empty values', { s: '', a: [], o: {} }],
    ['other control characters', 'tab\t line\n \u0001 \u001f \u007f'],
    ['a reader label', { type: 'anonymous', label: 'Ada Lovelace' }],
    ['an array', ['a', 1, null, ['b'], { c: '' }]],
    ['an empty string', ''],
    ['null', null],
    ['a number', 42],
  ])('%s: the same bytes as JSON.stringify', (_name, value) => {
    expect(both(value)).toEqual([JSON.stringify(value), JSON.stringify(value)]);
  });
});

describe('the codec on a string value that jsonb refuses', () => {
  it('comes out well-formed, and the text no longer holds the escapes', () => {
    const doc = {
      high: '\ud800',
      low: 'x\udc00y',
      end: 'cut \ud83d',
      nul: 'a\0b',
      both: '\0\ud800\0',
      deep: { list: ['ok', 'e\ud83d', { inner: '\0', pair: '\u{1F600}' }] },
      array: ['\udfff'],
    };
    const clean = {
      high: '\uFFFD',
      low: 'x\uFFFDy',
      end: 'cut \uFFFD',
      nul: 'ab',
      both: '\uFFFD',
      deep: { list: ['ok', 'e\uFFFD', { inner: '', pair: '\u{1F600}' }] },
      array: ['\uFFFD'],
    };
    for (const text of both(doc)) {
      expect(text).not.toMatch(ESCAPE);
      expect(text).toBe(JSON.stringify(clean));
    }
    expect(JSON.parse(toJsonText('\ud800'))).toBe('\uFFFD'); // the document is the string
  });

  // each kind alone, so that a gap in the pattern that decides whether to clean cannot hide behind another kind in the same document
  it.each([
    ['the first high surrogate', '\ud800', '�'],
    ['the last high surrogate', '\udbff', '�'],
    ['the first low surrogate', '\udc00', '�'],
    ['the last low surrogate', 'x\udfff', 'x�'],
    ['a high surrogate that ends the text', 'cut \ud83d', 'cut �'],
    ['U+0000', 'a\0b', 'ab'],
    ['U+0000 alone', '\0', ''],
  ])('%s, alone in the document, is cleaned', (_name, sent, kept) => {
    expect(toJsonText({ a: sent })).toBe(JSON.stringify({ a: kept }));
    expect(toJsonText([sent])).toBe(JSON.stringify([kept]));
  });

  it("keeps the person's typed backslash-u text beside a string that is cleaned", () => {
    const doc = { typed: 'type \\ud800 here', lone: 'a\ud800', nul: '\0' };
    expect(toJsonText(doc)).toBe(
      JSON.stringify({ typed: 'type \\ud800 here', lone: 'a\uFFFD', nul: '' }),
    );
  });

  it('leaves an object key as it is, and the dump preflight reports the document that holds one', () => {
    const key = '\ud800';
    const text = toJsonText({ [key]: 1, ok: 'x' });
    expect(text).toMatch(ESCAPE);
    expect(problemOf('json-text', true, text, 'pg')).toMatch(/PostgreSQL's jsonb refuses$/);
  });
});

describe("a person's text in a reading, for the other accounts", () => {
  let s: TestServer;
  let a: TestClient;
  let b: TestClient & { readonly userId: string };
  let own: EntityView;
  let pal: EntityView;
  let poisoned: string;

  beforeAll(async () => {
    s = await testServer();
    a = s.client;
    await a.setup('Ada');
    b = await s.addUser({ name: 'Bea' });
    pal = await b.ok<EntityView>(b.post('/api/entities', { type: 'person', name: 'Pal' }), 201);
    await b.ok<ReadingDetail>(
      b.post('/api/readings', threeCard({ tags: [], reader: { type: 'entity', id: pal.id } })),
      201,
    );
    own = await a.ok<EntityView>(a.post('/api/entities', { type: 'person', name: 'Own' }), 201);
    // a reader label that is an unpaired surrogate and a querent label that holds U+0000: a person's text, 100 characters at most
    poisoned = (
      await a.ok<ReadingDetail>(
        a.post(
          '/api/readings',
          threeCard({
            tags: [],
            reader: { type: 'anonymous', label: 'q\ud800' },
            querent: { type: 'anonymous', label: 'x\0y' },
          }),
        ),
        201,
      )
    ).reading.id;
  }, 120_000);
  afterAll(() => s.close());

  it('leaves the entity pages of every account working: list, page, export and delete', async () => {
    const statuses: number[] = [];
    for (const [who, entity] of [
      [b, pal],
      [a, own],
    ] as const)
      for (const call of [
        () => who.get('/api/entities'),
        () => who.get(`/api/entities/${entity.id}`),
        () => who.get(`/api/entities/${entity.id}/export`), // a zip, not JSON
        () => who.delete(`/api/entities/${entity.id}`),
      ])
        statuses.push((await call()).status);
    expect(statuses).toEqual(Array(8).fill(200));
  });

  it('stores the reading, its reader and querent and its snapshot without the escapes on PostgreSQL; SQLite keeps what it is given', async () => {
    const docs = [
      ...(await rowsOf<{ doc: string }>(
        s.ctx.db,
        'SELECT reader AS doc FROM readings WHERE id = ? UNION ALL SELECT querent FROM readings WHERE id = ?',
        poisoned,
        poisoned,
      )),
      ...(await rowsOf<{ doc: string }>(
        s.ctx.db,
        'SELECT snapshot AS doc FROM revisions WHERE reading_id = ?',
        poisoned,
      )),
    ];
    expect(docs.length).toBeGreaterThanOrEqual(3);
    for (const { doc } of docs) {
      // SQLite never casts and its codec is untouched: the mirror and the dump keep the bytes; the dump preflight names such a row
      if (backend === 'pg') expect(doc).not.toMatch(ESCAPE);
    }
    expect(docs.some((d) => ESCAPE.test(d.doc))).toBe(backend !== 'pg');
  });
});
