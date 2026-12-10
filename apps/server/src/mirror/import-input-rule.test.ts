// The mirror import and the input rule (ADR-0156, after review R2): a mirror is a folder of files that a person hands to `seshatctl`, and
// a NUL or an unpaired surrogate in one of them is typed text like any other. A NUL is a raw character in the markdown (a diary entry,
// a story, an interpretation) and an escape in the YAML front matter and in the JSON of a marker attribute; a lone surrogate is only
// ever an escape (UTF-8 cannot hold one). SQLite stored all of it, PostgreSQL refuses a NUL in text (22021) and the import stopped
// half way. Portable: SQLite (`server`) and PostgreSQL 19 (`server-pg`), on the RAW rows of a fresh instance.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { rowsOf } from '../test/raw.js';
import { importMirror } from './import.js';

const FFFD = '�';
const HONEST = 'pair \u{1F600} 灯塔 café';
const ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i;

let srv: TestServer;
let owner: TestClient;
let dir: string;

/** Every file of the exported mirror, as `[path, text]`. */
const files = async () =>
  Promise.all(
    (await readdir(dir, { recursive: true }))
      .filter((f) => /\.(md|ya?ml)$/.test(f))
      .map(async (f) => [join(dir, f), await readFile(join(dir, f), 'utf8')] as const),
  );

/** Rewrites every file that holds `token`, and fails when none does. */
const edit = async (token: string, to: (text: string) => string) => {
  let found = 0;
  for (const [path, text] of await files()) {
    if (!text.includes(token)) continue;
    await writeFile(path, to(text));
    found += 1;
  }
  expect(found, `${token} is somewhere in the mirror`).toBeGreaterThan(0);
};
/** A YAML scalar written as a double-quoted one, whatever it was: there a backslash and `0` or `ud800` are escapes. */
const yaml = (token: string, value: string) =>
  edit(token, (t) => {
    const next = t.replace(new RegExp(`(: )(["']?)${token}\\2$`, 'gm'), `$1"${value}"`);
    expect(next, `${token} is a YAML value`).not.toBe(t);
    return next;
  });
const raw = (token: string, value: string) => edit(token, (t) => t.replaceAll(token, value));

beforeAll(async () => {
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  const person = await owner.ok<{ id: string }>(
    owner.post('/api/entities', {
      type: 'person',
      name: 'Ottoline Brackenridge',
      summary: 'SUMTOKEN',
    }),
    201,
  );
  await owner.ok(
    owner.post(`/api/entities/${person.id}/stories`, {
      date: '2026-01-02',
      text: 'STORYTOKEN',
      tags: ['tagtoken'],
    }),
    201,
  );
  const reading = (
    await owner.ok<ReadingDetail>(
      owner.post('/api/readings', threeCard({ question: 'QTOKEN', context_notes: 'NOTETOKEN' })),
      201,
    )
  ).reading.id;
  await owner.ok(
    owner.post(`/api/readings/${reading}/interpretations`, {
      channel: 'manual',
      body_markdown: 'BODYTOKEN',
    }),
    201,
  );
  const made = await owner.ok<{ id: string }>(
    owner.post('/api/rectify/cases', { title: 'CTITLE' }),
    201,
  );
  await owner.ok(owner.patch(`/api/rectify/cases/${made.id}`, { notes: 'CNOTES' }));
  const exported = await owner.ok<{ path: string }>(owner.post('/api/mirror/export', {}));
  dir = join(srv.dir, exported.path);
  // a NUL is a raw character in a markdown body, an escape in YAML and in the JSON of an attribute; a lone surrogate is always an escape
  await yaml('SUMTOKEN', 'a\\0b\\ud800c');
  await yaml('QTOKEN', 'a\\0b\\ud800c');
  await yaml('NOTETOKEN', 'a\\0b\\ud800c');
  await raw('tagtoken', 't\\ud800x');
  await raw('STORYTOKEN', 'a\u0000b');
  await raw('BODYTOKEN', 'a\u0000b');
  await yaml('CTITLE', 'a\\0b\\ud800c');
  await raw('CNOTES', 'a\u0000b');
}, 120_000);
afterAll(() => srv.close());

/** Nothing the database holds may spell a NUL or a lone surrogate, as a character or as a JSON escape. */
const holdsNone = (text: string | undefined) => {
  expect(text).toBeTypeOf('string');
  expect(text).not.toContain('\u0000');
  expect(text).not.toMatch(ESCAPE);
  expect(text).not.toMatch(/\p{Cs}/u);
};

describe('importing a mirror whose text holds a NUL or an unpaired surrogate', () => {
  it('stores every text well-formed: the person, the story, the reading and the interpretation', async () => {
    const t = await testServer();
    try {
      await importMirror(t.ctx, dir);
      const q = <R extends Record<string, string>>(select: string) => rowsOf<R>(t.ctx.db, select);
      const [person] = await q('SELECT summary FROM entities');
      expect(person?.summary).toBe(`ab${FFFD}c`);
      const [story] = await q('SELECT text, tags FROM entity_stories');
      expect(story?.text).toBe('ab');
      expect(JSON.parse(story?.tags as string)).toEqual([`t${FFFD}x`]);
      const [reading] = await q('SELECT question, context_notes FROM readings');
      expect(reading).toEqual({ question: `ab${FFFD}c`, context_notes: `ab${FFFD}c` });
      const [i] = await q('SELECT body_markdown FROM interpretations');
      expect(i?.body_markdown).toBe('ab');
      const [rcase] = await q('SELECT title, notes FROM rectification_cases');
      expect(rcase).toEqual({ title: `ab${FFFD}c`, notes: 'ab' });
      for (const text of [
        rcase?.title,
        rcase?.notes,
        person?.summary,
        story?.text,
        story?.tags,
        reading?.question,
        reading?.context_notes,
        i?.body_markdown,
      ])
        holdsNone(text);
    } finally {
      await t.close();
    }
  }, 120_000);

  it('keeps an honest text as it was written', async () => {
    const own = await testServer();
    try {
      await own.client.setup();
      await own.client.ok(own.client.post('/api/readings', threeCard({ question: HONEST })), 201);
      const exported = await own.client.ok<{ path: string }>(
        own.client.post('/api/mirror/export', {}),
      );
      const fresh = await testServer();
      try {
        await importMirror(fresh.ctx, join(own.dir, exported.path));
        const [reading] = await rowsOf<{ question: string }>(
          fresh.ctx.db,
          'SELECT question FROM readings',
        );
        expect(reading?.question).toBe(HONEST);
      } finally {
        await fresh.close();
      }
    } finally {
      await own.close();
    }
  }, 120_000);
});
