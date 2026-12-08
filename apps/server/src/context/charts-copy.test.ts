// POST /api/entities/:id/charts/copy (ADR-0050): copying a birth chart is an export. It takes the consent gate
// and the chart gate (`chartsMayLeave`) of every chart egress, writes one ExportRecord and one AuditEvent per
// copy in the same transaction, none when it refuses, and never holds the text or the birth data. Displaying a
// chart (GET) records nothing.
import type { EntityChartCopy, EntityDetail, EntityView } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, entities, exportRecords, users } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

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
const NAME = 'Alexa Quill';
const FACT = '木三局'; // 五行局 of this birth: only the chart text says it
const AS_OF = '2026-06-15';

const person = (over: Record<string, unknown> = {}) =>
  c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: NAME, gender: 'female', birth: BORN, ...over }),
    201,
  );
const copy = (id: string, body: Record<string, unknown> = {}) =>
  c.post(`/api/entities/${id}/charts/copy`, {
    provider_id: 'ziwei',
    language: 'zh-CN',
    as_of: AS_OF,
    ...body,
  });
const records = async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));
const copies = async () =>
  await s.ctx.db.rows(
    s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_copy')),
  );

async function setProfile(
  clipboard: 'none' | 'pseudonymize' | 'strip',
  options: { keep_birth_data?: boolean; coarsen_dates?: 'month' | null } = {},
) {
  const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      redaction_defaults: { clipboard, file: 'none' },
      redaction_options: {
        ...cur.redaction_options,
        keep_birth_data: false,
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

describe('copying a chart records it', () => {
  it('writes one ExportRecord and one audit entry per copy, and shows it on the entity page', async () => {
    await setProfile('none');
    const alex = await person();
    const r0 = (await records()).length;
    const a0 = (await copies()).length;

    const out = await c.ok<EntityChartCopy>(copy(alex.id), 201);
    expect(out.content).toContain(FACT);
    expect(out.content.trim().endsWith('This is a calculation, not an interpretation.')).toBe(true);
    expect(await records()).toHaveLength(r0 + 1);
    expect(await copies()).toHaveLength(a0 + 1);
    expect(out.export_record).toMatchObject({
      reading_id: null,
      entity_ids: [alex.id],
      redaction_profile: 'none',
      destination: 'clipboard',
      chart_ref: { kind: 'entity_chart', providers: ['ziwei'], as_of: AS_OF, language: 'zh-CN' },
    });
    expect(out.export_record.bytes).toBe(Buffer.byteLength(out.content, 'utf8'));

    // The same chart in another language is another copy, another record.
    const en = await c.ok<EntityChartCopy>(
      copy(alex.id, { language: 'en', provider_id: 'bazi' }),
      201,
    );
    expect(en.export_record.chart_ref).toMatchObject({ providers: ['bazi'], language: 'en' });
    expect(await records()).toHaveLength(r0 + 2);

    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${alex.id}`));
    const chartRefs = page.left_system.exports.flatMap((e) => (e.chart_ref ? [e.chart_ref] : []));
    expect(chartRefs.map((x) => x.providers[0]).sort()).toEqual(['bazi', 'ziwei']);
  });

  it('the display route records nothing, and the ETag path still works', async () => {
    await setProfile('none');
    const alex = await person({ name: 'Display Only' });
    const r0 = (await records()).length;
    const res = await c.get(`/api/entities/${alex.id}/charts?as_of=${AS_OF}`);
    expect(res.status).toBe(200);
    await c.get(`/api/entities/${alex.id}`);
    expect(await records()).toHaveLength(r0);
    expect((await copies()).filter((a) => a.target_id === alex.id)).toHaveLength(0);
  });

  it('holds neither the text nor the birth data nor the name', async () => {
    await setProfile('none');
    const alex = await person({ name: 'Zelda Ramsbottom' });
    const out = await c.ok<EntityChartCopy>(copy(alex.id, { language: 'zh-TW' }), 201);
    const rows = JSON.stringify([
      (await records()).filter((r) => r.entity_ids.includes(alex.id)),
      (await copies()).filter((a) => a.target_id === alex.id),
    ]);
    for (const secret of ['Zelda', FACT, '2000-08-16', '04:00', '"2000"', out.content.slice(0, 40)])
      expect(rows).not.toContain(secret);
    expect(rows).toContain(out.export_record.bundle_hash);
    expect(out.export_record.bundle_hash).toMatch(/^sha256:[0-9a-f]{64}$/);
  });
});

describe('the gates', () => {
  const expectRefused = async (id: string, code: string, finding: string) => {
    const r0 = (await records()).length;
    const a0 = (await copies()).length;
    await problem(await copy(id), 409, code, finding);
    expect(await records()).toHaveLength(r0);
    expect(await copies()).toHaveLength(a0);
  };

  it('profile none: allowed', async () => {
    await setProfile('none');
    const e = await person({ name: 'Gate None' });
    expect((await copy(e.id)).status).toBe(201);
  });

  it('pseudonymize: refused, unless the owner keeps birth data; and not when dates are coarsened', async () => {
    await setProfile('pseudonymize');
    const e = await person({ name: 'Gate Pseudo' });
    await expectRefused(e.id, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');

    await setProfile('pseudonymize', { keep_birth_data: true });
    expect((await copy(e.id)).status).toBe(201);

    await setProfile('pseudonymize', { keep_birth_data: true, coarsen_dates: 'month' });
    await expectRefused(e.id, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
  });

  it('strip: refused even with keep_birth_data', async () => {
    await setProfile('strip', { keep_birth_data: true });
    const e = await person({ name: 'Gate Strip' });
    await expectRefused(e.id, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
  });

  it('an entry whose consent is missing or withdrawn is refused as every export is', async () => {
    await setProfile('none');
    const client = await person({ name: 'Gate Client', is_client: true });
    await expectRefused(client.id, 'CONSENT_REQUIRED', 'CONSENT_REQUIRED');
    await c.ok(c.post(`/api/entities/${client.id}/consent`, { llm_export: true }), 201);
    // A client's floor is pseudonymize (SPEC §13): the chart gate then wants keep_birth_data.
    await expectRefused(client.id, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
    await setProfile('none', { keep_birth_data: true });
    expect((await copy(client.id)).status).toBe(201);

    const friend = await person({ name: 'Gate Friend' });
    await c.ok(c.post(`/api/entities/${friend.id}/consent`, { llm_export: false }), 201);
    await expectRefused(friend.id, 'CONSENT_REQUIRED', 'CONSENT_REQUIRED');
  });

  it('a chart that cannot be calculated is a 422 and writes nothing', async () => {
    await setProfile('none');
    const e = await person({ name: 'No Gender', gender: undefined });
    const r0 = (await records()).length;
    await problem(await copy(e.id), 422, 'VALIDATION_FAILED', 'CHART_NOT_COMPUTABLE');
    expect(await records()).toHaveLength(r0);
  });

  it('needs the CSRF token, a valid body, and an entity of this user that is not in the trash', async () => {
    await setProfile('none');
    const e = await person({ name: 'Edge Cases' });
    await problem(
      await c.post(
        `/api/entities/${e.id}/charts/copy`,
        { provider_id: 'ziwei', language: 'en' },
        { noCsrf: true },
      ),
      403,
      'CSRF_FAILED',
    );
    expect((await copy(e.id, { language: 'fr' })).status).toBe(422);
    expect((await copy(e.id, { as_of: '1800-01-01' })).status).toBe(422);

    await c.ok(c.delete(`/api/entities/${e.id}`));
    await problem(await copy(e.id), 404, 'NOT_FOUND');

    const mine = await person({ name: 'Not Yours' });
    const eve = 'eve-user-0000';
    await s.ctx.db.exec(
      s.ctx.db
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await s.ctx.db.exec(
      s.ctx.db.update(entities).set({ user_id: eve }).where(eq(entities.id, mine.id)),
    );
    const r0 = (await records()).length;
    await problem(await copy(mine.id), 404, 'NOT_FOUND');
    expect(await records()).toHaveLength(r0);
  });
});
