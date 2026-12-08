// MU.6b, T3: the time of "no such account" must match the time of "wrong passphrase" (docs/ideas/multi-user.md 5.2). An unknown name
// still runs a full Argon2 verify against DUMMY_HASH; this test measures the two paths from outside, with accounts hashed at the cost
// a real instance uses (the harness hashes cheaply, which would make every ratio look wrong), and checks that the dummy really ran.
import { hash, verify } from '@node-rs/argon2';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { users } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { DEFAULT_ARGON_COST, DUMMY_HASH } from './passphrase.js';

// Count what reaches Argon2's verify, with the real implementation behind it.
vi.mock('@node-rs/argon2', async (importOriginal) => {
  const real = await importOriginal<typeof import('@node-rs/argon2')>();
  return { ...real, verify: vi.fn(real.verify) };
});
const verifySpy = vi.mocked(verify);

const BEA = 'bea has a long passphrase';
const SAMPLES = 15;
const WARMUP = 2;
const HOUR = 3_600_001;

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
});
afterEach(() => s.close());

const median = (xs: number[]): number => {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
};

/** Gives an account a hash at `cost` (the harness accounts are hashed cheaply). */
async function rehash(userId: string, passphrase: string, cost: typeof DEFAULT_ARGON_COST) {
  const h = await hash(passphrase.normalize('NFC'), cost);
  await s.ctx.db.exec(
    s.ctx.db.update(users).set({ passphrase_hash: h }).where(eq(users.id, userId)),
  );
  return h;
}

/** Milliseconds of one failed login: a new browser, a fresh throttle window, only the POST is timed. */
async function failedLogin(username: string, passphrase: string): Promise<number> {
  s.advance(HOUR); // every attempt in a fresh throttle window, so no sample is a 429
  const c: TestClient = s.newClient();
  await c.get('/api/session');
  const t0 = performance.now();
  const res = await c.post('/api/login', { username, passphrase });
  const ms = performance.now() - t0;
  expect(res.status, `${username} must answer 401, not a throttle`).toBe(401);
  expect(((await res.json()) as { code: string }).code).toBe('AUTH_FAILED');
  return ms;
}

describe('the dummy hash costs what a real account costs', () => {
  it('has the parameters of DEFAULT_ARGON_COST (raise one and the other must follow)', () => {
    const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(DUMMY_HASH);
    expect(m, 'DUMMY_HASH is an Argon2id PHC string').not.toBeNull();
    expect({
      memoryCost: Number(m?.[1]),
      timeCost: Number(m?.[2]),
      parallelism: Number(m?.[3]),
    }).toEqual(DEFAULT_ARGON_COST);
  });
});

describe('an unknown username takes as long as a wrong passphrase (T3)', () => {
  it('compares the medians of 15 interleaved attempts and sees the dummy verify run every time', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const beaHash = await rehash(bea.userId, BEA, DEFAULT_ARGON_COST);

    // Warm up the native module, the pages of the 64 MiB arena and the code paths, on both branches.
    for (let i = 0; i < WARMUP; i++) {
      await failedLogin(`warm-${i}`, 'not it at all');
      await failedLogin('bea', 'not it at all');
    }

    verifySpy.mockClear();
    const unknown: number[] = [];
    const known: number[] = [];
    for (let i = 0; i < SAMPLES; i++) {
      // interleaved, so a drift in machine load hits both sides alike
      unknown.push(await failedLogin(`nobody-${i}`, 'not it at all'));
      known.push(await failedLogin('bea', 'not it at all'));
    }

    // The dummy verify ran for every unknown name, and the real hash for every known one: nothing was skipped.
    const used = verifySpy.mock.calls.map((c) => c[0]);
    expect(used.filter((h) => h === DUMMY_HASH)).toHaveLength(SAMPLES);
    expect(used.filter((h) => h === beaHash)).toHaveLength(SAMPLES);
    expect(used).toHaveLength(2 * SAMPLES);

    const ratio = median(unknown) / median(known);
    // A real verify at the default cost is tens of milliseconds; a path that skipped it would answer in about one.
    expect(median(known), 'the known path really paid for an Argon2 verify').toBeGreaterThan(5);
    expect(
      ratio,
      `median unknown ${median(unknown).toFixed(1)} ms, known ${median(known).toFixed(1)} ms`,
    ).toBeGreaterThan(0.5);
    expect(ratio).toBeLessThan(2.0);
  }, 120_000);

  it('would notice a mismatch: an account hashed far cheaper than the dummy is told apart at once', async () => {
    // The control that proves the test above can fail: Bea's hash costs 1 MiB, the dummy 64 MiB.
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    await rehash(bea.userId, BEA, { memoryCost: 1024, timeCost: 1, parallelism: 1 });
    await failedLogin('warm', 'x');
    await failedLogin('bea', 'x');
    const unknown: number[] = [];
    const known: number[] = [];
    for (let i = 0; i < 5; i++) {
      unknown.push(await failedLogin(`nobody-${i}`, 'not it at all'));
      known.push(await failedLogin('bea', 'not it at all'));
    }
    expect(median(unknown) / median(known)).toBeGreaterThan(2.0);
  }, 120_000);
});
