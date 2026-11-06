// The owner prefers not to lose an entry in progress: a draft survives the session ending while the
// person types, and comes back after they log in again. An explicit logout still removes it (shared
// devices). Ctrl/Cmd+Enter saves from inside a text field (E2E-012).
import { expect, openApp, PASSPHRASE, type ReadingDetail, test } from '../fixtures.js';
import { savedReadingId } from '../harness/ui.js';

test.beforeEach(async ({ diary }) => {
  await diary.updateSettings({ default_spread_id: 'single-card' });
});

test('a draft survives the session expiring mid-entry and returns after login', async ({
  page,
  diary,
}) => {
  await openApp(page, '/readings/new');
  await expect(page.getByRole('combobox', { name: /^Card for/ })).toBeFocused();
  await page.keyboard.type('star');
  await page.keyboard.press('Enter');
  const question = page.getByRole('textbox', { name: 'The question you asked' });
  await question.click();
  await question.pressSequentially('Will the lease be renewed?');

  // The session ends elsewhere (expiry, a logout on another tab); the next request finds out.
  await diary.send('POST', '/api/logout');
  // Keyboard, not locator.press: another request may already have shown the login screen, and then
  // there is no field left to press in; the draft must come back either way.
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

  await page.getByLabel('Passphrase').fill(PASSPHRASE);
  await page.getByRole('button', { name: 'Open diary' }).click();
  await expect(page.getByText('Your unsaved entry is back.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'The question you asked' })).toHaveValue(
    'Will the lease be renewed?',
  );

  // Saving with the keyboard shortcut, straight from the text field.
  await page.getByRole('textbox', { name: 'The question you asked' }).press('ControlOrMeta+Enter');
  await expect(page.getByText('Reading saved.', { exact: true })).toBeVisible();
  const id = await savedReadingId(page);
  const { reading, placements } = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(reading.question).toBe('Will the lease be renewed?');
  expect(placements.map((p) => p.card_ref)).toEqual(['rws-1909/major-17']);
});

test('an explicit logout removes the draft from this device', async ({ page }) => {
  await openApp(page, '/readings/new');
  await page.keyboard.type('star');
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'The question you asked' }).fill('Private question');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('draft:'))),
  ).toEqual([]);
  await page.getByLabel('Passphrase').fill(PASSPHRASE);
  await page.getByRole('button', { name: 'Open diary' }).click();
  await expect(page.getByRole('combobox', { name: /^Card for/ })).toBeVisible();
  await expect(page.getByText('Your unsaved entry is back.')).toHaveCount(0);
});

test('the help sheet lists the save shortcut', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(help.getByText('Save the reading (also while typing)')).toBeVisible();
});
