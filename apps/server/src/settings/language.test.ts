// Card language (ADR-0020): names, meanings and bundle text follow card_language, else the interface
// language, then English, then the deck's first locale. Search still matches every installed locale.
import type {
  BundleRender,
  CardPage,
  DeckDetail,
  ReadingDetail,
  ResolvedMeaningView,
  SearchResult,
  Settings,
} from '@seshatlas/core';
import { SettingsInput } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { settings } from '../db/schema.js';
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

async function setLanguage(patch: { ui_locale?: 'en' | 'zh-CN'; card_language?: string }) {
  const current = await c.ok<Settings>(c.get('/api/settings'));
  const body = Object.fromEntries(
    Object.keys(SettingsInput.shape).map((k) => [k, current[k as keyof Settings]]),
  );
  await c.ok(c.put('/api/settings', { ...body, ...patch }));
}

const card = async () => (await c.ok<DeckDetail>(c.get('/api/decks/rws-1909'))).cards[0];
const meaning = () =>
  c.ok<ResolvedMeaningView>(c.get('/api/decks/rws-1909/meanings/major-00?orientation=upright'));
const bundle = async () =>
  (await c.ok<BundleRender>(c.post(`/api/readings/${readingId}/bundle-preview`, {}))).markdown;

describe('card language', () => {
  it('defaults to auto and keeps the legacy locale_chain readable', async () => {
    const st = await c.ok<Settings>(c.get('/api/settings'));
    expect(st.card_language).toBe('auto');
    expect(st.locale_chain).toEqual(['zh-CN', 'zh-TW', 'en']);
  });

  it('an English interface shows English names, labels and meanings', async () => {
    await setLanguage({ ui_locale: 'en', card_language: 'auto' });
    expect((await card())?.name).toBe('The Fool');
    const deck = await c.ok<DeckDetail>(c.get('/api/decks/rws-1909'));
    expect(deck.orientation_labels).toMatchObject({ upright: 'Upright', reversed: 'Reversed' });
    expect(deck.name).toContain('Rider');
    const m = await meaning();
    expect(m.text).toBeTruthy();
    expect(m.sources.find((x) => x.field === 'text')?.layer.locale).toBe('en');
    const d = await c.ok<ReadingDetail>(c.get(`/api/readings/${readingId}`));
    expect(d.placements[0]?.card?.name).toBe('Eight of Pentacles');
    expect(d.placements[0]?.position?.label).toBe('Past');
  });

  it('a 简体中文 interface shows Chinese names; meanings fall back to English where the deck has none', async () => {
    await setLanguage({ ui_locale: 'zh-CN', card_language: 'auto' });
    expect((await card())?.name).toBe('愚者');
    const deck = await c.ok<DeckDetail>(c.get('/api/decks/rws-1909'));
    expect(deck.orientation_labels).toMatchObject({ upright: '正位', reversed: '逆位' });
    const m = await meaning();
    expect(m.text).toBeTruthy(); // the RWS zh-CN meanings are empty on purpose: English shows
    expect(m.sources.find((x) => x.field === 'text')?.layer.locale).toBe('en');
    const d = await c.ok<ReadingDetail>(c.get(`/api/readings/${readingId}`));
    expect(d.placements[0]?.card?.name).toBe('星币八');
    expect(d.placements[0]?.position?.label).toBe('过去');
  });

  it('the card language overrides the interface language, both ways', async () => {
    await setLanguage({ ui_locale: 'en', card_language: 'zh-CN' });
    expect((await card())?.name).toBe('愚者');
    await setLanguage({ ui_locale: 'zh-CN', card_language: 'en' });
    expect((await card())?.name).toBe('The Fool');
    const page = await c.ok<CardPage>(c.get('/api/cards/tarot:major:00'));
    expect(page.card.name).toBe('The Fool');
    expect(page.meaning.text).toBeTruthy();
  });

  it('search matches card names in every installed locale whatever the card language', async () => {
    for (const language of ['en', 'zh-CN']) {
      await setLanguage({ ui_locale: 'en', card_language: language });
      for (const q of ['Eight of Pentacles', '星币八']) {
        const r = await c.ok<SearchResult>(c.get(`/api/search?q=${encodeURIComponent(q)}`));
        expect(
          r.cards.map((x) => x.card_ref),
          `${language} / ${q}`,
        ).toContain('rws-1909/pentacles-08');
        // The reading list matches too, and shows the name in the card language.
        expect(r.readings.items.map((x) => x.id)).toContain(readingId);
      }
    }
    const r = await c.ok<SearchResult>(c.get('/api/search?q=Eight%20of%20Pentacles'));
    expect(r.cards[0]?.name).toBe('星币八'); // card_language zh-CN from the loop above
  });

  it('bundles name cards in the card language (English first, localised name beside it only when it differs)', async () => {
    await setLanguage({ ui_locale: 'en', card_language: 'auto' });
    const en = await bundle();
    expect(en).toContain('Eight of Pentacles');
    expect(en).not.toContain('星币八');
    await setLanguage({ ui_locale: 'zh-CN', card_language: 'auto' });
    const zh = await bundle();
    expect(zh).toContain('星币八');
  });

  it('a stored document written before card_language existed still loads (auto)', async () => {
    const row = await s.ctx.db.row(s.ctx.db.select().from(settings));
    if (!row) throw new Error('no settings row');
    const { card_language: _gone, ...older } = row.data as Record<string, unknown>;
    await s.ctx.db.exec(
      s.ctx.db
        .update(settings)
        .set({ data: older as never })
        .where(eq(settings.user_id, row.user_id)),
    );
    expect((await c.ok<Settings>(c.get('/api/settings'))).card_language).toBe('auto');
    await setLanguage({ ui_locale: 'en', card_language: 'auto' });
    expect((await card())?.name).toBe('The Fool');
  });

  it('rejects a card language that is not a locale', async () => {
    const current = await c.ok<Settings>(c.get('/api/settings'));
    const body = Object.fromEntries(
      Object.keys(SettingsInput.shape).map((k) => [k, current[k as keyof Settings]]),
    );
    const res = await c.put('/api/settings', { ...body, card_language: 'Not A Locale' });
    expect(res.status).toBe(422);
  });
});
