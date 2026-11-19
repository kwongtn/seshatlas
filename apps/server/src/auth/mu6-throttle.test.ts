// MU.6b, T4 and T13: what a flood of logins costs the server and what it teaches the sender. The earlier suites prove the throttle
// one request at a time; here fifty requests arrive at once. The Argon2 calls are counted and their overlap is measured.
import { PROBLEM_CONTENT_TYPE } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PASSPHRASE, type TestServer, testServer } from '../test/harness.js';
import { ARGON_PARALLEL, DEFAULT_ARGON_COST, DUMMY_HASH } from './passphrase.js';

const gauge = vi.hoisted(() => ({ now: 0, max: 0, verified: [] as string[], hashed: 0 }));
vi.mock('@node-rs/argon2', async (importOriginal) => {
  const real = await importOriginal<typeof import('@node-rs/argon2')>();
  const enter = () => {
    gauge.now += 1;
    gauge.max = Math.max(gauge.max, gauge.now);
  };
  return {
    ...real,
    hash: async (...a: Parameters<typeof real.hash>) => {
      enter();
      gauge.hashed += 1;
      try {
        return await real.hash(...a);
      } finally {
        gauge.now -= 1;
      }
    },
    verify: async (...a: Parameters<typeof real.verify>) => {
      enter();
      gauge.verified.push(a[0] as string);
      try {
        return await real.verify(...a);
      } finally {
        gauge.now -= 1;
      }
    },
  };
});

// Many sequential verifies at the default Argon2 cost: give a loaded machine room (the assertions are not loosened).
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const BEA = 'bea keeps a long passphrase';
let s: TestServer;
beforeEach(async () => {
  s = await testServer({ SESHATLAS_TRUST_PROXY: 'true' });
  await s.client.setup('Ada');
  Object.assign(gauge, { now: 0, max: 0, verified: [], hashed: 0 });
});
afterEach(() => s.close());

async function loginFrom(ip: string, username: string, passphrase: string) {
  const c = s.newClient();
  await c.get('/api/session', { headers: { 'x-forwarded-for': ip } });
  return c.post('/api/login', { username, passphrase }, { headers: { 'x-forwarded-for': ip } });
}

describe('fifty logins at once (T13)', () => {
  it('at one account from one address: three verifies run, the rest are told to wait, never more than two overlap', async () => {
    await s.addUser({ name: 'Bea', passphrase: BEA });
    const answers = await Promise.all(
      Array.from({ length: 50 }, () => loginFrom('198.51.100.7', 'bea', 'a wrong guess')),
    );
    const by = (n: number) => answers.filter((r) => r.status === n);
    expect(by(401)).toHaveLength(3); // the three free failures; every later request was refused BEFORE it reached Argon2
    expect(by(429)).toHaveLength(47);
    for (const r of by(429)) {
      expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0);
      expect(r.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
    }
    expect(gauge.verified).toHaveLength(3);
    expect(gauge.max).toBeLessThanOrEqual(ARGON_PARALLEL);
  });

  it('at fifty unknown names from fifty addresses: no more than the twenty free ones are verified, and Bea still gets in', async () => {
    await s.addUser({ name: 'Bea', passphrase: BEA });
    const guesses = Array.from({ length: 50 }, (_, i) =>
      loginFrom(`203.0.113.${i + 1}`, `ghost-${i}`, 'a wrong guess'),
    );
    const bea = loginFrom('192.0.2.9', 'bea', BEA); // sent in the middle of the burst, from her own address
    const answers = await Promise.all(guesses);
    expect((await bea).status).toBe(200);
    expect(answers.filter((r) => r.status === 401)).toHaveLength(20);
    expect(answers.filter((r) => r.status === 429)).toHaveLength(30);
    // 20 dummy verifies for the guesses and one real one for Bea
    expect(gauge.verified.filter((h) => h === DUMMY_HASH)).toHaveLength(20);
    expect(gauge.verified).toHaveLength(21);
    expect(gauge.max).toBeLessThanOrEqual(ARGON_PARALLEL);
  });

  it('at fifty different known accounts from one address: the address is throttled after three', async () => {
    for (let i = 0; i < 10; i++) await s.addUser({ name: `Member ${i}`, passphrase: BEA });
    const names = ['ada', ...Array.from({ length: 10 }, (_, i) => `member-${i}`)];
    const answers = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        loginFrom('198.51.100.8', names[i % names.length] as string, 'a wrong guess'),
      ),
    );
    expect(answers.filter((r) => r.status === 401)).toHaveLength(3);
    expect(gauge.verified).toHaveLength(3);
  });
});

describe('what a sender learns once the global counter has tripped (MU-11)', () => {
  it('with twenty unknown names spent, a new name from a fresh address is a 429 if it is unknown and a 401 if it exists', async () => {
    await s.addUser({ name: 'Bea', passphrase: BEA });
    await s.addUser({ name: 'Cyrus', passphrase: BEA });
    for (let i = 0; i < 20; i++)
      await loginFrom(`198.51.100.${i + 1}`, `spent-${i}`, 'a wrong guess');
    const candidates = ['bea', 'cyrus', 'dee', 'eli', 'fay', 'gus', 'ada', 'hal', 'ivy', 'kai'];
    const verdict: Record<string, number> = {};
    for (const [i, name] of candidates.entries())
      verdict[name] = (await loginFrom(`192.0.2.${i + 1}`, name, 'a wrong guess')).status;
    const exist = Object.entries(verdict)
      .filter(([, st]) => st !== 429)
      .map(([n]) => n)
      .sort();
    // The leak, pinned: the accounts that exist are exactly the names that were not refused. Usernames are not secrets in this
    // design (a few trusted people); the cost to the sender is 20 spent attempts, then one request per candidate and per address.
    expect(exist).toEqual(['ada', 'bea', 'cyrus']);
    for (const name of exist) expect(verdict[name]).toBe(401);
  });

  it('is not a lock-out lever: the known accounts are never slowed by it', async () => {
    await s.addUser({ name: 'Bea', passphrase: BEA });
    for (let i = 0; i < 40; i++)
      await loginFrom(`198.51.100.${(i % 200) + 1}`, `spent-${i}`, 'a wrong guess');
    expect((await loginFrom('192.0.2.77', 'bea', BEA)).status).toBe(200);
    expect((await loginFrom('192.0.2.78', 'ada', PASSPHRASE)).status).toBe(200);
  });

  it('a refusal for a known name and one for an unknown name carry the same wait', async () => {
    await s.addUser({ name: 'Bea', passphrase: BEA });
    const wait = async (name: string) => {
      s.advance(3_600_001);
      const answers = [];
      for (let i = 0; i < 4; i++)
        answers.push(await loginFrom(`198.51.100.${i + 1}`, name, 'a wrong guess'));
      const last = answers[3] as Response;
      return { status: last.status, retry: last.headers.get('retry-after') };
    };
    const known = await wait('bea');
    const unknown = await wait('ghost');
    expect(known).toEqual({ status: 429, retry: unknown.retry });
    expect(unknown.status).toBe(429);
  });
});

describe('the lock-out of a known account (T4) also holds its step-up, and never its cookie', () => {
  it('three failed logins at "ada" from three addresses: her cookie works, her step-up waits, then it works again', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    for (let i = 0; i < 3; i++)
      expect((await loginFrom(`198.51.100.${i + 1}`, 'ada', 'guess')).status).toBe(401);
    expect((await s.client.get('/api/settings')).status).toBe(200); // the valid cookie is unaffected
    const stepUp = () =>
      s.client.patch(
        `/api/people/${bea.userId}`,
        { role: 'admin', passphrase: PASSPHRASE },
        { headers: { 'x-forwarded-for': '192.0.2.1' } },
      );
    const held = await stepUp();
    // accepted (docs/security-review.md, MU6-13): anyone who knows the username can hold the administrator's step-up for a while
    expect(held.status).toBe(429);
    expect(Number(held.headers.get('retry-after'))).toBeGreaterThan(0);
    s.advance(3_600_001);
    expect((await stepUp()).status).toBe(200);
  });
});

describe('Argon2 cost of a member who changes the passphrase over and over (T13, measured at the default cost)', () => {
  it('keeps two Argon2 operations at a time, and requests that need none are not slowed', async () => {
    s.ctx.argon = DEFAULT_ARGON_COST; // what a real instance hashes with
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const other = await s.addUser({ name: 'Cyrus', passphrase: BEA });
    // Bea's stored hash is cheap (the harness made it); the verify of "current" is cheap, the new hash is the real cost.
    let pass = BEA;
    const flood = Array.from({ length: 12 }, () =>
      bea.post('/api/session/passphrase', { current: pass, passphrase: pass }),
    );
    const t0 = performance.now();
    const quick = await other.get('/api/settings'); // needs no Argon2
    const quickMs = performance.now() - t0;
    expect(quick.status).toBe(200);
    expect(quickMs, 'a request with no Argon2 is not queued behind the flood').toBeLessThan(2_000);
    await Promise.all(flood);
    expect(gauge.max).toBeLessThanOrEqual(ARGON_PARALLEL);
    expect(gauge.hashed).toBeGreaterThanOrEqual(1);
    pass = BEA;
  }, 120_000);
});
