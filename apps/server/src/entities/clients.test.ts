// M9 clients and the consent flow (SPEC §13, docs/handoffs/m9-contracts.md D4 to D8, sections 3 and 4): the `client`
// fields of an entity (contact encrypted, key by key merge, the 409 and 422 rules, a locked contact), consent texts and
// the consent record that cites a version and a channel. Every new route is scoped by uid.
import { createHash } from 'node:crypto';
import type {
  ConsentTextView,
  EntityConsentState,
  EntityDetail,
  EntityView,
  RouteResponse,
} from '@seshatlas/core';
import { newId } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, consentTexts, entities, users } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

const KEY = Buffer.alloc(32, 7).toString('base64');
const CONTACT = 'zq-contact-7f3a@canary.example +60 12 000 1111';
const INTAKE = 'zq-intake-9c1d: afraid of the dark';
const REFERRAL = 'zq-referral-2b8e (a friend)';

let s: TestServer;
let c: TestClient;
let bare: TestServer; // no SESHATLAS_FIELD_KEY
beforeAll(async () => {
  s = await testServer({ SESHATLAS_FIELD_KEY: KEY });
  c = s.client;
  await c.setup();
  bare = await testServer();
  await bare.client.setup();
}, 60_000);
afterAll(async () => {
  await s.close();
  await bare.close();
});

async function problem(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get('content-type')).toMatch(/^application\/problem\+json/);
  const body = (await res.json()) as {
    code: string;
    errors?: { code: string; pointer?: string }[];
  };
  expect(body.code).toBe(code);
  return body;
}

const person = (cl: TestClient, body: Record<string, unknown>) =>
  cl.ok<EntityView>(cl.post('/api/entities', { type: 'person', ...body }), 201);
const entityOf = async (cl: TestClient, id: string) =>
  (await cl.ok<EntityDetail>(cl.get(`/api/entities/${id}`))).entity;
const storedClient = async (srv: TestServer, id: string) =>
  (
    await srv.ctx.db.row(
      srv.ctx.db.select({ client: entities.client }).from(entities).where(eq(entities.id, id)),
    )
  )?.client;
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

describe('client fields', () => {
  it('creates a client with an encrypted contact and shows it decrypted to the owner', async () => {
    const e = await person(c, {
      name: 'Clara Client',
      is_client: true,
      client: {
        contact: CONTACT,
        preferred_language: 'zh-CN',
        intake_notes: INTAKE,
        referral_source: REFERRAL,
        purge_after_months: 24,
      },
    });
    expect(e.client).toEqual({
      contact: CONTACT,
      contact_locked: false,
      preferred_language: 'zh-CN',
      intake_notes: INTAKE,
      referral_source: REFERRAL,
      purge_after_months: 24,
    });
    const stored = await storedClient(s, e.id);
    expect(stored?.contact).toMatch(/^enc:v1:/);
    expect(JSON.stringify(stored)).not.toContain('zq-contact');
    expect((await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`))).entity.client).toEqual(
      e.client,
    );
    // The list holds no client fields at all.
    const list = await c.ok<RouteResponse<'GET /api/entities'>>(c.get('/api/entities'));
    expect(JSON.stringify(list)).not.toMatch(/zq-(contact|intake|referral)/);
    expect(list.items.every((i) => !('client' in i))).toBe(true);
  });

  it('a person without client fields has client null', async () => {
    const e = await person(c, { name: 'Plain Person' });
    expect(e.client).toBeNull();
    const k = await person(c, { name: 'Kai Client', is_client: true });
    expect(k.client).toBeNull();
  });

  it('merges key by key: absent keeps, a value replaces, null clears, client null clears all', async () => {
    const e = await person(c, {
      name: 'Mara Merge',
      is_client: true,
      client: { contact: CONTACT, intake_notes: INTAKE },
    });
    const before = (await storedClient(s, e.id))?.contact;
    const a = await c.ok<EntityView>(
      c.patch(`/api/entities/${e.id}`, { client: { referral_source: REFERRAL } }),
    );
    expect(a.client).toMatchObject({
      contact: CONTACT,
      intake_notes: INTAKE,
      referral_source: REFERRAL,
    });
    expect((await storedClient(s, e.id))?.contact).toBe(before); // untouched ciphertext
    const b = await c.ok<EntityView>(
      c.patch(`/api/entities/${e.id}`, { client: { contact: null, intake_notes: 'new notes' } }),
    );
    expect(b.client).toMatchObject({
      contact: null,
      contact_locked: false,
      intake_notes: 'new notes',
      referral_source: REFERRAL,
    });
    // a patch that does not mention `client` leaves it alone
    await c.ok(c.patch(`/api/entities/${e.id}`, { summary: 'hello' }));
    expect((await storedClient(s, e.id))?.referral_source).toBe(REFERRAL);
    const gone = await c.ok<EntityView>(c.patch(`/api/entities/${e.id}`, { client: null }));
    expect(gone.client).toBeNull();
    expect(await storedClient(s, e.id)).toBeNull();
  });

  it('refuses client details for a person who is not a client (422 CLIENT_REQUIRED)', async () => {
    await problem(
      await c.post('/api/entities', {
        type: 'person',
        name: 'No Client',
        client: { intake_notes: 'x' },
      }),
      422,
      'CLIENT_REQUIRED',
    );
    const e = await person(c, { name: 'Not A Client' });
    await problem(
      await c.patch(`/api/entities/${e.id}`, { client: { intake_notes: INTAKE } }),
      422,
      'CLIENT_REQUIRED',
    );
    // flipping the flag off and sending details in the same patch is the same mistake
    const k = await person(c, { name: 'Flip Client', is_client: true });
    await problem(
      await c.patch(`/api/entities/${k.id}`, { is_client: false, client: { intake_notes: 'x' } }),
      422,
      'CLIENT_REQUIRED',
    );
    expect((await storedClient(s, e.id)) ?? null).toBeNull();
  });

  it('will not drop the client flag while details remain (409 CLIENT_DATA_PRESENT)', async () => {
    const e = await person(c, {
      name: 'Dana Data',
      is_client: true,
      client: { intake_notes: INTAKE },
    });
    await problem(
      await c.patch(`/api/entities/${e.id}`, { is_client: false }),
      409,
      'CLIENT_DATA_PRESENT',
    );
    expect((await entityOf(c, e.id)).is_client).toBe(true);
    const off = await c.ok<EntityView>(
      c.patch(`/api/entities/${e.id}`, { is_client: false, client: null }),
    );
    expect(off).toMatchObject({ is_client: false, client: null });
    // a client without details can lose the flag directly
    const k = await person(c, { name: 'Bare Client', is_client: true });
    expect(
      (await c.ok<EntityView>(c.patch(`/api/entities/${k.id}`, { is_client: false }))).is_client,
    ).toBe(false);
  });

  it('rejects unknown or invalid client keys as validation errors', async () => {
    const e = await person(c, { name: 'Vera Valid', is_client: true });
    for (const client of [
      { nope: 1 },
      { purge_after_months: 0 },
      { purge_after_months: 241 },
      { intake_notes: '' },
    ])
      await problem(await c.patch(`/api/entities/${e.id}`, { client }), 422, 'VALIDATION_FAILED');
  });

  it('answers 409 FIELD_KEY_REQUIRED without a key, naming the setting and never the contact', async () => {
    const b = bare.client;
    const res = await b.post('/api/entities', {
      type: 'person',
      name: 'Keyless Client',
      is_client: true,
      client: { contact: CONTACT },
    });
    const p = await problem(res.clone(), 409, 'FIELD_KEY_REQUIRED');
    const text = JSON.stringify(p);
    expect(text).toContain('SESHATLAS_FIELD_KEY');
    expect(text).not.toContain('zq-contact');
    // nothing was written
    expect((await b.ok<{ items: unknown[] }>(b.get('/api/entities'))).items).toHaveLength(0);
    // the other client fields do not need the key, and a contact can still be cleared
    const k = await person(b, {
      name: 'Keyless Client',
      is_client: true,
      client: { intake_notes: INTAKE },
    });
    expect(k.client).toMatchObject({ contact: null, contact_locked: false, intake_notes: INTAKE });
    await problem(
      await b.patch(`/api/entities/${k.id}`, { client: { contact: CONTACT } }),
      409,
      'FIELD_KEY_REQUIRED',
    );
    expect(
      (await b.ok<EntityView>(b.patch(`/api/entities/${k.id}`, { client: { contact: null } })))
        .client,
    ).toMatchObject({ contact: null });
  });

  it('shows a contact it cannot open as locked, never as a 500, and keeps the ciphertext', async () => {
    const e = await person(c, {
      name: 'Lena Locked',
      is_client: true,
      client: { contact: CONTACT, intake_notes: INTAKE },
    });
    const good = await storedClient(s, e.id);
    if (!good) throw new Error('no client');
    // damaged value
    const tampered = { ...good, contact: `${good.contact?.slice(0, -4)}AAAA` };
    await s.ctx.db.exec(
      s.ctx.db.update(entities).set({ client: tampered }).where(eq(entities.id, e.id)),
    );
    const damaged = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(damaged.entity.client).toMatchObject({
      contact: null,
      contact_locked: true,
      intake_notes: INTAKE,
    });
    expect(JSON.stringify(damaged)).not.toContain('zq-contact');
    // a form that shows the locked contact as empty sends only the other keys: the stored value stays
    await c.ok(c.patch(`/api/entities/${e.id}`, { client: { intake_notes: 'edited' } }));
    expect((await storedClient(s, e.id))?.contact).toBe(tampered.contact);
    // no key at all
    const k = await person(bare.client, { name: 'Nora NoKey', is_client: true });
    await bare.ctx.db.exec(
      bare.ctx.db
        .update(entities)
        .set({ client: { ...tampered, contact: good.contact } })
        .where(eq(entities.id, k.id)),
    );
    expect((await entityOf(bare.client, k.id)).client).toMatchObject({
      contact: null,
      contact_locked: true,
    });
  });

  it('404s for another user’s client, with no canary in any list (M9: scoped by uid)', async () => {
    const e = await person(c, {
      name: 'Eve’s Client',
      is_client: true,
      client: { contact: CONTACT, intake_notes: INTAKE, referral_source: REFERRAL },
    });
    const eve = newId();
    await s.ctx.db.exec(
      s.ctx.db
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await s.ctx.db.exec(
      s.ctx.db.update(entities).set({ user_id: eve }).where(eq(entities.id, e.id)),
    );
    const missing = await problem(await c.get(`/api/entities/${newId()}`), 404, 'NOT_FOUND');
    const foreign = await problem(await c.get(`/api/entities/${e.id}`), 404, 'NOT_FOUND');
    expect(foreign).toEqual(missing);
    await problem(
      await c.patch(`/api/entities/${e.id}`, { client: { intake_notes: 'mine now' } }),
      404,
      'NOT_FOUND',
    );
    await problem(await c.patch(`/api/entities/${e.id}`, { client: null }), 404, 'NOT_FOUND');
    await problem(
      await c.post(`/api/entities/${e.id}/consent`, { llm_export: true }),
      404,
      'NOT_FOUND',
    );
    const list = await c.get('/api/entities?deleted=exclude');
    expect(await list.text()).not.toContain('Eve’s Client');
    expect((await storedClient(s, e.id))?.intake_notes).toBe(INTAKE); // the foreign patch wrote nothing
  });
});

const setProfessional = async (cl: TestClient, enabled: boolean) => {
  const settings = await cl.ok<Record<string, unknown>>(cl.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = settings;
  await cl.ok(
    cl.put('/api/settings', {
      ...doc,
      professional: { enabled, practitioner_name: null, disclaimers: [] },
    }),
  );
};

describe('consent texts', () => {
  it('writes versions from 1, newest first, with the hash of the body', async () => {
    const empty = await c.ok<{ items: ConsentTextView[] }>(c.get('/api/consent-texts'));
    expect(empty.items).toEqual([]);
    const v1 = await c.ok<ConsentTextView>(
      c.post('/api/consent-texts', { title: 'Terms', body: 'I agree to share with an AI.' }),
      201,
    );
    expect(v1).toMatchObject({ version: 1, title: 'Terms', body: 'I agree to share with an AI.' });
    expect(v1.text_hash).toBe(sha256('I agree to share with an AI.'));
    await problem(
      await c.post('/api/consent-texts', {
        title: 'Renamed',
        body: 'I agree to share with an AI.',
      }),
      409,
      'CONSENT_TEXT_UNCHANGED',
    );
    const v2 = await c.ok<ConsentTextView>(
      c.post('/api/consent-texts', { title: 'Terms', body: 'Changed terms.' }),
      201,
    );
    expect(v2.version).toBe(2);
    // the same body as an older version (not the newest) is a new version
    const v3 = await c.ok<ConsentTextView>(
      c.post('/api/consent-texts', { title: 'Terms', body: 'I agree to share with an AI.' }),
      201,
    );
    expect(v3).toMatchObject({ version: 3, text_hash: v1.text_hash });
    const list = await c.ok<{ items: ConsentTextView[] }>(c.get('/api/consent-texts'));
    expect(list.items.map((t) => t.version)).toEqual([3, 2, 1]);
    expect(list.items[2]?.body).toBe('I agree to share with an AI.');
    const audits = await s.ctx.db.rows(
      s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'consent_text.create')),
    );
    expect(audits.map((a) => a.details)).toEqual([{ version: 1 }, { version: 2 }, { version: 3 }]);
    expect(JSON.stringify(audits)).not.toContain('share with an AI');
  });

  it('validates the body and needs CSRF', async () => {
    await problem(
      await c.post('/api/consent-texts', { title: '', body: 'x' }),
      422,
      'VALIDATION_FAILED',
    );
    await problem(
      await c.post('/api/consent-texts', { title: 'T', body: '   ' }),
      422,
      'VALIDATION_FAILED',
    );
    await problem(
      await c.post('/api/consent-texts', { title: 'T', body: 'y' }, { noCsrf: true }),
      403,
      'CSRF_FAILED',
    );
    await problem(await s.newClient().get('/api/consent-texts'), 401, 'UNAUTHENTICATED');
  });

  it('numbers versions per user and shows nobody else’s text (M9: scoped by uid)', async () => {
    const eve = newId();
    await s.ctx.db.exec(
      s.ctx.db
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await s.ctx.db.exec(
      s.ctx.db.insert(consentTexts).values({
        id: newId(),
        user_id: eve,
        version: 9,
        title: 'Eve',
        body: 'zq-eve-text',
        text_hash: sha256('zq-eve-text'),
        created_at: 'x',
      }),
    );
    const list = await c.ok<{ items: ConsentTextView[] }>(c.get('/api/consent-texts'));
    expect(JSON.stringify(list)).not.toContain('zq-eve-text');
    // Eve's version 9 is not mine, even though my newest is 3: citing it is refused
    await setProfessional(c, true);
    const k = await person(c, { name: 'Cite Client', is_client: true });
    const res = await c.post(`/api/entities/${k.id}/consent`, {
      llm_export: true,
      text_version: 9,
      channel: 'email',
    });
    await problem(res, 422, 'CONSENT_TEXT_REQUIRED');
    await setProfessional(c, false);
    // Eve holds version 9 with this very body: mine is still a new version of my own (the unchanged check and the
    // numbering both look at my texts only)
    const same = await c.ok<ConsentTextView>(
      c.post('/api/consent-texts', { title: 'Mine', body: 'zq-eve-text' }),
      201,
    );
    expect(same.version).toBe(4);
    expect(
      (await c.ok<{ items: ConsentTextView[] }>(c.get('/api/consent-texts'))).items,
    ).toHaveLength(4);
    expect(
      await s.ctx.db.rows(
        s.ctx.db.select().from(consentTexts).where(eq(consentTexts.user_id, eve)),
      ),
    ).toHaveLength(1);
    // and the other way: my newest body is not "unchanged" for Eve's numbering
    await s.ctx.db.exec(s.ctx.db.delete(consentTexts).where(eq(consentTexts.id, same.id))); // keep the later tests' versions 1 to 3
    await s.ctx.db.exec(s.ctx.db.delete(consentTexts).where(eq(consentTexts.user_id, eve)));
  });
});

describe('consent flow', () => {
  const consent = (id: string, body: Record<string, unknown>) =>
    c.post(`/api/entities/${id}/consent`, body);

  it('with professional off behaves as before and still records a cited version', async () => {
    await setProfessional(c, false);
    const k = await person(c, { name: 'Off Client', is_client: true });
    const state = await c.ok<EntityConsentState>(consent(k.id, { llm_export: true }), 201);
    expect(state).toMatchObject({ status: 'granted', export_allowed: true, text_changed: false });
    expect(state.history[0]).toMatchObject({ text_version: null, text_hash: null, channel: null });
    const cited = await c.ok<EntityConsentState>(
      consent(k.id, { llm_export: true, text_version: 1, channel: 'paper' }),
      201,
    );
    expect(cited.history[0]).toMatchObject({ text_version: 1, channel: 'paper' });
    await problem(
      await consent(k.id, { llm_export: true, text_version: 99 }),
      422,
      'CONSENT_TEXT_REQUIRED',
    );
  });

  it('with professional on, a client’s consent to export names a text version and a channel', async () => {
    await setProfessional(c, true);
    const k = await person(c, { name: 'On Client', is_client: true });
    for (const body of [
      { llm_export: true },
      { llm_export: true, text_version: 1 },
      { llm_export: true, channel: 'email' },
      { llm_export: true, text_version: 99, channel: 'email' },
    ]) {
      const p = await problem(await consent(k.id, body), 422, 'CONSENT_TEXT_REQUIRED');
      expect(p.errors?.[0]?.pointer).toBe('/body/text_version');
    }
    expect((await c.ok<EntityDetail>(c.get(`/api/entities/${k.id}`))).consent.history).toHaveLength(
      0,
    );

    const texts = await c.ok<{ items: ConsentTextView[] }>(c.get('/api/consent-texts'));
    const v1 = texts.items.find((t) => t.version === 1);
    const state = await c.ok<EntityConsentState>(
      consent(k.id, {
        llm_export: true,
        redaction_min: 'strip',
        text_version: 1,
        channel: 'in_person',
      }),
      201,
    );
    expect(state.history[0]).toMatchObject({
      text_version: 1,
      text_hash: v1?.text_hash,
      channel: 'in_person',
    });
    expect(state).toMatchObject({
      status: 'granted',
      export_allowed: true,
      redaction_min: 'strip',
      current_text_version: 3,
      text_changed: true,
    });
    // the gate reads entities.consent, which keeps its shape
    expect((await entityOf(c, k.id)).consent).toEqual({
      llm_export: true,
      redaction_min: 'strip',
      recorded_at: state.history[0]?.recorded_at,
    });
    // a refusal, a non-client and professional off need no text
    await c.ok(consent(k.id, { llm_export: false }), 201);
    const other = await person(c, { name: 'Plain On' });
    await c.ok(consent(other.id, { llm_export: true }), 201);
    await setProfessional(c, false);
  });

  it('reports the newest text and whether the consent cites an older one (D8)', async () => {
    const k = await person(c, { name: 'Change Client', is_client: true });
    const before = await c.ok<EntityConsentState>(
      consent(k.id, { llm_export: true, text_version: 3, channel: 'online' }),
      201,
    );
    expect(before).toMatchObject({
      current_text_version: 3,
      text_changed: false,
      export_allowed: true,
    });
    s.advance(1000);
    await c.ok(c.post('/api/consent-texts', { title: 'Terms', body: 'A fourth text.' }), 201);
    const after = await c.ok<EntityDetail>(c.get(`/api/entities/${k.id}`));
    // D8: the older consent still counts
    expect(after.consent).toMatchObject({
      current_text_version: 4,
      text_changed: true,
      export_allowed: true,
      status: 'granted',
    });
    s.advance(1000); // the newest record is read by time: the test clock is frozen otherwise
    const again = await c.ok<EntityConsentState>(
      consent(k.id, { llm_export: true, text_version: 4, channel: 'online' }),
      201,
    );
    expect(again).toMatchObject({ current_text_version: 4, text_changed: false });
  });
});
