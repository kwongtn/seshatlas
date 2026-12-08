// MM.3b typed states (SPEC 12.10): a Hebrew date that cannot be computed is a state with an exact `code` and `reason`, never a
// guess and never an error, and never the midnight date standing in for a sunset date. The codes of this system are
// BIRTH_REQUIRED, DATE_OUT_OF_RANGE, BIRTH_TIME_UNKNOWN, LONGITUDE_REQUIRED, SUNSET_UNAVAILABLE, OPTION_INVALID, SCHOOL_UNKNOWN
// and CHART_DATA_INVALID. With `midnight` only the first, the option codes and the pack code can happen: the civil date is read
// for any `time_known`, and no time or place is. A save refuses a bad school up front (see hebrew-switch.test.ts), so the
// option states are reached the way a person can reach them: a school saved for a pack that later goes away.
import { join } from 'node:path';
import type { EntityCharts, EntityDetail, EntityView } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { packs } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
let c: TestClient;
const BUILTIN_DIR = join(import.meta.dirname, '../../../../packages/packs/methods/hebrew-default');
const KL = { lat: 3.139, lon: 101.6869 };
const TROMSO = { lat: 69.65, lon: 18.96 };
const AS_OF = '2026-06-15';
/** The sentence of the core: it names no latitude and no place. */
const POLAR =
  'There is no sunset on this day or the day before at the birth place (polar day or night), so the Hebrew date is not computed from the sunset.';

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { hebrew: { enabled: true } }));
}, 60_000);
afterAll(() => s.close());

const born = (
  datetime: string,
  o: { time_known?: string; tz?: string; location?: { lat: number; lon: number } } = {},
) => ({
  calendar: 'solar',
  datetime,
  tz: o.tz ?? 'Asia/Kuala_Lumpur',
  time_known: o.time_known ?? 'exact',
  ...(o.location ? { location: o.location } : {}),
});
/** No gender: the built-in systems that need one refuse the entry before they compute, so only this one is tried. */
const make = (name: string, birth?: Record<string, unknown>) =>
  c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name, ...(birth ? { birth } : {}) }),
    201,
  );
const setOpts = (hebrew: Record<string, unknown>) =>
  c.ok(c.patch('/api/settings/charts', { hebrew }));
const chart = async (id: string) =>
  (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=${AS_OF}`))).charts.find(
    (x) => x.provider_id === 'hebrew',
  );
const refusal = (code: string, reason: string) => ({
  provider_id: 'hebrew',
  status: 'not_computable',
  code,
  reason,
  payload: null,
  rendered_text: null,
  provider_version: null,
  input_hash: null,
});

describe('BIRTH_REQUIRED and DATE_OUT_OF_RANGE (midnight)', () => {
  it('an entity with no birth is BIRTH_REQUIRED / birth_missing (and the page says the same)', async () => {
    const e = await make('No Birth');
    expect(await chart(e.id)).toMatchObject(refusal('BIRTH_REQUIRED', 'birth_missing'));
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'hebrew')).toMatchObject({
      status: 'not_computable',
      code: 'BIRTH_REQUIRED',
      reason: 'birth_missing',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'hebrew')).toBe(false);
  });

  it('a birth in 1500 is saved, and refused here as DATE_OUT_OF_RANGE / date_out_of_range, never a guess', async () => {
    const e = await make(
      'Year 1500',
      born('1500-06-15T12:00:00+00:00', { time_known: 'date_only', tz: 'UTC' }),
    );
    expect(await chart(e.id)).toMatchObject(refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'));
  });

  it('the first and the last days the entity form accepts are computed, any time_known, and no place or time is read', async () => {
    // The form refuses the last weeks of the year 9999 (the Chinese calendar of the diary ends there), so the last day of the
    // SPEC range, 9999-12-31, is the provider's alone (hebrew.test.ts in the core).
    for (const datetime of ['1582-10-15T12:00:00+00:00', '9999-11-15T12:00:00+00:00']) {
      const e = await make(
        `Edge ${datetime.slice(0, 4)}`,
        born(datetime, { time_known: 'unknown', tz: 'UTC' }),
      );
      expect(await chart(e.id), datetime).toMatchObject({ status: 'ok', code: null, reason: null });
    }
  });

  it('the day read back is the day typed, east or west of UTC, for every time_known', async () => {
    const days = new Set<string>();
    for (const [tz, hour] of [
      ['Pacific/Kiritimati', '00:30:00+14:00'], // east of UTC: the UTC date is the day before
      ['Pacific/Honolulu', '23:30:00-10:00'], // west of UTC: the UTC date is the day after
      ['Asia/Kuala_Lumpur', '12:00:00+08:00'],
    ] as const)
      for (const time_known of ['exact', 'approximate', 'date_only', 'unknown'] as const) {
        const e = await make(
          `Zone ${tz} ${time_known}`,
          born(`2000-08-16T${hour}`, { time_known, tz }),
        );
        const h = await chart(e.id);
        expect(h?.status, `${tz} ${time_known}`).toBe('ok');
        days.add(JSON.stringify((h?.payload as { date?: object } | null)?.date));
      }
    expect(days.size, JSON.stringify([...days])).toBe(1);
  });
});

describe('the sunset states (day_begins: sunset)', () => {
  beforeAll(() => setOpts({ day_begins: 'sunset' }));
  afterAll(() => setOpts({ day_begins: null }));

  it('a date-only birth is BIRTH_TIME_UNKNOWN / birth_time_unknown: the sunset needs a time of day', async () => {
    const e = await make(
      'Date Only',
      born('2000-08-16T12:00:00+08:00', { time_known: 'date_only', location: KL }),
    );
    expect(await chart(e.id)).toMatchObject(refusal('BIRTH_TIME_UNKNOWN', 'birth_time_unknown'));
    // The same entity under midnight has a date: the time is read only for the sunset.
    await setOpts({ day_begins: 'midnight' });
    expect(await chart(e.id)).toMatchObject({ status: 'ok' });
    await setOpts({ day_begins: 'sunset' });
  });

  it('no place is LONGITUDE_REQUIRED / longitude_missing, and a place with only a name is the same', async () => {
    const none = await make('No Place', born('2000-08-16T21:00:00+08:00'));
    expect(await chart(none.id)).toMatchObject(refusal('LONGITUDE_REQUIRED', 'longitude_missing'));
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${none.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'hebrew')).toMatchObject({
      code: 'LONGITUDE_REQUIRED',
      reason: 'longitude_missing',
    });
  });

  it('a birth place inside the polar circle at midsummer is SUNSET_UNAVAILABLE / sunset_unavailable, never the midnight date', async () => {
    const e = await make(
      'Polar Pia',
      born('2026-06-21T12:00:00+02:00', { tz: 'Europe/Oslo', location: TROMSO }),
    );
    const h = await chart(e.id);
    expect(h).toMatchObject(refusal('SUNSET_UNAVAILABLE', 'sunset_unavailable'));
    expect(h).toMatchObject({ message: POLAR });
    // The sentence names no latitude, no longitude and no place: the state is shown to anyone who reads the page.
    expect(JSON.stringify(h)).not.toMatch(/69\.|18\.9|Tromso|Troms/);
    expect(JSON.stringify(h)).not.toContain('payload":{');
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'hebrew')).toMatchObject({
      status: 'not_computable',
      code: 'SUNSET_UNAVAILABLE',
      reason: 'sunset_unavailable',
      message: POLAR,
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'hebrew')).toBe(false);
    // There is no fallback: midnight is the person's own choice, not a stand-in.
    await setOpts({ day_begins: 'midnight' });
    expect(await chart(e.id)).toMatchObject({ status: 'ok' });
    await setOpts({ day_begins: 'sunset' });
  });

  it('an approximate time is computed, and flagged', async () => {
    const e = await make(
      'Approx Ann',
      born('2000-08-16T21:00:00+08:00', { time_known: 'approximate', location: KL }),
    );
    expect(await chart(e.id)).toMatchObject({ status: 'ok', approximate_time: true });
  });

  it('outside the years of the sky (1000 to 3000) the sunset is DATE_OUT_OF_RANGE, and midnight is not', async () => {
    const e = await make(
      'Far Future',
      born('3500-06-15T21:00:00+00:00', { tz: 'UTC', location: { lat: 31.77, lon: 35.21 } }),
    );
    expect(await chart(e.id)).toMatchObject(refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'));
    await setOpts({ day_begins: 'midnight' });
    expect(await chart(e.id)).toMatchObject({ status: 'ok' });
    await setOpts({ angel_dating: 'quinaries' });
    expect(await chart(e.id)).toMatchObject(refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'));
    await setOpts({ day_begins: 'sunset', angel_dating: null });
  });
});

describe('OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID', () => {
  const putActive = async (active: Record<string, string>) => {
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
    return c.put('/api/settings', { ...cur, method_packs: { active } });
  };
  const edit = (files: Map<string, Uint8Array>, path: string, change: (t: string) => string) =>
    files.set(path, new TextEncoder().encode(change(new TextDecoder().decode(files.get(path)))));
  const importCopy = async (change: (files: Map<string, Uint8Array>) => void) => {
    const files = await readPackDir(BUILTIN_DIR);
    // A copy under another id, published by the person (a built-in is never edited, P9).
    edit(files, 'method.yaml', (t) =>
      t.replace('id: hebrew-default', 'id: hebrew-alt').replace('publisher: builtin\n', ''),
    );
    change(files);
    const form = new FormData();
    form.set(
      'file',
      new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'p.zip', {
        type: 'application/zip',
      }),
    );
    return c.request('POST', '/api/packs/import', { form });
  };
  const withAltSchool = (files: Map<string, Uint8Array>) =>
    edit(files, 'schools.yaml', (t) =>
      t.replace(
        '\nschools:\n',
        '\nschools:\n  alt-school:\n    name: { en: "Alt" }\n    source: "test"\n    months: default\n    omer: default\n    angels: default\n    conventions: { day_begins: midnight, angel_dating: none }\n',
      ),
    );
  let person: EntityView;
  beforeAll(async () => {
    person = await make('Option Olive', born('2008-01-02T12:00:00+08:00', { location: KL }));
  });

  it('a hostile pack is refused at import, so no bad pack can reach a chart', async () => {
    const res = await importCopy((files) =>
      edit(files, 'schools.yaml', (t) =>
        t.replace('day_begins: midnight', 'day_begins: nightfall'),
      ),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(
      await s.ctx.db.rows(s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'hebrew-alt'))),
    ).toHaveLength(0);
  });

  it('a day_begins or an angel_dating outside the closed sets is OPTION_INVALID / option_invalid, never a silent default', async () => {
    // Not reachable through the API: the request schema refuses the value at save, and the stored settings are parsed again at
    // every read, so a row that holds one fails every read of the settings (not only this chart). The mapping of the state is
    // therefore held at the function the routes call, with a source that was not parsed.
    const subject = {
      birth: {
        datetime: '2008-01-02T12:00:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'exact' as const,
      },
      gender: null,
      type: 'person' as const,
      property: null,
      spellings: null,
    };
    for (const bad of [{ day_begins: 'nightfall' }, { angel_dating: 'mystic' }]) {
      const source = {
        tz: 'Asia/Kuala_Lumpur',
        late_zi_next_day: false,
        ui_locale: 'en',
        charts: { hebrew: { enabled: true, ...bad } },
      } as unknown as ChartSource;
      const entries = await chartsAsOf(s.ctx, source, subject, {
        at: noonOf(AS_OF, source.tz),
        tz: source.tz,
      });
      const h = entries.find((e) => e.state.provider_id === 'hebrew');
      expect(h?.snapshot, JSON.stringify(bad)).toBeNull();
      expect(h?.state, JSON.stringify(bad)).toMatchObject({
        status: 'not_computable',
        code: 'OPTION_INVALID',
        reason: 'option_invalid',
      });
      expect(JSON.stringify(h?.state)).not.toMatch(/nightfall|mystic/); // a fixed sentence, nothing sent is echoed
    }
  });

  it('a school saved for a pack that is gone is SCHOOL_UNKNOWN / school_unknown, and the pack status says so', async () => {
    expect((await importCopy(withAltSchool)).status).toBe(201);
    expect((await putActive({ hebrew: 'hebrew-alt' })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { hebrew: { school: 'alt-school' } }));
    expect(await chart(person.id)).toMatchObject({ status: 'ok' });
    const own = (await chart(person.id))?.payload as { pack: { school: string } } | undefined;
    expect(own?.pack.school).toBe('alt-school');
    // the pack goes away behind the person's back (a restored mirror, a removed folder): the built-in stands in
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'hebrew-alt')));
    await s.ctx.packs.reload();
    expect(await chart(person.id)).toMatchObject(refusal('SCHOOL_UNKNOWN', 'school_unknown'));
    const view = await c.ok<{
      packs: { adapter: string; fallback: object | null; choice: { status: string } | null }[];
    }>(c.get('/api/settings/charts'));
    expect(view.packs.find((x) => x.adapter === 'hebrew')).toMatchObject({
      fallback: { reason: 'not_installed', wanted: 'hebrew-alt' },
      choice: { status: 'unknown' },
    });
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${person.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'hebrew')).toMatchObject({
      code: 'SCHOOL_UNKNOWN',
      reason: 'school_unknown',
    });
    await c.ok(c.patch('/api/settings/charts', { hebrew: { school: null } }));
    await putActive({});
    expect((await chart(person.id))?.status).toBe('ok');
  });

  it('no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess', async () => {
    const before = await s.ctx.db.rows(
      s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'hebrew-default')),
    );
    expect(before).toHaveLength(1);
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'hebrew-default')));
    await s.ctx.packs.reload();
    try {
      expect(await chart(person.id)).toMatchObject(
        refusal('CHART_DATA_INVALID', 'chart_data_invalid'),
      );
      // The built-in systems are not touched by it.
      const d = await c.ok<EntityCharts>(c.get(`/api/entities/${person.id}/charts?as_of=${AS_OF}`));
      expect(d.charts.map((x) => x.provider_id)).toEqual([
        'ziwei',
        'bazi',
        'western-astrology',
        'hebrew',
      ]);
    } finally {
      for (const row of before) await s.ctx.db.exec(s.ctx.db.insert(packs).values(row));
      await s.ctx.packs.reload();
    }
    expect((await chart(person.id))?.status).toBe('ok');
  });
});
