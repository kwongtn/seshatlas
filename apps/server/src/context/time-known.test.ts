// "Date only" and "unknown" births are stored at 12:00 local time, because a birth is one instant.
// The stored `time_known` flag is what says that 12:00 is a placeholder, so nothing downstream may read
// an hour from it: no hour pillar, no 时辰, no birth time in the page, the bundle or the mirror
// (ADR-0026). These tests pin that for the server; core and web have their own for redaction and the form.
import type { EntityDetail, EntityView } from '@seshatlas/core';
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

const born = (time_known: string, extra: Record<string, unknown> = {}) => ({
  calendar: 'solar',
  datetime: '1990-05-17T12:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known,
  ...extra,
});
const make = (name: string, birth: unknown) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name, birth }), 201);
const page = (id: string) => c.ok<EntityDetail>(c.get(`/api/entities/${id}`));
const hourOf = (d: EntityDetail) =>
  d.derived_charts
    .filter((x) => x.provider_id === 'lunar')
    .map((x) => {
      const p = x.payload as { ganzhi?: { hour?: string }; shichen?: unknown };
      return { hour: p.ganzhi?.hour, shichen: p.shichen, text: x.rendered_text };
    });

describe('birth time known', () => {
  it('computes the hour pillar for an exact or approximate time', async () => {
    for (const k of ['exact', 'approximate']) {
      const e = await make(`Timed ${k}`, born(k, { datetime: '1990-05-17T09:30:00+08:00' }));
      const [lunar] = hourOf(await page(e.id));
      expect(lunar?.hour, k).toMatch(/^[\p{Script=Han}]{2}$/u);
      expect(lunar?.shichen, k).toBeTruthy();
    }
  });

  it('computes no chart at all for a date-only or unknown time: no hour pillar, no 时辰', async () => {
    for (const k of ['date_only', 'unknown']) {
      const e = await make(`Untimed ${k}`, born(k));
      const d = await page(e.id);
      expect(d.derived_charts, k).toEqual([]);
      expect(JSON.stringify(d.derived_charts)).not.toMatch(/shichen|hour/);
      // the day-level 农历 date is still known, from the calendar day alone
      expect(d.entity.birth_lunar, k).toMatchObject({ year: 1990, month: 4, day: 23 });
      expect(d.entity.birth?.time_known).toBe(k);
      // and recomputing cannot produce one either
      const again = await c.ok<{ derived_charts: unknown[] }>(
        c.post(`/api/entities/${e.id}/charts/recompute`),
      );
      expect(again.derived_charts, k).toEqual([]);
    }
  });

  it('removes a stale hour pillar when the time becomes unknown, and computes one when it becomes known', async () => {
    const e = await make('Changes Mind', born('exact', { datetime: '1990-05-17T09:30:00+08:00' }));
    expect(hourOf(await page(e.id))[0]?.hour).toBeTruthy();

    await c.ok(c.patch(`/api/entities/${e.id}`, { birth: born('date_only') }));
    const d = await page(e.id);
    expect(d.derived_charts).toEqual([]);
    expect(d.entity.birth?.datetime).toBe('1990-05-17T12:00:00+08:00');

    await c.ok(
      c.patch(`/api/entities/${e.id}`, {
        birth: born('approximate', { datetime: '1990-05-17T21:00:00+08:00' }),
      }),
    );
    const [lunar] = hourOf(await page(e.id));
    expect(lunar?.hour).toBeTruthy();
    expect(lunar?.text).toBeTruthy();
  });

  it('a 农历 date with an unknown time is stored at 12:00 with the flag, and converts the same day', async () => {
    const e = await make('Lunar Untimed', {
      calendar: 'lunar',
      lunar: { year: 1990, month: 4, day: 23, leap_month: false },
      time: '12:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'unknown',
    });
    expect(e.birth).toMatchObject({ datetime: '1990-05-17T12:00:00+08:00', time_known: 'unknown' });
    expect((await page(e.id)).derived_charts).toEqual([]);
  });

  it('the mirror keeps the flag and still computes nothing for it after a rebuild', async () => {
    const { exportMirror } = await import('../mirror/export.js');
    const { importMirror } = await import('../mirror/import.js');
    const { mkdtemp, readFile, readdir, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const e = await make('Mirror Untimed', born('date_only'));
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-tk-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, join(dir, 'm'));
      const files = await readdir(join(dir, 'm/entities'));
      const file = files.find((f) => f.startsWith('mirror-untimed'));
      const text = await readFile(join(dir, 'm/entities', file ?? ''), 'utf8');
      expect(text).toContain('time_known: date_only');
      expect(text).not.toContain('derived_charts');
      await importMirror(t.ctx, join(dir, 'm'));
      await t.client.setup();
      const back = await t.client.ok<EntityDetail>(t.client.get(`/api/entities/${e.id}`));
      expect(back.entity.birth).toEqual(e.birth);
      expect(back.derived_charts).toEqual([]);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
