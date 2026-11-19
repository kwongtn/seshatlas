// Canary tests for the leaks that are not an API route answering the wrong account (MU.0b, contract 3.2, plan 5.1.3): what the
// OUTPUTS of one account hold. Both accounts are seeded with the same shape, and both also carry the same tag, the same person's
// name and the same wording in a question, so a query that forgot the user filter would pull the other account's rows into a
// bundle, a history export, a person's export, a subject-access zip or the calendar feed. Every output of A is scanned for B's
// canaries and ids, and the other way round; each output must also hold one of its OWN canaries (the scan is not vacuous).
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ReadingDetail } from '@seshatlas/core';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { runMirror } from '../../jobs/run.js';
import { pinClock } from '../../mcp/fixtures-a.js';
import { callTool } from '../../mcp/testing.js';
import { exportMirror } from '../../mirror/export.js';
import { testServer, threeCard } from '../harness.js';
import { leaks, type Needles, needlesOf } from './engine.js';
import { buildWorld, FIELD_KEY, type World } from './run.js';
import { canary, type Seeded, type Tag } from './seed.js';

const SHARED_TAG = 'shared-trail';
const SHARED_NAME = 'Pat Sharedname';

interface Extra {
  reading: string;
  /** A second reading with the same tag that no client is in (an MCP app without `can_see_clients` may read it). */
  plain: string;
  entity: string;
  /** Canaries of the shared-name data, per account. */
  canaries: string[];
}

let w: World;
const extra = {} as Record<Tag, Extra>;

/** Both accounts write the same tag, the same person and the same question words, each with a canary of its own. */
async function addShared(s: Seeded): Promise<Extra> {
  const c = s.client;
  const tag = s.tag;
  const q = canary('readings', 'question_shared', tag);
  const person = await c.ok<{ id: string }>(
    c.post('/api/entities', {
      type: 'person',
      name: SHARED_NAME,
      aliases: ['Pat'],
      is_client: true,
      summary: canary('entities', 'summary_shared', tag),
      pseudonym: `Shared ${tag}`,
    }),
    201,
  );
  await c.ok(
    c.post(`/api/entities/${person.id}/consent`, {
      llm_export: true,
      redaction_min: 'pseudonymize',
      text_version: s.v.consent_text_version,
      channel: 'in_person',
    }),
    201,
  );
  const reading = (
    await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          question: `Does @${SHARED_NAME} know about it? ${q}`,
          tags: [SHARED_TAG],
          mentions: [person.id],
          querent: { type: 'entity', id: person.id },
        }),
      ),
      201,
    )
  ).reading.id;
  await c.ok(
    c.post(`/api/readings/${reading}/interpretations`, {
      channel: 'manual',
      body_markdown: canary('interpretations', 'body_shared', tag),
    }),
    201,
  );
  const q2 = canary('readings', 'question_shared_plain', tag);
  const plain = (
    await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({ question: `Is the trail shared? ${q2}`, tags: [SHARED_TAG] }),
      ),
      201,
    )
  ).reading.id;
  return {
    reading,
    plain,
    entity: person.id,
    canaries: [
      q,
      q2,
      canary('entities', 'summary_shared', tag),
      canary('interpretations', 'body_shared', tag),
    ],
  };
}

beforeAll(async () => {
  pinClock(); // the MCP bearer gate reads the wall clock
  w = await buildWorld();
  extra.A = await addShared(w.A);
  extra.B = await addShared(w.B);
  for (const s of [w.A, w.B]) s.canaries.push(...extra[s.tag].canaries);
}, 120_000);
afterAll(async () => {
  vi.useRealTimers();
  await w?.srv.close();
});

// The shared tag and the shared name are in BOTH accounts on purpose: they are not canaries; the ids of the shared rows are.
const needles = (s: Seeded): Needles => {
  const n = needlesOf(s);
  return { ...n, ids: [...n.ids, extra[s.tag].reading, extra[s.tag].plain, extra[s.tag].entity] };
};

/** The text of a zip: entry names and every file as text. */
function zipText(bytes: Uint8Array): string {
  const files = unzipSync(bytes);
  return Object.entries(files)
    .map(([name, data]) => `${name}\n${strFromU8(data)}`)
    .join('\n');
}

async function text(res: Response | Promise<Response>, status = 200): Promise<string> {
  const r = await res;
  const body = new Uint8Array(await r.arrayBuffer());
  if (r.status !== status)
    throw new Error(`HTTP ${r.status}: ${Buffer.from(body).toString('utf8')}`);
  return r.headers.get('content-type')?.includes('zip')
    ? zipText(body)
    : Buffer.from(body).toString('utf8');
}

/** What an account can take out of the app: every export and every composed text. */
async function outputs(me: Seeded): Promise<Record<string, string>> {
  const c = me.client;
  const mine = extra[me.tag];
  const out: Record<string, string> = {};
  const post = (path: string, json: unknown, status = 200) => text(c.post(path, json), status);
  for (const profile of ['none', 'pseudonymize'] as const) {
    const p = { redaction_profile: profile };
    out[`bundle full ${profile}`] = await post(`/api/readings/${mine.reading}/bundle-preview`, p);
    out[`bundle minimal ${profile}`] = await post(`/api/readings/${mine.reading}/bundle-preview`, {
      ...p,
      variant: 'minimal',
    });
    out[`bundle continue ${profile}`] = await post(`/api/readings/${mine.reading}/bundle-preview`, {
      ...p,
      variant: 'continue',
      question: 'And what now?',
    });
    // the history of "the same tag", "the same person", and the default (same querent, tags or entities)
    for (const [name, history_filter] of [
      ['tag', { tags: [SHARED_TAG] }],
      ['entity', { entity_id: mine.entity }],
      ['text', { q: 'know' }],
      ['default', undefined],
    ] as const)
      out[`bundle history ${name} ${profile}`] = await post(
        `/api/readings/${mine.reading}/bundle-preview`,
        {
          ...p,
          variant: 'history',
          ...(history_filter ? { history_filter } : {}),
        },
      );
  }
  out['export history file'] = await post(
    `/api/readings/${mine.reading}/exports`,
    { destination: 'file', variant: 'history', history_filter: { tags: [SHARED_TAG] } },
    201,
  );
  out['export full clipboard'] = await post(
    `/api/readings/${me.ids.reading}/exports`,
    { destination: 'clipboard' },
    201,
  );
  out['export list'] = await text(c.get(`/api/readings/${mine.reading}/exports`));
  out['export list (seed reading)'] = await text(c.get(`/api/readings/${me.ids.reading}/exports`));
  // per-entity export and the subject-access zip of a client
  out['entity export (shared name)'] = await text(c.get(`/api/entities/${mine.entity}/export`));
  out['entity export (seed person)'] = await text(c.get(`/api/entities/${me.ids.entity}/export`));
  out['subject export (shared name)'] = await text(
    c.get(`/api/entities/${mine.entity}/subject-export`),
  );
  out['subject export (seed client)'] = await text(
    c.get(`/api/entities/${me.ids.client}/subject-export`),
  );
  // the person's own download: the mirror files, photos and thumbnails as a zip
  out['my data download'] = await text(c.get('/api/me/export'));
  // the calendar feed (a token, no cookie)
  out['ics feed'] = await text(
    w.anon.get(`/api/feeds/checkins.ics?token=${encodeURIComponent(me.v.ics_token)}`),
  );
  // the same questions through MCP
  const tok = me.tokens.pat;
  // (the shared reading belongs to a client, whom an app without `can_see_clients` never sees: MCP uses the seed's reading)
  for (const [name, args] of [
    [
      'get_context_bundle full history',
      { reading_id: mine.plain, variant: 'full', toggles: { history: 20 } },
    ],
    ['get_context_bundle full', { reading_id: me.ids.reading, variant: 'full' }],
    ['search_readings', { query: 'CANARY_readings_question' }],
    ['search_readings tag', { tags: [me.v.tag_name] }],
    ['list_entities', {}],
  ] as const) {
    const tool = name.split(' ')[0] as string;
    const r = await callTool(w.srv.app, tok, tool, args as Record<string, unknown>);
    out[`mcp ${name}`] = r.text;
  }
  return out;
}

describe('what an account can take out holds nothing of the other', () => {
  for (const [me, other] of [
    ['A', 'B'],
    ['B', 'A'],
  ] as const) {
    it(`outputs of ${me} hold nothing of ${other}, and each holds something of ${me}`, async () => {
      const mine = me === 'A' ? w.A : w.B;
      const theirs = other === 'A' ? w.A : w.B;
      const got = await outputs(mine);
      const bad: string[] = [];
      const hollow: string[] = [];
      for (const [name, body] of Object.entries(got)) {
        const found = leaks(body, needles(theirs));
        if (found.length) bad.push(`${name}: ${found.slice(0, 4).join(', ')}`);
        // The ICS feed carries a generic text by design (no canary): it must hold the account's own open predictions instead.
        if (name === 'ics feed') {
          if (!body.includes('BEGIN:VEVENT')) hollow.push(name);
        } else if (!leaks(body, needles(mine)).length && !/know about it/i.test(body))
          hollow.push(name);
      }
      expect(bad, `leaks:\n${bad.join('\n')}`).toEqual([]);
      expect(
        hollow,
        `outputs without anything of their own (the scan would pass for any text): ${hollow.join(', ')}`,
      ).toEqual([]);
    });
  }

  it('the shared tag really matches both accounts (the history test has something to leak)', async () => {
    for (const s of [w.A, w.B]) {
      const list = await s.client.ok<{ items: { id: string }[] }>(
        s.client.get(`/api/readings?tags=${SHARED_TAG}`),
      );
      expect(list.items.map((i) => i.id).sort()).toEqual(
        [extra[s.tag].reading, extra[s.tag].plain].sort(),
      );
    }
  });
});

// ---- the plain-file mirror (library function = `seshatctl export mirror`) ----

async function filesOf(dir: string): Promise<{ path: string; text: string }[]> {
  const out: { path: string; text: string }[] = [];
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!e.isFile()) continue;
    const p = join(e.parentPath, e.name);
    out.push({
      path: p.slice(dir.length),
      text: `${p.slice(dir.length)}\n${(await readFile(p)).toString('latin1')}`,
    });
  }
  return out;
}

describe('the plain-file mirror (seshatctl export mirror, POST /api/mirror/export, the nightly job)', () => {
  it('a one-account instance writes its canaries into the mirror (so the scan below sees something)', async () => {
    const solo = await testServer({ SESHATLAS_FIELD_KEY: FIELD_KEY });
    const dir = await mkdtemp(join(tmpdir(), 'xu-mirror-'));
    try {
      await solo.client.setup('Solo');
      const c = solo.client;
      await c.ok(
        c.post('/api/readings', threeCard({ question: 'CANARY_mirror_question_SOLO' })),
        201,
      );
      await exportMirror(solo.ctx, join(dir, 'mirror'));
      const all = (await filesOf(join(dir, 'mirror'))).map((f) => f.text).join('\n');
      expect(all).toContain('CANARY_mirror_question_SOLO');
    } finally {
      await solo.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('with three accounts every person has a folder that holds nothing of the other two, and something of their own', async () => {
    // C is a third account with a few canaries of its own (the seed's two accounts are A and B).
    const cyd = await w.srv.addUser({ name: 'Cyd' });
    const cydReading = (
      await cyd.ok<ReadingDetail>(
        cyd.post(
          '/api/readings',
          threeCard({ question: 'CANARY_mirror_question_C', tags: ['cyd-only-tag'] }),
        ),
        201,
      )
    ).reading.id;
    await cyd.ok(
      cyd.post('/api/entities', {
        type: 'person',
        name: 'Cyd Pal',
        summary: 'CANARY_mirror_summary_C',
      }),
      201,
    );
    const needlesC: Needles = {
      canaries: ['canary_mirror_question_c', 'canary_mirror_summary_c', 'cyd-only-tag'],
      ids: [cyd.userId, cydReading],
    };
    // the user ids of the accounts are in nobody else's files either
    const mine = {
      ada: { ...needles(w.A), ids: [...needles(w.A).ids, w.A.userId] },
      bea: { ...needles(w.B), ids: [...needles(w.B).ids, w.B.userId] },
      cyd: needlesC,
    };
    const result = await runMirror(w.srv.ctx, 'manual', undefined, w.A.userId);
    expect(result.path).toBe('mirror/ada');
    const root = w.srv.ctx.paths.mirror;
    expect((await readdir(root)).sort()).toEqual(['ada', 'bea', 'cyd']);
    const bad: string[] = [];
    for (const [who, own] of Object.entries(mine)) {
      const files = await filesOf(join(root, who));
      const all = files.map((f) => f.text).join('\n');
      expect(leaks(all, own).length, `${who}'s folder holds nothing of its own`).toBeGreaterThan(0);
      for (const [other, theirs] of Object.entries(mine))
        if (other !== who)
          for (const found of leaks(all, theirs))
            bad.push(`${who}'s mirror holds ${other}'s ${found}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('"Download my data" holds nothing of the other accounts either', async () => {
    const body = await text(w.A.client.get('/api/me/export'));
    expect(body).toContain('index.yaml');
    expect(leaks(body, needles(w.B))).toEqual([]);
    expect(leaks(body, needles(w.A)).length).toBeGreaterThan(0);
  });
});
