// Beginner mode (ADR-0078): `beginner_mode` and `help_asked_at` are optional keys of the settings document. Absent means
// off and never asked, an old document and an old client keep working, and a wrong type is a 422.
import type { Settings } from '@seshatlas/core';
import { SettingsInput } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { settings } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

/** The editable document as the web sends it, with `over` laid on top and `without` removed. */
async function put(over: Record<string, unknown> = {}, without: string[] = []) {
  const cur = await c.ok<Settings>(c.get('/api/settings'));
  const body = Object.fromEntries(
    Object.keys(SettingsInput.shape)
      .map((k) => [k, cur[k as keyof Settings]])
      .filter(([, v]) => v !== undefined),
  );
  for (const k of without) delete body[k];
  return c.put('/api/settings', { ...body, ...over });
}
const get = () => c.ok<Settings>(c.get('/api/settings'));

describe('beginner_mode and help_asked_at', () => {
  it('are absent on a fresh install: off, and never asked', async () => {
    const cur = await get();
    expect(cur.beginner_mode).toBeUndefined();
    expect(cur.help_asked_at).toBeUndefined();
  });

  it('are written and read back', async () => {
    const asked = '2026-11-08T09:30:00.000Z';
    const out = await c.ok<Settings>(put({ beginner_mode: true, help_asked_at: asked }));
    expect(out).toMatchObject({ beginner_mode: true, help_asked_at: asked });
    expect(await get()).toMatchObject({ beginner_mode: true, help_asked_at: asked });
  });

  it('keep their stored value when an older client sends a document without them', async () => {
    const out = await c.ok<Settings>(put({ name: 'Renamed' }, ['beginner_mode', 'help_asked_at']));
    expect(out).toMatchObject({
      name: 'Renamed',
      beginner_mode: true,
      help_asked_at: '2026-11-08T09:30:00.000Z',
    });
  });

  it('can be switched off again without forgetting the question was asked', async () => {
    const out = await c.ok<Settings>(put({ beginner_mode: false }));
    expect(out.beginner_mode).toBe(false);
    expect(out.help_asked_at).toBe('2026-11-08T09:30:00.000Z');
  });

  it('read as off from a document stored before they existed', async () => {
    const row = await s.ctx.db.row(s.ctx.db.select().from(settings));
    if (!row) throw new Error('no settings row');
    const { beginner_mode: _b, help_asked_at: _h, ...old } = row.data as Record<string, unknown>;
    await s.ctx.db.exec(
      s.ctx.db
        .update(settings)
        .set({ data: old as never })
        .where(eq(settings.user_id, row.user_id)),
    );
    const cur = await get();
    expect(cur.beginner_mode).toBeUndefined();
    expect(cur.help_asked_at).toBeUndefined();
    // and the document still saves, with nothing invented
    const saved = await c.ok<Settings>(put({}, ['beginner_mode', 'help_asked_at']));
    expect(saved.beginner_mode).toBeUndefined();
  });

  it('refuse a wrong type', async () => {
    for (const over of [
      { beginner_mode: 'yes' },
      { beginner_mode: 1 },
      { beginner_mode: null },
      { help_asked_at: 'yesterday' },
      { help_asked_at: true },
    ]) {
      const res = await put(over);
      expect(res.status, JSON.stringify(over)).toBe(422);
    }
    expect((await get()).beginner_mode).toBeUndefined();
  });
});
