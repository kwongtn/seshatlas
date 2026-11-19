// MU.6a accessibility (docs/handoffs/mu-contracts.md section 7, item 5): axe (WCAG 2.2 AA, every impact, no rule switched off) in English and
// 简体中文, light and dark, and no sideways scroll at 390 px, on every screen the multi-user work added or changed, each with a real second
// account: the login with its username field (and after a failed try), the accept-invitation screen (empty, with its field errors, and the
// "not valid" answer), the reset screen, Settings (administrator and member), Settings > People (an open invitation, the invite dialog, the
// passphrase step-up and its refusal, the generated link, the disable, remove and reset confirmations), the reset banner, Settings > Account
// with its delete dialog, and the consent screen with the account banner. Same helpers as m9-a11y.spec.ts.
import type { Page } from '@playwright/test';
import { expect, NAME, openApp, PASSPHRASE, test } from '../fixtures.js';
import { authorizeUrl, pkce, register } from '../harness/m4.js';
import { pageProblems } from '../harness/m9.js';
import {
  acceptReset,
  BEA,
  CAL,
  idOf,
  invite,
  joined,
  newProfile,
  resetLink,
  type Who,
} from '../harness/mu.js';

// Room for more than the five of the journeys: two members, one disabled, and open invitations all at once.
test.use({ oauth: true, serverEnv: { SESHATLAS_MAX_USERS: '8' } });

const DEE: Who = { username: 'dee', name: 'Dee Member', passphrase: 'willow summit pepper clover' };

const WORDS = {
  en: {
    username: 'Username',
    passphrase: 'Passphrase',
    submit: 'Open diary',
    failed: 'That username or passphrase did not work.',
    join: 'Join',
    invalid: 'This link is not valid',
    people: 'People',
    invite: 'Invite someone',
    admin: 'Administrator',
    member: 'Member',
    yourPassphrase: 'Your passphrase',
    create: 'Create the link',
    wrong: 'That is not the current passphrase.',
    linkLabel: 'Invitation link',
    done: 'Done',
    disable: 'Disable',
    remove: 'Remove',
    reset: 'Reset link',
    colon: ': ',
    notice: 'An administrator reset your passphrase',
    deleteMine: 'Delete my account',
    connect: 'Connect an app',
    accountTitle: 'Your account',
    accountGroup: 'Account',
  },
  'zh-CN': {
    username: '用户名',
    passphrase: '口令',
    submit: '打开日记',
    failed: '用户名或口令不正确。',
    join: '加入',
    invalid: '这个链接无效',
    people: '成员',
    invite: '邀请别人',
    admin: '管理员',
    member: '成员',
    yourPassphrase: '你的口令',
    create: '生成链接',
    wrong: '这不是当前的口令。',
    linkLabel: '邀请链接',
    done: '完成',
    disable: '停用',
    remove: '移除',
    reset: '重置链接',
    colon: '：',
    notice: '管理员重置了你的口令',
    deleteMine: '删除我的账户',
    connect: '连接应用',
    accountTitle: '你的账户',
    accountGroup: '账号',
  },
} as const;

type Locale = keyof typeof WORDS;
const VIEWPORT = { width: 390, height: 844 };
/** Every screen of the list above, scanned once per locale and scheme. */
const SCREENS = 21;

for (const locale of Object.keys(WORDS) as Locale[])
  for (const scheme of ['light', 'dark'] as const)
    test(`the screens of several people pass axe at phone width (${locale}, ${scheme})`, async ({
      page,
      diary,
      browser,
      server,
    }) => {
      test.setTimeout(180_000);
      const w = WORDS[locale];
      const found: string[] = [];
      let scans = 0;
      const scan = async (p: Page, label: string) => {
        scans++;
        found.push(...(await pageProblems(p, `${label} (${locale}, ${scheme}, 390px)`)));
      };
      const named = (action: string, who: Who) => `${action}${w.colon}${who.name}`;
      const look = { locale, viewport: VIEWPORT, colorScheme: scheme } as const;

      // Three more accounts (one of them disabled) and an open invitation, set up through the API.
      await diary.updateSettings({ ui_locale: locale });
      const bea = await joined(browser, server, diary, BEA, look);
      const cal = await joined(browser, server, diary, CAL, look);
      await joined(browser, server, diary, DEE, look);
      const [beaId, calId, deeId] = await Promise.all(
        [BEA, CAL, DEE].map((p) => idOf(diary, p.username)),
      );
      await diary.send('PATCH', `/api/people/${deeId}`, { status: 'disabled' });
      const open = await invite(diary);

      // ---- signed out: the login, the invitation and the reset link ----
      const anon = await newProfile(browser, server, {
        locale: locale === 'zh-CN' ? 'zh-CN' : 'en-GB',
        viewport: VIEWPORT,
        colorScheme: scheme,
      });
      await anon.page.goto('/');
      const user = anon.page.getByLabel(w.username, { exact: true });
      await expect(user).toBeVisible();
      await scan(anon.page, 'login, with the username field');
      await user.fill('nobody-here');
      await anon.page.getByLabel(w.passphrase, { exact: true }).fill(PASSPHRASE);
      await anon.page.getByRole('button', { name: w.submit }).click();
      await expect(anon.page.getByText(w.failed)).toBeVisible();
      await scan(anon.page, 'login, after a failed try');

      const accept = await anon.context.newPage();
      await accept.goto(open.link);
      await expect(accept.getByLabel(w.username, { exact: true })).toBeVisible();
      await scan(accept, 'accept an invitation');
      await accept.getByRole('button', { name: w.join }).click();
      await expect(accept.locator('[aria-invalid="true"]').first()).toBeVisible();
      await scan(accept, 'accept an invitation, with field errors');

      const stale = await anon.context.newPage();
      await stale.goto('/#invite=a-link-that-no-invitation-ever-had-0123456789');
      await stale.getByLabel(w.username, { exact: true }).fill('zed');
      await stale.locator('input[autocomplete="name"]').fill('Zed');
      for (const field of await stale.locator('input[autocomplete="new-password"]').all())
        await field.fill('quartz meadow ember lantern');
      await stale.getByRole('button', { name: w.join }).click();
      await expect(stale.getByRole('heading', { level: 1, name: w.invalid })).toBeVisible();
      await scan(stale, 'a link that is not valid');

      const reset = await anon.context.newPage();
      await reset.goto((await resetLink(diary, beaId as string)).link);
      await expect(reset.locator('input[autocomplete="new-password"]').first()).toBeVisible();
      await scan(reset, 'set a new passphrase from a reset link');

      // ---- the administrator: Settings, People and its dialogs ----
      await page.setViewportSize(VIEWPORT);
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page, '/settings');
      await expect(page.getByRole('link', { name: /People|成员/ }).first()).toBeAttached();
      await scan(page, 'settings, administrator');
      await page.goto('/settings/people');
      await expect(page.getByRole('heading', { name: BEA.name })).toBeVisible();
      await scan(page, 'people, with an open invitation');

      await page.getByRole('button', { name: w.invite }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('radio', { name: w.admin })).toBeVisible();
      await scan(page, 'invite dialog');
      await dialog.getByRole('radio', { name: w.admin }).check();
      await expect(dialog.getByLabel(w.yourPassphrase)).toBeVisible();
      await scan(page, 'invite dialog, the passphrase step-up');
      await dialog.getByLabel(w.yourPassphrase).fill('not the passphrase at all');
      await dialog.getByRole('button', { name: w.create }).click();
      await expect(dialog.getByText(w.wrong)).toBeVisible();
      await scan(page, 'invite dialog, the passphrase refused');
      await dialog.getByRole('radio', { name: w.member }).check();
      await dialog.getByRole('button', { name: w.create }).click();
      await expect(dialog.getByLabel(w.linkLabel)).toBeVisible();
      await scan(page, 'invite dialog, with the generated link');
      await dialog.getByRole('button', { name: w.done }).click();

      await page.getByRole('button', { name: named(w.disable, BEA) }).click();
      await expect(dialog).toBeVisible();
      await scan(page, 'confirm disabling');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await page.getByRole('button', { name: named(w.remove, DEE) }).click();
      await expect(dialog).toBeVisible();
      await scan(page, 'confirm removing');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await page.getByRole('button', { name: named(w.reset, BEA) }).click();
      await expect(dialog).toBeVisible();
      await expect(dialog.getByLabel(w.yourPassphrase)).toBeVisible();
      await scan(page, 'confirm a reset link, with the passphrase field');
      await dialog.getByLabel(w.yourPassphrase).fill('not the passphrase at all');
      await dialog.getByRole('button', { name: w.create }).click();
      await expect(dialog.getByText(w.wrong)).toBeVisible();
      await scan(page, 'confirm a reset link, the passphrase refused');
      await dialog.getByLabel(w.yourPassphrase).fill(PASSPHRASE);
      await dialog.getByRole('button', { name: w.create }).click();
      await expect(dialog.locator('input[readonly]')).toBeVisible();
      await scan(page, 'a reset link, shown once');

      // ---- the members: the banner after a reset, Settings and Account, and the consent screen ----
      await acceptReset(cal, (await resetLink(diary, calId as string)).link, PASSPHRASE);
      await openApp(cal.page, '/');
      await expect(cal.page.getByRole('heading', { name: w.notice })).toBeVisible();
      await scan(cal.page, 'the reset banner');

      await openApp(bea.page, '/settings');
      await expect(
        bea.page.getByRole('heading', { name: w.accountTitle, exact: true }),
      ).toBeVisible();
      await expect(bea.page.getByRole('heading', { name: w.people, exact: true })).toHaveCount(0);
      await scan(bea.page, 'settings, member (no administrator sections)');
      await bea.page.getByRole('button', { name: w.deleteMine }).click();
      await expect(bea.page.getByRole('dialog')).toBeVisible();
      await scan(bea.page, 'delete my account');
      await bea.page.keyboard.press('Escape');

      await bea.diary.send('PUT', '/api/me/mcp', { enabled: true });
      const app = await register(server.url, 'Phone connector');
      await bea.page.goto(authorizeUrl(server.url, app, pkce().challenge));
      await expect(bea.page.getByRole('heading', { level: 1, name: w.connect })).toBeVisible();
      await expect(bea.page.getByRole('group', { name: w.accountGroup })).toContainText(
        BEA.username,
      );
      await scan(bea.page, 'consent, with the account banner');

      expect(scans, 'every screen of the list was scanned').toBe(SCREENS);
      expect(found, 'every screen').toEqual([]);
      void NAME;
    });
