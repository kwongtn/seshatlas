// sqlite-only: raw SQLite handle (sqliteClient)
// MU.2: invitations, reset links, the People routes (docs/handoffs/mu-contracts.md sections 3.5, 3.6, 4; ADR-0116).
import {
  INVITE_TTL_MS,
  type InviteCreated,
  type PeopleList,
  type Person,
  RESET_TTL_MS,
  type ResetLink,
  type SessionInfo,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { sha256Hex } from '../auth/crypto.js';
import { oauthGrants, oauthTokens, sessions, users } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { createLogger } from '../log.js';
import { createLocalMcpToken } from '../mcp/cli.js';
import { PASSPHRASE, type TestClient, type TestServer, testServer } from '../test/harness.js';

const MANY = { SESHATLAS_MAX_USERS: '10' };
const BEA_PASS = 'bea keeps a long passphrase';
const servers: TestServer[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) await s.close();
});

async function world(env: Record<string, string> = MANY, o: Parameters<typeof testServer>[1] = {}) {
  const s = await testServer(env, o);
  servers.push(s);
  await s.client.setup('Ada');
  return s;
}

const invite = (admin: TestClient, role: 'member' | 'admin' = 'member', passphrase?: string) =>
  admin.post('/api/people/invites', passphrase ? { role, passphrase } : { role });
const created = (admin: TestClient, role: 'member' | 'admin' = 'member', passphrase?: string) =>
  admin.ok<InviteCreated>(invite(admin, role, passphrase), 201);
const tokenOf = (link: string) => link.slice(link.indexOf('#invite=') + '#invite='.length);

async function accept(s: TestServer, token: string, over: Record<string, unknown> = {}) {
  const c = s.newClient();
  await c.get('/api/session');
  const res = await c.post('/api/invites/accept', {
    token,
    username: 'bea',
    display_name: 'Bea',
    passphrase: BEA_PASS,
    ...over,
  });
  return { c, res };
}

/** Invites and accepts: the full path of a new member. */
async function join(s: TestServer, username = 'bea', role: 'member' | 'admin' = 'member') {
  const inv = await created(s.client, role, role === 'admin' ? PASSPHRASE : undefined);
  const { c, res } = await accept(s, tokenOf(inv.link), { username, display_name: username });
  const info = await c.ok<SessionInfo>(res, 201);
  if (info.state !== 'logged_in' || !info.user.id) throw new Error('not logged in');
  return { client: c, id: info.user.id, info };
}

const people = (admin: TestClient) => admin.ok<PeopleList>(admin.get('/api/people'));
const problem = async (res: Response) => ({
  status: res.status,
  body: (await res.json()) as { code: string },
});

describe('the feature is off with SESHATLAS_MAX_USERS=1 (a one-person diary)', () => {
  it('refuses an invitation and still lists the one administrator', async () => {
    const s = await world({ SESHATLAS_MAX_USERS: '1' });
    expect(await problem(await invite(s.client))).toEqual({
      status: 409,
      body: expect.objectContaining({ code: 'MAX_USERS_REACHED' }),
    });
    const list = await people(s.client);
    expect(list.max_users).toBe(1);
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({
      username: 'ada',
      role: 'admin',
      status: 'active',
      you: true,
    });
  });

  it('answers no reset_notice and nothing new in the session of a one-person instance', async () => {
    const s = await world({ SESHATLAS_MAX_USERS: '1' });
    const info = await s.client.ok<SessionInfo>(s.client.get('/api/session'));
    expect(info).not.toHaveProperty('reset_notice');
  });
});

describe('creating an invitation', () => {
  it('returns the link once, in a fragment; the list and the database never hold the token', async () => {
    const s = await world();
    const inv = await created(s.client);
    const token = tokenOf(inv.link);
    expect(inv.link).toBe(`http://localhost/#invite=${token}`);
    expect(inv.token).toBe(token);
    expect(token.length).toBeGreaterThanOrEqual(43); // 256 bits, base64url
    expect(inv.status).toBe('open');
    const list = await s.client.get('/api/people/invites');
    const text = await list.text();
    expect(text).not.toContain(token);
    expect(JSON.parse(text).items).toEqual([
      expect.objectContaining({ id: inv.id, role: 'member', status: 'open' }),
    ]);
    const image = sqliteClient(s.ctx.db).serialize();
    expect(image.includes(token)).toBe(false);
    expect(image.includes(sha256Hex(token))).toBe(true); // not vacuous: the hash is what is stored
  });

  it('is for an admin only: a member is refused before anything is read', async () => {
    const s = await world();
    const bea = await s.addUser({ name: 'Bea' });
    for (const [m, p] of [
      ['GET', '/api/people'],
      ['POST', '/api/people/invites'],
      ['GET', '/api/people/invites'],
    ] as const)
      expect(
        (await bea.request(m, p, m === 'POST' ? { json: { role: 'member' } } : {})).status,
      ).toBe(403);
  });

  it('needs the admin passphrase for an administrator invitation (step-up)', async () => {
    const s = await world();
    expect(await problem(await invite(s.client, 'admin'))).toEqual({
      status: 403,
      body: expect.objectContaining({ code: 'STEP_UP_REQUIRED' }),
    });
    expect(await problem(await invite(s.client, 'admin', 'not my passphrase'))).toEqual({
      status: 401,
      body: expect.objectContaining({ code: 'AUTH_FAILED' }),
    });
    const inv = await created(s.client, 'admin', PASSPHRASE);
    expect(inv.role).toBe('admin');
    // A member invitation needs no passphrase.
    expect((await invite(s.client, 'member')).status).toBe(201);
  });

  it('keeps at most 10 open and frees a slot when one is withdrawn', async () => {
    const s = await world({ SESHATLAS_MAX_USERS: '50' });
    const made: InviteCreated[] = [];
    for (let i = 0; i < 10; i++) made.push(await created(s.client));
    expect(await problem(await invite(s.client))).toEqual({
      status: 409,
      body: expect.objectContaining({
        code: 'MAX_USERS_REACHED',
        detail: expect.stringContaining('Ten invitations'),
      }),
    });
    const first = made[0] as InviteCreated;
    await s.client.ok(s.client.delete(`/api/people/invites/${first.id}`));
    expect((await invite(s.client)).status).toBe(201);
  });

  it('counts accounts plus open invitations against SESHATLAS_MAX_USERS', async () => {
    const s = await world({ SESHATLAS_MAX_USERS: '3' });
    const one = await created(s.client);
    await created(s.client);
    expect((await invite(s.client)).status).toBe(409); // Ada + 2 open = 3
    await s.client.ok(s.client.delete(`/api/people/invites/${one.id}`));
    expect((await invite(s.client)).status).toBe(201);
    expect((await people(s.client)).open_invites).toBe(2);
  });

  it('lists used, withdrawn and expired invitations with their status', async () => {
    const s = await world();
    const used = await created(s.client);
    await accept(s, tokenOf(used.link));
    const gone = await created(s.client);
    await s.client.ok(s.client.delete(`/api/people/invites/${gone.id}`));
    const old = await created(s.client);
    s.advance(INVITE_TTL_MS + 1);
    const open = await created(s.client);
    const { items } = await s.client.ok<{ items: { id: string; status: string }[] }>(
      s.client.get('/api/people/invites'),
    );
    const status = Object.fromEntries(items.map((i) => [i.id, i.status]));
    expect(status).toEqual({
      [used.id]: 'used',
      [gone.id]: 'revoked',
      [old.id]: 'expired',
      [open.id]: 'open',
    });
  });

  it('answers 404 for an unknown, a used or an already withdrawn invitation', async () => {
    const s = await world();
    const inv = await created(s.client);
    await s.client.ok(s.client.delete(`/api/people/invites/${inv.id}`));
    expect((await s.client.delete(`/api/people/invites/${inv.id}`)).status).toBe(404);
    expect(
      (await s.client.delete('/api/people/invites/018f0000-0000-7000-8000-000000000000')).status,
    ).toBe(404);
  });
});

describe('accepting an invitation', () => {
  it('creates a member with an empty journal of their own and signs them in', async () => {
    const s = await world();
    const { client, id, info } = await join(s);
    expect(info).toMatchObject({
      state: 'logged_in',
      user: { name: 'bea', username: 'bea', role: 'member', ui_locale: 'en' },
    });
    expect((await client.ok<{ items: unknown[] }>(client.get('/api/readings'))).items).toEqual([]);
    const row = await s.ctx.db.row(s.ctx.db.select().from(users).where(eq(users.id, id)));
    expect(row).toMatchObject({ role: 'member', status: 'active' });
    // Ada's session is untouched and Bea can log in again with her own passphrase.
    expect((await s.client.get('/api/readings')).status).toBe(200);
    const again = s.newClient();
    expect((await again.login(BEA_PASS, 'bea')).status).toBe(200);
  });

  it('gives an administrator invitation an administrator account', async () => {
    const s = await world();
    const { client } = await join(s, 'cleo', 'admin');
    expect((await client.get('/api/people')).status).toBe(200);
  });

  it('is single use: a second try gets the generic answer', async () => {
    const s = await world();
    const inv = await created(s.client);
    const first = await accept(s, tokenOf(inv.link));
    expect(first.res.status).toBe(201);
    s.advance(60_000);
    const second = await accept(s, tokenOf(inv.link), { username: 'other' });
    expect(await problem(second.res)).toEqual({
      status: 404,
      body: expect.objectContaining({ code: 'INVITE_INVALID' }),
    });
  });

  it('answers the same status and body for unknown, used, expired, withdrawn and reset tokens', async () => {
    const s = await world();
    const used = await created(s.client);
    await accept(s, tokenOf(used.link));
    const withdrawn = await created(s.client);
    await s.client.ok(s.client.delete(`/api/people/invites/${withdrawn.id}`));
    const expired = await created(s.client);
    const bea = (await s.client.ok<PeopleList>(s.client.get('/api/people'))).items.find(
      (p) => p.username === 'bea',
    ) as Person;
    s.advance(INVITE_TTL_MS + 1);
    // Issued after the advance, so it is valid: it is refused at the invitation route only because it is the other kind.
    const reset = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${bea.id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const tokens = {
      unknown: 'x'.repeat(43),
      used: tokenOf(used.link),
      withdrawn: tokenOf(withdrawn.link),
      expired: tokenOf(expired.link),
      // a valid reset token is no invitation
      reset: reset.token,
    };
    const texts: Record<string, string> = {};
    for (const [kind, token] of Object.entries(tokens)) {
      s.advance(120_000); // the throttle forgives after a pause: this test is about the answer, not the back-off
      const { res } = await accept(s, token, { username: `x-${kind}` });
      texts[kind] = `${res.status} ${await res.text()}`;
    }
    const first = texts.unknown as string;
    expect(first).toMatch(/^404 .*INVITE_INVALID/);
    for (const [kind, text] of Object.entries(texts)) expect([kind, text]).toEqual([kind, first]);
    // Not vacuous: the reset token was good, and the route it belongs to takes it.
    s.advance(120_000);
    const c = s.newClient();
    await c.get('/api/session');
    expect(
      (
        await c.post('/api/reset/accept', {
          token: reset.token,
          passphrase: 'a brand new long passphrase',
        })
      ).status,
    ).toBe(200);
  });

  it('looks at the username only after the token is good, and keeps the invitation when the name is refused', async () => {
    const s = await world();
    await join(s, 'taken');
    const inv = await created(s.client);
    const token = tokenOf(inv.link);
    // A bad token learns nothing about names: free, taken and malformed names all get INVITE_INVALID.
    for (const username of ['free-name', 'taken', 'x'])
      expect(await problem((await accept(s, 'x'.repeat(43), { username })).res)).toMatchObject({
        body: { code: 'INVITE_INVALID' },
      });
    s.advance(10 * 60_000);
    expect(await problem((await accept(s, token, { username: 'taken' })).res)).toMatchObject({
      status: 409,
      body: { code: 'USERNAME_TAKEN' },
    });
    s.advance(10 * 60_000);
    expect(await problem((await accept(s, token, { username: 'No Spaces!' })).res)).toMatchObject({
      status: 422,
      body: { code: 'USERNAME_INVALID' },
    });
    // The refusals did not spend the invitation.
    s.advance(10 * 60_000);
    expect((await accept(s, token, { username: 'Free-Name' })).res.status).toBe(201);
    expect(
      await s.ctx.db.row(s.ctx.db.select().from(users).where(eq(users.username_key, 'free-name'))),
    ).toBeTruthy();
  });

  it('refuses a passphrase under 12 characters before anything is created', async () => {
    const s = await world();
    const inv = await created(s.client);
    expect((await accept(s, tokenOf(inv.link), { passphrase: 'short' })).res.status).toBe(422);
    s.advance(60_000);
    expect((await accept(s, tokenOf(inv.link))).res.status).toBe(201);
  });

  it('needs the CSRF token of the pre-session, like login', async () => {
    const s = await world();
    const inv = await created(s.client);
    const c = s.newClient();
    await c.get('/api/session');
    const res = await c.post(
      '/api/invites/accept',
      { token: tokenOf(inv.link), username: 'bea', display_name: 'Bea', passphrase: BEA_PASS },
      { noCsrf: true },
    );
    expect(res.status).toBe(403);
  });

  it('throttles by address and by token, and never slows a login from the same address', async () => {
    const s = await world();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++)
      statuses.push((await accept(s, `${'y'.repeat(42)}${i}`)).res.status);
    expect(statuses.slice(0, 3)).toEqual([404, 404, 404]);
    expect(statuses).toContain(429);
    // The address is the same for every test client; its logins use other keys.
    expect((await s.newClient().login(PASSPHRASE)).status).toBe(200);
  });

  it('does not let a taken username count as a free failure forever: a good name still works afterwards', async () => {
    const s = await world();
    await join(s, 'taken');
    const inv = await created(s.client);
    const token = tokenOf(inv.link);
    for (let i = 0; i < 2; i++) await accept(s, token, { username: 'taken' });
    expect((await accept(s, token, { username: 'fresh-name' })).res.status).toBe(201);
  });

  it('replaces the cookie of whoever was signed in on that browser', async () => {
    const s = await world();
    const inv = await created(s.client);
    const before = s.client.cookies.get('seshatlas');
    const res = await s.client.post('/api/invites/accept', {
      token: tokenOf(inv.link),
      username: 'bea',
      display_name: 'Bea',
      passphrase: BEA_PASS,
    });
    expect(res.status).toBe(201);
    expect(s.client.cookies.get('seshatlas')).not.toBe(before);
    const info = await s.client.ok<SessionInfo>(s.client.get('/api/session'));
    expect(info).toMatchObject({ state: 'logged_in', user: { username: 'bea' } });
  });

  it('writes audit lines: the member sees how the account began, the admin sees who accepted', async () => {
    const s = await world();
    const { client } = await join(s);
    const mine = await client.ok<{ items: { action: string }[] }>(client.get('/api/audit-events'));
    expect(mine.items.map((e) => e.action)).toContain('account.created');
    const theirs = await s.client.ok<{ items: { action: string }[] }>(
      s.client.get('/api/audit-events'),
    );
    expect(theirs.items.map((e) => e.action)).toEqual(
      expect.arrayContaining(['invite.created', 'invite.accepted']),
    );
  });
});

describe('the People list holds metadata only (P7)', () => {
  it('lists the allowed fields and none of a member content', async () => {
    const s = await world();
    const { client, id } = await join(s);
    const canary = 'CANARY_BEA_READING_TEXT';
    await client.post('/api/readings', {
      kind: 'single',
      method: 'tarot',
      question: canary,
      performed_at: '2026-11-19T09:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
    });
    const res = await s.client.get('/api/people');
    const text = await res.text();
    expect(text).not.toContain(canary);
    const bea = (JSON.parse(text) as PeopleList).items.find((p) => p.id === id) as Person;
    expect(Object.keys(bea).sort()).toEqual(
      [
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
      ].sort(),
    );
    expect(bea).toMatchObject({
      display_name: 'bea',
      sessions: 1,
      attachment_bytes: 0,
      you: false,
    });
    expect(bea.last_login_ms).toBe(s.ctx.clock());
  });
});

describe('changing an account', () => {
  it('disables: signs the account out at once, revokes its apps, tells the member', async () => {
    const s = await world();
    const { client, id } = await join(s);
    const { id: clientId } = await createLocalMcpToken(s.ctx, { user: 'bea' });
    await s.ctx.db.exec(
      s.ctx.db.insert(oauthGrants).values({
        id: 'grant-1',
        client_id: clientId,
        user_id: id,
        scopes: ['packs:read'],
        resource: 'http://localhost/mcp',
        created_ms: s.ctx.clock(),
      }),
    );
    const out = await s.client.ok<Person>(
      s.client.patch(`/api/people/${id}`, { status: 'disabled' }),
    );
    expect(out).toMatchObject({ status: 'disabled', sessions: 0 });
    expect((await client.get('/api/readings')).status).toBe(401);
    expect(
      await s.ctx.db.rows(s.ctx.db.select().from(sessions).where(eq(sessions.user_id, id))),
    ).toEqual([]);
    for (const t of await s.ctx.db.rows(
      s.ctx.db.select().from(oauthTokens).where(eq(oauthTokens.user_id, id)),
    ))
      expect(t.revoked_ms).not.toBeNull();
    for (const g of await s.ctx.db.rows(
      s.ctx.db.select().from(oauthGrants).where(eq(oauthGrants.user_id, id)),
    ))
      expect(g.revoked_ms).not.toBeNull();
    // A disabled account cannot log in; enabling it does not revive the old cookie.
    expect((await s.newClient().login(BEA_PASS, 'bea')).status).toBe(401);
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'active' }));
    expect((await client.get('/api/readings')).status).toBe(401);
    expect((await s.newClient().login(BEA_PASS, 'bea')).status).toBe(200);
  });

  it('writes account.disabled and account.enabled to the audit of the member and of the admin', async () => {
    const s = await world();
    const { id } = await join(s);
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'disabled' }));
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'active' }));
    const bea = s.newClient();
    await bea.login(BEA_PASS, 'bea');
    const mine = await bea.ok<{ items: { action: string; details: Record<string, unknown> }[] }>(
      bea.get('/api/audit-events'),
    );
    const actions = mine.items.map((e) => e.action);
    expect(actions).toEqual(expect.arrayContaining(['account.disabled', 'account.enabled']));
    const theirs = await s.client.ok<{ items: { action: string }[] }>(
      s.client.get('/api/audit-events'),
    );
    expect(theirs.items.map((e) => e.action)).toEqual(
      expect.arrayContaining(['account.disabled', 'account.enabled']),
    );
    // Ids and numbers only: every string in the details is an account id, never a username or a name.
    const line = mine.items.find((e) => e.action === 'account.disabled');
    const strings = Object.values(line?.details ?? {}).filter((v) => typeof v === 'string');
    expect(strings.length).toBeGreaterThan(0);
    for (const v of strings)
      expect(v).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it('refuses to enable an account when it would exceed the limit', async () => {
    const s = await world({ SESHATLAS_MAX_USERS: '2' });
    const { id } = await join(s);
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'disabled' }));
    await created(s.client); // Ada + 1 open invitation = 2
    expect(
      await problem(await s.client.patch(`/api/people/${id}`, { status: 'active' })),
    ).toMatchObject({
      status: 409,
      body: { code: 'MAX_USERS_REACHED' },
    });
  });

  it('needs the admin passphrase for a role change, not for a status change', async () => {
    const s = await world();
    const { id } = await join(s);
    expect(
      await problem(await s.client.patch(`/api/people/${id}`, { role: 'admin' })),
    ).toMatchObject({
      status: 403,
      body: { code: 'STEP_UP_REQUIRED' },
    });
    expect(
      await problem(
        await s.client.patch(`/api/people/${id}`, {
          role: 'admin',
          passphrase: 'wrong wrong wrong',
        }),
      ),
    ).toMatchObject({ status: 401, body: { code: 'AUTH_FAILED' } });
    const out = await s.client.ok<Person>(
      s.client.patch(`/api/people/${id}`, { role: 'admin', passphrase: PASSPHRASE }),
    );
    expect(out.role).toBe('admin');
    const audit = await s.client.ok<{
      items: { action: string; details: Record<string, unknown> }[];
    }>(s.client.get('/api/audit-events'));
    expect(audit.items.find((e) => e.action === 'account.role_changed')?.details).toMatchObject({
      from: 'member',
      to: 'admin',
    });
  });

  it('reads the role from the database on every request: a demoted admin loses the routes at once', async () => {
    const s = await world();
    const { client, id } = await join(s, 'cleo', 'admin');
    expect((await client.get('/api/people')).status).toBe(200);
    await s.client.ok(
      s.client.patch(`/api/people/${id}`, { role: 'member', passphrase: PASSPHRASE }),
    );
    expect(await problem(await client.get('/api/people'))).toMatchObject({
      status: 403,
      body: { code: 'ADMIN_ONLY' },
    });
  });

  it('never leaves the instance without an active administrator', async () => {
    const s = await world();
    const ada = (await people(s.client)).items[0] as Person;
    const last = (res: Response) => problem(res);
    expect(
      await last(await s.client.patch(`/api/people/${ada.id}`, { status: 'disabled' })),
    ).toMatchObject({
      status: 409,
      body: { code: 'LAST_ADMIN' },
    });
    expect(
      await last(
        await s.client.patch(`/api/people/${ada.id}`, { role: 'member', passphrase: PASSPHRASE }),
      ),
    ).toMatchObject({ status: 409, body: { code: 'LAST_ADMIN' } });
    // With a second administrator the first may step down, and then the second is the last.
    const { id } = await join(s, 'cleo', 'admin');
    await s.client.ok(
      s.client.patch(`/api/people/${ada.id}`, { role: 'member', passphrase: PASSPHRASE }),
    );
    const cleo = s.newClient();
    await cleo.login(BEA_PASS, 'cleo');
    expect(await last(await cleo.patch(`/api/people/${id}`, { status: 'disabled' }))).toMatchObject(
      {
        body: { code: 'LAST_ADMIN' },
      },
    );
  });

  it('answers 404 for an unknown account', async () => {
    const s = await world();
    const ghost = '018f0000-0000-7000-8000-000000000000';
    expect((await s.client.patch(`/api/people/${ghost}`, { status: 'disabled' })).status).toBe(404);
    expect(
      (await s.client.post(`/api/people/${ghost}/reset-link`, { passphrase: PASSPHRASE })).status,
    ).toBe(404);
  });
});

describe('removing an account', () => {
  it('goes through every guard, then removes the account', async () => {
    const s = await world();
    const { id } = await join(s);
    const body = (over: object = {}) => ({ passphrase: PASSPHRASE, confirm: 'bea', ...over });
    expect((await s.client.delete(`/api/people/${id}`, { json: body() })).status).toBe(422); // still active
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'disabled' }));
    expect(
      await problem(await s.client.delete(`/api/people/${id}`, { json: body({ confirm: 'bee' }) })),
    ).toMatchObject({ body: { code: 'PURGE_CONFIRMATION_MISMATCH' } });
    expect(
      await problem(
        await s.client.delete(`/api/people/${id}`, {
          json: { confirm: 'bea', passphrase: 'nope nope nope' },
        }),
      ),
    ).toMatchObject({ body: { code: 'AUTH_FAILED' } });
    expect(await s.ctx.db.row(s.ctx.db.select().from(users).where(eq(users.id, id)))).toBeTruthy(); // every refusal left it
    await s.client.ok(s.client.delete(`/api/people/${id}`, { json: body() }));
    expect(
      await s.ctx.db.row(s.ctx.db.select().from(users).where(eq(users.id, id))),
    ).toBeUndefined();
  });
});

describe('reset links', () => {
  it('issues a link for another active account only', async () => {
    const s = await world();
    const ada = (await people(s.client)).items[0] as Person;
    expect(
      (await s.client.post(`/api/people/${ada.id}/reset-link`, { passphrase: PASSPHRASE })).status,
    ).toBe(422); // yourself
    const { id } = await join(s);
    const link = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    expect(link.link).toBe(`http://localhost/#reset=${link.token}`);
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'disabled' }));
    expect(
      (await s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE })).status,
    ).toBe(422); // disabled
  });

  it('sets the new passphrase, ends every session and app of the account, and tells the member', async () => {
    const s = await world();
    const { client: old, id } = await join(s);
    const second = s.newClient();
    await second.login(BEA_PASS, 'bea');
    const { id: clientId } = await createLocalMcpToken(s.ctx, { user: 'bea' });
    expect(clientId).toBeTruthy();
    const link = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );

    const fresh = s.newClient();
    await fresh.get('/api/session');
    const res = await fresh.post('/api/reset/accept', {
      token: link.token,
      passphrase: 'a brand new long passphrase',
    });
    const info = await fresh.ok<SessionInfo>(res);
    expect(info).toMatchObject({ state: 'logged_in', user: { username: 'bea' } });
    expect(info.state === 'logged_in' && info.reset_notice).toBeTruthy();
    // Every older session is gone, the old passphrase no longer works, the new one does.
    expect((await old.get('/api/readings')).status).toBe(401);
    expect((await second.get('/api/readings')).status).toBe(401);
    expect((await s.newClient().login(BEA_PASS, 'bea')).status).toBe(401);
    expect((await s.newClient().login('a brand new long passphrase', 'bea')).status).toBe(200);
    for (const t of await s.ctx.db.rows(
      s.ctx.db.select().from(oauthTokens).where(eq(oauthTokens.user_id, id)),
    ))
      expect(t.revoked_ms).not.toBeNull();
    // The member sees it in their own audit; the admin's names who issued it.
    const mine = await fresh.ok<{ items: { action: string; details: Record<string, unknown> }[] }>(
      fresh.get('/api/audit-events'),
    );
    expect(mine.items.map((e) => e.action)).toEqual(
      expect.arrayContaining(['account.reset', 'account.reset_issued']),
    );
    const ada = (await people(s.client)).items.find((p) => p.you) as Person;
    const theirs = await s.client.ok<{
      items: { action: string; details: Record<string, unknown> }[];
    }>(s.client.get('/api/audit-events'));
    expect(theirs.items.find((e) => e.action === 'account.reset_issued')?.details).toMatchObject({
      by: ada.id,
      account: id,
    });
  });

  it('shows the notice until the member dismisses it, on every device', async () => {
    const s = await world();
    const { id } = await join(s);
    const link = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const c = s.newClient();
    await c.get('/api/session');
    await c.ok(
      c.post('/api/reset/accept', { token: link.token, passphrase: 'a brand new long passphrase' }),
    );
    const noticeOn = async (client: TestClient) => {
      const info = await client.ok<SessionInfo>(client.get('/api/session'));
      return info.state === 'logged_in' ? info.reset_notice : 'logged out';
    };
    expect(await noticeOn(c)).toEqual({ at: expect.any(String) });
    const other = s.newClient();
    await other.login('a brand new long passphrase', 'bea');
    expect(await noticeOn(other)).toEqual({ at: expect.any(String) });
    expect(await c.ok(c.post('/api/reset/dismiss'))).toEqual({ dismissed: true });
    expect(await noticeOn(c)).toBeUndefined();
    expect(await noticeOn(other)).toBeUndefined();
    // A second reset brings it back.
    s.advance(1000);
    const again = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const c2 = s.newClient();
    await c2.get('/api/session');
    await c2.ok(
      c2.post('/api/reset/accept', {
        token: again.token,
        passphrase: 'yet another long passphrase',
      }),
    );
    expect(await noticeOn(c2)).toEqual({ at: expect.any(String) });
  });

  it('is single use, expires after 24 hours, and a newer link withdraws the older one', async () => {
    const s = await world();
    const { id } = await join(s);
    const use = async (token: string) => {
      s.advance(120_000);
      const c = s.newClient();
      await c.get('/api/session');
      return c.post('/api/reset/accept', { token, passphrase: 'a brand new long passphrase' });
    };
    const a = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const b = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    expect((await use(a.token)).status).toBe(404); // withdrawn by the newer link
    expect((await use(b.token)).status).toBe(200);
    expect((await use(b.token)).status).toBe(404); // used
    const c = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    s.advance(RESET_TTL_MS + 1);
    expect((await use(c.token)).status).toBe(404); // expired
  });

  it('is no use against a disabled account, and an invitation token is not a reset token', async () => {
    const s = await world();
    const { id } = await join(s);
    const link = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const inv = await created(s.client);
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'disabled' }));
    const c = s.newClient();
    await c.get('/api/session');
    const post = (token: string) =>
      c.post('/api/reset/accept', { token, passphrase: 'a brand new long passphrase' });
    expect(await problem(await post(link.token))).toMatchObject({
      body: { code: 'INVITE_INVALID' },
    });
    s.advance(120_000);
    expect(await problem(await post(tokenOf(inv.link)))).toMatchObject({
      body: { code: 'INVITE_INVALID' },
    });
  });

  it('never stores or logs a token', async () => {
    const lines: string[] = [];
    const log = createLogger('debug', { write: (m: string) => void lines.push(m) });
    const s = await world(MANY, { log });
    const inv = await created(s.client);
    const token = tokenOf(inv.link);
    await accept(s, token);
    const { items } = await people(s.client);
    const bea = items.find((p) => p.username === 'bea') as Person;
    const reset = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${bea.id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const c = s.newClient();
    await c.get('/api/session');
    await c.post('/api/reset/accept', {
      token: reset.token,
      passphrase: 'a brand new long passphrase',
    });
    expect(lines.length).toBeGreaterThan(3); // the capture works
    const logged = lines.join('');
    const image = sqliteClient(s.ctx.db).serialize();
    for (const t of [token, reset.token]) {
      expect(logged).not.toContain(t);
      expect(logged).not.toContain(encodeURIComponent(t));
      expect(image.includes(t)).toBe(false);
      expect(image.includes(sha256Hex(t))).toBe(true);
    }
    for (const word of ['bea keeps', 'a brand new long']) expect(logged).not.toContain(word);
  });
});
