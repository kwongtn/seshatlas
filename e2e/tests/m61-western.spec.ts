// M6.1 Western chart in the browser (ADR-0051, ADR-0054, ADR-0055): houses, angles and planets with houses for a published
// chart, the house system chosen in Settings > Charts changing the cusps, the typed state for a birth without a place,
// the wheel (always drawn, an interactive picture of the same numbers with a name, a way to the tables and marks named by
// their table rows; one remembered switch for names and written details or symbols only), and the sidereal zodiac
// refused with its reason when the ephemeris cannot do it. Expected values: the published charts in
// `apps/server/src/ephemeris/swiss.test.ts`. Nothing here interprets a chart (P2).

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { Diary, expect, openApp, test } from '../fixtures.js';
import { person } from '../harness/m6.js';
import {
  cells,
  deg,
  ephemeris,
  HOUSES_SKIP,
  NO_SWISS,
  SENNA_PLACIDUS as P,
  rowOf,
  rows,
  SENNA,
  westernTab,
} from '../harness/m61.js';
import { newDataDir, removeDir, startServer } from '../harness/server.js';

const charts = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const save = (page: Page) => charts(page).getByRole('button', { name: 'Save: Charts' });
const SAVED = 'Chart settings saved. Charts are recalculated when you open them.';
const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
];

const senna = (diary: Diary) => person(diary, 'Ayrton Published', { birth: SENNA, gender: 'male' });

test('a published chart: Asc and MC, twelve cusps, planets in houses, and the options used', async ({
  page,
  diary,
}) => {
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await senna(diary);
  const tab = await westernTab(page, born.id);

  // Angles: sign and degree of the published Ascendant (11°15' Aquarius) and Midheaven (8°14' Scorpio).
  const angles = tab.getByRole('table', { name: 'Angles' });
  const asc = await cells(rowOf(angles, 'Ascendant'));
  expect(asc[1]).toBe(P.asc.sign);
  expect(Math.abs(deg(asc[2]) - P.asc.degree)).toBeLessThan(0.03);
  const mc = await cells(rowOf(angles, 'Midheaven'));
  expect(mc[1]).toBe(P.mc.sign);
  expect(Math.abs(deg(mc[2]) - P.mc.degree)).toBeLessThan(0.03);
  expect((await cells(rowOf(angles, 'Descendant')))[1]).toBe(P.dsc.sign);
  expect((await cells(rowOf(angles, 'Imum Coeli')))[1]).toBe(P.ic.sign);

  // Houses (Placidus): twelve cusps, the first on the Ascendant and the tenth on the Midheaven.
  const houses = tab.getByRole('table', { name: 'Houses (Placidus)' });
  const cusps = await rows(houses);
  expect(cusps).toHaveLength(12);
  expect(cusps.map((c) => c[0])).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
  expect(cusps[0]?.[1]).toBe(P.asc.sign);
  expect(Math.abs(deg(cusps[0]?.[2]) - P.asc.degree)).toBeLessThan(0.03);
  expect(cusps[9]?.[1]).toBe(P.mc.sign);
  expect(Math.abs(deg(cusps[9]?.[2]) - P.mc.degree)).toBeLessThan(0.03);

  // Planets carry a house column: the Sun, 0°37' Aries, stands in the second house.
  const planets = tab.getByRole('table', { name: 'Natal planets' });
  await expect(planets.getByRole('columnheader', { name: 'House', exact: true })).toBeVisible();
  const sun = await cells(rowOf(planets, 'Sun'));
  expect(sun.slice(1, 4)).toEqual([P.sun.sign, expect.stringMatching(/^0\.\d\d°$/), P.sun.house]);
  for (const r of await rows(planets))
    expect(r[3], `${r[0]} has a house`).toMatch(/^([1-9]|1[0-2])$/);

  // The page says which options it used, and nothing else is claimed about the chart.
  await expect(tab).toContainText(/Options used: House system: Placidus; Zodiac: Tropical/);
  await expect(tab).toContainText(/Ephemeris: swisseph \d/);
});

test('the tables hold exactly the numbers of the calculation', async ({ page, diary }) => {
  const born = await senna(diary);
  const { charts: all } = await diary.get<{
    charts: { provider_id: string; payload: Record<string, unknown> | null }[];
  }>(`/api/entities/${born.id}/charts`);
  type Pos = { body: string; sign: string; degree: number; retrograde: boolean; house?: number };
  const payload = all.find((c) => c.provider_id === 'western-astrology')?.payload as {
    labels: { bodies: Record<string, Record<string, string>> };
    natal: { bodies: Pos[]; angles: Pos[] };
  };
  const word = (s: string) => `${s[0]?.toUpperCase()}${s.slice(1)}`;
  const expected = (list: Pos[], housed: boolean) =>
    list.map((p) => [
      payload.labels.bodies[p.body]?.en,
      word(p.sign),
      `${p.degree.toFixed(2)}°`,
      ...(housed ? [p.house === undefined ? '' : String(p.house)] : []),
      p.retrograde ? 'retrograde' : 'direct',
    ]);
  const tab = await westernTab(page, born.id);
  const housed = payload.natal.bodies.some((p) => p.house !== undefined);
  expect(await rows(tab.getByRole('table', { name: 'Natal planets' }))).toEqual(
    expected(payload.natal.bodies, housed),
  );
  if (payload.natal.angles.length)
    expect(await rows(tab.getByRole('table', { name: 'Angles' }))).toEqual(
      expected(payload.natal.angles, housed),
    );
});

test('Settings > Charts: Placidus to Whole Sign moves every cusp to 0° of a sign, and the page names the system', async ({
  page,
  diary,
}) => {
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await senna(diary);
  const tab = await westernTab(page, born.id);
  const placidus = await rows(tab.getByRole('table', { name: 'Houses (Placidus)' }));
  expect(placidus.some((c) => deg(c[2]) === 0)).toBe(false);
  const planetHouses = await rows(tab.getByRole('table', { name: 'Natal planets' }));

  await openApp(page, '/settings#charts');
  const system = charts(page).getByRole('combobox', { name: 'House system' });
  await expect(system).toHaveValue('placidus');
  await expect(system.locator('option[value="placidus"]')).toHaveText('Placidus (default)');
  await system.selectOption('whole-sign');
  await save(page).click();
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(
    (await diary.get<{ western: { house_system: string } }>('/api/settings/charts')).western
      .house_system,
  ).toBe('whole-sign');

  const after = await westernTab(page, born.id);
  const whole = await rows(after.getByRole('table', { name: 'Houses (Whole Sign)' }));
  expect(whole).toHaveLength(12);
  expect(whole.map((c) => c[2])).toEqual(Array<string>(12).fill('0.00°'));
  // The first sign is the Ascendant's, then the zodiac in order.
  const first = SIGNS.indexOf(P.asc.sign);
  expect(whole.map((c) => c[1])).toEqual(
    Array.from({ length: 12 }, (_, i) => SIGNS[(first + i) % 12]),
  );
  await expect(after.getByRole('table', { name: 'Houses (Placidus)' })).toHaveCount(0);
  await expect(after).toContainText('Options used: House system: Whole Sign;');
  // Planets and signs do not move; their houses may.
  const moved = await rows(after.getByRole('table', { name: 'Natal planets' }));
  expect(moved.map((r) => r.slice(0, 3))).toEqual(planetHouses.map((r) => r.slice(0, 3)));
  // The Sun (Aries) is in the third whole-sign house when Aquarius is the first.
  expect(moved.find((r) => r[0] === 'Sun')?.[3]).toBe('3');
});

test('a birth without a place says what is missing in words, and the link leads to the birth field', async ({
  page,
  diary,
}) => {
  const lost = await person(diary, 'Una Unplaced', {
    birth: { ...SENNA, location: { name: 'Somewhere' } },
  });
  const tab = await westernTab(page, lost.id);
  const note = tab.getByRole('note');
  await expect(note).toContainText(
    'Houses and angles need the latitude of the birth place. Add the place with its coordinates to see them.',
  );
  // The planets are still there; nothing is guessed (no houses, no angles). The wheel shows the planets only.
  await expect(tab.getByRole('table', { name: 'Natal planets' })).toBeVisible();
  await expect(tab.getByRole('table', { name: 'Angles' })).toHaveCount(0);
  await expect(tab.getByRole('table', { name: /^Houses/ })).toHaveCount(0);
  await expect(tab.getByRole('switch', { name: 'Show written details' })).toBeChecked();
  const planetsOnly = tab.locator('figure');
  await expect(planetsOnly).toBeVisible();
  await expect(planetsOnly).toContainText(
    'Chart wheel with the planets only: the houses and angles need the birth place.',
  );
  await expect(planetsOnly.locator('.r-tick').first()).toBeAttached(); // the planets are on it
  await expect(planetsOnly.locator('.r-house, .r-angle, [data-key$=".number"]')).toHaveCount(0); // no house numbers or spokes
  await expect(planetsOnly.locator('svg').first()).not.toContainText('ASC');
  await expect(
    planetsOnly.locator('[data-mark^="western.house."], [data-mark$=".asc"]'),
  ).toHaveCount(0); // nothing to pin there
  const link = note.getByRole('link', { name: 'Edit the birth place' });
  await expect(link).toHaveAttribute('href', `/entities/${lost.id}/edit#birth`);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/entities/${lost.id}/edit#birth$`));
  await expect(page.locator('#birth')).toBeInViewport();
  await expect(page.getByLabel('Latitude')).toBeVisible();
});

test('the wheel: always drawn, a named picture; one switch for names and written details or symbols only, remembered after a reload', async ({
  page,
  diary,
}) => {
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await senna(diary);
  const tab = await westernTab(page, born.id);
  const wheel = tab.getByRole('switch', { name: 'Show written details' });
  const figure = tab.locator('figure');
  await expect(wheel).toBeChecked(); // on by default
  await expect(figure).toBeVisible();
  await expect(figure).toContainText(
    'Chart wheel: a drawing of the same numbers as the tables below. The tables are the full record.',
  );

  // The picture is a named group (title and description), its marks are buttons named by their table rows; every other drawing
  // in the figure (the legend samples, the chip symbols) is hidden from assistive technology.
  const picture = figure.locator('svg.scene');
  await expect(picture).toHaveAttribute('role', 'group');
  await expect(picture).not.toHaveAttribute('aria-hidden', 'true');
  await expect(picture.locator('> title')).toHaveText('Natal chart wheel');
  await expect(picture.locator('> desc')).toContainText('Placidus houses, tropical');
  const visibleToAt = await figure
    .locator('svg:not(.scene)')
    .evaluateAll(
      (svgs) =>
        svgs.filter(
          (s) => !s.closest('[aria-hidden="true"]') && s.getAttribute('aria-hidden') !== 'true',
        ).length,
    );
  expect(visibleToAt, 'svg elements besides the picture that are not aria-hidden').toBe(0);
  await expect(figure.getByRole('link', { name: 'Skip to the table' })).toBeVisible();
  // The drawing and the table say the same thing: the wheel labels the Ascendant and the Midheaven.
  await expect(picture).toContainText('ASC');
  await expect(picture).toContainText('MC');
  await expect(figure.locator('svg text', { hasText: /^Sun$/ })).toHaveCount(1); // names on the labels
  const details = tab.locator('.details');
  expect((await details.boundingBox())?.height).toBeGreaterThan(100); // the written details are shown

  // Details off, with the keyboard: the wheel stays with symbols only, the written details stay in the page for a screen
  // reader (a one-pixel box), and the choice survives a reload.
  await wheel.focus();
  await page.keyboard.press('Space');
  await expect(wheel).not.toBeChecked();
  await expect(figure).toBeVisible();
  // (the picture's own <title>, <desc> and tooltips still name the bodies, so look at the drawn text)
  await expect(figure.locator('svg text', { hasText: 'Sun' })).toHaveCount(0);
  await expect(figure.locator('svg text[data-key="western.body.asc.name"]')).toHaveText('ASC');
  await expect(figure.locator('svg text[data-key^="western.sign."]')).toHaveCount(0); // no sign names
  await expect(tab.getByRole('table', { name: 'Houses (Placidus)' })).toBeAttached();
  expect((await details.boundingBox())?.height).toBeLessThanOrEqual(1);
  await page.reload();
  const again = await westernTab(page, born.id);
  await expect(again.getByRole('switch', { name: 'Show written details' })).not.toBeChecked();
  await expect(again.locator('figure')).toBeVisible();
  await expect(again.locator('figure svg text', { hasText: 'Sun' })).toHaveCount(0);
  await again.getByRole('switch', { name: 'Show written details' }).click();
  await expect(again.locator('figure svg text', { hasText: /^Sun$/ })).toHaveCount(1);
  await expect(again.getByRole('table', { name: 'Houses (Placidus)' })).toBeVisible();
  await page.reload();
  await expect(
    (await westernTab(page, born.id)).getByRole('switch', { name: 'Show written details' }),
  ).toBeChecked();
});

test.describe('sidereal', () => {
  test('with the Swiss Ephemeris the sidereal zodiac can be chosen and the page says which ayanamsa it used', async ({
    page,
    diary,
  }) => {
    test.skip(
      (await ephemeris(diary)).backend !== 'swiss',
      'the Swiss Ephemeris is not running here',
    );
    const born = await senna(diary);
    await openApp(page, '/settings#charts');
    const zodiac = charts(page).getByRole('combobox', { name: 'Zodiac' });
    await expect(zodiac.locator('option[value="sidereal"]')).toBeEnabled();
    await zodiac.selectOption('sidereal');
    const ayanamsa = charts(page).getByRole('combobox', {
      name: 'Ayanamsa (sidereal zodiac only)',
    });
    await expect(ayanamsa).toHaveValue('lahiri');
    await save(page).click();
    await expect(page.getByText(SAVED)).toBeVisible();
    const tab = await westernTab(page, born.id);
    // 0°37' Aries tropical is about 7° Pisces with the Lahiri ayanamsa (23°).
    expect((await cells(rowOf(tab.getByRole('table', { name: 'Natal planets' }), 'Sun')))[1]).toBe(
      'Pisces',
    );
    await expect(tab).toContainText(
      /Zodiac: Sidereal \(恒星黄道\), Lahiri \(Chitrapaksha\), 2\d\.\d\d° subtracted at birth/,
    );
  });
});

test.describe('without the Swiss Ephemeris', () => {
  test.use({ serverEnv: NO_SWISS });

  test('sidereal is off with the reason, the server refuses it, and the chart never pretends', async ({
    page,
    diary,
  }) => {
    const status = await ephemeris(diary);
    expect(status).toMatchObject({
      backend: 'astronomy-engine',
      houses_available: false,
      reason: 'swisseph_load_failed',
    });
    const born = await senna(diary);

    // Settings > Charts: the status in words, sidereal off with its reason.
    await openApp(page, '/settings#charts');
    await expect(
      charts(page).getByText(
        /The Swiss Ephemeris is not in use because its native module did not load/,
      ),
    ).toBeVisible();
    const zodiac = charts(page).getByRole('combobox', { name: 'Zodiac' });
    await expect(zodiac.locator('option[value="sidereal"]')).toBeDisabled();
    await expect(
      charts(page).getByText(
        'The Swiss Ephemeris is not running on this server, so a chart with the sidereal zodiac is not shown. Seshatlas never draws a tropical chart under a sidereal label.',
      ),
    ).toBeVisible();
    // A hand-made request is refused too, with the reason, and nothing is stored.
    const refused = await diary.raw('PATCH', '/api/settings/charts', {
      western: { zodiac: 'sidereal' },
    });
    expect(refused.status()).toBe(422);
    expect(await refused.text()).toContain('EPHEMERIS_UNAVAILABLE');
    expect(
      (await diary.get<{ western: { zodiac: string } }>('/api/settings/charts')).western.zodiac,
    ).toBe('tropical');

    // The Western tab: planets only, the typed note, no houses or angles; the wheel shows the planets only.
    const tab = await westernTab(page, born.id);
    await expect(tab).toContainText('The Swiss Ephemeris is not in use on this server');
    await expect(tab.getByRole('table', { name: 'Angles' })).toHaveCount(0);
    await expect(tab.getByRole('table', { name: /^Houses/ })).toHaveCount(0);
    await expect(tab.locator('figure')).toBeVisible();
    await expect(tab.locator('figure .r-house, figure .r-angle')).toHaveCount(0);
    await expect(tab).toContainText('Zodiac: Tropical');
  });
});

test('the data files that ship with the server: Settings shows them, their years and a safe link, and Chiron works out of the box (ADR-0057)', async ({
  page,
  diary,
}) => {
  const status = await ephemeris(diary);
  test.skip(status.backend !== 'swiss', 'the Swiss Ephemeris is not running here');
  expect(status).toMatchObject({
    mode: 'files',
    asteroids_available: true,
    planet_years: [{ from: 1800, to: 2399 }],
    asteroid_years: [{ from: 1800, to: 2399 }],
  });
  expect(status).not.toHaveProperty('reason');
  expect(status.data_files.map((f) => [f.name, f.source, f.status])).toEqual([
    ['seas_18.se1', 'bundled', 'used'],
    ['semo_18.se1', 'bundled', 'used'],
    ['sepl_18.se1', 'bundled', 'used'],
  ]);

  await openApp(page, '/settings#charts');
  const western = charts(page).getByRole('group', { name: 'Western chart' });
  await expect(western).toContainText(
    'Swiss Ephemeris 2.10.03, data files in use, houses available.',
  );
  await expect(western).toContainText('Chiron and the asteroids are available.');
  await expect(western).toContainText(
    'for the years 1800 to 2399. Chiron and the asteroids: 1800 to 2399.',
  );
  await expect(western).toContainText(
    'seas_18.se1: in use (ships with the server, years 1800 to 2399)',
  );
  const more = western.getByRole('link', {
    name: 'Get more years and asteroid files from the Swiss Ephemeris site',
  });
  await expect(more).toHaveAttribute('href', 'https://www.astro.com/ftp/swisseph/ephe/');
  await expect(more).toHaveAttribute('target', '_blank');
  await expect(more).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(more).toHaveAttribute('referrerpolicy', 'no-referrer');
  // No longer greyed out waiting for a download.
  await expect(western.getByRole('checkbox', { name: 'Chiron', exact: true })).toBeEnabled();

  // A chart with Chiron: the row is there, with a sign and a degree.
  await diary.send('PATCH', '/api/settings/charts', { western: { extra_bodies: ['chiron'] } });
  const born = await senna(diary);
  const tab = await westernTab(page, born.id);
  const chiron = await cells(rowOf(tab.getByRole('table', { name: 'Natal planets' }), 'Chiron'));
  expect(SIGNS).toContain(chiron[1]);
  expect(chiron[2]).toMatch(/^\d{1,2}\.\d\d°$/);
  // The page names the data; the stored payload (and the copied Markdown) also name the files that produced the numbers.
  await expect(tab).toContainText('Ephemeris: swisseph 2.10.03 (swieph+seas)');
  const { charts: all } = await diary.get<{
    charts: { provider_id: string; payload: { ephemeris: Record<string, unknown> } | null }[];
  }>(`/api/entities/${born.id}/charts`);
  expect(all.find((c) => c.provider_id === 'western-astrology')?.payload?.ephemeris).toMatchObject({
    data: 'swieph+seas',
    files: ['seas_18.se1', 'semo_18.se1', 'sepl_18.se1'],
    modes: ['swieph'],
  });
});

test('a rejected data file in the data folder: the Swiss Ephemeris still runs on the bundled files, and Settings must not say it is not in use', async ({
  browser,
}) => {
  const dataDir = await newDataDir();
  await mkdir(join(dataDir, 'ephemeris'));
  await writeFile(join(dataDir, 'ephemeris', 'sepl_18.se1'), ''); // empty: rejected, this folder is not used
  const server = await startServer({ dataDir });
  const context = await browser.newContext({ baseURL: server.url });
  const page = await context.newPage();
  try {
    const diary = new Diary(context.request, server.url);
    await diary.setup();
    const status = await ephemeris(diary);
    expect(status).toMatchObject({
      backend: 'swiss',
      mode: 'files', // the files that ship with the server (ADR-0057) still answer
      houses_available: true,
      asteroids_available: true,
      reason: 'ephemeris_files_rejected',
    });
    expect(status.data_files.map((f) => [f.name, f.source, f.status, f.reason])).toEqual([
      ['sepl_18.se1', 'data_folder', 'rejected', 'empty'],
      ['seas_18.se1', 'bundled', 'used', null],
      ['semo_18.se1', 'bundled', 'used', null],
      ['sepl_18.se1', 'bundled', 'used', null],
    ]);
    await page.goto('/settings#charts');
    const western = charts(page).getByRole('group', { name: 'Western chart' });
    await expect(western).toContainText(
      'Swiss Ephemeris 2.10.03, data files in use, houses available.',
    );
    await expect(western).toContainText('sepl_18.se1: rejected (empty) (from your data folder');
    await expect(western).toContainText(
      'sepl_18.se1: in use (ships with the server, years 1800 to 2399)',
    );
    await expect(western.getByText('The Swiss Ephemeris is not in use')).toHaveCount(0);
    await expect(western).toContainText('1 data file in the ephemeris/ folder was rejected');
    await expect(western).toContainText(
      'houses, lunar nodes, Lilith and the sidereal zodiac still work',
    );
  } finally {
    await context.close();
    await server.stop();
    await removeDir(dataDir);
  }
});
