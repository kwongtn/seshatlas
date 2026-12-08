// sqlite-only: raw SQLite handle (sqliteClient)
// A person's purge and their MRE cases (brief D4, contracts 6.4): the cases stay and are detached, the owner's own words in them are scrubbed
// only when the purge scrubs, the preview counts what the purge does, and the audit holds counts. Cases are inserted straight into the
// tables (the pack and the routes are other briefs' business); the purge itself goes through the real routes.
import {
  AnswersMap,
  CaseRevisionSnapshot,
  CaseSettings,
  type CaseSummaryCache,
  EntityPurgePreview,
  type EntityPurgeResult,
  type EntityView,
  newId,
  RECTIFY_ENGINE_VERSION,
  shortId,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditEvents,
  rectificationCaseRevisions,
  rectificationCases,
  users,
} from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

const NONE = { mentions: false, plain_names: false };
const ALL = { mentions: true, plain_names: true };
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const db = () => s.ctx.db;
const T = '2026-11-12T10:00:00+08:00';
const SUMMARY: CaseSummaryCache = {
  input_hash: 'a'.repeat(64),
  engine_version: RECTIFY_ENGINE_VERSION,
  stage: 'hard',
  runner: 'browser-worker',
  capabilities: [],
  computed_at: T,
  measure: { total_ms: 1, windows: 1, days: 1, hours_per_day: 1 },
  best: [],
  conflicts: 0,
};
const entry = (value: object, history: object[] = []) => ({
  state: 'answered',
  value,
  answered_at: T,
  history: history.map((v) => ({ state: 'answered', value: v, answered_at: T })),
});
const ev = (note: string) => ({ kind: 'event', category: 'marriage', date: '2010-05', note });

function answers(name: string): AnswersMap {
  return AnswersMap.parse({
    'events#1': entry(ev(`${name} married`), [ev(`${name} wed?`)]),
    said: entry({ kind: 'text', text: `${name} said Tuesday` }),
    weekday: entry({ kind: 'weekday', weekday: 2 }),
  });
}

async function addCase(over: Partial<typeof rectificationCases.$inferInsert> & { name: string }) {
  const { name, ...rest } = over;
  const owner = await db().row(db().select().from(users));
  if (!owner) throw new Error('no owner');
  const id = newId();
  const row = {
    id,
    user_id: owner.id,
    entity_id: null,
    title: `${name} chart`,
    answers: answers(name),
    settings: CaseSettings.parse({}),
    engine_version: RECTIFY_ENGINE_VERSION,
    packs: { rectification: null },
    selection: null,
    notes: `Notes about @${name} and ${name}.`,
    status: 'open' as const,
    summary: SUMMARY,
    input_hash: SUMMARY.input_hash,
    revision: 1,
    created_at: T,
    updated_at: T,
    updated_ms: 1,
    deleted_at: null,
    ...rest,
  };
  await db().exec(db().insert(rectificationCases).values(row));
  await db().exec(
    db()
      .insert(rectificationCaseRevisions)
      .values({
        id: newId(),
        case_id: id,
        revision: 1,
        snapshot: CaseRevisionSnapshot.parse({
          answers: row.answers,
          settings: row.settings,
          packs: row.packs,
          engine_version: row.engine_version,
          selection: null,
          previous_birth: { datetime: '1990-01-01T12:00:00', source: `${name}'s mother` },
        }),
        reason: 'adopt',
        created_at: T,
      }),
  );
  return id;
}
const row = async (id: string) => {
  const r = await db().row(
    db().select().from(rectificationCases).where(eq(rectificationCases.id, id)),
  );
  if (!r) throw new Error('case is gone');
  return r;
};
const snapshot = async (id: string) =>
  (
    await db().row(
      db()
        .select()
        .from(rectificationCaseRevisions)
        .where(eq(rectificationCaseRevisions.case_id, id)),
    )
  )?.snapshot;
const person = (name: string, extra: Record<string, unknown> = {}) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name, ...extra }), 201);
const trash = (id: string) => c.ok(c.delete(`/api/entities/${id}`));
const preview = (e: EntityView, scrub = NONE) =>
  c.ok<EntityPurgePreview>(c.post(`/api/entities/${e.id}/purge-preview`, { scrub }));
const purged = (e: EntityView, scrub = NONE) =>
  c.ok<EntityPurgeResult>(
    c.post(`/api/entities/${e.id}/purge`, {
      confirm: shortId(e.id),
      replace_with: 'anonymous',
      scrub,
    }),
  );
const noteOf = (a: AnswersMap, key: string) => {
  const v = a[key]?.value;
  return v?.kind === 'event' ? v.note : v?.kind === 'text' ? v.text : undefined;
};
const historyNote = (a: AnswersMap, key: string) => {
  const v = a[key]?.history[0]?.value;
  return v?.kind === 'event' ? v.note : undefined;
};
function dump(): string {
  const raw = sqliteClient(db());
  const names = raw
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  return names
    .map(({ name }) => `${name}: ${JSON.stringify(raw.prepare(`SELECT * FROM "${name}"`).all())}`)
    .join('\n');
}

describe('a person with cases', () => {
  it('detaches live and trashed cases, scrubs the owner words when asked and leaves other cases alone', async () => {
    const pat = await person('Pat Quill', { aliases: ['Quill'] });
    const live = await addCase({ name: 'Pat Quill', entity_id: pat.id });
    const bin = await addCase({ name: 'Quill', entity_id: pat.id, deleted_at: T });
    const other = await person('Una Vale');
    const theirs = await addCase({ name: 'Una Vale', entity_id: other.id });
    const loose = await addCase({ name: 'Pat Quill' }); // names him, but is not linked to him
    await trash(pat.id);

    const before = dump();
    const dry = await preview(pat, ALL);
    expect(dump()).toBe(before); // a preview writes nothing
    expect(dry.removed.cases_detached).toBe(2);

    const done = await purged(pat, ALL);
    const p = done.replaced_with;
    expect(p).toBe('anonymous');

    const r = await row(live);
    expect(r.entity_id).toBeNull();
    expect(r.deleted_at).toBeNull();
    expect(r.title).toBe(`${p} chart`);
    expect(r.notes).toBe(`Notes about @${p} and ${p}.`);
    expect(noteOf(r.answers, 'events#1')).toBe(`${p} married`);
    expect(historyNote(r.answers, 'events#1')).toBe(`${p} wed?`);
    expect(noteOf(r.answers, 'said')).toBe(`${p} said Tuesday`);
    expect(r.answers.weekday).toEqual(answers('x').weekday); // not prose: untouched
    expect([r.summary, r.input_hash]).toEqual([null, null]); // they described the old answers

    expect(await row(bin)).toMatchObject({ entity_id: null, title: `${p} chart`, deleted_at: T });

    // Every saved version too, and the purged person's earlier birth record goes.
    const v = await snapshot(live);
    expect(noteOf(v?.answers ?? {}, 'events#1')).toBe(`${p} married`);
    expect(v).not.toHaveProperty('previous_birth');
    expect(JSON.stringify(await snapshot(bin))).not.toMatch(/Quill|mother/);

    expect(await row(theirs)).toMatchObject({ entity_id: other.id, title: 'Una Vale chart' });
    expect(await row(loose)).toMatchObject({ entity_id: null, title: 'Pat Quill chart' });
    expect(await snapshot(loose)).toHaveProperty('previous_birth');
  });

  it('touches no text when the purge does not scrub, and keeps the cached summary', async () => {
    const kit = await person('Kit Moor');
    const id = await addCase({ name: 'Kit Moor', entity_id: kit.id });
    await trash(kit.id);
    const dry = await preview(kit);
    expect(dry.removed.cases_detached).toBe(1);
    await purged(kit);
    const r = await row(id);
    expect(r.entity_id).toBeNull();
    expect(r.title).toBe('Kit Moor chart');
    expect(r.notes).toBe('Notes about @Kit Moor and Kit Moor.');
    expect(r.answers).toEqual(answers('Kit Moor'));
    expect(r.summary).toEqual(SUMMARY);
    expect(r.input_hash).toBe(SUMMARY.input_hash);
    const v = await snapshot(id);
    expect(noteOf(v?.answers ?? {}, 'events#1')).toBe('Kit Moor married');
    expect(v).not.toHaveProperty('previous_birth');
  });

  it('counts only: the audit row names no title, note or answer', async () => {
    const dot = await person('Dot Ferrin');
    await addCase({ name: 'Dot Ferrin', entity_id: dot.id });
    await addCase({ name: 'Dot Ferrin', entity_id: dot.id });
    await trash(dot.id);
    const dry = await preview(dot, ALL);
    const done = await purged(dot, ALL);
    const audit = await db().rows(
      db().select().from(auditEvents).where(eq(auditEvents.target_id, dot.id)),
    );
    expect(audit).toHaveLength(1);
    const details = audit[0]?.details as Record<string, unknown>;
    expect(details.cases_detached).toBe(2);
    expect(details.cases_detached).toBe(dry.removed.cases_detached); // the preview counted what the purge did
    expect(JSON.stringify(audit)).not.toMatch(/Ferrin|married|Tuesday/);
    expect(done.changed).toEqual(dry.changes);
  });

  it('is unchanged for a person without cases: zero, and a payload without the field still parses', async () => {
    const lee = await person('Lee Marsh');
    await trash(lee.id);
    const dry = await preview(lee, ALL);
    expect(dry.removed.cases_detached).toBe(0);
    const { cases_detached: _, ...older } = dry.removed;
    expect(EntityPurgePreview.safeParse({ ...dry, removed: older }).success).toBe(true);
    await purged(lee, ALL);
  });
});
