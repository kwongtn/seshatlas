// MU.6b (T10): the search index is one table for every account (`readings_fts`, `entities_fts`; `readings_search`, `entities_search` on
// PostgreSQL). Every caller must keep rows, order, counts and snippets inside the asking account, and the one signal the plan accepts on
// SQLite (bm25 weighs a word by how rare it is in the WHOLE table) is pinned here so nobody believes it is gone, and notices when it is.
// On PostgreSQL there is no such signal: the order is `searchScore` of the account's own documents (ADR-0140 decision 7), and the
// test says so the other way round.
import type { ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { backend } from '../db/backend.js';
import { pinClock } from '../mcp/fixtures-a.js';
import { ALL_SCOPES, callTool, localToken } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

interface ReadingPage {
  items: { id: string }[];
  next_cursor: string | null;
  snippets?: unknown;
}
const WORD = 'sharedwordqz';
let s: TestServer;
let ada: TestClient;
let bea: TestClient;
let cyd: TestClient;
const own = new Map<string, Set<string>>();

beforeAll(async () => {
  pinClock();
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  ada = s.client;
  await ada.setup('Ada');
  bea = await s.addUser({ name: 'Bea' });
  cyd = await s.addUser({ name: 'Cyd' });
  for (const [who, c] of [
    ['ada', ada],
    ['bea', bea],
    ['cyd', cyd],
  ] as const) {
    const ids = new Set<string>();
    for (let i = 1; i <= 3; i++) {
      const r = await c.ok<ReadingDetail>(
        c.post(
          '/api/readings',
          threeCard({ question: `${WORD} question ${who} ${i}`, context_notes: `${WORD} ${who}` }),
        ),
        201,
      );
      ids.add(r.reading.id);
    }
    own.set(who, ids);
    await c.ok(
      c.post('/api/entities', {
        type: 'person',
        name: `Person ${WORD} ${who}`,
        summary: `${WORD} summary ${who}`,
      }),
      201,
    );
  }
}, 120_000);
afterAll(async () => {
  vi.useRealTimers();
  await s.close();
});

const ids = (who: string) => [...(own.get(who) ?? [])];

describe('every full-text caller stays inside the asking account', () => {
  it('the readings list: rows, snippets, both sorts, and the second page', async () => {
    for (const [who, c] of [
      ['ada', ada],
      ['bea', bea],
      ['cyd', cyd],
    ] as const)
      for (const sort of ['occurred_desc', 'relevance'] as const) {
        const page1 = await c.ok<ReadingPage>(
          c.get(`/api/readings?q=${WORD}&sort=${sort}&limit=2`),
        );
        expect(page1.items).toHaveLength(2);
        const next = page1.next_cursor;
        expect(next).toBeTruthy();
        const page2 = await c.ok<ReadingPage>(
          c.get(`/api/readings?q=${WORD}&sort=${sort}&limit=2&cursor=${next}`),
        );
        const all = [...page1.items, ...page2.items];
        expect(all.map((r) => r.id).sort(), `${who} ${sort}`).toEqual(ids(who).sort());
        expect(JSON.stringify(all)).not.toMatch(
          new RegExp(`question (${['ada', 'bea', 'cyd'].filter((x) => x !== who).join('|')})`),
        );
        expect(JSON.stringify(page1.snippets ?? {})).not.toMatch(
          /question (bea|cyd)|\bsummary\b.*(bea|cyd)/,
        );
      }
  });

  it('a cursor made for one account is no key to another: the other account gets its own rows or a refusal', async () => {
    const page = await ada.ok<ReadingPage>(
      ada.get(`/api/readings?q=${WORD}&sort=relevance&limit=1`),
    );
    const res = await bea.get(
      `/api/readings?q=${WORD}&sort=relevance&limit=1&cursor=${page.next_cursor}`,
    );
    const body = res.status === 200 ? ((await res.json()) as ReadingPage) : { items: [] };
    for (const r of body.items) expect(own.get('bea')?.has(r.id)).toBe(true);
  });

  it('the people list', async () => {
    for (const [who, client] of [
      ['ada', ada],
      ['bea', bea],
    ] as const) {
      const list = await client.ok<{ items: { name: string }[] }>(
        client.get(`/api/entities?q=${WORD}`),
      );
      expect(list.items.map((e) => e.name)).toEqual([`Person ${WORD} ${who}`]);
    }
  });

  it('the history of a bundle (text filter) and MCP search_readings', async () => {
    const mine = ids('ada')[0] as string;
    const preview = await ada.ok<Record<string, unknown>>(
      ada.post(`/api/readings/${mine}/bundle-preview`, {
        variant: 'history',
        history_filter: { q: WORD },
        redaction_profile: 'none',
      }),
    );
    const text = JSON.stringify(preview);
    expect(text).toContain(`${WORD} question ada`);
    expect(text).not.toMatch(/question (bea|cyd)/);
    const { token } = await localToken(ada, { name: 'fts', scopes: ALL_SCOPES });
    const found = await callTool(s.app, token, 'search_readings', { query: WORD });
    expect(found.isError, JSON.stringify(found.rpc)).toBe(false);
    expect(found.text).toContain('ada');
    expect(found.text).not.toMatch(/question (bea|cyd)|\b(bea|cyd)\b/);
    for (const id of [...ids('bea'), ...ids('cyd')]) expect(found.text).not.toContain(id);
  });
});

describe.skipIf(backend === 'pg')(
  'the accepted signal (T10): bm25 ranks by how rare a word is in the whole index, so another account changes the ORDER of mine',
  () => {
    async function order(otherWord: string): Promise<string[]> {
      const t = await testServer({ SESHATLAS_MAX_USERS: '10' });
      try {
        const a = t.client;
        await a.setup('Ada');
        const b = await t.addUser({ name: 'Bea' });
        const mk = async (c: TestClient, question: string) =>
          (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard({ question })), 201)).reading
            .id;
        const d1 = await mk(a, 'alphaterm alphaterm alphaterm alphaterm betaterm');
        const d2 = await mk(a, 'alphaterm betaterm betaterm betaterm betaterm');
        for (let i = 0; i < 25; i++) await mk(b, `${otherWord} filler ${i}`);
        const list = await a.ok<ReadingPage>(
          a.get('/api/readings?q=alphaterm%20betaterm&sort=relevance'),
        );
        expect(new Set(list.items.map((r) => r.id))).toEqual(new Set([d1, d2])); // never a row of the other account
        return list.items.map((r) => (r.id === d1 ? 'd1' : 'd2'));
      } finally {
        await t.close();
      }
    }

    it('the rows are the same; their order can follow what the other account wrote (documented, not fixed)', async () => {
      const [whenBetaCommon, whenAlphaCommon] = [await order('betaterm'), await order('alphaterm')];
      // Pinned as a signal, not a promise: if a per-account index or time ordering ever replaces bm25, these two become equal and this
      // test must be turned into "the order does not depend on anyone else" (and the security review row T10 closed).
      expect(whenBetaCommon).not.toEqual(whenAlphaCommon);
    }, 60_000);
  },
);

describe.skipIf(backend !== 'pg')(
  "T10 on PostgreSQL: the order is computed from the account's own documents, so another account changes nothing",
  () => {
    /** Ada's two readings in score order (the older one is the shorter text, so it scores higher and is NOT first by date), then Bea's rows. */
    async function order(
      otherRows: { word: string; count: number } | undefined,
    ): Promise<string[]> {
      const t = await testServer({ SESHATLAS_MAX_USERS: '10' });
      try {
        const a = t.client;
        await a.setup('Ada');
        const b = await t.addUser({ name: 'Bea' });
        const mk = async (c: TestClient, question: string) =>
          (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard({ question })), 201)).reading
            .id;
        const short = await mk(a, 'alphaterm betaterm');
        const long = await mk(a, `alphaterm betaterm${' filler'.repeat(40)}`);
        for (let i = 0; i < (otherRows?.count ?? 0); i++)
          await mk(b, `${otherRows?.word} ${otherRows?.word} filler ${i}`);
        const list = await a.ok<ReadingPage>(
          a.get('/api/readings?q=alphaterm%20betaterm&sort=relevance'),
        );
        expect(new Set(list.items.map((r) => r.id))).toEqual(new Set([short, long])); // never a row of the other account
        return list.items.map((r) => (r.id === short ? 'short' : 'long'));
      } finally {
        await t.close();
      }
    }

    it('is the same with no other rows, with the other account writing one of the words, and with it writing the other', async () => {
      const [alone, betaCommon, alphaCommon] = [
        await order(undefined),
        await order({ word: 'betaterm', count: 25 }),
        await order({ word: 'alphaterm', count: 25 }),
      ];
      expect(alone).toEqual(['short', 'long']); // the shorter text scores higher although it is the older reading
      expect(betaCommon).toEqual(alone);
      expect(alphaCommon).toEqual(alone);
    }, 90_000);
  },
);
