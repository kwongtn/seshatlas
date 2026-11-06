// "In exports" (ADR-0024): how a person who is not a client appears in text that leaves, chosen per
// entry through the existing consent record (`redaction_min`) and defaulted in Settings. The effective
// profile stays max(destination default, the export's own choice, every entity's minimum); a client is
// never below pseudonymize.
import type { BundleRender, EntityDetail, EntityView, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let alex: EntityView;
let reading: string;

const entity = (b: Record<string, unknown>) => c.ok<EntityView>(c.post('/api/entities', b), 201);
const preview = (id = reading, body: Record<string, unknown> = {}) =>
  c.ok<BundleRender>(c.post(`/api/readings/${id}/bundle-preview`, body));
const choose = (
  id: string,
  redaction_min: string | undefined,
  extra: Record<string, unknown> = {},
) =>
  c.post(`/api/entities/${id}/consent`, {
    llm_export: true,
    ...(redaction_min ? { redaction_min } : {}),
    ...extra,
  });

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  alex = await entity({
    type: 'person',
    name: 'Alex Tan',
    aliases: ['Alex'],
    relationship: 'colleague',
  });
  reading = (
    await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ question: 'Will @Alex Tan stay, and does Alex know?' })),
      201,
    )
  ).reading.id;
}, 60_000);
afterAll(() => s.close());

describe('a person who is not a client', () => {
  it('appears as written until the person chooses otherwise', async () => {
    const r = await preview();
    expect(r.redaction_profile).toBe('none');
    expect(r.markdown).toContain('Alex Tan');
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${alex.id}`));
    expect(page.consent).toMatchObject({ status: 'not_required', redaction_min: 'none' });
  });

  it('can be pseudonymized or removed in exports, and shown again', async () => {
    await c.ok(choose(alex.id, 'pseudonymize'), 201);
    const pseudo = await preview();
    expect(pseudo.redaction_profile).toBe('pseudonymize');
    expect(pseudo.markdown).not.toContain('Alex');
    expect(pseudo.markdown).toContain(alex.pseudonym);
    expect(pseudo.warnings).toContain("Redaction raised to pseudonymize by an entity's consent");

    await c.ok(choose(alex.id, 'strip'), 201);
    const stripped = await preview();
    expect(stripped.redaction_profile).toBe('strip');
    expect(stripped.markdown).not.toContain('Alex');
    expect(stripped.markdown).toContain('[a colleague]');

    // Choosing the real name again is a new record; the history keeps all three.
    await c.ok(choose(alex.id, 'none'), 201);
    const shown = await preview();
    expect(shown.redaction_profile).toBe('none');
    expect(shown.markdown).toContain('Alex Tan');
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${alex.id}`));
    expect(page.consent.history.map((h) => h.redaction_min)).toEqual([
      'none',
      'strip',
      'pseudonymize',
    ]);
    expect(page.consent.redaction_min).toBe('none');
  });

  it('is max(destination default, the export choice, the entity choice)', async () => {
    await c.ok(choose(alex.id, 'pseudonymize'), 201);
    // The export's own choice cannot go below the entity's.
    expect((await preview(reading, { redaction_profile: 'none' })).redaction_profile).toBe(
      'pseudonymize',
    );
    // A stricter choice wins over the entity's.
    expect((await preview(reading, { redaction_profile: 'strip' })).redaction_profile).toBe(
      'strip',
    );
    // So does a stricter destination default.
    const settings = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = settings;
    await c.ok(
      c.put('/api/settings', { ...doc, redaction_defaults: { clipboard: 'strip', file: 'none' } }),
    );
    expect((await preview()).redaction_profile).toBe('strip');
    await c.ok(c.put('/api/settings', doc));
  });

  it('keeps an explicit refusal as a block, whatever the choice says', async () => {
    await c.ok(c.post(`/api/entities/${alex.id}/consent`, { llm_export: false }), 201);
    const res = await c.post(`/api/readings/${reading}/bundle-preview`, {});
    expect(res.status).toBe(409);
    await c.ok(choose(alex.id, 'none'), 201);
    expect((await preview()).redaction_profile).toBe('none');
  });
});

describe('a client', () => {
  it('cannot be shown below pseudonymize: the route refuses none', async () => {
    const clara = await entity({
      type: 'person',
      name: 'Clara Client',
      aliases: ['Clara'],
      is_client: true,
    });
    const res = await choose(clara.id, 'none');
    expect(res.status).toBe(422);
    const body = (await res.json()) as {
      code: string;
      errors: { code: string; pointer: string }[];
    };
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.errors[0]).toMatchObject({
      code: 'REDACTION_MIN_TOO_LOW',
      pointer: '/body/redaction_min',
    });
  });

  it('is raised to pseudonymize when an entry became a client after choosing none', async () => {
    const dana = await entity({ type: 'person', name: 'Dana Dunn', aliases: ['Dana'] });
    await c.ok(choose(dana.id, 'none'), 201);
    const r = (
      await c.ok<ReadingDetail>(
        c.post('/api/readings', threeCard({ question: 'Is @Dana Dunn coming?' })),
        201,
      )
    ).reading.id;
    expect((await preview(r)).markdown).toContain('Dana Dunn');
    await c.ok(c.patch(`/api/entities/${dana.id}`, { is_client: true }));
    const after = await preview(r);
    expect(after.redaction_profile).toBe('pseudonymize');
    expect(after.markdown).not.toContain('Dana');
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${dana.id}`));
    expect(page.consent.redaction_min).toBe('pseudonymize');
  });
});

describe('the default for new people', () => {
  it('is none, can be set, and is validated', async () => {
    const before = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    expect(before.default_entity_redaction).toBe('none');
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = before;
    const saved = await c.ok<Record<string, unknown>>(
      c.put('/api/settings', { ...doc, default_entity_redaction: 'pseudonymize' }),
    );
    expect(saved.default_entity_redaction).toBe('pseudonymize');
    expect(
      (await c.ok<Record<string, unknown>>(c.get('/api/settings'))).default_entity_redaction,
    ).toBe('pseudonymize');
    const bad = await c.put('/api/settings', { ...doc, default_entity_redaction: 'everything' });
    expect(bad.status).toBe(422);
    // It only starts the form: nothing is recorded for people who already exist.
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${alex.id}`));
    expect(page.consent.redaction_min).toBe('none');
    // A PUT without the field keeps the stored value (N12); a stored document that never had it reads as none (schema default).
    const { default_entity_redaction: _d, ...old } = doc;
    const legacy = await c.ok<Record<string, unknown>>(c.put('/api/settings', old));
    expect(legacy.default_entity_redaction).toBe('pseudonymize');
  });
});
