// The input rule at the request boundary (ADR-0156), proved on the backend this project runs (SQLite in `server`, PostgreSQL 19 in
// `server-pg`): a person's text never reaches the database with a U+0000 or an unpaired surrogate, and a credential is never touched.
// Every case asserts on the RAW stored text, not on the API echo, because the answer of the API can look clean while the row is not:
//  - NUL in a plain `text` column: SQLite stores it, PostgreSQL refuses it (22021, a 500).
//  - NUL or an unpaired surrogate in a JSON string: SQLite stores the escape; PostgreSQL's codec cleans a VALUE already.
//  - the same in an object KEY: neither backend cleans it (the codec's replacer never sees a key).
//  - an unpaired surrogate in plain `text`: both drivers turn it into U+FFFD already, so it rides along in the same values.
import type {
  AttachmentView,
  CreatedInterpretation,
  EntityView,
  ReadingDetail,
  Settings,
} from '@seshatlas/core';
import { SettingsInput } from '@seshatlas/core';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  PASSPHRASE,
  type TestClient,
  type TestServer,
  testServer,
  threeCard,
} from '../test/harness.js';
import { rowsOf } from '../test/raw.js';

const FFFD = '�';
/** A NUL, a lone high and a lone low surrogate. */
const NASTY = 'a\u0000b\ud800c\udc00d';
const CLEAN = `ab${FFFD}c${FFFD}d`;
/** An emoji (a valid pair) and Chinese text: they must come back as they went in. */
const HONEST = 'pair \u{1F600} 灯塔 café';
/** What `JSON.stringify` writes for U+0000 or an unpaired surrogate. */
const ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i;

let srv: TestServer;
let c: TestClient;

beforeAll(async () => {
  srv = await testServer();
  c = srv.client;
  await c.setup();
}, 60_000);
afterAll(() => srv.close());

/** The rows of a raw SELECT (placeholders `?`), every column as the database holds it. */
const rows = (select: string, ...args: unknown[]) =>
  rowsOf<Record<string, string>>(srv.ctx.db, select, ...args);
const one = async (select: string, ...args: unknown[]) => {
  const all = await rows(select, ...args);
  expect(all, select).toHaveLength(1);
  return all[0] as Record<string, string>;
};

/** Nothing the database holds may spell a NUL or a lone surrogate, as a character or as a JSON escape. */
const holdsNone = (text: string | undefined) => {
  expect(text).toBeTypeOf('string');
  expect(text).not.toContain('\u0000');
  expect(text).not.toMatch(ESCAPE);
  expect(text).not.toMatch(/\p{Cs}/u);
};

describe('a reading', () => {
  it('stores its question, notes, category, labels, cast and revisions without NUL or an unpaired surrogate', async () => {
    const made = await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          // freeform: no deck, no spread, and a cast that nothing checks, so its KEYS reach the database as sent
          method: 'freeform',
          deck_ref: null,
          spread_ref: null,
          placements: [],
          tags: [],
          question: `${NASTY} ${HONEST}`,
          question_category: NASTY,
          context_notes: `${HONEST} ${NASTY}`,
          querent: { type: 'anonymous', label: NASTY },
          reader: { type: 'anonymous', label: NASTY },
          cast: { [NASTY]: { [NASTY]: NASTY, honest: HONEST } },
        }),
      ),
      201,
    );
    const id = made.reading.id;
    const r = await one(
      'SELECT question, question_category, context_notes, querent, reader, "cast" AS cast_doc FROM readings WHERE id = ?',
      id,
    );
    expect(r.question).toBe(`${CLEAN} ${HONEST}`);
    expect(r.question_category).toBe(CLEAN);
    expect(r.context_notes).toBe(`${HONEST} ${CLEAN}`);
    expect(JSON.parse(r.querent as string)).toEqual({ type: 'anonymous', label: CLEAN });
    expect(JSON.parse(r.reader as string)).toEqual({ type: 'anonymous', label: CLEAN });
    expect(JSON.parse(r.cast_doc as string)).toEqual({
      [CLEAN]: { [CLEAN]: CLEAN, honest: HONEST },
    });
    for (const text of Object.values(r)) holdsNone(text);

    // two edits leave two revisions, each a JSON copy of the fields
    let revision = 1;
    for (const question of [NASTY, `${HONEST} ${NASTY}`]) {
      const patched = await c.ok<ReadingDetail>(
        c.patch(`/api/readings/${id}`, { question, expected_revision: revision }),
      );
      revision = patched.reading.revision;
    }
    const snapshots = await rows('SELECT snapshot FROM revisions WHERE reading_id = ?', id);
    expect(snapshots.length).toBeGreaterThanOrEqual(2);
    for (const s of snapshots) holdsNone(s.snapshot);
    const back = await c.ok<ReadingDetail>(c.get(`/api/readings/${id}`));
    expect(back.reading.question).toBe(`${HONEST} ${CLEAN}`);
  });

  it('stores a tag without NUL or an unpaired surrogate (the tag rule refused a NUL before)', async () => {
    const id = (
      await c.ok<ReadingDetail>(
        c.post('/api/readings', threeCard({ tags: [`Li${NASTY}House`, 'Lighthouse'] })),
        201,
      )
    ).reading.id;
    const tags = (
      await rows('SELECT name FROM reading_tags WHERE reading_id = ? ORDER BY position', id)
    ).map((t) => t.name as string);
    expect(tags).toEqual([`li${CLEAN}house`, 'lighthouse']);
    for (const t of tags) holdsNone(t);
    const all = (await rows('SELECT name FROM tags')).map((t) => t.name as string);
    for (const t of all) holdsNone(t);
  });

  it('keeps an interpretation written by hand clean', async () => {
    const id = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201)).reading.id;
    const made = await c.ok<CreatedInterpretation>(
      c.post(`/api/readings/${id}/interpretations`, {
        channel: 'manual',
        body_markdown: `${NASTY}\n\n${HONEST}`,
      }),
      201,
    );
    const r = await one(
      'SELECT body_markdown, author FROM interpretations WHERE id = ?',
      made.interpretation.id,
    );
    expect(r.body_markdown).toBe(`${CLEAN}\n\n${HONEST}`);
    holdsNone(r.author);
  });

  it('keeps the author name of a pasted interpretation clean', async () => {
    const id = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201)).reading.id;
    const made = await c.ok<CreatedInterpretation>(
      c.post(`/api/readings/${id}/interpretations`, {
        channel: 'paste',
        body_markdown: NASTY,
        author: { provider: 'anthropic', model: 'claude-test-1', name: NASTY },
      }),
      201,
    );
    const r = await one(
      'SELECT body_markdown, author FROM interpretations WHERE id = ?',
      made.interpretation.id,
    );
    expect(r.body_markdown).toBe(CLEAN);
    expect(JSON.parse(r.author as string).name).toBe(CLEAN);
    holdsNone(r.author);
  });

  it('keeps the trailer of a pasted answer clean: its escapes are typed text until the trailer is parsed', async () => {
    const id = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201)).reading.id;
    // JSON.stringify writes the NUL and the surrogate halves as escapes: six characters each inside the markdown, so only the parsed value holds them
    const trailer = { seshatlas_trailer: 1, summary: NASTY, themes: [NASTY] };
    const body_markdown = `Answer.\n\n\`\`\`json\n${JSON.stringify(trailer)}\n\`\`\`\n`;
    const made = await c.ok<CreatedInterpretation>(
      c.post(`/api/readings/${id}/interpretations`, {
        channel: 'paste',
        body_markdown,
        author: { provider: 'anthropic', model: 'claude-test-1' },
      }),
      201,
    );
    const r = await one(
      'SELECT body_markdown, structured FROM interpretations WHERE id = ?',
      made.interpretation.id,
    );
    expect(JSON.parse(r.structured as string)).toMatchObject({ summary: CLEAN, themes: [CLEAN] });
    holdsNone(r.structured);
  });
});

describe('a person (an entity)', () => {
  it('stores a summary without NUL or an unpaired surrogate', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Summary Sam',
        summary: `${HONEST}\n${NASTY}`,
      }),
      201,
    );
    const r = await one('SELECT summary FROM entities WHERE id = ?', e.id);
    expect(r.summary).toBe(`${HONEST}\n${CLEAN}`);
    holdsNone(r.summary);
  });

  it('stores the name, aliases and relationship without NUL or an unpaired surrogate (the name rule refused a NUL before)', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: `${NASTY} ${HONEST}`,
        aliases: [NASTY, `${HONEST} two`],
        relationship: NASTY,
      }),
      201,
    );
    const r = await one('SELECT name, relationship FROM entities WHERE id = ?', e.id);
    expect(r.name).toBe(`${CLEAN} ${HONEST}`);
    expect(r.relationship).toBe(CLEAN);
    const aliases = (
      await rows('SELECT alias FROM entity_aliases WHERE entity_id = ? ORDER BY position', e.id)
    ).map((a) => a.alias as string);
    expect(aliases).toEqual([CLEAN, `${HONEST} two`]);
    for (const text of [...Object.values(r), ...aliases]) holdsNone(text);
  });

  it('stores a story without NUL or an unpaired surrogate', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Story Sue' }),
      201,
    );
    const story = await c.ok<{ id: string }>(
      c.post(`/api/entities/${e.id}/stories`, { date: '2026-10-31', text: `${NASTY} ${HONEST}` }),
      201,
    );
    const s = await one('SELECT text, tags FROM entity_stories WHERE id = ?', story.id);
    expect(s.text).toBe(`${CLEAN} ${HONEST}`);
    holdsNone(s.text);
    holdsNone(s.tags);
  });

  it('stores the tags of a story without NUL or an unpaired surrogate', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Tag Tom' }),
      201,
    );
    const story = await c.ok<{ id: string }>(
      c.post(`/api/entities/${e.id}/stories`, {
        date: '2026-10-31',
        text: 'A day.',
        tags: [`St${NASTY}`],
      }),
      201,
    );
    const s = await one('SELECT tags FROM entity_stories WHERE id = ?', story.id);
    expect(JSON.parse(s.tags as string)).toEqual([`st${CLEAN}`]);
    holdsNone(s.tags);
  });
});

describe('an account', () => {
  it('stores the display name of the settings without NUL or an unpaired surrogate', async () => {
    const current = await c.ok<Settings>(c.get('/api/settings'));
    const body = Object.fromEntries(
      Object.keys(SettingsInput.shape).map((k) => [k, current[k as keyof Settings]]),
    );
    const saved = await c.ok<Settings>(c.put('/api/settings', { ...body, name: NASTY }));
    expect(saved.name).toBe(CLEAN);
    const stored = (await one('SELECT data FROM settings')).data; // one account so far
    expect(JSON.parse(stored as string).name).toBe(CLEAN);
    holdsNone(stored);
  });

  it('stores the name given at setup without NUL or an unpaired surrogate', async () => {
    const fresh = await testServer();
    try {
      await fresh.client.setup(NASTY);
      const stored = (await rowsOf<{ data: string }>(fresh.ctx.db, 'SELECT data FROM settings'))[0]
        ?.data;
      expect(JSON.parse(stored as string).name).toBe(CLEAN);
      holdsNone(stored);
    } finally {
      await fresh.close();
    }
  });
});

describe('a file with fields (multipart)', () => {
  it('stores the caption of a photo without NUL or an unpaired surrogate', async () => {
    const reading = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201)).reading
      .id;
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#369' } })
      .png()
      .toBuffer();
    const form = new FormData();
    form.set(
      'file',
      new File([png as Uint8Array<ArrayBuffer>], 'photo.png', { type: 'image/png' }),
    );
    // FormData writes a lone surrogate as U+FFFD itself, so on the wire only the NUL is left for the rule to drop
    form.set('caption', `${NASTY} ${HONEST}`);
    const made = await c.ok<AttachmentView>(
      c.request('POST', `/api/readings/${reading}/attachments`, { form }),
      201,
    );
    const stored = (await one('SELECT caption FROM attachments WHERE id = ?', made.id)).caption;
    expect(stored).toBe(`${CLEAN} ${HONEST}`);
    holdsNone(stored);
  });
});

describe('a path parameter and a query string (nothing is stored from them)', () => {
  // A NUL in an id was refused by the id's own format check (422). A NUL in a free-text filter reached the lookup: PostgreSQL
  // refuses it in a bound value (22021, a 500) and SQLite found nothing (an empty list). The rule drops it, so both backends
  // answer as they do without it.
  it('a NUL in an id is dropped: the reading answers as for the id without it', async () => {
    const id = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201)).reading.id;
    const plain = await c.ok<ReadingDetail>(c.get(`/api/readings/${id}`));
    const dirty = await c.ok<ReadingDetail>(c.get(`/api/readings/${id}%00`));
    expect(dirty.reading.id).toBe(plain.reading.id);
  });

  it('a NUL in a filter is dropped: the list answers as for the filter without it', async () => {
    await c.ok(c.post('/api/readings', threeCard({ question_category: 'h4-filter' })), 201);
    const list = (query: string) =>
      c.ok<{ items: { id: string }[] }>(c.get(`/api/readings?${query}`));
    const plain = await list('question_category=h4-filter');
    const dirty = await list('question_category=h4%00-filter');
    expect(plain.items.length).toBeGreaterThan(0);
    expect(dirty.items.map((i) => i.id)).toEqual(plain.items.map((i) => i.id));
  });

  it('the token of the calendar feed is a credential: with a NUL it is another token', async () => {
    const feed = await c.ok<{ url: string | null }>(c.post('/api/settings/ics-feed'));
    const token = new URL(feed.url ?? '', 'http://localhost').searchParams.get('token') ?? '';
    expect(token.length).toBeGreaterThan(15);
    const at = (t: string) => srv.newClient().get(`/api/feeds/checkins.ics?token=${t}`);
    expect((await at(encodeURIComponent(token))).status).toBe(200);
    expect((await at(`${encodeURIComponent(token)}%00`)).status).toBe(404);
  });
});

describe('what an honest body keeps', () => {
  /** A body as the wire holds it, escapes and all. */
  const send = (path: string, body: string) =>
    c.request('POST', path, { body, headers: { 'content-type': 'application/json' } });

  it('a valid pair written as two escapes is the character, and a typed backslash-u stays as typed', async () => {
    const e = await c.ok<EntityView>(
      send(
        '/api/entities',
        '{"type":"person","name":"Pair \\ud83d\\ude00 and \\uD800 lone","summary":"typed \\\\u0000 and \\\\ud800 stay"}',
      ),
      201,
    );
    const r = await one('SELECT name, summary FROM entities WHERE id = ?', e.id);
    expect(r.name).toBe(`Pair \u{1F600} and ${FFFD} lone`);
    // backslash and `u0000` as the person typed them: six characters, not a NUL
    expect(r.summary).toBe('typed \\u0000 and \\ud800 stay');
  });

  it('answers a body that is not JSON as before', async () => {
    expect((await send('/api/entities', '{"name":"a\u0000b"}')).status).toBe(400);
  });
});

describe('a credential is never altered', () => {
  const nul = 'long NUL \u0000 pass phrase';
  const lone = 'long lone \ud800 pass phrase';
  const emoji = 'long emoji \u{1F600} pass phrase';

  it('an account whose passphrase was hashed before the rule still logs in with the same input', async () => {
    const hashed = [
      ['hashed-nul', nul],
      ['hashed-lone', lone],
      ['hashed-emoji', emoji],
    ] as const;
    for (const [username, passphrase] of hashed) {
      await srv.addUser({ username, passphrase }); // hashPassphrase directly: the old path, no boundary
      const res = await srv.newClient().login(passphrase, username);
      expect(res.status, username).toBe(200);
    }
    // a NUL is part of that passphrase: without it, it is another one
    const without = await srv.newClient().login(nul.replaceAll('\u0000', ''), 'hashed-nul');
    expect(without.status).toBe(401);
  });

  it('a passphrase set through the boundary is the one checked through the boundary, NUL and all', async () => {
    const user = await srv.addUser({ username: 'changes-it' });
    let current = PASSPHRASE;
    for (const next of [nul, lone, emoji]) {
      const changed = await user.post('/api/session/passphrase', { current, passphrase: next });
      expect(changed.status).toBe(200);
      current = next;
      expect((await srv.newClient().login(next, 'changes-it')).status).toBe(200);
    }
    // the last one set was the emoji: a NUL passphrase must have been hashed as typed, so the typed-without-NUL one is another passphrase
    await user.post('/api/session/passphrase', { current, passphrase: nul });
    expect((await srv.newClient().login(nul, 'changes-it')).status).toBe(200);
    expect((await srv.newClient().login(nul.replaceAll('\u0000', ''), 'changes-it')).status).toBe(
      401,
    );
  });
});
