// PUT /api/settings replaces the document, but a top-level group the body leaves out keeps its stored value
// (N12, ADR-0054): a client that sends a partial document must not lose the chart settings or the active packs.
import type { ChartSettingsView, Settings } from '@seshatlas/core';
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

/** The full document as the web sends it (editable fields only), minus the named groups. */
async function put(without: string[], over: Record<string, unknown> = {}) {
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  for (const k of ['updated_at', 'ics_feed_url', 'providers', ...without]) delete cur[k];
  return c.ok<Settings>(c.put('/api/settings', { ...cur, ...over }));
}
const charts = () => c.ok<ChartSettingsView>(c.get('/api/settings/charts'));

describe('PUT /api/settings and omitted groups', () => {
  it('keeps charts, method_packs and the defaulted groups when the body omits them', async () => {
    await c.ok(c.patch('/api/settings/charts', { bazi: { jie_boundary: 'day' } }));
    await put([], {
      method_packs: { active: {} },
      backup_enabled: false,
      backup_keep: 3,
      late_zi_next_day: true,
      default_entity_redaction: 'strip',
      redaction_options: { keep_birth_data: true },
    });
    const out = await put(
      [
        'charts',
        'method_packs',
        'backup_enabled',
        'backup_keep',
        'late_zi_next_day',
        'default_entity_redaction',
        'redaction_options',
      ],
      { name: 'Renamed' },
    );
    expect(out).toMatchObject({
      name: 'Renamed',
      method_packs: { active: {} },
      backup_enabled: false,
      backup_keep: 3,
      late_zi_next_day: true,
      default_entity_redaction: 'strip',
      redaction_options: { keep_birth_data: true },
    });
    expect((await charts()).explicit).toContain('bazi.jie_boundary');
  });

  it('replaces a group that is sent', async () => {
    await put([], { charts: { bazi: { late_zi_next_day: true } }, backup_keep: 5 });
    expect((await charts()).explicit).toEqual(['bazi.late_zi_next_day']); // jie_boundary is gone
    expect((await c.ok<Settings>(c.get('/api/settings'))).backup_keep).toBe(5);
  });

  it('resets charts to the defaults when it sends {}', async () => {
    await put([], { charts: {} });
    expect((await charts()).explicit).toEqual([]);
    expect((await c.ok<Settings>(c.get('/api/settings'))).charts).toEqual({});
  });
});
