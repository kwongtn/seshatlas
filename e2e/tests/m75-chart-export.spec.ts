// M7.5b: "Save as a picture" in a real browser (ADR-0073). The preview is the exact bytes in an <img src="blob:...">; Download
// saves a file through the browser's download event, and only then is a record written ("What has left the system" lists it).
// The file is checked as a stranger would read it: no script, no link, no data-* attribute, not the person's name, not the
// birth date or time. A person whose birth place may not leave gets the planets-only wheel and a greyed-out full header; a
// client who has not allowed exports gets the reason and the way to fix it, and no file. axe in both themes and languages.
// Since M7.6 the default text is drawn as shapes (a file has no words to grep), so the planets-only check asks for editable text,
// where the words of the matrix can still be read; the SVG and PNG choices are in m76b-chart-export-formats.spec.ts.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { still } from '../harness/m61.js';

const NAME = 'Mira Chart';
// What the matrix of ADR-0071 forbids in a file with this person's header-free picture (2000-08-16 04:00, Kuala Lumpur).
const BIRTH_TEXT = /2000-08-16|2000-8-16|2000年|04:00/;

const charts = (page: Page) => page.locator('#birth-charts');
const dialog = (page: Page) =>
  page.getByRole('dialog', { name: /Save this chart as a picture|把这张盘存成图片/ });
async function openPicture(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await charts(page)
    .getByRole('tab', { name: /Western natal|西方本命盘/ })
    .click();
  const trigger = charts(page).getByRole('button', { name: /Save as a picture|另存为图片/ });
  await trigger.click();
  await expect(dialog(page)).toBeVisible();
  return trigger;
}
/** The preview has decoded: the <img> shows a picture of some size. */
const decoded = (page: Page) =>
  expect
    .poll(() =>
      dialog(page)
        .locator('img')
        .evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)),
    )
    .toBeGreaterThan(0);

const keepBirthButNotPlaces = (diary: Diary) =>
  diary.updateSettings({
    redaction_defaults: { clipboard: 'none', file: 'pseudonymize' },
    redaction_options: {
      keep_birth_data: true,
      keep_locations: false,
      coarsen_dates: null,
      redact_unlinked_names: true,
    },
  });

test('a picture of the wheel: preview, choose the label header, download the file, find the record', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const mira = await person(diary, NAME);
  const trigger = await openPicture(page, mira.id);
  const box = dialog(page);

  // The preview is the route's bytes in a blob image; its text description is the dialog's, never a name.
  await decoded(page);
  await expect(box.locator('img')).toHaveAttribute('src', /^blob:/);
  expect(await box.locator('img').getAttribute('alt')).not.toMatch(/Mira/);
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  // Looking at a preview left nothing behind.
  const before = await diary.get<{ left_system: { exports: unknown[] } }>(
    `/api/entities/${mira.id}`,
  );
  expect(before.left_system.exports).toHaveLength(0);

  // A change asks again; the picture follows.
  await box.getByRole('radio', { name: /^With label/ }).check();
  await box.getByRole('radio', { name: /^Dark/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  await expect(box.getByRole('button', { name: 'Download SVG' })).toBeEnabled();

  // The file, through the browser's download event.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    box.getByRole('button', { name: 'Download SVG' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^seshatlas-western-wheel-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.svg$/,
  );
  const path = await download.path();
  const svg = readFileSync(path, 'utf8');
  expect(svg).toMatch(/^<svg\b/);
  for (const [what, re] of [
    ['a script', /<script/i],
    ['a link', /href/i],
    ['a data attribute', /\sdata-/],
    ['an event handler', /\son[a-z]+\s*=/i],
    ['metadata', /<metadata/i],
    ['an image', /<image|<foreignObject/i],
    ['the name', /Mira/],
    ['the birth date or time', BIRTH_TEXT],
    ['the birth place', /Kuala/],
    ['a coordinate of the place', /3\.139|101\.68/],
  ] as const)
    expect(svg, what).not.toMatch(re);
  // A stranger's browser draws these very bytes.
  const size = await page.evaluate(async (bytes) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/svg+xml' }));
    const img = new Image();
    img.src = url;
    await img.decode();
    URL.revokeObjectURL(url);
    return img.naturalWidth;
  }, svg);
  expect(size).toBeGreaterThan(0);

  // The dialog closed, focus came back to the button, and the toast says where the record is.
  await expect(box).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page.getByText(/^Saved seshatlas-western-wheel-/)).toBeVisible();

  // "What has left the system": one new record, worded as a saved file with the choices and nothing else.
  const left = page.getByRole('region', { name: 'What has left the system about this entry' });
  await expect(left.getByText('Saved as an SVG file')).toBeVisible();
  await expect(
    left.getByText(
      /^Western wheel, dark colours, header with label, read as of [A-Z][a-z]{2} \d{1,2}, \d{4}$/,
    ),
  ).toBeVisible();
  const after = await diary.get<{ left_system: { exports: { destination: string }[] } }>(
    `/api/entities/${mira.id}`,
  );
  expect(after.left_system.exports.map((r) => r.destination)).toEqual(['file']);
});

test('Esc closes the dialog without a record and focus returns to the button', async ({
  page,
  diary,
}) => {
  const mira = await person(diary, NAME);
  const trigger = await openPicture(page, mira.id);
  await decoded(page);
  // focus moved in, onto the first choice: since the counts grid (MM.D wave 3) the Western tab offers two pictures, so the first group is the picker
  await expect(dialog(page).getByRole('radio', { name: 'Western wheel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(trigger).toBeFocused();
  const detail = await diary.get<{ left_system: { exports: unknown[] } }>(
    `/api/entities/${mira.id}`,
  );
  expect(detail.left_system.exports).toHaveLength(0);
});

test('where the birth place may not leave: the full header is greyed out with why, and the file is the planets-only wheel', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await keepBirthButNotPlaces(diary);
  const mira = await person(diary, NAME);
  await openPicture(page, mira.id);
  const box = dialog(page);
  await decoded(page);
  const full = box.getByRole('radio', { name: /^Full/ });
  await expect(full).toBeDisabled();
  await expect(box.getByText(/The full header writes the birth place/)).toBeVisible();
  await expect(box.getByRole('link', { name: 'Privacy settings' }).first()).toHaveAttribute(
    'href',
    /\/settings#privacy$/,
  );
  await expect(box.getByText(/the file shows the planets only/)).toBeVisible();
  await expect(box.getByText(/The Ascendant and the Midheaven are in the picture/)).toHaveCount(0);

  // Editable text, so the file's words can be read: outlined letters would make every grep below pass for nothing.
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    box.getByRole('button', { name: 'Download SVG' }).click(),
  ]);
  const svg = readFileSync(await download.path(), 'utf8');
  expect(svg).not.toContain('<g id="houses">');
  expect(svg).not.toContain('<g id="angles">');
  expect(svg).toContain('The birth place is not part of this picture.');
  expect(svg).not.toMatch(/\b(Asc|MC)\b|Ascendant|Midheaven/);
  expect(svg).not.toMatch(/\sdata-|<script|href/);
});

test('a client who has not allowed exports gets the reason and the way to fix it, and no file', async ({
  page,
  diary,
}) => {
  const client = await person(diary, 'Kit Client', { is_client: true });
  await openPicture(page, client.id);
  const box = dialog(page);
  const alert = box.getByRole('alert');
  await expect(alert).toContainText('Kit Client has not allowed exports');
  await expect(alert.getByRole('link', { name: 'Open the consent form' })).toBeVisible();
  await expect(box.locator('img')).toHaveCount(0);
  await expect(box.getByRole('button', { name: 'Download SVG' })).toBeDisabled();
  await still(box);
  expect(await serious(page)).toEqual([]);
  const detail = await diary.get<{ left_system: { exports: unknown[] } }>(
    `/api/entities/${client.id}`,
  );
  expect(detail.left_system.exports).toHaveLength(0);
});

test('on a phone the controls stack, the page does not scroll sideways and the buttons are reachable', async ({
  page,
  diary,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mira = await person(diary, NAME);
  await openPicture(page, mira.id);
  await decoded(page);
  const box = dialog(page);
  expect(await fitsWidth(page)).toBe(true);
  const rect = await box.boundingBox();
  expect(rect?.width).toBeLessThanOrEqual(390);
  await box.getByRole('button', { name: 'Download SVG' }).scrollIntoViewIfNeeded();
  await expect(box.getByRole('button', { name: 'Download SVG' })).toBeInViewport();
  const controls = await box.getByRole('radio', { name: /^Minimal/ }).boundingBox();
  const preview = await box.locator('img').boundingBox();
  expect((preview?.y ?? 0) > (controls?.y ?? 0)).toBe(true); // stacked: the preview is under the controls
});

for (const [locale, scheme] of [
  ['en', 'light'],
  ['en', 'dark'],
  ['zh-CN', 'light'],
  ['zh-CN', 'dark'],
] as const) {
  test(`the dialog passes axe, open and with the place held back (${locale}, ${scheme})`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    await diary.updateSettings({ ui_locale: locale });
    await page.emulateMedia({ colorScheme: scheme });
    const mira = await person(diary, NAME);
    await openApp(page, `/entities/${mira.id}`);
    await charts(page)
      .getByRole('tab', { name: /Western natal|西方本命盘/ })
      .click();
    await charts(page)
      .getByRole('button', { name: /Save as a picture|另存为图片/ })
      .click();
    await decoded(page);
    await still(dialog(page));
    expect.soft(await serious(page), `open (${locale}, ${scheme})`).toEqual([]);
    // The PNG options (size, background) are on screen instead of the text choice.
    await dialog(page).getByRole('radio', { name: 'PNG' }).check();
    await expect(dialog(page).getByRole('radio', { name: /Transparent|透明/ })).toBeVisible();
    await decoded(page);
    await still(dialog(page));
    expect.soft(await serious(page), `PNG options (${locale}, ${scheme})`).toEqual([]);
    await page.keyboard.press('Escape');
    await keepBirthButNotPlaces(diary);
    await page.reload();
    await charts(page)
      .getByRole('tab', { name: /Western natal|西方本命盘/ })
      .click();
    await charts(page)
      .getByRole('button', { name: /Save as a picture|另存为图片/ })
      .click();
    await decoded(page);
    await still(dialog(page));
    expect.soft(await serious(page), `planets only (${locale}, ${scheme})`).toEqual([]);
  });
}
