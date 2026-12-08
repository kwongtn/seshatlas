// sqlite-only: raw SQLite handle (sqliteClient)
// Consent gate and redaction end to end (SPEC §9, §10.5, P7): a client without consent cannot leave in
// any bundle variant or format (trashing it is no bypass), related readings naming a blocked entity
// stay home, pseudonymize replaces names and aliases everywhere (D5 spellings included), and the
// ExportRecord keeps the profile and the entity ids that the entity page then lists.
import type {
  BundleRender,
  EntityDetail,
  EntityView,
  ExportResult,
  ReadingDetail,
} from '@seshatlas/core';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let client: EntityView;
let alex: EntityView;
let refuser: EntityView;
let blocked: string; // reading mentioning the client
let open: string; // reading about Alex
let related: string; // shares a tag with `open`, names Alex
let hidden: string; // shares a tag with `open`, names the client

const entity = (b: Record<string, unknown>) => c.ok<EntityView>(c.post('/api/entities', b), 201);
const reading = async (o: Record<string, unknown>) =>
  (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard(o)), 201)).reading.id;
const exportCount = () =>
  (
    sqliteClient(s.ctx.db).prepare('SELECT count(*) AS n FROM export_records').get() as {
      n: number;
    }
  ).n;

async function refused(res: Response, ids: string[]) {
  expect(res.status).toBe(409);
  const p = (await res.json()) as { code: string; errors: { code: string; detail: string }[] };
  expect(p.code).toBe('CONSENT_REQUIRED');
  expect(p.errors).toEqual(ids.map((detail) => ({ code: 'CONSENT_REQUIRED', detail })));
}

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  // Redaction knows names and aliases only: a first name used on its own must be an alias.
  client = await entity({
    type: 'person',
    name: 'Clara Client',
    aliases: ['Clara'],
    is_client: true,
  });
  alex = await entity({
    type: 'person',
    name: 'Alex Tan',
    aliases: ['Alex', '小亚'],
    relationship: 'colleague',
    summary: 'Alex Tan works on the migration; reach Alex at alex@example.com.',
  });
  await c.ok(
    c.post(`/api/entities/${alex.id}/stories`, {
      date: '2026-09-12',
      text: 'Alex was offered a transfer; 小亚 is undecided.',
    }),
    201,
  );
  refuser = await entity({ type: 'person', name: 'Rae Refuse' });
  await c.ok(c.post(`/api/entities/${refuser.id}/consent`, { llm_export: false }), 201);
  blocked = await reading({ question: 'Should @Clara Client sign?', tags: ['solo'] });
  open = await reading({
    question: 'Will Alex take the job? 小亚怎么想？',
    context_notes: 'Ａｌｅｘ said maybe; Al​ex is tired. Call +60 12 345 6789.',
    querent: { type: 'entity', id: alex.id },
    tags: ['career'],
  });
  related = await reading({ question: 'Is Alex Tan happy at work?', tags: ['career'] });
  hidden = await reading({ question: 'Clara again', tags: ['career'], mentions: [client.id] });
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#36c' } })
    .png()
    .toBuffer();
  const f = new FormData();
  f.set('file', new File([png as Uint8Array<ArrayBuffer>], 'p.png', { type: 'image/png' }));
  f.set('caption', 'Alex at the desk');
  await c.ok(c.request('POST', `/api/readings/${open}/attachments`, { form: f }), 201);
}, 60_000);
afterAll(() => s.close());

describe('consent gate', () => {
  it('refuses a client without consent in every variant and format, recording nothing', async () => {
    const before = exportCount();
    for (const body of [
      {},
      { variant: 'minimal' },
      { variant: 'full', redaction_profile: 'strip' },
    ])
      await refused(await c.post(`/api/readings/${blocked}/bundle-preview`, body), [client.id]);
    for (const format of ['markdown', 'markdown_json', 'json'])
      for (const destination of ['clipboard', 'file'])
        await refused(await c.post(`/api/readings/${blocked}/exports`, { destination, format }), [
          client.id,
        ]);
    await c.ok(
      c.post(`/api/readings/${blocked}/interpretations`, { channel: 'manual', body_markdown: 'x' }),
      201,
    );
    await refused(
      await c.post(`/api/readings/${blocked}/bundle-preview`, {
        variant: 'continue',
        question: 'And now?',
      }),
      [client.id],
    );
    expect(exportCount()).toBe(before);
  });

  it('is not bypassed by trashing the client, or by naming it as the reader', async () => {
    await c.ok(c.delete(`/api/entities/${client.id}`));
    await refused(await c.post(`/api/readings/${blocked}/bundle-preview`, {}), [client.id]);
    await c.ok(c.post(`/api/entities/${client.id}/restore`));
    const byReader = await reading({ reader: { type: 'entity', id: client.id } });
    await refused(await c.post(`/api/readings/${byReader}/bundle-preview`, {}), [client.id]);
    const byRefuser = await reading({ mentions: [refuser.id] });
    await refused(await c.post(`/api/readings/${byRefuser}/bundle-preview`, {}), [refuser.id]);
  });

  it('leaves out related readings that name a blocked entity, also in history bundles', async () => {
    const md = (await c.ok<BundleRender>(c.post(`/api/readings/${open}/bundle-preview`, {})))
      .markdown;
    expect(md).toContain('happy at work');
    expect(md).not.toContain('Clara');
    const hist = await c.ok<BundleRender>(
      c.post(`/api/readings/${open}/bundle-preview`, {
        variant: 'history',
        history_filter: { tags: ['career'] },
      }),
    );
    expect(hist.markdown).toContain('happy at work');
    expect(hist.markdown).not.toContain('Clara again');
    expect(hidden).toBeTruthy();
  });

  it('lets a client out once consent is recorded, at least pseudonymized', async () => {
    await c.ok(c.post(`/api/entities/${client.id}/consent`, { llm_export: true }), 201);
    const r = await c.ok<BundleRender>(c.post(`/api/readings/${blocked}/bundle-preview`, {}));
    expect(r.redaction_profile).toBe('pseudonymize');
    expect(r.markdown).not.toContain('Clara');
    expect(r.warnings).toContain("Redaction raised to pseudonymize by an entity's consent");
    await c.ok(
      c.post(`/api/entities/${client.id}/consent`, { llm_export: true, redaction_min: 'strip' }),
      201,
    );
    const stripped = await c.ok<BundleRender>(
      c.post(`/api/readings/${blocked}/bundle-preview`, {}),
    );
    expect(stripped.redaction_profile).toBe('strip');
    expect(stripped.markdown).not.toContain('## Mentioned entities');
    expect(stripped.markdown).toContain('[someone]');
    await c.ok(c.post(`/api/entities/${client.id}/consent`, { llm_export: false }), 201);
    await refused(await c.post(`/api/readings/${blocked}/bundle-preview`, {}), [client.id]);
  });
});

describe('redaction', () => {
  it('pseudonymizes names and aliases in question, notes, stories, related readings and captions', async () => {
    const res = await c.ok<ExportResult>(
      c.post(`/api/readings/${open}/exports`, {
        destination: 'clipboard',
        format: 'markdown_json',
        redaction_profile: 'pseudonymize',
      }),
      201,
    );
    const out = res.content;
    for (const leak of ['Alex', 'Tan', '小亚', 'Ａｌｅｘ', 'Al​ex', 'alex@example.com', '345 6789'])
      expect(out, leak).not.toContain(leak);
    expect(out).toContain(alex.pseudonym);
    expect(out).toContain('happy at work'); // the related reading, with the name replaced
    expect(out).toContain('at the desk'); // the caption, with the name replaced
    expect(out).toContain('## Calendar and sky');
    expect(out).toContain('Computed by lunar v1.0 and moon v1.0');
    expect(res.export_record).toMatchObject({
      redaction_profile: 'pseudonymize',
      entity_ids: [alex.id],
      destination: 'clipboard',
    });
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${alex.id}`));
    expect(page.left_system.exports.map((e) => e.id)).toContain(res.export_record.id);
    const cl = await c.ok<EntityDetail>(c.get(`/api/entities/${client.id}`));
    expect(cl.left_system.exports.map((e) => e.id)).not.toContain(res.export_record.id);
  });

  it('keeps names for the owner by default and drops dates from photo names when coarsening', async () => {
    const plain = await c.ok<BundleRender>(c.post(`/api/readings/${open}/bundle-preview`, {}));
    expect(plain.redaction_profile).toBe('none');
    expect(plain.markdown).toContain('Alex Tan');
    expect(plain.markdown).toMatch(/photo-2026-10-31-1748\.webp/);
    const settings = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = settings;
    await c.ok(
      c.put('/api/settings', {
        ...doc,
        redaction_options: {
          keep_birth_data: false,
          keep_locations: false,
          coarsen_dates: 'month',
        },
      }),
    );
    const coarse = await c.ok<BundleRender>(
      c.post(`/api/readings/${open}/bundle-preview`, { redaction_profile: 'pseudonymize' }),
    );
    expect(coarse.markdown).toContain('photo-1.webp');
    expect(coarse.markdown).not.toContain('2026-10-31');
    expect(coarse.markdown).not.toContain('## Calendar and sky');
    await c.ok(c.put('/api/settings', doc));
    expect(related).toBeTruthy();
  });
});
