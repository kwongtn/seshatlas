// Entity transfer (ET, ADR-0117), the web half: export an entry with one connected entry brought along and one replaced by a
// placeholder, import the file into the same account and read the check (the ids that exist merge, the stand-in is created),
// switch one decision, import, and meet the refusal for a zip that is not a transfer file.
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { axeScan } from '../harness/m86.js';
import { animationsDone } from '../harness/ui.js';

test('export for another instance, check the import, change one decision, import; a non-transfer zip is refused', async ({
  page,
  diary,
}) => {
  const make = (name: string, type: string, extra: Record<string, unknown> = {}) =>
    diary.send<{ id: string; pseudonym: string }>('POST', '/api/entities', {
      type,
      name,
      ...extra,
    });
  const alex = await make('Alex Tan', 'person', { summary: 'Works at the harbour.' });
  const mei = await make('Mei Lin', 'person');
  const tower = await make('Lighthouse Keepers Guild', 'organization');
  await diary.send('PUT', `/api/entities/${alex.id}/links`, {
    links: [
      { entity_id: mei.id, relation: 'colleague' },
      { entity_id: tower.id, relation: 'member of' },
    ],
  });
  await diary.createReading(
    readingBody({
      question: 'Should I move to the harbour office?',
      querent: { type: 'entity', id: alex.id },
    }),
  );

  // ---- Export: Mei comes along, the guild becomes a stand-in with a name of the person's own ----
  await openApp(page, `/entities/${alex.id}`);
  await page.getByRole('button', { name: 'Export for another instance' }).click();
  const exporting = page.getByRole('dialog', { name: 'Export for another instance' });
  await expect(exporting.getByText('Mei Lin', { exact: true })).toBeVisible();
  await expect(exporting.getByRole('textbox', { name: /^Placeholder name for/ })).toHaveCount(2);
  await exporting
    .getByRole('group', { name: 'What goes in the file for Mei Lin' })
    .getByLabel('Bring along')
    .check();
  const guild = exporting.getByRole('textbox', {
    name: 'Placeholder name for Lighthouse Keepers Guild',
  });
  await expect(guild).toHaveValue(tower.pseudonym);
  await guild.fill('The tower');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exporting.getByRole('button', { name: 'Make the file' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^seshatlas-transfer-[0-9a-z]+\.zip$/);
  await expect(exporting.getByRole('heading', { name: 'The file was made' })).toBeVisible();
  const zipPath = await download.path();
  const zipBytes = await readFile(zipPath);
  const files = unzipSync(new Uint8Array(zipBytes));
  const names = Object.keys(files);
  expect(names).toContain('transfer.yaml');
  expect(names.filter((n) => n.startsWith('entities/'))).toHaveLength(3);
  expect(names.filter((n) => n.startsWith('readings/'))).toHaveLength(1);
  const text = Object.values(files)
    .map((b) => Buffer.from(b).toString('utf8'))
    .join('\n');
  expect(text).toContain('Mei Lin');
  expect(text).toContain('The tower');
  expect(text, 'the placeholder does not carry the real name').not.toContain(
    'Lighthouse Keepers Guild',
  );
  await exporting.getByRole('button', { name: 'Close', exact: true }).click();

  // ---- Import into the same account: the check writes nothing ----
  await openApp(page, '/entities');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  const importing = page.getByRole('dialog', { name: 'Import an entry' });
  await importing
    .getByLabel('Transfer file (.zip)')
    .setInputFiles({ name: 'entry.zip', mimeType: 'application/zip', buffer: zipBytes });
  await expect(importing.getByText(/^3 entries in the file\./)).toBeVisible();
  const cardOf = (name: string) =>
    importing.locator('article', { has: page.getByRole('heading', { level: 4, name }) });
  // the ids that exist here are merged into themselves, whole and unchanged
  for (const name of ['Alex Tan', 'Mei Lin'])
    await expect(
      cardOf(name).getByRole('combobox', { name: `What to do with ${name}` }),
    ).toHaveValue('merge');
  await expect(cardOf('Alex Tan')).toContainText('already in your journal');
  // the stand-in is new here
  const stub = cardOf('The tower');
  await expect(stub.getByRole('combobox', { name: 'What to do with The tower' })).toHaveValue(
    'create',
  );
  await expect(stub).toContainText('stand-in that the exporting side named');
  await expect(importing).toContainText('1 reading is already here and is not imported again.');
  await expect(importing.getByRole('button', { name: 'Import', exact: true })).toBeEnabled();
  await animationsDone(page);
  expect((await axeScan(page)).lines, 'axe on the open check').toEqual([]);
  expect((await diary.get<{ items: unknown[] }>('/api/entities')).items).toHaveLength(3);

  // ---- Switch one decision: Alex becomes a new entry with a new id ----
  await cardOf('Alex Tan')
    .getByRole('combobox', { name: 'What to do with Alex Tan' })
    .selectOption('create_new_id');
  await expect(importing.getByRole('button', { name: 'Import', exact: true })).toBeDisabled();
  await expect(importing).toContainText('You changed a choice.');
  await importing.getByRole('button', { name: 'Check again' }).click();
  await expect(importing.getByText('You changed a choice.')).toHaveCount(0);
  await expect(
    cardOf('Alex Tan').getByRole('combobox', { name: 'What to do with Alex Tan' }),
  ).toHaveValue('create_new_id');
  await importing.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(importing.getByRole('heading', { name: 'Import finished' })).toBeVisible();
  await expect(importing).toContainText('2 entries created');
  await expect(importing).toContainText('1 entry merged into one of yours');
  const open = importing.getByRole('link', { name: 'Open the imported entry' });
  const href = await open.getAttribute('href');
  expect(href).not.toBe(`/entities/${alex.id}`);
  const after = await diary.get<{ items: { id: string; name: string }[] }>('/api/entities');
  expect(after.items.map((e) => e.name).sort()).toEqual([
    'Alex Tan',
    'Alex Tan',
    'Lighthouse Keepers Guild',
    'Mei Lin',
    'The tower',
  ]);
  await open.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Alex Tan' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(href);

  // ---- The ordinary download for subject access is not a transfer file ----
  const old = await diary.request.get(`/api/entities/${alex.id}/export`);
  expect(old.ok()).toBe(true);
  await openApp(page, '/entities');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  const again = page.getByRole('dialog', { name: 'Import an entry' });
  await again.getByLabel('Transfer file (.zip)').setInputFiles({
    name: 'subject-access.zip',
    mimeType: 'application/zip',
    buffer: await old.body(),
  });
  await expect(again.getByRole('alert')).toContainText('not made by “Export for another instance”');
  await expect(again.getByRole('heading', { name: 'Entries in the file' })).toHaveCount(0);
  expect((await diary.get<{ items: unknown[] }>('/api/entities')).items).toHaveLength(5);
});
