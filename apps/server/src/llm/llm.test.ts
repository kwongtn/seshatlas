// sqlite-only: raw SQLite handle (sqliteClient)
import {
  type BundleRender,
  type CreatedInterpretation,
  type ExportResult,
  type FollowUpResult,
  newId,
  type Prediction,
  type ReadingDetail,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { interpretations, predictions } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let reading: ReadingDetail;

const TRAILER = {
  seshatlas_trailer: 1,
  summary: 'A staged beta is favoured.',
  predictions: [
    {
      text: 'Stakeholder pressure eases once something visible ships.',
      horizon: { kind: 'relative', relative: '2-3 weeks' },
      confidence: 0.6,
    },
    { text: '', horizon: { kind: 'open' } },
  ],
  cards_referenced: ['Eight of Pentacles', 'Two of Swords (reversed)', 'The Moon', 'The Tower'],
};
const PASTE = `## Reading\n\nA staged beta. 星币八 shows craft.\n\n\`\`\`json\n${JSON.stringify(TRAILER)}\n\`\`\`\n`;

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  reading = await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201);
}, 60_000);
afterAll(() => s.close());

const url = (p: string) => `/api/readings/${reading.reading.id}${p}`;
const count = (table: string) =>
  (sqliteClient(s.ctx.db).prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;

describe('bundles and exports (P7)', () => {
  it('previews deterministically without recording anything', async () => {
    const a = await c.ok<BundleRender>(c.post(url('/bundle-preview'), {}));
    const b = await c.ok<BundleRender>(c.post(url('/bundle-preview'), {}));
    expect(a.bundle_hash).toBe(b.bundle_hash);
    expect(a.markdown).toBe(b.markdown);
    expect(a.markdown).toContain('## Draw');
    expect(a.markdown).toContain('Do not add, remove, replace, reorder or "draw" cards');
    expect(a.prompt_ref.template_id).toBe('tpl.standard-tarot');
    expect(count('export_records')).toBe(0);
    const minimal = await c.ok<BundleRender>(
      c.post(url('/bundle-preview'), { variant: 'minimal' }),
    );
    expect(minimal.bundle_hash).not.toBe(a.bundle_hash);
    const res = await c.post(url('/bundle-preview'), { template_id: 'tpl.does-not-exist' });
    expect(res.status).toBe(422);
  });

  it('records every export with revision, prompt provenance and byte length', async () => {
    const out = await c.ok<ExportResult>(
      c.post(url('/exports'), { destination: 'clipboard', format: 'markdown_json' }),
      201,
    );
    expect(out.export_record.bytes).toBe(Buffer.byteLength(out.content, 'utf8'));
    expect(out.export_record).toMatchObject({
      reading_revision: 1,
      destination: 'clipboard',
      variant: 'full',
    });
    expect(out.export_record.prompt_ref?.bundle_hash).toBe(out.bundle_hash);
    expect(out.content).toContain('```json');
    expect(out.filename).toMatch(/\.md$/);
    const list = await c.ok<{ id: string }[]>(c.get(url('/exports')));
    expect(list.map((e) => e.id)).toEqual([out.export_record.id]);
    expect(
      sqliteClient(s.ctx.db)
        .prepare("SELECT count(*) AS n FROM audit_events WHERE action = 'export.create'")
        .get(),
    ).toEqual({ n: 1 });
  });
});

describe('interpretations (P2, P10)', () => {
  let exportId: string;
  let created: CreatedInterpretation;

  it('saves a pasted answer, extracts the trailer and creates predictions', async () => {
    const exp = await c.ok<ExportResult>(
      c.post(url('/exports'), { destination: 'file', format: 'markdown' }),
      201,
    );
    exportId = exp.export_record.id;
    created = await c.ok<CreatedInterpretation>(
      c.post(url('/interpretations'), {
        channel: 'paste',
        body_markdown: PASTE,
        author: { provider: 'anthropic', model: 'claude-fable-5-1' },
        export_record_id: exportId,
      }),
      201,
    );
    const i = created.interpretation;
    expect(i).toMatchObject({
      status: 'accepted',
      channel: 'paste',
      reading_revision: 1,
      trailer_error: null,
    });
    expect(i.author).toEqual({
      type: 'llm',
      name: 'claude-fable-5-1',
      provider: 'anthropic',
      model: 'claude-fable-5-1',
      client_id: null,
    });
    expect(i.body_markdown).not.toContain('seshatlas_trailer');
    expect(i.structured?.summary).toBe('A staged beta is favoured.');
    expect(i.prompt_ref?.bundle_hash).toBe(exp.bundle_hash);
    expect(i.invented_cards).toEqual(['The Tower']);
    expect(created.predictions).toHaveLength(1); // the empty skeleton prediction creates nothing
    expect(created.predictions[0]?.horizon.kind).toBe('relative');
    expect(created.predictions[0]?.check_in_at).toBeTruthy();
  });

  it('keeps a malformed trailer as text and never fails the save', async () => {
    const out = await c.ok<CreatedInterpretation>(
      c.post(url('/interpretations'), {
        channel: 'paste',
        body_markdown: 'Text.\n```json\n{ "seshatlas_trailer": 1, "predictions": "nope" }\n```',
        author: { provider: 'local', model: 'llama3.1:8b' },
      }),
      201,
    );
    expect(out.interpretation.structured).toBeNull();
    expect(out.interpretation.trailer_error).toBeTruthy();
    expect(out.interpretation.body_markdown).toContain('seshatlas_trailer');
    expect(out.predictions).toEqual([]);
  });

  it('rejects an export of another reading', async () => {
    const other = await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201);
    const res = await c.post(`/api/readings/${other.reading.id}/interpretations`, {
      channel: 'paste',
      body_markdown: 'x',
      author: { provider: 'local', model: 'm' },
      export_record_id: exportId,
    });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('REFERENCE_INVALID');
  });

  it('writes, rates and edits a manual interpretation; pasted text stays as received', async () => {
    const own = await c.ok<CreatedInterpretation>(
      c.post(url('/interpretations'), {
        channel: 'manual',
        body_markdown: 'My own reading of it.',
      }),
      201,
    );
    expect(own.interpretation.author).toEqual({ type: 'human', name: 'Ada' });
    expect(own.interpretation.prompt_ref).toBeNull();
    const edited = await c.ok<{ body_markdown: string; rating: number }>(
      c.patch(`/api/interpretations/${own.interpretation.id}`, {
        body_markdown: 'Edited.',
        rating: 4,
      }),
    );
    expect(edited).toMatchObject({ body_markdown: 'Edited.', rating: 4 });
    const immutable = await c.patch(`/api/interpretations/${created.interpretation.id}`, {
      body_markdown: 'tamper',
    });
    expect(immutable.status).toBe(409);
    expect(((await immutable.json()) as { code: string }).code).toBe('INTERPRETATION_IMMUTABLE');
    await c.ok(c.patch(`/api/interpretations/${created.interpretation.id}`, { rating: 5 }));
  });
});

describe('predictions, follow-ups, open loops and the ICS feed', () => {
  let prediction: Prediction;

  it('adds a manual prediction with the default check-in', async () => {
    const list = await c.ok<{ id: string }[]>(c.get(url('/interpretations')));
    prediction = await c.ok<Prediction>(
      c.post(`/api/interpretations/${list[0]?.id}/predictions`, {
        text: 'Launch slips a week.',
        horizon: { kind: 'relative', relative: '4-6 weeks' },
      }),
      201,
    );
    expect(prediction.horizon).toMatchObject({ kind: 'relative', relative: '4-6 weeks' });
    expect(prediction.horizon.to).toMatch(/^2026-12-/);
    expect(prediction.check_in_at?.startsWith(`${prediction.horizon.to}T17:48:00`)).toBe(true);
    const moved = await c.ok<Prediction>(
      c.patch(`/api/predictions/${prediction.id}`, { check_in_at: '2026-11-02T09:00:00+08:00' }),
    );
    expect(moved.check_in_at).toBe('2026-11-02T09:00:00+08:00');
  });

  it('lists due check-ins and sets prediction status from follow-ups', async () => {
    const loops = await c.ok<{ items: { prediction: { id: string } }[] }>(c.get('/api/open-loops'));
    expect(loops.items.map((x) => x.prediction.id)).toContain(prediction.id);
    const fu = await c.ok<FollowUpResult>(
      c.post(url('/followups'), {
        prediction_id: prediction.id,
        outcome: 'partly',
        text: 'It slipped three days.',
        rating: 4,
      }),
      201,
    );
    expect(fu.prediction?.status).toBe('partly');
    const later = await c.ok<FollowUpResult>(
      c.post(url('/followups'), { prediction_id: prediction.id, outcome: 'happened' }),
      201,
    );
    expect(later.prediction?.status).toBe('confirmed');
    const after = await c.ok<{ items: { prediction: { id: string } }[] }>(c.get('/api/open-loops'));
    expect(after.items.map((x) => x.prediction.id)).not.toContain(prediction.id);
    await c.ok(c.delete(`/api/followups/${later.followup.id}`));
    const detail = await c.ok<ReadingDetail>(c.get(url('')));
    expect(detail.predictions.find((p) => p.id === prediction.id)?.status).toBe('partly');
    await c.ok(c.delete(`/api/followups/${fu.followup.id}`));
    const back = await c.ok<ReadingDetail>(c.get(url('')));
    expect(back.predictions.find((p) => p.id === prediction.id)?.status).toBe('open');
    await c.ok(c.post(`/api/followups/${fu.followup.id}/restore`));
    const restored = await c.ok<ReadingDetail>(c.get(url('')));
    expect(restored.predictions.find((p) => p.id === prediction.id)?.status).toBe('partly');
    // A follow-up may not point at a prediction of another reading.
    const other = await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201);
    const bad = await c.post(`/api/readings/${other.reading.id}/followups`, {
      prediction_id: prediction.id,
      outcome: 'unclear',
    });
    expect(bad.status).toBe(422);
  });

  it('serves the ICS feed only with the current token', async () => {
    const off = await c.get('/api/feeds/checkins.ics?token=0123456789abcdef0123');
    expect(off.status).toBe(404);
    const { url: feed } = await c.ok<{ url: string }>(c.post('/api/settings/ics-feed'));
    const path = new URL(feed).pathname + new URL(feed).search;
    const anon = s.newClient(); // no session cookie: the token alone authorises
    const res = await anon.get(path);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/calendar');
    const ics = await res.text();
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('SUMMARY:Seshatlas check-in');
    expect(ics).not.toContain('Stakeholder'); // journal text stays home
    expect(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    const settings = await c.ok<{ ics_feed_url: string }>(c.get('/api/settings'));
    expect(settings.ics_feed_url).toBe(feed);
    expect(
      JSON.stringify(sqliteClient(s.ctx.db).prepare('SELECT * FROM settings').all()),
    ).not.toContain(new URL(feed).searchParams.get('token'));
    await c.ok(c.post('/api/settings/ics-feed')); // rotate
    expect((await anon.get(path)).status).toBe(404);
    await c.ok(c.delete('/api/settings/ics-feed'));
    expect((await c.ok<{ ics_feed_url: null }>(c.get('/api/settings'))).ics_feed_url).toBeNull();
  });
});

describe('P10: only accepted, non-deleted interpretations are read', () => {
  it('hides pending, rejected and deleted items everywhere', async () => {
    const r = await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ question: 'P10 check?' })),
      201,
    );
    const now = '2026-10-31T18:00:00+08:00';
    const base = {
      reading_id: r.reading.id,
      reading_revision: 1,
      author: { type: 'llm' as const, name: 'agent', provider: 'x', model: 'y', client_id: 'c1' },
      author_type: 'llm' as const,
      provider: 'x',
      channel: 'mcp' as const,
      status_changed_at: null,
      structured: { seshatlas_trailer: 1 as const, summary: 'agent summary' },
      trailer_error: null,
      prompt_ref: null,
      export_record_id: null,
      language: 'en',
      rating: null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
    for (const status of ['pending', 'rejected'] as const) {
      const id = newId();
      await s.ctx.db.exec(
        s.ctx.db
          .insert(interpretations)
          .values({ ...base, id, status, body_markdown: `${status} text` }),
      );
      await s.ctx.db.exec(
        s.ctx.db.insert(predictions).values({
          id: newId(),
          interpretation_id: id,
          reading_id: r.reading.id,
          text: `${status} prediction`,
          horizon: { kind: 'open', from: null, to: null, relative: null },
          confidence: null,
          check_in_at: '2026-11-01T09:00:00+08:00',
          check_in_ms: Date.parse('2026-11-01T01:00:00Z'),
          status: 'open',
          created_at: now,
          updated_at: now,
          deleted_at: null,
        }),
      );
    }
    const manual = await c.ok<CreatedInterpretation>(
      c.post(`/api/readings/${r.reading.id}/interpretations`, {
        channel: 'manual',
        body_markdown: 'Deleted later.',
      }),
      201,
    );
    await c.ok(c.delete(`/api/interpretations/${manual.interpretation.id}`));

    const detail = await c.ok<ReadingDetail>(c.get(`/api/readings/${r.reading.id}`));
    expect(detail.interpretations).toEqual([]);
    expect(detail.predictions).toEqual([]);
    expect(await c.ok(c.get(`/api/readings/${r.reading.id}/interpretations`))).toEqual([]);
    const loops = await c.ok<{ items: { prediction: { text: string } }[] }>(
      c.get('/api/open-loops?until=2027-01-01T00:00:00Z'),
    );
    expect(loops.items.map((x) => x.prediction.text).join()).not.toMatch(/pending|rejected/);
    const cont = await c.post(`/api/readings/${r.reading.id}/bundle-preview`, {
      variant: 'continue',
      question: 'And now?',
    });
    const md = ((await cont.json()) as BundleRender).markdown;
    expect(md).not.toContain('pending text');
    expect(md).not.toContain('rejected text');
    expect(md).not.toContain('Deleted later.');
    const list = await c.ok<{
      items: { interpretation_count: number; open_prediction_count: number }[];
    }>(c.get('/api/readings?q=P10'));
    expect(list.items[0]).toMatchObject({ interpretation_count: 0, open_prediction_count: 0 });
    // Restore brings the person's own text back.
    await c.ok(c.post(`/api/interpretations/${manual.interpretation.id}/restore`));
    expect(
      (await c.ok<ReadingDetail>(c.get(`/api/readings/${r.reading.id}`))).interpretations,
    ).toHaveLength(1);
    // A trashed reading leaves open loops.
    await c.ok(c.delete(url('')));
    const gone = await c.ok<{ items: { reading: { id: string } }[] }>(
      c.get('/api/open-loops?until=2027-01-01T00:00:00Z'),
    );
    expect(gone.items.map((x) => x.reading.id)).not.toContain(reading.reading.id);
  });
});
