// MM.D V-3 in a real browser: the option `division` of the two Vedic square pictures. The Divisional charts switch of Settings (Charts, Vedic) brings the
// `vargas` block into the chart; the Vedic tab's controls then have a Division select that lists the divisions the chart holds (D1, the birth chart,
// first), the picture and its table twin show the chosen division in the boxes of the block, the choice is remembered on this device, "Save as a
// picture" sends the option and the file says the division in its own caption, the print address names it, and where the birth place may not leave
// the file has no Ascendant mark and no place (North is refused, South is drawn without it). A division the chart does not hold is a sentence, never the
// birth chart in its place. Every expected number is read from the chart's own payload (the API), not written here: "computed, not a published value".
import { readFileSync } from 'node:fs';
import type { Locator, Page, Response } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';

/** Every API read of a chart is as of this day, so the picture does not move with the clock. */
const AS_OF = '2026-06-15';
/** The probe of mm-5a-status 7.4 (the Vedic specs'): 1990-01-15 12:00 IST at Ayodhya (a coordinate pair, not a person's place). */
const PROBE = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 },
} as const;
const SECRET = /Priya|Ayodhya|26\.79|82\.19|1990-01|Asia\/Kolkata|\+05:30/;

const PICTURE = /^Picture and table$/;
const NORTH = /^North Indian/;
const SOUTH = /^South Indian/;
const SAVE = /Save as a picture/;
const DIALOG = /Save this chart as a picture/;

const charts = (page: Page) => page.locator('#birth-charts');
const panel = (page: Page) => charts(page).getByRole('tabpanel');
const figure = (page: Page) => panel(page).locator('figure');
const dialog = (page: Page) => page.getByRole('dialog', { name: DIALOG });
const select = (page: Page) => panel(page).getByRole('combobox', { name: 'Division', exact: true });

interface VargaRow {
  varga: number;
  lagna: string | null;
  grahas: Record<string, string>;
}
interface VdPayload {
  grahas: { body: string; rashi: string }[];
  lagna: { status: string };
  labels: { rashi: Record<string, string>; vargas?: Record<string, string> };
  vargas?: { status: string; rows?: VargaRow[] };
}
const payloadOf = async (diary: Diary, id: string) => {
  const all = await diary.get<{ charts: { provider_id: string; payload: VdPayload }[] }>(
    `/api/entities/${id}/charts?as_of=${AS_OF}`,
  );
  return all.charts.find((c) => c.provider_id === 'vedic')?.payload as VdPayload;
};
/** The rashi name of a sign key, as the chart names it. */
const rashiName = (p: VdPayload, key: string | null) => (key === null ? '-' : p.labels.rashi[key]);

/** The Vedic person, the system on (the block is off: it is switched on through Settings below). */
async function world(diary: Diary) {
  await diary.send('PATCH', '/api/settings/charts', { vedic: { enabled: true } });
  return person(diary, 'Priya Vedic', { birth: PROBE });
}
async function openVedic(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await charts(page)
    .getByRole('tab', { name: /^Vedic/ })
    .click();
  await expect(panel(page).locator('[data-section="grahas"]')).toBeVisible();
}
async function showPicture(page: Page, layout: RegExp = NORTH) {
  await panel(page).getByRole('radio', { name: PICTURE }).check();
  await panel(page).getByRole('radio', { name: layout }).check();
  await expect(figure(page).locator('[data-mark]').first()).toBeAttached();
}
/** The Divisional charts switch of Settings, set through the page and saved. */
async function switchBlock(page: Page, on: boolean) {
  await openApp(page, '/settings#charts');
  const form = page.getByRole('region', { name: 'Charts', exact: true });
  const sw = form
    .getByRole('group', { name: 'Vedic', exact: true })
    .getByRole('switch', { name: 'Divisional charts', exact: true });
  await expect(sw).toBeVisible();
  if ((await sw.isChecked()) !== on) await sw.click();
  await form.getByRole('button', { name: 'Save: Charts' }).click();
  await expect(page.getByText('Chart settings saved.')).toBeVisible();
}
/** A remembered choice of this device: the key is namespaced by the signed-in account, so it is found by its name. */
const remembered = (page: Page, name: string) =>
  page.evaluate((n) => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) as string;
      if (k === `seshatlas.${n}` || k.endsWith(`:${n}`)) return localStorage.getItem(k);
    }
    return null;
  }, name);
const marksOf = (fig: Locator): Promise<[string, string][]> =>
  fig
    .locator('[data-mark]')
    .evaluateAll((all) =>
      all.map((m) => [m.getAttribute('data-mark') ?? '', m.getAttribute('aria-label') ?? '']),
    ) as Promise<[string, string][]>;
const rowsOf = (scope: Locator) =>
  scope
    .locator('tbody tr')
    .evaluateAll((trs) =>
      trs.map((tr) => Array.from(tr.children, (c) => (c.textContent ?? '').trim())),
    );
const faces = (svg: string) =>
  [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => (m[1] as string).trim());
const recordAnswers = (page: Page) => {
  const answers: Response[] = [];
  page.on('response', (r) => {
    if (r.url().endsWith('/charts/export') && r.request().method() === 'POST') answers.push(r);
  });
  return answers;
};
async function openDialog(page: Page) {
  await charts(page).getByRole('button', { name: SAVE }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator('img')).toHaveAttribute('src', /^blob:/);
  await expect
    .poll(() =>
      dialog(page)
        .locator('img')
        .evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)),
    )
    .toBeGreaterThan(0);
  return dialog(page);
}
/** The file as the dialog saves it, as editable text (outlined letters would make every check for a word pass or fail for nothing). */
async function saveSvg(page: Page) {
  const box = dialog(page);
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    box.getByRole('button', { name: 'Download SVG' }).click(),
  ]);
  return {
    name: download.suggestedFilename(),
    svg: readFileSync(await download.path()).toString('utf8'),
  };
}
const redaction = async (diary: Diary, keepLocations: boolean) => {
  const cur = await diary.get<{ redaction_options: Record<string, unknown> }>('/api/settings');
  await diary.updateSettings({
    redaction_defaults: { clipboard: 'pseudonymize', file: 'pseudonymize' },
    redaction_options: {
      ...cur.redaction_options,
      keep_birth_data: true,
      keep_locations: keepLocations,
      coarsen_dates: null,
    },
  });
};
const exportBody = (chart: string, over: Record<string, unknown> = {}) => ({
  chart,
  format: 'svg',
  theme: 'light',
  header: 'minimal',
  as_of: AS_OF,
  language: 'en',
  options: {},
  text_mode: 'live',
  ...over,
});
const exportsOf = async (diary: Diary, id: string) =>
  (
    await diary.get<{
      left_system: { exports: { destination: string; chart_ref?: Record<string, unknown> }[] };
    }>(`/api/entities/${id}`)
  ).left_system.exports;

test('Settings, the select, the picture and its twin table, the remembered choice, the saved file and the print view: D9 of the probe chart (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const who = await world(diary);

  // The block is off: the tab says so, with the way to switch it on, and the pictures are the birth chart as before.
  await openVedic(page, who.id);
  await showPicture(page);
  await expect(select(page)).toHaveCount(0);
  await expect(panel(page).getByText(/^The divisional charts are switched off/)).toBeVisible();
  await expect(panel(page).getByRole('link', { name: 'Open the chart settings' })).toHaveAttribute(
    'href',
    /\/settings#charts$/,
  );
  const birthChart = await marksOf(figure(page));
  expect(birthChart).toHaveLength(12);

  // Settings switches the block on (the real form, saved).
  await switchBlock(page, true);
  const p = await payloadOf(diary, who.id);
  expect(p.vargas?.status).toBe('ok');
  const rows = p.vargas?.rows ?? [];
  expect(rows).toHaveLength(16);
  const d9 = rows.find((r) => r.varga === 9) as VargaRow;
  expect(p.lagna.status).toBe('ok');

  await openVedic(page, who.id);
  await showPicture(page);
  await expect(panel(page).getByText(/^The divisional charts are switched off/)).toHaveCount(0);
  // The select lists the divisions the chart holds, d1 first, named as the chart names them.
  const labels = rows.map(
    (r) => `D${r.varga}${p.labels.vargas?.[r.varga] ? `, ${p.labels.vargas[r.varga]}` : ''}`,
  );
  expect(await select(page).locator('option').allTextContents()).toEqual(labels);
  expect(labels[0]).toBe('D1, Rashi');
  await expect(select(page)).toHaveValue('d1');
  // D1 is the picture it was.
  expect(await marksOf(figure(page))).toEqual(birthChart);
  expect(await serious(page), 'axe, the select idle').toEqual([]);

  // D9: the caption, the boxes and the twin table are the block's row.
  await select(page).selectOption({ label: 'D9, Navamsa' });
  await expect(figure(page).locator('figcaption')).toContainText(
    /^Division D9, Navamsa\. North Indian chart/,
  );
  const north = await marksOf(figure(page));
  expect(north).toHaveLength(12);
  expect(north).not.toEqual(birthChart);
  // North counts the houses from the division's own Ascendant: house 1 is that sign.
  expect(north[0]?.[1]).toBe(
    `House 1, sign ${Object.keys(p.labels.rashi).indexOf(d9.lagna as string) + 1}, ${rashiName(p, d9.lagna)}: Ascendant${Object.entries(
      d9.grahas,
    )
      .filter(([, k]) => k === d9.lagna)
      .map(([g]) => `, ${g[0]?.toUpperCase()}${g.slice(1)}`)
      .join('')}`,
  );
  const twin = panel(page).locator('[data-section="division"]');
  await expect(twin.locator('h4')).toHaveText('Division D9, Navamsa');
  expect(await rowsOf(twin)).toEqual([
    ['Ascendant', rashiName(p, d9.lagna)],
    ...p.grahas.map((g) => [
      g.body[0]?.toUpperCase() + g.body.slice(1),
      rashiName(p, d9.grahas[g.body] as string),
    ]),
  ]);
  // The boxes hold the grahas of the row (South: the fixed signs).
  await panel(page).getByRole('radio', { name: SOUTH }).check();
  const south = await marksOf(figure(page));
  for (const [sign, key] of Object.keys(p.labels.rashi).entries()) {
    const held = Object.entries(d9.grahas)
      .filter(([, k]) => k === key)
      .map(([g]) => g[0]?.toUpperCase() + g.slice(1))
      .sort();
    const label = south[sign]?.[1] ?? '';
    const shown = (label.split(': ')[1] ?? '')
      .split(', ')
      .filter((n) => n && n !== 'no grahas' && n !== 'Ascendant')
      .sort();
    expect(shown, `sign ${sign + 1}`).toEqual(held);
    expect(label.includes('Ascendant'), `Ascendant in sign ${sign + 1}`).toBe(key === d9.lagna);
  }
  // The choice is remembered on this device, and comes back after a reload.
  expect(await remembered(page, 'charts.vedic.division')).toBe('d9');
  await page.reload();
  await charts(page)
    .getByRole('tab', { name: /^Vedic/ })
    .click();
  await expect(select(page)).toHaveValue('d9');
  await expect(figure(page).locator('figcaption')).toContainText(/^Division D9, Navamsa\./);

  // The print address names it, and the print view draws it.
  const print = panel(page).getByRole('link', { name: 'Print view' });
  await expect(print).toHaveAttribute('href', /[?&]layout=south&division=d9(&|$)/);
  const href = (await print.getAttribute('href')) as string;
  await page.goto(href);
  await expect(page.locator('main svg.scene').first()).toBeAttached();
  await expect(page.locator('main figure figcaption')).toContainText(/^Division D9, Navamsa\./);
  await expect(page.locator('main').getByRole('combobox')).toHaveCount(0);

  // Save as a picture: the request carries the option, the file says the division and holds the Ascendant while the place may leave.
  await openVedic(page, who.id);
  const answers = recordAnswers(page);
  await openDialog(page);
  expect(answers.at(-1)?.request().postDataJSON()).toMatchObject({
    chart: 'vedic-south',
    options: { density: 'labelled', division: 'd9' },
  });
  const file = await saveSvg(page);
  expect(file.name).toMatch(/^seshatlas-vedic-south-2026-\d\d-\d\d-[0-9a-f]{6}\.svg$/);
  const words = faces(file.svg);
  expect(words).toContain('Division D9, Navamsa');
  expect(words).toContain('Asc');
  expect(file.svg).toMatch(/<title[^>]*>[^<]*Division D9, Navamsa/);
  expect(file.svg).not.toMatch(SECRET);
  await page.keyboard.press('Escape');
  // The record names the picture and no option, as for every other option.
  const record = (await exportsOf(diary, who.id)).at(-1);
  expect(record?.chart_ref).toMatchObject({ view: 'vedic-south' });
  // (a hash holds hex letters, so the division is looked for as a word, not as the two characters)
  expect(JSON.stringify(record)).not.toMatch(/division|"d9"|Navamsa/i);
});

test('where the birth place may not leave: the file of a division has no Ascendant mark and no place, South is drawn, North is greyed with its reason and a direct request for it is refused (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const who = await world(diary);
  await diary.send('PATCH', '/api/settings/charts', { vedic: { vargas: true } });
  await redaction(diary, false);
  await openVedic(page, who.id);
  await showPicture(page, SOUTH);
  await select(page).selectOption({ label: 'D9, Navamsa' });
  // The page is the owner's own screen: it still draws the Ascendant.
  await expect(figure(page).locator('svg.scene')).toContainText('Asc');
  const answers = recordAnswers(page);
  const box = await openDialog(page);
  // The dialog opens on the South picture, North is greyed with the reason.
  await expect(box.getByRole('radio', { name: 'Vedic, South Indian layout' })).toBeChecked();
  await expect(box.getByRole('radio', { name: 'Vedic, North Indian layout' })).toBeDisabled();
  expect(answers.at(-1)?.request().postDataJSON()).toMatchObject({
    chart: 'vedic-south',
    options: { division: 'd9' },
  });
  const file = await saveSvg(page);
  const words = faces(file.svg);
  expect(words).toContain('Division D9, Navamsa');
  // The nine grahas are there, the Ascendant and the place are not.
  for (const g of ['Su', 'Mo', 'Ma', 'Me', 'Ju', 'Ve', 'Sa', 'Ra', 'Ke'])
    expect(words).toContain(g);
  expect(words).not.toContain('Asc');
  expect(file.svg).not.toContain('<g id="angles">');
  expect(file.svg).not.toMatch(/Ascendant/);
  expect(file.svg).not.toMatch(SECRET);
  await page.keyboard.press('Escape');

  // Direct requests: North is refused for the place, in words that hold nothing of the person; a division the chart holds is drawn for South.
  const north = await diary.raw(
    'POST',
    `/api/entities/${who.id}/charts/export`,
    exportBody('vedic-north', { options: { division: 'd9' } }),
  );
  expect(north.status()).toBe(422);
  const refusal = await north.text();
  expect(refusal).toContain('CHART_NEEDS_PLACE');
  expect(refusal).not.toMatch(/Priya|Ayodhya|d9|D9/);
  // The same file whoever the place belongs to: nothing of it is in the picture.
  const other = await person(diary, 'Other Place', {
    birth: { ...PROBE, location: { name: 'Reykjavik', lat: 64.15, lon: -21.9 } },
  });
  // (One at a time: the route makes one picture per process at once.)
  const preview = async (id: string) =>
    (
      await diary.raw(
        'POST',
        `/api/entities/${id}/charts/export`,
        exportBody('vedic-south', { options: { division: 'd9' }, preview: true }),
      )
    ).text();
  const a = await preview(who.id);
  const b = await preview(other.id);
  expect(a).toBe(b);
});

test('a division the chart does not hold is a sentence and a typed refusal, never the birth chart: the block switched off after d9 was remembered, an address that names d9, and a value that is not a division', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const who = await world(diary);
  await diary.send('PATCH', '/api/settings/charts', { vedic: { vargas: true } });
  await openVedic(page, who.id);
  await showPicture(page);
  await select(page).selectOption({ label: 'D9, Navamsa' });
  await expect(figure(page).locator('figcaption')).toContainText(/^Division D9/);
  const printWith = (await panel(page)
    .getByRole('link', { name: 'Print view' })
    .getAttribute('href')) as string;
  expect(printWith).toContain('division=d9');

  // Switched off (through Settings): the choice is still remembered, the select is gone and the picture is the birth chart: nothing is stuck.
  await switchBlock(page, false);
  await openVedic(page, who.id);
  expect(await remembered(page, 'charts.vedic.division')).toBe('d9');
  await expect(select(page)).toHaveCount(0);
  await expect(panel(page).getByText(/^The divisional charts are switched off/)).toBeVisible();
  await expect(figure(page).locator('figcaption')).not.toContainText(/Division/);
  await expect(panel(page).locator('[data-section="division"]')).toHaveCount(0);
  // The address that names it says why and draws nothing in its place.
  await page.goto(printWith);
  await expect(
    page.locator('main').getByText(/^The divisional charts are switched off/),
  ).toBeVisible();
  await expect(page.locator('main svg.scene')).toHaveCount(0);
  // The file is refused with a typed finding at the option, with the fixed sentence.
  const off = await diary.raw(
    'POST',
    `/api/entities/${who.id}/charts/export`,
    exportBody('vedic-south', { options: { division: 'd9' } }),
  );
  expect(off.status()).toBe(422);
  const json = (await off.json()) as { errors?: { code: string; pointer?: string }[] };
  expect(json.errors?.[0]).toMatchObject({
    code: 'CHART_DIVISION_NOT_HELD',
    pointer: '/body/options/division',
  });
  // The birth chart is still a file, block or no block; a word that is not a division is refused by the schema.
  const d1 = await diary.raw(
    'POST',
    `/api/entities/${who.id}/charts/export`,
    exportBody('vedic-south', { options: { division: 'd1' }, preview: true }),
  );
  expect(d1.status()).toBe(200);
  const held = await diary.raw(
    'POST',
    `/api/entities/${who.id}/charts/export`,
    exportBody('vedic-south', { options: { division: 'd5' } }),
  );
  expect(held.status()).toBe(422);
  const other = await diary.raw(
    'POST',
    `/api/entities/${who.id}/charts/export`,
    exportBody('vedic-dasha', { options: { division: 'd9' } }),
  );
  expect(other.status()).toBe(422);
  expect(await other.text()).toContain('CHART_OPTION_NOT_FOR_CHART');
  expect(await exportsOf(diary, who.id)).toHaveLength(0);
});

test('on a phone (390 px): the select, the picture of D9, the twin table, the dialog and the print view have no sideways scroll of the page', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const who = await world(diary);
  await diary.send('PATCH', '/api/settings/charts', { vedic: { vargas: true } });
  await page.setViewportSize({ width: 390, height: 844 });
  const withinScreen = async (el: Locator) => {
    const b = await el.boundingBox();
    return b !== null && b.x >= -1 && b.x + b.width <= 391;
  };
  await openVedic(page, who.id);
  expect.soft(await fitsWidth(page), 'the table').toBe(true);
  await showPicture(page);
  await expect(select(page)).toBeVisible();
  expect.soft(await fitsWidth(page), 'the picture and the select').toBe(true);
  await select(page).selectOption({ label: 'D60, Shashtiamsa' });
  await expect(figure(page).locator('figcaption')).toContainText(/^Division D60, Shashtiamsa\./);
  expect.soft(await fitsWidth(page), 'D60').toBe(true);
  expect.soft(await withinScreen(figure(page)), 'the picture').toBe(true);
  expect.soft(await withinScreen(select(page)), 'the select').toBe(true);
  expect
    .soft(await withinScreen(panel(page).locator('[data-section="division"]')), 'the twin table')
    .toBe(true);
  const box = await openDialog(page);
  expect.soft((await box.boundingBox())?.width, 'the dialog').toBeLessThanOrEqual(390);
  expect.soft(await fitsWidth(page), 'the dialog').toBe(true);
  await page.keyboard.press('Escape');
  const href = (await panel(page)
    .getByRole('link', { name: 'Print view' })
    .getAttribute('href')) as string;
  expect(href).toContain('division=d60');
  await page.goto(href);
  await expect(page.locator('main svg.scene').first()).toBeAttached();
  expect.soft(await fitsWidth(page), 'the print view').toBe(true);
});
