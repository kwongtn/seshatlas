// SPEC §8.3: core-field edits create a revision with a reason; other edits change the reading in
// place; delete is soft with Undo; purge is a separate flow with typed confirmation.
import { expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';
import { openStep } from '../harness/ui.js';

test('correcting the question creates revision 2 and older interpretations say what they answered', async ({
  page,
  diary,
}) => {
  const { reading } = await diary.createReading(horseshoeBody());
  await diary.send('POST', `/api/readings/${reading.id}/interpretations`, {
    channel: 'manual',
    body_markdown: 'The Moon in hidden influences: something is not yet said.',
  });

  await openApp(page, `/readings/${reading.id}/edit`);
  await page
    .getByLabel('The question you asked')
    .fill('Project Lighthouse: open beta in December?');
  await page.getByLabel(/^Why the correction/).fill('I misremembered the question.');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Project Lighthouse: open beta in December?' }),
  ).toBeVisible();
  await expect(page.getByText('Interpreted against revision 1')).toBeVisible();
  await page.getByRole('button', { name: 'History: 2 revisions' }).click();
  await expect(page.getByText('I misremembered the question.')).toBeVisible();
  const revisions = await diary.get<{ revision: number; reason: string | null }[]>(
    `/api/readings/${reading.id}/revisions`,
  );
  expect(revisions.map((r) => [r.revision, r.reason])).toEqual(
    expect.arrayContaining([
      [1, null],
      [2, 'I misremembered the question.'],
    ]),
  );
});

test('notes and tags edit in place without a new revision', async ({ page, diary }) => {
  const { reading } = await diary.createReading(horseshoeBody());
  await openApp(page, `/readings/${reading.id}/edit`);
  await openStep(page, /^Notes, photos and time/);
  await page.getByLabel(/^Notes/).fill('Drawn after the stand-up.');
  await expect(page.getByLabel(/^Why the correction/), 'no reason is asked for').toHaveCount(0);
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(page.getByText('Drawn after the stand-up.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'History: 1 revision' })).toBeVisible();
  const after = await diary.get<ReadingDetail>(`/api/readings/${reading.id}`);
  expect(after.reading.revision).toBe(1);
  expect(after.reading.context_notes).toBe('Drawn after the stand-up.');
});

test('moving a reading to the trash can be undone from the toast', async ({ page, diary }) => {
  const { reading } = await diary.createReading(horseshoeBody());
  await openApp(page, `/readings/${reading.id}`);
  await page.getByRole('button', { name: 'Move to trash' }).click();
  await expect(page.getByText('Moved to the trash.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('Restored.', { exact: true })).toBeVisible();
  const after = await diary.get<ReadingDetail>(`/api/readings/${reading.id}`);
  expect(after.reading.deleted_at).toBeNull();
});

test('purging from the trash needs the reading code typed and removes everything', async ({
  page,
  diary,
}) => {
  const { reading } = await diary.createReading(horseshoeBody({ question: 'Purge me' }));
  await diary.send('POST', `/api/readings/${reading.id}/interpretations`, {
    channel: 'manual',
    body_markdown: 'A note to be purged.',
  });
  await diary.send('DELETE', `/api/readings/${reading.id}`);
  const code = reading.id.slice(0, 8);

  await openApp(page, '/settings/trash');
  await page.getByRole('button', { name: 'Delete forever: “Purge me”' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete this reading forever?' });
  await expect(dialog.getByText(code)).toBeVisible();
  await expect(dialog.getByLabel('Reading code'), 'the code field has focus').toBeFocused();
  await dialog.getByLabel('Reading code').fill('00000000');
  await expect(dialog.getByRole('button', { name: 'Delete forever' })).toBeDisabled();

  await dialog.getByLabel('Reading code').fill(code);
  await dialog.getByRole('button', { name: 'Delete forever' }).click();
  await expect(dialog.getByText('“Purge me” was deleted forever. Also removed:')).toBeVisible();
  await expect(dialog.getByText('1 interpretation')).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Close' }).last(),
    'focus moves to Close',
  ).toBeFocused();
  await dialog.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByText('The trash is empty')).toBeVisible();
  expect((await diary.raw('GET', `/api/readings/${reading.id}`)).status()).toBe(404);
});
