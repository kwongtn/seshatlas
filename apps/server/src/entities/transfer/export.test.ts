// sqlite-only: raw SQLite handle (sqliteClient)
// Entity-transfer export (ET.1, ADR-0117): the related set, the zip, the placeholders and the leak test of
// docs/handoffs/et-contracts.md section 3.2, the audit row and the cross-user answers.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  Entity,
  type EntityView,
  Id,
  newId,
  type ReadingDetail,
  ReadingFile,
  TRANSFER_LIMITS,
  TRANSFER_SCHEMA,
  TransferManifest,
  type TransferRelated,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { attachmentPath } from '../../attachments/files.js';
import { encryptField } from '../../auth/field-crypto.js';
import {
  attachments,
  auditEvents,
  consentRecords,
  entities,
  interpretations,
  placements,
  readings,
} from '../../db/schema.js';
import { sqliteClient } from '../../db/sqlite.js';
import { parseEntityFile } from '../../mirror/entity-file.js';
import { parseReadingFile } from '../../mirror/format.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../../test/harness.js';
import { overLimits } from './export.js';
import { placeholderId } from './placeholders.js';

const KEY = Buffer.alloc(32, 7);
// Trigrams that appear nowhere else in the zip, so a scan for them is a scan for the person.
const R = { name: 'Zephyrine Quillon', alias: 'Zeph', pseudonym: 'Pseudo Vexil' };
const M = { name: 'Marguerite Oake' };
const STAND = 'Stand-in One';
let s: TestServer;
let c: TestClient;
let owner: string;
const id: Record<string, string> = {};
const reading: Record<string, string> = {};

const create = (body: Record<string, unknown>) =>
  c.ok<EntityView>(c.post('/api/entities', body), 201).then((e) => e.id);
const read = (body: Record<string, unknown>) =>
  c.ok<ReadingDetail>(c.post('/api/readings', threeCard(body)), 201).then((d) => d.reading.id);

beforeAll(async () => {
  s = await testServer({ SESHATLAS_FIELD_KEY: KEY.toString('base64') });
  c = s.client;
  await c.setup();
  owner = sqliteClient(s.ctx.db).prepare('SELECT id FROM users').pluck().get() as string;
  const db = s.ctx.db;

  id.R = await create({
    type: 'person',
    name: R.name,
    aliases: [R.alias],
    pseudonym: R.pseudonym,
    summary: `${R.name} is the subject of this entry.`,
  });
  id.M = await create({ type: 'person', name: M.name });
  id.U = await create({ type: 'person', name: 'Ulysses Harrow' });
  id.B = await create({
    type: 'person',
    name: 'Bartholomew Finch',
    is_client: true,
    summary: `Friend of ${R.alias}.`,
  });
  id.root = await create({
    type: 'person',
    name: 'Rowan Pike',
    aliases: ['Ro Pike'],
    summary: `Works with ${R.name} and Bartholomew Finch.`,
    relationship: `colleague of ${R.alias}`,
  });
  await c.ok(
    c.patch(`/api/entities/${id.root}`, {
      birth: {
        datetime: '1990-05-01T08:30:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'exact',
        location: { name: `Home of ${R.name}` },
        source: `told by ${R.alias}`,
      },
    }),
  );
  const put = (entity: string, links: unknown[]) =>
    c.ok(c.put(`/api/entities/${entity}/links`, { links }));
  await put(id.root as string, [
    { entity_id: id.R, relation: `mentor: ${R.name}`, note: `${R.alias} note` },
    { entity_id: id.B, relation: 'friend' },
  ]);
  await put(id.B as string, [
    { entity_id: id.R, relation: `knows ${R.alias}` },
    { entity_id: id.root, relation: 'colleague' },
    { entity_id: id.U, relation: 'neighbour' },
  ]);
  const story = (entity: string, text: string) =>
    c.ok<{ id: string }>(
      c.post(`/api/entities/${entity}/stories`, { date: '2026-09-12', text, tags: ['zeph-tag'] }),
      201,
    );
  await story(id.root as string, `Story naming ${R.name}.`);
  const gone = await story(id.root as string, `Trashed story naming ${R.alias}.`);
  await c.ok(c.delete(`/api/stories/${gone.id}`));
  await story(id.B as string, `Finch story with ${R.pseudonym}.`);
  await db.exec(
    db
      .update(entities)
      .set({
        client: {
          contact: encryptField(KEY, 'finch@contact.example'),
          preferred_language: null,
          intake_notes: `Referred by ${R.name}.`,
          referral_source: R.alias,
          purge_after_months: 12,
        },
        consent: {
          llm_export: true,
          redaction_min: 'pseudonymize',
          recorded_at: '2026-09-01T10:00:00+08:00',
          note: `Agreed after ${R.alias} spoke`,
        },
      })
      .where(eq(entities.id, id.B as string)),
  );
  await db.exec(
    db.insert(consentRecords).values({
      id: newId(),
      entity_id: id.B as string,
      llm_export: true,
      redaction_min: 'pseudonymize',
      recorded_at: '2026-09-01T10:00:00+08:00',
      note: `Agreed after ${R.alias} spoke`,
      text_version: null,
      text_hash: null,
      channel: null,
      created_at: '2026-09-01T10:00:00+08:00',
    }),
  );

  // r1: the root asks about R, with R in every field a reading has.
  reading.r1 = await read({
    querent: { type: 'entity', id: id.root },
    question: `Will ${R.name} call @${R.alias} today?`,
    context_notes: `${R.pseudonym} said hi to ${M.name}.`,
    question_category: R.alias.toLowerCase(),
    tags: ['zeph tag', 'work'],
    location: { name: `${R.name} Cafe` },
    mentions: [id.R, id.B, id.M],
    placements: [
      { role: 'position', position_key: 'p1', card_ref: 'rws-1909/pentacles-08', sequence: 1 },
    ],
  });
  await db.exec(
    db
      .update(readings)
      .set({
        cast: { note: `${R.alias} cast note`, lines: [7, 8, 9] },
      })
      .where(eq(readings.id, reading.r1 as string)),
  );
  await db.exec(
    db
      .update(placements)
      .set({ note: `${R.name} card note` })
      .where(eq(placements.reading_id, reading.r1 as string)),
  );
  const made = await c.ok<{ interpretation: { id: string } }>(
    c.post(`/api/readings/${reading.r1}/interpretations`, {
      channel: 'manual',
      body_markdown: `${R.alias} hides something. ${R.pseudonym} too.`,
    }),
    201,
  );
  id.interpretation = made.interpretation.id;
  await db.exec(
    db
      .update(interpretations)
      .set({
        author: {
          type: 'llm',
          name: `${R.alias} Model`,
          provider: 'local',
          model: 'x',
          client_id: null,
        },
        structured: {
          seshatlas_trailer: 1,
          summary: `${R.name} will call.`,
          themes: [R.alias],
          advice: [`Ask ${R.pseudonym}`],
          predictions: [{ text: `${R.alias} calls on Friday` }],
          card_notes: [{ position: 'p1', card: 'rws-1909/pentacles-08', note: R.name }],
          cards_referenced: ['rws-1909/pentacles-08'],
        },
        trailer_error: `no ${R.alias}`,
      })
      .where(eq(interpretations.id, id.interpretation)),
  );
  await c.ok(
    c.post(`/api/interpretations/${id.interpretation}/predictions`, {
      text: `${R.name} calls on Friday.`,
      horizon: { kind: 'relative', relative: `after ${R.name} returns` },
    }),
    201,
  );
  await c.ok(
    c.post(`/api/readings/${reading.r1}/followups`, {
      outcome: 'did_not',
      text: `${R.alias} did not call.`,
    }),
    201,
  );
  const photo = Buffer.from('photo bytes of the first reading');
  const sha = createHash('sha256').update(photo).digest('hex');
  await mkdir(join(attachmentPath(s.ctx, sha, 'webp'), '..'), { recursive: true });
  await writeFile(attachmentPath(s.ctx, sha, 'webp'), photo);
  const photoRow = (
    owner_type: 'reading' | 'interpretation',
    owner_id: string,
    caption: string,
  ) => ({
    id: newId(),
    user_id: owner,
    owner_type,
    owner_id,
    kind: 'photo' as const,
    mime: 'image/webp',
    bytes: photo.length,
    sha256: sha,
    ext: 'webp',
    width: null,
    height: null,
    caption,
    exif_stripped: true,
    created_at: '2026-10-31T18:00:00+08:00',
    deleted_at: null,
  });
  await db.exec(
    db
      .insert(attachments)
      .values([
        photoRow('reading', reading.r1 as string, `${R.name} at the door`),
        photoRow('interpretation', id.interpretation as string, `${R.alias} again`),
      ]),
  );

  // r2: R was the querent first (revision 1 names R and the old question), then the root took over.
  reading.r2 = await read({
    querent: { type: 'entity', id: id.R },
    question: `Early: what does ${R.name} want?`,
  });
  await c.ok(
    c.patch(`/api/readings/${reading.r2}`, {
      expected_revision: 1,
      querent: { type: 'entity', id: id.root },
      question: 'A later, neutral question',
    }),
  );
  // r3: R is the reader; the root is mentioned.
  reading.r3 = await read({
    reader: { type: 'entity', id: id.R },
    question: 'Reader reading about @Rowan Pike',
    mentions: [id.root],
  });
  // A client session that mentions the root: it never travels, and its client is not pulled in through it.
  id.K = await create({ type: 'person', name: 'Kay Sessionclient', is_client: true });
  reading.session = await read({
    querent: { type: 'entity', id: id.K },
    question: `Session of Kay about @Rowan Pike and ${R.name}`,
    mentions: [id.root],
  });
  await db.exec(
    db
      .update(readings)
      .set({
        kind: 'session',
        session: {
          duration_min: 50,
          mode: 'online',
          fee: 50,
          currency: 'MYR',
          booking_ref: 'KAYBOOK-77',
          client_visible_summary: `${R.name} summary for Kay`,
        },
      })
      .where(eq(readings.id, reading.session as string)),
  );
  // Left behind: a trashed reading and an unrelated one.
  reading.trashed = await read({ question: 'Trashed one', mentions: [id.root] });
  await c.ok(c.delete(`/api/readings/${reading.trashed}`));
  reading.other = await read({ question: 'Nothing about anyone' });
}, 60_000);
afterAll(() => s?.close());

const post = (entity: string, body: unknown, client: TestClient = c) =>
  client.post(`/api/entities/${entity}/transfer/export`, body);
const related = (entity: string, client: TestClient = c) =>
  client.ok<TransferRelated>(client.get(`/api/entities/${entity}/transfer/related`));
const choose = (r: unknown = { mode: 'placeholder', name: STAND }) => ({
  related: { [id.R as string]: r, [id.B as string]: { mode: 'bring' } },
});

async function zipOf(res: Response) {
  expect(res.status).toBe(200);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const entries = unzipSync(bytes);
  /** Every file name and every file, decoded: what a scan of the unzipped zip sees. */
  const everything = Object.entries(entries)
    .map(([name, data]) => `${name}\n${Buffer.from(data).toString('latin1')}\n${strFromU8(data)}`)
    .join('\n')
    .toLowerCase();
  const text = (path: string) => strFromU8(entries[path] ?? new Uint8Array());
  return { bytes, entries, names: Object.keys(entries).sort(), everything, text };
}
const exported = async (body: unknown, entity = id.root as string) =>
  zipOf(await post(entity, body));
const manifestOf = (z: { text: (p: string) => string }) =>
  TransferManifest.parse(parse(z.text('transfer.yaml')));
const needles = () => [R.name, R.alias, R.pseudonym, id.R as string].map((x) => x.toLowerCase());

describe('GET /api/entities/:id/transfer/related', () => {
  it('lists link targets and the people of the readings that travel, never the root, with counts', async () => {
    const rel = await related(id.root as string);
    const byId = new Map(rel.entities.map((e) => [e.id, e]));
    expect([...byId.keys()].sort()).toEqual([id.R, id.B, id.M].sort());
    expect(byId.get(id.R as string)).toMatchObject({
      name: R.name,
      type: 'person',
      is_client: false,
      trashed: false,
      pseudonym: R.pseudonym,
      why: ['link', 'reader', 'mentioned'], // r2 names it only as an EARLIER querent
    });
    expect(byId.get(id.B as string)).toMatchObject({ is_client: true, why: ['link', 'mentioned'] });
    expect(byId.get(id.M as string)?.why).toEqual(['mentioned']);
    expect(byId.has(id.U as string)).toBe(false); // linked from B only
    expect(byId.has(id.K as string)).toBe(false); // the client of a session that mentions the root
    expect(byId.has(id.root as string)).toBe(false);
    expect(rel).toMatchObject({ readings: 3, attachments: 2, sessions_excluded: 1 }); // trashed and unrelated ones do not count; the session is counted apart
  });

  it('flags a trashed entry and works for a trashed root', async () => {
    const t = await create({ type: 'pet', name: 'Trash Cat' });
    const host = await create({ type: 'person', name: 'Host Hal' });
    await c.ok(
      c.put(`/api/entities/${host}/links`, { links: [{ entity_id: t, relation: 'owns' }] }),
    );
    await c.ok(c.delete(`/api/entities/${t}`));
    await c.ok(c.delete(`/api/entities/${host}`));
    const rel = await related(host);
    expect(rel.entities).toMatchObject([{ id: t, trashed: true, type: 'pet', why: ['link'] }]);
    const zip = await zipOf(await post(host, {}));
    expect(zip.names).toContain(`entities/${host}.md`);
  });
});

describe('POST /api/entities/:id/transfer/export', () => {
  it('writes the zip of the contract, named by ids only, with the headers of the contract', async () => {
    const res = await post(id.root as string, choose());
    expect(res.headers.get('content-type')).toBe('application/zip');
    expect(res.headers.get('content-disposition')).toMatch(
      /^attachment; filename="seshatlas-transfer-[0-9a-f]{8}\.zip"$/,
    );
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-seshatlas-scrub-skipped')).toBe('0');
    const z = await zipOf(res);
    const m = manifestOf(z);
    const stub = placeholderId(s.ctx.secret, id.root as string, id.R as string);
    const stubM = placeholderId(s.ctx.secret, id.root as string, id.M as string);
    expect(m).toMatchObject({ schema: TRANSFER_SCHEMA, root: id.root });
    expect(m.entities[0]).toEqual({ id: id.root, role: 'root' });
    expect(m.entities.slice(1)).toEqual(
      [
        { id: id.B as string, role: 'bring' },
        { id: stub, role: 'placeholder' },
        { id: stubM, role: 'placeholder' }, // no choice: a placeholder named with its pseudonym
      ].sort((a, b) => (a.id < b.id ? -1 : 1)),
    );
    expect(new Set(m.readings)).toEqual(new Set([reading.r1, reading.r2, reading.r3]));
    expect(m.readings).not.toContain(reading.session); // a client session never travels
    expect(z.names).toEqual(
      [
        'transfer.yaml',
        ...m.entities.map((e) => `entities/${e.id}.md`),
        ...m.readings.map((r) => `readings/${r}.md`),
        `attachments/${createHash('sha256').update('photo bytes of the first reading').digest('hex').slice(0, 2)}/${createHash('sha256').update('photo bytes of the first reading').digest('hex')}.webp`,
      ].sort(),
    );
    // Every file parses with the schemas the importer will use.
    for (const e of m.entities) {
      const parsed = parseEntityFile(z.text(`entities/${e.id}.md`), e.id);
      expect(Entity.safeParse(parsed.front).success, e.id).toBe(true);
      expect((parsed.front as { id: string }).id).toBe(e.id);
    }
    for (const r of m.readings) {
      const parsed = parseReadingFile(z.text(`readings/${r}.md`), r);
      const ok = ReadingFile.safeParse(parsed.front);
      expect(ok.success, JSON.stringify(ok.error?.issues)).toBe(true);
    }
  });

  it('LEAK TEST: with R as a placeholder no byte of the unzipped zip holds R, and nobody else unrelated', async () => {
    const z = await exported(choose());
    for (const n of needles()) expect(z.everything, n).not.toContain(n);
    for (const gone of [
      M.name,
      'Ulysses Harrow', // only linked from a brought entry, not related to the root
      'Early:', // the old question of r2, held by its revision 1
      'Trashed one',
      'Nothing about anyone',
      'Trashed story',
      'finch@contact.example',
      'Kay Sessionclient', // a session that mentions the root does not travel, nor does its client
      'KAYBOOK-77',
      'summary for Kay',
    ])
      expect(z.everything, gone).not.toContain(gone.toLowerCase());
    // The zip is not empty of the rest: the root, the brought entry and the readings are in it.
    for (const kept of ['Rowan Pike', 'Bartholomew Finch', 'A later, neutral question', STAND])
      expect(z.everything, kept).toContain(kept.toLowerCase());
  });

  it('LEAK TEST, control: with R brought along the same fixture does contain R everywhere', async () => {
    const z = await exported(choose({ mode: 'bring' }));
    for (const n of needles()) expect(z.everything, n).toContain(n);
    expect(z.text(`entities/${id.R}.md`)).toContain(R.name);
    expect(z.names).not.toContain(
      `entities/${placeholderId(s.ctx.secret, id.root as string, id.R as string)}.md`,
    );
    // Still no revision history: the old question of r2 does not travel.
    expect(z.everything).not.toContain('early:');
  });

  it('replaces the name, alias and pseudonym of the placeholder in every listed field, and remaps ids', async () => {
    const z = await exported(choose());
    const stub = placeholderId(s.ctx.secret, id.root as string, id.R as string);
    const r1 = z.text(`readings/${reading.r1}.md`);
    const front = ReadingFile.parse(parseReadingFile(r1, 'r1').front);
    expect(front.question).toBe(`Will ${STAND} call @${STAND} today?`);
    expect(front.context_notes).toContain(`${STAND} said hi`);
    expect(front.question_category).toBe(STAND);
    expect(front.tags).toEqual([`${STAND.toLowerCase()} tag`, 'work']);
    expect(front.location?.name).toBe(`${STAND} Cafe`);
    expect(front.cast).toEqual({ note: `${STAND} cast note`, lines: [7, 8, 9] });
    expect(front.placements[0]?.note).toBe(`${STAND} card note`);
    expect(front.mentions).toContain(stub);
    expect(front.mentions).toContain(id.B);
    expect(r1).toContain(`${STAND} hides something. ${STAND} too.`);
    const parts = parseReadingFile(r1, 'r1').parts;
    expect(parts.interpretations[0]?.author).toMatchObject({ name: `${STAND} Model` });
    expect(parts.interpretations[0]?.trailer_error).toBe(`no ${STAND}`);
    expect(parts.interpretations[0]?.export_record_id).toBeNull();
    expect(parts.revisions).toEqual([]);
    expect(parts.exports).toEqual([]);
    expect(parts.snapshots).toEqual([]);
    expect(r1).toContain(`${STAND} at the door`); // attachment caption
    expect(r1).toContain(`${STAND} did not call.`);
    expect(r1).toContain(`${STAND} calls on Friday.`);
    const r3 = ReadingFile.parse(parseReadingFile(z.text(`readings/${reading.r3}.md`), 'r3').front);
    expect(r3.reader).toEqual({ type: 'entity', id: stub });
    expect(r3.mentions).toEqual([id.root]);
    // The root: summary, relationship, story, link relation and note.
    const root = z.text(`entities/${id.root}.md`);
    const rootFront = parseEntityFile(root, 'root').front as Entity;
    expect(rootFront.summary).toBe(`Works with ${STAND} and Bartholomew Finch.`);
    expect(rootFront.relationship).toBe(`colleague of ${STAND}`);
    expect(rootFront.birth).toMatchObject({
      source: `told by ${STAND}`,
      location: { name: `Home of ${STAND}` },
    });
    expect(rootFront.links).toEqual([
      { entity_id: stub, relation: `mentor: ${STAND}`, note: `${STAND} note` },
      { entity_id: id.B, relation: 'friend' },
    ]);
    expect(root).toContain(`Story naming ${STAND}.`);
    expect(root).toContain(`- mentor: ${STAND}: [[entities/${stub}]]`);
  });

  it('keeps a brought entry whole: stories, consent history, the ciphertext contact; links only to what is in the zip', async () => {
    const z = await exported(choose());
    const stub = placeholderId(s.ctx.secret, id.root as string, id.R as string);
    const text = z.text(`entities/${id.B}.md`);
    const parsed = parseEntityFile(text, 'B');
    const front = Entity.parse(parsed.front);
    expect(front.client?.contact).toMatch(/^enc:v1:/);
    expect(front.client).toMatchObject({
      intake_notes: `Referred by ${STAND}.`,
      referral_source: STAND,
    });
    expect(front.consent).toMatchObject({ llm_export: true, redaction_min: 'pseudonymize' });
    expect(front.consent?.note).toBe(`Agreed after ${STAND} spoke`); // the current consent is a field of the file
    expect(parsed.stories.map((x) => x.text)).toEqual([`Finch story with ${STAND}.`]);
    expect(parsed.consents).toHaveLength(1);
    expect(parsed.consents[0]).toMatchObject({
      llm_export: true,
      redaction_min: 'pseudonymize',
      note: `Agreed after ${STAND} spoke`,
    });
    // Links: R -> its stub; the root stays; U (not in the zip) is dropped.
    expect(front.links).toEqual([
      { entity_id: stub, relation: `knows ${STAND}` },
      { entity_id: id.root, relation: 'colleague' },
    ]);
    expect(front.pseudonym).toBeTruthy();
    expect(front).not.toHaveProperty('derived_charts');
    expect(z.everything).not.toContain('finch@contact.example');
  });

  it('writes a placeholder as a bare stub: type and name, nothing else', async () => {
    const z = await exported(choose());
    const stub = placeholderId(s.ctx.secret, id.root as string, id.R as string);
    expect(Id.safeParse(stub).success).toBe(true);
    const parsed = parseEntityFile(z.text(`entities/${stub}.md`), 'stub');
    expect(parsed.front).toEqual({
      schema: 'seshatlas/entity/v1',
      id: stub,
      type: 'person',
      name: STAND,
    });
    expect(parsed.stories).toEqual([]);
    expect(parsed.consents).toEqual([]);
    expect(Object.keys(z.entries)).not.toContain(`entities/${id.R}.md`);
    // A related entry with no choice is named with its pseudonym, which is not its name.
    const defaulted = placeholderId(s.ctx.secret, id.root as string, id.M as string);
    const stubM = parseEntityFile(z.text(`entities/${defaulted}.md`), 'M').front as Entity;
    expect(stubM.name).toBe(
      (await related(id.root as string)).entities.find((e) => e.id === id.M)?.pseudonym,
    );
  });

  it('does not write readings or photos with include_readings: false, and relates only the link targets', async () => {
    const z = await exported({
      include_readings: false,
      related: {
        [id.R as string]: { mode: 'placeholder', name: STAND },
        [id.B as string]: { mode: 'bring' },
      },
    });
    expect(
      z.names.filter((n) => n.startsWith('readings/') || n.startsWith('attachments/')),
    ).toEqual([]);
    expect(manifestOf(z).readings).toEqual([]);
    expect(
      manifestOf(z)
        .entities.map((e) => e.role)
        .sort(),
    ).toEqual(['bring', 'placeholder', 'root']);
    for (const n of needles()) expect(z.everything, n).not.toContain(n);
    // M is related through the readings only: with the readings off it is not listed, so a choice for it is refused.
    const res = await post(id.root as string, {
      include_readings: false,
      related: { [id.M as string]: { mode: 'bring' } },
    });
    expect(res.status).toBe(422);
  });

  it('refuses a placeholder name that another entry of the file has', async () => {
    const taken = async (related: Record<string, unknown>) => {
      const res = await post(id.root as string, { related });
      expect(res.status).toBe(422);
      const body = (await res.json()) as { code: string; errors?: { pointer?: string }[] };
      expect(body.code).toBe('PLACEHOLDER_NAME_TAKEN');
      return body.errors?.map((e) => e.pointer);
    };
    const ph = (name: string) => ({ mode: 'placeholder', name });
    // The root's name, an alias of the root (any case), a brought entry's name and pseudonym.
    for (const name of ['Rowan Pike', 'ro  pike', 'ROWAN PIKE', 'Bartholomew Finch'])
      expect(
        await taken({ [id.R as string]: ph(name), [id.B as string]: { mode: 'bring' } }),
      ).toEqual([`/body/related/${id.R}/name`]);
    const finch = (await related(id.root as string)).entities.find((e) => e.id === id.B);
    expect(
      await taken({
        [id.R as string]: ph(finch?.pseudonym ?? ''),
        [id.B as string]: { mode: 'bring' },
      }),
    ).toHaveLength(1);
    // Two placeholders with one name (folded).
    expect(
      await taken({ [id.R as string]: ph('Same Name'), [id.M as string]: ph('same  name') }),
    ).toHaveLength(1);
    // A placeholder may take a name only a REPLACED entry has.
    const ok = await post(id.root as string, { related: { [id.R as string]: ph(R.alias) } });
    expect(ok.status).toBe(200);
  });

  it('answers an id that is not related, unknown or another account’s, with one 422', async () => {
    const other = await s.addUser({ name: 'Bea' });
    const foreign = (
      await other.ok<EntityView>(
        other.post('/api/entities', { type: 'person', name: 'Bea Friend' }),
        201,
      )
    ).id;
    const answers: unknown[] = [];
    for (const target of [id.U as string, foreign, newId(), id.root as string]) {
      const res = await post(id.root as string, { related: { [target]: { mode: 'bring' } } });
      expect(res.status).toBe(422);
      const body = (await res.json()) as {
        code: string;
        errors: { code: string; pointer: string }[];
      };
      expect(body.code).toBe('REFERENCE_INVALID');
      answers.push(
        body.errors.map((e) => ({ code: e.code, pointer: e.pointer.replace(target, 'ID') })),
      );
    }
    expect(answers.every((a) => JSON.stringify(a) === JSON.stringify(answers[0]))).toBe(true);
    expect(answers[0]).toEqual([{ code: 'ENTITY_UNKNOWN', pointer: '/body/related/ID' }]);
  });

  it('gives the same bytes for the same data', async () => {
    const a = await exported(choose());
    const b = await exported(choose());
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
    // and the same stub id for the same pair, a different one for another root
    expect(placeholderId(s.ctx.secret, id.root as string, id.R as string)).toBe(
      placeholderId(s.ctx.secret, id.root as string, id.R as string),
    );
  });

  it('records the export by counts and the hash only: no name, no text, no placeholder name', async () => {
    const before = (await s.ctx.db.rows(s.ctx.db.select().from(auditEvents))).length;
    const res = await post(id.root as string, choose());
    const zip = new Uint8Array(await res.arrayBuffer());
    const events = (await s.ctx.db.rows(s.ctx.db.select().from(auditEvents))).filter(
      (e) => e.action === 'entity.transfer_export',
    );
    const last = events.at(-1);
    expect((await s.ctx.db.rows(s.ctx.db.select().from(auditEvents))).length).toBe(before + 1);
    expect(last).toMatchObject({
      actor: 'user',
      target_type: 'entity',
      target_id: id.root,
      user_id: owner,
    });
    expect(last?.details).toEqual({
      entities: 4,
      brought: 1,
      placeholders: 2,
      readings: 3,
      attachments: 2,
      bytes: zip.byteLength,
      sha256: createHash('sha256').update(zip).digest('hex'),
    });
    expect(JSON.stringify(events)).not.toMatch(
      new RegExp(`${R.alias}|${STAND}|Rowan|Finch|story`, 'i'),
    );
  });

  it('counts a term two entries share as skipped, and leaves it as written', async () => {
    const q = await create({ type: 'person', name: 'Quincy Orrell', aliases: ['Quinn'] });
    await create({ type: 'person', name: 'Quinn Unrelated' }); // "Quinn Unrelated" is longer: a guard, not a share
    await create({ type: 'person', name: 'Quinn' }); // shares the alias
    const host = await create({ type: 'person', name: 'Host Quill' });
    await c.ok(
      c.put(`/api/entities/${host}/links`, { links: [{ entity_id: q, relation: 'knows' }] }),
    );
    const res = await post(host, {
      related: { [q]: { mode: 'placeholder', name: 'Stand-in Two' } },
    });
    expect(res.headers.get('x-seshatlas-scrub-skipped')).toBe('1');
  });
});

describe('what the export refuses or counts', () => {
  it('leaves client sessions behind, counts them, and pulls nobody in through them', async () => {
    const client = await create({ type: 'person', name: 'Cass Onlyclient', is_client: true });
    const host = await create({ type: 'person', name: 'Host Sessions' });
    const session = await read({
      querent: { type: 'entity', id: client },
      question: 'Only a session mentions @Host Sessions',
      mentions: [host],
    });
    await s.ctx.db.exec(
      s.ctx.db
        .update(readings)
        .set({
          kind: 'session',
          session: {
            duration_min: 30,
            mode: 'online',
            fee: 9,
            currency: 'MYR',
            booking_ref: 'ONLYBOOK-1',
            client_visible_summary: 'what the client was told',
          },
        })
        .where(eq(readings.id, session)),
    );
    expect(await related(host)).toEqual({
      entities: [],
      readings: 0,
      attachments: 0,
      sessions_excluded: 1,
    });
    const z = await zipOf(await post(host, {}));
    expect(manifestOf(z)).toMatchObject({ readings: [] });
    expect(z.names.filter((n) => n.startsWith('readings/'))).toEqual([]);
    for (const gone of ['cass onlyclient', 'onlybook-1', 'what the client was told'])
      expect(z.everything, gone).not.toContain(gone);
  });

  it('checks the finished text for a name nobody listed, and adds the hits to the skipped count', async () => {
    const q = await create({ type: 'person', name: 'Quentin Brisbane' });
    const host = await create({ type: 'person', name: 'Host Cast' });
    await c.ok(
      c.put(`/api/entities/${host}/links`, { links: [{ entity_id: q, relation: 'knows' }] }),
    );
    const mine = await read({
      querent: { type: 'entity', id: host },
      question: 'About Quentin Brisbane',
    });
    const setCast = async (cast: Record<string, unknown>) =>
      await s.ctx.db.exec(s.ctx.db.update(readings).set({ cast }).where(eq(readings.id, mine)));
    const skipped = async (name: string) => {
      const res = await post(host, { related: { [q]: { mode: 'placeholder', name } } });
      expect(res.status).toBe(200);
      return {
        count: res.headers.get('x-seshatlas-scrub-skipped'),
        text: strFromU8(
          unzipSync(new Uint8Array(await res.arrayBuffer()))[`readings/${mine}.md`] ??
            new Uint8Array(),
        ),
      };
    };
    // A cast field the scrub does not walk (only `note` is prose) still holds the name: found, counted, not hidden.
    await setCast({ note: 'fine', extra: 'Quentin Brisbane, twice: Quentin Brisbane' });
    const left = await skipped('Stand-in Q');
    expect(left.text).toContain('Quentin Brisbane');
    expect(left.count).toBe('2');
    // Nothing left: zero. A stand-in that contains the name itself does not count against itself.
    await setCast({ note: 'fine' });
    expect((await skipped('Stand-in Q')).count).toBe('0');
    const same = await skipped('Quentin Brisbane (friend)');
    expect(same.text).toContain('Quentin Brisbane (friend)');
    expect(same.count).toBe('0');
  });

  it('refuses what the importer would refuse, with the importer’s own answer', async () => {
    const host = await create({ type: 'person', name: 'Host Big' });
    await s.ctx.db.exec(
      s.ctx.db
        .update(entities)
        .set({ summary: 'x'.repeat(TRANSFER_LIMITS.text_bytes + 1) })
        .where(eq(entities.id, host)),
    );
    const audits = (await s.ctx.db.rows(s.ctx.db.select().from(auditEvents))).length;
    const res = await post(host, {});
    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('TRANSFER_INVALID');
    expect((await s.ctx.db.rows(s.ctx.db.select().from(auditEvents))).length).toBe(audits);
  });

  it('measures files, each text file, all text, each photo and everything against TRANSFER_LIMITS', () => {
    const { files, text_bytes, text_total_bytes, attachment_bytes, total_bytes } = TRANSFER_LIMITS;
    expect(overLimits(files, [text_bytes], [attachment_bytes])).toBe(false);
    expect(overLimits(files + 1, [], [])).toBe(true);
    expect(overLimits(5, [text_bytes + 1], [])).toBe(true);
    expect(overLimits(5, Array(text_total_bytes / text_bytes + 1).fill(text_bytes), [])).toBe(true);
    expect(overLimits(5, [], [attachment_bytes + 1])).toBe(true);
    expect(
      overLimits(5, [text_bytes], Array(total_bytes / attachment_bytes).fill(attachment_bytes)),
    ).toBe(true);
  });
});

describe('cross-user', () => {
  it('answers another account’s entity like an unknown id, on both routes', async () => {
    const other = await s.addUser({ name: 'Cleo' });
    const mine = id.root as string;
    for (const go of [
      (entity: string) => other.get(`/api/entities/${entity}/transfer/related`),
      (entity: string) => post(entity, { related: {} }, other),
    ]) {
      const foreign = await go(mine);
      const unknown = await go(newId());
      expect(foreign.status).toBe(404);
      expect(unknown.status).toBe(404);
      const f = (await foreign.json()) as Record<string, unknown>;
      const u = (await unknown.json()) as Record<string, unknown>;
      expect({ ...f, instance: undefined }).toEqual({ ...u, instance: undefined });
    }
    // The owner's own zip holds nothing of the other account's entries.
    const mine2 = await other.ok<EntityView>(
      other.post('/api/entities', { type: 'person', name: 'Bea Friend' }),
      201,
    );
    const z = await exported(choose());
    expect(z.everything).not.toContain('bea friend');
    expect(z.everything).not.toContain(mine2.id);
    // Nothing of the owner's was written for the attacker.
    expect(
      (await s.ctx.db.rows(s.ctx.db.select().from(auditEvents))).filter(
        (e) => e.user_id === other.userId && e.action === 'entity.transfer_export',
      ),
    ).toEqual([]);
  });
});

// MM.7.1: the facts of a `property` entity (numbers only). Own entries, so the fixture above and its exact lists stay as they were.
describe('property facts (MM.7.1)', () => {
  const FACING = '123.456';
  const HOUSE = 'Hollowmere Villa';
  const STAND_HOUSE = 'Stand-in Villa';
  const ids = {} as Record<'root' | 'house', string>;

  beforeAll(async () => {
    ids.house = await create({
      type: 'property',
      name: HOUSE,
      property: { facing_degrees: Number(FACING), period: 8 },
    });
    ids.root = await create({ type: 'person', name: 'Hollis Rootman' });
    await c.ok(
      c.put(`/api/entities/${ids.root}/links`, {
        links: [{ entity_id: ids.house, relation: 'lives in' }],
      }),
    );
  });

  const body = (r: unknown) => ({ related: { [ids.house as string]: r } });

  it('LEAK TEST: with the entry as a placeholder no file of the zip holds its facing, its period or its name', async () => {
    const z = await exported(body({ mode: 'placeholder', name: STAND_HOUSE }), ids.root);
    const stub = placeholderId(s.ctx.secret, ids.root as string, ids.house as string);
    expect(z.names).toContain(`entities/${stub}.md`);
    expect(z.names).not.toContain(`entities/${ids.house}.md`);
    for (const gone of [FACING, 'facing', 'period', HOUSE, ids.house as string])
      expect(z.everything, gone).not.toContain(gone.toLowerCase());
    // The stub is a type and a name, and parses as an entry with no facts.
    const front = Entity.parse(parseEntityFile(z.text(`entities/${stub}.md`), stub).front);
    expect(front).toEqual({
      schema: 'seshatlas/entity/v1',
      id: stub,
      type: 'property',
      name: STAND_HOUSE,
    });
    expect(z.everything).toContain(STAND_HOUSE.toLowerCase());
  });

  it('LEAK TEST, control: brought along, the same entry carries its facts in its mirror file', async () => {
    const z = await exported(body({ mode: 'bring' }), ids.root);
    expect(z.names).toContain(`entities/${ids.house}.md`);
    const front = Entity.parse(
      parseEntityFile(z.text(`entities/${ids.house}.md`), ids.house as string).front,
    );
    expect(front.property).toEqual({ facing_degrees: Number(FACING), period: 8 });
    expect(z.text(`entities/${ids.house}.md`)).toContain(`facing_degrees: ${FACING}`);
  });
});

// MM.3c.1: the typed spellings of an entity. Own entries again, so the fixture above and its exact lists stay as they were.
describe('spellings (MM.3c.1)', () => {
  const LATIN = 'Valdemar Quenby-Rood';
  const HEBREW = 'אברהם קנבי';
  const POINTED = 'אַבְרָהָם קַנְבִּי';
  const BROUGHT_LATIN = 'Beatrix Lonsdale-Voe';
  const STAND_PERSON = 'Stand-in Valdemar';
  const ids = {} as Record<'root' | 'placeholder' | 'brought', string>;

  beforeAll(async () => {
    ids.placeholder = await create({
      type: 'person',
      name: 'Pat Placeholder',
      spellings: { latin: LATIN, hebrew: POINTED },
    });
    ids.brought = await create({
      type: 'person',
      name: 'Bea Brought',
      spellings: { latin: BROUGHT_LATIN },
    });
    ids.root = await create({
      type: 'person',
      name: 'Rhea Spellroot',
      // the spellings of the placeholder, typed into the root's own text in both scripts, with and without points
      summary: `Often asks after ${LATIN} and ${POINTED}; ${HEBREW} is how a friend writes it.`,
    });
    await c.ok(
      c.put(`/api/entities/${ids.root}/links`, {
        links: [
          { entity_id: ids.placeholder, relation: `cousin of ${LATIN}` },
          { entity_id: ids.brought, relation: 'friend' },
        ],
      }),
    );
    await c.ok(
      c.post(`/api/entities/${ids.root}/stories`, {
        date: '2026-09-12',
        text: `Story: ${LATIN} wrote ל${HEBREW} on the card.`,
        tags: [],
      }),
    );
    await read({
      querent: { type: 'entity', id: ids.root },
      question: `Should I call ${LATIN.toUpperCase()} or ${POINTED}?`,
    });
  });

  const body = (placeholder: unknown) => ({
    related: {
      [ids.placeholder as string]: placeholder,
      [ids.brought as string]: { mode: 'bring' },
    },
  });

  it('LEAK TEST: with the entry as a placeholder no file of the zip holds its spellings, in any script or case', async () => {
    const z = await exported(body({ mode: 'placeholder', name: STAND_PERSON }), ids.root);
    const stub = placeholderId(s.ctx.secret, ids.root as string, ids.placeholder as string);
    expect(z.names).toContain(`entities/${stub}.md`);
    expect(z.names).not.toContain(`entities/${ids.placeholder}.md`);
    for (const gone of [
      LATIN,
      'quenby',
      'valdemar quenby',
      'Pat Placeholder',
      HEBREW,
      'אברהם',
      'קנבי',
      POINTED,
      ids.placeholder as string,
    ])
      expect(z.everything, gone).not.toContain(gone.toLowerCase());
    // The stub is a type and a name, and parses as an entry with no spellings.
    const front = Entity.parse(parseEntityFile(z.text(`entities/${stub}.md`), stub).front);
    expect(front).toEqual({
      schema: 'seshatlas/entity/v1',
      id: stub,
      type: 'person',
      name: STAND_PERSON,
    });
    // the control that the scan can see: the stand-in is where the spelling was
    expect(z.everything).toContain(STAND_PERSON.toLowerCase());
    expect(z.text(`entities/${ids.root}.md`)).toContain(`Often asks after ${STAND_PERSON}`);
  });

  it('LEAK TEST, control: brought along, the same entry carries its spellings in its mirror file', async () => {
    const z = await exported(
      {
        related: {
          [ids.placeholder as string]: { mode: 'bring' },
          [ids.brought as string]: { mode: 'bring' },
        },
      },
      ids.root,
    );
    for (const [entry, spellings] of [
      [ids.placeholder, { latin: LATIN, hebrew: HEBREW }],
      [ids.brought, { latin: BROUGHT_LATIN }],
    ] as const) {
      const front = Entity.parse(
        parseEntityFile(z.text(`entities/${entry}.md`), entry as string).front,
      );
      expect(front.spellings).toEqual(spellings);
    }
    expect(z.text(`entities/${ids.placeholder}.md`)).toContain(LATIN);
    expect(z.everything).toContain(HEBREW);
  });

  it('a brought entry’s spellings travel while the placeholder’s do not, in one zip', async () => {
    const z = await exported(body({ mode: 'placeholder', name: STAND_PERSON }), ids.root);
    const front = Entity.parse(
      parseEntityFile(z.text(`entities/${ids.brought}.md`), ids.brought as string).front,
    );
    expect(front.spellings).toEqual({ latin: BROUGHT_LATIN });
    expect(z.everything).not.toContain(LATIN.toLowerCase());
  });

  it('the placeholder-name check refuses a stand-in that equals a spelling in the file', async () => {
    const res = await post(ids.root as string, body({ mode: 'placeholder', name: BROUGHT_LATIN }));
    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('PLACEHOLDER_NAME_TAKEN');
  });
});
