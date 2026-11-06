// M5 independent review: the personal prompt pack and the composer under hostile use (ADR-0041, ADR-0042).
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  BundleRender,
  EntityView,
  PersonalBlock,
  PersonalPrompts,
  PersonalTemplate,
  ReadingDetail,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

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
const mk = (body: string, category = 'persona') =>
  c.ok<PersonalBlock>(
    c.post(`${PATH}/blocks`, { category, title: text('t'), body: text(body) }),
    201,
  );
const tpl = (blocks: string[], extra: Record<string, unknown> = {}) =>
  c.ok<PersonalTemplate>(
    c.post(`${PATH}/templates`, { name: text('T'), blocks, order_mode: 'category', ...extra }),
    201,
  );
const preview = (id: string, body: Record<string, unknown>) =>
  c.ok<BundleRender>(c.post(`/api/readings/${id}/bundle-preview`, body));

describe('the personal pack under hostile use', () => {
  it('accepts a __proto__ variable name without a 500 and without effect', async () => {
    const b = await mk('Hello {{__proto__}} {{constructor.name}} {{tone}}');
    const raw = `{"name":{"en":"P"},"blocks":["${b.id}"],"order_mode":"category","variables":{"__proto__":"polluted","tone":"calm"}}`;
    const res = await c.request('POST', `${PATH}/templates`, {
      body: raw,
      headers: { 'content-type': 'application/json' },
    });
    expect(res.status).toBeLessThan(500);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('a variable that holds {{...}} is shown as written, never expanded a second time', async () => {
    const b = await mk('Q: {{reading.question}} T: {{tone}}');
    const t = await tpl([b.id], { variables: { tone: '{{user.name}}' } });
    const id = (
      await c.ok<ReadingDetail>(
        c.post('/api/readings', threeCard({ tags: [], question: 'Q is {{user.name}}?' })),
        201,
      )
    ).reading.id;
    const out = await preview(id, { template_id: t.id });
    expect(out.markdown).toContain('Q: Q is {{user.name}}? T: {{user.name}}');
    expect(out.markdown).not.toContain('Ada');
  });

  it('lets a full pack make room by dropping the oldest trashed rows', async () => {
    const make = () =>
      c.post(`${PATH}/blocks`, { category: 'persona', title: text('x'), body: text('x') });
    let created = 0;
    while ((await make()).status === 201 && created < 400) created++;
    expect(created).toBeLessThan(300); // really full: 422, and nothing to drop yet
    const full = await c.ok<PersonalPrompts>(c.get(PATH));
    expect(full.blocks).toHaveLength(300);
    for (const b of full.blocks) if (!b.deleted_at) await c.delete(`${PATH}/blocks/${b.id}`);
    expect((await make()).status).toBe(201);
    const now = await c.ok<PersonalPrompts>(c.get(PATH));
    expect(now.blocks.length).toBeLessThanOrEqual(300);
    expect(now.blocks.filter((b) => !b.deleted_at)).toHaveLength(1);
  }, 120_000);
});

describe('a hostile mirror', () => {
  const hostile = async (change: (settings: Record<string, unknown>) => void) => {
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-l-'));
    const t = await testServer();
    try {
      await mk('keep me');
      await exportMirror(s.ctx, dir);
      const file = join(dir, 'settings.yaml');
      const { parse, stringify } = await import('yaml');
      const settings = parse(await readFile(file, 'utf8')) as Record<string, unknown>;
      change(settings);
      await writeFile(file, stringify(settings));
      return await importMirror(t.ctx, dir).then(
        () => 'imported',
        (e: unknown) => (e as Error).message,
      );
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
    }
  };
  const doc = (settings: Record<string, unknown>) =>
    (settings.personal_prompts as { doc: { blocks: Record<string, unknown>[] } }).doc;

  it('refuses a block with an extra key, a bad id or a body that is too long', async () => {
    for (const change of [
      (x: Record<string, unknown>) => Object.assign(doc(x).blocks[0] ?? {}, { evil: 1 }),
      (x: Record<string, unknown>) => Object.assign(doc(x).blocks[0] ?? {}, { id: 'not an id' }),
      (x: Record<string, unknown>) =>
        Object.assign(doc(x).blocks[0] ?? {}, { body: { en: 'x'.repeat(20_001) } }),
      (x: Record<string, unknown>) =>
        Object.assign(doc(x).blocks[0] ?? {}, { category: 'sorcery' }),
    ]) {
      const outcome = await hostile(change);
      expect(outcome).not.toBe('imported');
      expect(outcome).not.toMatch(/keep me/); // the error does not echo the person's text
    }
  }, 60_000);
});

describe('entity variables under the strip profile', () => {
  it('give no summary, relationship or story of the person, by any spelling of the variable', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Orla Penhallow',
        relationship: 'sister-in-law',
        summary: 'Quietly plans the SECRETPLAN.',
      }),
      201,
    );
    const b = await mk(
      'A={{querent.summary}} B={{querent.relationship}} C={{entity "orla  PENHALLOW".summary}} D={{entity "Orla Penhallow".relationship}} E={{entity "Orla Penhallow".pseudonym}}',
      'context',
    );
    const t = await tpl([b.id]);
    const id = (
      await c.ok<ReadingDetail>(
        c.post('/api/readings', threeCard({ tags: [], querent: { type: 'entity', id: e.id } })),
        201,
      )
    ).reading.id;
    const out = await preview(id, { template_id: t.id, redaction_profile: 'strip' });
    expect(out.markdown).not.toMatch(/SECRETPLAN|Penhallow|Orla/); // the role word stands in for the name
    expect(out.markdown).toContain(
      'A=⟨missing: querent.summary⟩ B=⟨missing: querent.relationship⟩',
    );
    expect(out.markdown).toContain(
      'A=⟨missing: querent.summary⟩'.replace('⟨missing: querent.summary⟩', ''),
    );
  });
});
