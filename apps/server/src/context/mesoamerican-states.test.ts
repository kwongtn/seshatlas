// MM.3a typed states (contract 5.4, SPEC 12.9): a Mesoamerican chart that cannot be computed is a state with an exact `code`
// and `reason`, never a guess and never an error. The codes of this system are BIRTH_REQUIRED, DATE_OUT_OF_RANGE,
// OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID, and no other: no time, gender, place or ephemeris is read.
// A save refuses a bad option up front (see mesoamerican-switch.test.ts), so the option states are reached the way a person
// can reach them: a value saved for a pack that later goes away, so the built-in stands in and does not declare it.
import { join } from 'node:path';
import type { EntityCharts, EntityDetail, EntityView } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { packs } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
const BUILTIN_DIR = join(
  import.meta.dirname,
  '../../../../packages/packs/methods/mesoamerican-default',
);
const TZ = 'Asia/Kuala_Lumpur';
const AS_OF = '2026-06-15';

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { mesoamerican: { enabled: true } }));
}, 60_000);
afterAll(() => s.close());

const born = (datetime: string, time_known = 'date_only', tz = TZ) => ({
  calendar: 'solar',
  datetime,
  tz,
  time_known,
});
/** No gender and no time: the three built-in systems refuse the entry before they compute, so only this one is tried. */
const make = (name: string, birth?: Record<string, unknown>) =>
  c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name, ...(birth ? { birth } : {}) }),
    201,
  );
const chart = async (id: string) =>
  (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=${AS_OF}`))).charts.find(
    (x) => x.provider_id === 'mesoamerican',
  );
const refusal = (code: string, reason: string) => ({
  provider_id: 'mesoamerican',
  status: 'not_computable',
  code,
  reason,
  payload: null,
  rendered_text: null,
  provider_version: null,
  input_hash: null,
});

describe('BIRTH_REQUIRED and DATE_OUT_OF_RANGE', () => {
  it('an entity with no birth is BIRTH_REQUIRED / birth_missing (and the page says the same)', async () => {
    const e = await make('No Birth');
    expect(await chart(e.id)).toMatchObject(refusal('BIRTH_REQUIRED', 'birth_missing'));
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'mesoamerican')).toMatchObject({
      status: 'not_computable',
      code: 'BIRTH_REQUIRED',
      reason: 'birth_missing',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'mesoamerican')).toBe(false);
  });

  it('a birth in 1500 or in 2500 is saved, and refused here as DATE_OUT_OF_RANGE / date_out_of_range, never a guess', async () => {
    // UTC: Kuala Lumpur had no zone offset that a 1500 date and a `+08:00` can agree on.
    for (const datetime of ['1500-06-15T12:00:00+00:00', '2500-06-15T12:00:00+00:00']) {
      const e = await make(`Year ${datetime.slice(0, 4)}`, born(datetime, 'date_only', 'UTC'));
      expect(await chart(e.id), datetime).toMatchObject(
        refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'),
      );
    }
  });

  it('the first and last supported days are computed', async () => {
    for (const datetime of ['1582-10-15T12:00:00+00:00', '2400-12-31T12:00:00+00:00']) {
      const e = await make(`Edge ${datetime.slice(0, 4)}`, born(datetime, 'date_only', 'UTC'));
      expect(await chart(e.id), datetime).toMatchObject({ status: 'ok', code: null, reason: null });
    }
  });

  it('any time_known is computed, and the day read back is the day typed, east or west of UTC', async () => {
    const days = new Map<string, string>();
    for (const [tz, hour] of [
      ['Pacific/Kiritimati', '00:30:00+14:00'], // east of UTC: the UTC date is the day before
      ['Pacific/Honolulu', '23:30:00-10:00'], // west of UTC: the UTC date is the day after
      ['Asia/Kuala_Lumpur', '12:00:00+08:00'],
    ] as const)
      for (const known of ['exact', 'approximate', 'date_only', 'unknown'] as const) {
        const e = await make(`Zone ${tz} ${known}`, born(`2000-08-16T${hour}`, known, tz));
        const m = await chart(e.id);
        expect(m?.status, `${tz} ${known}`).toBe('ok');
        days.set(
          `${tz}/${known}`,
          JSON.stringify((m?.payload as { long_count?: object } | null)?.long_count),
        );
      }
    expect(new Set(days.values()).size, JSON.stringify([...days])).toBe(1);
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
      t
        .replace('id: mesoamerican-default', 'id: mesoamerican-alt')
        .replace('publisher: builtin\n', ''),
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
  const withAltRows = (files: Map<string, Uint8Array>) =>
    edit(files, 'schools.yaml', (t) =>
      t
        .replace(
          'correlations:\n',
          'correlations:\n  c584284:\n    name: "584284"\n    jdn: 584284\n    source: "test row"\n',
        )
        .replace(
          '\nschools:\n',
          '\nschools:\n  alt-school:\n    name: { en: "Alt" }\n    source: "test"\n    day_signs: default\n    haab_months: default\n    lords: maya\n    correlation: c584284\n    aztec_alignment: caso\n    year_bearer: ik-set\n',
        ),
    );
  let person: EntityView;
  beforeAll(async () => {
    person = await make('Option Olive', born('2008-01-02T12:00:00+08:00'));
  });

  it('a hostile pack is refused at import, so no bad pack can reach a chart', async () => {
    const res = await importCopy((files) =>
      edit(files, 'schools.yaml', (t) => t.replace('jdn: 584283', 'jdn: 5')),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(
      await s.ctx.db.rows(
        s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'mesoamerican-alt')),
      ),
    ).toHaveLength(0);
  });

  it('a value saved for the pack the person chose, when that pack goes away, is OPTION_INVALID (never a silent default)', async () => {
    expect((await importCopy(withAltRows)).status).toBe(201);
    expect((await putActive({ mesoamerican: 'mesoamerican-alt' })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { mesoamerican: { correlation: 584284 } }));
    expect(await chart(person.id)).toMatchObject({ status: 'ok' });
    const altPayload = (await chart(person.id))?.payload as { options: { correlation: number } };
    expect(altPayload.options.correlation).toBe(584284);

    // the pack goes away behind the person's back (a restored mirror, a removed folder): the built-in stands in
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'mesoamerican-alt')));
    await s.ctx.packs.reload();
    const st = await chart(person.id);
    expect(st).toMatchObject(refusal('OPTION_INVALID', 'option_invalid'));
    const view = await c.ok<{ packs: { adapter: string; fallback: object | null }[] }>(
      c.get('/api/settings/charts'),
    );
    expect(view.packs.find((x) => x.adapter === 'mesoamerican')?.fallback).toEqual({
      reason: 'not_installed',
      wanted: 'mesoamerican-alt',
    });
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${person.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'mesoamerican')).toMatchObject({
      code: 'OPTION_INVALID',
      reason: 'option_invalid',
    });
    // the person puts it right
    await c.ok(c.patch('/api/settings/charts', { mesoamerican: { correlation: null } }));
    expect((await chart(person.id))?.status).toBe('ok');
    await putActive({});
  });

  it('an Aztec alignment saved for a pack that is gone is OPTION_INVALID too', async () => {
    // The row id is checked at save, so the value is first made valid in a pack that has the row.
    expect(
      (
        await importCopy((files) =>
          edit(files, 'schools.yaml', (t) =>
            t.replace(
              'aztec_alignments:\n',
              'aztec_alignments:\n  zz-extra:\n    name: { en: "Extra" }\n    follow: tzolkin\n    source: "test row"\n',
            ),
          ),
        )
      ).status,
    ).toBe(201);
    expect((await putActive({ mesoamerican: 'mesoamerican-alt' })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { mesoamerican: { aztec_alignment: 'zz-extra' } }));
    expect(await chart(person.id)).toMatchObject({ status: 'ok' });
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'mesoamerican-alt')));
    await s.ctx.packs.reload();
    expect(await chart(person.id)).toMatchObject(refusal('OPTION_INVALID', 'option_invalid'));
    await c.ok(c.patch('/api/settings/charts', { mesoamerican: { aztec_alignment: null } }));
    await putActive({});
  });

  it('a school saved for a pack that is gone is SCHOOL_UNKNOWN / school_unknown, and the pack status says so', async () => {
    expect((await importCopy(withAltRows)).status).toBe(201);
    expect((await putActive({ mesoamerican: 'mesoamerican-alt' })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { mesoamerican: { school: 'alt-school' } }));
    expect(await chart(person.id)).toMatchObject({ status: 'ok' });
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'mesoamerican-alt')));
    await s.ctx.packs.reload();
    expect(await chart(person.id)).toMatchObject(refusal('SCHOOL_UNKNOWN', 'school_unknown'));
    const view = await c.ok<{ packs: { adapter: string; choice: { status: string } | null }[] }>(
      c.get('/api/settings/charts'),
    );
    expect(view.packs.find((x) => x.adapter === 'mesoamerican')?.choice).toMatchObject({
      status: 'unknown',
    });
    await c.ok(c.patch('/api/settings/charts', { mesoamerican: { school: null } }));
    await putActive({});
    expect((await chart(person.id))?.status).toBe('ok');
  });

  it('no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess', async () => {
    const before = await s.ctx.db.rows(
      s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'mesoamerican-default')),
    );
    expect(before).toHaveLength(1);
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'mesoamerican-default')));
    await s.ctx.packs.reload();
    try {
      expect(await chart(person.id)).toMatchObject(
        refusal('CHART_DATA_INVALID', 'chart_data_invalid'),
      );
      // The three built-in systems are not touched by it.
      const d = await c.ok<EntityCharts>(c.get(`/api/entities/${person.id}/charts?as_of=${AS_OF}`));
      expect(d.charts.map((x) => x.provider_id)).toEqual([
        'ziwei',
        'bazi',
        'western-astrology',
        'mesoamerican',
      ]);
    } finally {
      for (const row of before) await s.ctx.db.exec(s.ctx.db.insert(packs).values(row));
      await s.ctx.packs.reload();
    }
    expect((await chart(person.id))?.status).toBe('ok');
  });
});
