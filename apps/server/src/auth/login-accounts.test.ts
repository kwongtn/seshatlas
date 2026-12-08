// sqlite-only: raw SQLite handle (sqliteClient)
// Login, sessions and the setup flow once accounts exist (MU.1, ADR-0116; threats T3, T4, T6 of docs/ideas/multi-user.md 5.2).
import { verify } from '@node-rs/argon2';
import { PROBLEM_CONTENT_TYPE, Problem, type SessionInfo } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { instanceSettings, users } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { PASSPHRASE, type TestClient, type TestServer, testServer } from '../test/harness.js';
import { checkUsername } from './accounts.js';
import { DUMMY_HASH } from './passphrase.js';
import { createUser } from './routes.js';

// Count what reaches Argon2's verify, with the real implementation behind it.
vi.mock('@node-rs/argon2', async (importOriginal) => {
  const real = await importOriginal<typeof import('@node-rs/argon2')>();
  return { ...real, verify: vi.fn(real.verify) };
});
const verifySpy = vi.mocked(verify);

const BEA = 'bea has a long passphrase';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  verifySpy.mockClear();
});
afterEach(() => s.close());

/** What a refusal looks like from outside: status and problem body, without the per-request instance. */
async function refusal(res: Response) {
  expect(res.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
  const { instance: _i, ...body } = Problem.parse(await res.json());
  return { status: res.status, body };
}

const info = (c: TestClient) => c.ok<SessionInfo>(c.get('/api/session'));

/** Two accounts: Ada (admin, by setup) and Bea (member). */
async function two() {
  await s.client.setup('Ada');
  const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
  return bea;
}

describe('one account: nothing changes for a one-person instance', () => {
  it('logs in with the passphrase alone, and the session says no username is needed', async () => {
    const c = s.client;
    await c.setup('Ada');
    await c.post('/api/logout');
    expect(await info(c)).toMatchObject({ state: 'logged_out', username_required: false });
    const logged = await c.ok<SessionInfo>(c.login());
    expect(logged).toMatchObject({
      state: 'logged_in',
      user: { name: 'Ada', username: 'ada', role: 'admin' },
    });
  });

  it('also takes the username, in any case, and records the login time', async () => {
    const c = s.client;
    await c.setup('Ada');
    await c.post('/api/logout');
    s.advance(60_000);
    await c.ok(c.login(PASSPHRASE, ' ADA '));
    expect((await s.ctx.db.row(s.ctx.db.select().from(users)))?.last_login_ms).toBe(s.ctx.clock());
  });

  it('refuses a username that is not the account, as any wrong login', async () => {
    const c = s.client;
    await c.setup('Ada');
    await c.post('/api/logout');
    const wrong = await refusal(await c.login(PASSPHRASE, 'someone-else'));
    expect(wrong).toMatchObject({ status: 401, body: { code: 'AUTH_FAILED' } });
  });
});

describe('two accounts', () => {
  it('require the username, and say so before login', async () => {
    const bea = await two();
    const c = s.newClient();
    expect(await info(c)).toMatchObject({ state: 'logged_out', username_required: true });
    expect((await refusal(await c.login(PASSPHRASE))).body.code).toBe('AUTH_FAILED');
    const ada = await c.ok<SessionInfo>(c.login(PASSPHRASE, 'ada'));
    expect(ada).toMatchObject({ user: { name: 'Ada', username: 'ada', role: 'admin' } });
    const b = s.newClient();
    expect(await b.ok<SessionInfo>(b.login(BEA, 'BEA'))).toMatchObject({
      user: { name: 'Bea', username: 'bea', role: 'member' },
    });
    expect(bea.userId).toBeDefined();
  });

  it("do not take one account's passphrase for another's name", async () => {
    await two();
    const c = s.newClient();
    expect((await refusal(await c.login(BEA, 'ada'))).body.code).toBe('AUTH_FAILED');
    expect((await refusal(await c.login(PASSPHRASE, 'bea'))).body.code).toBe('AUTH_FAILED');
  });

  it('ignore a disabled account when counting who can log in', async () => {
    await s.client.setup('Ada');
    await s.addUser({ name: 'Bea', status: 'disabled' });
    const c = s.newClient();
    expect(await info(c)).toMatchObject({ username_required: false });
    await c.ok(c.login()); // Ada alone can log in, so the name may still be left out
  });

  it('let each account change its own passphrase with its own current one', async () => {
    const bea = await two();
    const adaHash = async () =>
      await s.ctx.db.row(s.ctx.db.select().from(users).where(eq(users.username, 'ada')));
    const before = (await adaHash())?.passphrase_hash;
    await bea.ok(
      bea.post('/api/session/passphrase', {
        current: BEA,
        passphrase: 'bea has another passphrase',
      }),
    );
    expect((await adaHash())?.passphrase_hash).toBe(before);
    const c = s.newClient();
    await c.ok(c.login('bea has another passphrase', 'bea'));
  });
});

describe('an unknown name is indistinguishable from a wrong passphrase (T3)', () => {
  it('answers the same status and body for every kind of failure', async () => {
    await two();
    sqliteClient(s.ctx.db)
      .prepare("UPDATE users SET status = 'disabled' WHERE username = 'bea'")
      .run();
    await s.addUser({ name: 'Cy', passphrase: 'cy has a long passphrase' });
    const failures = [
      ['wrong passphrase', 'ada', 'not the passphrase'],
      ['unknown name', 'nobody', PASSPHRASE],
      ['no name with several accounts', undefined, PASSPHRASE],
      ['disabled account, right passphrase', 'bea', BEA],
      ["another account's passphrase", 'ada', 'cy has a long passphrase'],
    ] as const;
    const seen: unknown[] = [];
    for (const [, username, pass] of failures) {
      const c = s.newClient();
      seen.push(await refusal(await c.login(pass, username)));
      s.advance(3_600_001); // each attempt in a fresh throttle window
    }
    for (const r of seen) expect(r).toEqual(seen[0]);
    expect(seen[0]).toMatchObject({ status: 401, body: { code: 'AUTH_FAILED' } });
  });

  it('still runs an Argon2 verify when no account matches, against the fixed dummy hash', async () => {
    await two();
    const cases: [string | undefined, string][] = [
      ['nobody', PASSPHRASE], // unknown name
      [undefined, PASSPHRASE], // no name, two accounts
    ];
    for (const [username, pass] of cases) {
      verifySpy.mockClear();
      await s.newClient().login(pass, username);
      expect(verifySpy.mock.calls.map((c) => c[0])).toEqual([DUMMY_HASH]);
      s.advance(3_600_001);
    }
    // a disabled account is no different
    sqliteClient(s.ctx.db)
      .prepare("UPDATE users SET status = 'disabled' WHERE username = 'bea'")
      .run();
    verifySpy.mockClear();
    await s.newClient().login(BEA, 'bea');
    expect(verifySpy.mock.calls.map((c) => c[0])).toEqual([DUMMY_HASH]);
    // a real account is checked against its own hash, and the dummy is a valid Argon2id string at the default cost
    verifySpy.mockClear();
    await s.newClient().login('wrong', 'ada');
    const adaHash = (
      await s.ctx.db.row(s.ctx.db.select().from(users).where(eq(users.username, 'ada')))
    )?.passphrase_hash;
    expect(verifySpy.mock.calls.map((c) => c[0])).toEqual([adaHash]);
    expect(DUMMY_HASH).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
  });
});

describe('the account is read from the database on every request (T5, T6)', () => {
  it('a disabled account has no session, whatever its cookie says, and cannot log in', async () => {
    const bea = await two();
    await bea.ok(bea.get('/api/settings'));
    await s.ctx.db.exec(
      s.ctx.db.update(users).set({ status: 'disabled' }).where(eq(users.id, bea.userId)),
    );
    const res = await bea.get('/api/settings');
    expect(await refusal(res)).toMatchObject({ status: 401, body: { code: 'UNAUTHENTICATED' } });
    expect(await info(bea)).toMatchObject({ state: 'logged_out' });
    expect((await refusal(await s.newClient().login(BEA, 'bea'))).body.code).toBe('AUTH_FAILED');
  });

  it('a deleted account has no session either', async () => {
    const bea = await two();
    sqliteClient(s.ctx.db).prepare('DELETE FROM users WHERE id = ?').run(bea.userId);
    expect((await refusal(await bea.get('/api/settings'))).status).toBe(401);
  });

  it('the role is read for each request: a change in the database applies to the same cookie', async () => {
    const bea = await two();
    const admin = async () => (await refusal(await bea.get('/api/instance-settings'))).body.code;
    expect(await admin()).toBe('ADMIN_ONLY');
    expect((await info(bea)) as { user: { role: string } }).toMatchObject({
      user: { role: 'member' },
    });
    await s.ctx.db.exec(
      s.ctx.db.update(users).set({ role: 'admin' }).where(eq(users.id, bea.userId)),
    );
    expect((await bea.get('/api/instance-settings')).status).toBe(200);
    expect(await info(bea)).toMatchObject({ user: { role: 'admin' } });
    await s.ctx.db.exec(
      s.ctx.db.update(users).set({ role: 'member' }).where(eq(users.id, bea.userId)),
    );
    expect(await admin()).toBe('ADMIN_ONLY');
  });
});

describe('throttle (T4): one attacker cannot lock everybody out', () => {
  const as = (ip: string) => ({ headers: { 'x-forwarded-for': ip } });
  let p: TestServer;
  beforeEach(async () => {
    p = await testServer({ SESHATLAS_TRUST_PROXY: 'true' });
    await p.client.setup('Ada');
    await p.addUser({ name: 'Bea', passphrase: BEA });
  });
  afterEach(() => p.close());

  async function login(ip: string, username: string | undefined, passphrase: string) {
    const c = p.newClient();
    await c.get('/api/session');
    return c.post(
      '/api/login',
      username === undefined ? { passphrase } : { username, passphrase },
      as(ip),
    );
  }

  it('names that match no account share the global budget, and the known accounts are not slowed by it', async () => {
    // 20 unknown names from 20 addresses use up the 20 free failures of the global counter
    for (let i = 0; i < 20; i++)
      expect((await login(`198.51.100.${i}`, `ghost-${i}`, 'whatever it is')).status).toBe(401);
    // another unknown name now waits ...
    expect((await login('203.0.113.1', 'ghost-late', 'whatever it is')).status).toBe(429);
    // ... but Ada and Bea, from fresh addresses, log in
    expect((await login('203.0.113.2', 'ada', PASSPHRASE)).status).toBe(200);
    expect((await login('203.0.113.3', 'bea', BEA)).status).toBe(200);
  });

  it('a known account backs off by itself, from any address, and its neighbours are untouched', async () => {
    for (let i = 0; i < 3; i++)
      expect((await login(`198.51.100.${i}`, 'ada', 'guessing one')).status).toBe(401);
    // a fourth address cannot try Ada any more, not even with the right passphrase ...
    expect((await login('198.51.100.9', 'ada', PASSPHRASE)).status).toBe(429);
    // ... and Bea is not affected
    expect((await login('198.51.100.9', 'bea', BEA)).status).toBe(200);
  });

  it('a valid session cookie is unaffected by any of it', async () => {
    const ada = p.client;
    for (let i = 0; i < 4; i++) await login(`198.51.100.${i}`, 'ada', 'guessing one');
    expect((await ada.get('/api/settings')).status).toBe(200);
  });
});

describe('setup (ADR-0014) is unchanged on a fresh instance', () => {
  it('creates an admin with a username, the instance row, and closes for good', async () => {
    expect(await info(s.client)).toMatchObject({ state: 'needs_setup' });
    const done = await s.client.setup('Ada Lovelace');
    expect(done).toMatchObject({
      user: { name: 'Ada Lovelace', username: 'ada-lovelace', role: 'admin' },
    });
    expect(await s.ctx.db.row(s.ctx.db.select().from(users))).toMatchObject({
      role: 'admin',
      status: 'active',
    });
    expect(await s.ctx.db.row(s.ctx.db.select().from(instanceSettings))).toMatchObject({
      id: 'instance',
      default_tz: 'Asia/Kuala_Lumpur',
      default_locale: 'en',
      backup_enabled: true,
      backup_time: '03:30',
      backup_keep: 7,
    });
    const again = await s.client.post('/api/setup', {
      name: 'Eve',
      passphrase: 'another long passphrase',
      tz: 'UTC',
    });
    expect((await refusal(again)).body.code).toBe('SETUP_ALREADY_DONE');
  });

  it('claims an account that a mirror import left without a passphrase, as admin', async () => {
    await s.ctx.db.exec(
      s.ctx.db.insert(users).values({ id: 'imported-1', created_at: 'now', updated_at: 'now' }),
    );
    expect(await info(s.client)).toMatchObject({ state: 'needs_setup' });
    await s.client.setup('Ada');
    const all = await s.ctx.db.rows(s.ctx.db.select().from(users));
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      id: 'imported-1',
      role: 'admin',
      status: 'active',
      username: 'ada',
    });
    expect(all[0]?.passphrase_hash).toBeTruthy();
  });

  it('stays closed while any account holds a passphrase, even a disabled one', async () => {
    await s.client.setup('Ada');
    await s.ctx.db.exec(s.ctx.db.update(users).set({ status: 'disabled' }));
    const c = s.newClient();
    expect(await info(c)).toMatchObject({ state: 'logged_out' });
    const res = await c.post('/api/setup', {
      name: 'Eve',
      passphrase: 'another long passphrase',
      tz: 'UTC',
    });
    expect((await refusal(res)).body.code).toBe('SETUP_ALREADY_DONE');
  });

  it('the development user is the admin "dev"', async () => {
    await createUser(s.ctx, { name: 'Dev', username: 'dev', passphrase: PASSPHRASE, tz: 'UTC' });
    expect(await s.ctx.db.row(s.ctx.db.select().from(users))).toMatchObject({
      username: 'dev',
      role: 'admin',
    });
    await expect(checkUsername(s.ctx.db, 'dev')).rejects.toThrow(/already uses/);
    const c = s.newClient();
    expect(await c.ok<SessionInfo>(c.login())).toMatchObject({ user: { username: 'dev' } });
  });
});
