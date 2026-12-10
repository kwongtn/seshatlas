// What is specific to PostgreSQL (M11.5): the server runs on a database of its own and writes no SQLite file, a restart on the same
// data directory opens the same diary, the admin Settings page has a Storage block that names PostgreSQL and holds no login, and the
// purge confirmation says what the database does not erase (its words are `settings.purge.pg.*` in apps/web/src/lib/i18n/en/settings.ts).
// Runs only with E2E_PG=1 (README "On PostgreSQL"); the other specs of the PostgreSQL list are the ordinary ones, run by the same
// harness against PostgreSQL.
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

test('the admin Settings page shows a Storage block that names PostgreSQL and holds no login', async ({
  page,
  diary,
  server,
}) => {
  const name = databaseName(server.dataDir);
  await openApp(page, '/settings');
  const storage = page.getByRole('region', { name: 'Storage', exact: true });
  await expect(storage).toContainText('PostgreSQL');
  await expect(storage).toContainText(name);
  await expect(storage).toContainText('Reachable');
  // The server took the one-server lock at boot (ADR-0143); the block says so in words.
  await expect(storage).toContainText('Held: a second server cannot start on this database');
  const info = await diary.get<Record<string, unknown>>('/api/settings/storage');
  expect(info).toMatchObject({
    backend: 'postgres',
    database: name,
    reachable: true,
    server_lock_held: true,
  });
  expect(JSON.stringify(info), 'no user, password or connection string').not.toMatch(
    /password|postgres(ql)?:\/\//i,
  );
});

test('the purge confirmation says what PostgreSQL does not erase', async ({ page, diary }) => {
  const question = 'Purge me on PostgreSQL';
  const { reading } = await diary.createReading(horseshoeBody({ question }));
  await diary.send('DELETE', `/api/readings/${reading.id}`);
  await openApp(page, '/settings/trash');
  await page.getByRole('button', { name: `Delete forever: “${question}”` }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete this reading forever?' });
  // The note is before the code field: it is read before the person confirms. Words: `settings.purge.pg.*`.
  const note = dialog.getByRole('region', { name: 'This diary is stored in PostgreSQL' });
  await expect(note).toContainText('the rows and their entries in the search index');
  await expect(note).toContainText('Deleting does not reach the following');
  // `toContainText` with a list matches a subset in order: these four lines must stay, a line added to the note later (the planner
  // statistics were) does not break the test, which `toHaveText` with a list would.
  await expect(note.getByRole('listitem')).toContainText([
    'The write-ahead log',
    'Replicas, log archives, base backups and dumps of the database',
    'The database server’s own log',
    'The disk itself',
  ]);
});
