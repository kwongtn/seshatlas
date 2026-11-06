// Traditional Chinese interface (ADR-0044): the setting round-trips, and pack text that exists only in
// Simplified Chinese is shown (and bundled) in Traditional characters, never stored that way.
import type {
  BundleRender,
  DeckDetail,
  ReadingDetail,
  SessionInfo,
  Settings,
  SpreadDetail,
} from '@seshatlas/core';
import { SettingsInput } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let readingId: string;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  readingId = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201)).reading.id;
}, 60_000);
afterAll(() => s.close());

async function putSettings(patch: Record<string, unknown>) {
  const current = await c.ok<Settings>(c.get('/api/settings'));
  const body = Object.fromEntries(
    Object.keys(SettingsInput.shape).map((k) => [k, current[k as keyof Settings]]),
  );
  return c.put('/api/settings', { ...body, ...patch });
}
const setLanguage = (patch: { ui_locale?: string; card_language?: string }) =>
  c.ok(putSettings(patch));

describe('ui_locale zh-TW', () => {
  it('round-trips through settings and the session', async () => {
    await setLanguage({ ui_locale: 'zh-TW', card_language: 'auto' });
    expect((await c.ok<Settings>(c.get('/api/settings'))).ui_locale).toBe('zh-TW');
    const session = await c.ok<SessionInfo>(c.get('/api/session'));
    expect(session.state === 'logged_in' && session.user.ui_locale).toBe('zh-TW');
  });

  it('rejects a locale the app does not ship', async () => {
    expect((await putSettings({ ui_locale: 'zh-HK' })).status).toBe(422);
  });
});

describe('Simplified-only pack text for a Traditional reader', () => {
  it('names, labels and the deck name are converted; zh-CN readers still get Simplified', async () => {
    await setLanguage({ ui_locale: 'zh-TW', card_language: 'auto' });
    const deck = await c.ok<DeckDetail>(c.get('/api/decks/rws-1909'));
    expect(deck.name).toBe('韋特塔羅（1909）');
    expect(deck.cards[0]?.name).toBe('愚者');
    expect(deck.orientation_labels).toMatchObject({ upright: '正位', reversed: '逆位' });
    const d = await c.ok<ReadingDetail>(c.get(`/api/readings/${readingId}`));
    expect(d.placements[0]?.card?.name).toBe('星幣八');
    expect(d.placements[0]?.position?.label).toBe('過去');
    const spread = await c.ok<SpreadDetail>(c.get('/api/spreads/three-card'));
    expect(spread.positions[0]?.label).toBe('過去');

    await setLanguage({ ui_locale: 'zh-CN' });
    const zh = await c.ok<ReadingDetail>(c.get(`/api/readings/${readingId}`));
    expect(zh.placements[0]?.card?.name).toBe('星币八');
  });

  it('the card language alone is enough: an English interface with Traditional cards', async () => {
    await setLanguage({ ui_locale: 'en', card_language: 'zh-TW' });
    const d = await c.ok<ReadingDetail>(c.get(`/api/readings/${readingId}`));
    expect(d.placements[0]?.card?.name).toBe('星幣八');
  });

  it('a bundle in zh-TW names cards in Traditional characters', async () => {
    await setLanguage({ ui_locale: 'zh-TW', card_language: 'auto' });
    const md = (await c.ok<BundleRender>(c.post(`/api/readings/${readingId}/bundle-preview`, {})))
      .markdown;
    expect(md).toContain('星幣八');
    expect(md).not.toContain('星币八');
    await setLanguage({ ui_locale: 'zh-CN', card_language: 'auto' });
    const cn = (await c.ok<BundleRender>(c.post(`/api/readings/${readingId}/bundle-preview`, {})))
      .markdown;
    expect(cn).toContain('星币八');
  });
});
