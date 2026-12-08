// sqlite-only: raw SQLite handle (sqliteClient)
// The personal prompt pack `user-prompts` (ADR-0041): create, edit, version, trash and restore through the
// API; the blocks join the catalog and the bundle; variables go through the same redaction and consent gate.
import type {
  BundleRender,
  EntityView,
  ExportResult,
  PersonalBlock,
  PersonalPrompts,
  PersonalTemplate,
  PromptCatalog,
  ReadingDetail,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { sqliteClient } from '../db/sqlite.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const PATH = '/api/prompts/personal';
const text = (en: string) => ({ en });
const block = (body: string, category = 'persona') =>
  c.ok<PersonalBlock>(
    c.post(`${PATH}/blocks`, { category, title: text('My voice'), body: text(body) }),
    201,
  );
const template = (blocks: string[], extra: Record<string, unknown> = {}) =>
  c.ok<PersonalTemplate>(
    c.post(`${PATH}/templates`, { name: text('Mine'), blocks, order_mode: 'category', ...extra }),
    201,
  );
const catalog = () => c.ok<PromptCatalog>(c.get('/api/prompts'));
const reading = async (o: Record<string, unknown> = {}) =>
  (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard(o)), 201)).reading.id;
const preview = (id: string, body: Record<string, unknown>) =>
  c.post(`/api/readings/${id}/bundle-preview`, body);

describe('blocks and templates', () => {
  it('starts empty; a created block joins the catalog with opaque ids and an audit entry', async () => {
    expect(await c.ok<PersonalPrompts>(c.get(PATH))).toEqual({ blocks: [], templates: [] });
    const b = await block('Speak plainly.');
    expect(b.id).toMatch(/^persona\.my-[0-9a-f]{8}$/);
    const cat = await catalog();
    expect(cat.blocks.find((x) => x.id === b.id)).toMatchObject({
      pack_ref: 'user-prompts@1.0.0',
      title: 'My voice',
      body: 'Speak plainly.',
    });
    expect(cat.blocks.some((x) => x.pack_ref.startsWith('default-prompts@'))).toBe(true);
    const audit = sqliteClient(s.ctx.db)
      .prepare("SELECT target_id, details FROM audit_events WHERE action = 'prompt.block.create'")
      .all() as { target_id: string | null; details: string }[];
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain('Speak plainly'); // no text in the audit log
  });

  it('edits a block, keeps its category, and refuses built-in blocks', async () => {
    const b = await block('v1');
    const edited = await c.ok<PersonalBlock>(
      c.put(`${PATH}/blocks/${b.id}`, {
        category: 'persona',
        title: text('Renamed'),
        body: text('v2'),
      }),
    );
    expect(edited).toMatchObject({ id: b.id, body: { en: 'v2' }, created_at: b.created_at });
    const moved = await c.put(`${PATH}/blocks/${b.id}`, {
      category: 'output',
      title: text('x'),
      body: text('x'),
    });
    expect(moved.status).toBe(422);
    const builtin = await c.put(`${PATH}/blocks/persona.reflective-reader`, {
      category: 'persona',
      title: text('x'),
      body: text('x'),
    });
    expect(builtin.status).toBe(404);
    expect((await c.post(`${PATH}/blocks`, { category: 'persona', title: text('x') })).status).toBe(
      422,
    );
  });

  it('saves versions: v1 stays, v2 is the newest, an export records template_id@version', async () => {
    const b = await block('Be kind.');
    const t1 = await template([b.id, 'method.tarot-core', 'guardrail.no-fatalism']);
    expect(t1).toMatchObject({ version: 1, id: expect.stringMatching(/^tpl\.my-[0-9a-f]{8}$/) });
    const t2 = await c.ok<PersonalTemplate>(
      c.put(`${PATH}/templates/${t1.id}`, {
        name: text('Mine'),
        blocks: [b.id, 'method.tarot-core'],
        order_mode: 'manual',
        variables: { tone: 'warm' },
      }),
    );
    expect(t2).toMatchObject({ id: t1.id, version: 2, order_mode: 'manual' });
    const versions = (await catalog()).templates
      .filter((t) => t.id === t1.id)
      .map((t) => t.version);
    expect(versions.sort()).toEqual([1, 2]);

    const id = await reading();
    const v1 = await c.ok<BundleRender>(preview(id, { template_id: t1.id, template_version: 1 }));
    const v2 = await c.ok<BundleRender>(preview(id, { template_id: t1.id }));
    expect(v1.prompt_ref).toMatchObject({ template_id: t1.id, template_version: 1 });
    expect(v1.prompt_ref.blocks).toContain('guardrail.no-fatalism');
    expect(v2.prompt_ref).toMatchObject({ template_id: t1.id, template_version: 2 });
    expect(v2.prompt_ref.blocks).toEqual([b.id, 'method.tarot-core']);
    expect(v2.markdown).toContain('Be kind.');

    const out = await c.ok<ExportResult>(
      c.post(`/api/readings/${id}/exports`, { template_id: t1.id, destination: 'clipboard' }),
      201,
    );
    expect(out.export_record.prompt_ref).toMatchObject({ template_id: t1.id, template_version: 2 });
  });

  it('trashes every version of a template and restores it (undo)', async () => {
    const t = await template(['persona.reflective-reader']);
    await c.ok(
      c.put(`${PATH}/templates/${t.id}`, {
        name: text('Mine'),
        blocks: ['persona.reflective-reader'],
      }),
    );
    const gone = await c.ok<{ deleted_at: string }>(c.delete(`${PATH}/templates/${t.id}`));
    expect(gone.deleted_at).toBeTruthy();
    expect((await catalog()).templates.some((x) => x.id === t.id)).toBe(false);
    expect((await preview(await reading(), { template_id: t.id })).status).toBe(422);
    expect(
      (await c.ok<PersonalPrompts>(c.get(PATH))).templates.filter((x) => x.id === t.id),
    ).toHaveLength(2);
    await c.ok(c.post(`${PATH}/templates/${t.id}/restore`));
    expect((await catalog()).templates.filter((x) => x.id === t.id)).toHaveLength(2);
    expect((await c.delete(`${PATH}/blocks/persona.nope`)).status).toBe(404);
  });

  it('trashes a block, which then renders as a missing block until restored', async () => {
    const b = await block('Gone soon.');
    const t = await template([b.id]);
    await c.ok(c.delete(`${PATH}/blocks/${b.id}`));
    const id = await reading();
    const r = await c.ok<BundleRender>(preview(id, { template_id: t.id }));
    expect(r.warnings).toContain(`Missing block: ${b.id}`);
    await c.ok(c.post(`${PATH}/blocks/${b.id}/restore`));
    expect((await c.ok<BundleRender>(preview(id, { template_id: t.id }))).markdown).toContain(
      'Gone soon.',
    );
  });

  it('limits what one request may carry', async () => {
    const big = await c.post(`${PATH}/blocks`, {
      category: 'persona',
      title: text('Big'),
      body: text('x'.repeat(20_001)),
    });
    expect(big.status).toBe(422);
    const noCsrf = await c.request('POST', `${PATH}/blocks`, {
      json: { category: 'persona', title: text('x'), body: text('x') },
      noCsrf: true,
    });
    expect(noCsrf.status).toBe(403);
  });
});

describe('the composer draft', () => {
  it('renders unsaved blocks and order, records what ran, and lists variables with unknown ones flagged', async () => {
    const mine = await block('Greet {{reading.question}} then {{nowhere}}.', 'question');
    const id = await reading({ question: 'Will it rain?' });
    const body = {
      template_id: 'tpl.standard-tarot',
      template_draft: {
        blocks: ['guardrail.no-fatalism', mine.id, 'persona.reflective-reader'],
        order_mode: 'manual',
      },
    };
    const r = await c.ok<BundleRender>(preview(id, body));
    expect(r.prompt_ref).toMatchObject({ template_id: 'tpl.standard-tarot', template_version: 1 });
    expect(r.prompt_ref.blocks).toEqual(body.template_draft.blocks);
    const at = (needle: string) => r.markdown.indexOf(needle);
    expect(at('Greet Will it rain?')).toBeGreaterThan(-1);
    expect(at('Greet')).toBeLessThan(at('experienced tarot reader')); // manual order: the persona is last
    expect(r.markdown).toContain('⟨missing: nowhere⟩');
    expect(r.variables).toEqual([
      { name: 'reading.question', missing: false },
      { name: 'nowhere', missing: true },
    ]);
    expect(r.warnings).toContain('Missing variable: nowhere');
    // A template-level variable fills the unknown one.
    const filled = await c.ok<BundleRender>(
      preview(id, {
        ...body,
        template_draft: { ...body.template_draft, variables: { nowhere: 'here' } },
      }),
    );
    expect(filled.markdown).toContain('then here.');
    expect(filled.variables.every((v) => !v.missing)).toBe(true);
    // Category order is the default.
    const cat = await c.ok<BundleRender>(
      preview(id, { template_draft: { blocks: [mine.id, 'persona.reflective-reader'] } }),
    );
    expect(cat.prompt_ref.blocks).toEqual(['persona.reflective-reader', mine.id]);
  });

  it('refuses a malformed draft', async () => {
    const id = await reading();
    expect((await preview(id, { template_draft: { blocks: [] } })).status).toBe(422);
    expect((await preview(id, { template_draft: { blocks: ['nope'] } })).status).toBe(422);
    expect(
      (await preview(id, { template_draft: { blocks: ['persona.x'], variables: { 'a.b': 'x' } } }))
        .status,
    ).toBe(422);
  });
});

describe('variables follow the redaction and the consent gate', () => {
  it('shows a pseudonym for {{querent.name}} and the entity fields under pseudonymize', async () => {
    const alex = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Alexandra Voss',
        aliases: ['Alexandra'],
        summary: 'Alexandra Voss leads the migration.',
      }),
      201,
    );
    const mine = await block(
      'For {{querent.name}}: {{entity "Alexandra Voss".summary}}',
      'context',
    );
    const t = await template([mine.id]);
    const id = await reading({ querent: { type: 'entity', id: alex.id } });
    const open = await c.ok<BundleRender>(
      preview(id, { template_id: t.id, redaction_profile: 'none' }),
    );
    expect(open.markdown).toContain('For Alexandra Voss: Alexandra Voss leads the migration.');
    const masked = await c.ok<BundleRender>(
      preview(id, { template_id: t.id, redaction_profile: 'pseudonymize' }),
    );
    expect(masked.markdown).not.toContain('Alexandra');
    expect(masked.markdown).toContain(`For ${alex.pseudonym}:`);
    const stripped = await c.ok<BundleRender>(
      preview(id, { template_id: t.id, redaction_profile: 'strip' }),
    );
    expect(stripped.markdown).not.toContain('Alexandra');
  });

  it('refuses the whole bundle, variables included, when the querent has not consented', async () => {
    const client = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Clara Client', is_client: true }),
      201,
    );
    const mine = await block('Hello {{querent.name}}', 'context');
    const t = await template([mine.id]);
    const id = await reading({ querent: { type: 'entity', id: client.id } });
    const res = await preview(id, { template_id: t.id, redaction_profile: 'pseudonymize' });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('CONSENT_REQUIRED');
  });
});
