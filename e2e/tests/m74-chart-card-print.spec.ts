// The chart card and the print view in a real browser (M7.4, ADR-0072). The card on the person page draws the chart last looked
// at from the live payload (facts and a picture, "Open charts" selects its tab, the choice is remembered on the device); a person
// with nothing to chart gets the reason and the exact link; the print view of each kind loads bare under print media, is
// printed in black on white, does not run off the paper and produces a PDF; nothing is recorded. Axe in both languages and themes.
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { BORN, person } from '../harness/m6.js';
import { ephemeris } from '../harness/m61.js';

const card = (page: Page, name = 'The chart at a glance') => page.getByRole('region', { name });
const charts = (page: Page) => page.locator('#birth-charts');

test('the card draws Western first, Open charts selects its tab, and the tab last used is remembered', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const mira = await person(diary, 'Mira Chart');
  await openApp(page, `/entities/${mira.id}`);
  const c = card(page);
  await expect(c.locator('svg [data-key="western.body.sun"]')).toBeAttached();
  await expect(c.getByText('Western natal', { exact: true })).toBeVisible();
  // 2000-08-16 04:00, Kuala Lumpur: Sun in Leo, Moon in Pisces; the Ascendant only with houses (the Swiss Ephemeris).
  await expect(
    c.getByText('Sun', { exact: true }).locator('xpath=following-sibling::dd'),
  ).toHaveText('Leo');
  await expect(
    c.getByText('Moon', { exact: true }).locator('xpath=following-sibling::dd'),
  ).toHaveText('Pisces');
  if ((await ephemeris(diary)).houses_available)
    await expect(c.getByText('Ascendant', { exact: true })).toBeVisible();
  await expect(c).toContainText('This is a calculation, not an interpretation.');
  await expect(c.locator('svg')).toHaveAttribute('aria-hidden', 'true');
  expect(await serious(page), 'the card').toEqual([]);

  // The Charts section opens on 紫微 for a person who never chose; the card's link brings Western.
  await expect(charts(page).getByRole('tab', { selected: true })).toContainText('紫微');
  await c.getByRole('link', { name: 'Open charts' }).click();
  await expect(page).toHaveURL(/#birth-charts$/);
  await expect(charts(page).getByRole('tab', { selected: true })).toContainText('Western natal');

  // A tab chosen in the Charts section is what the card shows next time, and what Charts opens on.
  await charts(page).getByRole('tab', { name: /八字/ }).click();
  await expect(card(page).getByText('日主 · day master')).toBeVisible();
  await expect(card(page).locator('svg [data-key^="bazi.pillar"]').first()).toBeAttached();
  await page.reload();
  await expect(card(page).getByText('日主 · day master')).toBeVisible();
  await expect(charts(page).getByRole('tab', { selected: true })).toContainText('八字');
});

test('a person with nothing to chart gets the reason and the link that fixes it; no empty frame', async ({
  page,
  diary,
}) => {
  const bare = await diary.send<{ id: string }>('POST', '/api/entities', {
    type: 'person',
    name: 'No Birth',
  });
  await openApp(page, `/entities/${bare.id}`);
  const c = card(page);
  await expect(c).toContainText('No birth data is recorded. Add the birth date and time');
  expect(await c.locator('svg').count()).toBe(0);
  await c.getByRole('link', { name: 'Edit the birth data' }).click();
  await expect(page).toHaveURL(new RegExp(`/entities/${bare.id}/edit#birth$`));
  await expect(page.locator('#birth')).toBeVisible();
});

test('an unknown time says so and never guesses; an approximate time is drawn with a plain note', async ({
  page,
  diary,
}) => {
  const unknown = await person(diary, 'Time Unknown', {
    birth: { ...BORN, time_known: 'unknown' },
  });
  await openApp(page, `/entities/${unknown.id}`);
  await expect(card(page)).toContainText('The birth time is not known');
  expect(await card(page).locator('svg').count()).toBe(0);
  const approx = await person(diary, 'Approx Time', {
    birth: { ...BORN, time_known: 'approximate' },
  });
  await openApp(page, `/entities/${approx.id}`);
  await expect(card(page).locator('svg [data-key="western.body.sun"]')).toBeAttached();
  await expect(card(page)).toContainText('Approximate birth time');
});

test('a pet draws what is computable; a trashed person gets the explanation only', async ({
  page,
  diary,
}) => {
  const pet = await person(diary, 'Biscuit', { type: 'pet', gender: undefined });
  await openApp(page, `/entities/${pet.id}`);
  await expect(card(page).locator('svg [data-key="western.body.sun"]')).toBeAttached();
  await expect(card(page)).not.toContainText('Zi Wei');
  const gone = await person(diary, 'Gone Person');
  await diary.send('DELETE', `/api/entities/${gone.id}`);
  await openApp(page, `/entities/${gone.id}`);
  await expect(card(page)).toContainText('This person is in the trash');
  expect(await card(page).locator('svg').count()).toBe(0);
});

test('the Charts section links to the print view of each kind, which loads bare, in print colours, within the paper, and saves as PDF', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const mira = await person(diary, 'Mira Chart');
  await openApp(page, `/entities/${mira.id}`);
  const kinds = [
    ['Western natal', 'western', 'western.body.sun'],
    ['紫微', 'ziwei', 'ziwei.palace'],
    ['八字', 'bazi', 'bazi.pillar'],
  ] as const;
  for (const [tab, kind, key] of kinds) {
    await openApp(page, `/entities/${mira.id}`);
    await charts(page)
      .getByRole('tab', { name: new RegExp(tab) })
      .click();
    const link = charts(page).getByRole('link', { name: 'Print view' });
    await expect(link).toHaveAttribute(
      'href',
      new RegExp(`/chart/print\\?kind=${kind}&as_of=\\d{4}-\\d\\d-\\d\\d$`),
    );
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/chart/print\\?kind=${kind}`));
    await expect(page.getByRole('heading', { level: 1, name: 'Mira Chart' })).toBeVisible();
    // Bare: no navigation, no sidebar; the picture and the footer are there.
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.locator(`main svg [data-key^="${key}"]`).first()).toBeAttached();
    await expect(
      page.getByText(/This is a calculation, not an interpretation\./).first(),
    ).toBeVisible();

    await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
    // The paper: white, black ink; the hue of a trine or a square is a grey or black; nothing runs off the sheet.
    const paint = await page.evaluate(() => {
      const paper = document.querySelector('.paper') as HTMLElement;
      const css = getComputedStyle(paper);
      return {
        ink: css.getPropertyValue('--c-ink').trim(),
        trine: css.getPropertyValue('--c-success').trim(),
        bg: getComputedStyle(document.body).backgroundColor,
        scheme: getComputedStyle(document.documentElement).colorScheme,
        bar: getComputedStyle(document.querySelector('.bar') as HTMLElement).display,
        fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      };
    });
    expect(paint).toMatchObject({
      ink: '#000000',
      trine: '#000000',
      scheme: 'light',
      bar: 'none',
      fits: true,
    });
    expect(['rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)']).toContain(paint.bg);
    const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(8_000);
    await page.emulateMedia({ media: 'screen' });

    // Back leads to the Charts section of the person.
    await page.getByRole('link', { name: 'Back to the person' }).click();
    await expect(page).toHaveURL(new RegExp(`/entities/${mira.id}#birth-charts$`));
  }
});

test('printing is not an export: nothing is recorded in what has left the system', async ({
  page,
  diary,
}) => {
  const mira = await person(diary, 'Mira Chart');
  await page.goto(`/entities/${mira.id}/chart/print?kind=western`);
  await expect(page.locator('main svg').first()).toBeAttached();
  await page.evaluate(() => {
    window.print = () => {};
  });
  await page.getByRole('button', { name: 'Print or save as PDF' }).click();
  const detail = await diary.get<{
    left_system: { exports: unknown[]; entity_exports: unknown[] };
  }>(`/api/entities/${mira.id}`);
  expect(detail.left_system.exports).toHaveLength(0);
  expect(detail.left_system.entity_exports).toHaveLength(0);
});

test('on a phone the card and the print view do not scroll sideways, and the print picture scrolls inside its own region', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const mira = await person(diary, 'Mira Chart');
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, `/entities/${mira.id}`);
  await expect(card(page).locator('svg [data-key="western.body.sun"]')).toBeAttached();
  expect(await fitsWidth(page), 'the person page with the card').toBe(true);
  for (const kind of ['western', 'ziwei', 'bazi']) {
    await page.goto(`/entities/${mira.id}/chart/print?kind=${kind}`);
    await expect(page.locator('main svg').first()).toBeAttached();
    expect(await fitsWidth(page), `print view ${kind} at 390`).toBe(true);
  }
});

for (const [locale, scheme] of [
  ['en', 'light'],
  ['en', 'dark'],
  ['zh-CN', 'light'],
  ['zh-CN', 'dark'],
] as const) {
  test(`the card and the print view pass axe (${locale}, ${scheme})`, async ({ page, diary }) => {
    test.setTimeout(120_000);
    const mira = await person(diary, 'Mira Chart');
    const bare = await diary.send<{ id: string }>('POST', '/api/entities', {
      type: 'person',
      name: 'No Birth',
    });
    await diary.updateSettings({ ui_locale: locale });
    await page.emulateMedia({ colorScheme: scheme });
    const name = locale === 'en' ? 'The chart at a glance' : '命盘一览';
    for (const id of [mira.id, bare.id]) {
      await page.goto(`/entities/${id}`);
      await expect(card(page, name)).toBeVisible();
      if (id === mira.id)
        await expect(card(page, name).locator('svg [data-key="western.body.sun"]')).toBeAttached();
      expect(
        await serious(page),
        `person page ${id === mira.id ? 'with' : 'without'} birth data`,
      ).toEqual([]);
    }
    for (const kind of ['western', 'ziwei', 'bazi']) {
      await page.goto(`/entities/${mira.id}/chart/print?kind=${kind}`);
      await expect(page.locator('main svg').first()).toBeAttached();
      expect(await serious(page), `print ${kind}`).toEqual([]);
    }
  });
}
