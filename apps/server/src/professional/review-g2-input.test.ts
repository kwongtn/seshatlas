// M9 security review (slice G2): crafted input, a second user, the zip a client receives and the field key. Each block
// names its finding in docs/security-review.md ("M9 Professional"). The fee test is the regression test of G2: it fails
// with the old `v * 100` tolerance.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type CreatedInterpretation,
  type EntityView,
  newId,
  Problem,
  type ReadingDetail,
  type Settings,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backup } from '../backup/backup.js';
import { backend } from '../db/backend.js';
import { entities, exportRecords, users } from '../db/schema.js';
import { ALL_SCOPES, localToken } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { addMonths, retentionOf } from './retention.js';

const KEY = Buffer.alloc(32, 11);
const CONTACT = 'zq-g2-contact@canary.example';
let s: TestServer;
let c: TestClient;
let client: EntityView;
let feed: string;

async function problem(res: Response, status: number, code?: string) {
  const text = await res.text();
  expect([res.status, text.slice(0, 200)]).toEqual([status, expect.anything()]);
  const p = Problem.parse(JSON.parse(text));
  if (code) expect(p.code).toBe(code);
  return { p, text };
}
const SESSION = {
  duration_min: 50,
  mode: 'online',
  fee: 80,
  currency: 'MYR',
  booking_ref: null,
  client_visible_summary: 'a summary',
};
const session = (over: Record<string, unknown> = {}, fields: Record<string, unknown> = {}) =>
  c.post(
    '/api/readings',
    threeCard({
      kind: 'session',
      querent: { type: 'entity', id: client.id },
      session: { ...SESSION, ...fields },
      ...over,
    }),
  );
const settingsDoc = async () => {
  const {
    ics_feed_url: _f,
    providers: _p,
    updated_at: _u,
    ...doc
  } = await c.ok<Settings>(c.get('/api/settings'));
  return doc;
};
const putProfessional = (professional: unknown) =>
  settingsDoc().then((doc) => c.put('/api/settings', { ...doc, professional }));
const rawJson = (path: string, method: string, body: string) =>
  c.request(method, path, { body, headers: { 'content-type': 'application/json' } });

beforeAll(async () => {
  s = await testServer({ SESHATLAS_FIELD_KEY: KEY.toString('base64') });
  c = s.client;
  await c.setup();
  await c.ok(
    await putProfessional({
      enabled: true,
      practitioner_name: '<svg onload=alert(1)>',
      disclaimers: [],
    }),
  );
  client = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Gina Client', is_client: true }),
    201,
  );
  const { url } = await c.ok<{ url: string }>(c.post('/api/settings/ics-feed'));
  feed = new URL(url).pathname + new URL(url).search;
}, 60_000);
afterAll(() => s.close());

describe('G2: the fee takes every amount with two decimals', () => {
  it('accepts large amounts typed with two decimals (the old v * 100 tolerance refused 625682580.58)', async () => {
    for (const fee of [625682580.58, 641012878.94, 999999999.99, 1e9, 0.07, 12345678.9, 0]) {
      const r = await c.ok<ReadingDetail>(session({}, { fee }), 201);
      expect([fee, r.reading.session?.fee]).toEqual([fee, fee]);
    }
  });

  it('still refuses sub-cents, negatives, huge, non-numbers and a bad currency or duration', async () => {
    for (const fee of [0.001, 1.005, 10.999, -1, 1e9 + 0.01, '50', '1e3'])
      await problem(await session({}, { fee }), 422, 'VALIDATION_FAILED');
    // JSON.parse turns 1e999 into Infinity, which the schema refuses too
    const body = JSON.stringify(
      threeCard({ kind: 'session', querent: { type: 'entity', id: client.id } }),
    );
    const raw = body.replace(
      '"kind":"session"',
      `"kind":"session","session":{"mode":"online","fee":1e999}`,
    );
    await problem(await rawJson('/api/readings', 'POST', raw), 422, 'VALIDATION_FAILED');
    for (const f of [{ currency: 'usd' }, { currency: 'US' }, { currency: 'USDX' }])
      await problem(await session({}, f), 422, 'VALIDATION_FAILED');
    for (const duration_min of [0, 1441, 1.5, -5, '50'])
      await problem(await session({}, { duration_min }), 422, 'VALIDATION_FAILED');
    for (const extra of [{ surprise: 1 }, { ['__proto__']: { x: 1 } }])
      await problem(await session({}, extra), 422, 'VALIDATION_FAILED');
  });
});

describe('crafted input (attack list 8)', () => {
  it('refuses unknown and prototype keys in `client`, oversize notes and a retention outside 1 to 240', async () => {
    const patch = (client_body: string) =>
      rawJson(`/api/entities/${client.id}`, 'PATCH', `{"client":${client_body}}`);
    for (const body of [
      '{"surprise":"x"}',
      '{"__proto__":{"contact":"x"}}',
      '{"constructor":{"prototype":{"polluted":true}}}',
      `{"intake_notes":"${'n'.repeat(5001)}"}`,
      `{"referral_source":"${'r'.repeat(201)}"}`,
      `{"contact":"${'c'.repeat(501)}"}`,
      '{"purge_after_months":0}',
      '{"purge_after_months":241}',
      '{"purge_after_months":1.5}',
      '{"purge_after_months":"12"}',
      '{"preferred_language":"<script>"}',
      '{"preferred_language":"en-"}',
    ]) {
      const { text } = await problem(await patch(body), 422, 'VALIDATION_FAILED');
      // a refusal names a pointer and a rule, never the value it refused
      for (const echo of ['n'.repeat(30), 'r'.repeat(30), 'c'.repeat(30), '<script>'])
        expect(text).not.toContain(echo);
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).contact).toBeUndefined();
    const edge = await c.ok<EntityView>(
      patch(`{"intake_notes":"${'n'.repeat(5000)}","purge_after_months":240}`),
    );
    expect(edge.client?.purge_after_months).toBe(240);
    await c.ok(c.patch(`/api/entities/${client.id}`, { client: null }));
  });

  it('keeps the disclaimers library inside its limits and shows HTML in a title as the text it is', async () => {
    const one = (over: Record<string, unknown>) => ({
      id: 'one',
      title: 'T',
      body: 'B',
      in_reports: true,
      ...over,
    });
    const put = (disclaimers: unknown[]) =>
      putProfessional({ enabled: true, practitioner_name: null, disclaimers });
    for (const bad of [
      Array.from({ length: 11 }, (_, i) => one({ id: `d${i}` })),
      [one({}), one({})],
      [one({ id: '__proto__' })],
      [one({ id: 'Not-A-Slug' })],
      [one({ id: 'a_b' })],
      [one({ id: 'x'.repeat(41) })],
      [one({ title: 'x'.repeat(121) })],
      [one({ body: 'x'.repeat(2001) })],
      [one({ title: '  ' })],
      [{ ...one({}), extra: 1 }],
    ])
      await problem(await put(bad), 422, 'VALIDATION_FAILED');
    const html = '<img src=x onerror=alert(1)> & "q"';
    await c.ok(await put([one({ title: html, body: html })]));
    const back = await c.ok<Settings>(c.get('/api/settings'));
    expect(back.professional?.disclaimers[0]?.title).toBe(html); // stored as typed, escaped where it is drawn
    await c.ok(await put([]));
  });

  it('refuses a consent text past 20000 characters or without words, and records the longest allowed one', async () => {
    await problem(
      await c.post('/api/consent-texts', { title: 'T', body: 'x'.repeat(20_001) }),
      422,
    );
    await problem(await c.post('/api/consent-texts', { title: 'T', body: '   ' }), 422);
    await problem(await c.post('/api/consent-texts', { title: 'T', body: 'ok', extra: 1 }), 422);
    const ok = await c.post('/api/consent-texts', { title: 'T', body: 'g2-'.padEnd(20_000, 'x') });
    expect(ok.status).toBe(201);
  });
});

describe('the calendar feed carries nothing a person typed (attack list 8)', () => {
  it('keeps line breaks and calendar syntax in the name, question, booking reference and summary out of the feed', async () => {
    const evil =
      'x\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nSUMMARY:g2-injected\r\nATTACH:http://evil.example/';
    const named = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: `Ines ${evil.replace(/[\r\n]/g, ' ')}`,
        is_client: true,
      }),
      201,
    );
    const made = await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          kind: 'session',
          question: evil,
          querent: { type: 'entity', id: named.id },
          session: { ...SESSION, booking_ref: evil, client_visible_summary: evil },
        }),
      ),
      201,
    );
    const text = await (await s.newClient().get(feed)).text();
    expect(text).not.toContain('g2-injected');
    expect(text).not.toContain('evil.example');
    expect(text).not.toContain('ATTACH');
    expect(text).toContain(`UID:${made.reading.id}@seshatlas-session`);
    // every line is a known property of the fixed template
    for (const line of text.split('\r\n').filter((l) => l && !l.startsWith(' ')))
      expect(line, line).toMatch(
        /^(BEGIN|END|VERSION|PRODID|CALSCALE|METHOD|X-WR-CALNAME|UID|DTSTAMP|DTSTART|DTEND|SUMMARY|DESCRIPTION|URL|TRANSP):/,
      );
    const begins = text.split('BEGIN:VEVENT').length - 1;
    const ends = text.split('END:VEVENT').length - 1;
    expect(begins).toBe(ends);
  });
});

describe('a second user (MU readiness, contract 9)', () => {
  it('cannot be named as a querent, cited in a report or reach the first user’s audit and exports', async () => {
    const eve = newId();
    await s.ctx.db.exec(
      s.ctx.db
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    const owned = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Eve Client', is_client: true }),
      201,
    );
    await s.ctx.db.exec(s.ctx.db.update(entities).set({ user_id: eve }).where(eqId(owned.id)));
    // a session for a client who belongs to someone else: the same refusal as for an id that does not exist
    const foreign = await problem(
      await session({ querent: { type: 'entity', id: owned.id } }),
      422,
    );
    const missing = await problem(await session({ querent: { type: 'entity', id: newId() } }), 422);
    expect(foreign.p.code).toBe(missing.p.code);
    expect(foreign.text).not.toContain('Eve');

    // an accepted interpretation of someone else's reading cannot go into my report: 422, as for an unknown id
    const mine = (await c.ok<ReadingDetail>(await session(), 201)).reading.id;
    const theirs = (await c.ok<ReadingDetail>(await session(), 201)).reading.id;
    const spy = (
      await c.ok<CreatedInterpretation>(
        c.post(`/api/readings/${theirs}/interpretations`, {
          channel: 'manual',
          body_markdown: 'g2-eve-secret',
        }),
        201,
      )
    ).interpretation.id;
    const ask = (id: string) =>
      c.post(`/api/readings/${mine}/reports`, {
        interpretation_ids: [id],
        include_followups: false,
        include_fee: false,
        disclaimer_ids: [],
      });
    const a = await problem(await ask(spy), 422, 'INTERPRETATION_NOT_ACCEPTED');
    const b = await problem(await ask(newId()), 422, 'INTERPRETATION_NOT_ACCEPTED');
    expect(a.text).not.toContain('g2-eve-secret');
    expect(a.p.code).toBe(b.p.code);

    // another user's export record that names my client is not in my client's timeline
    await s.ctx.db.exec(
      s.ctx.db.insert(exportRecords).values({
        id: newId(),
        user_id: eve,
        reading_id: null,
        reading_revision: null,
        entity_ids: [client.id],
        variant: 'full',
        redaction_profile: 'pseudonymize',
        destination: 'mcp:eve-app',
        bundle_hash: `sha256:${'0'.repeat(64)}`,
        bytes: 1,
        created_at: '2026-10-31T09:00:00+08:00',
      }),
    );
    const page = await c.ok<{ items: { actor: string }[] }>(
      c.get(`/api/entities/${client.id}/audit`),
    );
    expect(JSON.stringify(page)).not.toContain('eve-app');
    const zip = unzipSync(
      new Uint8Array(
        await (await c.get(`/api/entities/${client.id}/subject-export`)).arrayBuffer(),
      ),
    );
    expect(Buffer.from(zip['audit.csv'] ?? []).toString('utf8')).not.toContain('eve-app');
    await s.ctx.db.exec(
      s.ctx.db.delete(exportRecords).where(eq(exportRecords.destination, 'mcp:eve-app')),
    );
  });
});

describe('the subject zip holds only names this code made (attack list 5)', () => {
  it('has entry names from ids and hashes alone, whatever the client is called, and refuses a bearer token', async () => {
    const hostile = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: '../../etc/passwd',
        aliases: ['..\\..\\evil', '</title><script>alert(1)</script>'],
        is_client: true,
      }),
      201,
    );
    const r = await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          kind: 'session',
          question: '../../etc/passwd ../x',
          querent: { type: 'entity', id: hostile.id },
          session: { ...SESSION, client_visible_summary: '"><img src=x onerror=alert(1)>' },
        }),
      ),
      201,
    );
    const i = (
      await c.ok<CreatedInterpretation>(
        c.post(`/api/readings/${r.reading.id}/interpretations`, {
          channel: 'manual',
          body_markdown: '<script>1</script>',
        }),
        201,
      )
    ).interpretation.id;
    await c.ok(
      c.post(`/api/readings/${r.reading.id}/reports`, {
        interpretation_ids: [i],
        include_followups: false,
        include_fee: false,
        disclaimer_ids: [],
      }),
      201,
    );
    const res = await c.get(`/api/entities/${hostile.id}/subject-export`);
    expect(res.status).toBe(200);
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const names = Object.keys(files);
    expect(names.length).toBeGreaterThan(4);
    for (const n of names)
      expect(n, n).toMatch(
        /^(README\.txt|client\.yaml|audit\.csv|consent-texts\/v\d+\.md|readings\/[0-9a-f-]{36}\.(md|yaml)|reports\/[0-9a-f-]{36}\.html|attachments\/[0-9a-f]{64}\.[a-z0-9]{2,5})$/,
      );
    const html = Buffer.from(
      files[names.find((n) => n.startsWith('reports/')) ?? ''] ?? [],
    ).toString('utf8');
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/<(script|img|svg)/i); // the same words are there, as escaped text
    expect(html.match(/<\/title>/g)).toHaveLength(1);
    // a bearer token (an MCP or OAuth app) is not a session: nothing is exported for it
    const t = await localToken(c, {
      scopes: ALL_SCOPES,
      redaction_profile: 'none',
      can_see_clients: true,
    });
    const viaToken = await s.app.request(`/api/entities/${hostile.id}/subject-export`, {
      headers: { authorization: `Bearer ${t.token}`, origin: 'http://localhost' },
    });
    expect(viaToken.status).toBe(401);
    await viaToken.arrayBuffer();
  });
});

describe('retention dates (attack list 7)', () => {
  it('clamps the day at the end of a month and on a leap day', () => {
    expect(addMonths('2024-02-29', 12)).toBe('2025-02-28');
    expect(addMonths('2024-02-29', 48)).toBe('2028-02-29');
    expect(addMonths('2026-12-31', 2)).toBe('2027-02-28');
    expect(addMonths('2026-05-31', 1)).toBe('2026-06-30');
    expect(addMonths('2026-12-31', 240)).toBe('2046-12-31');
  });

  it('decides "today" and the reference day in the owner’s zone, not in UTC', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Zone Edge',
        is_client: true,
        client: { purge_after_months: 10 },
      }),
      201,
    );
    // 2026-01-01 00:30 in Kuala Lumpur is still 2025-12-31 in UTC: the reference day is the 1st, so the review day is 2026-11-01
    await s.ctx.db.exec(
      s.ctx.db.update(entities).set({ created_at: '2026-01-01T00:30:00+08:00' }).where(eqId(e.id)),
    );
    const owner = (
      await s.ctx.db.row(s.ctx.db.select({ u: entities.user_id }).from(entities).where(eqId(e.id)))
    )?.u as string;
    const due = async (ms: number) =>
      (await retentionOf(s.ctx, owner, ms)).due.find((r) => r.entity_id === e.id)?.due_on;
    const upcoming = async (ms: number) =>
      (await retentionOf(s.ctx, owner, ms)).upcoming.find((r) => r.entity_id === e.id)?.due_on;
    // 23:30 on 31 October in Kuala Lumpur (15:30 UTC): not yet; 00:30 on 1 November there (16:30 UTC, still 31 October in UTC): due
    expect(await due(Date.parse('2026-10-31T15:30:00Z'))).toBeUndefined();
    expect(await upcoming(Date.parse('2026-10-31T15:30:00Z'))).toBe('2026-11-01');
    expect(await due(Date.parse('2026-10-31T16:30:00Z'))).toBe('2026-11-01');
    // looking never changes anything
    expect(
      (await s.ctx.db.row(s.ctx.db.select({ c: entities.client }).from(entities).where(eqId(e.id))))
        ?.c?.purge_after_months,
    ).toBe(10);
  });
});

describe('the field key (attack list 4)', () => {
  // the database pages, the WAL and `backup()` are SQLite files; on PostgreSQL the portable dump is the backup
  it.skipIf(backend === 'pg')(
    'is in no database page, no WAL and no backup, and neither is the plaintext contact',
    async () => {
      await c.ok(c.patch(`/api/entities/${client.id}`, { client: { contact: CONTACT } }));
      const stored = (await c.ok<{ entity: EntityView }>(c.get(`/api/entities/${client.id}`)))
        .entity;
      expect(stored.client?.contact).toBe(CONTACT); // the owner reads it decrypted
      const dir = join(s.dir, 'g2-backup');
      const made = await backup(s.ctx, dir, { gzip: false });
      const file = join(s.dir, 'db.sqlite');
      const needles = [
        CONTACT,
        KEY.toString('base64'),
        KEY.toString('base64').replace(/=+$/, ''),
        KEY.toString('hex'),
        KEY.toString('latin1'),
      ];
      for (const path of [file, `${file}-wal`, made.path]) {
        const bytes = await readFile(path).catch(() => Buffer.alloc(0));
        for (const n of needles)
          expect([path, n.slice(0, 8), bytes.includes(n)]).toEqual([path, n.slice(0, 8), false]);
      }
      // what is stored is the envelope, and two writes of the same text differ (a fresh IV each time)
      const a = (
        await s.ctx.db.row(
          s.ctx.db.select({ c: entities.client }).from(entities).where(eqId(client.id)),
        )
      )?.c;
      await c.ok(c.patch(`/api/entities/${client.id}`, { client: { contact: CONTACT } }));
      const b = (
        await s.ctx.db.row(
          s.ctx.db.select({ c: entities.client }).from(entities).where(eqId(client.id)),
        )
      )?.c;
      expect(a?.contact).toMatch(/^enc:v1:[A-Za-z0-9+/]+=*$/);
      expect(a?.contact).not.toBe(b?.contact);
    },
  );

  it('answers 409 without echoing the contact when the server has no key', async () => {
    const bare = await testServer();
    try {
      await bare.client.setup();
      const res = await bare.client.post('/api/entities', {
        type: 'person',
        name: 'Keyless Client',
        is_client: true,
        client: { contact: CONTACT },
      });
      const { text } = await problem(res, 409, 'FIELD_KEY_REQUIRED');
      expect(text).not.toContain(CONTACT);
      expect(text).toContain('SESHATLAS_FIELD_KEY');
    } finally {
      await bare.close();
    }
  });
});

const eqId = (id: string) => eq(entities.id, id);
