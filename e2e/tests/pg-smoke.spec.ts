// What is specific to PostgreSQL (M11.5): the server runs on a database of its own and writes no SQLite file, and a restart on the same
// data directory opens the same diary. Two more are written from the brief of track H3 (Settings "Storage" block, the purge
// confirmation); they wait for it. Runs only with E2E_PG=1 (README "On PostgreSQL"); the other specs of the PostgreSQL list are the
// ordinary ones, run by the same harness against PostgreSQL.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Diary, expect, NAME, openApp, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';
import { databaseName } from '../harness/pg.js';
import { startServer } from '../harness/server.js';

test.skip(
  process.env.E2E_PG !== '1',
  'runs only on PostgreSQL: E2E_PG=1 and E2E_DATABASE_URL (e2e/README.md, "On PostgreSQL")',
);

test('the server runs on a PostgreSQL database of its own and writes no SQLite file', async ({
  server,
}) => {
  const name = databaseName(server.dataDir);
  expect(server.database).toBe(name);
  const listening = server.logs.find((line) => line.includes('"msg":"listening"')) ?? '';
  expect(JSON.parse(listening).storage).toMatchObject({ backend: 'postgres', database: name });
  expect(existsSync(join(server.dataDir, 'db.sqlite')), 'no SQLite file').toBe(false);
  expect(readFileSync(join(server.dataDir, '.storage-backend'), 'utf8').trim()).toBe('postgres');
  // Only the directories the harness makes have a database: any other name is refused, never guessed.
  expect(() => databaseName('/tmp/somewhere-else')).toThrow('no database name');
});

test('a restart on the same data directory opens the same database and the same diary', async ({
  browser,
  diary,
  server,
}) => {
  void diary; // first-run setup is done: the account is a row in this server's database
  await server.stop();
  const next = await startServer({ dataDir: server.dataDir });
  const context = await browser.newContext({ baseURL: next.url });
  try {
    expect(next.database, 'one database for the directory').toBe(server.database);
    const again = new Diary(context.request, next.url);
    await again.login();
    expect((await again.get<{ name: string }>('/api/settings')).name).toBe(NAME);
  } finally {
    await context.close();
    await next.stop();
  }
});

// Track H3 (docs/handoffs/m11-notes/briefs/T4-H3.md) builds the block, its route and the purge wording; track S1 builds the search tables
// a reading needs to be saved. When both are on main, confirm the names and the copy below (they are written from the brief, not
// from the page), change `test.fixme` to `test` and delete `waits` (an annotation of type `fixme` would keep a test skipped).
const waits = (what: string) => ({
  annotation: {
    type: 'waits for',
    description: `${what}: not on main yet, the selectors and copy follow its brief`,
  },
});

test.fixme(
  'the admin Settings page shows a Storage block that names PostgreSQL and holds no login',
  waits('track H3 (Storage block and GET /api/settings/storage)'),
  async ({ page, diary, server }) => {
    const name = databaseName(server.dataDir);
    await openApp(page, '/settings');
    const storage = page.getByRole('region', { name: 'Storage' });
    await expect(storage).toContainText('PostgreSQL');
    await expect(storage).toContainText(name);
    const info = await diary.get<Record<string, unknown>>('/api/settings/storage');
    expect(info).toMatchObject({ backend: 'postgres', database: name });
    expect(JSON.stringify(info), 'no user, password or connection string').not.toMatch(
      /password|postgres(ql)?:\/\//i,
    );
  },
);

test.fixme(
  'the purge confirmation says what PostgreSQL does not erase',
  waits('tracks H3 (purge wording) and S1 (a reading can be saved)'),
  async ({ page, diary }) => {
    const question = 'Purge me on PostgreSQL';
    const { reading } = await diary.createReading(horseshoeBody({ question }));
    await diary.send('DELETE', `/api/readings/${reading.id}`);
    await openApp(page, '/settings/trash');
    await page.getByRole('button', { name: `Delete forever: “${question}”` }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete this reading forever?' });
    for (const kept of [/write-ahead log/i, /replica/i, /backup/i])
      await expect(dialog).toContainText(kept);
  },
);
