// Birth data and charts are sensitive (SPEC §10.5, §13, ADR-0026/0047): the chart prompt variables, the
// `charts` section of a bundle, the ExportRecord and the MCP tools follow the redaction rules. The matrix:
// profile none / keep_birth_data / pseudonymize / strip, the consent gate of a client, the reading's own sky.
import type {
  BundleRender,
  EntityDetail,
  EntityView,
  ExportResult,
  ReadingContext,
  ReadingDetail,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer({ SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' });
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
const entity = (name: string, over: Record<string, unknown> = {}) =>
  c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name, gender: 'female', birth: BORN, ...over }),
    201,
  );
const reading = async (querent: unknown) =>
  (
    await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ tags: [], ...(querent ? { querent } : {}) })),
      201,
    )
  ).reading.id;
const preview = (id: string, body: Record<string, unknown> = {}) =>
  c.post(`/api/readings/${id}/bundle-preview`, {
    template_draft: { blocks: ['context.ziwei'] },
    ...body,
  });
const render = async (id: string, body: Record<string, unknown> = {}) =>
  c.ok<BundleRender>(preview(id, body));
const ZIWEI_VARS = ['natal', 'decadal', 'yearly', 'monthly', 'daily', 'footer'].map(
  (k) => `ziwei.${k}`,
);
const FACT = '木三局'; // 五行局 of the birth: only a chart can say it
const BIRTH_YEAR = '2000';

async function keepBirthData(on: boolean) {
  const settings = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = settings;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      redaction_options: { ...settings.redaction_options, keep_birth_data: on },
    }),
  );
}

describe('{{ziwei.*}}, {{bazi.*}} and {{western.*}} in a bundle', () => {
  it('fill from the querent entity, read at the reading date, with the fixed footer', async () => {
    const alex = await entity('Alexa Quill');
    const rid = await reading({ type: 'entity', id: alex.id });
    const r = await render(rid);
    expect(r.variables.map((v) => [v.name, v.missing])).toEqual(ZIWEI_VARS.map((n) => [n, false]));
    expect(r.markdown).toContain(FACT);
    expect(r.markdown).toContain('Natal chart (命盘)'); // headings follow the bundle language (English), names the chart's
    expect(r.markdown).toContain(
      'Computed by ziwei v1. This is a calculation, not an interpretation.',
    );
    // read at the reading's own date (2026-10-31), not today and not the birth day
    expect(r.markdown).toContain('2026');
    // headings of a value are bold text, not escaped hashes
    expect(r.markdown).not.toMatch(/\\#/);
    expect(r.warnings.filter((w) => w.startsWith('Missing variable'))).toEqual([]);
  });

  it('are written in the chart language when the person chose one, and unchanged on auto (ADR-0058)', async () => {
    const alex = await entity('Cheng Lan');
    const rid = await reading({ type: 'entity', id: alex.id });
    const before = (await render(rid)).markdown;
    expect(before).toContain('Natal chart (命盘)');
    try {
      await c.ok(c.patch('/api/settings/charts', { language: 'zh-TW' }));
      const zhTw = (await render(rid)).markdown;
      expect(zhTw).toContain('| 宮位 |'); // the chart's own table, in Traditional; the bundle's frame stays English
      expect(zhTw).toContain('# Reading');
      expect(before).not.toContain('| 宮位 |');
    } finally {
      await c.ok(c.patch('/api/settings/charts', { language: null }));
    }
    expect((await render(rid)).markdown).toBe(before);
  });

  it('serves 八字 and western through a block of the owner that names them', async () => {
    const alex = await entity('Bao Ning');
    const rid = await reading({ type: 'entity', id: alex.id });
    const names = [
      'bazi.pillars',
      'bazi.dayMaster',
      'bazi.elements',
      'bazi.luck',
      'bazi.yearly',
      'western.natal',
      'western.transits',
    ];
    const made = await c.ok<{ id: string }>(
      c.post('/api/prompts/personal/blocks', {
        category: 'context',
        title: { en: 'My charts' },
        body: { en: names.map((n) => `{{${n}}}`).join('\n') },
      }),
      201,
    );
    const id = made.id;
    const r = await render(rid, { template_draft: { blocks: [id] } });
    expect(r.variables.map((v) => [v.name, v.missing])).toEqual(names.map((n) => [n, false]));
    expect(r.markdown).toContain('庚辰 甲申 丙午 庚寅'.split(' ').join(' | '));
    expect(r.markdown).toContain('Day Master');
    expect(r.markdown).toContain('Transit-to-natal aspects');
    expect(r.markdown).toContain('Natal chart');
  });

  it('says why a variable is missing (typed reasons) and never guesses', async () => {
    const noGender = await entity('Gil Gap', { gender: null });
    const r1 = await render(await reading({ type: 'entity', id: noGender.id }));
    expect(r1.markdown).toContain('⟨missing: ziwei.natal⟩');
    expect(r1.variables.find((v) => v.name === 'ziwei.natal')).toEqual({
      name: 'ziwei.natal',
      missing: true,
      reason: 'gender_missing',
    });
    expect(r1.markdown).not.toContain(FACT);

    const untimed = await entity('Una Timed', { birth: { ...BORN, time_known: 'date_only' } });
    const r2 = await render(await reading({ type: 'entity', id: untimed.id }));
    expect(r2.variables.map((v) => v.reason)).toEqual(
      ZIWEI_VARS.map((n) => (n === 'ziwei.footer' ? undefined : 'birth_time_unknown')),
    );

    for (const querent of [undefined, { type: 'anonymous', label: 'someone' }]) {
      const r = await render(await reading(querent));
      expect(
        r.variables.filter((v) => v.missing).map((v) => v.reason),
        JSON.stringify(querent),
      ).toEqual([
        'no_querent_entity',
        'no_querent_entity',
        'no_querent_entity',
        'no_querent_entity',
        'no_querent_entity',
      ]);
    }
  });

  it('withholds them under pseudonymize and strip unless the owner keeps birth data', async () => {
    const alex = await entity('Dara Dunn');
    const rid = await reading({ type: 'entity', id: alex.id });
    for (const profile of ['pseudonymize', 'strip'] as const) {
      const r = await render(rid, { redaction_profile: profile });
      expect(r.redaction_profile).toBe(profile);
      expect(r.markdown, profile).not.toContain(FACT);
      expect(r.markdown, profile).toContain('⟨missing: ziwei.natal⟩');
      expect(
        r.variables.find((v) => v.name === 'ziwei.natal'),
        profile,
      ).toMatchObject({
        missing: true,
        reason: 'redaction_profile',
      });
      expect(JSON.stringify(r.json), profile).not.toContain(FACT);
      expect(r.markdown + JSON.stringify(r.json), profile).not.toMatch(/1990|2000-08-16|\bleo\b/i);
    }
    await keepBirthData(true);
    try {
      const kept = await render(rid, { redaction_profile: 'pseudonymize' });
      expect(kept.markdown).toContain(FACT);
      expect(kept.variables.every((v) => !v.missing)).toBe(true);
    } finally {
      await keepBirthData(false);
    }
    const back = await render(rid, { redaction_profile: 'pseudonymize' });
    expect(back.markdown).not.toContain(FACT);
  });

  it('the `charts` section shows them (with the transit-to-natal table) only where birth data may go', async () => {
    const alex = await entity('Cy Charts');
    const rid = await reading({ type: 'entity', id: alex.id });
    const body = { toggles: { charts: true, astro: true }, variant: 'full' };
    const open = await c.ok<BundleRender>(c.post(`/api/readings/${rid}/bundle-preview`, body));
    for (const id of ['ziwei', 'bazi', 'western-astrology'])
      expect(open.markdown, id).toMatch(new RegExp(`Computed by [^\\n]*\\b${id} v1`));
    expect(open.markdown).toContain('Transit-to-natal aspects');
    const hidden = await c.ok<BundleRender>(
      c.post(`/api/readings/${rid}/bundle-preview`, { ...body, redaction_profile: 'pseudonymize' }),
    );
    expect(hidden.markdown).not.toMatch(/Computed by [^\n]*ziwei/);
    expect(hidden.markdown).not.toContain('Transit-to-natal aspects');
    expect(hidden.markdown).not.toContain(FACT);
    // the reading's own sky (transits, no natal) is not personal data: it stays
    expect(hidden.markdown).toMatch(/Computed by [^\n]*western-astrology v1/);
  });

  it('refuses a client without consent exactly like other entity data, and lists the querent in the export', async () => {
    const client = await entity('Clara Client', { is_client: true });
    const rid = await reading({ type: 'entity', id: client.id });
    const refused = await preview(rid);
    expect(refused.status).toBe(409);
    expect(((await refused.json()) as { code: string }).code).toBe('CONSENT_REQUIRED');

    await c.ok(
      c.post(`/api/entities/${client.id}/consent`, {
        llm_export: true,
        redaction_min: 'pseudonymize',
      }),
      201,
    );
    const floored = await render(rid);
    expect(floored.redaction_profile).toBe('pseudonymize');
    expect(floored.markdown).not.toContain(FACT);
    expect(floored.variables.find((v) => v.name === 'ziwei.natal')?.reason).toBe(
      'redaction_profile',
    );

    // an owner's export that uses the chart lists the person as having left (SPEC §10.5), even with the querent section off
    const alex = await entity('Eli Export');
    const rid2 = await reading({ type: 'entity', id: alex.id });
    const out = await c.ok<ExportResult>(
      c.post(`/api/readings/${rid2}/exports`, {
        destination: 'clipboard',
        template_draft: { blocks: ['context.ziwei'] },
        toggles: { querent: false },
      }),
      201,
    );
    expect(out.content).toContain(FACT);
    expect(out.export_record.entity_ids).toContain(alex.id);
    const detail = await c.ok<EntityDetail>(c.get(`/api/entities/${alex.id}`));
    expect(detail.left_system.exports.map((e) => e.id)).toContain(out.export_record.id);
  });
});

describe('the reading keeps its own sky, and no birth data', () => {
  it('stores a western transit snapshot when the provider is on, with no natal part', async () => {
    const alex = await entity('Fay Sky');
    const rid = await reading({ type: 'entity', id: alex.id });
    const ctx = await c.ok<ReadingContext>(c.get(`/api/readings/${rid}/context`));
    expect(ctx.providers).toEqual(['lunar', 'moon', 'western-astrology']);
    const w = ctx.snapshots.find((x) => x.provider_id === 'western-astrology');
    expect(w?.payload).toMatchObject({ natal: null, transit_to_natal: null });
    expect(JSON.stringify(ctx)).not.toMatch(/2000-08-16|木三局/);
    const d = await c.ok<ReadingDetail>(c.get(`/api/readings/${rid}`));
    expect(d.reading.context_snapshots.map((x) => x.provider_id)).toEqual([
      'lunar',
      'moon',
      'western-astrology',
    ]);
    // the entity keeps one western snapshot: the natal one
    const e = await c.ok<EntityDetail>(c.get(`/api/entities/${alex.id}`));
    expect(e.derived_charts.filter((x) => x.provider_id === 'western-astrology')).toHaveLength(1);
    expect(
      e.derived_charts.find((x) => x.provider_id === 'western-astrology')?.payload,
    ).toMatchObject({
      natal: { status: 'ok' },
    });
    // the sky shows with the astro toggle, whatever the profile
    const b = await c.ok<BundleRender>(
      c.post(`/api/readings/${rid}/bundle-preview`, {
        toggles: { astro: true },
        redaction_profile: 'strip',
      }),
    );
    expect(b.markdown).toMatch(/Computed by [^\n]*western-astrology v1/);
  });
});

describe('MCP tools', () => {
  async function tool(
    profile: 'none' | 'pseudonymize' | 'strip',
    name: string,
    args: Record<string, unknown>,
  ) {
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: profile });
    return callTool(s.app, token, name, args);
  }

  it('get_astro_context adds the western sky (planets, signs, aspects) and no personal data', async () => {
    const r = await tool('strip', 'get_astro_context', {
      datetime: '2026-10-31T17:48:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
    });
    expect(r.isError).toBe(false);
    const out = parse<{
      providers: string[];
      snapshots: { provider_id: string; payload: { transit: { body: string; sign: string }[] } }[];
    }>(r.text);
    expect(out.providers).toEqual(['lunar', 'moon', 'western-astrology']);
    const w = out.snapshots.find((x) => x.provider_id === 'western-astrology');
    expect(w?.payload.transit).toHaveLength(10);
    expect(w?.payload.transit.find((b) => b.body === 'sun')?.sign).toBe('scorpio');
    expect(w?.payload).toMatchObject({ natal: null });
  });

  it('get_astro_context has the western sky even when the operator did not list it', async () => {
    const plain = await testServer();
    try {
      await plain.client.setup();
      const { token } = await localToken(plain.client, { scopes: ALL_SCOPES });
      const r = await callTool(plain.app, token, 'get_astro_context', {
        datetime: '2026-10-31T17:48:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
      });
      expect(parse<{ providers: string[] }>(r.text).providers).toEqual([
        'lunar',
        'moon',
        'western-astrology',
      ]);
    } finally {
      await plain.close();
    }
  });

  it('get_entity_chart returns ziwei, bazi and western for a profile that keeps birth data, with periods', async () => {
    const alex = await entity('Gus Tool');
    const before = (await exportRows(s)).length;
    const r = await tool('none', 'get_entity_chart', {
      entity_id: alex.id,
      as_of: '2027-02-03',
      periods: ['yearly', 'daily'],
    });
    expect(r.isError).toBe(false);
    const out = parse<{
      as_of: string;
      charts: { provider_id: string; status?: string; text?: string }[];
    }>(r.text);
    expect(out.as_of).toBe('2027-02-03');
    expect(out.charts.map((x) => x.provider_id)).toEqual([
      'lunar',
      'moon',
      'ziwei',
      'bazi',
      'western-astrology',
    ]);
    const ziwei = out.charts.find((x) => x.provider_id === 'ziwei');
    expect(ziwei?.text).toContain(FACT);
    expect(ziwei?.text).toContain('Yearly period (流年)');
    expect(ziwei?.text).toContain('Daily period (流日)');
    expect(ziwei?.text).not.toContain('Decadal period');
    expect(ziwei?.text).toMatch(
      /Computed by ziwei v1\. This is a calculation, not an interpretation\.$/,
    );
    const bazi = out.charts.find((x) => x.provider_id === 'bazi');
    expect(bazi?.text).toContain('庚辰');
    // an export record names the person (SPEC §10.5)
    const rows = await exportRows(s);
    expect(rows.length).toBe(before + 1);
    expect(JSON.parse(rows.at(-1)?.entity_ids ?? '[]')).toEqual([alex.id]);
    // natal only by default
    const natal = parse<{ charts: { provider_id: string; text?: string }[] }>(
      (await tool('none', 'get_entity_chart', { entity_id: alex.id })).text,
    );
    expect(natal.charts.find((x) => x.provider_id === 'ziwei')?.text).not.toContain(
      'Yearly period',
    );
  });

  it('lists what cannot be computed as a reason, never an error or a guess', async () => {
    const e = await entity('Hana Hole', { gender: null });
    const out = parse<{
      charts: { provider_id: string; status?: string; reason?: string; text?: string }[];
    }>((await tool('none', 'get_entity_chart', { entity_id: e.id })).text);
    const z = out.charts.find((x) => x.provider_id === 'ziwei');
    expect(z).toMatchObject({ status: 'not_computable', reason: 'gender_missing' });
    expect(z?.text).toBeUndefined();
  });

  it('is unavailable (typed, no data) under pseudonymize and strip, and returns after the owner keeps birth data', async () => {
    const e = await entity('Ivo Hidden');
    for (const profile of ['pseudonymize', 'strip'] as const) {
      const r = await tool(profile, 'get_entity_chart', { entity_id: e.id });
      expect(r.isError, profile).toBe(true);
      expect(parse<{ error: string }>(r.text).error, profile).toBe('UNAVAILABLE');
      expect(r.rpc.raw, profile).not.toMatch(/2000|木三局|庚辰|leo/i);
    }
    await keepBirthData(true);
    try {
      const r = await tool('pseudonymize', 'get_entity_chart', { entity_id: e.id });
      expect(r.isError).toBe(false);
      expect(r.text).toContain(FACT);
    } finally {
      await keepBirthData(false);
    }
  });

  it('refuses a bad as_of or period before running', async () => {
    const e = await entity('Jo Bad');
    for (const args of [
      { entity_id: e.id, as_of: '2026-02-30' },
      { entity_id: e.id, as_of: '9999-12-31' },
      { entity_id: e.id, periods: ['hourly'] },
      { entity_id: e.id, periods: ['daily', 'daily', 'daily', 'daily', 'daily'] },
    ]) {
      const r = await tool('none', 'get_entity_chart', args);
      expect(r.isError || r.rpc.raw.includes('error'), JSON.stringify(args)).toBe(true);
      expect(r.rpc.raw).not.toContain(FACT);
    }
    expect(BIRTH_YEAR).toBe('2000');
  });
});
