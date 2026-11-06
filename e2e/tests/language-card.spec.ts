// Owner decision 4: card names and meanings follow the interface language (English first; the
// RWS zh-CN meanings are empty on purpose, so English shows); the person can pick a card language.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';

async function serious(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help} -> ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
    );
}

test('English interface: English names; the card language picks Chinese; search finds both', async ({
  page,
  diary,
}) => {
  const { reading } = await diary.createReading(readingBody()); // The Star / 星星
  const main = page.getByRole('main');

  await openApp(page, `/readings/${reading.id}`);
  await expect(main).toContainText('The Star');
  await expect(main).not.toContainText('星星');

  // Settings: Card language, one line of explanation, same as interface by default.
  await openApp(page, '/settings');
  const select = page.getByRole('combobox', { name: 'Card language' });
  await expect(select).toHaveValue('auto');
  await expect(page.getByText(/Used where the deck has it; otherwise English/)).toBeVisible();
  await expect(select.locator('option')).toHaveText([
    'Same as interface',
    'English',
    '简体中文',
    '繁體中文',
  ]);
  await select.selectOption('zh-CN');
  await page.getByRole('button', { name: 'Save: Card language' }).click();
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible();
  expect((await diary.get<{ card_language: string }>('/api/settings')).card_language).toBe('zh-CN');

  // Chinese names, still inside an English interface; the English meaning is the fallback.
  await openApp(page, `/readings/${reading.id}`);
  await expect(main).toContainText('星星');
  await expect(main).not.toContainText('The Star');
  await expect(page.getByRole('link', { name: 'Settings' }).first()).toBeAttached(); // the interface stays English
  const card = await diary.get<{ meaning: { keywords: string[] } }>('/api/cards/tarot:major:17');
  await openApp(page, '/cards/tarot:major:17');
  await expect(page.getByRole('heading', { level: 1, name: '星星' })).toBeVisible();
  const keyword = card.meaning.keywords[0];
  expect(keyword, 'the English keywords show where Chinese has none').toBeTruthy();
  await expect(main).toContainText(keyword as string);

  // Search finds a card by its name in any installed language, whatever the card language.
  for (const q of ['The Star', '星星']) {
    await openApp(page, `/search?q=${encodeURIComponent(q)}`);
    await expect(page.getByRole('link', { name: /星星/ }).first()).toBeVisible();
  }
});

test('Chinese interface: Chinese names, English meanings; "English" cards in a Chinese interface', async ({
  page,
  diary,
}) => {
  await diary.updateSettings({ ui_locale: 'zh-CN' });
  const { reading } = await diary.createReading(readingBody());
  const main = page.getByRole('main');

  await openApp(page, `/readings/${reading.id}`);
  await expect(main).toContainText('星星');

  // The built-in Chinese meanings are empty: the English text is shown, and the page says why.
  await openApp(page, '/cards/tarot:major:17');
  await expect(page.getByRole('heading', { level: 1, name: '星星' })).toBeVisible();
  await expect(page.getByRole('note')).toContainText('内置的中文含义暂时是空的');
  const card = await diary.get<{ meaning: { keywords: string[] } }>('/api/cards/tarot:major:17');
  await expect(main).toContainText(card.meaning.keywords[0] as string);

  await diary.updateSettings({ card_language: 'en' });
  await openApp(page, `/readings/${reading.id}`);
  await expect(main).toContainText('The Star');
  await expect(main).not.toContainText('星星');
  await openApp(page, '/settings');
  await expect(page.getByRole('combobox', { name: '卡牌语言' })).toHaveValue('en');
});

for (const locale of ['en', 'zh-CN'] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the settings screen with Card language passes axe (${locale}, ${scheme})`, async ({
      page,
      diary,
    }) => {
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page, '/settings');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(
        page.getByRole('combobox', { name: locale === 'en' ? 'Card language' : '卡牌语言' }),
      ).toBeVisible();
      expect(await serious(page)).toEqual([]);
    });
  }
}
