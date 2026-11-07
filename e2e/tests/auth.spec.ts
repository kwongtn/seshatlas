import { Diary, expect, NAME, openApp, PASSPHRASE, SETUP_CODE, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { answerFirstRun } from '../harness/ui.js';

test.describe('first run, login and logout', () => {
  test('a fresh install asks for setup with the server setup code, then opens the diary', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Welcome to Seshatlas' })).toBeVisible();
    await expect(page.getByText('it does not draw cards or predict outcomes')).toBeVisible();

    await page.getByLabel('Your name').fill(NAME);
    await page.getByLabel('Passphrase', { exact: true }).fill(PASSPHRASE);
    await page.getByLabel('Type it again').fill(PASSPHRASE);
    await page.getByLabel('Setup code').fill('wrong-code-0000000');
    await page.getByRole('button', { name: 'Create my diary' }).click();
    await expect(page.getByText('That setup code was not accepted')).toBeVisible();
    await expect(page.getByLabel('Your name'), 'other inputs are kept').toHaveValue(NAME);

    await page.getByLabel('Setup code').fill(` ${SETUP_CODE} `);
    await page.getByRole('button', { name: 'Create my diary' }).click();
    await answerFirstRun(page);
    // The greeting follows the clock ("Good morning, ..."); the name is what matters.
    await expect(page.getByRole('heading', { level: 1 })).toContainText(NAME);
    await expect(page.getByText('Your diary is empty')).toBeVisible();
  });

  test('setup refuses a short passphrase and a mismatched confirmation before sending', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByLabel('Your name').fill(NAME);
    await page.getByLabel('Passphrase', { exact: true }).fill('short one');
    await page.getByLabel('Type it again').fill('short two');
    await page.getByRole('button', { name: 'Create my diary' }).click();
    await expect(page.getByText('Use at least 12 characters (9 so far).')).toBeVisible();
    await expect(page.getByText('The two passphrases differ.')).toBeVisible();
    await expect(page.getByLabel('Passphrase', { exact: true })).toBeFocused();
  });

  test('the session survives a reload, logout ends it, and login reopens the diary', async ({
    page,
    diary,
  }) => {
    await openApp(page);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(NAME);

    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect((await diary.session()).state).toBe('logged_out');

    await page.getByLabel('Passphrase').fill(PASSPHRASE);
    await page.getByRole('button', { name: 'Open diary' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(NAME);
  });

  test('a wrong passphrase is refused with a generic message and the field stays usable', async ({
    page,
    diary,
  }) => {
    await diary.raw('POST', '/api/logout');
    await page.goto('/');
    await page.getByLabel('Passphrase').fill('not my passphrase at all');
    await page.getByRole('button', { name: 'Open diary' }).click();
    await expect(page.getByText('That passphrase did not work.')).toBeVisible();
    await expect(page.getByLabel('Passphrase')).toBeEditable();
  });

  test('a deep link survives login: the requested reading opens after the passphrase', async ({
    page,
    diary,
    server,
  }) => {
    const { reading } = await diary.createReading(readingBody({ question: 'Deep link question' }));
    await diary.raw('POST', '/api/logout');
    const other = new Diary(page.context().request, server.url);
    expect((await other.session()).state).toBe('logged_out');
    await page.goto(`/readings/${reading.id}`);
    await page.getByLabel('Passphrase').fill(PASSPHRASE);
    await page.getByRole('button', { name: 'Open diary' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Deep link question');
  });
});
