// Every screen opens from a bookmark or a reload, and every part of the app is reachable on a phone.
import { expect, openApp, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';

test('every screen opens directly from its address (bookmark or reload)', async ({
  page,
  diary,
}) => {
  const { reading } = await diary.createReading(horseshoeBody());
  const id = reading.id;
  for (const path of [
    '/',
    '/readings/new',
    '/readings/new?kind=daily_draw',
    `/readings/${id}`,
    `/readings/${id}/edit`,
    `/readings/${id}/export`,
    `/readings/${id}/paste`,
    `/readings/${id}/write`,
    `/readings/${id}/compare`,
    '/timeline',
    '/search?q=lighthouse',
    '/loops',
    '/library',
    `/cards/${encodeURIComponent('tarot:major:18')}?deck=${encodeURIComponent('rws-1909@1.0.0')}`,
    '/settings',
    '/settings/packs',
    '/settings/trash',
    '/about',
  ]) {
    const response = await page.goto(path);
    expect.soft(response?.status(), path).toBe(200);
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
  }
});

test.describe('pack pages', () => {
  // E2E-002: the server once took the ".0" of "@1.0.0" for a file extension and answered 404.
  test('a deck page and a spread page open directly from their address', async ({
    page,
    diary,
  }) => {
    void diary;
    for (const path of [
      `/library/decks/${encodeURIComponent('rws-1909@1.0.0')}`,
      `/library/spreads/${encodeURIComponent('horseshoe-7@1.0.0')}`,
    ]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('Settings leads to the library and About, and logs out', async ({ page, diary }) => {
    void diary;
    await openApp(page);
    await expect(
      page.getByRole('button', { name: 'Log out' }),
      'the sidebar is hidden',
    ).toBeHidden();
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Settings' })
      .tap();
    const more = page.getByRole('region', { name: 'More' });
    await expect(more.getByRole('link', { name: 'Decks & spreads' })).toBeVisible();
    await more.getByRole('link', { name: 'About' }).tap();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/does not draw cards/)).toBeVisible();
    await page.goBack();
    await page.getByRole('region', { name: 'More' }).getByRole('button', { name: 'Log out' }).tap();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  });
});
