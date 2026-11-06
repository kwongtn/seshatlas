// Purging an entity (ADR-0017, ADR-0024): trash first, a required choice for what replaces them where
// they are the querent, the typed short id, then gone. The querent is replaced, not blocked on.
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';

test('purge: typed confirmation and a replacement, then deleted forever', async ({
  page,
  diary,
}) => {
  const pet = await diary.send<{ id: string }>('POST', '/api/entities', {
    type: 'pet',
    name: 'Biscuit',
    relationship: 'our cat',
  });
  const { reading } = await diary.createReading(
    readingBody({
      question: 'Is @Biscuit settling in?',
      querent: { type: 'entity', id: pet.id },
    }),
  );
  const code = pet.id.slice(0, 8);

  await openApp(page, `/entities/${pet.id}`);
  await page.getByRole('button', { name: 'Move to trash' }).click();
  await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete forever' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete forever' });
  const confirm = dialog.getByRole('button', { name: 'Delete forever' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel('Short id').fill(code);
  // Biscuit is the querent of a reading: the person says what replaces them. No default.
  await expect(dialog).toContainText('1 reading has them as the querent.');
  await expect(confirm).toBeDisabled();
  await dialog.locator('label', { hasText: 'The word “anonymous”' }).click();
  await confirm.click();

  await expect(dialog).toContainText('Deleted Biscuit forever.');
  await expect(dialog).toContainText('your readings now show anonymous');
  const r = await diary.raw('GET', `/api/entities/${pet.id}`);
  expect(r.status()).toBe(404);
  // Neither scrub option was ticked beyond the default mentions: the question is rewritten only
  // where it holds an @mention, and the unlinked reading stays.
  const { reading: after } = await diary.get<{
    reading: { question: string; querent: { type: string; label: string } };
  }>(`/api/readings/${reading.id}`);
  expect(after.querent).toEqual({ type: 'anonymous', label: 'anonymous' });
  expect(after.question).toBe('Is @anonymous settling in?');
});
