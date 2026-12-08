// sqlite-only: raw SQLite handle (sqliteClient)
// Subject access (M9, docs/handoffs/m9-contracts.md section 7): the zip written for one client. What is in it, what is
// redacted (other people who are not linked to the client), what must never be in it (other users, other clients), the
// locked-contact marker and the audit row that records it by counts only.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { type EntityView, newId, type ReadingDetail, type ReportContent } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { attachmentPath } from '../attachments/files.js';
import { encryptField } from '../auth/field-crypto.js';
import {
  attachments,
  auditEvents,
  consentRecords,
  consentTexts,
  entities,
  readings,
  reports,
  users,
} from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

const KEY = Buffer.alloc(32, 7);
const SAME_ORIGIN = { headers: { 'sec-fetch-site': 'same-origin' } };
const CONSENT_BODY = 'I agree that my reading may be shared with a model.';
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

let s: TestServer;
let c: TestClient;
let client: EntityView;
let linked: EntityView;
let stranger: EntityView;
let rival: EntityView;
let readingA: ReadingDetail; // session, client is querent, mentions the stranger and the linked person
let readingB: ReadingDetail; // client is only mentioned
let reportId: string;
const outside: string[] = []; // canaries that must never appear

const db = () => s.ctx.db;
const owner = () =>
  sqliteClient(db())
    .prepare('SELECT id FROM users WHERE passphrase_hash IS NOT NULL')
    .pluck()
    .get() as string;
const person = (cl: TestClient, name: string, extra: Record<string, unknown> = {}) =>
  cl.ok<EntityView>(cl.post('/api/entities', { type: 'person', name, ...extra }), 201);
const reading = (extra: Record<string, unknown>) =>
  c.ok<ReadingDetail>(c.post('/api/readings', threeCard(extra)), 201);
const clientJson = (contact: string | null) => ({
  contact: contact === null ? null : encryptField(KEY, contact),
  preferred_language: 'en',
  intake_notes: 'Intake: afraid of the dark',
  referral_source: 'a friend',
  purge_after_months: 12,
});
const exportOf = (id: string, cl: TestClient = c) =>
  cl.get(`/api/entities/${id}/subject-export`, SAME_ORIGIN);
async function unzipped(res: Response) {
  expect(res.status).toBe(200);
  return unzipSync(new Uint8Array(await res.arrayBuffer()));
}
const text = (files: Record<string, Uint8Array>, name: string) =>
  strFromU8(files[name] ?? new Uint8Array());
const allText = (files: Record<string, Uint8Array>) =>
  Object.entries(files)
    .filter(([n]) => !n.startsWith('attachments/'))
    .map(([, b]) => strFromU8(b))
    .join('\n');

async function problem(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(((await res.json()) as { code: string }).code).toBe(code);
}

beforeAll(async () => {
  s = await testServer({ SESHATLAS_FIELD_KEY: KEY.toString('base64') });
  c = s.client;
  await c.setup();
  client = await person(c, 'Alex Wong', { aliases: ['Lex'], is_client: true });
  await db().exec(
    db()
      .update(entities)
      .set({ client: clientJson('alex@contact.example +60 12 345 6789') })
      .where(eq(entities.id, client.id)),
  );
  linked = await person(c, 'Samira Linked');
  stranger = await person(c, 'Bobby Stranger', { aliases: ['Bobster'] });
  rival = await person(c, 'Carol Rival', { is_client: true });
  await c.ok(
    c.put(`/api/entities/${client.id}/links`, {
      links: [{ entity_id: linked.id, relation: 'sister' }],
    }),
  );
  await c.ok(
    c.post(`/api/entities/${client.id}/stories`, {
      date: '2026-09-12',
      text: 'Moved house; Bobby Stranger helped.',
    }),
    201,
  );
  const oldStory = await c.ok<{ id: string }>(
    c.post(`/api/entities/${client.id}/stories`, { date: '2026-09-13', text: 'A trashed story.' }),
    201,
  );
  await c.ok(c.delete(`/api/stories/${oldStory.id}`));

  readingA = await reading({
    querent: { type: 'entity', id: client.id },
    mentions: [stranger.id, linked.id],
    question: 'Will Alex Wong keep seeing Bobby Stranger? Lex asks. Samira Linked knows.',
    context_notes: 'Bobster is a worry.',
  });
  await db().exec(
    db()
      .update(readings)
      .set({
        kind: 'session',
        session: {
          duration_min: 50,
          mode: 'online',
          fee: 80,
          currency: 'MYR',
          booking_ref: 'ref-77',
          client_visible_summary: 'Alex Wong should talk to Bobby Stranger.',
        },
      })
      .where(eq(readings.id, readingA.reading.id)),
  );
  await c.ok(
    c.post(`/api/readings/${readingA.reading.id}/interpretations`, {
      channel: 'paste',
      author: { provider: 'local', model: 'llama3.1:8b' },
      body_markdown: 'Bobby Stranger is a friend; Alex Wong is brave.',
    }),
    201,
  );
  readingB = await reading({
    mentions: [client.id, rival.id],
    question: 'What about Alex Wong next week? Carol Rival asked too.',
  });
  const trashed = await reading({
    querent: { type: 'entity', id: client.id },
    question: 'Trashed reading of the client',
  });
  await c.ok(c.delete(`/api/readings/${trashed.reading.id}`));
  await reading({ question: 'Unrelated reading, nothing about the client' });
  await reading({
    querent: { type: 'entity', id: rival.id },
    question: 'CarolCanary reading of another client',
  });
  outside.push('CarolCanary', 'Carol Rival', 'Unrelated reading', 'Trashed reading of the client');

  // Consent against a text version, and the text itself.
  await c.ok(c.post(`/api/entities/${client.id}/consent`, { llm_export: true }), 201);
  const record = await db().row(
    db().select().from(consentRecords).where(eq(consentRecords.entity_id, client.id)),
  );
  await db().exec(
    db()
      .update(consentRecords)
      .set({ text_version: 1, text_hash: sha(CONSENT_BODY), channel: 'in_person' })
      .where(eq(consentRecords.id, record?.id ?? '')),
  );
  await db().exec(
    db()
      .insert(consentTexts)
      .values({
        id: newId(),
        user_id: owner(),
        version: 1,
        title: 'Consent to share',
        body: CONSENT_BODY,
        text_hash: sha(CONSENT_BODY),
        created_at: '2026-10-01T09:00:00+08:00',
      }),
  );
  await db().exec(
    db()
      .insert(consentTexts)
      .values({
        id: newId(),
        user_id: owner(),
        version: 2,
        title: 'Consent v2 (not cited)',
        body: 'Version two, cited by nobody.',
        text_hash: sha('Version two, cited by nobody.'),
        created_at: '2026-10-02T09:00:00+08:00',
      }),
  );

  // A bundle export leaves a record the audit.csv shows.
  await c.ok(
    c.post(`/api/readings/${readingA.reading.id}/exports`, { destination: 'clipboard' }),
    201,
  );

  // A report with hostile text, and a photo of the client.
  reportId = newId();
  const content: ReportContent = {
    title: 'Report <script>alert(1)</script>',
    created_at: '2026-10-31T17:48:00+08:00',
    practitioner_name: 'Dr. <b>Reader</b>',
    client: { name: 'Alex Wong' },
    session: {
      occurred_at: '2026-10-31T17:48:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      duration_min: 50,
      mode: 'online',
      fee: { amount: 80, currency: 'MYR' },
    },
    spread: {
      id: 'three-card',
      name: 'Three card',
      positions: [
        {
          key: 'p1',
          label: 'Past "quoted"',
          card_key: 'major-18',
          orientation: 'upright',
          card_name: 'The Moon & stars',
          image_ref: 'http://evil.example/moon.png',
        },
      ],
    },
    summary: 'Alex Wong, you and Bobby Stranger <img src=x onerror=alert(1)>',
    interpretations: [{ id: newId(), body: 'Bobby Stranger is kind.', position_key: 'p1' }],
    followups: [{ text: 'Call Bobster' }],
    disclaimers: [{ id: 'not-advice', title: 'Not advice', body: 'For reflection only.' }],
  };
  await db().exec(
    db().insert(reports).values({
      id: reportId,
      user_id: owner(),
      reading_id: readingA.reading.id,
      entity_id: client.id,
      template_version: 1,
      title: content.title,
      content,
      created_at: '2026-10-31T17:48:00+08:00',
      deleted_at: null,
    }),
  );
  // A photo of the session reading too: it lands flat in attachments/, next to the client's own.
  const sessionPhoto = Buffer.from('photo of the session');
  const sessionSha = createHash('sha256').update(sessionPhoto).digest('hex');
  await mkdir(dirname(attachmentPath(s.ctx, sessionSha, 'webp')), { recursive: true });
  await writeFile(attachmentPath(s.ctx, sessionSha, 'webp'), sessionPhoto);
  await db().exec(
    db().insert(attachments).values({
      id: newId(),
      user_id: owner(),
      owner_type: 'reading',
      owner_id: readingA.reading.id,
      kind: 'photo',
      mime: 'image/webp',
      bytes: sessionPhoto.length,
      sha256: sessionSha,
      ext: 'webp',
      width: null,
      height: null,
      caption: null,
      exif_stripped: true,
      created_at: '2026-10-31T17:10:00+08:00',
      deleted_at: null,
    }),
  );
  const photo = Buffer.from('photo of the client');
  const photoSha = createHash('sha256').update(photo).digest('hex');
  const file = attachmentPath(s.ctx, photoSha, 'webp');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, photo);
  await db().exec(
    db().insert(attachments).values({
      id: newId(),
      user_id: owner(),
      owner_type: 'entity',
      owner_id: client.id,
      kind: 'photo',
      mime: 'image/webp',
      bytes: photo.length,
      sha256: photoSha,
      ext: 'webp',
      width: null,
      height: null,
      caption: 'Alex with Bobby Stranger',
      exif_stripped: true,
      created_at: '2026-10-31T17:00:00+08:00',
      deleted_at: null,
    }),
  );
}, 60_000);
afterAll(() => s.close());

describe('GET /api/entities/:id/subject-export', () => {
  it('needs a session, refuses another site, and answers 404 / 409 as the contract says', async () => {
    await problem(await exportOf(client.id, s.newClient()), 401, 'UNAUTHENTICATED');
    for (const site of ['cross-site', 'same-site'])
      await problem(
        await c.get(`/api/entities/${client.id}/subject-export`, {
          headers: { 'sec-fetch-site': site },
        }),
        403,
        'CSRF_FAILED',
      );
    await problem(await exportOf(newId()), 404, 'NOT_FOUND');
    await problem(await exportOf(linked.id), 409, 'NOT_A_CLIENT');
  });

  it('zips the client record, consent texts, readings, reports, photos and the audit', async () => {
    const res = await exportOf(client.id);
    expect(res.headers.get('content-type')).toBe('application/zip');
    const disposition = res.headers.get('content-disposition') ?? '';
    expect(disposition).toMatch(/^attachment; filename="seshatlas-subject-[0-9a-f]{8}\.zip"$/);
    expect(disposition).not.toMatch(/alex/i);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const files = await unzipped(res);
    const photo = Object.keys(files).filter((n) => n.startsWith('attachments/'));
    expect(
      Object.keys(files)
        .filter((n) => !n.startsWith('attachments/'))
        .sort(),
    ).toEqual(
      [
        'README.txt',
        'audit.csv',
        'client.yaml',
        'consent-texts/v1.md',
        `readings/${readingA.reading.id}.md`,
        `readings/${readingA.reading.id}.yaml`,
        `readings/${readingB.reading.id}.md`,
        `readings/${readingB.reading.id}.yaml`,
        `reports/${reportId}.html`,
      ].sort(),
    );
    expect(photo).toHaveLength(2);
    const held = photo.map((n) => Buffer.from(files[n] ?? new Uint8Array()).toString()).sort();
    expect(held).toEqual(['photo of the client', 'photo of the session']);
    expect(photo.every((n) => /^attachments\/[0-9a-f]{64}\.webp$/.test(n))).toBe(true);

    // client.yaml: the entity, the decrypted contact, the consent history with text version and hash.
    const doc = parse(text(files, 'client.yaml'));
    expect(doc.entity).toMatchObject({
      id: client.id,
      name: 'Alex Wong',
      aliases: ['Lex'],
      is_client: true,
    });
    expect(doc.entity.client).toBeUndefined(); // the ciphertext is not repeated
    expect(doc.client).toMatchObject({
      contact: 'alex@contact.example +60 12 345 6789',
      contact_status: 'decrypted',
      preferred_language: 'en',
      intake_notes: 'Intake: afraid of the dark',
      referral_source: 'a friend',
      purge_after_months: 12,
    });
    expect(doc.consent_history).toHaveLength(1);
    expect(doc.consent_history[0]).toMatchObject({
      llm_export: true,
      text_version: 1,
      text_hash: sha(CONSENT_BODY),
      channel: 'in_person',
    });
    expect(photo).toContain(doc.photos[0].file);
    expect(allText(files)).not.toContain('enc:v1:');
    // Only the text versions the records cite.
    expect(text(files, 'consent-texts/v1.md')).toContain(CONSENT_BODY);
    expect(text(files, 'consent-texts/v1.md')).toContain(sha(CONSENT_BODY));
    expect(allText(files)).not.toContain('cited by nobody');

    // readings: live ones with the client as querent or mention, in both renderings; the .yaml is the front matter.
    const md = text(files, `readings/${readingA.reading.id}.md`);
    expect(md.startsWith('---\n')).toBe(true);
    expect(md).toContain(text(files, `readings/${readingA.reading.id}.yaml`));
    expect(parse(text(files, `readings/${readingA.reading.id}.yaml`))).toMatchObject({
      id: readingA.reading.id,
      kind: 'session',
      session: { fee: 80, currency: 'MYR', booking_ref: 'ref-77' },
    });
    expect(md).toContain('Alex Wong'); // the client's own name stays, even next to a redacted "Bobby"
    for (const canary of outside) expect(allText(files)).not.toContain(canary);

    // the audit: the bundle export of the reading is listed; the export itself is not (it is written after).
    expect(text(files, 'audit.csv').split('\r\n')[0]).toBe('at,kind,summary,ref_type,ref_id,actor');
    expect(text(files, 'audit.csv')).toContain(',export,export.bundle,reading,');
    expect(text(files, 'audit.csv')).toContain(',consent,consent.granted,consent,');
    const readme = text(files, 'README.txt');
    expect(readme).toContain('Contact: decrypted.');
    expect(readme).toContain('exported 2026-10-31T17:48:00+08:00');
  });

  it('replaces the names of people who are not linked to the client, and keeps the linked ones', async () => {
    const files = await unzipped(await exportOf(client.id));
    const everything = allText(files);
    for (const gone of ['Bobby', 'Stranger', 'Bobster'])
      expect(everything, gone).not.toContain(gone);
    expect(everything).toContain(stranger.pseudonym); // "Person A" or whichever it was given
    expect(everything).toContain(rival.pseudonym); // another client is a stranger to this one too
    expect(everything).toContain('Samira Linked'); // linked to the client: a name the client knows
    // The reading line that names people by path: the stranger by pseudonym, nobody by their real name.
    expect(text(files, `readings/${readingA.reading.id}.md`)).toMatch(/entities\/person-[a-z]\]\]/);
    // Sentences keep their shape.
    expect(text(files, `readings/${readingA.reading.id}.md`)).toContain(
      `Will Alex Wong keep seeing ${stranger.pseudonym}? Lex asks. Samira Linked knows.`,
    );
    // The report page too.
    expect(text(files, `reports/${reportId}.html`)).toContain(`${stranger.pseudonym} is kind.`);
    expect(text(files, `reports/${reportId}.html`)).not.toContain('Bobby');
    // The client's own story and photo caption.
    const doc = parse(text(files, 'client.yaml'));
    expect(doc.trashed_stories.map((x: { text: string }) => x.text)).toEqual(['A trashed story.']); // held, so shown
    expect(doc.entity.stories[0].text).toBe(`Moved house; ${stranger.pseudonym} helped.`);
    expect(doc.photos[0].caption).toBe(`Alex with ${stranger.pseudonym}`);
  });

  it('writes the report as a standalone page: escaped, script-free, no external request', async () => {
    const html = text(await unzipped(await exportOf(client.id)), `reports/${reportId}.html`);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    );
    expect(html).not.toMatch(
      /<(script|img|link|iframe|object|embed|a|form|base|svg)\b|url\(|@import/i,
    );
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;'); // inert text, not a tag
    expect(html).not.toContain('evil.example');
    expect(html).toContain('Report &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('The Moon &amp; stars');
    expect(html).toContain('Past &quot;quoted&quot;');
    expect(html).toContain('Dr. &lt;b&gt;Reader&lt;/b&gt;');
    expect(html).toContain('80.00 MYR');
  });

  it('records the export by counts only', async () => {
    const before = (await db().rows(db().select().from(auditEvents))).filter(
      (e) => e.action === 'entity.subject_export',
    ).length;
    const res = await exportOf(client.id);
    const zip = new Uint8Array(await res.arrayBuffer());
    const events = (await db().rows(db().select().from(auditEvents))).filter(
      (e) => e.action === 'entity.subject_export',
    );
    expect(events).toHaveLength(before + 1);
    const last = events.at(-1);
    expect(last).toMatchObject({ target_type: 'entity', target_id: client.id, actor: 'user' });
    expect(last?.details).toEqual({
      readings: 2,
      reports: 1,
      consent_texts: 1,
      attachments: 2,
      attachments_missing: 0,
      redacted_people: 2, // Bobby Stranger (name and alias) and Carol Rival, another client
      audit_entries: expect.any(Number),
      bytes: zip.byteLength,
      sha256: createHash('sha256').update(zip).digest('hex'),
    });
    expect(JSON.stringify(events)).not.toMatch(/Alex|Bobby|Samira|alex@/);
    // The next export lists this one.
    const next = await unzipped(await exportOf(client.id));
    expect(text(next, 'audit.csv')).toContain(',subject_export,subject_export.created,');
  });

  it('marks a contact it cannot decrypt, and still exports', async () => {
    const bare = await testServer(); // no field key
    try {
      await bare.client.setup();
      const e = await person(bare.client, 'Locked Lee', { is_client: true });
      await bare.ctx.db.exec(
        bare.ctx.db
          .update(entities)
          .set({ client: clientJson('lee@contact.example') })
          .where(eq(entities.id, e.id)),
      );
      const files = await unzipped(await exportOf(e.id, bare.client));
      const doc = parse(text(files, 'client.yaml'));
      expect(doc.client.contact).toBeNull();
      expect(doc.client.contact_status).toMatch(/^locked: SESHATLAS_FIELD_KEY is not set/);
      expect(allText(files)).not.toContain('enc:v1:');
      expect(allText(files)).not.toContain('lee@contact.example');
      expect(text(files, 'README.txt')).toContain(
        'Contact: locked: SESHATLAS_FIELD_KEY is not set',
      );
      // a wrong key is marked the same way
      const wrong = await testServer({
        SESHATLAS_FIELD_KEY: Buffer.alloc(32, 9).toString('base64'),
      });
      try {
        await wrong.client.setup();
        const w = await person(wrong.client, 'Wrong Wes', { is_client: true });
        await wrong.ctx.db.exec(
          wrong.ctx.db
            .update(entities)
            .set({ client: clientJson('wes@contact.example') })
            .where(eq(entities.id, w.id)),
        );
        const doc2 = parse(text(await unzipped(await exportOf(w.id, wrong.client)), 'client.yaml'));
        expect(doc2.client.contact).toBeNull();
        expect(doc2.client.contact_status).toMatch(/^locked: SESHATLAS_FIELD_KEY does not match/);
      } finally {
        await wrong.close();
      }
    } finally {
      await bare.close();
    }
  });

  it('exports a trashed client too (the record stays until it is purged)', async () => {
    const e = await person(c, 'Trashed Tess', { is_client: true });
    await c.ok(c.delete(`/api/entities/${e.id}`));
    const files = await unzipped(await exportOf(e.id));
    expect(parse(text(files, 'client.yaml')).entity.deleted_at).toEqual(expect.any(String));
  });

  it('holds nothing of another user: a foreign client is 404 (even a non-client), and their rows stay out', async () => {
    const mine = await person(c, 'Foreign Fay', { is_client: true });
    const plain = await person(c, 'Foreign Pat');
    const eve = newId();
    await db().exec(
      db()
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await db().exec(db().update(entities).set({ user_id: eve }).where(eq(entities.id, mine.id)));
    await db().exec(db().update(entities).set({ user_id: eve }).where(eq(entities.id, plain.id)));
    await problem(await exportOf(mine.id), 404, 'NOT_FOUND');
    await problem(await exportOf(plain.id), 404, 'NOT_FOUND'); // not 409: no hint that it exists

    // Eve's reading, report and consent text that name one of OUR clients are not ours to hand over.
    const evesReading = await reading({
      querent: { type: 'entity', id: client.id },
      question: 'EveCanary question about Alex Wong',
    });
    await db().exec(
      db().update(readings).set({ user_id: eve }).where(eq(readings.id, evesReading.reading.id)),
    );
    await db().exec(
      db()
        .insert(reports)
        .values({
          id: newId(),
          user_id: eve,
          reading_id: evesReading.reading.id,
          entity_id: client.id,
          template_version: 1,
          title: 'EveCanary report',
          content: {} as ReportContent,
          created_at: '2026-10-31T17:48:00+08:00',
          deleted_at: null,
        }),
    );
    await db().exec(
      db()
        .insert(consentTexts)
        .values({
          id: newId(),
          user_id: eve,
          version: 1,
          title: 'EveCanary text',
          body: 'EveCanary body',
          text_hash: sha('EveCanary body'),
          created_at: '2026-10-01T09:00:00+08:00',
        }),
    );
    await db().exec(
      db().insert(auditEvents).values({
        id: newId(),
        user_id: eve,
        actor: 'user',
        action: 'entity.subject_export',
        target_type: 'entity',
        target_id: client.id,
        details: {},
        created_at: '2026-10-31T17:49:00+08:00',
      }),
    );
    const files = await unzipped(await exportOf(client.id));
    expect(allText(files)).not.toContain('EveCanary');
    expect(Object.keys(files).filter((n) => n.startsWith('reports/'))).toEqual([
      `reports/${reportId}.html`,
    ]);
    expect(text(files, 'consent-texts/v1.md')).toContain(CONSENT_BODY);
    expect(text(files, 'audit.csv')).not.toContain(',2026-10-31T17:49:00');
  });
});
