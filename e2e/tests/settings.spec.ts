// Settings save from the UI: the whole editable document goes back to the server, so a read-only
// field the server added (ics_feed_url, providers, ...) must never be sent along.
import { expect, openApp, test } from '../fixtures.js';

test('changing the name and the app language in Settings saves and sticks after a reload', async ({
  page,
  diary,
}) => {
  await openApp(page, '/settings');
  const profile = page.getByRole('region', { name: 'Profile' });
  await profile.getByLabel('Your name').fill('Ada Lovelace');
  await profile.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('region', { name: 'Profile' }).getByLabel('Your name')).toHaveValue(
    'Ada Lovelace',
  );
  expect((await diary.get<{ name: string }>('/api/settings')).name).toBe('Ada Lovelace');

  // The app speaks Chinese as soon as the language is picked; saving keeps it.
  await page
    .getByRole('region', { name: 'Profile' })
    .getByRole('radio', { name: '简体中文' })
    .check();
  const profileZh = page.getByRole('region', { name: '个人资料' });
  await profileZh.getByRole('button', { name: '保存' }).click();
  await expect(page.getByText('设置已保存', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: '设置' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
});

test('turning on the calendar feed shows a private address, and turning it off removes it', async ({
  page,
  diary,
}) => {
  void diary;
  await openApp(page, '/settings');
  const feed = page.getByRole('region', { name: 'Calendar feed' });
  await feed.getByRole('button', { name: 'Turn on the feed' }).click();
  const address = feed.getByRole('textbox');
  await expect(address).toHaveValue(/\/api\/feeds\/checkins\.ics\?token=/);
  const url = await address.inputValue();
  const ics = await page.context().request.get(url);
  expect(ics.status()).toBe(200);
  expect(await ics.text()).toContain('BEGIN:VCALENDAR');

  await feed.getByRole('button', { name: 'Turn off' }).click();
  await expect(feed.getByRole('button', { name: 'Turn on the feed' })).toBeVisible();
  expect((await page.context().request.get(url)).ok(), 'the old address stops working').toBe(false);
});

test('the Settings index marks the section on screen, the clicked one, and the last one at the bottom', async ({
  page,
  diary,
}) => {
  void diary;
  await openApp(page, '/settings');
  const index = page.getByRole('navigation', { name: 'Settings sections' });
  const current = index.locator('a[aria-current="true"]');
  await expect(current).toHaveText('Profile');
  await index.getByRole('link', { name: 'Packs', exact: true }).click(); // exact: "Pictures from imported packs" is a section too
  await expect(current).toHaveText('Packs');
  // The chart sections mount after the page loads; the index follows them too (and they must be in place before the page is scrolled).
  await expect(page.locator('#chart-appearance')).toBeAttached();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(current).toHaveText('More');
  // The page scrolls past its end: the last section's top reaches the top of the window, with empty space below it.
  const more = await page.locator('#more').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, viewport: innerHeight };
  });
  expect(more.top, 'the last section reaches the top of the window').toBeLessThan(96);
  expect(more.bottom, 'empty space below the last section').toBeLessThan(more.viewport / 2);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(current).toHaveText('Profile');
  await page.evaluate(() => document.getElementById('chart-appearance')?.scrollIntoView());
  await expect(current).toHaveText('Appearance');
});

test('the Settings index opens the groups of the section on screen and marks the group being read (ADR-0137)', async ({
  page,
  diary,
}) => {
  void diary;
  await openApp(page, '/settings');
  const index = page.getByRole('navigation', { name: 'Settings sections' });
  const current = index.locator('a[aria-current="true"]'); // one at a time: the group being read, else its section
  const groups = index.locator('ul ul a');
  const scrollTo = (id: string) =>
    page.evaluate((i) => document.getElementById(i)?.scrollIntoView(), id);
  await expect(page.locator('#chart-appearance')).toBeAttached(); // the chart sections mount after the page loads

  // Closed until reached: at the top the section in view (Profile) has no groups.
  await expect(current).toHaveText('Profile');
  await expect(groups).toHaveCount(0);

  // A section opens when it reaches the top; none of its groups has, so the section is still the current link.
  await scrollTo('defaults');
  await expect(current).toHaveText('Defaults');
  await expect(groups).toHaveText(['Redaction when text leaves Seshatlas', 'Context bundles']);

  // The next section opens and the one above closes again.
  await scrollTo('charts');
  await expect(current).toHaveText('Charts');
  await expect(groups).toHaveCount(13);
  await expect(groups.first()).toHaveText('Language');

  // A group at the top becomes the current link instead of its section, and the index keeps it in the window.
  await scrollTo('charts-vedic');
  await expect(current).toHaveText('Vedic');
  await expect(index.getByRole('link', { name: 'Charts', exact: true })).not.toHaveAttribute(
    'aria-current',
    'true',
  );
  const box = await current.boundingBox();
  expect(
    box && box.y >= 0 && box.y + box.height <= 900,
    'the current link is inside the window',
  ).toBe(true);

  // A click on a group link lands the group at the line where anchors land, and marks it at once.
  await index.getByRole('link', { name: 'Hebrew date' }).click();
  await expect(current).toHaveText('Hebrew date');
  await expect
    .poll(() =>
      page.locator('#charts-hebrew').evaluate((el) => Math.round(el.getBoundingClientRect().top)),
    )
    .toBeLessThan(64);

  // The labels follow the interface language, and every group link has its target.
  await page
    .getByRole('region', { name: 'Profile' })
    .getByRole('radio', { name: '简体中文' })
    .check(); // scrolls up to Profile
  await scrollTo('charts');
  const groupsZh = page.getByRole('navigation', { name: '设置分区' }).locator('ul ul a'); // its name is translated too
  await expect(groupsZh.first()).toHaveText('语言');
  const hrefs = await groupsZh.evaluateAll((as) =>
    as.map((a) => a.getAttribute('href')?.slice(1) ?? ''),
  );
  expect(hrefs).toHaveLength(13);
  for (const id of hrefs) await expect(page.locator(`[id="${id}"]`), id).toHaveCount(1);

  // Past the last section nothing stays open.
  await scrollTo('more');
  await expect(groupsZh).toHaveCount(0);
});
