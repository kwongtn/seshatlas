// The pack the Reverse engineer reads (brief E6): the built-in is installed at boot and is the default, two packs coexist and the person's
// choice changes the questions and not the engine, the recorded pack is served by `ref`, an updated pack makes old cases stale, the served
// questions equal the file, and an answer of a kind the question does not take is refused. Real server, real database, real packs.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type CaseView,
  type QuestionPack,
  QuestionsFile,
  RECTIFY_ENGINE_VERSION,
  type RectifyCapabilities,
  type RouteResponse,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { methodsDir } from '@seshatlas/packs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { installPackFiles } from '../packs/install.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

const FIXTURES = join(import.meta.dirname, '../../../../fixtures/packs/valid');
const DEFAULT_REF = 'rectification-default@1.0.0';
// The second built-in (the soft pack, MRE.6 SO1) installs next to the default and is never active by itself.
const SOFT_REF = 'rectification-soft@1.0.0';
const STRICT = 'rectify-strict';
const STRICT_REF = `${STRICT}@1.0.0`;

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const pack = (ref?: string) =>
  c.ok<RouteResponse<'GET /api/rectify/pack'>>(
    c.get(`/api/rectify/pack${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`),
  );
const create = (body: object = { title: 'A case' }) =>
  c.ok<CaseView>(c.post('/api/rectify/cases', body), 201);
const caseOf = (id: string) => c.ok<CaseView>(c.get(`/api/rectify/cases/${id}`));
const choose = async (id: string | null) => {
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
  return c.put('/api/settings', {
    ...cur,
    method_packs: id ? { active: { rectification: id } } : { active: {} },
  });
};
const installStrict = async (edit?: (text: string) => string) => {
  const files = await readPackDir(join(FIXTURES, STRICT));
  if (edit) {
    const text = new TextDecoder().decode(files.get('questions.yaml'));
    files.set('questions.yaml', new TextEncoder().encode(edit(text)));
  }
  return installPackFiles(s.ctx, files, { source: 'import', onConflict: 'replace' });
};
const ids = (p: QuestionPack | null) => p?.questions.map((q) => q.id);

describe('the built-in pack', () => {
  it('is installed at boot, is the default, and is what a new case records', async () => {
    expect(s.ctx.packs.byRef(DEFAULT_REF)).toMatchObject({ kind: 'method', source: 'builtin' });
    const view = await pack();
    expect(view.pack?.ref).toBe(DEFAULT_REF);
    expect(view.installed).toEqual([
      { ref: DEFAULT_REF, active: true },
      { ref: SOFT_REF, active: false },
    ]);
    const made = await create();
    expect(made.packs).toEqual({ rectification: { ref: DEFAULT_REF, hash: view.pack?.hash } });
    expect(made.engine_version).toBe(RECTIFY_ENGINE_VERSION);
    const caps = await c.ok<RectifyCapabilities>(c.get('/api/rectify/capabilities'));
    expect(caps.active_pack).toBe(DEFAULT_REF);
  });

  it('serves exactly the questions of its file', async () => {
    const file = QuestionsFile.parse(
      parseYaml(
        await readFile(join(methodsDir, 'rectification-default', 'questions.yaml'), 'utf8'),
      ),
    );
    const served = (await pack()).pack;
    expect(served?.questions.length).toBeGreaterThan(10);
    expect(served?.questions).toEqual(file.questions);
  });

  it('refuses an answer of a kind the question’s predicate does not take, and takes the right kind', async () => {
    const made = await create();
    const bad = await c.patch(`/api/rectify/cases/${made.id}`, {
      answers: { weekday: { state: 'answered', value: { kind: 'sign', sign: 3 } } },
    });
    const body = (await bad.json()) as { code: string; errors?: { code: string }[] };
    expect([bad.status, body.code, body.errors?.[0]?.code]).toEqual([
      422,
      'VALIDATION_FAILED',
      'ANSWER_VALUE_KIND',
    ]);
    const ok = await c.ok<CaseView>(
      c.patch(`/api/rectify/cases/${made.id}`, {
        answers: { weekday: { state: 'answered', value: { kind: 'weekday', weekday: 3 } } },
      }),
    );
    expect(ok.answers.weekday?.state).toBe('answered');
  });
});

describe('several packs', () => {
  let oldCase: CaseView;
  let strictCase: CaseView;

  it('coexist: an imported pack under its own id replaces nothing', async () => {
    oldCase = await create({ title: 'Made with the default' });
    await installStrict();
    const view = await pack();
    expect(view.pack?.ref).toBe(DEFAULT_REF);
    expect(view.installed).toEqual([
      { ref: DEFAULT_REF, active: true },
      { ref: SOFT_REF, active: false },
      { ref: STRICT_REF, active: false },
    ]);
  });

  it('the choice is the person’s, checked against what is installed', async () => {
    const bad = await choose('fixture/nothing');
    const body = (await bad.json()) as { code: string; errors?: { code: string }[] };
    expect([bad.status, body.code, body.errors?.[0]?.code]).toEqual([
      422,
      'VALIDATION_FAILED',
      'METHOD_PACK_UNKNOWN',
    ]);
    expect((await choose(STRICT)).status).toBe(200);
  });

  it('changes the questions of a new case, not the engine', async () => {
    const view = await pack();
    expect(view.pack?.ref).toBe(STRICT_REF);
    expect(ids(view.pack)).toEqual(['weekday', 'year_range']);
    expect(view.installed.map((p) => [p.ref, p.active])).toEqual([
      [DEFAULT_REF, false],
      [SOFT_REF, false],
      [STRICT_REF, true],
    ]);
    strictCase = await create({ title: 'Made with the strict bank' });
    expect(strictCase.packs.rectification).toEqual({ ref: STRICT_REF, hash: view.pack?.hash });
    expect(strictCase.engine_version).toBe(oldCase.engine_version);
    const caps = await c.ok<RectifyCapabilities>(c.get('/api/rectify/capabilities'));
    expect(caps.active_pack).toBe(STRICT_REF);
    expect(caps.engine_version).toBe(RECTIFY_ENGINE_VERSION);
  });

  it('serves the recorded pack by ref, and an unknown ref as no pack', async () => {
    const old = await pack(oldCase.packs.rectification?.ref);
    expect(old.pack?.ref).toBe(DEFAULT_REF);
    expect(old.pack?.hash).toBe(oldCase.packs.rectification?.hash);
    expect(old.installed).toHaveLength(3);
    expect((await pack('fixture/nothing@1.0.0')).pack).toBeNull();
    const garbled = await c.get('/api/rectify/pack?ref=not-a-ref');
    expect(garbled.status).toBe(422);
  });

  it('answers are checked against the pack the case recorded', async () => {
    const res = await c.patch(`/api/rectify/cases/${oldCase.id}`, {
      answers: { weekday: { state: 'answered', value: { kind: 'sign', sign: 3 } } },
    });
    expect(res.status).toBe(422);
    const ok = await c.patch(`/api/rectify/cases/${strictCase.id}`, {
      answers: { weekday: { state: 'answered', value: { kind: 'weekday', weekday: 1 } } },
    });
    expect(ok.status).toBe(200);
  });

  it('an updated pack makes a case made with it stale, and its next edit upgrades it', async () => {
    const before = await pack(STRICT_REF);
    const fresh = await create({ title: 'Before the update' });
    expect(fresh.stale).not.toContain('pack');
    await installStrict((t) => t.replaceAll('Fixture text', 'Reworded text'));
    const after = await pack(STRICT_REF);
    expect(after.pack?.hash).not.toBe(before.pack?.hash);
    expect(ids(after.pack)).toEqual(ids(before.pack));
    expect((await caseOf(fresh.id)).stale).toContain('pack');
    expect((await caseOf(oldCase.id)).stale).not.toContain('pack');
    const edited = await c.ok<CaseView>(
      c.patch(`/api/rectify/cases/${fresh.id}`, { notes: 'after the update' }),
    );
    expect(edited.stale).not.toContain('pack');
    expect(edited.packs.rectification).toEqual({ ref: STRICT_REF, hash: after.pack?.hash });
    expect(edited.revision).toBe(1);
  });

  it('going back to the built-in leaves old cases as they were', async () => {
    expect((await choose(null)).status).toBe(200);
    expect((await pack()).pack?.ref).toBe(DEFAULT_REF);
    expect((await caseOf(oldCase.id)).stale).not.toContain('pack');
  });
});

describe('access', () => {
  it('needs a session: the pack route refuses a logged-out request', async () => {
    const res = await s.newClient().get('/api/rectify/pack');
    expect(res.status).toBe(401);
  });
});
