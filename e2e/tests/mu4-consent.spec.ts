// MU.4: the consent screen says whose it is, and "Not you? Switch account" ends the session and comes back to the SAME request after
// the next login (the request id survives). The server of this suite has ONE account, which is the case that must not change: its
// administrator sees no banner. A second account cannot be made before the invitations of MU.2, so the status that says "there are
// other accounts" is stubbed (as mu1b-login.spec.ts stubs the session); the rest is the real server.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openApp, PASSPHRASE, test } from '../fixtures.js';
import { authorizeUrl, pkce, register } from '../harness/m4.js';

// No service worker: its fetches would not pass through `page.route`, and the stubbed status must reach the page after the login too.
test.use({ oauth: true, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });

async function serious(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => v.id);
}

/** The real status of this server, as a shared instance's administrator reads it: there are other accounts. */
async function sharedInstance(page: Page) {
  await page.route('**/api/mcp/status', async (route) => {
    const res = await route.fetch();
    const json = (await res.json()) as Record<string, unknown>;
    await route.fulfill({ response: res, json: { ...json, only_account: false } });
  });
}

async function consentPath(origin: string) {
  const id = await register(origin, 'Switch connector');
  const res = await fetch(authorizeUrl(origin, id, pkce().challenge), { redirect: 'manual' });
  return res.headers.get('location') as string;
}

test('a one-person instance shows no account banner on the consent screen', async ({
  page,
  diary,
  server,
}) => {
  void diary;
  await openApp(page, await consentPath(server.url));
  await expect(page.getByRole('heading', { level: 1, name: 'Connect an app' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Account' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Not you? Switch account' })).toHaveCount(0);
});

for (const [locale, signedIn, switchLabel, heading, passphrase] of [
  ['en', /Signed in as .+/, 'Not you? Switch account', 'Connect an app', 'Passphrase'],
  ['zh-CN', /当前登录：.+/, '不是你？切换账号', '连接应用', '口令'],
] as const) {
  test(`with other accounts the consent screen shows the account, fits 390 px, passes axe and returns to the same request after a switch (${locale})`, async ({
    page,
    diary,
    server,
  }) => {
    await diary.updateSettings({ ui_locale: locale });
    await sharedInstance(page);
    const path = await consentPath(server.url);
    const request = new URL(path, server.url).searchParams.get('request') as string;

    await openApp(page, path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole('group', { name: /Account|账号/ })).toContainText(signedIn);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    expect(await serious(page)).toEqual([]);

    // Not you? The session ends; the login of the right account comes back to this very request.
    await page.getByRole('button', { name: switchLabel }).click();
    const field = page.getByLabel(passphrase, { exact: true });
    await expect(field).toBeVisible();
    expect(new URL(page.url()).searchParams.get('request')).toBe(request);
    await field.fill(PASSPHRASE);
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    expect(new URL(page.url()).searchParams.get('request')).toBe(request);
    await expect(page.getByRole('group', { name: /Account|账号/ })).toContainText(signedIn);
  });
}
