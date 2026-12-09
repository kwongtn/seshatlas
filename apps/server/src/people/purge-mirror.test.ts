// sqlite-only: raw SQLite handle (sqliteClient)
// MU.5b: the plain-file mirror of a removed account goes with it, in both layouts (docs/handoffs/mu-5a-status.md).
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestServer, testServer } from '../test/harness.js';
import { purgeAccount } from './purge.js';

let s: TestServer;
let ada: string;
let bea: string;
beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '5' });
  await s.client.setup('Ada');
  ada = (sqliteClient(s.ctx.db).prepare('SELECT id FROM users').get() as { id: string }).id;
  bea = (await s.addUser({ name: 'Bea' })).userId;
  await s.addUser({ name: 'Cy', role: 'admin' }); // Ada is not the last administrator, so she can be removed
}, 60_000);
afterAll(() => s.close());

const mirror = () => join(s.dir, 'mirror');

it("removes a person's folder and nobody else's", async () => {
  for (const [name, who] of [
    ['bea', 'CANARY_bea'],
    ['ada', 'CANARY_ada'],
  ] as const) {
    await mkdir(join(mirror(), name), { recursive: true });
    await writeFile(join(mirror(), name, 'index.yaml'), who);
  }
  await purgeAccount(s.ctx, bea);
  expect(await readdir(mirror())).toEqual(['ada']);
});

it('removes the one-account mirror at the top when it is the removed account', async () => {
  await rmTop();
  await mkdir(join(mirror(), 'readings'), { recursive: true });
  await mkdir(join(mirror(), '.git'), { recursive: true });
  await writeFile(join(mirror(), '.git', 'HEAD'), 'ref: refs/heads/main');
  await writeFile(join(mirror(), 'index.yaml'), 'schema: x');
  await writeFile(join(mirror(), 'settings.yaml'), `user:\n  id: ${ada}\n`);
  await writeFile(join(mirror(), 'readings', 'r.yaml'), 'question: CANARY_ada');
  await purgeAccount(s.ctx, ada);
  expect(await readdir(mirror())).toEqual(['.git']); // a mirror kept under git keeps its history
  expect(await readFile(join(mirror(), '.git', 'HEAD'), 'utf8')).toContain('main');
});

async function rmTop() {
  const { rm } = await import('node:fs/promises');
  await rm(mirror(), { recursive: true, force: true });
}
