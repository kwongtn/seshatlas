// POST /api/entities/:id/charts/export (ADR-0071): a chart as an SVG file. The heart of M7.5 is what the file may NOT say:
// the gates in order (consent, birth date and time, birth place), a header that is refused rather than shortened, no name,
// no hidden data, a record that holds neither the picture nor a name, and nothing returned when the record cannot be written.
import { createHash } from 'node:crypto';
import {
  type ChartRef,
  type EntityDetail,
  type EntityView,
  ExportRecord,
  setEphemerisBackend,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditEvents, entities, exportRecords, users } from '../db/schema.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, localToken, rpc } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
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
type Kind = 'western' | 'ziwei' | 'bazi-pillars' | 'bazi-sky';
const KINDS: Kind[] = ['western', 'ziwei', 'bazi-pillars', 'bazi-sky'];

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
type Over = Record<string, unknown>;
const exportBody = (chart: Kind, over: Over = {}) => ({
  chart,
  format: 'svg',
  theme: 'light',
  header: 'minimal',
  as_of: AS_OF,
  language: 'en',
  options: {},
  ...over,
});
const send = (id: string, chart: Kind, over: Over = {}) =>
  c.post(`/api/entities/${id}/charts/export`, exportBody(chart, over));
const records = () => s.ctx.db.select().from(exportRecords).all();
const audits = () =>
  s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_export')).all();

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
  for (const secret of [NAME, ...NAME.split(' '), ...ALIASES, '3.139', '101.6869', '101.69'])
    expect(lower.includes(secret.toLowerCase()), `${secret} ${where}`).toBe(false);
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
    const e = await person();
    const names: Record<Kind, string> = {
      western: 'western-wheel',
      ziwei: 'ziwei-chart',
      'bazi-pillars': 'bazi-pillars',
      'bazi-sky': 'bazi-sky',
    };
    for (const kind of KINDS) {
      const res = await send(e.id, kind);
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
    const e = await person();
    for (const kind of KINDS)
      for (const header of ['minimal', 'label', 'full']) {
        const r0 = records().length;
        const a0 = audits().length;
        const preview = await (await send(e.id, kind, { header, preview: true })).text();
        expect(records()).toHaveLength(r0);
        expect(audits()).toHaveLength(a0);
        const download = await send(e.id, kind, { header });
        expect(download.status).toBe(200);
        expect(await download.text(), `${kind} ${header}`).toBe(preview);
        expect(records()).toHaveLength(r0 + 1);
        expect(audits()).toHaveLength(a0 + 1);
      }
  });

  it('goes through the same gates', async () => {
    await setProfile('strip', { keep_birth_data: true });
    const e = await person();
    const r0 = records().length;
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
    expect(records()).toHaveLength(r0);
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
    const mine = records().filter((r) => r.entity_ids.includes(e.id));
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
      style: 'default',
      text_mode: 'live',
      theme: 'print',
      header: 'full',
    });
    expect(rec.bytes).toBeGreaterThan(1000);
    const events = audits().filter((a) => a.target_id === e.id);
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

  it('a failing record write returns nothing and leaves nothing (record and audit are one transaction)', async () => {
    const e = await person({ name: 'Fail Closed' });
    const db = s.ctx.db.$client;
    for (const [table, when] of [
      ['export_records', ''],
      ['audit_events', "WHEN NEW.action = 'entity.chart_export'"],
    ] as const) {
      const r0 = records().length;
      const a0 = audits().length;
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
      expect(records(), table).toHaveLength(r0);
      expect(audits(), table).toHaveLength(a0);
    }
    // And a preview never needed the record.
    expect((await send(e.id, 'western', { preview: true })).status).toBe(200);
  });
});

describe('the gates, in order', () => {
  const expectWrote = async (id: string, kind: Kind, over: Over, want: number) => {
    const r0 = records().length;
    const a0 = audits().length;
    const res = await send(id, kind, over);
    expect(res.status).toBe(want);
    if (want !== 200) {
      expect(records()).toHaveLength(r0);
      expect(audits()).toHaveLength(a0);
    }
    return res;
  };

  it('another user, a trashed entity and an unknown id are 404, and write nothing', async () => {
    const mine = await person({ name: 'Not Yours' });
    const gone = await person({ name: 'In The Bin' });
    await c.ok(c.delete(`/api/entities/${gone.id}`));
    await problem(await expectWrote(gone.id, 'western', {}, 404), 404, 'NOT_FOUND');
    const owner = s.ctx.db.select().from(entities).where(eq(entities.id, mine.id)).get()?.user_id;
    s.ctx.db
      .insert(users)
      .values({ id: 'eve-user-0000', passphrase_hash: null, created_at: 'x', updated_at: 'x' })
      .run();
    s.ctx.db
      .update(entities)
      .set({ user_id: 'eve-user-0000' })
      .where(eq(entities.id, mine.id))
      .run();
    await problem(await expectWrote(mine.id, 'western', {}, 404), 404, 'NOT_FOUND');
    s.ctx.db
      .update(entities)
      .set({ user_id: owner ?? '' })
      .where(eq(entities.id, mine.id))
      .run();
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

  it('refuses png with a typed finding and a format it does not know with a validation error', async () => {
    const e = await person();
    await problem(
      await expectWrote(e.id, 'western', { format: 'png' }, 422),
      422,
      'VALIDATION_FAILED',
      'FORMAT_NOT_AVAILABLE',
    );
    await problem(
      await expectWrote(e.id, 'western', { format: 'pdf' }, 422),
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
      { chart: 'vedic' },
      { language: 'fr' },
      { as_of: '1800-01-01' },
    ];
    for (const over of bad) {
      const res = await send(e.id, 'western', over);
      expect(res.status, JSON.stringify(over)).toBe(422);
    }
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
    const r0 = records().length;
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
    expect(records()).toHaveLength(r0);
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
    },
    'zh-CN': {
      western: '本命星盘图',
      ziwei: '紫微斗数命盘',
      'bazi-pillars': '八字命盘',
      'bazi-sky': '出生时的天象（八字天体图）',
    },
    'zh-TW': {
      western: '本命星盤圖',
      ziwei: '紫微斗數命盤',
      'bazi-pillars': '八字命盤',
      'bazi-sky': '出生時的天象（八字天體圖）',
    },
  };
  it('each locale makes a valid file in its own words, and the record says which', async () => {
    const e = await person({ name: 'Locale Test' });
    for (const language of ['en', 'zh-CN', 'zh-TW'])
      for (const kind of KINDS) {
        const res = await send(e.id, kind, { language });
        expect(res.status, `${language} ${kind}`).toBe(200);
        const svg = await res.text();
        expectClosed(svg, `${language} ${kind}`);
        expect(texts(svg).join('\n'), `${language} ${kind}`).toContain(
          TITLE[language]?.[kind] ?? 'missing',
        );
      }
    const langs = records()
      .filter((r) => r.entity_ids.includes(e.id))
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
      return records()
        .filter((r) => r.entity_ids.includes(e.id))
        .at(-1)?.chart_ref?.language;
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

  for (const profile of PROFILES)
    for (const kbd of [false, true])
      for (const kl of [false, true])
        it(`${profile}, keep_birth_data ${kbd}, keep_locations ${kl}`, async () => {
          await setProfile(profile, { keep_birth_data: kbd, keep_locations: kl });
          const e = await person({ name: `Matrix ${profile} ${kbd} ${kl}` });
          const chartMayLeave = profile === 'none' || (profile === 'pseudonymize' && kbd);
          const placeMayLeave = profile === 'none' || kl;
          for (const kind of KINDS)
            for (const header of HEADERS) {
              const where = `${profile} kbd=${kbd} kl=${kl} ${kind} ${header}`;
              const r0 = records().length;
              const res = await send(e.id, kind, { header });
              if (!chartMayLeave) {
                await problem(res, 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
                expect(records(), where).toHaveLength(r0);
                continue;
              }
              if (header === 'full' && !placeMayLeave) {
                await problem(res, 409, 'CONSENT_REQUIRED', 'HEADER_WITHHELD');
                expect(records(), where).toHaveLength(r0);
                continue;
              }
              expect(res.status, where).toBe(200);
              expect(records(), where).toHaveLength(r0 + 1);
              const svg = await res.text();
              allowed.push(svg);
              expectClosed(svg, where);
              expectNoPerson(svg, where);
              const all = texts(svg).join('\n');
              // The label is the pseudonym (never the name, even under `none`) and only when the header asks for it.
              expect(all.includes(e.pseudonym), `${where} label`).toBe(header !== 'minimal');
              // Birth date text and place text: only the full header writes them. (紫微 draws its own dates on its face.)
              if (kind !== 'ziwei')
                expect(BIRTH_TEXT.test(all), `${where} birth text`).toBe(header === 'full');
              expect(all.includes('Kuala'), `${where} place text`).toBe(header === 'full');
              if (kind === 'western') {
                const hasHouses = svg.includes('<g id="houses">');
                expect(hasHouses, `${where} houses`).toBe(placeMayLeave);
                expect(svg.includes('<g id="angles">'), `${where} angles`).toBe(placeMayLeave);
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
    const e = await person({ name: 'Coarse Dates' });
    for (const kind of KINDS)
      await problem(await send(e.id, kind), 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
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

  it('every file the matrix let out is closed and carries no person, and the records hold none of it', () => {
    expect(allowed.length).toBeGreaterThan(40);
    for (const svg of allowed) {
      expectClosed(svg);
      expectNoPerson(svg);
    }
    const rows = JSON.stringify([records(), audits()]);
    for (const secret of ['Matrix', 'Alexa', 'Quill', '2000-08-16', 'Kuala', '<svg', '3.139'])
      expect(rows, secret).not.toContain(secret);
  });
});
