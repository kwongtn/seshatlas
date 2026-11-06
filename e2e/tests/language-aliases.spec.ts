// Suggested aliases (owner decision 6): typing a person's name offers the first name and the initials
// as one-click chips. Nothing is added until a chip is clicked; the chosen aliases are saved with the person.
import { expect, openApp, test } from '../fixtures.js';

test('Alex Tan: chips for "Alex" and "AT", added on click, saved, and still there on edit', async ({
  page,
  diary,
}) => {
  await openApp(page, '/entities/new');
  const suggested = page.getByRole('list', { name: 'Suggested aliases' });
  await expect(suggested).toHaveCount(0);

  await page.getByLabel('Name', { exact: true }).fill('Alex Tan');
  const alex = page.getByRole('button', { name: 'Add alias Alex', exact: true });
  const initials = page.getByRole('button', { name: 'Add alias AT', exact: true });
  await expect(alex).toBeVisible();
  await expect(initials).toBeVisible();
  await expect(suggested).toContainText('Alex');
  await expect(page.getByText(/^Redaction only knows names and aliases\./).first()).toBeVisible();
  await expect(page.getByText(/“AT” are matched case-sensitively/)).toBeVisible();
  // A real tap target on a phone too.
  const box = await initials.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(36);
  // Typing the name added nothing.
  await expect(page.getByRole('button', { name: 'Remove Alex' })).toHaveCount(0);

  await alex.click();
  await expect(alex).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove Alex' })).toBeVisible();
  await initials.click();
  await expect(suggested).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove AT' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Aliases' })).toBeFocused();

  // An organisation has no first name: the chips go, and come back for a person.
  const type = page.getByRole('combobox', { name: 'Type' });
  await type.selectOption('organization');
  await expect(suggested).toHaveCount(0);
  await type.selectOption('person');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/entities\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').at(-1) as string;
  await expect(page.getByRole('heading', { level: 1, name: 'Alex Tan' })).toBeVisible();

  expect(
    (await diary.get<{ entity: { aliases: string[] } }>(`/api/entities/${id}`)).entity.aliases,
  ).toEqual(['Alex', 'AT']);

  await openApp(page, `/entities/${id}/edit`);
  await expect(page.getByRole('button', { name: 'Remove Alex' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove AT' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Suggested aliases' })).toHaveCount(0);
});

test('zh-CN: the chips and the explanation are in Chinese', async ({ page, diary }) => {
  await diary.updateSettings({ ui_locale: 'zh-CN' });
  await openApp(page, '/entities/new');
  await page.getByLabel('名字', { exact: true }).fill('Alex Tan');
  await expect(page.getByRole('list', { name: '建议的别名' })).toBeVisible();
  await expect(page.getByRole('button', { name: '添加别名 Alex', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '添加别名 AT', exact: true })).toBeVisible();
  await expect(page.getByText(/^脱敏只认得名字和别名。/)).toBeVisible();
  await expect(page.getByText(/两到三个大写字母的别名（如“AT”）在脱敏时区分大小写/)).toBeVisible();

  await page.getByRole('button', { name: '添加别名 AT', exact: true }).click();
  await expect(page.getByRole('button', { name: '移除 AT' })).toBeVisible();
  // A Chinese name has nothing to suggest.
  await page.getByLabel('名字', { exact: true }).fill('王小明');
  await expect(page.getByRole('list', { name: '建议的别名' })).toHaveCount(0);
});
