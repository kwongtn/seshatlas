// M7.6b: the "Save as a picture" dialog offers SVG or PNG and says how the text is drawn (ADR-0073, ADR-0074), in a real browser.
// A PNG is saved through the browser's download event and read as a stranger would: the signature, the size that was chosen (from
// the file's own header and from a decoder), no metadata chunk, a transparent corner when asked, and a line under "What has left
// the system". An SVG with the default text has no <text> and no font-family (it needs no fonts); a character that cannot be
// drawn is refused with its cause and two buttons, and nothing is written until a file is really saved.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { person } from '../harness/m6.js';
import { still } from '../harness/m61.js';

const NAME = 'Mira Chart';
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// Every chunk that could carry a name, a place, a time or a colour profile; a PNG of ours has none (ADR-0074).
const METADATA_CHUNKS = ['tEXt', 'zTXt', 'iTXt', 'eXIf', 'iCCP', 'tIME'];

const charts = (page: Page) => page.locator('#birth-charts');
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Save this chart as a picture' });
const left = (page: Page) =>
  page.getByRole('region', { name: 'What has left the system about this entry' });
async function openPicture(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await charts(page).getByRole('tab', { name: 'Western natal' }).click();
  await charts(page).getByRole('button', { name: 'Save as a picture' }).click();
  await expect(dialog(page)).toBeVisible();
}
const decoded = (page: Page) =>
  expect
    .poll(() =>
      dialog(page)
        .locator('img')
        .evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)),
    )
    .toBeGreaterThan(0);
const exportsOf = async (diary: Diary, id: string) =>
  (await diary.get<{ left_system: { exports: { destination: string }[] } }>(`/api/entities/${id}`))
    .left_system.exports;

/** The chunk types of a PNG, in order. */
function chunks(bytes: Buffer): string[] {
  const types: string[] = [];
  for (let at = 8; at + 8 <= bytes.length; at += 12 + bytes.readUInt32BE(at))
    types.push(bytes.toString('latin1', at + 4, at + 8));
  return types;
}

test('a PNG: preview, a chosen size and a transparent background, the file is a clean PNG, and the record says so', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const mira = await person(diary, NAME);
  await openPicture(page, mira.id);
  const box = dialog(page);
  await decoded(page);

  // Choosing PNG shows the size and the background and takes the text choice away.
  await box.getByRole('radio', { name: 'PNG' }).check();
  await expect(box.getByRole('radio', { name: 'Medium, 2400 px' })).toBeChecked();
  await expect(box.getByRole('radio', { name: 'Paper colour' })).toBeChecked();
  await expect(box.getByRole('radio', { name: /Editable text/ })).toHaveCount(0);
  await box.getByRole('radio', { name: 'Small, 1200 px' }).check();
  await box.getByRole('radio', { name: 'Transparent' }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  // The preview is the PNG's own bytes in a blob image, and a browser decodes it at the chosen size.
  await decoded(page);
  await expect(box.locator('img')).toHaveAttribute('src', /^blob:/);
  const shown = await box
    .locator('img')
    .evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight));
  expect(shown).toBe(1200);
  expect((await exportsOf(diary, mira.id)).length).toBe(0); // looking wrote nothing

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    box.getByRole('button', { name: 'Download PNG' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^seshatlas-western-wheel-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.png$/,
  );
  const bytes = readFileSync(await download.path());
  expect(bytes.subarray(0, 8).equals(SIGNATURE)).toBe(true);
  // The size from the file's own header: the long side is the size that was chosen.
  const [width, height] = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  expect(Math.max(width, height)).toBe(1200);
  const types = chunks(bytes);
  expect(types[0]).toBe('IHDR');
  expect(types.at(-1)).toBe('IEND');
  for (const type of METADATA_CHUNKS) expect(types, type).not.toContain(type);
  // A browser decodes the very same bytes at the same size, and the corner is clear (transparent).
  const seen = await page.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bin], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(bitmap, 0, 0);
    return {
      width: bitmap.width,
      height: bitmap.height,
      corner: Array.from(ctx?.getImageData(0, 0, 1, 1).data ?? []),
    };
  }, bytes.toString('base64'));
  expect([seen.width, seen.height]).toEqual([width, height]);
  expect(seen.corner[3]).toBe(0);

  // The dialog closed and the record is worded for a picture, with the chart and the choices.
  await expect(box).toBeHidden();
  await expect(left(page).getByText('Saved as a PNG picture')).toBeVisible();
  await expect(
    left(page).getByText(/^Western wheel, light colours, minimal header, read as of /),
  ).toBeVisible();
  expect((await exportsOf(diary, mira.id)).map((r) => r.destination)).toEqual(['file']);

  // The choices are remembered on this device: the dialog opens on them next time.
  await charts(page).getByRole('button', { name: 'Save as a picture' }).click();
  await expect(box.getByRole('radio', { name: 'PNG' })).toBeChecked();
  await expect(box.getByRole('radio', { name: 'Small, 1200 px' })).toBeChecked();
  await expect(box.getByRole('radio', { name: 'Transparent' })).toBeChecked();
});

test('an SVG with the default text is drawn shapes: no <text>, no font-family, still no script, link or name', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const mira = await person(diary, NAME);
  await openPicture(page, mira.id);
  const box = dialog(page);
  await decoded(page);
  await expect(box.getByRole('radio', { name: /^Text drawn as shapes/ })).toBeChecked();
  await box.getByRole('radio', { name: /^With label/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    box.getByRole('button', { name: 'Download SVG' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.svg$/);
  const svg = readFileSync(await download.path(), 'utf8');
  expect(svg).toMatch(/^<svg\b/);
  expect(svg).toContain('<path');
  for (const [what, re] of [
    ['live text', /<text\b/],
    ['a font', /font-family/i],
    ['a script', /<script/i],
    ['a link', /href/i],
    ['a data attribute', /\sdata-/],
    ['the name', /Mira/],
  ] as const)
    expect(svg, what).not.toMatch(re);
  await expect(left(page).getByText('Saved as an SVG file')).toBeVisible();
});

test('a character that cannot be drawn is refused with its cause and two buttons, and nothing is written until a file is saved', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  // Place names may leave, so the full header is allowed; the birth place has a rare character outside the drawn set.
  await diary.updateSettings({
    redaction_defaults: { clipboard: 'none', file: 'none' },
  });
  const rare = await person(diary, NAME, {
    birth: {
      calendar: 'solar',
      datetime: '2000-08-16T04:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
      location: { name: '龘村', lat: 3.139, lon: 101.687 },
    },
  });
  await openPicture(page, rare.id);
  const box = dialog(page);
  await decoded(page);
  await box.getByRole('radio', { name: /^Full/ }).check();
  const alert = box.getByRole('alert');
  await expect(alert).toContainText(
    'The label or the birth place line in the header has a character that cannot be drawn as shapes',
  );
  await expect(alert).toContainText('No picture was made.');
  await expect(box.locator('img')).toHaveCount(0);
  await expect(box.getByRole('button', { name: 'Download SVG' })).toBeDisabled();
  // Not taken for the person: the full header is still chosen, and both ways out are buttons.
  await expect(box.getByRole('radio', { name: /^Full/ })).toBeChecked();
  await expect(alert.getByRole('button', { name: 'Use the short header' })).toBeVisible();
  expect((await exportsOf(diary, rare.id)).length).toBe(0);

  await alert.getByRole('button', { name: 'Use the short header' }).click();
  await expect(box.getByRole('radio', { name: /^Minimal/ })).toBeChecked();
  await expect(box.getByRole('radio', { name: /^Minimal/ })).toBeFocused();
  await decoded(page);
  await expect(box.getByRole('alert')).toHaveCount(0);

  // The other way out: the full header again, then editable text, which a program draws in its own font.
  await box.getByRole('radio', { name: /^Full/ }).check();
  await expect(box.getByRole('alert')).toContainText('cannot be drawn as shapes');
  await box.getByRole('alert').getByRole('button', { name: 'Use editable text' }).click();
  await expect(box.getByRole('radio', { name: /^Editable text/ })).toBeChecked();
  await expect(box.getByRole('radio', { name: /^Full/ })).toBeChecked();
  await decoded(page);
  expect((await exportsOf(diary, rare.id)).length).toBe(0); // refusals and previews wrote nothing

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    box.getByRole('button', { name: 'Download SVG' }).click(),
  ]);
  const svg = readFileSync(await download.path(), 'utf8');
  expect(svg).toContain('<text');
  expect(svg).toContain('龘村'); // the full header says where, in the editable text the person chose
  await expect(left(page).getByText('Saved as an SVG file')).toBeVisible();
  expect((await exportsOf(diary, rare.id)).length).toBe(1);

  // A PNG has no editable text: the refusal there offers the short header only.
  await charts(page).getByRole('button', { name: 'Save as a picture' }).click();
  await box.getByRole('radio', { name: 'PNG' }).check();
  await box.getByRole('radio', { name: /^Full/ }).check();
  await expect(box.getByRole('alert')).toContainText('cannot be drawn as shapes');
  await expect(
    box.getByRole('alert').getByRole('button', { name: 'Use the short header' }),
  ).toBeVisible();
  await expect(
    box.getByRole('alert').getByRole('button', { name: 'Use editable text' }),
  ).toHaveCount(0);
  await still(box);
});
