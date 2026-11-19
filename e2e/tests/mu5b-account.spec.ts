// MU.5b: Settings > Account. A one-person diary sees nothing new. Where more than one account can exist (the list of people is
// stubbed as a shared instance's: a second account cannot be made without the invitation flow), the section fits 390 px, passes axe
// in both languages and its dialog too, and the REAL server answers the one thing it must refuse: the last administrator deleting
// themself (LAST_ADMIN), calmly, with nothing erased.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openApp, PASSPHRASE, test } from '../fixtures.js';

// No service worker: its fetches would not pass through `page.route`.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });

async function serious(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => v.id);
}

/** The real list of people, as a server that takes five accounts reports it. */
async function sharedInstance(page: Page) {
  await page.route('**/api/people', async (route) => {
    const res = await route.fetch();
    const json = (await res.json()) as Record<string, unknown>;
    await route.fulfill({ response: res, json: { ...json, max_users: 5 } });
  });
}

test('a one-person diary has no Account section', async ({ page, diary }) => {
  void diary;
  await openApp(page, '/settings');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your account' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete my account' })).toHaveCount(0);
});

for (const [locale, title, open, typeLabel, passLabel, confirm, lastAdmin] of [
  [
    'en',
    'Your account',
    'Delete my account',
    /Type your username/,
    'Your passphrase',
    'Delete my account',
    'There must always be one active administrator.',
  ],
  [
    'zh-CN',
    '你的账户',
    '删除我的账户',
    /输入你的用户名/,
    '你的口令',
    '删除我的账户',
    '必须始终保留一位在用的管理员。',
  ],
] as const) {
  test(`with room for more accounts the section fits 390 px, passes axe, and the last administrator is refused (${locale})`, async ({
    page,
    diary,
  }) => {
    await diary.updateSettings({ ui_locale: locale });
    await sharedInstance(page);
    await openApp(page, '/settings');
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByRole('link', { name: /Download my data|下载我的数据/ })).toHaveAttribute(
      'href',
      '/api/me/export',
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    expect(await serious(page)).toEqual([]);

    await page.getByRole('button', { name: open }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    expect(await serious(page)).toEqual([]);
    const username = (await page.evaluate(
      async () =>
        ((await (await fetch('/api/session')).json()) as { user: { username: string } }).user
          .username,
    )) as string;
    await dialog.getByLabel(typeLabel).fill(username);
    await dialog.getByLabel(passLabel).fill(PASSPHRASE);
    // The request really goes out, and the real server answers 409 LAST_ADMIN (the static note in the dialog is not the proof).
    const answer = page.waitForResponse(
      (r) => r.request().method() === 'DELETE' && new URL(r.url()).pathname === '/api/me',
    );
    await dialog.getByRole('button', { name: confirm }).click();
    const res = await answer;
    expect(res.status()).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('LAST_ADMIN');
    await expect(dialog.getByText(lastAdmin)).toBeVisible();
    await expect(dialog).toBeVisible();
    const still = await page.evaluate(async () => (await fetch('/api/session')).status);
    expect(still).toBe(200); // still signed in: nothing was erased
  });
}
