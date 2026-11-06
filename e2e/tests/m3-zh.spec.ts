// zh-CN smoke over the M3 screens: Chinese UI with the terms of art as written (农历, 闰月, 干支, 节气).
import { expect, openApp, test } from '../fixtures.js';
import { readingFor, seedPeople, seedStatsReadings } from '../harness/m3.js';

test('people, a reading’s calendar and sky, the wizard preview and statistics in Chinese', async ({
  page,
  diary,
}) => {
  const { alex, clara } = await seedPeople(diary);
  const { reading } = await diary.createReading(readingFor(alex, clara));
  await seedStatsReadings(diary);
  await diary.updateSettings({ ui_locale: 'zh-CN' });

  await openApp(page, '/entities');
  await expect(page.getByRole('heading', { level: 1, name: '人物与事物' })).toBeVisible();
  await page.getByRole('link', { name: 'Alex Tan' }).click();
  const main = page.getByRole('main');
  await expect(main).toContainText('农历');
  await expect(main).toContainText('二月初二');
  await expect(page.getByRole('region', { name: '同意', exact: true })).toContainText('无需同意');

  await openApp(page, `/readings/${reading.id}`);
  const sky = page.getByRole('region', { name: '历法与天象' });
  await expect(sky).toContainText('干支');
  await expect(sky).toContainText('节气');
  await expect(sky).toContainText('这是计算，不是解读。');

  await openApp(page, `/readings/${reading.id}/export`);
  await expect(page.getByRole('alert').filter({ hasText: '没有导出任何内容' })).toContainText(
    'Clara Client',
  );

  await openApp(page, '/readings/new');
  await expect(page.getByText(/^农历/).first()).toBeVisible();

  await openApp(page, '/stats');
  await expect(page.getByRole('heading', { level: 1, name: '统计' })).toBeVisible();
  await expect(page.getByRole('region', { name: '反复出现的牌（经验法则）' })).toBeVisible();
});
