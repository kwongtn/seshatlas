// Settings save from the UI: the whole editable document goes back to the server, so a read-only
// field the server added (ics_feed_url, providers, ...) must never be sent along.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { AXE_TAGS, overflowOffenders } from '../harness/m86.js';

/** The index has stopped moving: its folds are open or shut and neither it nor the page is still scrolling. */
const still = (page: Page, label: string) =>
  page.evaluate(async (name) => {
    const nav = document.querySelector(`nav[aria-label="${name}"]`);
    let last = [-1, -1];
    let steady = 0;
    while (steady < 5) {
      await new Promise(requestAnimationFrame);
      const now = [window.scrollY, nav?.scrollTop ?? 0];
      const moving = nav?.getAnimations({ subtree: true }).length;
      steady = !moving && now[0] === last[0] && now[1] === last[1] ? steady + 1 : 0;
      last = now;
    }
  }, label);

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
  const groups = index.locator('ul ul a:visible'); // a closed section's list stays in the page, folded and hidden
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
  await expect
    .poll(
      async () => {
        const box = await current.boundingBox(); // the index follows the page smoothly, so it may still be on its way
        return box !== null && box.y >= 0 && box.y + box.height <= 900;
      },
      { message: 'the current link is inside the window' },
    )
    .toBe(true);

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
  const groupsZh = page.getByRole('navigation', { name: '设置分区' }).locator('ul ul a:visible'); // its name is translated too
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

// The index with a section open and a group current: the unit run of axe never sees it (no IntersectionObserver there), and the
// scans at the top of the page see Profile, which has no groups. The nested list, its smaller links and the current-group style are new.
for (const [locale, scheme, name] of [
  ['en', 'light', 'Settings sections'],
  ['zh-CN', 'dark', '设置分区'],
] as const) {
  test(`the open Settings index passes axe and fits the window in ${locale}, ${scheme}`, async ({
    page,
    diary,
  }) => {
    await diary.updateSettings({ ui_locale: locale });
    await page.emulateMedia({ colorScheme: scheme });
    await openApp(page, '/settings');
    await expect(page.locator('#chart-appearance')).toBeAttached();
    await page.evaluate(() => document.getElementById('charts-vedic')?.scrollIntoView());
    const index = page.getByRole('navigation', { name });
    await expect(index.locator('a[aria-current="true"]')).toHaveAttribute('href', '#charts-vedic');
    await still(page, name);
    const result = await new AxeBuilder({ page })
      .include(`nav[aria-label="${name}"]`)
      .withTags(AXE_TAGS)
      .analyze();
    expect(
      result.violations.map(
        (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
      ),
    ).toEqual([]);
    expect(await overflowOffenders(page), 'no sideways scroll').toEqual([]);
    // Nothing inside the index scrolls sideways, even for one long word as a label (an imported pack's name).
    const long = 'Pictures'.repeat(12);
    await page.evaluate((text) => {
      const el = document.getElementById('charts-vedic');
      if (el) el.textContent = text;
    }, long);
    await expect(index.locator('a[aria-current="true"]')).toHaveText(long);
    const sideways = await index.evaluate((nav) => nav.scrollWidth - nav.clientWidth);
    expect(sideways, 'the index has no horizontal scrollbar').toBeLessThanOrEqual(0);
  });
}

test('the Settings index is twice as wide as it was, and its groups open and close over a moment, not at once', async ({
  page,
  diary,
}) => {
  void diary;
  const label = 'Settings sections';
  const index = page.getByRole('navigation', { name: label });
  const rem = () =>
    page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  // 13rem was the first width. 26rem is twice that where the page has room; on a laptop window the index takes 40% of the page at
  // most, so the sections keep theirs.
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page, '/settings');
  await expect(page.locator('#chart-appearance')).toBeAttached();
  expect((await index.boundingBox())?.width).toBeCloseTo(26 * (await rem()), 0);
  await page.setViewportSize({ width: 1280, height: 900 });
  const narrow = (await index.boundingBox())?.width ?? 0;
  expect(narrow).toBeGreaterThan(1.8 * 13 * (await rem()));
  expect(narrow).toBeLessThan(26 * (await rem()));

  // Charts' list grows and shrinks through the heights in between: sampled on every frame while the page scrolls to the section and away.
  const fold = index.locator('li:has(> a[href="#charts"]) > div');
  await expect(fold).toBeAttached();
  const sample = (target: string) =>
    fold.evaluate(async (el, id) => {
      const heights: number[] = [];
      const end = performance.now() + 3000;
      document.getElementById(id)?.scrollIntoView();
      while (performance.now() < end) {
        await new Promise(requestAnimationFrame);
        heights.push(el.getBoundingClientRect().height);
      }
      return heights;
    }, target);
  const opening = await sample('charts');
  const full = Math.max(...opening);
  expect(full, 'the list opens').toBeGreaterThan(200);
  expect(opening[0], 'it starts shut').toBe(0);
  expect(
    opening.some((h) => h > 0 && h < full - 1),
    'it opens through the heights between',
  ).toBe(true);
  await still(page, label);
  const closing = await sample('more');
  expect(closing[closing.length - 1], 'it ends shut').toBe(0);
  expect(
    closing.some((h) => h > 0 && h < full - 1),
    'it closes through the heights between',
  ).toBe(true);

  // Reduced motion: the same change, with no time to see (base.css shortens every transition).
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const seconds = await fold.evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
  expect(seconds).toBeLessThanOrEqual(0.001);
});
