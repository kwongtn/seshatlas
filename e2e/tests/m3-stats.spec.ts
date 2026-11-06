// Statistics (SPEC §8.5, §5.14): descriptive counts over seeded readings; recurring cards are labelled a
// heuristic with their numbers; ratings are "your own judgement"; every chart has a table.
import { expect, openApp, test } from '../fixtures.js';
import { seedStatsReadings } from '../harness/m3.js';

test('the dashboard counts seeded readings and labels the recurring-card heuristic', async ({
  page,
  diary,
}) => {
  await seedStatsReadings(diary);
  await openApp(page, '/stats');
  await expect(page.getByRole('heading', { level: 1, name: 'Statistics' })).toBeVisible();

  const recurring = page.getByRole('region', {
    name: 'Recurring cards (a heuristic)',
    exact: true,
  });
  await expect(recurring).toBeVisible();
  await expect(recurring).toContainText(
    'at least 2 times, at least twice the expected count, and a two-sided binomial p below 0.05',
  );
  await expect(recurring).toContainText('about 1 in 20 cards can pass by chance');
  await expect(recurring).toContainText(/n = 6/);
  const table = recurring.getByRole('table').first();
  await expect(table).toContainText(/The Star|星星/);
  await expect(table.getByRole('columnheader', { name: 'p-value' })).toBeVisible();

  await expect(page.getByText(/Ratings and outcomes are your own judgement/)).toBeVisible();
  // Other charts keep their table one step away.
  const freq = page.getByRole('region', { name: 'Card frequency', exact: true });
  await freq.getByText('Show as table').first().click();
  await expect(freq.getByRole('table').first()).toContainText(/The Star|星星/);

  // A filter from the URL shows as a removable chip and narrows the counts.
  await openApp(page, '/stats?tags=work');
  await expect(page.getByRole('button', { name: /Remove .*work/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Overview', exact: true })).toContainText('3');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('the dashboard fits without sideways scrolling', async ({ page, diary }) => {
    await seedStatsReadings(diary);
    await openApp(page, '/stats');
    await expect(
      page.getByRole('region', { name: 'Recurring cards (a heuristic)', exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'no sideways scrolling',
    ).toBe(true);
  });
});
