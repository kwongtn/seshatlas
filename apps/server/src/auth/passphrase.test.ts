// Argon2 is allowed two parallel operations in this process (MU.1, T13): each takes 64 MiB, so a burst of logins must queue.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ARGON_PARALLEL, hashPassphrase, Semaphore, verifyPassphrase } from './passphrase.js';

const live = { now: 0, max: 0 };
const slow = async <T>(value: T): Promise<T> => {
  live.now += 1;
  live.max = Math.max(live.max, live.now);
  await new Promise((r) => setTimeout(r, 5));
  live.now -= 1;
  return value;
};
vi.mock('@node-rs/argon2', () => ({
  hash: vi.fn(() => slow('hashed')),
  verify: vi.fn(() => slow(true)),
}));

afterEach(() => {
  live.now = 0;
  live.max = 0;
});

describe('Semaphore', () => {
  it('runs at most `limit` tasks at once and every task in the order it asked', async () => {
    const gate = new Semaphore(2);
    const order: number[] = [];
    let now = 0;
    let max = 0;
    await Promise.all(
      Array.from({ length: 7 }, (_, i) =>
        gate.run(async () => {
          order.push(i);
          now += 1;
          max = Math.max(max, now);
          await new Promise((r) => setTimeout(r, 3));
          now -= 1;
        }),
      ),
    );
    expect(max).toBe(2);
    expect(order).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('frees its slot when a task throws', async () => {
    const gate = new Semaphore(1);
    await expect(
      gate.run(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await expect(gate.run(async () => 'next')).resolves.toBe('next');
  });
});

describe('hashPassphrase and verifyPassphrase', () => {
  it('share one gate of two, whatever mix of hashing and verifying arrives', async () => {
    expect(ARGON_PARALLEL).toBe(2);
    const cost = { memoryCost: 1024, timeCost: 1, parallelism: 1 };
    const work = [
      ...Array.from({ length: 5 }, () => verifyPassphrase('stored', 'x')),
      ...Array.from({ length: 5 }, () => hashPassphrase('x', cost)),
    ];
    expect(await Promise.all(work)).toEqual([...Array(5).fill(true), ...Array(5).fill('hashed')]);
    expect(live.max).toBe(2);
  });
});
