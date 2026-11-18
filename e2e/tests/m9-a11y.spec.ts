// M9 accessibility (docs/handoffs/m9-contracts.md section 11, item 5): axe (WCAG 2.2 AA, every impact, no rule switched off) in English and
// 简体中文, light and dark, and no sideways scroll, on every screen M9 added or changed: Settings > Professional, the consent texts (empty,
// with versions, with the save dialog), the clients list (no clients, with and without a due retention row), a client's page (audit and
// subject access cards, the consent form open, "text changed"), its edit form, the session step of the reading form (no client, picker
// open, filled), the session page, the report builder and the report print view. The matrix runs at 390 px; two runs also at desktop width.
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import {
  backdateEntity,
  enableProfessional,
  makeClient,
  pageProblems,
  seedSubject,
} from '../harness/m9.js';

const WORDS = {
  en: {
    kind: 'Kind of entry',
    session: 'Session',
    find: 'Find a client',
    change: 'Change',
    title: 'Title',
    text: 'Text',
    save: 'Save as version 1',
    switchOn: 'This is a client',
  },
  'zh-CN': {
    kind: '记录类型',
    session: '咨询',
    find: '查找客户',
    change: '更改',
    title: '标题',
    text: '文字',
    save: '保存为第 1 版',
    switchOn: '这是客户',
  },
} as const;

type Locale = keyof typeof WORDS;

async function walk(
  page: Page,
  scan: (label: string) => Promise<void>,
  w: (typeof WORDS)[Locale],
  ids: Awaited<ReturnType<typeof seedSubject>>,
) {
  await page.goto('/settings#professional');
  await expect(page.locator('#professional')).toBeVisible();
  await expect(page.locator('#professional section.retention')).toBeVisible();
  await scan('settings, professional, with a due retention row');

  await page.goto('/settings/consent-texts');
  await scan('consent texts, with versions');

  await page.goto('/clients');
  await expect(page.locator('section.retention')).toBeVisible();
  await scan('clients, a list with a due retention row');

  await page.goto(`/entities/${ids.clientId}`);
  await expect(page.locator('#consent')).toBeVisible();
  await scan('client page: audit, subject access, consent text changed');
  await page.locator('#consent').getByRole('button', { name: w.change, exact: true }).click();
  await expect(page.locator('#consent').getByRole('combobox').first()).toBeVisible();
  await scan('client page, the consent form open');

  await page.goto(`/entities/${ids.clientId}/edit`);
  await expect(page.getByRole('switch', { name: w.switchOn })).toBeChecked();
  await scan('client edit form with the client details');

  await page.goto('/readings/new');
  await page.getByRole('group', { name: w.kind }).getByRole('radio', { name: w.session }).check();
  const picker = page.getByRole('combobox', { name: w.find });
  await picker.fill('Sam');
  const option = page.getByRole('option', { name: /Sam Subject/ });
  await expect(option).toBeVisible();
  await scan('session form, client picker open');
  await option.click();
  await expect(option).toHaveCount(0);
  await scan('session form, a client chosen');

  await page.goto(`/readings/${ids.sessionId}`);
  await scan('session page');
  await page.goto(`/readings/${ids.sessionId}/report`);
  await scan('report builder');
  await page.goto(`/readings/${ids.sessionId}/report/${ids.reportId}`);
  await expect(page.getByRole('heading', { level: 1, name: /Sam Subject/ })).toBeVisible();
  await scan('report print view');
}

/** Everything before the first client exists: the empty states and the "no client yet" message. */
async function empty(
  page: Page,
  scan: (label: string) => Promise<void>,
  w: (typeof WORDS)[Locale],
) {
  await page.goto('/settings#professional');
  await expect(page.locator('#professional')).toBeVisible();
  await scan('settings, professional');

  await page.goto('/settings/consent-texts');
  await scan('consent texts, empty');
  await page.getByLabel(w.title, { exact: true }).fill('Consent');
  await page
    .getByLabel(w.text, { exact: true })
    .fill('I agree that my reading may be copied to a model.');
  await page.getByRole('button', { name: w.save }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await scan('consent texts, the save dialog');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/clients');
  await scan('clients, none yet');

  await page.goto('/readings/new');
  await page.getByRole('group', { name: w.kind }).getByRole('radio', { name: w.session }).check();
  await expect(page.locator('a[href="/entities/new?client=1"]').first()).toBeVisible();
  await scan('session form, no client yet');
}

async function run(
  page: Page,
  diary: Parameters<typeof enableProfessional>[0],
  server: Parameters<typeof backdateEntity>[0],
  locale: Locale,
  scheme: 'light' | 'dark',
  width: number,
) {
  const w = WORDS[locale];
  await enableProfessional(diary);
  await diary.updateSettings({ ui_locale: locale });
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
  await page.emulateMedia({ colorScheme: scheme });
  await openApp(page);
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
  const found: string[] = [];
  let scans = 0;
  const scan = async (label: string) => {
    scans++;
    found.push(...(await pageProblems(page, `${label} (${locale}, ${scheme}, ${width}px)`)));
  };

  await empty(page, scan, w);

  const ids = await seedSubject(diary);
  // A second text, so the client's page says the consent text changed; a client past its policy, so the banner has a due row.
  await diary.send('POST', '/api/consent-texts', {
    title: 'Consent, second wording',
    body: 'I agree that my reading may be copied to a model, and I may withdraw at any time.',
  });
  await page.goto('/clients');
  await scan('clients, a list with nothing due');
  const due = await makeClient(diary, 'Dora Due', { client: { purge_after_months: 1 } });
  backdateEntity(server, due.id, '2026-05-01T09:00:00.000Z');
  await walk(page, scan, w, ids);
  expect(scans, 'every screen of the list was scanned').toBe(17);
  expect(found, 'every M9 screen').toEqual([]);
}

for (const locale of Object.keys(WORDS) as Locale[])
  for (const scheme of ['light', 'dark'] as const)
    test(`M9 screens pass axe at phone width (${locale}, ${scheme})`, async ({
      page,
      diary,
      server,
    }) => {
      test.setTimeout(240_000);
      await run(page, diary, server, locale, scheme, 390);
    });

for (const [locale, scheme] of [
  ['en', 'light'],
  ['zh-CN', 'dark'],
] as const)
  test(`M9 screens pass axe at desktop width (${locale}, ${scheme})`, async ({
    page,
    diary,
    server,
  }) => {
    test.setTimeout(240_000);
    await run(page, diary, server, locale, scheme, 1280);
  });
