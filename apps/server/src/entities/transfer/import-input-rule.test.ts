// The entity-transfer import and the input rule (ADR-0156, after review R2): a person's `/api` action that reads text out of a zip and
// out of the `options` field must save it as every other input is saved, without U+0000 and without an unpaired surrogate. On
// PostgreSQL a NUL is a 500 (22021, nothing written); on SQLite it was stored, and a lone surrogate in a JSON column was stored as an
// escape. The zip is built with the mirror's own renderers (testing.ts): a NUL is a raw character in the markdown parts and an escape
// in the YAML front matter and in the JSON of a tag list. Portable: SQLite (`server`) and PostgreSQL 19 (`server-pg`), on the RAW rows.
import { newId } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../../test/harness.js';
import { rowsOf } from '../../test/raw.js';
import { importOk, importZip, transferZip } from './testing.js';

const FFFD = '�';
/** A NUL and a lone high surrogate. */
const NASTY = 'a\u0000b\ud800c';
const CLEAN = `ab${FFFD}c`;
/** An emoji (a valid pair) and Chinese text come back as they went in. */
const HONEST = 'pair \u{1F600} 灯塔 café';
const ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i;

let srv: TestServer;
let c: TestClient;
beforeAll(async () => {
  srv = await testServer();
  c = srv.client;
  await c.setup('Ada');
}, 60_000);
afterAll(() => srv.close());

const rows = (select: string, ...args: unknown[]) =>
  rowsOf<Record<string, string>>(srv.ctx.db, select, ...args);

/** Nothing the database holds may spell a NUL or a lone surrogate, as a character or as a JSON escape. */
const holdsNone = (text: string | undefined) => {
  expect(text).toBeTypeOf('string');
  expect(text).not.toContain('\u0000');
  expect(text).not.toMatch(ESCAPE);
  expect(text).not.toMatch(/\p{Cs}/u);
};

describe('a transfer zip whose text holds a NUL and an unpaired surrogate', () => {
  it('imports a person clean: the summary, a story and a story tag', async () => {
    const id = newId();
    const zip = transferZip({
      root: id,
      entities: [
        {
          id,
          name: 'Ottoline Brackenridge',
          summary: NASTY,
          stories: [
            { id: newId(), date: '2026-01-02', text: `${NASTY} ${HONEST}`, tags: ['t\ud800x'] },
          ],
        },
      ],
    });
    const done = await importOk(c, zip, {}, false);
    expect(done.committed).toMatchObject({ entities_created: 1 });
    const person = done.committed?.root_id ?? '';
    const [entity] = await rows('SELECT name, summary FROM entities WHERE id = ?', person);
    expect(entity).toEqual({ name: 'Ottoline Brackenridge', summary: CLEAN });
    const [story] = await rows('SELECT text, tags FROM entity_stories WHERE entity_id = ?', person);
    expect(story?.text).toBe(`${CLEAN} ${HONEST}`);
    holdsNone(story?.text);
    holdsNone(story?.tags);
    expect(JSON.parse(story?.tags as string)).toEqual([`t${FFFD}x`]);
  });

  it('imports a reading clean: the question in the YAML, the interpretation in the markdown', async () => {
    const person = newId();
    const reading = newId();
    const zip = transferZip({
      root: person,
      entities: [{ id: person, name: 'Rosalind Fairweather' }],
      readings: [
        {
          id: reading,
          question: NASTY,
          mentions: [person],
          interpretations: [{ id: newId(), body: `${NASTY} ${HONEST}` }],
        },
      ],
    });
    const done = await importOk(c, zip, {}, false);
    expect(done.committed).toMatchObject({ readings_imported: 1 });
    const imported = await rows('SELECT question FROM readings'); // the only reading of this account
    expect(imported).toEqual([{ question: CLEAN }]);
    const [i] = await rows('SELECT body_markdown FROM interpretations');
    expect(i?.body_markdown).toBe(`${CLEAN} ${HONEST}`);
    holdsNone(i?.body_markdown);
  });
});

describe('the options text of an import', () => {
  it('is cleaned like every other input: a name that an escape spells with a NUL is saved without it', async () => {
    const id = newId();
    const zip = transferZip({ root: id, entities: [{ id, name: 'Gwendolyn Ashcombe' }] });
    // JSON.stringify writes the NUL and the lone surrogate as the escapes \u0000 and \ud800: typed text until the options are parsed
    const done = await importOk(
      c,
      zip,
      { decisions: { [id]: { action: 'create', name: NASTY } } },
      false,
    );
    const [entity] = await rows('SELECT name FROM entities WHERE id = ?', done.committed?.root_id);
    expect(entity?.name).toBe(CLEAN);
    holdsNone(entity?.name);
  });

  it('keeps an honest name as it was sent', async () => {
    const id = newId();
    const zip = transferZip({ root: id, entities: [{ id, name: 'Perpetua Lindqvist' }] });
    const done = await importOk(
      c,
      zip,
      { decisions: { [id]: { action: 'create', name: HONEST } } },
      false,
    );
    const [entity] = await rows('SELECT name FROM entities WHERE id = ?', done.committed?.root_id);
    expect(entity?.name).toBe(HONEST);
  });

  it('still refuses a control character that is not a NUL', async () => {
    const id = newId();
    const zip = transferZip({ root: id, entities: [{ id, name: 'Hortensia Valdemar' }] });
    const res = await importZip(
      c,
      zip,
      { decisions: { [id]: { action: 'create', name: 'a\u0001b' } } },
      false,
    );
    expect(res.status).toBe(422);
  });
});
