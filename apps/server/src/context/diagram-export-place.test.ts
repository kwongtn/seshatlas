// CP-3 (ADR-0134 phase 3 items 1 and 10, SPEC 12.18 "Reads and the place" and "Export"): the PLACE gate of a diagram pack's picture. A pack
// that declares `reads_place` takes the place gate after the consent and chart gates; without the place the payload is built with
// `withholdPlace` and a pack with no branch for its absence is refused as `CHART_NEEDS_PLACE`; a pack that reads no place never is. The
// four western packs are our own (CC0, diagram-export-fixture.ts): `ring` has the absent branch, `bare` reads the cusps unguarded, `static`
// draws a houses layer of literal geometry whatever the payload, `bodies` reads only the bodies' longitudes (place-free). The latitude of
// the birth place (Kuala Lumpur 3.139, Reykjavik 64.15) is the number that must never be in a place-free file.
import { type EntityView, setEphemerisBackend } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, exportRecords } from '../db/schema.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import {
  install,
  WEST_PACKS,
  type WestPack,
  westFiles,
  westKind,
} from './diagram-export-fixture.js';

let s: TestServer;
let c: TestClient;
let swiss: Awaited<ReturnType<typeof createSwissBackend>>;
const AS_OF = '2026-06-15';
const KL = { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 };
const REYKJAVIK = { name: 'Reykjavik', lat: 64.15, lon: -21.9 };
const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: KL,
};
const NAME = 'Alexa Quill';
let seq = 0;
const person = (over: Record<string, unknown> = {}) => {
  seq += 1;
  return c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name: `${NAME} ${seq}`,
      pseudonym: `Orchid ${seq}`,
      gender: 'female',
      birth: BORN,
      ...over,
    }),
    201,
  );
};
const [RING, BARE, STATIC, BODIES] = WEST_PACKS;

beforeAll(async () => {
  swiss = await createSwissBackend({});
  setEphemerisBackend(swiss);
  s = await testServer({ SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' });
  c = s.client;
  await c.setup();
  for (const p of WEST_PACKS) await install(s.ctx, westFiles(p));
}, 120_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

type Profile = 'none' | 'pseudonymize' | 'strip';
async function configure(
  profile: Profile,
  keep_birth_data: boolean,
  keep_locations: boolean,
  coarsen_dates: 'month' | null = null,
) {
  const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      redaction_defaults: { clipboard: 'none', file: profile },
      redaction_options: {
        ...cur.redaction_options,
        keep_birth_data,
        keep_locations,
        coarsen_dates,
      },
    }),
  );
}
const WITH_PLACE = () => configure('none', false, false);
const NO_PLACE = () => configure('pseudonymize', true, false);
const records = /*@m11*/async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));
const audits = /*@m11*/async () =>
  await s.ctx.db.rows(s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_export')));

type Over = Record<string, unknown>;
const send = (id: string, p: WestPack, over: Over = {}) =>
  c.post(`/api/entities/${id}/charts/export`, {
    chart: westKind(p),
    format: 'svg',
    theme: 'light',
    header: 'minimal',
    as_of: AS_OF,
    language: 'en',
    options: {},
    text_mode: 'live',
    ...over,
  });
const lines = (svg: string) => svg.match(/<line /g)?.length ?? 0;
const faceTexts = (svg: string) =>
  [...svg.matchAll(/<text\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);

interface Problem {
  code: string;
  errors?: { code: string; pointer?: string; detail?: string }[];
}
async function needsPlace(res: Response) {
  const text = await res.text();
  const json = JSON.parse(text) as Problem;
  expect(res.status, text).toBe(422);
  expect(json.code).toBe('VALIDATION_FAILED');
  expect(json.errors?.[0]).toMatchObject({ code: 'CHART_NEEDS_PLACE', pointer: '/body/chart' });
  // Nothing of the person, the payload or the pack's words is in the refusal.
  for (const secret of [NAME, 'Alexa', 'Kuala', '3.139', '101.68', 'Orchid', 'Test ring', 'cusp'])
    expect(text, secret).not.toContain(secret);
  return json;
}

describe('the pack that reads the place with the branch for its absence', () => {
  it('draws the cusps and the latitude where the place may leave, and neither where it may not; the file is a file in both', async () => {
    const e = await person();
    await WITH_PLACE();
    const withPlace = await (await send(e.id, RING, { preview: true })).text();
    expect(lines(withPlace)).toBe(12);
    expect(faceTexts(withPlace)).toContain('3.14');
    await NO_PLACE();
    const r0 = (await records()).length;
    const res = await send(e.id, RING);
    expect(res.status).toBe(200);
    const without = await res.text();
    expect(lines(without)).toBe(0);
    for (const secret of ['3.14', '3.139', '101.69', 'Kuala'])
      expect(without, secret).not.toContain(secret);
    expect(without).not.toBe(withPlace);
    // The file is recorded like any other, with the pack and no place.
    expect(await records()).toHaveLength(r0 + 1);
    expect((await records()).at(-1)?.chart_ref).toMatchObject({
      view: westKind(RING),
      pack: { id: RING.id, version: '1.0.0' },
      providers: ['western-astrology'],
    });
    expect(JSON.stringify((await records()).at(-1))).not.toMatch(/Kuala|3\.139|101\.68/);
  });

  it('two people who differ only in their birth place give the same file where the place may not leave, and different files where it may', async () => {
    const a = await person();
    const b = await person({ birth: { ...BORN, location: REYKJAVIK } });
    // The names and pseudonyms differ, but the minimal header carries neither.
    await NO_PLACE();
    for (const p of [RING, BODIES])
      for (const over of [
        {},
        { format: 'png', text_mode: undefined },
        { options: { density: 'full' } },
      ]) {
        const [x, y] = [
          await send(a.id, p, { preview: true, ...over }),
          await send(b.id, p, { preview: true, ...over }),
        ];
        expect(x.status, `${p.kind} ${JSON.stringify(over)}`).toBe(200);
        expect(
          Buffer.from(await y.arrayBuffer()).equals(Buffer.from(await x.arrayBuffer())),
          `${p.kind} ${JSON.stringify(over)}`,
        ).toBe(true);
      }
    await WITH_PLACE();
    const [x, y] = [
      await (await send(a.id, RING, { preview: true })).text(),
      await (await send(b.id, RING, { preview: true })).text(),
    ];
    expect(x).not.toBe(y);
    expect(faceTexts(x)).toContain('3.14');
    expect(faceTexts(y)).toContain('64.15');
  });

  it('a person with no birth place recorded is drawn without the cusps, with the gate open or closed', async () => {
    const bare = await person({ birth: { ...BORN, location: undefined } });
    for (const gate of [WITH_PLACE, NO_PLACE]) {
      await gate();
      const res = await send(bare.id, RING, { preview: true });
      expect(res.status).toBe(200);
      expect(lines(await res.text())).toBe(0);
    }
  });
});

describe('the pack that reads the place and has no branch for its absence is CHART_NEEDS_PLACE', () => {
  it('the cusps read unguarded: where the place may leave it is drawn, where it may not it is refused with a typed finding and nothing is written', async () => {
    const e = await person();
    await WITH_PLACE();
    const open = await send(e.id, BARE, { preview: true });
    expect(open.status).toBe(200);
    expect(lines(await open.text())).toBe(12);
    await NO_PLACE();
    const r0 = (await records()).length;
    const a0 = (await audits()).length;
    for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }])
      await needsPlace(await send(e.id, BARE, over));
    expect(await records()).toHaveLength(r0);
    expect(await audits()).toHaveLength(a0);
  });

  it('the houses layer drawn whatever the payload is refused too, though the evaluator drew it (the backstop on the place layers)', async () => {
    const e = await person();
    await WITH_PLACE();
    expect((await send(e.id, STATIC, { preview: true })).status).toBe(200);
    await NO_PLACE();
    const r0 = (await records()).length;
    await needsPlace(await send(e.id, STATIC));
    expect(await records()).toHaveLength(r0);
  });

  it('a person with no birth place is refused the same way, though the gate is open: the pack cannot draw without it', async () => {
    const bare = await person({ birth: { ...BORN, location: undefined } });
    await WITH_PLACE();
    await needsPlace(await send(bare.id, BARE));
    // The pack with the branch and the pack that reads no place are drawn.
    for (const p of [RING, BODIES])
      expect((await send(bare.id, p, { preview: true })).status).toBe(200);
  });
});

describe('the pack that reads no place takes no place gate', () => {
  it('the file is the same bytes where the place may leave and where it may not, and the header `full` is the only place gate', async () => {
    const e = await person();
    await WITH_PLACE();
    const open = await (await send(e.id, BODIES, { preview: true })).text();
    await NO_PLACE();
    const res = await send(e.id, BODIES, { preview: true });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(open);
    // The place NAME of the header is gated like every picture: refused, never shortened.
    const full = await send(e.id, BODIES, { header: 'full' });
    expect(full.status).toBe(409);
    expect(((await full.json()) as Problem).errors?.[0]?.code).toBe('HEADER_WITHHELD');
  });
});

describe('the order of the gates for a pack that reads the place: consent, the chart gate, then the place', () => {
  it('a closed chart gate answers CHARTS_WITHHELD even where the place is closed too; a closed place is then the pack refusal', async () => {
    const e = await person();
    await configure('pseudonymize', false, false); // chart closed, place closed
    for (const p of [RING, BARE, STATIC]) {
      const res = await send(e.id, p);
      expect(res.status, p.kind).toBe(409);
      expect(((await res.json()) as Problem).errors?.[0]?.code, p.kind).toBe('CHARTS_WITHHELD');
    }
    await configure('strip', true, true); // `strip` never carries a chart, whatever the place says
    expect((await send(e.id, BARE)).status).toBe(409);
    await NO_PLACE(); // chart open, place closed: the place is what refuses
    await needsPlace(await send(e.id, BARE));
    await configure('none', false, false, 'month'); // `none` with month coarsening is open
    expect((await send(e.id, BARE, { preview: true })).status).toBe(200);
  });
});
