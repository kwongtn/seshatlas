// sqlite-only: raw SQLite handle (sqliteClient)
// POST /api/entities/:id/charts/export (ADR-0071): a chart as an SVG file. The heart of M7.5 is what the file may NOT say:
// the gates in order (consent, birth date and time, birth place), a header that is refused rather than shortened, no name,
// no hidden data, a record that holds neither the picture nor a name, and nothing returned when the record cannot be written.
import { createHash } from 'node:crypto';
import {
  type ChartRef,
  type EntityDetail,
  type EntityView,
  ExportRecord,
  newId,
  setEphemerisBackend,
} from '@seshatlas/core';
import { BUILTIN_KINDS, type BuiltinKind } from '@seshatlas/core/chartviz';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditEvents, entities, exportRecords, users } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, localToken, rpc } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { inkShares, textBoxes, viewSize } from '../test/png-ink.js';
import { exportLimits } from './charts-export.js';

let s: TestServer;
let c: TestClient;
let swiss: Awaited<ReturnType<typeof createSwissBackend>>;
beforeAll(async () => {
  swiss = await createSwissBackend({});
  setEphemerisBackend(swiss);
  s = await testServer({ SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' });
  c = s.client;
  await c.setup();
  // The Vedic (MM.5f), Mesoamerican, Feng Shui (MM.D), numerology and Hebrew (MM.D wave 2) pictures need their systems on: the matrix below draws them like the others.
  await c.ok(
    c.patch('/api/settings/charts', {
      vedic: { enabled: true },
      mesoamerican: { enabled: true },
      feng_shui: { enabled: true },
      numerology: { enabled: true },
      hebrew: { enabled: true },
    }),
  );
  // The wave 3 pictures: the Ashtakavarga needs its block, the KP table its system.
  await c.ok(
    c.patch('/api/settings/charts', {
      vedic: { enabled: true, ashtakavarga: true },
      kp: { enabled: true },
    }),
  );
  // The wave 4 picture: the Human Design centres need their system on.
  await c.ok(c.patch('/api/settings/charts', { human_design: { enabled: true } }));
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});
const DEFAULT_LIMITS = { ...exportLimits };
beforeEach(async () => {
  setEphemerisBackend(swiss);
  await setProfile('none');
});
afterEach(() => Object.assign(exportLimits, DEFAULT_LIMITS));

const KL = { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 };
const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: KL,
};
const NAME = 'Alexa Quill';
const ALIASES = ['Lexi Quill', 'Zeta'];
let seq = 0;
const nextPseudonym = () => {
  seq += 1;
  return `Orchid ${seq}`;
};
const AS_OF = '2026-06-15';
type Kind = BuiltinKind;
/** Every picture of the registry (`chartviz/kinds.ts`): a new row is exercised here at once. */
const KINDS: readonly Kind[] = BUILTIN_KINDS;

const person = (over: Record<string, unknown> = {}) =>
  c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name: NAME,
      aliases: ALIASES,
      pseudonym: nextPseudonym(),
      gender: 'female',
      birth: BORN,
      ...over,
    }),
    201,
  );
/**
 * The entity each picture is drawn for in a loop over every kind: a person, as before, except for the Flying Stars plate, which is drawn
 * from a property with a facing (the same birth, name and settings otherwise).
 */
const subjects = async (over: Record<string, unknown> = {}) => {
  const who = await person(over);
  const house = await person({
    type: 'property',
    property: { facing_degrees: 165, period: 9 },
    ...over,
  });
  return (kind: Kind) => (kind === 'fengshui-plate' || kind === 'fengshui-facing' ? house : who);
};
type Over = Record<string, unknown>;
const exportBody = (chart: Kind, over: Over = {}) => ({
  chart,
  format: 'svg',
  theme: 'light',
  header: 'minimal',
  as_of: AS_OF,
  language: 'en',
  options: {},
  // The tests that read the words of a picture ask for live text; outlined text and PNG have their own tests below.
  text_mode: 'live',
  ...over,
});
const send = (id: string, chart: Kind, over: Over = {}) =>
  c.post(`/api/entities/${id}/charts/export`, exportBody(chart, over));
const records = async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));
const audits = async () =>
  await s.ctx.db.rows(
    s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_export')),
  );

async function setProfile(
  file: 'none' | 'pseudonymize' | 'strip',
  options: {
    keep_birth_data?: boolean;
    keep_locations?: boolean;
    coarsen_dates?: 'month' | null;
  } = {},
) {
  const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      redaction_defaults: { clipboard: 'none', file },
      redaction_options: {
        ...cur.redaction_options,
        keep_birth_data: false,
        keep_locations: false,
        coarsen_dates: null,
        ...options,
      },
    }),
  );
}

async function problem(res: Response, status: number, code: string, finding?: string) {
  const body = (await res.json()) as { code: string; errors?: { code: string }[] };
  expect(res.status).toBe(status);
  expect(body.code).toBe(code);
  if (finding) expect(body.errors?.map((e) => e.code)).toContain(finding);
}

/** The text a person would read in the file: every <text>, the <title> and the <desc>. */
const texts = (svg: string) =>
  [...svg.matchAll(/<(?:text|title|desc)\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);

// The closed vocabulary of ADR-0064, checked on real output of the route.
const FORBIDDEN: [string, RegExp][] = [
  ['script', /<script/i],
  ['event handler', /\bon[a-z]+\s*=/i],
  ['href', /href/i],
  ['javascript:', /javascript:/i],
  ['foreignObject', /<foreignObject/i],
  ['image', /<image/i],
  ['@import', /@import/i],
  ['url()', /url\(/i],
  ['data-*', /\sdata-/i],
  ['var()', /var\(/i],
  ['light-dark()', /light-dark\(/i],
  ['style', /<style|\sstyle\s*=/i],
  ['comment', /<!--/],
  ['metadata', /<metadata/i],
  ['use/defs', /<use|<defs/i],
  ['doctype/xml', /<!DOCTYPE|<!ENTITY|<\?xml/i],
];
function expectClosed(svg: string, where = '') {
  for (const [name, re] of FORBIDDEN) expect(re.test(svg), `${name} ${where}`).toBe(false);
  for (const m of svg.matchAll(/<\/?([A-Za-z][A-Za-z0-9]*)/g))
    expect(['svg', 'title', 'desc', 'g', 'path', 'line', 'circle', 'rect', 'text']).toContain(m[1]);
  expect(svg.match(/<svg/g)).toHaveLength(1);
  expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
  for (const c of svg.matchAll(/(?:fill|stroke)="([^"]*)"/g))
    expect(c[1]).toMatch(/^(none|#[0-9a-f]{6})$/);
}
/** What a file may never say, for any person: the name, an alias, a birth coordinate. */
function expectNoPerson(svg: string, where = '') {
  const lower = svg.toLowerCase();
  for (const secret of [NAME, ...NAME.split(' '), ...ALIASES])
    expect(lower.includes(secret.toLowerCase()), `${secret} ${where}`).toBe(false);
  // A coordinate is written as text, never as geometry: the digits of a glyph's outline can read like one ("101.69" is a point of a
  // letter in the outlined dasha picture), so the coordinates are looked for in what a person reads.
  const read = texts(svg).join('\n');
  for (const secret of ['3.139', '101.6869', '101.69'])
    expect(read.includes(secret), `${secret} ${where}`).toBe(false);
}

/** The chunk types of a PNG file, in order. */
function chunkTypes(png: Buffer): string[] {
  const out: string[] = [];
  for (let i = 8; i < png.length; i += 12 + png.readUInt32BE(i))
    out.push(png.toString('latin1', i + 4, i + 8));
  return out;
}

/** A PNG that is a PNG of the right size with nothing hidden in it: no EXIF, XMP, ICC profile, text or time chunk. */
async function expectPrivatePng(bytes: Buffer, longSide: number, where = '') {
  expect(bytes.subarray(0, 8).toString('hex'), where).toBe('89504e470d0a1a0a');
  const meta = await sharp(bytes).metadata();
  expect(meta.format, where).toBe('png');
  expect(Math.max(meta.width ?? 0, meta.height ?? 0), where).toBe(longSide);
  for (const hidden of [
    meta.exif,
    meta.xmp,
    meta.icc,
    meta.iptc,
    meta.comments,
    meta.tifftagPhotoshop,
  ])
    expect(hidden, where).toBeUndefined();
  const types = chunkTypes(bytes);
  expect(types[0], where).toBe('IHDR');
  expect(types.at(-1), where).toBe('IEND');
  for (const t of types)
    expect(['IHDR', 'IDAT', 'IEND', 'sRGB', 'gAMA', 'cHRM', 'pHYs'], `${where} ${t}`).toContain(t);
}

describe('what a download is', () => {
  it('answers an attachment with the closed headers, a plain file name and a closed picture', async () => {
    const e = await person();
    const res = await send(e.id, 'western');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml; charset=utf-8');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toBe(
      "default-src 'none'; frame-ancestors 'none'; sandbox",
    );
    expect(res.headers.get('cache-control')).toBe('no-store');
    const disposition = res.headers.get('content-disposition') ?? '';
    expect(disposition).toMatch(
      /^attachment; filename="seshatlas-western-wheel-2026-06-15-[0-9a-f]{6}\.svg"$/,
    );
    for (const secret of ['alexa', 'quill', 'orchid', '2000', '0816', 'kuala'])
      expect(disposition.toLowerCase()).not.toContain(secret);
    const svg = await res.text();
    expectClosed(svg);
    expectNoPerson(svg);
    expect(svg).toContain('<title');
  });

  it('every kind names itself in the file name', async () => {
    const who = await subjects();
    const names: Record<Kind, string> = {
      western: 'western-wheel',
      ziwei: 'ziwei-chart',
      'bazi-pillars': 'bazi-pillars',
      'bazi-sky': 'bazi-sky',
      'vedic-north': 'vedic-north',
      'vedic-south': 'vedic-south',
      'mesoamerican-birth': 'mesoamerican-birth',
      'fengshui-mansions': 'fengshui-mansions',
      'fengshui-plate': 'fengshui-plate',
      'vedic-dasha': 'vedic-dasha',
      'numerology-pinnacles': 'numerology-pinnacles',
      'vedic-nakshatra': 'vedic-nakshatra',
      'hebrew-year': 'hebrew-year',
      'vedic-ashtakavarga': 'vedic-ashtakavarga',
      'western-counts': 'western-counts',
      'kp-sublords': 'kp-sublords',
      'fengshui-facing': 'fengshui-facing',
      'mesoamerican-cycles': 'mesoamerican-cycles',
      'human-design-centres': 'human-design-centres',
    };
    for (const kind of KINDS) {
      const res = await send(who(kind).id, kind);
      expect(res.status, kind).toBe(200);
      expect(res.headers.get('content-disposition')).toContain(
        `seshatlas-${names[kind]}-${AS_OF}-`,
      );
      expectClosed(await res.text(), kind);
    }
  });

  it('the same inputs give the same bytes (no timestamp, no randomness), in every theme', async () => {
    const e = await person();
    for (const theme of ['light', 'dark', 'print']) {
      const a = await (await send(e.id, 'western', { theme, preview: true })).text();
      const b = await (await send(e.id, 'western', { theme, preview: true })).text();
      expect(a).toBe(b);
    }
  });
});

describe('preview is the same bytes and no record', () => {
  it('equals the download for every kind and header, and writes nothing', async () => {
    const who = await subjects();
    for (const kind of KINDS)
      for (const header of ['minimal', 'label', 'full']) {
        const r0 = (await records()).length;
        const a0 = (await audits()).length;
        const preview = await (await send(who(kind).id, kind, { header, preview: true })).text();
        expect(await records()).toHaveLength(r0);
        expect(await audits()).toHaveLength(a0);
        const download = await send(who(kind).id, kind, { header });
        expect(download.status).toBe(200);
        expect(await download.text(), `${kind} ${header}`).toBe(preview);
        expect(await records()).toHaveLength(r0 + 1);
        expect(await audits()).toHaveLength(a0 + 1);
      }
  });

  it('goes through the same gates', async () => {
    await setProfile('strip', { keep_birth_data: true });
    const e = await person();
    const r0 = (await records()).length;
    await problem(
      await send(e.id, 'ziwei', { preview: true }),
      409,
      'CONSENT_REQUIRED',
      'CHARTS_WITHHELD',
    );
    await setProfile('pseudonymize', { keep_birth_data: true });
    await problem(
      await send(e.id, 'western', { header: 'full', preview: true }),
      409,
      'CONSENT_REQUIRED',
      'HEADER_WITHHELD',
    );
    expect(await records()).toHaveLength(r0);
  });
});

describe('the record', () => {
  it('holds ids, a hash, a size and the choices, never the picture, a name, a place or birth data', async () => {
    const e = await person({ name: 'Zelda Ramsbottom', aliases: ['Zed Ram'] });
    const res = await send(e.id, 'bazi-pillars', {
      header: 'full',
      theme: 'print',
      language: 'zh-TW',
    });
    const svg = await res.text();
    const mine = (await records()).filter((r) => r.entity_ids.includes(e.id));
    expect(mine).toHaveLength(1);
    const [rec] = mine;
    if (!rec) throw new Error('no record');
    expect(rec).toMatchObject({
      reading_id: null,
      destination: 'file',
      redaction_profile: 'none',
      variant: 'minimal',
      bytes: Buffer.byteLength(svg, 'utf8'),
      bundle_hash: `sha256:${createHash('sha256').update(svg).digest('hex')}`,
    });
    const ref: ChartRef | null = rec.chart_ref;
    expect(ref).toEqual({
      kind: 'entity_chart',
      providers: ['bazi'],
      as_of: AS_OF,
      language: 'zh-TW',
      format: 'svg',
      view: 'bazi-pillars',
      style: 'chart-style-default@1.0.0',
      text_mode: 'live',
      theme: 'print',
      header: 'full',
    });
    expect(rec.bytes).toBeGreaterThan(1000);
    const events = (await audits()).filter((a) => a.target_id === e.id);
    expect(events).toHaveLength(1);
    expect(events[0]?.details).toMatchObject({
      export_record_id: rec.id,
      view: 'bazi-pillars',
      bundle_hash: rec.bundle_hash,
      bytes: rec.bytes,
    });
    const rows = JSON.stringify([mine, events]);
    for (const secret of [
      'Zelda',
      'Ramsbottom',
      'Zed Ram',
      '2000-08-16',
      '04:00',
      'Kuala',
      '101.6',
      '<svg',
      '<text',
      '<path',
      svg.slice(100, 140),
    ])
      expect(rows, secret).not.toContain(secret);
    // The record is a valid ExportRecord (the mirror and the entity page parse it with this schema).
    const { user_id: _u, ...view } = rec;
    expect(ExportRecord.safeParse(view).success).toBe(true);
  });

  it('shows on the entity page under "What has left the system", with the new fields', async () => {
    const e = await person({ name: 'Page Shown' });
    expect((await send(e.id, 'ziwei', { header: 'label' })).status).toBe(200);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    const file = page.left_system.exports.find((x) => x.destination === 'file');
    expect(file?.chart_ref).toMatchObject({ view: 'ziwei', format: 'svg', header: 'label' });
  });

  it('lists a record that names a diagram pack kind (written by a later build): the page parses it and does not fail (ADR-0132)', async () => {
    const e = await person({ name: 'Pack Record' });
    expect((await send(e.id, 'western')).status).toBe(200);
    const mine = (await records()).find((r) => r.entity_ids.includes(e.id));
    if (!mine) throw new Error('no record');
    const chart_ref: ChartRef = {
      kind: 'entity_chart',
      providers: ['vedic'],
      as_of: AS_OF,
      language: 'en',
      format: 'svg',
      view: 'pack:kwongtn/demo/ring',
      pack: { id: 'kwongtn/demo', version: '1.0.0-rc.1', hash: `sha256:${'a'.repeat(64)}` },
      theme: 'light',
      header: 'minimal',
    };
    const id = newId();
    await s.ctx.db.exec(
      s.ctx.db
        .insert(exportRecords)
        .values({ ...mine, id, chart_ref, created_at: '2026-11-29T10:00:00+08:00' }),
    );
    // The page answer passes the response schema (a stored `view` the enum did not know would be a 500 here).
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.left_system.exports.find((x) => x.id === id)?.chart_ref).toEqual(chart_ref);
    expect(page.left_system.exports.map((x) => x.chart_ref?.view)).toContain('western');
  });

  it('a failing record write returns nothing and leaves nothing (record and audit are one transaction)', async () => {
    const e = await person({ name: 'Fail Closed' });
    const db = sqliteClient(s.ctx.db);
    for (const [table, when] of [
      ['export_records', ''],
      ['audit_events', "WHEN NEW.action = 'entity.chart_export'"],
    ] as const) {
      const r0 = (await records()).length;
      const a0 = (await audits()).length;
      db.exec(
        `CREATE TRIGGER boom BEFORE INSERT ON ${table} ${when} BEGIN SELECT RAISE(ABORT, 'boom'); END`,
      );
      try {
        const res = await send(e.id, 'western');
        expect(res.status, table).toBe(500);
        expect(res.headers.get('content-type')).toContain('application/problem+json');
        expect(await res.text()).not.toContain('<svg');
      } finally {
        db.exec('DROP TRIGGER boom');
      }
      expect(await records(), table).toHaveLength(r0);
      expect(await audits(), table).toHaveLength(a0);
    }
    // And a preview never needed the record.
    expect((await send(e.id, 'western', { preview: true })).status).toBe(200);
  });
});

describe('the gates, in order', () => {
  const expectWrote = async (id: string, kind: Kind, over: Over, want: number) => {
    const r0 = (await records()).length;
    const a0 = (await audits()).length;
    const res = await send(id, kind, over);
    expect(res.status).toBe(want);
    if (want !== 200) {
      expect(await records()).toHaveLength(r0);
      expect(await audits()).toHaveLength(a0);
    }
    return res;
  };

  it('another user, a trashed entity and an unknown id are 404, and write nothing', async () => {
    const mine = await person({ name: 'Not Yours' });
    const gone = await person({ name: 'In The Bin' });
    await c.ok(c.delete(`/api/entities/${gone.id}`));
    await problem(await expectWrote(gone.id, 'western', {}, 404), 404, 'NOT_FOUND');
    const owner = (
      await s.ctx.db.row(s.ctx.db.select().from(entities).where(eq(entities.id, mine.id)))
    )?.user_id;
    await s.ctx.db.exec(
      s.ctx.db
        .insert(users)
        .values({ id: 'eve-user-0000', passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await s.ctx.db.exec(
      s.ctx.db.update(entities).set({ user_id: 'eve-user-0000' }).where(eq(entities.id, mine.id)),
    );
    await problem(await expectWrote(mine.id, 'western', {}, 404), 404, 'NOT_FOUND');
    await s.ctx.db.exec(
      s.ctx.db
        .update(entities)
        .set({ user_id: owner ?? '' })
        .where(eq(entities.id, mine.id)),
    );
    const nobody = '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e';
    await problem(await send(nobody, 'western'), 404, 'NOT_FOUND');
  });

  it('a client without consent is 409 and writes nothing; with consent the profile floor applies', async () => {
    const client = await person({ name: 'Gate Client', is_client: true });
    await problem(
      await expectWrote(client.id, 'western', {}, 409),
      409,
      'CONSENT_REQUIRED',
      'CONSENT_REQUIRED',
    );
    await c.ok(c.post(`/api/entities/${client.id}/consent`, { llm_export: true }), 201);
    // A client's floor is pseudonymize (SPEC section 13): the chart gate then wants keep_birth_data.
    await problem(
      await expectWrote(client.id, 'ziwei', {}, 409),
      409,
      'CONSENT_REQUIRED',
      'CHARTS_WITHHELD',
    );
    await setProfile('none', { keep_birth_data: true });
    const ok = await expectWrote(client.id, 'western', {}, 200);
    // pseudonymize and no keep_locations: the planets only, with the note, and no houses.
    const svg = await ok.text();
    expect(svg).not.toContain('id="houses"');
    expect(svg).toContain('The birth place is not part of this picture.');
    expect((await expectWrote(client.id, 'western', { header: 'full' }, 409)).status).toBe(409);
  });

  it('answers a format it does not know, and the PNG options in the wrong place, with a validation error', async () => {
    const e = await person();
    await problem(
      await expectWrote(e.id, 'western', { format: 'pdf' }, 422),
      422,
      'VALIDATION_FAILED',
    );
    await problem(
      await expectWrote(e.id, 'western', { png_size: 2400 }, 422),
      422,
      'VALIDATION_FAILED',
      'PNG_OPTION_NOT_FOR_SVG',
    );
    await problem(
      await expectWrote(e.id, 'western', { background: 'transparent' }, 422),
      422,
      'VALIDATION_FAILED',
      'PNG_OPTION_NOT_FOR_SVG',
    );
    await problem(
      await expectWrote(e.id, 'western', { format: 'png' }, 422),
      422,
      'VALIDATION_FAILED',
      'TEXT_MODE_NOT_FOR_PNG',
    );
    for (const bad of [
      { png_size: 3000 },
      { png_size: '2400' },
      { background: 'white' },
      { text_mode: 'bitmap' },
    ])
      await problem(
        await expectWrote(e.id, 'western', { format: 'png', text_mode: undefined, ...bad }, 422),
        422,
        'VALIDATION_FAILED',
      );
  });

  it('needs the CSRF token and a body that is exactly the contract', async () => {
    const e = await person();
    await problem(
      await c.post(`/api/entities/${e.id}/charts/export`, exportBody('western'), { noCsrf: true }),
      403,
      'CSRF_FAILED',
    );
    const bad: Over[] = [
      { strings: { title: 'Mine' } }, // a client never sends words for the file
      { label: 'Alexa' },
      { style: 'x' },
      { options: { strings: {} } },
      { options: { layers: { houses: 'yes' } } },
      { options: { layers: { sparkle: true } } },
      { options: { period: 'natal' } }, // a 紫微 option for the Western wheel
      { options: { order: 'rtl' } },
      { theme: 'sepia' },
      { header: 'everything' },
      { chart: 'vedic' }, // the provider id is not a picture kind: the two kinds are `vedic-north` and `vedic-south`
      { language: 'fr' },
      { as_of: '1800-01-01' },
    ];
    for (const over of bad) {
      const res = await send(e.id, 'western', over);
      expect(res.status, JSON.stringify(over)).toBe(422);
    }
    // A diagram pack's kind passes the schema since CP-3 (ADR-0134, flipped from ADR-0132's "built-in kinds only"); one that is not installed
    // is the typed refusal with its reason, and is never answered with another picture.
    const noPack = await send(e.id, 'western', { chart: 'pack:kwongtn/demo/ring' });
    expect(noPack.status).toBe(422);
    expect(await noPack.json()).toMatchObject({
      code: 'DIAGRAM_PACK_UNKNOWN',
      detail: 'not_installed',
      errors: [{ code: 'DIAGRAM_PACK_UNKNOWN', detail: 'not_installed', pointer: '/body/chart' }],
    });
    const noFormat = { ...exportBody('western') } as Over;
    delete noFormat.format;
    expect((await c.post(`/api/entities/${e.id}/charts/export`, noFormat)).status).toBe(422);
    const flying = await send(e.id, 'ziwei', { options: { fly_from: 12 } });
    expect(flying.status).toBe(422);
    const code = (await send(e.id, 'bazi-sky', { options: { order: 'rtl' } }).then((r) =>
      r.json(),
    )) as {
      errors: { code: string; pointer?: string }[];
    };
    expect(code.errors[0]).toMatchObject({ code: 'CHART_OPTION_NOT_FOR_CHART' });
  });

  it('a chart that cannot be calculated is a 422 and writes nothing', async () => {
    const e = await person({ name: 'No Gender', gender: undefined });
    await problem(
      await expectWrote(e.id, 'ziwei', {}, 422),
      422,
      'VALIDATION_FAILED',
      'CHART_NOT_COMPUTABLE',
    );
    const noBirth = await person({ name: 'No Birth', birth: undefined });
    await problem(
      await expectWrote(noBirth.id, 'western', {}, 422),
      422,
      'VALIDATION_FAILED',
      'CHART_NOT_COMPUTABLE',
    );
  });
});

describe('limits refuse with a plain finding that says which', () => {
  it('too many parts, too many bytes, too slow, and one at a time', async () => {
    const e = await person({ name: 'Limits' });
    const r0 = (await records()).length;
    exportLimits.max_nodes = 20;
    await problem(await send(e.id, 'western'), 422, 'VALIDATION_FAILED', 'EXPORT_TOO_MANY_NODES');
    exportLimits.max_nodes = DEFAULT_LIMITS.max_nodes;
    exportLimits.max_bytes = 2000;
    await problem(await send(e.id, 'ziwei'), 422, 'VALIDATION_FAILED', 'EXPORT_TOO_LARGE');
    exportLimits.max_bytes = DEFAULT_LIMITS.max_bytes;
    exportLimits.budget_ms = -1;
    await problem(await send(e.id, 'western'), 503, 'SERVICE_UNAVAILABLE', 'EXPORT_TIMEOUT');
    exportLimits.budget_ms = DEFAULT_LIMITS.budget_ms;
    exportLimits.busy = true;
    const busy = await send(e.id, 'western');
    await problem(busy, 429, 'RATE_LIMITED', 'EXPORT_BUSY');
    expect(busy.headers.get('retry-after')).toBe('1');
    exportLimits.busy = false;
    expect(await records()).toHaveLength(r0);
    // The slot is free again after every outcome, a refusal included.
    expect((await send(e.id, 'western')).status).toBe(200);
    expect(exportLimits.busy).toBe(false);
  });

  it('the real node limit of the core is the same number', () => {
    expect(DEFAULT_LIMITS.max_nodes).toBe(5000);
    expect(DEFAULT_LIMITS.max_bytes).toBe(2 * 1024 * 1024);
    expect(DEFAULT_LIMITS.budget_ms).toBe(10_000);
  });
});

describe('locales', () => {
  const TITLE: Record<string, Record<Kind, string>> = {
    en: {
      western: 'Natal chart wheel',
      ziwei: 'Zi Wei Dou Shu chart',
      'bazi-pillars': 'Four Pillars (BaZi) chart',
      'bazi-sky': 'Sky at birth (BaZi ring)',
      'vedic-north': 'Vedic chart, North Indian layout',
      'vedic-south': 'Vedic chart, South Indian layout',
      'mesoamerican-birth': 'Mesoamerican birth day',
      'fengshui-mansions': 'Feng Shui, Eight Mansions by direction',
      'fengshui-plate': 'Feng Shui, Flying Stars plate',
      'vedic-dasha': 'Vedic dasha periods',
      'numerology-pinnacles': 'Numerology pinnacles and challenges',
      'vedic-nakshatra': 'Vedic nakshatra ring',
      'hebrew-year': 'Hebrew year and Omer count',
      'vedic-ashtakavarga': 'Vedic Ashtakavarga points',
      'western-counts': 'Elements and modalities of the natal bodies',
      'kp-sublords': 'KP sub lord table',
      'fengshui-facing': 'Feng Shui, twenty-four mountains and the facing',
      'mesoamerican-cycles': 'Mesoamerican calendar cycles',
      'human-design-centres': 'Human Design centres and channels',
    },
    'zh-CN': {
      western: '本命星盘图',
      ziwei: '紫微斗数命盘',
      'bazi-pillars': '八字命盘',
      'bazi-sky': '出生时的天象（八字天体图）',
      'vedic-north': '吠陀命盘，北印度式',
      'vedic-south': '吠陀命盘，南印度式',
      'mesoamerican-birth': '中美洲历法出生日',
      'fengshui-mansions': '风水八宅方位图',
      'fengshui-plate': '风水飞星盘',
      'vedic-dasha': '吠陀 Dasha 周期',
      'numerology-pinnacles': '数字命理：巅峰数与挑战数',
      'vedic-nakshatra': '吠陀 Nakshatra 环',
      'hebrew-year': '希伯来历年与俄梅珥计数',
      'vedic-ashtakavarga': '吠陀 Ashtakavarga 点数',
      'western-counts': '本命天体的元素与模式',
      'kp-sublords': 'KP 细分守护星表',
      'fengshui-facing': '风水二十四山与坐向',
      'mesoamerican-cycles': '中美洲历法周期',
      'human-design-centres': '人类图：中心与通道',
    },
    'zh-TW': {
      western: '本命星盤圖',
      ziwei: '紫微斗數命盤',
      'bazi-pillars': '八字命盤',
      'bazi-sky': '出生時的天象（八字天體圖）',
      'vedic-north': '吠陀命盤，北印度式',
      'vedic-south': '吠陀命盤，南印度式',
      'mesoamerican-birth': '中美洲曆法出生日',
      'fengshui-mansions': '風水八宅方位圖',
      'fengshui-plate': '風水飛星盤',
      'vedic-dasha': '吠陀 Dasha 周期',
      'numerology-pinnacles': '數字命理：巔峰數與挑戰數',
      'vedic-nakshatra': '吠陀 Nakshatra 環',
      'hebrew-year': '希伯來曆年與俄梅珥計數',
      'vedic-ashtakavarga': '吠陀 Ashtakavarga 點數',
      'western-counts': '本命天體的元素與模式',
      'kp-sublords': 'KP 細分守護星表',
      'fengshui-facing': '風水二十四山與坐向',
      'mesoamerican-cycles': '中美洲曆法周期',
      'human-design-centres': '人類圖：中心與通道',
    },
  };
  it('each locale makes a valid file in its own words, and the record says which', async () => {
    const who = await subjects({ name: 'Locale Test' });
    for (const language of ['en', 'zh-CN', 'zh-TW'])
      for (const kind of KINDS) {
        const res = await send(who(kind).id, kind, { language });
        expect(res.status, `${language} ${kind}`).toBe(200);
        const svg = await res.text();
        expectClosed(svg, `${language} ${kind}`);
        expect(texts(svg).join('\n'), `${language} ${kind}`).toContain(
          TITLE[language]?.[kind] ?? 'missing',
        );
      }
    const langs = (await records())
      .filter((r) => r.entity_ids.includes(who('western').id))
      .map((r) => r.chart_ref?.language);
    expect(new Set(langs)).toEqual(new Set(['en', 'zh-CN', 'zh-TW']));
  });

  it('without a language the chart language setting decides (ADR-0058), else the interface language', async () => {
    const e = await person({ name: 'Default Language' });
    const lang = async () => {
      const res = await c.post(`/api/entities/${e.id}/charts/export`, {
        ...exportBody('western'),
        language: undefined,
      });
      expect(res.status).toBe(200);
      return (await records()).filter((r) => r.entity_ids.includes(e.id)).at(-1)?.chart_ref
        ?.language;
    };
    await c.ok(c.patch('/api/settings/charts', { language: 'zh-TW' }));
    expect(await lang()).toBe('zh-TW');
    await c.ok(c.patch('/api/settings/charts', { language: 'auto' }));
    expect(await lang()).toBe('en');
    await c.ok(c.patch('/api/settings/charts', { language: null }));
  });
});

describe('no true solar time shift on the face', () => {
  it('紫微 and 八字 print that it is used and never the minutes', async () => {
    await c.ok(
      c.patch('/api/settings/charts', {
        ziwei: { true_solar_time: true },
        bazi: { bazi_true_solar_time: true },
      }),
    );
    try {
      const e = await person({ name: 'Solar Shift' });
      const charts = await c.ok<{
        charts: {
          provider_id: string;
          payload: { birth?: { true_solar_shift_seconds?: number | null } } | null;
        }[];
      }>(c.get(`/api/entities/${e.id}/charts?as_of=${AS_OF}`));
      const shifts = charts.charts
        .filter((x) => x.provider_id === 'ziwei')
        .map((x) => x.payload?.birth?.true_solar_shift_seconds);
      const shift = shifts[0];
      expect(typeof shift, 'the shift exists, so there is something to leak').toBe('number');
      const seconds = Math.abs(shift as number);
      const minutes = (seconds / 60).toFixed(0);
      for (const kind of ['ziwei', 'bazi-pillars'] as const)
        for (const language of ['en', 'zh-CN'])
          for (const header of ['minimal', 'full']) {
            const svg = await (await send(e.id, kind, { language, header })).text();
            const all = texts(svg).join('\n');
            expect(all, `${kind} ${language} ${header}`).not.toMatch(
              /minutes?\b|\bmin\b|seconds?\b|分钟|分鐘|秒/i,
            );
            expect(all).not.toContain(String(seconds));
            expect(all).not.toMatch(new RegExp(`[-+−]\\s?${minutes}\\b`));
          }
      const en = texts(await (await send(e.id, 'bazi-pillars')).text()).join('\n');
      expect(en).toContain('True solar time is used.');
    } finally {
      await c.ok(
        c.patch('/api/settings/charts', {
          ziwei: { true_solar_time: null },
          bazi: { bazi_true_solar_time: null },
        }),
      );
    }
  });
});

describe('outlined text', () => {
  const outlined = (id: string, kind: Kind, over: Over = {}) =>
    send(id, kind, { text_mode: undefined, ...over });

  it('is the default: path data, no <text>, no font stack, and the record says outlined', async () => {
    const e = await person({ name: 'Outlined Default' });
    const res = await outlined(e.id, 'bazi-pillars', { language: 'zh-CN', header: 'label' });
    expect(res.status).toBe(200);
    const svg = await res.text();
    expectClosed(svg);
    expect(svg).not.toContain('<text');
    expect(svg).not.toContain('font-family');
    expect(svg.match(/<path /g)?.length).toBeGreaterThan(100);
    expect(texts(svg).join('\n')).toContain('八字命盘'); // the title and description stay real text, for screen readers
    expect((await records()).at(-1)?.chart_ref?.text_mode).toBe('outlined');
    const live = await (
      await send(e.id, 'bazi-pillars', { language: 'zh-CN', header: 'label' })
    ).text();
    expect(live).toContain('<text');
    expect(live).toContain('font-family');
    expect((await records()).at(-1)?.chart_ref?.text_mode).toBe('live');
  });

  it('draws every kind in every language with no font set missing, deterministically, and preview is the same bytes', async () => {
    const who = await subjects({ name: 'Outlined All' });
    for (const language of ['en', 'zh-CN', 'zh-TW'])
      for (const kind of KINDS) {
        const e = who(kind);
        const where = `${language} ${kind}`;
        const res = await outlined(e.id, kind, { language, header: 'full' });
        expect(res.status, where).toBe(200);
        const svg = await res.text();
        expectClosed(svg, where);
        expect(svg, where).not.toContain('<text');
        const again = await (
          await outlined(e.id, kind, { language, header: 'full', preview: true })
        ).text();
        expect(again.replace(/^/, ''), where).toBe(
          await (await outlined(e.id, kind, { language, header: 'full', preview: true })).text(),
        );
        const first = await (await outlined(e.id, kind, { language, header: 'full' })).text();
        expect(first, where).toBe(svg);
      }
  });

  it('refuses a label or a birth place it cannot draw, with the way out, and writes nothing; live text takes it', async () => {
    const e = await person({
      name: 'Rare Letters',
      pseudonym: 'Ωmega 龘',
      birth: { ...BORN, location: { ...KL, name: '龘龘' } },
    });
    for (const header of ['label', 'full'] as const) {
      const r0 = (await records()).length;
      const res = await outlined(e.id, 'bazi-pillars', { header });
      await problem(res, 422, 'VALIDATION_FAILED', 'OUTLINE_MISSING_GLYPH');
      expect(await records()).toHaveLength(r0);
      // A PNG is always outlined: the same refusal.
      await problem(
        await send(e.id, 'bazi-pillars', { header, format: 'png', text_mode: undefined }),
        422,
        'VALIDATION_FAILED',
        'OUTLINE_MISSING_GLYPH',
      );
      expect(await records()).toHaveLength(r0);
      // Live text carries it (escaped); the minimal header never needed it.
      const live = await send(e.id, 'bazi-pillars', { header, text_mode: 'live' });
      expect(live.status).toBe(200);
      expectClosed(await live.text());
    }
    expect((await outlined(e.id, 'bazi-pillars', { header: 'minimal' })).status).toBe(200);
  });
});

describe('png', () => {
  const png = (id: string, kind: Kind, over: Over = {}) =>
    send(id, kind, { format: 'png', text_mode: undefined, ...over });
  const bytesOf = async (res: Response) => Buffer.from(await res.arrayBuffer());

  it('answers an attachment: image/png, a .png name with no person in it, the closed headers; 2400 px by default', async () => {
    const e = await person({ name: 'Png Basic' });
    const res = await png(e.id, 'ziwei', { header: 'label', language: 'zh-CN' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('content-disposition')).toMatch(
      /^attachment; filename="seshatlas-ziwei-chart-2026-06-15-[0-9a-f]{6}\.png"$/,
    );
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('no-store');
    await expectPrivatePng(await bytesOf(res), 2400);
  });

  it('has exactly the size asked for on the long side, for every chart', async () => {
    const who = await subjects({ name: 'Png Sizes' });
    for (const size of [1200, 4096])
      for (const kind of KINDS) {
        const bytes = await bytesOf(
          await png(who(kind).id, kind, { png_size: size, preview: true }),
        );
        await expectPrivatePng(bytes, size, `${kind} ${size}`);
      }
  });

  it('paper keeps the theme colour and transparent leaves it out', async () => {
    const e = await person({ name: 'Png Background' });
    const corner = async (over: Over) => {
      const { data, info } = await sharp(
        await bytesOf(await png(e.id, 'bazi-pillars', { png_size: 1200, preview: true, ...over })),
      )
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const at = (4 * info.width + 4) * 4; // a few pixels in: the very corner can be a little transparent
      return [...data.subarray(at, at + 4)];
    };
    expect((await corner({}))[3]).toBe(255);
    expect((await corner({ background: 'transparent' }))[3]).toBe(0);
    const light = await corner({ theme: 'light', background: 'paper' });
    const dark = await corner({ theme: 'dark', background: 'paper' });
    expect(light).not.toEqual(dark);
  });

  it('is the same bytes twice, preview is the same bytes and writes nothing; the download writes a record without the picture', async () => {
    const e = await person({ name: 'Png Record' });
    const r0 = (await records()).length;
    const a = await bytesOf(await png(e.id, 'western', { preview: true }));
    const b = await bytesOf(await png(e.id, 'western', { preview: true }));
    expect(a.equals(b)).toBe(true);
    expect(await records()).toHaveLength(r0);
    const res = await png(e.id, 'western');
    expect(res.headers.get('content-disposition')).not.toContain('preview');
    const bytes = await bytesOf(res);
    expect(bytes.equals(a)).toBe(true);
    const row = (await records()).at(-1);
    expect(await records()).toHaveLength(r0 + 1);
    expect(row?.chart_ref).toMatchObject({ format: 'png', text_mode: 'outlined', view: 'western' });
    expect(row?.bytes).toBe(bytes.byteLength);
    expect(row?.bundle_hash).toBe(`sha256:${createHash('sha256').update(bytes).digest('hex')}`);
    expect(ExportRecord.safeParse(row).success).toBe(true);
    expect((await audits()).at(-1)?.details).toMatchObject({
      format: 'png',
      text_mode: 'outlined',
      bytes: bytes.byteLength,
    });
    expect(JSON.stringify([row, (await audits()).at(-1)])).not.toContain('IHDR');
  });

  it('puts ink where the words are (the glyph check that also runs in the Docker image), in every language', async () => {
    const e = await person({ name: 'Png Ink' });
    for (const [kind, language] of [
      ['bazi-pillars', 'zh-CN'],
      ['bazi-pillars', 'zh-TW'],
      ['ziwei', 'zh-CN'],
      ['ziwei', 'zh-TW'],
      ['western', 'en'],
      ['bazi-sky', 'en'],
    ] as const) {
      const live = await (
        await send(e.id, kind, { language, header: 'label', preview: true })
      ).text();
      const bytes = await bytesOf(
        await png(e.id, kind, { language, header: 'label', preview: true }),
      );
      const boxes = textBoxes(live);
      const shares = await inkShares(bytes, viewSize(live), boxes);
      const inked = shares.filter((x) => x >= 0.04).length;
      const where = `${kind} ${language}: ${boxes.length} words, ${inked} inked`;
      expect(boxes.length, where).toBeGreaterThan(20);
      expect(inked / boxes.length, where).toBeGreaterThan(0.95);
      if (kind === 'ziwei' && language === 'zh-CN') {
        // The check has teeth: a blank sheet of the same size has no ink in any box.
        const m = await sharp(bytes).metadata();
        const blank = await sharp({
          create: {
            width: m.width ?? 1,
            height: m.height ?? 1,
            channels: 4,
            background: '#f4ede0',
          },
        })
          .png()
          .toBuffer();
        const none = (await inkShares(blank, viewSize(live), boxes)).filter((x) => x >= 0.04);
        expect(none).toHaveLength(0);
      }
    }
  });

  it('too slow, too large and one at a time, as the SVG: a plain finding, nothing written, the slot freed', async () => {
    const e = await person({ name: 'Png Limits' });
    const r0 = (await records()).length;
    exportLimits.max_png_bytes = 1000;
    await problem(
      await png(e.id, 'western', { png_size: 1200 }),
      422,
      'VALIDATION_FAILED',
      'EXPORT_TOO_LARGE',
    );
    exportLimits.max_png_bytes = DEFAULT_LIMITS.max_png_bytes;
    exportLimits.max_bytes = 2000;
    await problem(await png(e.id, 'ziwei'), 422, 'VALIDATION_FAILED', 'EXPORT_TOO_LARGE');
    exportLimits.max_bytes = DEFAULT_LIMITS.max_bytes;
    exportLimits.budget_ms = 1; // the SVG is made inside 1 ms or not; the raster cannot be
    const slow = await png(e.id, 'ziwei', { png_size: 4096 });
    expect([422, 503]).toContain(slow.status);
    exportLimits.budget_ms = DEFAULT_LIMITS.budget_ms;
    exportLimits.busy = true;
    await problem(await png(e.id, 'western'), 429, 'RATE_LIMITED', 'EXPORT_BUSY');
    exportLimits.busy = false;
    expect(await records()).toHaveLength(r0);
    // A raster that outlived the budget held the slot until it was done; then the slot is free.
    for (let i = 0; i < 100 && exportLimits.busy; i++) await new Promise((r) => setTimeout(r, 50));
    expect(exportLimits.busy).toBe(false);
    expect((await png(e.id, 'western', { png_size: 1200 })).status).toBe(200);
  });
});

describe('MCP stays text', () => {
  it('has no image tool, and get_entity_chart is still the Markdown tool', async () => {
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    const list = await rpc(s.app, token, 'tools/list');
    const names = (
      (list.message as { result?: { tools?: { name: string }[] } } | null)?.result?.tools ?? []
    ).map((t) => t.name);
    expect(names).toContain('get_entity_chart');
    expect(names.filter((n) => /svg|image|picture|png|export_chart/i.test(n))).toEqual([]);
  });
});

// The export-privacy matrix (plan M7, section 11): profile x keep_birth_data x keep_locations x chart x header. The expected
// answer is written out here from the rules, not read from the code under test: a typed refusal, or a file with none of what
// the gates withhold.
describe('the export-privacy matrix', () => {
  const PROFILES = ['none', 'pseudonymize', 'strip'] as const;
  const HEADERS = ['minimal', 'label', 'full'] as const;
  const BIRTH_TEXT = /2000-08-16|2000-8-16|2000年|04:00/;
  const allowed: string[] = [];
  const allowedOutlined: string[] = [];
  let pngs = 0;
  const MODES = [
    { name: 'live', over: { text_mode: 'live' } },
    { name: 'outlines', over: { text_mode: 'outlines' } },
    { name: 'png', over: { format: 'png', text_mode: undefined, png_size: 1200 } },
  ];

  for (const profile of PROFILES)
    for (const kbd of [false, true])
      for (const kl of [false, true])
        it(`${profile}, keep_birth_data ${kbd}, keep_locations ${kl}`, async () => {
          await setProfile(profile, { keep_birth_data: kbd, keep_locations: kl });
          const who = await subjects({ name: `Matrix ${profile} ${kbd} ${kl}` });
          const chartMayLeave = profile === 'none' || (profile === 'pseudonymize' && kbd);
          const placeMayLeave = profile === 'none' || kl;
          // The same cell three ways: live text, outlined text and PNG. The gates answer alike; a file that gets out is closed.
          for (const kind of KINDS)
            for (const header of HEADERS)
              for (const mode of MODES) {
                const where = `${profile} kbd=${kbd} kl=${kl} ${kind} ${header} ${mode.name}`;
                const r0 = (await records()).length;
                const e = who(kind);
                const res = await send(e.id, kind, { header, ...mode.over });
                if (!chartMayLeave) {
                  await problem(res, 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
                  expect(await records(), where).toHaveLength(r0);
                  continue;
                }
                if (header === 'full' && !placeMayLeave) {
                  await problem(res, 409, 'CONSENT_REQUIRED', 'HEADER_WITHHELD');
                  expect(await records(), where).toHaveLength(r0);
                  continue;
                }
                // The North Indian chart is drawn from the Ascendant, and every count of the Ashtakavarga from it: without the place they
                // are refused, never drawn (MM.5f, MM.D wave 3).
                if ((kind === 'vedic-north' || kind === 'vedic-ashtakavarga') && !placeMayLeave) {
                  await problem(res, 422, 'VALIDATION_FAILED', 'CHART_NEEDS_PLACE');
                  expect(await records(), where).toHaveLength(r0);
                  continue;
                }
                expect(res.status, where).toBe(200);
                expect(await records(), where).toHaveLength(r0 + 1);
                if (mode.name === 'png') {
                  const bytes = Buffer.from(await res.arrayBuffer());
                  await expectPrivatePng(bytes, 1200, where);
                  pngs += 1;
                  continue;
                }
                const svg = await res.text();
                (mode.name === 'live' ? allowed : allowedOutlined).push(svg);
                expectClosed(svg, where);
                expectNoPerson(svg, where);
                const all = texts(svg).join('\n');
                // The label is the pseudonym (never the name, even under `none`) and only when the header asks for it
                // (the title and the description carry it in every mode).
                expect(all.includes(e.pseudonym), `${where} label`).toBe(header !== 'minimal');
                // Birth date text and place text: only the full header writes them. (紫微 draws its own dates on its face.)
                if (kind !== 'ziwei')
                  expect(BIRTH_TEXT.test(all), `${where} birth text`).toBe(header === 'full');
                expect(all.includes('Kuala'), `${where} place text`).toBe(header === 'full');
                if (kind === 'western') {
                  const hasHouses = svg.includes('<g id="houses">');
                  expect(hasHouses, `${where} houses`).toBe(placeMayLeave);
                  expect(svg.includes('<g id="angles">'), `${where} angles`).toBe(placeMayLeave);
                }
                // The South square carries the Ascendant only where the place may leave (its `angles` layer is the place's).
                if (kind === 'vedic-south')
                  expect(svg.includes('<g id="angles">'), `${where} angles`).toBe(placeMayLeave);
                if (mode.name === 'outlines') {
                  expect(svg, where).not.toContain('<text');
                  expect(svg, where).not.toContain('font-family');
                  continue;
                }
                // The words themselves are read from live text only.
                if (kind === 'vedic-south')
                  expect(/\bAsc\b/.test(all), `${where} Asc`).toBe(placeMayLeave);
                if (kind === 'western') {
                  expect(/\b(Asc|MC)\b/.test(all), `${where} Asc/MC`).toBe(placeMayLeave);
                  if (!placeMayLeave) {
                    expect(
                      texts(svg).some((t) => /^(1[0-2]|[1-9])$/.test(t)),
                      `${where} house numbers`,
                    ).toBe(false);
                    expect(all, where).toContain('The birth place is not part of this picture.');
                    expect(all, where).not.toMatch(/Ascendant|Midheaven|cusp/i);
                  }
                }
              }
        });

  it('a month-coarsened date keeps charts home, even where the birth data is kept', async () => {
    await setProfile('pseudonymize', {
      keep_birth_data: true,
      keep_locations: true,
      coarsen_dates: 'month',
    });
    const who = await subjects({ name: 'Coarse Dates' });
    for (const kind of KINDS)
      await problem(await send(who(kind).id, kind), 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
  });

  it('a Western wheel without the place has no coordinates or angles in ANY layer or density', async () => {
    await setProfile('pseudonymize', { keep_birth_data: true });
    const e = await person({ name: 'All Layers' });
    const every = {
      signs: true,
      houses: true,
      angles: true,
      'aspects-major': true,
      'aspects-minor': true,
      degrees: true,
      retrograde: true,
      'aspect-grid': true,
      transit: true,
    };
    for (const density of ['glyphs', 'labelled', 'full']) {
      const svg = await (
        await send(e.id, 'western', { options: { density, layers: every }, header: 'label' })
      ).text();
      expectClosed(svg, density);
      expect(svg, density).not.toContain('<g id="houses">');
      expect(svg, density).not.toContain('<g id="angles">');
      expect(texts(svg).join('\n'), density).not.toMatch(/\b(Asc|MC)\b/);
      expectNoPerson(svg, density);
    }
  });

  it('every file the matrix let out is closed and carries no person, and the records hold none of it', async () => {
    expect(allowed.length).toBeGreaterThan(40);
    expect(allowedOutlined.length).toBe(allowed.length);
    expect(pngs).toBe(allowed.length);
    for (const svg of [...allowed, ...allowedOutlined]) {
      expectClosed(svg);
      expectNoPerson(svg);
    }
    for (const svg of allowedOutlined) expect(svg).not.toContain('<text');
    const rows = JSON.stringify([await records(), await audits()]);
    for (const secret of ['Matrix', 'Alexa', 'Quill', '2000-08-16', 'Kuala', '<svg', '3.139'])
      expect(rows, secret).not.toContain(secret);
  });
});
