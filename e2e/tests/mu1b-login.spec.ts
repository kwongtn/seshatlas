// MU.1b: the login screen once two or more accounts can log in (`username_required`). The server of this suite has one account, so the
// session answer is stubbed; the point is the layout at phone width, axe, and what the form puts on the wire.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, PASSPHRASE, test } from '../fixtures.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function stubTwoAccounts(page: Page) {
  const logins: unknown[] = [];
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: {
        state: 'logged_out',
        csrf_token: 'stub-csrf-token-0123456789',
        username_required: true,
      },
    }),
  );
  await page.route('**/api/login', async (route) => {
    logins.push(route.request().postDataJSON());
    await route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      body: JSON.stringify({ type: 'about:blank', title: 'x', status: 401, code: 'AUTH_FAILED' }),
    });
  });
  return logins;
}

for (const [locale, username, passphrase, failed] of [
  ['en', 'Username', 'Passphrase', 'That username or passphrase did not work.'],
  ['zh-CN', '用户名', '口令', '用户名或口令不正确。'],
] as const) {
  test.describe(locale, () => {
    test.use({ locale });

    test(`login asks for a username at 390 px, passes axe and says one thing when it fails (${locale})`, async ({
      page,
    }) => {
      const logins = await stubTwoAccounts(page);
      await page.goto('/');
      const name = page.getByLabel(username, { exact: true });
      await expect(name).toBeVisible();
      await expect(name).toBeFocused();
      await expect(name).toHaveAttribute('autocomplete', 'username');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      const serious = (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(serious.map((v) => v.id)).toEqual([]);

      await name.fill('  Mei.Lin ');
      await page.getByLabel(passphrase, { exact: true }).fill(PASSPHRASE);
      await page.locator('form button[type="submit"]').click();
      await expect(page.getByText(failed)).toBeVisible();
      expect(logins).toEqual([{ username: 'mei.lin', passphrase: PASSPHRASE }]);
    });
  });
}
