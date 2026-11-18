// M9 helpers (Professional: clients, sessions, reports, retention, subject access). Setup goes through the API so that a spec can drive the
// screen it is about; the byte scan reads the server's own database file, as the purge tests of the server do.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { type Diary, expect } from '../fixtures.js';
import { readingBody } from './data.js';
import { callTool, reply } from './m4.js';
import { fitsWidth } from './m5.js';
import { axeScan } from './m86.js';
import type { Server } from './server.js';
import { animationsDone } from './ui.js';

/** The three starter disclaimers, as the Settings button adds them (ids are the slugs the section writes). */
export const DISCLAIMERS = [
  {
    id: 'starter-reflection',
    title: 'For reflection and entertainment',
    body: 'This session is offered for reflection and entertainment only. It does not predict the future, and nothing said in it is certain.',
    in_reports: true,
  },
  {
    id: 'starter-no-advice',
    title: 'No medical, legal or financial advice',
    body: 'Nothing in this session or report is medical, legal or financial advice. For those matters, please consult a qualified professional.',
    in_reports: true,
  },
  {
    id: 'starter-adults',
    title: 'Adults only',
    body: 'This session is for adults only. By taking part you confirm that you are an adult where you live.',
    in_reports: false,
  },
] as const;

/** Switches Professional on (the same document the Settings section saves). */
export function enableProfessional(
  diary: Diary,
  over: { practitioner_name?: string | null; disclaimers?: readonly object[] } = {},
) {
  return diary.updateSettings({
    professional: {
      enabled: true,
      practitioner_name: over.practitioner_name ?? 'Dr Seshat Practitioner',
      disclaimers: over.disclaimers ?? DISCLAIMERS,
    },
  });
}

/** A client (an entity with `is_client`), made through the API. */
export function makeClient(diary: Diary, name: string, over: Record<string, unknown> = {}) {
  return diary.send<{ id: string; name: string } & Record<string, unknown>>(
    'POST',
    '/api/entities',
    { type: 'person', name, is_client: true, ...over },
  );
}

export const SESSION = {
  duration_min: 50,
  mode: 'online',
  fee: 80,
  currency: 'EUR',
  booking_ref: 'https://booking.example/appointments/4711',
  client_visible_summary: 'We talked about the move and the slow start of the new year.',
} as const;

/** A session of a client (`kind: 'session'`); every card is named (P1). */
export function makeSession(
  diary: Diary,
  clientId: string,
  over: Record<string, unknown> = {},
  session: Record<string, unknown> = {},
) {
  return diary.createReading(
    readingBody({
      kind: 'session',
      question: 'What does the new year ask of me?',
      querent: { type: 'entity', id: clientId },
      session: { ...SESSION, ...session },
      ...over,
    }),
  );
}

/** A connected app's personal token that may see clients (the owner's choice; off by default). Needs a server started with `oauth: true`. */
export async function appToken(diary: Diary, scopes: string[] = ['interpretations:write']) {
  const made = await diary.send<{ token: string }>('POST', '/api/connected-apps/local-tokens', {
    name: 'Proposer',
    scopes,
    can_see_clients: true,
  });
  return made.token;
}

/** An agent's interpretation: pending until the person accepts it (the only way a pending one is made). Returns its id. */
export async function agentInterpretation(
  diary: Diary,
  origin: string,
  token: string,
  readingId: string,
  prose: string,
) {
  const added = await callTool(origin, token, 'add_interpretation', {
    reading_id: readingId,
    body_markdown: reply(prose),
    author: { provider: 'anthropic', model: 'claude-e2e-1', name: 'Claude E2E' },
  });
  expect(added.isError, added.text).toBe(false);
  const pending = await diary.get<{ items: { id: string; body_markdown: string }[] }>(
    '/api/pending',
  );
  const item = pending.items.find((i) => i.body_markdown.includes(prose));
  expect(item, 'the proposal is in the pending queue').toBeTruthy();
  return (item as { id: string }).id;
}

/** The server's database as bytes after a full checkpoint (the WAL folded in, freed pages zeroed by secure_delete). */
export async function dbBytes(server: Server): Promise<Buffer> {
  const file = join(server.dataDir, 'db.sqlite');
  const db = new DatabaseSync(file);
  try {
    // busy is 1 when another connection blocked the checkpoint: say so rather than scan a file that still lacks the WAL.
    const [row] = db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').all() as { busy: number }[];
    expect(row?.busy, 'the WAL checkpoint was not blocked').toBe(0);
  } finally {
    db.close();
  }
  return readFile(file);
}

/** Every entry of a zip, by path, as text (the subject export is text and a few images). */
export function unzipText(zip: Uint8Array): Record<string, string> {
  return Object.fromEntries(
    Object.entries(unzipSync(zip)).map(([path, bytes]) => [
      path,
      Buffer.from(bytes).toString('utf8'),
    ]),
  );
}

/** Axe (WCAG 2.2 AA, every impact, no rule switched off) and no sideways scroll on the page now; one line per problem. */
export async function pageProblems(page: Page, label: string): Promise<string[]> {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await animationsDone(page);
  const out = (await axeScan(page)).lines.map((line) => `${label}: ${line}`);
  if (!(await fitsWidth(page))) out.push(`${label}: the page scrolls sideways`);
  return out;
}

/** A read-only query on the server's database (the retention clock cannot be set through the API, nor a tombstone read). */
export function dbRows<T = Record<string, unknown>>(
  server: Server,
  sql: string,
  ...args: string[]
): T[] {
  const db = new DatabaseSync(join(server.dataDir, 'db.sqlite'), { readOnly: true });
  try {
    return db.prepare(sql).all(...args) as T[];
  } finally {
    db.close();
  }
}

/** Moves an entity's `created_at` into the past: the reference date of a client with no reading is when it was made. */
export function backdateEntity(server: Server, id: string, iso: string) {
  const db = new DatabaseSync(join(server.dataDir, 'db.sqlite'));
  try {
    db.prepare('UPDATE entities SET created_at = ? WHERE id = ?').run(iso, id);
  } finally {
    db.close();
  }
}

export const SUBJECT = {
  name: 'Sam Subject',
  alias: 'Sammy',
  contact: 'sam.subject@contact.example +60 12 555 0199',
  intake: 'Intake: grew up near the sea and fears the dark.',
  linked: 'Lin Linked',
  outsider: 'Olu Outsider',
  outsiderAlias: 'Oly',
  summary: 'Sam Subject should rest before the move.',
  booking: 'booking Sam Subject 4711',
  consentText: 'I agree that my reading may be copied to a language model, with my name replaced.',
} as const;

/**
 * A client with everything M9 keeps about one: a consent text and a consent against it, a contact (needs the server's field key),
 * a linked person and an unlinked one named in the readings, a session with a summary, an accepted interpretation and a report.
 */
export async function seedSubject(diary: Diary) {
  await enableProfessional(diary);
  await diary.send('POST', '/api/consent-texts', { title: 'Consent', body: SUBJECT.consentText });
  const client = await makeClient(diary, SUBJECT.name, {
    aliases: [SUBJECT.alias],
    client: {
      contact: SUBJECT.contact,
      preferred_language: 'en',
      intake_notes: SUBJECT.intake,
      referral_source: 'a friend',
      purge_after_months: 12,
    },
  });
  const linked = await diary.send<{ id: string }>('POST', '/api/entities', {
    type: 'person',
    name: SUBJECT.linked,
  });
  const outsider = await diary.send<{ id: string; pseudonym: string }>('POST', '/api/entities', {
    type: 'person',
    name: SUBJECT.outsider,
    aliases: [SUBJECT.outsiderAlias],
  });
  await diary.send('PUT', `/api/entities/${client.id}/links`, {
    links: [{ entity_id: linked.id, relation: 'sister' }],
  });
  await diary.send('POST', `/api/entities/${client.id}/consent`, {
    llm_export: true,
    text_version: 1,
    channel: 'in_person',
  });
  const session = await makeSession(
    diary,
    client.id,
    {
      mentions: [outsider.id, linked.id],
      question: `Will ${SUBJECT.name} keep seeing ${SUBJECT.outsider}? ${SUBJECT.outsiderAlias} asks. ${SUBJECT.linked} knows.`,
    },
    { client_visible_summary: SUBJECT.summary, booking_ref: SUBJECT.booking },
  );
  await diary.send('POST', `/api/readings/${session.reading.id}/interpretations`, {
    channel: 'manual',
    body_markdown: `${SUBJECT.outsider} is kind; ${SUBJECT.name} is brave.`,
  });
  const detail = await diary.get<{ interpretations: { id: string }[] }>(
    `/api/readings/${session.reading.id}`,
  );
  const report = await diary.send<{ id: string }>(
    'POST',
    `/api/readings/${session.reading.id}/reports`,
    {
      interpretation_ids: [detail.interpretations[0]?.id],
      include_followups: false,
      include_fee: true,
      disclaimer_ids: ['starter-reflection'],
    },
  );
  return {
    clientId: client.id,
    linkedId: linked.id,
    outsiderId: outsider.id,
    outsiderPseudonym: outsider.pseudonym,
    sessionId: session.reading.id,
    reportId: report.id,
  };
}
