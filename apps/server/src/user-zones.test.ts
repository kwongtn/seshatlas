// sqlite-only: raw SQLite handle (sqliteClient)
// MU.3 (contract 3.8): a stamp written on behalf of a person, by a store or a job with no request in hand, is in that
// person's zone, not the instance's. Two accounts in two zones (neither is the instance's) do the same things at the same
// instant; every `created_at`, `updated_at` and `deleted_at` of their rows is then read back from the database.
import type { EntityView, ReadingDetail, Settings } from '@seshatlas/core';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sqliteClient } from './db/sqlite.js';
import { audit } from './jobs/audit.js';
import { recordAudit } from './oauth/audit.js';
import { type TestClient, type TestServer, testServer, threeCard } from './test/harness.js';
import { instanceTz, userNow } from './time.js';

// The harness clock is 2026-10-31T09:48:00Z; the instance zone is Kuala Lumpur (+08:00).
const BEA = { tz: 'America/Los_Angeles', at: '2026-10-31T02:48:00-07:00' };
const CARL = { tz: 'Asia/Kolkata', at: '2026-10-31T15:18:00+05:30' };

let s: TestServer;
let bea: TestClient & { userId: string };
let carl: TestClient & { userId: string };
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
  bea = await s.addUser({ name: 'Bea', tz: BEA.tz });
  carl = await s.addUser({ name: 'Carl', tz: CARL.tz });
});
afterEach(() => s.close());

/** Every created_at, updated_at and deleted_at of the rows of one account, from every table that has a `user_id`. */
function stampsOf(userId: string) {
  const raw = sqliteClient(s.ctx.db);
  const found: { table: string; column: string; value: string }[] = [];
  for (const { name } of raw
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all() as {
    name: string;
  }[]) {
    const columns = (raw.prepare(`PRAGMA table_info("${name}")`).all() as { name: string }[]).map(
      (c) => c.name,
    );
    if (!columns.includes('user_id')) continue;
    for (const column of ['created_at', 'updated_at', 'deleted_at'])
      if (columns.includes(column))
        for (const r of raw
          .prepare(
            `SELECT "${column}" AS v FROM "${name}" WHERE user_id = ? AND "${column}" IS NOT NULL`,
          )
          .all(userId) as { v: string }[])
          found.push({ table: name, column, value: r.v });
  }
  return found;
}

const PNG = () =>
  sharp({ create: { width: 4, height: 4, channels: 3, background: '#808080' } })
    .png()
    .toBuffer();

/** What one person does: a thing of every kind a person's rows come from, the same for both. */
async function act(c: TestClient, zone: { tz: string; at: string }) {
  const { tz, at: occurred_at } = zone;
  const entity = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Pat' }),
    201,
  );
  await c.ok(c.patch(`/api/entities/${entity.id}`, { summary: 'Changed.' }));
  const client = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Clara Client', is_client: true }),
    201,
  );
  const made = await c.ok<ReadingDetail>(
    c.post('/api/readings', threeCard({ tz, occurred_at })),
    201,
  );
  const id = made.reading.id;
  const f = new FormData();
  f.set('file', new File([new Uint8Array(await PNG())], 'p.png', { type: 'image/png' }));
  await c.ok(c.request('POST', `/api/readings/${id}/attachments`, { form: f }), 201);
  await c.ok(
    c.post(`/api/readings/${id}/exports`, {
      destination: 'clipboard',
      format: 'markdown',
      redaction_profile: 'none',
    }),
    201,
  );
  await c.ok(
    c.put('/api/annotations', {
      kind: 'card',
      pack_id: 'rws-1909',
      ref: 'major-00',
      locale: null,
      name: 'My Fool',
    }),
  );
  await c.ok(c.post('/api/consent-texts', { title: 'Terms', body: 'Plain terms.' }), 201);
  const kase = await c.ok<{ id: string }>(c.post('/api/rectify/cases', { title: 'A case' }), 201);
  await c.ok(c.patch(`/api/rectify/cases/${kase.id}`, { title: 'A better title' }));
  // A report needs a session reading of a client, and the professional section on.
  const cur = await c.ok<Settings & Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _f, providers: _p, updated_at: _u, ...rest } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...rest,
      professional: { enabled: true, practitioner_name: 'P', disclaimers: [] },
    }),
  );
  const session = await c.ok<ReadingDetail>(
    c.post(
      '/api/readings',
      threeCard({
        tz,
        occurred_at,
        kind: 'session',
        querent: { type: 'entity', id: client.id },
        session: {
          duration_min: 45,
          mode: 'online',
          fee: 10,
          currency: 'MYR',
          client_visible_summary: 'Take it slowly.',
        },
      }),
    ),
    201,
  );
  await c.ok(
    c.post(`/api/readings/${session.reading.id}/reports`, {
      interpretation_ids: [],
      include_followups: false,
      include_fee: false,
    }),
    201,
  );
  await c.ok(c.delete(`/api/readings/${id}`)); // deleted_at
}

describe('rows are stamped in the zone of the person they belong to', () => {
  it('two accounts in two zones, the same instant, every table they reach', async () => {
    await act(bea, BEA);
    await act(carl, CARL);
    // Jobs and the OAuth store write audit rows for a person with no request: the same rule.
    await audit(s.ctx, {
      userId: bea.userId,
      actor: 'system',
      action: 'retention.due',
      target_type: 'retention',
      details: {},
    });
    await recordAudit(s.ctx, s.ctx.db, {
      userId: carl.userId,
      actor: 'user',
      action: 'oauth.test',
      targetType: 'client',
    });
    for (const [who, zone] of [
      [bea, BEA],
      [carl, CARL],
    ] as const) {
      const stamps = stampsOf(who.userId);
      const tables = new Set(stamps.map((x) => x.table));
      for (const t of [
        'readings',
        'entities',
        'attachments',
        'export_records',
        'audit_events',
        'consent_texts',
        'reports',
        'rectification_cases',
        'user_annotations',
      ])
        expect(tables, `${t} of ${zone.tz}`).toContain(t);
      for (const x of stamps)
        expect(x.value, `${x.table}.${x.column} of ${zone.tz}`).toMatch(
          new RegExp(`${zone.at.slice(-6).replace('+', '\\+')}$`),
        );
      expect(stamps.some((x) => x.value === zone.at)).toBe(true);
    }
  });

  it('userNow reads the person, falls back to the instance, and follows a change of zone', async () => {
    expect(await userNow(s.ctx, bea.userId)).toBe(BEA.at);
    expect(await userNow(s.ctx, carl.userId)).toBe(CARL.at);
    expect(await userNow(s.ctx, null)).toBe('2026-10-31T17:48:00+08:00');
    expect(await userNow(s.ctx, 'nobody')).toBe('2026-10-31T17:48:00+08:00');
    expect(await instanceTz(s.ctx)).toBe('Asia/Kuala_Lumpur');
    const cur = await bea.ok<Settings & Record<string, unknown>>(bea.get('/api/settings'));
    const { ics_feed_url: _f, providers: _p, updated_at: _u, ...rest } = cur;
    await bea.ok(bea.put('/api/settings', { ...rest, tz: 'Europe/Paris' }));
    expect(await userNow(s.ctx, bea.userId)).toBe('2026-10-31T10:48:00+01:00');
    expect(await instanceTz(s.ctx)).toBe('Asia/Kuala_Lumpur'); // a member's zone never moves the instance's
  });
});
