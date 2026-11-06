// M5 methods through MCP (ADR-0039): get_reading include:[facts], get_context_bundle with a "Method facts"
// section, and the new decks through get_deck and get_card. Facts hold counts and positions, never user text.
import type { ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { ALL_GRANTABLE, okJson, tokenWith } from './fixtures-a.js';
import { callTool } from './testing.js';

let srv: TestServer;
let owner: TestClient;
let tok: string;
let iching: string;
let lenormand: string;

const call = (name: string, args: Record<string, unknown> = {}) =>
  callTool(srv.app, tok, name, args);
const make = async (over: Record<string, unknown>) =>
  (await owner.ok<ReadingDetail>(owner.post('/api/readings', over), 201)).reading.id;

beforeAll(async () => {
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  tok = (await tokenWith(owner, ALL_GRANTABLE)).token;
  iching = await make(
    threeCard({
      method: 'iching',
      deck_ref: null,
      spread_ref: 'iching-cast@1.0.0',
      placements: [],
      tags: [],
      question: 'Should I wait?',
      cast: { technique: 'yarrow', lines: [9, 7, 7, 7, 7, 7], note: 'quuxnote' },
    }),
  );
  lenormand = await make(
    threeCard({
      method: 'lenormand',
      deck_ref: 'petit-lenormand-36@1.0.0',
      spread_ref: 'lenormand-box-9@1.0.0',
      tags: [],
      placements: Array.from({ length: 9 }, (_, i) => ({
        role: 'position',
        position_key: `r${Math.floor(i / 3) + 1}c${(i % 3) + 1}`,
        card_ref: `petit-lenormand-36/${String(i + 1).padStart(2, '0')}`,
        sequence: i + 1,
      })),
    }),
  );
}, 60_000);
afterAll(() => srv.close());

describe('reading facts and bundles for the new methods', () => {
  it('get_reading include:[facts] returns the adapter facts, and nothing without the include', async () => {
    const withFacts = okJson<{ cast?: unknown; facts: Record<string, unknown> | null }>(
      await call('get_reading', { reading_id: iching, include: ['facts'] }),
    );
    expect(withFacts.facts).toMatchObject({
      adapter: 'iching',
      lines: [9, 7, 7, 7, 7, 7],
      changing: [1],
      primary: { number: 1 },
      relating: { number: 44 },
    });
    expect(JSON.stringify(withFacts)).not.toContain('quuxnote');
    const len = okJson<{ facts: Record<string, unknown> }>(
      await call('get_reading', { reading_id: lenormand, include: ['facts'] }),
    );
    expect(len.facts).toMatchObject({ adapter: 'lenormand', significator: null });
    expect(okJson(await call('get_reading', { reading_id: iching }))).not.toHaveProperty('facts');
  });

  it('get_context_bundle carries the Method facts section for a cast and a grid', async () => {
    const a = (await call('get_context_bundle', { reading_id: iching })).text;
    expect(a).toContain('## Method facts');
    expect(a).toContain('- Primary hexagram: 1 ');
    expect(a).toContain('- Relating hexagram: 44 ');
    expect(a).not.toContain('quuxnote');
    const b = (await call('get_context_bundle', { reading_id: lenormand })).text;
    expect(b).toContain('- Layout: 3×3 grid; 9 cards.');
    expect(b).toContain('Significator: none designated');
  });
});

describe('the new decks', () => {
  it('get_deck lists Lenormand, runes and playing cards with their cards', async () => {
    const lenormandDeck = okJson<{
      method: string;
      orientation_model: { type: string };
      cards: { key: string }[];
    }>(await call('get_deck', { deck_id: 'petit-lenormand-36' }));
    expect([
      lenormandDeck.method,
      lenormandDeck.cards.length,
      lenormandDeck.orientation_model.type,
    ]).toEqual(['lenormand', 36, 'none']);
    const runes = okJson<{ cards: { key: string; reversible: boolean }[] }>(
      await call('get_deck', { deck_id: 'elder-futhark@1.0.0' }),
    );
    expect(runes.cards.find((c) => c.key === 'fehu')?.reversible).toBe(true);
    expect(runes.cards.find((c) => c.key === 'gebo')?.reversible).toBe(false);
    const playing = okJson<{ method: string; cards: unknown[] }>(
      await call('get_deck', { deck_id: 'playing-cards-52' }),
    );
    expect([playing.method, playing.cards.length]).toEqual(['playing-cards', 54]);
  });

  it('get_card answers by canonical key and by card ref for each new deck', async () => {
    const man = okJson<{ card_ref: string; canonical: string; name: Record<string, string> }>(
      await call('get_card', { canonical: 'lenormand:28' }),
    );
    expect([man.card_ref, man.canonical, man.name]).toEqual([
      'petit-lenormand-36/28',
      'lenormand:28',
      { en: 'Man', 'zh-CN': '男人' },
    ]);
    const fehu = okJson<{ meanings: Record<string, unknown> }>(
      await call('get_card', { card_ref: 'elder-futhark/fehu' }),
    );
    expect(Object.keys(fehu.meanings)).toEqual(['upright', 'reversed']);
    const gebo = okJson<{ meanings: Record<string, unknown> }>(
      await call('get_card', { card_ref: 'elder-futhark/gebo' }),
    );
    expect(Object.keys(gebo.meanings)).toEqual(['upright']);
    const ace = okJson<{ canonical: string }>(
      await call('get_card', { card_ref: 'playing-cards-52/hearts-a' }),
    );
    expect(ace.canonical).toBe('playing:hearts:a');
  });
});
