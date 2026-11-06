// How a person appears in exports (ADR-0024, owner decision 9; the card is ADR-0062): a person who is not a client is shown by name, as a
// pseudonym or removed in what leaves. The Settings default starts the form, the entry's own choice
// lives on its page, and the export dialog says that the entry's choice raised the profile.
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';

test('settings default → new person starts there → page choice → export reason', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);

  // 1. The default for new people, in Settings.
  await openApp(page, '/settings');
  const section = page.getByRole('region', { name: 'New people in exports' });
  await section
    .getByRole('combobox', { name: 'A new entry appears in exports as' })
    .selectOption('pseudonymize');
  await section.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();
  expect(
    (await diary.get<{ default_entity_redaction: string }>('/api/settings'))
      .default_entity_redaction,
  ).toBe('pseudonymize');

  // 2. The new-person form starts from it; saving records it as the person's choice.
  await openApp(page, '/entities/new');
  await expect(page.getByRole('radio', { name: 'Use a pseudonym' })).toBeChecked();
  await page.getByLabel('Name', { exact: true }).fill('Pia Quill');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/entities\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').at(-1) as string;
  // The exports and consent card (ADR-0062) says how she appears now; Change opens the choice inside it.
  const card = page.locator('#consent');
  await expect(card).toContainText('In exports: Pseudonyms for people');

  const { reading } = await diary.createReading(
    readingBody({ question: 'Does @Pia Quill know the plan?' }),
  );
  const preview = () =>
    diary.send<{ redaction_profile: string; markdown: string }>(
      'POST',
      `/api/readings/${reading.id}/bundle-preview`,
      {},
    );
  const seen = await preview();
  expect(seen.redaction_profile).toBe('pseudonymize');
  expect(seen.markdown).not.toContain('Pia Quill');

  // 3. The export dialog names the entry's choice as the reason.
  await openApp(page, `/readings/${reading.id}/export`);
  await expect(page.getByText('Redaction used: Pseudonyms for people')).toBeVisible();
  await expect(page.getByText(/Raised because of what you recorded for Pia Quill/)).toBeVisible();

  // 4. Back on her page, "Remove" is a choice of its own; real name again is another.
  await openApp(page, `/entities/${id}`);
  await card.getByRole('button', { name: 'Change' }).click();
  await expect(card.getByRole('radio', { name: 'Use a pseudonym' })).toBeChecked();
  await card.locator('label', { hasText: 'Remove' }).click();
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved how Pia Quill appears in exports.').last()).toBeVisible();
  expect((await preview()).redaction_profile).toBe('strip');
  await expect(card).toContainText('In exports: Remove people');
  await card.getByRole('button', { name: 'Change' }).click();
  await card.locator('label', { hasText: 'Show the real name' }).click();
  await card.getByRole('button', { name: 'Save' }).click();
  // The first save's toast can still be showing; the newest one is the last.
  await expect(page.getByText('Saved how Pia Quill appears in exports.').last()).toBeVisible();
  const shown = await preview();
  expect(shown.redaction_profile).toBe('none');
  expect(shown.markdown).toContain('Pia Quill');
});
