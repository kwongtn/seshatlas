// sqlite-only: raw SQLite handle (sqliteClient)
// M5 independent review: the connected-app surface for the new methods (scopes, redaction of facts, the cast note,
// pending text, the canonical card lookup). Nothing here draws or casts (P1, P2).
import type { ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { ALL_GRANTABLE, failure, okJson, tokenWith } from './fixtures-a.js';
import { addPending, tokenFor } from './fixtures-b.js';
import { callTool } from './testing.js';

let srv: TestServer;
let owner: TestClient;
let full: string;
let castId: string;
let personId: string;
const call = (token: string, name: string, args: Record<string, unknown> = {}) =>
  callTool(srv.app, token, name, args);

beforeAll(async () => {
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  const person = await owner.ok<{ id: string }>(
    owner.post('/api/entities', { type: 'person', name: 'Mira Okafor', aliases: ['Mira'] }),
    201,
  );
  personId = person.id;
  full = (await tokenWith(owner, ALL_GRANTABLE)).token;
  castId = (
    await owner.ok<ReadingDetail>(
      owner.post(
        '/api/readings',
        threeCard({
          method: 'iching',
          deck_ref: null,
          spread_ref: 'iching-cast@1.0.0',
          placements: [],
          tags: [],
          question: 'Should I wait for @Mira Okafor?',
          cast: {
            technique: 'yarrow',
            lines: [9, 7, 7, 7, 7, 7],
            note: 'zorbnote about Mira Okafor',
          },
        }),
      ),
      201,
    )
  ).reading.id;
}, 60_000);
afterAll(() => srv.close());

describe('scopes', () => {
  it('pack tools need packs:read and the facts need readings:read', async () => {
    const onlyReadings = (await tokenWith(owner, ['readings:read'])).token;
    const onlyPacks = (await tokenWith(owner, ['packs:read'])).token;
    for (const [name, args] of [
      ['get_deck', { deck_id: 'petit-lenormand-36' }],
      ['list_decks', {}],
      ['get_card', { canonical: 'lenormand:28' }],
    ] as const)
      expect((await call(onlyReadings, name, args)).status, name).toBe(403);
    expect(
      (await call(onlyPacks, 'get_reading', { reading_id: castId, include: ['facts'] })).status,
    ).toBe(403);
  });
});

describe('the cast note and the person it names never leave through a connected app', () => {
  it('is absent from get_reading, search_readings, list_readings and bundles, under every profile', async () => {
    for (const profile of ['none', 'pseudonymize', 'strip'] as const) {
      const { token } = await tokenFor(srv, { redaction_profile: profile });
      const outs = [
        await call(token, 'get_reading', {
          reading_id: castId,
          include: ['facts', 'interpretations'],
        }),
        await call(token, 'search_readings', { query: 'hexagram' }),
        await call(token, 'list_readings', {}),
        await call(token, 'get_context_bundle', { reading_id: castId }),
      ];
      for (const o of outs) {
        expect(o.text, `${profile}`).not.toContain('zorbnote');
        if (profile !== 'none') expect(o.text, `${profile}`).not.toMatch(/Okafor|Mira/);
      }
      const bundle = outs[3]?.text ?? '';
      expect(bundle).toContain('## Method facts');
    }
  });

  it('keeps pending agent text out of the facts (an app can only add a pending interpretation)', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'none' });
    const t = await tokenWith(owner, ['readings:read', 'interpretations:write']);
    await addPending(srv, t.token, castId, 'The quuxpending line speaks of waiting.');
    for (const o of [
      await call(token, 'get_reading', {
        reading_id: castId,
        include: ['facts', 'interpretations'],
      }),
      await call(token, 'get_context_bundle', {
        reading_id: castId,
        variant: 'continue',
        question: 'And?',
      }),
      await call(token, 'search_readings', { query: 'quuxpending' }),
    ])
      expect(o.text).not.toContain('quuxpending');
  });
});

describe('get_card by canonical key', () => {
  it('does not answer from a disabled deck, and the live deck still answers', async () => {
    const before = okJson<{ card_ref: string }>(
      await call(full, 'get_card', { canonical: 'lenormand:28' }),
    );
    expect(before.card_ref).toBe('petit-lenormand-36/28');
    sqliteClient(srv.ctx.db)
      .prepare("UPDATE packs SET enabled = 0 WHERE pack_id = 'petit-lenormand-36'")
      .run();
    await srv.ctx.packs.reload();
    try {
      expect(failure(await call(full, 'get_card', { canonical: 'lenormand:28' })).error).toBe(
        'NOT_FOUND',
      );
      expect(
        okJson<{ card_ref: string }>(await call(full, 'get_card', { canonical: 'tarot:major:00' }))
          .card_ref,
      ).toMatch(/\/major-00$/);
    } finally {
      sqliteClient(srv.ctx.db)
        .prepare("UPDATE packs SET enabled = 1 WHERE pack_id = 'petit-lenormand-36'")
        .run();
      await srv.ctx.packs.reload();
    }
    expect(personId).toBeTruthy();
  });
});
