// sqlite-only: raw SQLite handle (sqliteClient)
// Fixtures for the privacy, P10, record and queue tests: a journal full of canary names, an email and a
// phone number, and small helpers to read what a connected app receives.
import { type EntityView, newId, type ReadingDetail } from '@seshatlas/core';
import { interpretations } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import type { TestClient, TestServer } from '../test/harness.js';
import { threeCard } from '../test/harness.js';
import { ALL_SCOPES, callTool, localToken, newEntity, pasteBack, withTrailer } from './testing.js';

export const EMAIL = 'alexandra.quill@example.org';
export const PHONE = '+60 12 345 6789';
/** Substrings no redacted response may contain (checked case-insensitively). */
export const CANARIES = ['Alexandra', 'Quill', 'Alex', 'Lexi', 'Clara', EMAIL, '345 6789'];

/** The first canary found in `text`, or undefined. */
export const leak = (text: string) =>
  CANARIES.find((c) => text.toLowerCase().includes(c.toLowerCase()));

export interface World {
  alex: EntityView;
  clara: EntityView;
  project: EntityView;
  zed: EntityView; // trashed
  /** Reading about Alexandra Quill with an accepted interpretation, prediction and follow-up. */
  rAlex: string;
  /** Shares the tag `career` with the others, names Alexandra Quill. */
  rRelated: string;
  /** Names the client Clara Client. */
  rClara: string;
  /** Names Alexandra and carries an accepted interpretation, but is trashed. */
  rTrashed: string;
  /** Prediction ids by reading. */
  pred: Record<string, string>;
}

const placements = (note: string) =>
  threeCard().placements.map((p, i) => ({ ...p, note: i === 0 ? note : null }));

const trailer = (who: string) => ({
  summary: `${who} is torn; ${who} should ask for a written offer.`,
  themes: [`${who}'s choice`],
  advice: [`Ask ${who} to write it down, or mail ${EMAIL}.`],
  predictions: [
    { text: `${who} will answer by phone (${PHONE}) within a day`, check_in_after_days: 1 },
  ],
  questions_for_querent: [`What does ${who} want?`],
});

const newReading = (owner: TestClient, over: Record<string, unknown>) =>
  owner.ok<ReadingDetail>(owner.post('/api/readings', threeCard(over)), 201);

/** Builds the canary journal as the owner (sets the owner up first). */
export async function buildWorld(srv: TestServer): Promise<World> {
  const c = srv.client;
  await c.setup();
  const alex = await newEntity(c, {
    type: 'person',
    name: 'Alexandra Quill',
    aliases: ['Alex', 'Lexi'],
    relationship: 'colleague',
    summary: `Alexandra Quill leads the migration; reach Alex at ${EMAIL} or ${PHONE}.`,
    gender: 'female',
    birth: {
      datetime: '1990-05-17T08:30:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
      source: 'Alexandra Quill told me',
    },
  });
  const clara = await newEntity(c, {
    type: 'person',
    name: 'Clara Client',
    aliases: ['Clara'],
    is_client: true,
    summary: 'Clara Client is a paying client.',
  });
  const project = await newEntity(c, {
    type: 'project',
    name: 'Lantern',
    summary: 'Alexandra Quill runs Lantern with Lexi.',
  });
  const zed = await newEntity(c, { type: 'person', name: 'Zeno Trashed', aliases: ['Zed'] });
  await c.ok(
    c.post(`/api/entities/${alex.id}/stories`, {
      date: '2026-09-12',
      text: 'Alexandra Quill was offered a transfer; Lexi is undecided. Call +60 12 345 6789.',
      tags: ['Alexandra Quill'],
    }),
    201,
  );
  await c.ok(
    c.put(`/api/entities/${alex.id}/links`, {
      links: [
        { entity_id: project.id, relation: 'leads', note: 'Alexandra Quill leads it' },
        { entity_id: clara.id, relation: 'advises', note: 'Clara Client pays her' },
      ],
    }),
  );

  const rAlex = (
    await newReading(c, {
      question: 'Will Alexandra Quill take the job? Lexi thinks maybe.',
      context_notes: `Alex said maybe. Mail ${EMAIL} or call ${PHONE}.`,
      querent: { type: 'entity', id: alex.id },
      tags: ['career', 'alexandra quill'],
      placements: placements('Lexi in the past position'),
    })
  ).reading.id;
  const rRelated = (
    await newReading(c, {
      question: 'Is Alexandra Quill happy at work? Alex never says.',
      tags: ['career'],
      mentions: [alex.id],
    })
  ).reading.id;
  const rClara = (
    await newReading(c, {
      question: 'Should @Clara Client sign the lease? Clara asked Alexandra Quill.',
      tags: ['career', 'clara'],
      mentions: [clara.id, alex.id],
    })
  ).reading.id;
  const rTrashed = (
    await newReading(c, {
      question: 'Trashed question about Alexandra Quill',
      tags: ['career'],
      mentions: [alex.id],
    })
  ).reading.id;

  const pred: Record<string, string> = {};
  for (const [key, id, who] of [
    ['rAlex', rAlex, 'Alexandra Quill'],
    ['rRelated', rRelated, 'Lexi'],
    ['rClara', rClara, 'Clara Client'],
    ['rTrashed', rTrashed, 'Alex'],
  ] as const) {
    const r = await pasteBack(
      c,
      id,
      withTrailer(
        `${who} reads as stubborn; Alexandra Quill and Lexi should talk. ${EMAIL} ${PHONE}`,
        trailer(who),
      ),
    );
    pred[key] = r.predictions[0]?.id ?? '';
  }
  await c.ok(
    c.post(`/api/readings/${rAlex}/followups`, {
      prediction_id: pred.rAlex,
      outcome: 'happened',
      text: `Alexandra Quill called me on ${PHONE}; Lexi was right.`,
      rating: 4,
    }),
    201,
  );
  await c.ok(c.delete(`/api/readings/${rTrashed}`));
  await c.ok(c.delete(`/api/entities/${zed.id}`));
  return { alex, clara, project, zed, rAlex, rRelated, rClara, rTrashed, pred };
}

/** A local token for a client with `over` settings; all scopes unless told otherwise. */
export const tokenFor = (
  srv: TestServer,
  over: {
    redaction_profile?: 'none' | 'pseudonymize' | 'strip';
    can_see_clients?: boolean;
    scopes?: string[];
    name?: string;
  } = {},
) => localToken(srv.client, { scopes: ALL_SCOPES, ...over });

/** The tool result text; fails loudly when the call itself was refused. */
export async function call(
  srv: TestServer,
  token: string,
  name: string,
  args: Record<string, unknown> = {},
) {
  const r = await callTool(srv.app, token, name, args);
  if (r.status !== 200) throw new Error(`HTTP ${r.status} for ${name}: ${r.rpc.raw}`);
  return r;
}

/** The `{ error }` code of a failed tool call. */
export const errorCode = (text: string): string | undefined => {
  try {
    return (JSON.parse(text) as { error?: string }).error;
  } catch {
    return undefined;
  }
};

/** `add_interpretation` as an app would call it; returns the parsed reply. */
export async function addPending(
  srv: TestServer,
  token: string,
  readingId: string,
  body: string,
  over: Record<string, unknown> = {},
) {
  const r = await callTool(srv.app, token, 'add_interpretation', {
    reading_id: readingId,
    body_markdown: body,
    author: { provider: 'anthropic', model: 'claude-test-1', name: 'Test Agent' },
    ...over,
  });
  const reply = r.isError
    ? undefined
    : (JSON.parse(r.text) as {
        id: string;
        status: string;
        message: string;
        invented_cards?: string[];
        trailer_error?: string;
      });
  return { ...r, reply, id: reply?.id as string };
}

/** An interpretation row written straight into the database (for caps and old data). */
export async function insertInterpretation(
  srv: TestServer,
  o: {
    reading_id: string;
    client_id: string;
    status?: 'pending' | 'accepted' | 'rejected';
    body?: string;
    created_at?: string;
    reading_revision?: number;
  },
): Promise<string> {
  const id = newId();
  const at = o.created_at ?? '2026-10-31T18:00:00+08:00';
  await srv.ctx.db.exec(
    srv.ctx.db.insert(interpretations).values({
      id,
      reading_id: o.reading_id,
      reading_revision: o.reading_revision ?? 1,
      author: { type: 'llm', name: 'bulk', provider: 'x', model: 'y', client_id: o.client_id },
      author_type: 'llm',
      provider: 'x',
      channel: 'mcp',
      status: o.status ?? 'pending',
      status_changed_at: null,
      body_markdown: o.body ?? 'bulk item',
      structured: null,
      trailer_error: null,
      prompt_ref: null,
      export_record_id: null,
      language: 'en',
      rating: null,
      invented_cards: [],
      created_at: at,
      updated_at: at,
      deleted_at: null,
    }),
  );
  return id;
}

export interface InterpretationRow {
  id: string;
  reading_id: string;
  reading_revision: number;
  author: string;
  channel: string;
  status: string;
  status_changed_at: string | null;
  body_markdown: string;
  structured: string | null;
  trailer_error: string | null;
  export_record_id: string | null;
  invented_cards: string | null;
}
export const interpretationRow = (srv: TestServer, id: string) =>
  sqliteClient(srv.ctx.db)
    .prepare('SELECT * FROM interpretations WHERE id = ?')
    .get(id) as InterpretationRow;
export const countOf = (srv: TestServer, sql: string, ...args: unknown[]) =>
  (
    sqliteClient(srv.ctx.db)
      .prepare(`SELECT count(*) AS n FROM ${sql}`)
      .get(...args) as { n: number }
  ).n;
