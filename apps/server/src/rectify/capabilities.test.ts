// The compute setting (MRE brief S4, contract section 8): the operator's environment group, the person's `compute` group in
// the settings document, and what GET /api/rectify/capabilities tells the web from the AND of the two.
import {
  COMPUTE_ENV,
  DEFAULT_COMPUTE_OPERATOR,
  RECTIFY_ENGINE_VERSION,
  RectifyCapabilities,
  RUNNER_PROVIDES,
  type Settings,
  SettingsInput,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../config.js';
import { users } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { computeAvailable } from './capabilities.js';

const BASE = { SESHATLAS_ENV: 'test', SESHATLAS_LOG_LEVEL: 'silent' };
const load = (env: Record<string, string> = {}) => loadConfig({ ...BASE, ...env });

/** The editable document as the web sends it, `over` laid on top and `without` removed. */
async function put(c: TestClient, over: Record<string, unknown> = {}, without: string[] = []) {
  const cur = await c.ok<Settings>(c.get('/api/settings'));
  const body = Object.fromEntries(
    Object.keys(SettingsInput.shape)
      .map((k) => [k, cur[k as keyof Settings]])
      .filter(([, v]) => v !== undefined),
  );
  for (const k of without) delete body[k];
  return c.put('/api/settings', { ...body, ...over });
}
const userId = /*@m11*/async (s: TestServer) => {
  const row = await s.ctx.db.row(s.ctx.db.select().from(users));
  if (!row) throw new Error('no user');
  return row.id;
};

describe('operator group (environment)', () => {
  it('defaults to DEFAULT_COMPUTE_OPERATOR when nothing is set', () => {
    expect(load().compute).toEqual(DEFAULT_COMPUTE_OPERATOR);
  });

  it('reads all five variables by the names of COMPUTE_ENV', () => {
    const c = load({
      [COMPUTE_ENV.enabled]: 'false',
      [COMPUTE_ENV.max_job_seconds]: '120',
      [COMPUTE_ENV.max_concurrent]: '3',
      [COMPUTE_ENV.per_user_concurrent]: '2',
      [COMPUTE_ENV.jobs_per_day]: '7',
    });
    expect(c.compute).toEqual({
      enabled: false,
      max_job_seconds: 120,
      max_concurrent: 3,
      per_user: { concurrent: 2, jobs_per_day: 7 },
    });
  });

  it.each([
    ['true', true],
    ['1', true],
    ['TRUE', true],
    ['false', false],
    ['0', false],
    ['False', false],
  ])('reads the flag %s as %s', (value, want) => {
    expect(load({ [COMPUTE_ENV.enabled]: value }).compute.enabled).toBe(want);
  });

  it('treats an empty value as unset', () => {
    expect(load({ [COMPUTE_ENV.max_job_seconds]: '' }).compute).toEqual(DEFAULT_COMPUTE_OPERATOR);
  });

  it('reports every bad value in the same problem list as the other settings', () => {
    let message = '';
    try {
      load({
        SESHATLAS_PORT: 'abc',
        [COMPUTE_ENV.enabled]: 'maybe',
        [COMPUTE_ENV.max_job_seconds]: '0',
        [COMPUTE_ENV.max_concurrent]: '17',
        [COMPUTE_ENV.per_user_concurrent]: '1.5',
        [COMPUTE_ENV.jobs_per_day]: 'lots',
      });
    } catch (e) {
      expect(e).toBeInstanceOf(ConfigError);
      message = (e as Error).message;
    }
    for (const name of ['SESHATLAS_PORT', ...Object.values(COMPUTE_ENV)])
      expect(message, name).toContain(name);
  });
});

describe('person group (settings document)', () => {
  let s: TestServer;
  let c: TestClient;
  beforeAll(async () => {
    s = await testServer();
    c = s.client;
    await c.setup();
  }, 60_000);
  afterAll(() => s.close());

  const get = () => c.ok<Settings>(c.get('/api/settings'));

  it('is absent on a fresh install, and a document without it still parses', async () => {
    expect((await get()).compute).toBeUndefined();
    const { compute: _, ...old } = await get();
    const doc = Object.fromEntries(
      Object.keys(SettingsInput.shape).map((k) => [k, old[k as keyof typeof old]]),
    );
    expect(SettingsInput.safeParse(doc).success).toBe(true);
  });

  it('is written and read back', async () => {
    const out = await c.ok<Settings>(put(c, { compute: { server: false } }));
    expect(out.compute).toEqual({ server: false });
    expect((await get()).compute).toEqual({ server: false });
  });

  it('keeps its stored value when an older client sends a document without it', async () => {
    const out = await c.ok<Settings>(put(c, { name: 'Renamed' }, ['compute']));
    expect(out).toMatchObject({ name: 'Renamed', compute: { server: false } });
  });

  it('refuses a wrong type and an unknown key', async () => {
    expect((await put(c, { compute: { server: 'yes' } })).status).toBe(422);
    expect((await put(c, { compute: { server: true, extra: 1 } })).status).toBe(422);
    expect((await get()).compute).toEqual({ server: false });
  });
});

describe('GET /api/rectify/capabilities', () => {
  const servers: TestServer[] = [];
  afterAll(() => Promise.all(servers.map((s) => s.close())));
  async function owner(env: Record<string, string> = {}) {
    const s = await testServer(env);
    servers.push(s);
    await s.client.setup();
    return s;
  }
  const person = (c: TestClient, server: boolean) =>
    c.ok<Settings>(put(c, { compute: { server } }));
  const caps = async (c: TestClient) =>
    RectifyCapabilities.parse(await c.ok(c.get('/api/rectify/capabilities')));

  it('offers the server runner and its limits while operator and person allow it', async () => {
    const s = await owner({ [COMPUTE_ENV.max_job_seconds]: '90', [COMPUTE_ENV.jobs_per_day]: '5' });
    const out = await caps(s.client);
    expect(out.engine_version).toBe(RECTIFY_ENGINE_VERSION);
    expect(out.compute.server).toEqual({
      available: true,
      operator_enabled: true,
      person_enabled: true,
      max_job_seconds: 90,
      per_user_concurrent: 1,
      jobs_per_day: 5,
    });
    expect(out.runners).toEqual({
      'browser-worker': [...RUNNER_PROVIDES['browser-worker']],
      server: [...RUNNER_PROVIDES.server],
    });
    // E6 wired the pack in: the built-in question bank is the active one until the person picks another.
    expect(out.active_pack).toBe('rectification-default@1.0.0');
  });

  it('drops the server runner when the person switches it off, and says who did', async () => {
    const s = await owner();
    await person(s.client, false);
    const out = await caps(s.client);
    expect(out.compute.server).toMatchObject({
      available: false,
      operator_enabled: true,
      person_enabled: false,
      max_job_seconds: null,
    });
    expect(Object.keys(out.runners)).toEqual(['browser-worker']);
    expect(await computeAvailable(s.ctx, await userId(s))).toMatchObject({ reason: 'person' });
  });

  it('keeps it off when the operator forbids it, even with the person switch on', async () => {
    const s = await owner({ [COMPUTE_ENV.enabled]: 'false' });
    await person(s.client, true);
    const out = await caps(s.client);
    expect(out.compute.server).toMatchObject({
      available: false,
      operator_enabled: false,
      person_enabled: true,
      per_user_concurrent: null,
      jobs_per_day: null,
    });
    expect(Object.keys(out.runners)).toEqual(['browser-worker']);
  });

  it('computeAvailable is the AND, with the operator named first when both are off', async () => {
    const s = await owner({ [COMPUTE_ENV.enabled]: 'false' });
    const user_id = await userId(s);
    expect(await computeAvailable(s.ctx, user_id)).toEqual({
      available: false,
      operator_enabled: false,
      person_enabled: true,
      reason: 'operator',
    });
    await person(s.client, false);
    expect(await computeAvailable(s.ctx, user_id)).toMatchObject({
      available: false,
      person_enabled: false,
      reason: 'operator',
    });
  });

  it('answers 401 to a logged-out request', async () => {
    const s = await owner();
    const r = await s.newClient().get('/api/rectify/capabilities');
    expect(r.status).toBe(401);
  });
});
