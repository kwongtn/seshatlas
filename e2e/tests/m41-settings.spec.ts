// Settings after M4.1: the "things no app may ever do" list is decoration and a rule (never a control, never
// sent), the backup indicator in both states (decision 16), and the switch that hides names of people who are
// not part of a reading in the owner's own pseudonymized exports (decision 13, ADR-0031).
import { generateIdentity, identityToRecipient } from 'age-encryption';
import { Diary, expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { startServer } from '../harness/server.js';

test.describe('things no app may ever do', () => {
  test('is a plain list beside the real permissions: nothing to focus, nothing to click, nothing sent', async ({
    page,
    diary,
  }) => {
    await diary.send('POST', '/api/connected-apps/local-tokens', { name: 'Some Bridge' });
    const sent: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/api/') && r.method() !== 'GET')
        sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`);
    });
    await openApp(page, '/settings/permissions');
    const real = page.getByRole('list', { name: 'Permissions of Some Bridge' });
    await expect(real).toBeVisible();
    const never = page.getByRole('region', { name: 'Things no app may ever do' });
    await expect(never).toBeVisible();

    const items = never.getByRole('listitem');
    await expect(items).toHaveCount(7);
    for (const name of ['Cook your lunch', 'Mow your lawn', 'Draw or pick a card for you'])
      await expect(never.getByText(name, { exact: true })).toBeVisible();
    await expect(never.getByText('Always denied')).toHaveCount(7);
    // the one real rule is marked in words (not colour alone), with a dry aside, and announced as a real rule
    await expect(never.getByText('Not a joke. Really.')).toBeVisible();
    await expect(
      never.getByText('Everything else here is decoration. This one is load-bearing.'),
    ).toBeVisible();
    await expect(items.last()).toContainText('This one is a real rule.');
    await expect(never.getByText('This one is a real rule.')).toHaveCount(1);

    // nothing in it is a control
    await expect(
      never.locator('input, button, a, [tabindex], [role=switch], [role=checkbox]'),
    ).toHaveCount(0);
    // keyboard: tabbing through the whole page never lands inside it
    await page.locator('main').press('Home');
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      expect(await never.evaluate((el) => el.contains(document.activeElement))).toBe(false);
    }
    // clicking the painted switches does nothing at all
    for (const sw of await never.locator('.switch').all()) await sw.click({ force: true });
    await never.getByText('Cook your lunch').click();
    expect(sent).toEqual([]);
  });

  test('its always-denied chips sit at the right edge of their row, and nothing overflows on a phone', async ({
    page,
    diary,
  }) => {
    await diary.send('POST', '/api/connected-apps/local-tokens', { name: 'Some Bridge' });
    await openApp(page, '/settings/permissions');
    const never = page.getByRole('region', { name: 'Things no app may ever do' });
    await expect(never.getByText('Always denied')).toHaveCount(7);
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const gaps = await never
        .locator('li')
        .evaluateAll((rows) =>
          rows.map(
            (li) =>
              li.getBoundingClientRect().right -
              (li.querySelector('.denied')?.getBoundingClientRect().right ?? 0),
          ),
        );
      for (const gap of gaps) expect(Math.abs(gap)).toBeLessThan(1);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true);
    }
  });

  test('is in the page only: a permission the server never heard of is refused if anyone tries', async ({
    diary,
  }) => {
    const made = await diary.send<{ app: { id: string } }>(
      'POST',
      '/api/connected-apps/local-tokens',
      { name: 'Bridge' },
    );
    const r = await diary.raw('PATCH', `/api/connected-apps/${made.app.id}`, {
      scopes: ['cook:lunch'],
    });
    expect(r.status()).toBe(422);
    const overview = await diary.get<{ catalogue: { scope: string }[] }>(
      '/api/permissions/overview',
    );
    expect(JSON.stringify(overview)).not.toMatch(/lunch|lawn|cook/i);
  });
});

test.describe('the backup indicator', () => {
  test('says plainly that new backups are not encrypted, with one line on how to change that', async ({
    page,
    diary,
  }) => {
    void diary; // logged in
    await openApp(page, '/settings');
    const backups = page.getByRole('region', { name: 'Backups', exact: true });
    await expect(
      backups.getByText('New backups are not encrypted: anyone who gets the file can read it.'),
    ).toBeVisible();
    await expect(
      backups.getByText(/set SESHATLAS_BACKUP_AGE_RECIPIENT to your public age key/),
    ).toBeVisible();
    // quiet: not an alert, not a dialog, and nowhere else in the app
    await expect(backups.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goto('/');
    await expect(page.getByText(/not encrypted/)).toHaveCount(0);
  });

  test('says new backups are encrypted with your age key when a key is configured', async ({
    browser,
  }) => {
    const recipient = await identityToRecipient(await generateIdentity());
    const server = await startServer({ env: { SESHATLAS_BACKUP_AGE_RECIPIENT: recipient } });
    const context = await browser.newContext({ baseURL: server.url });
    const page = await context.newPage();
    try {
      await new Diary(context.request, server.url).setup();
      await page.goto('/settings');
      const backups = page.getByRole('region', { name: 'Backups', exact: true });
      await expect(backups.getByText('New backups are encrypted with your age key.')).toBeVisible();
      await expect(backups.getByText(/not encrypted/)).toHaveCount(0);
      await expect(backups.getByText(/SESHATLAS_BACKUP_AGE_RECIPIENT/)).toHaveCount(0);
    } finally {
      await context.close();
      await server.stop();
    }
  });
});

test('hiding names of people who are not part of the reading changes what a pseudonymized copy contains', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await diary.send('POST', '/api/entities', { type: 'person', name: 'Zelda Strangerson' });
  const { reading } = await diary.createReading(
    readingBody({ question: 'Should I call Zelda Strangerson about the move?' }),
  );
  // Copies as the owner does, and returns exactly what the app put on the clipboard (the export's own text).
  const copyExport = async () => {
    await openApp(page, `/readings/${reading.id}/export`);
    await page.getByLabel('Redaction', { exact: true }).selectOption('pseudonymize');
    const [answer] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/exports') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Copy', exact: true }).click(),
    ]);
    await expect(page.getByText('Copied. The export is recorded.')).toBeVisible();
    const { content } = (await answer.json()) as { content: string };
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(content);
    return content;
  };

  // on by default: the stranger's name is not in the copy
  await openApp(page, '/settings');
  const toggle = page.getByRole('switch', {
    name: 'Also hide names of people who are not part of this reading',
  });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(toggle).toHaveAccessibleDescription(/Connected apps always get this protection/);
  const hidden = await copyExport();
  expect(hidden).not.toContain('Zelda Strangerson');
  expect(hidden).toContain('call');

  // off: the warning says what that means, and the copy keeps the name as typed
  await openApp(page, '/settings');
  await toggle.click();
  await expect(
    page.getByText(
      /With this off, the name of someone who is not linked to the reading stays as you typed it/,
    ),
  ).toBeVisible();
  await page.getByRole('button', { name: /Save.*What redaction keeps/ }).click();
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible();
  const settings = await diary.get<{ redaction_options: { redact_unlinked_names?: boolean } }>(
    '/api/settings',
  );
  expect(settings.redaction_options.redact_unlinked_names).toBe(false);
  const shown = await copyExport();
  expect(shown).toContain('Zelda Strangerson');

  // back on: gone again
  await openApp(page, '/settings');
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.click();
  await page.getByRole('button', { name: /Save.*What redaction keeps/ }).click();
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible();
  expect(await copyExport()).not.toContain('Zelda Strangerson');
});
