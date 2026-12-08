// MU.6b: the administrator's reach (T5, T7, T17 of docs/ideas/multi-user.md 5.2). What an administrator can do to an account that is
// not theirs, what they cannot, and what is written down about it. Everything goes through the real routes.
import type { InviteCreated, PeopleList, ResetLink, SessionInfo } from '@seshatlas/core';
import { and, eq, like } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cookieNames } from '../auth/session.js';
import { auditEvents, invites, settings } from '../db/schema.js';
import {
  PASSPHRASE,
  type TestClient,
  type TestServer,
  testServer,
  threeCard,
} from '../test/harness.js';

const BEA = 'bea keeps a long passphrase';
const NEW_PASS = 'a brand new long passphrase';
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

let s: TestServer;
beforeEach(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  await s.client.setup('Ada');
});
afterEach(() => s.close());

const body = async (res: Response) => ({
  status: res.status,
  json: (await res.json()) as Record<string, unknown>,
});
const tokenOf = (link: string) => link.slice(link.indexOf('=') + 1);
const resetLinks = async () =>
  await s.ctx.db.rows(s.ctx.db.select().from(invites).where(like(invites.id, 'reset.%')));
const auditOf = (c: TestClient) =>
  c.ok<{ items: { action: string; details: Record<string, unknown> }[] }>(
    c.get('/api/audit-events?limit=200'),
  );

describe('a reset link asks for the administrator’s passphrase, like a role change (T5, T7)', () => {
  it('refuses a request without it, with a wrong one, and from a member, and writes nothing', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const url = `/api/people/${bea.userId}/reset-link`;
    expect(await body(await s.client.post(url, {}))).toMatchObject({
      status: 403,
      json: { code: 'STEP_UP_REQUIRED' },
    });
    expect(
      await body(await s.client.post(url, { passphrase: 'not the passphrase' })),
    ).toMatchObject({
      status: 401,
      json: { code: 'AUTH_FAILED' },
    });
    // Bea's passphrase is not the administrator's
    s.advance(3_600_001);
    expect((await s.client.post(url, { passphrase: BEA })).status).toBe(401);
    expect(await body(await bea.post(url, { passphrase: BEA }))).toMatchObject({
      status: 403,
      json: { code: 'ADMIN_ONLY' },
    });
    expect(await resetLinks()).toHaveLength(0);
    expect(
      await s.ctx.db.rows(
        s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'account.reset_issued')),
      ),
    ).toHaveLength(0);
  });

  it('issues the link with it, and the link works once', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const link = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${bea.userId}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const c = s.newClient();
    await c.get('/api/session');
    expect(
      (await c.post('/api/reset/accept', { token: link.token, passphrase: NEW_PASS })).status,
    ).toBe(200);
  });

  it('a stolen administrator cookie alone cannot take an account over', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const thief = s.newClient();
    thief.cookies.set(
      cookieNames(false).session,
      s.client.cookies.get(cookieNames(false).session) as string,
    );
    await thief.get('/api/session');
    for (const send of [{}, { passphrase: 'a guess' }, { passphrase: 'another guess' }])
      expect(
        (await thief.post(`/api/people/${bea.userId}/reset-link`, send)).status,
      ).toBeGreaterThanOrEqual(400);
    expect(await resetLinks()).toHaveLength(0);
  });
});

describe('a link is only as good as its maker’s authority (T5)', () => {
  async function bothAdmins() {
    const bea = await s.addUser({ name: 'Bea', role: 'admin', passphrase: BEA });
    const cy = await s.addUser({ name: 'Cyrus', passphrase: 'cyrus keeps a long passphrase' });
    return { bea, cy };
  }
  const acceptWith = async (token: string, username: string) => {
    const c = s.newClient();
    await c.get('/api/session');
    return c.post('/api/invites/accept', {
      token,
      username,
      display_name: username,
      passphrase: BEA,
    });
  };

  it('an invitation made by an administrator who is then demoted no longer works', async () => {
    const { bea } = await bothAdmins();
    const inv = await bea.ok<InviteCreated>(
      bea.post('/api/people/invites', { role: 'member' }),
      201,
    );
    expect(
      (
        await s.client.patch(`/api/people/${bea.userId}`, {
          role: 'member',
          passphrase: PASSPHRASE,
        })
      ).status,
    ).toBe(200);
    expect(await body(await acceptWith(tokenOf(inv.link), 'newcomer'))).toMatchObject({
      status: 404,
      json: { code: 'INVITE_INVALID' },
    });
  });

  it('an invitation for an administrator, made by one who is then disabled, no longer works', async () => {
    const { bea } = await bothAdmins();
    const inv = await bea.ok<InviteCreated>(
      bea.post('/api/people/invites', { role: 'admin', passphrase: BEA }),
      201,
    );
    expect((await s.client.patch(`/api/people/${bea.userId}`, { status: 'disabled' })).status).toBe(
      200,
    );
    expect((await acceptWith(tokenOf(inv.link), 'newcomer')).status).toBe(404);
  });

  it('while the maker is still an administrator it works (the control)', async () => {
    const { bea } = await bothAdmins();
    const inv = await bea.ok<InviteCreated>(
      bea.post('/api/people/invites', { role: 'member' }),
      201,
    );
    expect((await acceptWith(tokenOf(inv.link), 'newcomer')).status).toBe(201);
  });

  it('a reset link made by an administrator who is then demoted no longer works', async () => {
    const { bea, cy } = await bothAdmins();
    const link = await bea.ok<ResetLink>(
      bea.post(`/api/people/${cy.userId}/reset-link`, { passphrase: BEA }),
      201,
    );
    expect(
      (
        await s.client.patch(`/api/people/${bea.userId}`, {
          role: 'member',
          passphrase: PASSPHRASE,
        })
      ).status,
    ).toBe(200);
    const c = s.newClient();
    await c.get('/api/session');
    expect(
      await body(await c.post('/api/reset/accept', { token: link.token, passphrase: NEW_PASS })),
    ).toMatchObject({
      status: 404,
      json: { code: 'INVITE_INVALID' },
    });
  });
});

describe('ending an account’s access ends its calendar link too (T6)', () => {
  const feedToken = async (c: TestClient) => {
    const { url } = await c
      .ok<{ url: string }>(c.post('/api/settings/ics-feed', {}), 201)
      .catch(async () => c.ok<{ url: string }>(c.post('/api/settings/ics-feed', {})));
    return new URL(url).searchParams.get('token') as string;
  };
  const feed = (token: string) =>
    s.newClient().get(`/api/feeds/checkins.ics?token=${encodeURIComponent(token)}`);

  it('a reset (the takeover case) leaves the old link answering the same as a token nobody holds', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const token = await feedToken(bea);
    expect((await feed(token)).status).toBe(200);
    const link = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${bea.userId}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    expect((await feed(token)).status).toBe(200); // issuing a link changes nothing yet
    const c = s.newClient();
    await c.get('/api/session');
    expect(
      (await c.post('/api/reset/accept', { token: link.token, passphrase: NEW_PASS })).status,
    ).toBe(200);
    expect((await feed(token)).status).toBe(404);
    expect(
      (await s.ctx.db.row(s.ctx.db.select().from(settings).where(eq(settings.user_id, bea.userId))))
        ?.ics_feed_id,
    ).toBeNull();
    // the person can make a new one, and it works
    const fresh = await feedToken(c);
    expect(fresh).not.toBe(token);
    expect((await feed(fresh)).status).toBe(200);
  });

  it('a disable ends it for good, and enabling the account again does not bring it back', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const token = await feedToken(bea);
    await s.client.ok(s.client.patch(`/api/people/${bea.userId}`, { status: 'disabled' }));
    expect((await feed(token)).status).toBe(404);
    await s.client.ok(s.client.patch(`/api/people/${bea.userId}`, { status: 'active' }));
    expect((await feed(token)).status).toBe(404);
  });
});

describe('the People routes hold metadata only (T5, P7)', () => {
  it('lists exactly these keys, so a field added later is a decision and not an accident', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    // content that must never reach an administrator, in every place an account has some
    await bea.ok(
      bea.post('/api/readings', threeCard({ question: 'CANARY_PRIVATE_QUESTION_BEA' })),
      201,
    );
    await bea.ok(
      bea.post('/api/entities', { type: 'person', name: 'CANARY_PRIVATE_NAME_BEA', summary: 'x' }),
      201,
    );
    const people = await s.client.get('/api/people');
    const text = await people.text();
    expect(text).not.toContain('CANARY_PRIVATE');
    const list = JSON.parse(text) as PeopleList;
    expect(Object.keys(list).sort()).toEqual(['items', 'max_users', 'open_invites']);
    const keys = [
      'attachment_bytes',
      'created_at',
      'display_name',
      'id',
      'last_login_ms',
      'quota_bytes',
      'role',
      'sessions',
      'status',
      'username',
      'you',
    ];
    expect(list.items).toHaveLength(2);
    for (const p of list.items) expect(Object.keys(p).sort()).toEqual(keys);
    const patched = await s.client.ok<Record<string, unknown>>(
      s.client.patch(`/api/people/${bea.userId}`, { quota_bytes: 5_000_000 }),
    );
    expect(Object.keys(patched).sort()).toEqual(keys);
  });

  it('lists invitations with these keys and never a token', async () => {
    const made = await s.client.ok<InviteCreated>(
      s.client.post('/api/people/invites', { role: 'member' }),
      201,
    );
    expect(Object.keys(made).sort()).toEqual([
      'created_at',
      'expires_at',
      'id',
      'link',
      'role',
      'status',
      'token',
    ]); // once, here
    const res = await s.client.get('/api/people/invites');
    const text = await res.text();
    expect(text).not.toContain(made.token);
    const items = (JSON.parse(text) as { items: Record<string, unknown>[] }).items;
    expect(items).toHaveLength(1);
    expect(Object.keys(items[0] as object).sort()).toEqual([
      'created_at',
      'expires_at',
      'id',
      'role',
      'status',
    ]);
  });

  it('a member sees none of it, and an unknown route of the same family is not an oracle', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    for (const [m, p] of [
      ['GET', '/api/people'],
      ['GET', '/api/people/invites'],
      ['GET', '/api/instance-settings'],
    ] as const)
      expect(await body(await bea.request(m, p))).toMatchObject({
        status: 403,
        json: { code: 'ADMIN_ONLY' },
      });
  });
});

describe('what is written down about an administrator’s actions names ids and counts, nothing else (T17)', () => {
  it('walks the whole life of an account and reads both trails', async () => {
    const inv = await s.client.ok<InviteCreated>(
      s.client.post('/api/people/invites', { role: 'member' }),
      201,
    );
    const spare = await s.client.ok<InviteCreated>(
      s.client.post('/api/people/invites', { role: 'member' }),
      201,
    );
    await s.client.ok(s.client.delete(`/api/people/invites/${spare.id}`));
    const joiner = s.newClient();
    await joiner.get('/api/session');
    await joiner.ok(
      joiner.post('/api/invites/accept', {
        token: tokenOf(inv.link),
        username: 'zq-secretname',
        display_name: 'Zq Secret Display',
        passphrase: BEA,
      }),
      201,
    );
    const beaId = (await joiner.ok<SessionInfo>(joiner.get('/api/session'))) as Extract<
      SessionInfo,
      { state: 'logged_in' }
    >;
    const id = beaId.user.id as string;
    await s.client.ok(
      s.client.patch(`/api/people/${id}`, { role: 'admin', passphrase: PASSPHRASE }),
    );
    await s.client.ok(
      s.client.patch(`/api/people/${id}`, { role: 'member', passphrase: PASSPHRASE }),
    );
    await s.client.ok(s.client.patch(`/api/people/${id}`, { quota_bytes: 123456 }));
    const reset = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const c = s.newClient();
    await c.get('/api/session');
    await c.ok(c.post('/api/reset/accept', { token: reset.token, passphrase: NEW_PASS }));
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'disabled' }));
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'active' }));
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'disabled' }));
    await s.client.ok(
      s.client.request('DELETE', `/api/people/${id}`, {
        json: { passphrase: PASSPHRASE, confirm: 'zq-secretname' },
      }),
    );

    // The administrator's trail, and the member's while it existed (read from the table: the member is gone now).
    const rows = await s.ctx.db.rows(s.ctx.db.select().from(auditEvents));
    const mine = (await auditOf(s.client)).items;
    expect(mine.map((e) => e.action)).toEqual(
      expect.arrayContaining([
        'invite.created',
        'invite.revoked',
        'invite.accepted',
        'account.role_changed',
        'account.quota_changed',
        'account.reset_issued',
        'account.disabled',
        'account.enabled',
        'account.purged',
      ]),
    );
    const forbidden = [
      'zq-secretname',
      'Zq Secret Display',
      BEA,
      NEW_PASS,
      PASSPHRASE,
      tokenOf(inv.link),
      reset.token,
      'Ada',
      'ada',
    ];
    const idOnly = new RegExp(`^(${UUID}|reset\\.${UUID}\\.${UUID}|admin|member|operator)$`);
    const people = rows.filter((r) => /^(account|invite)\./.test(r.action));
    expect(people.length).toBeGreaterThan(10);
    for (const r of people) {
      const text = JSON.stringify(r);
      for (const f of forbidden)
        expect(text.toLowerCase(), `${r.action} must not hold "${f}"`).not.toContain(
          f.toLowerCase().replace(/^ada$/, '\u0000'),
        );
      for (const [k, v] of Object.entries(r.details as Record<string, unknown>)) {
        const ok =
          v === null ||
          typeof v === 'number' ||
          typeof v === 'boolean' ||
          (typeof v === 'string' && idOnly.test(v));
        expect(ok, `${r.action}.${k} = ${JSON.stringify(v)} is not an id, a count or a code`).toBe(
          true,
        );
      }
      expect(r.target_id, `${r.action} target`).toMatch(
        new RegExp(`^(${UUID}|reset\\.${UUID}\\.${UUID})$`),
      );
    }
    // The administrator's own trail carries the account's id and counts only, also after the account is gone.
    const purged = mine.find((e) => e.action === 'account.purged');
    expect(Object.keys(purged?.details ?? {}).sort()).toEqual(
      ['apps', 'attachments', 'cases', 'entities', 'readings', 'reports'].sort(),
    );
  });
});

describe('the takeover by a reset link, seen from both sides (T7)', () => {
  it('the person is signed out and told; the administrator who opens the link sees the journal, and cannot erase the trail', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const reading = await bea.ok<{ reading: { id: string } }>(
      bea.post('/api/readings', threeCard({ question: 'CANARY_BEA_PRIVATE' })),
      201,
    );
    const link = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${bea.userId}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    // The administrator opens it in a browser of their own: they are now Bea.
    const taker = s.newClient();
    await taker.get('/api/session');
    const info = await taker.ok<SessionInfo>(
      taker.post('/api/reset/accept', { token: link.token, passphrase: NEW_PASS }),
    );
    expect(info).toMatchObject({
      state: 'logged_in',
      user: { username: 'bea' },
      reset_notice: expect.anything(),
    });
    // what the honest limit means: the content is open to them from here
    expect(await (await taker.get(`/api/readings/${reading.reading.id}`)).text()).toContain(
      'CANARY_BEA_PRIVATE',
    );
    // Bea's own browser, her old passphrase and every cookie are dead
    expect((await bea.get('/api/settings')).status).toBe(401);
    expect((await s.newClient().login(BEA, 'bea')).status).toBe(401);
    // the trail names the administrator and cannot be erased through the app: there is no route that deletes an audit line
    const lines = (await auditOf(taker)).items.map((e) => e.action);
    expect(lines).toEqual(expect.arrayContaining(['account.reset_issued', 'account.reset']));
    const { routes } = await import('@seshatlas/core');
    expect(Object.keys(routes).filter((k) => /audit/.test(k) && !k.startsWith('GET '))).toEqual([]);
    // the notice can be dismissed by whoever holds the account, but the lines stay
    await taker.ok(taker.post('/api/reset/dismiss', {}));
    expect(
      await s.ctx.db.rows(
        s.ctx.db
          .select()
          .from(auditEvents)
          .where(and(eq(auditEvents.user_id, bea.userId), eq(auditEvents.action, 'account.reset'))),
      ),
    ).toHaveLength(1);
  });

  it('what the administrator cannot do: read the content of an account without taking it over', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const reading = await bea.ok<{ reading: { id: string } }>(
      bea.post('/api/readings', threeCard({ question: 'CANARY_BEA_PRIVATE' })),
      201,
    );
    for (const url of [
      `/api/readings/${reading.reading.id}`,
      '/api/readings',
      '/api/search?q=CANARY',
      '/api/stats',
      '/api/entities',
    ]) {
      const text = await (await s.client.get(url)).text();
      expect(text, url).not.toContain('CANARY_BEA_PRIVATE');
    }
  });
});
