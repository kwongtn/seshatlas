// MU.6b (T18): a mirror export that is already writing a person's folder when the person is deleted must not bring the folder back.
// The export renders from the database first and swaps its directory in last; a purge that removes the folder in between and then
// lets the swap land would leave the deleted person's plain-text journal on disk for good (no later job writes or removes a folder
// of an account that no longer exists). The purge therefore removes the folder in the same queue as the exports.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { seedAccount } from '../mirror/testing.js';
import { type TestServer, testServer } from '../test/harness.js';

const gate = vi.hoisted(() => ({
  hold: false,
  reached: () => {},
  release: Promise.resolve(),
}));
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>();
  return {
    ...real,
    // the swap of a finished temporary tree into its place waits while a test says so
    rename: async (from: string, to: string) => {
      if (gate.hold && String(from).includes('.tmp-')) {
        gate.hold = false;
        gate.reached();
        await gate.release;
      }
      return real.rename(from, to);
    },
  };
});

const { exportMirror } = await import('../mirror/export.js');
const { purgeAccount } = await import('./purge.js');

let s: TestServer;
beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '5' });
  await s.client.setup('Ada');
}, 60_000);
afterAll(() => s.close());

it('a purge that meets an export in flight removes the folder after it, not before', async () => {
  const bea = await s.addUser({ name: 'Bea' });
  await seedAccount(bea, 'B', 6);
  const dir = join(s.dir, 'mirror', 'bea');
  let open: () => void = () => {};
  gate.release = new Promise<void>((done) => {
    open = done;
  });
  const atSwap = new Promise<void>((done) => {
    gate.reached = done;
  });
  gate.hold = true;
  const exporting = exportMirror(s.ctx, dir, { userId: bea.userId });
  await atSwap; // rendered from the database, written to its temporary folder, waiting to be put in place
  const purging = purgeAccount(s.ctx, bea.userId);
  await new Promise((r) => setTimeout(r, 50)); // the purge's database work and its first file steps run meanwhile
  open();
  await Promise.allSettled([exporting, purging]);
  await purging;
  expect(existsSync(dir), 'the deleted person’s mirror is back').toBe(false);
});
