// MU.0a triage (docs/security-review.md "MU.0 triage", G10 of the M9 review): rows of ANOTHER user that name my entity id.
// No API path can write such a row (an export names only the caller's entities), so each test inserts one by hand, as
// attachments.test.ts does for a second `users` row. Both tests fail without the user filter.
import { type EntityDetail, type EntityView, newId, shortId } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, exportRecords, users } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let mine: string;
let eve: string;

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  mine = (await c.ok<EntityView>(c.post('/api/entities', { type: 'person', name: 'Anna' }), 201))
    .id;
  eve = newId();
  await s.ctx.db.exec(
    s.ctx.db
      .insert(users)
      .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
  );
}, 60_000);
afterAll(() => s.close());

const foreignExport = async (id: string, entityIds: string[]) =>
  await s.ctx.db.exec(
    s.ctx.db.insert(exportRecords).values({
      id,
      user_id: eve,
      reading_id: null,
      reading_revision: null,
      entity_ids: entityIds,
      variant: 'minimal',
      redaction_profile: 'none',
      destination: 'clipboard',
      bundle_hash: 'sha256:eve',
      bytes: 1,
      prompt_ref: null,
      chart_ref: null,
      created_at: '2026-11-19T10:00:00+08:00',
    }),
  );

describe('MU.0a: the person page lists only my own exports', () => {
  it('shows no export record of another user', async () => {
    const recordId = newId();
    await foreignExport(recordId, [mine]);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${mine}`));
    expect(page.left_system.exports.map((e) => e.id)).not.toContain(recordId);
    expect(page.left_system.exports).toEqual([]);
  });

  it('shows no entity.export audit row of another user', async () => {
    const auditId = newId();
    await s.ctx.db.exec(
      s.ctx.db.insert(auditEvents).values({
        id: auditId,
        user_id: eve,
        actor: 'user',
        action: 'entity.export',
        target_type: 'entity',
        target_id: mine,
        details: { readings: 9, attachments: 9, bytes: 999 },
        created_at: '2026-11-19T10:00:00+08:00',
      }),
    );
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${mine}`));
    expect(page.left_system.entity_exports.map((e) => e.id)).not.toContain(auditId);
    expect(page.left_system.entity_exports).toEqual([]);
  });
});

describe('MU.0a: purging my entity leaves another user’s export record alone', () => {
  it('does not rewrite a foreign record that names the purged id', async () => {
    const id = (
      await c.ok<EntityView>(c.post('/api/entities', { type: 'person', name: 'Bertha' }), 201)
    ).id;
    const recordId = newId();
    await foreignExport(recordId, [id, 'other-id']);
    await c.ok(c.delete(`/api/entities/${id}`));
    await c.ok(
      c.post(`/api/entities/${id}/purge`, {
        confirm: shortId(id),
        replace_with: 'anonymous',
        scrub: { mentions: false, plain_names: false },
      }),
    );
    const row = await s.ctx.db.row(
      s.ctx.db.select().from(exportRecords).where(eq(exportRecords.id, recordId)),
    );
    expect(row?.entity_ids).toEqual([id, 'other-id']);
  });
});
