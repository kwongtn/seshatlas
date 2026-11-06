// Traditional Chinese (zh-TW) as an interface language (ADR-0044): chosen in Settings, it survives a reload;
// Simplified-only pack text is shown converted, the classical I Ching text is shown as the pack has it, and
// the screens pass axe.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { ichingBody } from '../harness/m5.js';

async function serious(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help} -> ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    );
}

test('switching to 繁體中文 in Settings: a Traditional UI after a reload, converted pack names, classical text as is', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const { reading } = await diary.createReading(ichingBody([7, 8, 9, 6, 7, 8]));

  await openApp(page, '/settings');
  await page
    .getByRole('region', { name: 'Profile' })
    .getByRole('radio', { name: '繁體中文' })
    .check();
  // The interface changes as soon as the Traditional catalogs have arrived.
  const profile = page.getByRole('region', { name: '個人資料' });
  await profile.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByText('設定已儲存', { exact: true })).toBeVisible();
  expect((await diary.get<{ ui_locale: string }>('/api/settings')).ui_locale).toBe('zh-TW');

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: '設定' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
  await expect(page.getByRole('main')).not.toContainText('设置'); // no Simplified spelling of the title

  // A deck whose name exists only in Simplified Chinese (韦特塔罗) reads in Traditional characters.
  await openApp(page, '/library');
  await expect(page.getByRole('link', { name: /^韋特塔羅/ }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /^韦特/ })).toHaveCount(0);

  // The I Ching: classical text exactly as the pack has it; the Simplified hexagram name 既济 reads 既濟.
  await openApp(page, `/readings/${reading.id}`);
  const classical = page.locator('[lang="zh-Hant"]');
  await expect(classical.first()).toHaveText('既濟：亨小。利貞。初吉終亂。');
  await expect(classical.nth(1)).toHaveText('九三：高宗伐鬼方，三年克之，小人勿用。');
  await expect(page.getByRole('main')).toContainText('既濟');
  await expect(page.getByRole('main')).not.toContainText('既济');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`a few screens pass axe in 繁體中文 (${scheme})`, async ({ page, diary }) => {
    test.setTimeout(90_000);
    const { reading } = await diary.createReading(ichingBody([7, 8, 9, 6, 7, 8]));
    await diary.updateSettings({ ui_locale: 'zh-TW' });
    await page.emulateMedia({ colorScheme: scheme });
    await openApp(page);
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
    for (const path of ['/', '/readings/new', `/readings/${reading.id}`, '/library', '/settings']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('.sk')).toHaveCount(0);
      expect.soft(await serious(page), path).toEqual([]);
    }
  });
}
