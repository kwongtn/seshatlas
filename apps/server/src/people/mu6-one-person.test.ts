// MU.6b (docs/handoffs/mu-contracts.md 3.15, OPEN-QUESTIONS MU-5): what a ONE-PERSON instance looks like when SESHATLAS_MAX_USERS is 10 instead
// of 1. Every answer of every GET route that takes no id is read for the same one-account instance under both settings and compared;
// the ONLY difference allowed is the limit itself in `GET /api/people` (the web's People and Account sections key on it). So raising the
// default to 10 cannot show a one-person diary a new field, a new username prompt or a new route answer by accident.
import { accessOf, type RouteKey, routes } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';

const GETS = (Object.entries(routes) as [RouteKey, (typeof routes)[RouteKey]][])
  .filter(
    ([key, spec]) =>
      key.startsWith('GET ') &&
      !key.includes(':') &&
      (spec.auth === 'session' || key === 'GET /api/session'),
  )
  // a stream, a file or a call that reads the wall clock or the network: not a pair of comparable JSON answers
  .filter(
    ([key]) => !/\/(export|feeds|ephemeris|learn|sky|context)\b|\.ics$|\/me\/export$/.test(key),
  )
  .map(([key]) => key);

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
/** Ids, instants, tokens and the scratch database's name differ between two servers by construction; everything else must not. */
const plain = (text: string) =>
  text
    .replace(UUID, '<id>')
    .replace(/"database":"[^"]*"/g, '"database":"<db>"') // GET /api/settings/storage on PostgreSQL names the database
    .replace(/"id":"[0-9a-f]{32}"/g, '"id":"<sid>"')
    .replace(/"csrf_token":"[^"]*"/g, '"csrf_token":"<t>"')
    .replace(/\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:\d\d)/g, '<time>')
    .replace(/"(last_login_ms|created_ms|expires_ms|last_used_ms|at_ms)":\d+/g, '"$1":0');

let one: TestServer;
let ten: TestServer;
beforeAll(async () => {
  one = await testServer({ SESHATLAS_MAX_USERS: '1' });
  ten = await testServer({ SESHATLAS_MAX_USERS: '10' });
  for (const s of [one, ten]) await s.client.setup('Ada');
}, 60_000);
afterAll(async () => {
  await Promise.all([one?.close(), ten?.close()]);
});

const read = async (s: TestServer, key: string) => {
  const path = key.slice(key.indexOf(' ') + 1);
  const res = await s.client.get(path);
  return { status: res.status, body: plain(await res.text()) };
};

describe('a one-person instance with SESHATLAS_MAX_USERS=10 answers like one with 1', () => {
  it('the route table gives something to compare', () => {
    expect(GETS.length).toBeGreaterThan(30);
    expect(GETS).toContain('GET /api/people');
    expect(GETS).toContain('GET /api/session');
  });

  it.each(GETS)('%s', async (key) => {
    const [a, b] = [await read(one, key), await read(ten, key)];
    if (key === 'GET /api/people') {
      // the one difference: the limit the People and Account sections of Settings key on
      expect(JSON.parse(a.body)).toMatchObject({ max_users: 1, items: [expect.anything()] });
      expect(JSON.parse(b.body)).toMatchObject({ max_users: 10, items: [expect.anything()] });
      expect({ ...JSON.parse(b.body), max_users: 1 }).toEqual(JSON.parse(a.body));
      return;
    }
    expect(b).toEqual(a);
  });

  it('login and setup state show no username field: the form asks for one only when two accounts can log in', async () => {
    for (const s of [one, ten]) {
      const anon = s.newClient();
      const res = await anon.get('/api/session');
      expect(((await res.json()) as { username_required?: boolean }).username_required).not.toBe(
        true,
      );
    }
    const fresh = await testServer({ SESHATLAS_MAX_USERS: '10' });
    try {
      const res = await fresh.newClient().get('/api/session');
      const body = (await res.json()) as { state: string; username_required?: boolean };
      expect(body.state).toBe('needs_setup');
      expect(body.username_required).toBeUndefined();
    } finally {
      await fresh.close();
    }
  });

  it('the admin routes of the table are the same ones, and the invitation route is the only one that was refused by the limit', async () => {
    expect(
      (Object.entries(routes) as [RouteKey, (typeof routes)[RouteKey]][]).filter(
        ([, s]) => accessOf(s) === 'admin',
      ).length,
    ).toBe(19); // 18 and GET /api/settings/storage (6c5c2e3f)
    const refused = await one.client.post('/api/people/invites', { role: 'member' });
    expect(refused.status).toBe(409);
    expect(((await refused.json()) as { code: string }).code).toBe('MAX_USERS_REACHED');
    const allowed = await ten.client.post('/api/people/invites', { role: 'member' });
    expect(allowed.status).toBe(201);
  });
});
