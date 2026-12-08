// sqlite-only: raw SQLite handle (sqliteClient)
// Mirror round trip (SPEC P5, §14.3): database -> mirror -> empty database -> mirror must give the
// same files byte for byte (except index.yaml's exported_at), the same rows and the same API views.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type EntityDetail,
  type EntityView,
  newId,
  type ReadingDetail,
  shortId,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { attachmentPath } from '../attachments/files.js';
import type { AppContext } from '../context.js';
import {
  attachments,
  exportRecords,
  followups,
  interpretations,
  packOverlays,
  predictions,
  tags,
} from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { reindexReading } from '../readings/store.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { exportMirror } from './export.js';
import { attrValue, escapeText, MirrorError, unescapeText } from './format.js';
import { importMirror } from './import.js';

/** Every file of a tree, path -> bytes; index.yaml without its exported_at line. */
async function tree(root: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const name of (await readdir(root, { recursive: true, withFileTypes: true }))
    .filter((d) => d.isFile())
    .map((d) => join(d.parentPath, d.name).slice(root.length + 1))
    .sort()) {
    const bytes = await readFile(join(root, name));
    out.set(
      name,
      name === 'index.yaml'
        ? bytes.toString('utf8').replace(/^exported_at: .*$/m, '')
        : createHash('sha256').update(bytes).digest('hex'),
    );
  }
  return out;
}

const TABLES: Record<string, string> = {
  users: 'SELECT id, created_at, updated_at FROM users',
  settings: 'SELECT * FROM settings',
  packs: 'SELECT * FROM packs ORDER BY pack_id, version',
  pack_overlays: 'SELECT * FROM pack_overlays ORDER BY deck_id',
  user_prompts: 'SELECT * FROM user_prompts',
  user_annotations: 'SELECT * FROM user_annotations ORDER BY id',
  readings: 'SELECT * FROM readings ORDER BY id',
  placements: 'SELECT * FROM placements ORDER BY id',
  revisions: 'SELECT * FROM revisions ORDER BY id',
  tags: 'SELECT * FROM tags ORDER BY name',
  reading_tags: 'SELECT * FROM reading_tags ORDER BY reading_id, name',
  export_records: 'SELECT * FROM export_records ORDER BY id',
  interpretations: 'SELECT * FROM interpretations ORDER BY id',
  predictions: 'SELECT * FROM predictions ORDER BY id',
  followups: 'SELECT * FROM followups ORDER BY id',
  attachments: 'SELECT * FROM attachments ORDER BY id',
  audit_events: 'SELECT * FROM audit_events ORDER BY id',
  tombstones: 'SELECT * FROM tombstones ORDER BY id',
  fts: `SELECT r.id, f.question, f.context_notes, f.tags, f.cards, f.interpretations, f.entities
        FROM readings_fts f JOIN readings r ON r.seq = f.rowid ORDER BY r.id`,
  entities: 'SELECT * FROM entities ORDER BY id',
  entity_aliases: 'SELECT * FROM entity_aliases ORDER BY entity_id, position',
  entity_stories: 'SELECT * FROM entity_stories ORDER BY id',
  entity_links: 'SELECT * FROM entity_links ORDER BY entity_id, position',
  consent_records: 'SELECT * FROM consent_records ORDER BY id',
  pseudonym_counters: 'SELECT * FROM pseudonym_counters ORDER BY type',
  reading_mentions: 'SELECT * FROM reading_mentions ORDER BY reading_id, position',
  // Snapshots are carried by the mirror, a reading's (ADR-0018) and an entity's derived charts
  // (ADR-0026): same ids and created_at after a rebuild.
  context_snapshots: `SELECT owner_type, owner_id, id, provider_id, provider_version, input_hash, as_of,
        location, payload, rendered_text, created_at
        FROM context_snapshots ORDER BY owner_type, owner_id, provider_id`,
  entities_fts: `SELECT e.id, f.name, f.aliases, f.summary, f.stories
        FROM entities_fts f JOIN entities e ON e.seq = f.rowid ORDER BY e.id`,
};

/** Raw rows (JSON columns as stored text), so key order and bytes are compared too. */
function dump(ctx: AppContext): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {};
  for (const [name, q] of Object.entries(TABLES))
    out[name] = sqliteClient(ctx.db)
      .prepare(q)
      .all()
      .map((row) => {
        const { seq: _seq, ...rest } = row as Record<string, unknown>;
        return rest;
      });
  return out;
}

/** SPEC §15: export -> wipe -> import -> identical bundle hashes, for every variant that applies. */
async function compareBundleHashes(
  before: TestServer,
  after: TestServer,
  ids: string[],
): Promise<void> {
  const bodies = [
    {},
    { variant: 'minimal' },
    { variant: 'continue', question: 'And now?' },
    { redaction_profile: 'pseudonymize' },
    { redaction_profile: 'none' },
  ];
  let compared = 0;
  for (const id of ids)
    for (const body of bodies) {
      const path = `/api/readings/${id}/bundle-preview`;
      const [x, y] = [await before.client.post(path, body), await after.client.post(path, body)];
      expect([id, y.status]).toEqual([id, x.status]); // trashed readings: 404 on both sides
      if (x.status !== 200) continue;
      const [hx, hy] = [
        ((await x.json()) as { bundle_hash: string }).bundle_hash,
        ((await y.json()) as { bundle_hash: string }).bundle_hash,
      ];
      expect([id, body, hy]).toEqual([id, body, hx]);
      compared++;
    }
  expect(compared).toBeGreaterThanOrEqual(3);
}

const ts = (min: number) => `2026-10-31T18:${String(min).padStart(2, '0')}:00+08:00`;
const HASH = `sha256:${'ab'.repeat(32)}`;
const TRICKY = [
  'Line one with -- dashes and a fake end:',
  '<!-- /interpretation -->',
  '<!\\-- already escaped looking <!- partial',
  '```json',
  '{"not": "the trailer"}',
  '```',
  '团队很累。カード — ✓',
  '',
].join('\n');

describe('mirror round trip', () => {
  let a: TestServer;
  let b: TestServer;
  const ids: string[] = [];
  const entityIds: string[] = [];
  const before = new Map<string, ReadingDetail>();
  const entitiesBefore = new Map<string, EntityDetail>();
  let rowsBefore: Record<string, unknown[]>;

  beforeAll(async () => {
    a = await testServer();
    b = await testServer();
    const c = a.client;
    await c.setup();
    const post = async (body: unknown) =>
      (await c.ok<ReadingDetail>(c.post('/api/readings', body))).reading.id;

    const r1 = await post(threeCard());
    const r2 = await post(
      threeCard({
        question: 'Line 1 <!-- followup id=x -->\n---\n  indented: yes\nend -- here\n',
        context_notes: 'yes',
        tags: ['work', '123', 'café'],
        placements: [
          { role: 'position', position_key: 'p1', card_ref: 'rws-1909/cups-03', sequence: 1 },
          {
            role: 'position',
            position_key: 'p2',
            card_ref: 'rws-1909/major-17',
            rotation_deg: 180,
            sequence: 2,
          },
          { role: 'position', position_key: 'p3', card_ref: 'rws-1909/wands-05', sequence: 3 },
          {
            role: 'jumper',
            position_key: null,
            card_ref: 'rws-1909/major-14',
            sequence: 4,
            note: 'flew out',
          },
          { role: 'clarifier', clarifies: 'p2', card_ref: 'rws-1909/swords-queen', sequence: 5 },
        ],
      }),
    );
    const r3 = await post(
      threeCard({
        question: '这件事会顺利吗？',
        spread_ref: null,
        tags: [],
        placements: [{ role: 'extra', card_ref: 'rws-1909/major-00', sequence: 1 }],
      }),
    );
    const same = await post(threeCard()); // same minute and slug as r1: file name collision
    const trashed = await post(
      threeCard({ question: 'Trash me', occurred_at: '2026-01-02T03:04:00+08:00' }),
    );
    const purged = await post(threeCard({ question: 'Purge me' }));
    ids.push(r1, r2, r3, same, trashed);

    // The personal prompt pack (ADR-0041): a block, two template versions and a trashed block travel in settings.yaml.
    const mine = await c.ok<{ id: string }>(
      c.post('/api/prompts/personal/blocks', {
        category: 'persona',
        title: { en: 'My voice', 'zh-CN': '我的口吻' },
        body: { en: 'Speak plainly: {{reading.question}}\n', 'zh-CN': '请直说。' },
      }),
      201,
    );
    const oldBlock = await c.ok<{ id: string }>(
      c.post('/api/prompts/personal/blocks', {
        category: 'guardrail',
        title: { en: 'Old' },
        body: { en: 'Old.' },
      }),
      201,
    );
    await c.ok(c.delete(`/api/prompts/personal/blocks/${oldBlock.id}`));
    const tpl = await c.ok<{ id: string }>(
      c.post('/api/prompts/personal/templates', {
        name: { en: 'Mine' },
        blocks: [mine.id, 'method.tarot-core'],
        variables: { tone: 'warm' },
      }),
      201,
    );
    await c.ok(
      c.put(`/api/prompts/personal/templates/${tpl.id}`, {
        name: { en: 'Mine' },
        blocks: [mine.id],
        order_mode: 'manual',
      }),
    );

    await c.ok(
      c.patch(`/api/readings/${r1}`, {
        expected_revision: 1,
        question: 'Launch the beta now?',
        reason: 'clearer',
      }),
    );
    await c.ok(c.delete(`/api/readings/${trashed}`));
    await c.ok(c.delete(`/api/readings/${purged}`));
    await c.ok(c.post(`/api/readings/${purged}/purge`, { confirm: shortId(purged) }));

    // Interpretations, predictions, follow-ups, exports and attachments go in directly: their
    // routes are another work package.
    const db = a.ctx.db;
    const user = (await c.ok<{ name: string }>(c.get('/api/settings'))).name;
    expect(user).toBe('Ada');
    const userId = sqliteClient(a.ctx.db).prepare('SELECT id FROM users').pluck().get() as string;
    const promptRef = {
      template_id: 'tpl.standard-tarot',
      template_version: 1,
      blocks: ['persona.reader', 'output.trailer'],
      toggles: { deck_meanings: true, history: 3 },
      redaction_profile: 'none' as const,
      bundle_hash: HASH,
      bundle_variant: 'full' as const,
    };
    const exportId = newId();
    await db.exec(
      db.insert(exportRecords).values([
        {
          id: exportId,
          user_id: userId,
          reading_id: r1,
          reading_revision: 2,
          entity_ids: [],
          variant: 'full',
          redaction_profile: 'none',
          destination: 'clipboard',
          bundle_hash: HASH,
          bytes: 4321,
          prompt_ref: promptRef,
          created_at: ts(1),
        },
        {
          id: newId(),
          user_id: userId,
          reading_id: null,
          reading_revision: null,
          entity_ids: [],
          variant: 'history',
          redaction_profile: 'strip',
          destination: 'mcp:claude-desktop',
          bundle_hash: HASH,
          bytes: 10,
          prompt_ref: null,
          created_at: ts(2),
        },
      ]),
    );
    const base = {
      reading_id: r1,
      reading_revision: 2,
      status_changed_at: null,
      structured: null,
      trailer_error: null,
      prompt_ref: null,
      export_record_id: null,
      language: 'en',
      rating: null,
      updated_at: ts(5),
      deleted_at: null,
    };
    const llm = {
      type: 'llm' as const,
      name: 'Claude',
      provider: 'anthropic',
      model: 'claude-fable-5-1',
      client_id: null,
    };
    const accepted = newId();
    const pending = newId();
    await db.exec(
      db.insert(interpretations).values([
        {
          ...base,
          id: accepted,
          author: llm,
          author_type: 'llm',
          provider: 'anthropic',
          channel: 'paste',
          status: 'accepted',
          body_markdown: TRICKY,
          structured: {
            seshatlas_trailer: 1,
            summary: 'A staged beta <!-- not a marker --> wins.',
            themes: ['pacing', '节奏'],
            predictions: [
              { text: 'Pressure eases', horizon: { kind: 'relative', relative: '4-6 weeks' } },
            ],
            cards_referenced: ['The Moon'],
          },
          prompt_ref: promptRef,
          export_record_id: exportId,
          rating: 4,
          created_at: ts(3),
        },
        {
          ...base,
          id: pending,
          author: { ...llm, client_id: 'mcp-client-1' },
          author_type: 'llm',
          provider: 'anthropic',
          channel: 'mcp',
          status: 'pending',
          body_markdown: 'Pending text without newline',
          trailer_error: 'Trailer JSON: Unexpected token } in "--x"',
          language: 'und',
          created_at: ts(4),
        },
        {
          ...base,
          id: newId(),
          author: llm,
          author_type: 'llm',
          provider: 'anthropic',
          channel: 'mcp',
          status: 'rejected',
          status_changed_at: ts(6),
          body_markdown: '\n\nstarts and ends with blank lines\n\n',
          created_at: ts(5),
        },
        {
          ...base,
          id: newId(),
          author: { type: 'human', name: 'Ada' },
          author_type: 'human',
          provider: null,
          channel: 'manual',
          status: 'accepted',
          body_markdown: 'My own take. 我的看法。',
          language: 'zh-CN',
          created_at: ts(7),
          deleted_at: ts(8),
        },
      ]),
    );
    const p1 = newId();
    await db.exec(
      db.insert(predictions).values([
        {
          id: p1,
          interpretation_id: accepted,
          reading_id: r1,
          text: 'Pressure eases -- soon',
          horizon: {
            kind: 'relative',
            from: '2026-11-28',
            to: '2026-12-12',
            relative: '4-6 weeks',
          },
          confidence: 0.6,
          check_in_at: '2026-12-05T09:00:00+08:00',
          check_in_ms: Date.parse('2026-12-05T01:00:00Z'),
          status: 'partly',
          created_at: ts(3),
          updated_at: ts(9),
          deleted_at: null,
        },
        {
          id: newId(),
          interpretation_id: accepted,
          reading_id: r1,
          text: 'Withdrawn one',
          horizon: { kind: 'open', from: null, to: null, relative: null },
          confidence: null,
          check_in_at: null,
          check_in_ms: null,
          status: 'open',
          created_at: ts(3),
          updated_at: ts(9),
          deleted_at: ts(10),
        },
      ]),
    );
    await db.exec(
      db.insert(followups).values([
        {
          id: newId(),
          reading_id: r1,
          prediction_id: p1,
          recorded_at: '2026-12-05T09:00:00+08:00',
          recorded_ms: Date.parse('2026-12-05T01:00:00Z'),
          outcome: 'partly',
          text: 'Closed beta went to two teams.\n<!-- /followup -->',
          rating: 4,
          created_at: ts(11),
          updated_at: ts(11),
          deleted_at: null,
        },
        {
          id: newId(),
          reading_id: r1,
          prediction_id: null,
          recorded_at: '2026-12-06T09:00:00+08:00',
          recorded_ms: Date.parse('2026-12-06T01:00:00Z'),
          outcome: 'unclear',
          text: '',
          rating: null,
          created_at: ts(12),
          updated_at: ts(12),
          deleted_at: null,
        },
      ]),
    );
    const photo = Buffer.from('not really a webp, but bytes are bytes');
    const sha = createHash('sha256').update(photo).digest('hex');
    const file = attachmentPath(a.ctx, sha, 'webp');
    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, photo);
    await db.exec(
      db.insert(attachments).values([
        {
          id: newId(),
          user_id: userId,
          owner_type: 'reading',
          owner_id: r1,
          kind: 'photo',
          mime: 'image/webp',
          bytes: photo.length,
          sha256: sha,
          ext: 'webp',
          width: 640,
          height: 480,
          caption: 'the table',
          exif_stripped: true,
          created_at: ts(13),
          deleted_at: null,
        },
        {
          id: newId(),
          user_id: userId,
          owner_type: 'reading',
          owner_id: r2,
          kind: 'photo',
          mime: 'image/webp',
          bytes: photo.length,
          sha256: sha,
          ext: 'webp',
          width: null,
          height: null,
          caption: null,
          exif_stripped: false,
          created_at: ts(14),
          deleted_at: ts(15),
        },
        {
          id: newId(),
          user_id: userId,
          owner_type: 'interpretation',
          owner_id: accepted,
          kind: 'report',
          mime: 'image/webp',
          bytes: photo.length,
          sha256: sha,
          ext: 'webp',
          width: null,
          height: null,
          caption: null,
          exif_stripped: true,
          created_at: ts(16),
          deleted_at: null,
        },
      ]),
    );
    await db.exec(
      db
        .update(tags)
        .set({ color: '#aa3300', description: 'Day job' })
        .where(eq(tags.name, 'work')),
    );
    await db.exec(
      db.insert(packOverlays).values({
        user_id: userId,
        deck_id: 'rws-1909',
        doc: { locale: 'en', cards: { 'major-00': { keywords: ['leap'] } }, position_meanings: {} },
        updated_at: ts(17),
      }),
    );

    await reindexReading(a.ctx, db, r1); // as the interpretation routes do

    // Entities: a person (lunar birth, CJK alias, stories, one trashed), a client with two consents,
    // a project linked both ways, a trashed pet; r3 gets an entity querent, an @mention and a mention.
    const entity = async (body: unknown) =>
      (await c.ok<EntityView>(c.post('/api/entities', body), 201)).id;
    const alex = await entity({
      type: 'person',
      name: 'Alex Tan',
      aliases: ['Alex', '阿力'],
      relationship: 'colleague',
      summary: 'Works on the migration -- <!-- not a marker -->\nSecond line.',
      gender: 'female',
      birth: {
        calendar: 'lunar',
        lunar: { year: 1995, month: 2, day: 2 },
        time: '09:40',
        tz: 'Asia/Kuala_Lumpur',
        location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
        time_known: 'exact',
        source: 'told me directly',
      },
    });
    const mei = await entity({ type: 'person', name: 'Mei Lin', is_client: true });
    const lighthouse = await entity({ type: 'project', name: 'Project Lighthouse' });
    const pet = await entity({ type: 'pet', name: 'Biscuit', aliases: ['Bis'] });
    entityIds.push(alex, mei, lighthouse, pet);
    await c.ok(c.post(`/api/entities/${mei}/consent`, { llm_export: false, note: 'not yet' }), 201);
    await c.ok(
      c.post(`/api/entities/${mei}/consent`, {
        llm_export: true,
        redaction_min: 'pseudonymize',
        recorded_at: '2026-10-20T10:00:00+08:00',
      }),
      201,
    );
    await c.ok(
      c.put(`/api/entities/${alex}/links`, {
        links: [{ entity_id: lighthouse, relation: 'works on', note: 'beta -- launch' }],
      }),
    );
    await c.ok(
      c.put(`/api/entities/${lighthouse}/links`, {
        links: [{ entity_id: alex, relation: 'led by' }],
      }),
    );
    const story = async (date: string, text: string, tags: string[] = []) =>
      (
        await c.ok<{ id: string }>(
          c.post(`/api/entities/${alex}/stories`, { date, text, tags }),
          201,
        )
      ).id;
    await story('2026-09-12', 'Offered a transfer to Singapore.\n<!-- /story -->', [
      'career',
      '工作',
    ]);
    const gone = await story('2026-09-20', 'A note I took back.');
    await c.ok(c.delete(`/api/stories/${gone}`));
    await c.ok(c.delete(`/api/entities/${pet}`));
    await c.ok(
      c.patch(`/api/readings/${r3}`, {
        expected_revision: 1,
        querent: { type: 'entity', id: alex },
        context_notes: 'With @Project Lighthouse and the team.',
        mentions: [mei],
      }),
    );

    for (const id of ids) before.set(id, await c.ok<ReadingDetail>(c.get(`/api/readings/${id}`)));
    for (const id of entityIds)
      entitiesBefore.set(id, await c.ok<EntityDetail>(c.get(`/api/entities/${id}`)));
    rowsBefore = dump(a.ctx);
  });

  afterAll(async () => {
    await a?.close();
    await b?.close();
  });

  test('escaping is reversible and markers never hold "--"', () => {
    for (const s of [TRICKY, '<!<!--', '<!\\\\-', 'plain', '<!-->', '<!---->'])
      expect(unescapeText(escapeText(s))).toBe(s);
    expect(escapeText(TRICKY)).not.toContain('<!-');
    expect(attrValue('a--b')).not.toContain('--');
    expect(attrValue('claude-fable-5-1')).toBe('claude-fable-5-1');
    expect(JSON.parse(attrValue('x -- "y" -->'))).toBe('x -- "y" -->');
  });

  test('export, import into an empty database, export again: identical', async () => {
    const res = await a.client.ok<{ path: string; counts: Record<string, number> }>(
      a.client.post('/api/mirror/export'),
    );
    expect(res.path).toBe('mirror');
    expect(res.counts).toMatchObject({ readings: 5, entities: 4, tombstones: 1, attachments: 3 });
    const mirrorA = join(a.dir, 'mirror');
    const files = await tree(mirrorA);
    expect(
      [...files.keys()].filter((f) => f.startsWith('journal/') || f.startsWith('trash/')),
    ).toEqual([
      'journal/2026/2026-10-31-1748-three-card-launch-the-beta-now.md',
      'journal/2026/2026-10-31-1748-three-card-line-1-followup-id-x-indented-yes-end-here.md',
      `journal/2026/2026-10-31-1748-three-card-should-i-launch-the-beta-before-the-migration-is.md`,
      'journal/2026/2026-10-31-1748.md',
      'trash/2026/2026-01-02-0304-three-card-trash-me.md',
    ]);
    expect([...files.keys()]).toContain('packs/decks/rws-1909@1.0.0/deck.yaml');
    const r1File = await readFile(
      join(mirrorA, 'journal/2026/2026-10-31-1748-three-card-launch-the-beta-now.md'),
      'utf8',
    );
    expect(r1File).toContain('<!-- interpretation id=');
    expect(r1File).toContain('channel=mcp status=rejected');
    expect(r1File).toContain('\n<!\\-- /interpretation -->\n');
    expect([...files.keys()].filter((f) => f.startsWith('entities/'))).toEqual([
      'entities/alex-tan.md',
      'entities/biscuit.md',
      'entities/mei-lin.md',
      'entities/project-lighthouse.md',
    ]);
    const alexFile = await readFile(join(mirrorA, 'entities/alex-tan.md'), 'utf8');
    expect(alexFile).toContain('schema: seshatlas/entity/v1');
    expect(alexFile).toContain('calendar: lunar');
    expect(alexFile).not.toContain('birth_lunar');
    expect(alexFile).toContain('- works on: [[entities/project-lighthouse]]');
    expect(alexFile).toMatch(/## Trash\n\n### 2026-09-20\n\n<!-- story id=\S+ date=2026-09-20 /);
    expect(alexFile).toContain('\n<!\\-- /story -->\n');
    const r3File = await readFile(join(mirrorA, 'journal/2026/2026-10-31-1748.md'), 'utf8');
    expect(r3File).toContain(
      'Querent: [[entities/alex-tan]] · Mentions: [[entities/mei-lin]], [[entities/project-lighthouse]]',
    );
    expect(await readFile(join(mirrorA, 'settings.yaml'), 'utf8')).toContain('pseudonym_counters:');
    const index = await readFile(join(mirrorA, 'index.yaml'), 'utf8');
    expect(index).toContain('record_type: reading');
    const settingsYaml = await readFile(join(mirrorA, 'settings.yaml'), 'utf8');
    expect(settingsYaml).not.toMatch(/passphrase|ics_feed/);

    await expect(importMirror(a.ctx, mirrorA)).rejects.toThrow(MirrorError);

    const result = await importMirror(b.ctx, mirrorA);
    expect(result.readings).toBe(5);
    expect(result.entities).toBe(4);
    expect((await b.client.ok<{ state: string }>(b.client.get('/api/session'))).state).toBe(
      'needs_setup',
    );
    const rowsAfter = dump(b.ctx);
    for (const name of Object.keys(TABLES))
      expect([name, rowsAfter[name]]).toEqual([name, rowsBefore[name]]);

    const mirrorB = join(b.dir, 'mirror-b');
    await exportMirror(b.ctx, mirrorB);
    expect(await tree(mirrorB)).toEqual(files);

    await b.client.setup();
    for (const id of ids) {
      const after = await b.client.ok<ReadingDetail>(b.client.get(`/api/readings/${id}`));
      expect(after.reading.context_snapshots.map((x) => x.provider_id)).toEqual(['lunar', 'moon']);
      expect(before.get(id)?.reading.context_snapshots).toHaveLength(2);
      expect(after).toEqual(before.get(id)); // E2E-016: snapshots keep their ids and created_at too
    }
    // ADR-0026: an entity's derived charts keep their ids and created_at, like a reading's
    for (const id of entityIds)
      expect(await b.client.ok(b.client.get(`/api/entities/${id}`))).toEqual(
        entitiesBefore.get(id),
      );
    // lunar, moon, then 紫微, 八字 and the western natal chart (ADR-0047): all keep their ids across a rebuild
    expect(entitiesBefore.get(entityIds[0] ?? '')?.derived_charts).toHaveLength(5);
    await compareBundleHashes(a, b, ids);
  });

  test('a second export replaces the mirror; a non-mirror directory is refused', async () => {
    await exportMirror(a.ctx, join(a.dir, 'mirror'));
    await expect(exportMirror(a.ctx, join(a.dir, 'packs'))).rejects.toThrow(
      /not a Seshatlas mirror/,
    );
  });
});
