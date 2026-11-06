// The language of the charts (ADR-0058): one setting beside the provider groups. It decides the words of 紫微, is kept
// by a partial PUT (N12), is cleared with null, supersedes the old `ziwei.language`, and moves the prompt variables.
import type { ChartSettingsView, EntityCharts, EntityView, Settings } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};
const patch = (body: unknown) => c.ok<ChartSettingsView>(c.patch('/api/settings/charts', body));
const view = () => c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
const ziweiLanguage = async (id: string) => {
  const z = (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts`))).charts.find(
    (x) => x.provider_id === 'ziwei',
  );
  return ((z?.payload ?? {}) as { options?: { language?: string } }).options?.language;
};

describe('the chart language setting', () => {
  it('is additive: absent means auto, and an English interface keeps 紫微 names Chinese', async () => {
    expect((await view()).language).toBe('auto');
    const e = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Lang Lee', gender: 'female', birth: BORN }),
      201,
    );
    expect(await ziweiLanguage(e.id)).toBe('zh-CN'); // iztro's English names are a free translation (ADR-0046)
    // an explicit choice changes the names, and the stored chart goes stale with it
    expect((await patch({ language: 'zh-TW' })).language).toBe('zh-TW');
    expect(await ziweiLanguage(e.id)).toBe('zh-TW');
    await patch({ language: 'en' });
    expect(await ziweiLanguage(e.id)).toBe('en');
    // null clears it
    expect((await patch({ language: null })).language).toBe('auto');
    expect(await ziweiLanguage(e.id)).toBe('zh-CN');
  });

  it('refuses a language the providers do not render', async () => {
    expect((await c.patch('/api/settings/charts', { language: 'fr' })).status).toBe(422);
  });

  it('survives a PUT that leaves the charts group out (N12), and a PATCH of another key', async () => {
    await patch({ language: 'zh-CN' });
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    for (const k of ['updated_at', 'ics_feed_url', 'providers', 'charts']) delete cur[k];
    await c.ok<Settings>(c.put('/api/settings', { ...cur, name: 'Renamed' }));
    expect((await view()).language).toBe('zh-CN');
    await patch({ bazi: { jie_boundary: 'day' } });
    expect((await view()).language).toBe('zh-CN');
    expect((await c.ok<Settings>(c.get('/api/settings'))).charts?.language).toBe('zh-CN');
  });

  it('supersedes the old ziwei.language: kept until the new key is sent, then gone', async () => {
    await patch({ language: null });
    await patch({ ziwei: { language: 'zh-TW' } });
    const legacy = await view();
    expect(legacy.language).toBe('zh-TW'); // an old document keeps its meaning, now for every chart
    expect(legacy.ziwei.language).toBe('zh-TW');
    const next = await patch({ language: 'auto' });
    expect(next.language).toBe('auto');
    expect(next.ziwei.language).toBe('auto'); // the old key no longer says anything
    const stored = (await c.ok<Settings>(c.get('/api/settings'))).charts;
    expect(stored?.language).toBe('auto');
    expect(stored?.ziwei?.language).toBeUndefined();
    await patch({ language: null });
  });
});
