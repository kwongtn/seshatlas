// A mirror is a file the person hands in, and the author document of its interpretations holds two strings that nothing else bounds
// (the name and the id of the app that sent it). PostgreSQL's jsonb refuses a document with U+0000 or an unpaired surrogate escape
// anywhere, and the per-app cap, the queue filter and the connected-apps count read the author JSON of EVERY pending row: one
// imported row with such a name would stop add_interpretation for every app. Proved on the backend this project runs (SQLite in
// `server`, PostgreSQL 19 in `server-pg`); the entity transfer calls the same insert (entities/transfer/commit.ts).
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ConnectedApp, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addPending, tokenFor } from '../mcp/fixtures-b.js';
import { rowsOf } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { importMirror } from './import.js';

const FFFD = '�';

let srv: TestServer;
let owner: TestClient;
let app: { token: string; id: string };
let target: string;
let first: string;
let second: string;
let human: string;
let pair: string;
let dir: string;

/** The marker line of one interpretation, edited; the attributes are JSON string literals, so `\\ud800` is the escape in the file. */
const tamper = (text: string, id: string, edit: (line: string) => string) =>
  text
    .split('\n')
    .map((l) => (l.startsWith('<!-- interpretation ') && l.includes(` id=${id} `) ? edit(l) : l))
    .join('\n');
const attr = (line: string, key: string, literal: string) =>
  line.replace(new RegExp(` ${key}=(?:"[^"]*"|\\S+)`), ` ${key}=${literal}`);

beforeAll(async () => {
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  app = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'App A' });
  target = (await owner.ok<ReadingDetail>(owner.post('/api/readings', threeCard({})), 201)).reading
    .id;
  first = (await addPending(srv, app.token, target, 'An answer.')).id;
  second = (await addPending(srv, app.token, target, 'Another answer.')).id;
  const manual = async (body: string) =>
    (
      await owner.ok<{ interpretation: { id: string } }>(
        owner.post(`/api/readings/${target}/interpretations`, {
          channel: 'manual',
          body_markdown: body,
        }),
        201,
      )
    ).interpretation.id;
  human = await manual('My own words.');
  pair = await manual('More of my own words.');
  const exported = await owner.ok<{ path: string }>(owner.post('/api/mirror/export', {}));
  dir = join(srv.dir, exported.path);
  const files = (await readdir(join(dir, 'journal'), { recursive: true })).filter((f) =>
    f.endsWith('.md'),
  );
  expect(files).toHaveLength(1);
  const file = join(dir, 'journal', files[0] as string);
  let text = await readFile(file, 'utf8');
  text = tamper(text, first, (l) => attr(attr(l, 'name', '"a\\ud800b"'), 'client', '"\\udc00"'));
  text = tamper(text, second, (l) => attr(attr(l, 'name', '"x\\u0000y"'), 'client', '"c\\u0000d"'));
  text = tamper(text, human, (l) => attr(l, 'name', '"A\\ud800"'));
  text = tamper(text, pair, (l) => attr(l, 'name', '"pair \\ud83d\\ude00 ok"')); // a valid pair, escaped
  await writeFile(file, text);
}, 120_000);
afterAll(() => srv.close());

describe('importing a mirror whose author documents hold a NUL or an unpaired surrogate', () => {
  it('stores them well-formed, and the cap, the queue and the connected-apps count of the new instance still answer', async () => {
    const t = await testServer();
    try {
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const stored = Object.fromEntries(
        (
          await rowsOf<{ id: string; status: string; author: string }>(
            t,
            'SELECT id, status, author FROM interpretations ORDER BY id',
          )
        ).map((r) => [r.id, { status: r.status, author: JSON.parse(r.author) }]),
      );
      expect(Object.keys(stored)).toHaveLength(4);
      expect(stored[first]).toMatchObject({
        status: 'pending',
        author: { type: 'llm', name: `a${FFFD}b`, client_id: FFFD },
      });
      expect(stored[second]).toMatchObject({
        status: 'pending',
        author: { type: 'llm', name: 'xy', client_id: 'cd' },
      });
      expect(stored[human]).toMatchObject({ author: { type: 'human', name: `A${FFFD}` } });
      expect(stored[pair]).toMatchObject({ author: { type: 'human', name: 'pair \u{1F600} ok' } });
      // an app of the new instance: its cap query reads the two imported pending rows, and so does everything below
      const fresh = await tokenFor(t, { scopes: ['interpretations:write'], name: 'Fresh' });
      const added = await addPending(t, fresh.token, target, 'A new answer.');
      expect(added.reply?.status).toBe('pending');
      const apps = await t.client.ok<ConnectedApp[]>(t.client.get('/api/connected-apps'));
      expect(apps.find((a) => a.id === fresh.id)?.pending_interpretations).toBe(1);
      const queue = await t.client.ok<{ items: unknown[] }>(
        t.client.get(`/api/pending?limit=100&client_id=${fresh.id}`),
      );
      expect(queue.items).toHaveLength(1);
    } finally {
      await t.close();
    }
  }, 120_000);
});
