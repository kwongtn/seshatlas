// Settings > Charts (ADR-0047): an option that changes the output changes the chart (the birth year turning at
// 立春 instead of 正月初一), a bad orb is refused with a message and sends nothing, values survive a reload, and
// "True solar time" without a birth place explains itself on the entity page and links to the fix.
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { BORN, CHART, person } from '../harness/m6.js';

const charts = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const birthCharts = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const summary = (page: Page, term: string) =>
  birthCharts(page)
    .getByRole('tabpanel')
    .locator('dl > div')
    .filter({ has: page.locator('dt', { hasText: term }) })
    .locator('dd')
    .first();
const save = (page: Page) => charts(page).getByRole('button', { name: 'Save: Charts' });
const orb = (page: Page, aspect: string) =>
  charts(page).getByRole('spinbutton', { name: `${aspect} orb, degrees` });

type ChartSettings = {
  ziwei: Record<string, unknown>;
  western: { orbs: Record<string, number> };
};

test('year_divide 立春 changes the chart; a bad orb is refused; the values survive a reload', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  // 2024-02-06: after 立春 (4 Feb) but before 正月初一 (10 Feb), so the two conventions name different years.
  const tia = await person(diary, 'Tia Boundary', {
    birth: { ...BORN, datetime: '2024-02-06T12:00:00+08:00' },
  });

  await openApp(page, `/entities/${tia.id}`);
  await expect(summary(page, '干支')).toHaveText(/^癸卯 /);
  await expect(birthCharts(page)).toContainText(
    'Where the birth year turns: 正月初一 · lunar new year',
  );

  // ---- Settings > Charts: defaults are marked, then 立春 is chosen and saved ----
  await openApp(page, '/settings#charts');
  const year = charts(page).getByRole('combobox', { name: 'Where the birth year turns' });
  // M6.1: nothing is set until the person sets it ("Not set": the school decides, else the default) and an orb field
  // holds an override only; the orb preset's own value is the hint.
  await expect(year).toHaveValue('');
  await expect(year.locator('option[value="normal"]')).toHaveText(
    '正月初一 · lunar new year (default)',
  );
  await expect(orb(page, 'Conjunction')).toHaveValue('');
  await expect(orb(page, 'Conjunction')).toHaveAccessibleDescription(/Preset: 8°/);
  await expect(orb(page, 'Sextile')).toHaveAccessibleDescription(/Preset: 5°/);
  await year.selectOption('exact');
  await save(page).click();
  await expect(
    page.getByText('Chart settings saved. Charts are recalculated when you open them.'),
  ).toBeVisible();
  expect((await diary.get<ChartSettings>('/api/settings/charts')).ziwei).toMatchObject({
    year_divide: 'exact',
    horoscope_divide: 'normal',
  });

  // The same person, no other change: the year of the chart is now 甲辰 and the page says which option it used.
  await openApp(page, `/entities/${tia.id}`);
  await expect(summary(page, '干支')).toHaveText(/^甲辰 /);
  await expect(birthCharts(page)).toContainText(
    'Where the birth year turns: 立春 · start of spring',
  );

  // ---- A reload keeps what was saved ----
  await openApp(page, '/settings#charts');
  await expect(year).toHaveValue('exact');
  await page.reload();
  await expect(year).toHaveValue('exact');
  await expect(orb(page, 'Conjunction')).toHaveValue('');

  // ---- A bad orb: said in words next to the field, focus goes to it, nothing is sent or saved ----
  const saves: string[] = [];
  page.on('request', (r) => r.method() === 'PATCH' && saves.push(r.url()));
  await orb(page, 'Conjunction').fill('31');
  await save(page).click();
  await expect(charts(page).getByText('Enter a number from 0 to 30.')).toBeVisible();
  await expect(orb(page, 'Conjunction')).toBeFocused();
  await expect(orb(page, 'Conjunction')).toHaveAttribute('aria-invalid', 'true');
  // (an empty orb field is not an error since M6.1: it means "no override", the preset's orb applies)
  expect(saves).toEqual([]);
  expect(
    (await diary.get<ChartSettings>('/api/settings/charts')).western.orbs.conjunction,
  ).toBeUndefined();
  // The server refuses it too (a hand-made request), without storing anything.
  const refused = await diary.raw('PATCH', '/api/settings/charts', {
    western: { orbs: { conjunction: 31 } },
  });
  expect(refused.status()).toBeGreaterThanOrEqual(400);
  expect(refused.status()).toBeLessThan(500);
  expect(
    (await diary.get<ChartSettings>('/api/settings/charts')).western.orbs.conjunction,
  ).toBeUndefined();

  // ---- A good one is saved and shown where the chart prints the orbs it used ----
  await orb(page, 'Conjunction').fill('12');
  await save(page).click();
  await expect(page.getByText('Chart settings saved.')).toBeVisible();
  await expect(orb(page, 'Conjunction')).not.toHaveAttribute('aria-invalid', 'true');
  await openApp(page, `/entities/${tia.id}`);
  await birthCharts(page)
    .getByRole('tab', { name: /Western natal/ })
    .click();
  await expect(birthCharts(page)).toContainText(/Orbs used: .*conjunction 12°/i); // (aspect names come from the pack, lower case)
});

test('true solar time needs the longitude of the birth place: the page says so and links to both fixes', async ({
  page,
  diary,
}) => {
  const placed = await person(diary, 'Pia Placed');
  const unplaced = await person(diary, 'Una Unplaced', {
    birth: { ...BORN, location: { name: 'Somewhere' } },
  });
  await diary.send('PATCH', '/api/settings/charts', { ziwei: { true_solar_time: true } });

  // With coordinates the chart is shifted by the longitude (101.7 E against the 120 E of the zone: about 73 minutes).
  await openApp(page, `/entities/${placed.id}`);
  await expect(birthCharts(page)).toContainText('True solar time (真太阳时): on');
  await expect(summary(page, '干支')).not.toHaveText(CHART.ganzhi);

  // Without them 紫微 is not shown, 八字 (which does not use it) still is.
  await openApp(page, `/entities/${unplaced.id}`);
  const tabs = birthCharts(page).getByRole('tab');
  await expect(tabs).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu (not shown)',
    '八字 · Four Pillars',
    'Western natal',
  ]);
  await birthCharts(page)
    .getByRole('tab', { name: /紫微斗数/ })
    .click();
  const note = birthCharts(page).getByRole('note');
  await expect(note).toContainText('True solar time needs the longitude of the birth place.');
  await expect(note.getByRole('link', { name: 'Edit the birth place' })).toHaveAttribute(
    'href',
    `/entities/${unplaced.id}/edit#birth`,
  );
  await note.getByRole('link', { name: 'Open the chart settings' }).click();
  await expect(page).toHaveURL(/\/settings#charts$/);
  // (a choice of On / Off / Not set since M6.1, not a switch)
  const solar = charts(page).getByRole('combobox', {
    name: 'True solar time (真太阳时)',
    exact: true,
  });
  await expect(solar).toHaveValue('on');
  // Switch it off where the link led: the chart is back.
  await solar.selectOption('off');
  await save(page).click();
  await expect(page.getByText('Chart settings saved.')).toBeVisible();
  await openApp(page, `/entities/${unplaced.id}`);
  await expect(summary(page, '五行局')).toHaveText(CHART.five);
});
