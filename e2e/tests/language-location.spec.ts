// A reading's location (SPEC §8.1 step 6): off by default, typed or taken from the browser on a click
// only, shown on the reading, kept in its revisions, removed from redacted bundles. No geocoding.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { HORSESHOE } from '../harness/data.js';
import { openStep, savedReadingId } from '../harness/ui.js';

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

/** One card in the first position of the default spread, a question, then Save (or Save changes). */
async function fillMinimum(page: Page) {
  await page.getByLabel('The question you asked').fill('Where was I when I asked?');
  const chooser = page.getByRole('combobox', { name: /^Card for/ });
  await chooser.fill(HORSESHOE[0]?.query ?? '8p');
  await chooser.press('Enter');
}

test('add a location by typing: off by default, shown on the reading, kept in its revisions, gone from a pseudonymised bundle', async ({
  page,
  diary,
}) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (
      !r.url().startsWith(diary.origin) &&
      !r.url().startsWith('data:') &&
      !r.url().startsWith('blob:')
    )
      outside.push(r.url());
  });

  await diary.updateSettings({ default_spread_id: 'single-card' });
  await openApp(page, '/readings/new');
  await openStep(page, /^Notes, photos and time/);
  const toggle = page.getByRole('switch', { name: 'Add location' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByLabel(/^Latitude/)).toHaveCount(0);

  await toggle.click();
  await page.getByLabel(/^Place name/).fill('Kuala Lumpur');
  await page.getByLabel(/^Latitude/).fill('95');
  await page.getByLabel(/^Longitude/).fill('101.6869');
  await fillMinimum(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Latitude is between -90 and 90.')).toBeVisible();
  await expect(page.getByLabel(/^Latitude/)).toBeFocused(); // blocked, with the field in focus
  await expect(page).toHaveURL(/\/readings\/new$/);

  await page.getByLabel(/^Latitude/).fill('3.139');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const id = await savedReadingId(page);
  await expect(page.getByTestId('reading-location')).toHaveText(
    'Location: Kuala Lumpur (3.139°, 101.6869°)',
  );
  const detail = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(detail.reading.location).toEqual({ name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 });

  // Editing: the fields are there; a changed place is a new revision, and the old one is kept.
  await openApp(page, `/readings/${id}/edit`);
  await openStep(page, /^Notes, photos and time/);
  await expect(page.getByRole('switch', { name: 'Add location' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.getByLabel(/^Place name/)).toHaveValue('Kuala Lumpur');
  await page.getByLabel(/^Place name/).fill('Penang');
  await page.getByLabel(/^Latitude/).fill('5.4141');
  await page.getByLabel(/^Longitude/).fill('100.3288');
  await page.getByLabel(/^Why the correction/).fill('It was Penang');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByTestId('reading-location')).toContainText('Penang');
  const revisions = await diary.get<
    { revision: number; snapshot: { location: { name: string } } }[]
  >(`/api/readings/${id}/revisions`);
  expect(revisions.map((r) => [r.revision, r.snapshot.location.name])).toEqual([
    [1, 'Kuala Lumpur'],
    [2, 'Penang'],
  ]);

  // Bundles: the place goes out as written only when nothing is redacted.
  const bundle = (redaction_profile: string) =>
    diary.send<{ json: { reading: { location: unknown } } }>(
      'POST',
      `/api/readings/${id}/bundle-preview`,
      { redaction_profile },
    );
  expect((await bundle('none')).json.reading.location).toMatchObject({ name: 'Penang' });
  expect((await bundle('pseudonymize')).json.reading.location).toBeNull();

  // Turning it off removes it, as a recorded revision.
  await openApp(page, `/readings/${id}/edit`);
  await openStep(page, /^Notes, photos and time/);
  await page.getByRole('switch', { name: 'Add location' }).click();
  await page.getByLabel(/^Why the correction/).fill('no place');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByTestId('reading-location')).toHaveCount(0);
  expect((await diary.get<ReadingDetail>(`/api/readings/${id}`)).reading.location).toBeNull();

  expect(outside, 'no request leaves the server (no geocoding, no map tiles)').toEqual([]);
});

test('"Use my current position" asks the browser only when pressed, and says where the position goes', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'uses Chromium geolocation permissions');
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 3.13912, longitude: 101.68698 });
  await page.addInitScript(() => {
    const w = window as unknown as { __geo: number };
    w.__geo = 0;
    const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (ok, fail, options) => {
      w.__geo += 1;
      return real(ok, fail, options);
    };
  });
  await diary.updateSettings({ default_spread_id: 'single-card' });
  await openApp(page, '/readings/new');
  await openStep(page, /^Notes, photos and time/);
  await page.getByRole('switch', { name: 'Add location' }).click();
  await expect(
    page.getByText(/stays on this device and on your own Seshatlas server/),
  ).toBeVisible();
  const calls = () => page.evaluate(() => (window as unknown as { __geo: number }).__geo);
  expect(await calls(), 'no position was requested before the click').toBe(0);

  await page.getByRole('button', { name: 'Use my current position' }).click();
  await expect(page.getByLabel(/^Latitude/)).toHaveValue('3.1391');
  await expect(page.getByLabel(/^Longitude/)).toHaveValue('101.687');
  await expect(page.getByText(/Position filled in/)).toBeVisible();
  expect(await calls()).toBe(1);
  await fillMinimum(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const id = await savedReadingId(page);
  expect((await diary.get<ReadingDetail>(`/api/readings/${id}`)).reading.location).toEqual({
    lat: 3.1391,
    lon: 101.687,
  });
});

test('a refused browser permission is explained and the fields still work', async ({
  page,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'uses Chromium geolocation permissions');
  await diary.updateSettings({ default_spread_id: 'single-card' });
  await openApp(page, '/readings/new');
  await openStep(page, /^Notes, photos and time/);
  await page.getByRole('switch', { name: 'Add location' }).click();
  await page.getByRole('button', { name: 'Use my current position' }).click();
  await expect(page.getByText(/did not share the position|could not be found/)).toBeVisible();
  await page.getByLabel(/^Place name/).fill('Home');
  await fillMinimum(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const id = await savedReadingId(page);
  expect((await diary.get<ReadingDetail>(`/api/readings/${id}`)).reading.location).toEqual({
    name: 'Home',
  });
});

for (const locale of ['en', 'zh-CN'] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the location fields pass axe (${locale}, ${scheme})`, async ({ page, diary }) => {
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page, '/readings/new');
      await openStep(page, locale === 'en' ? /^Notes, photos and time/ : /^笔记、照片与时间/);
      await page
        .getByRole('switch', { name: locale === 'en' ? 'Add location' : '添加地点' })
        .click();
      await expect(page.getByLabel(locale === 'en' ? /^Latitude/ : /^纬度/)).toBeVisible();
      expect(await serious(page)).toEqual([]);
    });
  }
}
