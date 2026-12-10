// What an app can put into the author document of its interpretation, proved on the backend this project runs (SQLite in `server`,
// PostgreSQL 19 in `server-pg`). PostgreSQL's jsonb refuses a document that holds U+0000 or an unpaired surrogate escape anywhere,
// and the per-app cap of add_interpretation, the pending queue's app filter and the connected-apps count read the author JSON of
// EVERY pending row, whoever sent it: one such row would stop all three for every app. The id fields (provider, model) are refused
// by the tool's own schema in both protocol shapes; the one free field, the name, is cleaned before it is stored.
import type { ConnectedApp, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanName } from '../oauth/clients.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { modernTool } from './fixtures-a.js';
import { addPending, countOf, interpretationRow, tokenFor } from './fixtures-b.js';
import { callTool } from './testing.js';

const HIGH = '\ud800';
const LOW = '\udc00';
const FFFD = '�';

let srv: TestServer;
let owner: TestClient;
let appA: { token: string; id: string };
let appB: { token: string; id: string };
let target: string;

beforeAll(async () => {
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  appA = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'App A' });
  appB = await tokenFor(srv, { scopes: ['interpretations:write'], name: 'App B' });
  target = (await owner.ok<ReadingDetail>(owner.post('/api/readings', threeCard({})), 201)).reading
    .id;
}, 60_000);
afterAll(() => srv.close());

const author = (over: Record<string, unknown>) => ({
  provider: 'anthropic',
  model: 'claude-test-1',
  ...over,
});
const waiting = async () =>
  Object.fromEntries(
    (await owner.ok<ConnectedApp[]>(owner.get('/api/connected-apps'))).map((a) => [
      a.id,
      a.pending_interpretations,
    ]),
  );

describe('the id fields of the author', () => {
  it('refuses a provider or a model with an unpaired surrogate or a NUL, in both protocol shapes, and stores nothing', async () => {
    const before = await countOf(srv, 'interpretations');
    const shapes = [
      (args: Record<string, unknown>) => callTool(srv.app, appA.token, 'add_interpretation', args),
      (args: Record<string, unknown>) => modernTool(srv, appA.token, 'add_interpretation', args),
    ];
    // the input rule (ADR-0156) drops a NUL and repairs a surrogate at the boundary, so what is refused here is the id that is
    // still not an id afterwards; an id that was only a NUL away from valid has a test of its own below
    for (const send of shapes)
      for (const field of ['provider', 'model'])
        for (const bad of [HIGH, LOW, '\0', `a${HIGH}`]) {
          const r = await send({
            reading_id: target,
            body_markdown: 'An answer.',
            author: author({ [field]: bad }),
          });
          expect(r.isError || r.rpc.message?.error !== undefined).toBe(true);
        }
    expect(await countOf(srv, 'interpretations')).toBe(before);
  });
});

describe('the name of the author', () => {
  it('is stored without unpaired surrogates or NUL, and a valid pair stays', async () => {
    const stored: [string, string][] = [
      [HIGH, FFFD],
      [LOW, FFFD],
      [`a${HIGH}b`, `a${FFFD}b`],
      [`end${HIGH}`, `end${FFFD}`],
      [`two${HIGH}${HIGH}`, `two${FFFD}${FFFD}`],
      ['a\0b', 'ab'], // the NUL is dropped at the boundary; a control character that is not a NUL still becomes a space
      ['pair 😀 ok', 'pair \u{1F600} ok'],
      ['Test Agent', 'Test Agent'],
    ];
    const ids: string[] = [];
    for (const [sent, kept] of stored) {
      const r = await addPending(srv, appA.token, target, 'An answer.', {
        author: author({ name: sent }),
      });
      expect(r.reply?.status).toBe('pending');
      ids.push(r.id);
      expect(JSON.parse((await interpretationRow(srv, r.id)).author).name).toBe(kept);
    }
    expect(ids).toHaveLength(stored.length);
  });

  it('leaves the cap of another app, the queue filter and the connected-apps count working', async () => {
    // appA holds a pending row for every name above; any of them poisoned would fail these on PostgreSQL
    const r = await addPending(srv, appB.token, target, 'Another answer.', {
      author: author({ name: 'Other Agent' }),
    });
    expect(r.reply?.status).toBe('pending');
    expect(await waiting()).toEqual({ [appA.id]: 8, [appB.id]: 1 });
    const queue = async (id: string) =>
      (await owner.ok<{ items: unknown[] }>(owner.get(`/api/pending?limit=100&client_id=${id}`)))
        .items.length;
    expect(await queue(appA.id)).toBe(8);
    expect(await queue(appB.id)).toBe(1);
  });
});

describe('an id of the author that was only a NUL away from valid', () => {
  it('is stored without the NUL (the input rule, ADR-0156)', async () => {
    for (const field of ['provider', 'model']) {
      const r = await addPending(srv, appA.token, target, 'An answer.', {
        author: author({ [field]: 'claude\0' }),
      });
      expect(r.reply?.status).toBe('pending');
      expect(JSON.parse((await interpretationRow(srv, r.id)).author)[field]).toBe('claude');
    }
  });
});

describe('cleanName', () => {
  it('well-forms an app name and keeps an honest one byte for byte', () => {
    expect(cleanName(HIGH)).toBe(FFFD);
    expect(cleanName(`a${LOW}b`)).toBe(`a${FFFD}b`);
    expect(cleanName('a\0b')).toBe('a b');
    expect(cleanName('\0\0')).toBe('Unnamed app');
    expect(cleanName('Claude \u{1F600} 灯塔 café')).toBe('Claude \u{1F600} 灯塔 café');
    expect(cleanName(`${HIGH}x`, 'fallback')).toBe(`${FFFD}x`);
  });
});
