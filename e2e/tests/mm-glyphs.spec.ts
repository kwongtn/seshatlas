// The glyph sets of the Mesoamerican tab in the browser (the pictures beside the Maya day signs): the built-in set by default (the
// Tzolk'in row and the Calendar Round of 2012-12-21 = 4 Ajaw, never the Aztec day), "No glyphs" through the select, a person's own set
// (a folder under `<data dir>/glyph-sets/`, written here with synthetic art only) listed, drawn, credited and left alone by the dark
// theme when its art is coloured, hostile sets never listed or served, a set removed from the folder, the keyboard, a phone and axe,
// what the server logs, and no glyph request while the system is off. The glyph is decoration: no text says what a sign means (P2).
import { mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { BORN, person } from '../harness/m6.js';
import type { Server } from '../harness/server.js';
import { animationsDone } from '../harness/ui.js';

/** 2012-12-21 in the owner's zone: 4 Ajaw 3 K'ank'in under 584283 (SPEC §12.9). */
const FIXTURE = { ...BORN, datetime: '2012-12-21T10:00:00+08:00' } as const;

const section = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const mmTab = (page: Page) => section(page).getByRole('tab', { name: /^Mesoamerican calendars/ });
const panel = (page: Page) => section(page).getByRole('tabpanel');
const block = (page: Page, key: string) => panel(page).locator(`[data-section="${key}"]`);
const charts = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const SAVED = 'Chart settings saved. Charts are recalculated when you open them.';

/** The select of Settings > Charts > Mesoamerican, and its options' labels. */
const glyphSelect = (page: Page) => charts(page).getByRole('combobox', { name: 'Day-sign glyphs' });
const BUILTIN = 'Built-in set (Wikimedia Commons, public domain)';
const NONE = 'No glyphs';
const GONE = 'Not found (the set was removed)';
const BUILTIN_SRC = '/glyphs/mesoamerican-daysign/tzolkin-ajaw.svg';
const BUILTIN_CREDIT =
  'Glyphs: Maya day signs (Wikimedia Commons, public domain). Public domain. Drawings by Ekwoman on Wikimedia Commons.';

const mesoamerican = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { mesoamerican: body });
const on = (diary: Diary) => mesoamerican(diary, { enabled: true });
/** The stored display option: absent = the built-in set, `none`, or a set id. */
const stored = async (diary: Diary) =>
  (await diary.get<{ mesoamerican: { glyph_set?: string } }>('/api/settings/charts')).mesoamerican
    .glyph_set;

async function openMm(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await mmTab(page).click();
  await expect(mmTab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(
    block(page, 'calendar_round').getByRole('row', { name: "Tzolk'in 4 Ajaw" }),
  ).toBeVisible();
}

async function openSettings(page: Page) {
  await openApp(page, '/settings#charts');
  await expect(glyphSelect(page)).toBeVisible();
}

/** Choose a glyph set through the select and Save. */
async function pick(page: Page, label: string) {
  await glyphSelect(page).selectOption({ label });
  await charts(page).getByRole('button', { name: 'Save: Charts' }).click();
  await expect(page.getByText(SAVED)).toBeVisible();
}

/** A picture is drawn: scrolled into view (they are lazy) and decoded. */
async function loaded(img: Locator) {
  await img.scrollIntoViewIfNeeded();
  await expect
    .poll(() => img.evaluate((e: HTMLImageElement) => (e.complete ? e.naturalWidth : 0)))
    .toBeGreaterThan(0);
}
const filterOf = (img: Locator) => img.evaluate((e) => getComputedStyle(e).filter);
const plain = (s: string | null) => (s ?? '').replace(/\s+/g, '');

// ---- synthetic glyph art, built here: nothing of any real set is used ----

/** An 8 x 8 truecolour PNG of one colour (signature, IHDR, IDAT, IEND). */
function png(r: number, g: number, b: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(8, 0);
  ihdr.writeUInt32BE(8, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array(8).fill([r, g, b]).flat())]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(Array(8).fill(row)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const PNG = png(200, 30, 30);
const SAFE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 8 8"><rect width="8" height="8" fill="#c81e1e"/></svg>';
const HOSTILE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><script>window.__pwned = 1</script><rect width="8" height="8"/></svg>';

/** The pack's twenty glyph keys, in the Tzolk'in order (`packages/packs/methods/mesoamerican-default/day-signs.yaml`). */
const KEYS = [
  'imix',
  'ik',
  'akbal',
  'kan',
  'chikchan',
  'kimi',
  'manik',
  'lamat',
  'muluk',
  'ok',
  'chuwen',
  'eb',
  'ben',
  'ix',
  'men',
  'kib',
  'kaban',
  'etznab',
  'kawak',
  'ajaw',
].map((k) => `tzolkin-${k}`);

interface SetSpec {
  /** The folder name. */
  id: string;
  /** The manifest's id when it should differ from the folder (a hostile set). */
  manifestId?: string;
  name?: string;
  licence?: string;
  attribution?: string;
  monochrome?: boolean;
  /** A key's file name and bytes, in place of `<key>.png` with the red PNG. */
  files?: Record<string, readonly [name: string, bytes: Buffer | string]>;
  /** Pad the folder with plain files to this many entries in all. */
  entries?: number;
}

const GOOD = {
  id: 'zq-good',
  name: 'Zq Synthetic Set',
  licence: 'CC0-1.0',
  attribution: 'Synthetic test art, made in the test.',
} as const satisfies SetSpec;
const dirOf = (server: Server, id: string) => join(server.dataDir, 'glyph-sets', id);

/** Writes a glyph set folder into the running server's data directory (the sets are read on each request). */
async function writeSet(server: Server, s: SetSpec): Promise<string> {
  const dir = dirOf(server, s.id);
  await mkdir(dir, { recursive: true });
  const glyphs: string[] = [];
  for (const key of KEYS) {
    const [name, bytes] = s.files?.[key] ?? [`${key}.png`, PNG];
    await writeFile(join(dir, name), bytes);
    glyphs.push(`  ${key}: ${name}`);
  }
  // A JSON string is a YAML double-quoted scalar.
  const q = (v: string) => JSON.stringify(v);
  await writeFile(
    join(dir, 'set.yaml'),
    [
      `id: ${s.manifestId ?? s.id}`,
      `name: ${q(s.name ?? GOOD.name)}`,
      'adapter: mesoamerican',
      'kind: tzolkin-day-signs',
      `licence: ${q(s.licence ?? GOOD.licence)}`,
      `attribution: ${q(s.attribution ?? GOOD.attribution)}`,
      `monochrome: ${s.monochrome ?? false}`,
      'glyphs:',
      ...glyphs,
      '',
    ].join('\n'),
  );
  for (let i = 0; i < (s.entries ?? 0) - (KEYS.length + 1); i++)
    await writeFile(join(dir, `pad-${i}.txt`), 'x');
  return dir;
}

/**
 * The four shapes of a set that must never be listed or served, each valid but for one defect: a script in an SVG, an id in the
 * manifest that is not the folder's, 41 entries, and a file that is a symlink to a real image outside the folder. Returns their ids
 * (only Windows may lack symlinks, and skips that one).
 */
async function writeHostileSets(server: Server): Promise<string[]> {
  await writeSet(server, {
    ...GOOD,
    id: 'zq-script',
    files: { 'tzolkin-imix': ['tzolkin-imix.svg', HOSTILE_SVG] },
  });
  await writeSet(server, { ...GOOD, id: 'zq-mismatch', manifestId: 'zq-other' });
  await writeSet(server, { ...GOOD, id: 'zq-crowd', entries: 41 });
  const ids = ['zq-script', 'zq-mismatch', 'zq-crowd'];
  await writeFile(join(server.dataDir, 'outside.png'), PNG);
  const dir = await writeSet(server, { ...GOOD, id: 'zq-link' });
  try {
    await rm(join(dir, 'tzolkin-ajaw.png'));
    await symlink(join(server.dataDir, 'outside.png'), join(dir, 'tzolkin-ajaw.png'));
    ids.push('zq-link');
  } catch (e) {
    if (process.platform !== 'win32') throw e;
    test.info().annotations.push({ type: 'skipped', description: 'no symlinks on this platform' });
    await rm(dir, { recursive: true, force: true });
  }
  return ids;
}

interface SetList {
  items: { id: string; name: string; licence: string; monochrome: boolean }[];
}

test('default: no setting shows the built-in set, as decoration, beside the Maya day sign only, with its credit line', async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  expect(await stored(diary)).toBeUndefined();
  await openMm(page, born.id);

  // 4 Ajaw, in the Tzolk'in row and again in the Calendar Round: an <img> of the built-in file, no alt text, hidden from assistive technology.
  for (const key of ['tzolkin', 'calendar_round']) {
    const img = block(page, key).locator('img');
    await expect(img, key).toHaveCount(1);
    await expect(img, key).toHaveAttribute('src', BUILTIN_SRC);
    await expect(img, key).toHaveAttribute('alt', '');
    await expect(img, key).toHaveAttribute('aria-hidden', 'true');
    await loaded(img);
  }
  // Every picture of the tab is decoration, and none is beside the Aztec day (which has other glyphs).
  expect(
    await panel(page)
      .locator('img')
      .evaluateAll((l) =>
        l.every((i) => i.getAttribute('alt') === '' && i.getAttribute('aria-hidden') === 'true'),
      ),
  ).toBe(true);
  await expect(block(page, 'aztec').locator('img')).toHaveCount(0);
  // The row's name is still the text (the picture adds nothing to it).
  await expect(
    block(page, 'calendar_round').getByRole('row', { name: "Tzolk'in 4 Ajaw" }),
  ).toBeVisible();

  // The credit line of the set, under the Tzolk'in table.
  const credit = block(page, 'tzolkin').getByText(BUILTIN_CREDIT, { exact: true });
  await expect(credit).toBeVisible();
  const table = await block(page, 'tzolkin').getByRole('table').boundingBox();
  const line = await credit.boundingBox();
  expect(line?.y ?? 0).toBeGreaterThanOrEqual((table?.y ?? 0) + (table?.height ?? 0) - 1);
  await expect(panel(page).getByText('Glyphs:')).toHaveCount(1);
});

test("'No glyphs' through the select stores `none` and removes every picture and the credit line; the text is otherwise the same", async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  await openMm(page, born.id);
  await expect(block(page, 'tzolkin').locator('img')).toHaveCount(1);
  const withGlyphs = plain((await panel(page).textContent())?.replace(BUILTIN_CREDIT, '') ?? null);

  await openSettings(page);
  await expect(glyphSelect(page)).toHaveValue(''); // the built-in set is the one in use
  await expect(glyphSelect(page).locator('option')).toHaveText([BUILTIN, NONE]);
  await pick(page, NONE);
  expect(await stored(diary)).toBe('none');

  await openMm(page, born.id);
  await expect(panel(page).locator('img')).toHaveCount(0);
  await expect(panel(page)).not.toContainText('Glyphs:');
  expect(plain(await panel(page).textContent())).toBe(withGlyphs);

  // Back to the built-in set: the setting is cleared (null), and the pictures return.
  await openSettings(page);
  await expect(glyphSelect(page)).toHaveValue('none');
  await pick(page, BUILTIN);
  expect(await stored(diary)).toBeUndefined();
  await openMm(page, born.id);
  await expect(block(page, 'tzolkin').locator('img')).toHaveCount(1);
});

test("a person's own set: listed as 'name (licence)', drawn from the server, credited, and the dark theme inverts the one-colour built-in set but not a coloured one", async ({
  page,
  diary,
  server,
}) => {
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  // One safe SVG among the PNGs: each is served as what its bytes are.
  await writeSet(server, { ...GOOD, files: { 'tzolkin-imix': ['tzolkin-imix.svg', SAFE_SVG] } });

  // The built-in set first: one ink colour, so the dark scheme inverts it and the light one does not.
  await openMm(page, born.id);
  const builtin = block(page, 'tzolkin').locator('img');
  await loaded(builtin);
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await filterOf(builtin)).toBe('none');
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await filterOf(builtin)).toBe('invert(1)');
  await page.emulateMedia({ colorScheme: 'light' });

  // The select lists the set with its licence; choosing it saves the id.
  await openSettings(page);
  await expect(glyphSelect(page).locator('option')).toHaveText([
    BUILTIN,
    NONE,
    'Zq Synthetic Set (CC0-1.0)',
  ]);
  await pick(page, 'Zq Synthetic Set (CC0-1.0)');
  expect(await stored(diary)).toBe('zq-good');

  await openMm(page, born.id);
  for (const key of ['tzolkin', 'calendar_round']) {
    const img = block(page, key).locator('img');
    await expect(img, key).toHaveCount(1);
    await expect(img, key).toHaveAttribute('src', '/api/glyph-sets/zq-good/tzolkin-ajaw');
    await expect(img, key).toHaveAttribute('alt', '');
    await expect(img, key).toHaveAttribute('aria-hidden', 'true');
    await loaded(img);
  }
  await expect(block(page, 'aztec').locator('img')).toHaveCount(0);
  await expect(
    block(page, 'tzolkin').getByText(
      'Glyphs: Zq Synthetic Set. CC0-1.0. Synthetic test art, made in the test.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(panel(page).getByText(BUILTIN_CREDIT)).toHaveCount(0);

  // A set that says `monochrome: false` is shown as it is, in the dark scheme too.
  const own = block(page, 'tzolkin').locator('img');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    expect(await filterOf(own), scheme).toBe('none');
  }
  // The route serves each file as its bytes say, whatever its name.
  const ajaw = await diary.raw('GET', '/api/glyph-sets/zq-good/tzolkin-ajaw');
  expect(ajaw.status()).toBe(200);
  expect(ajaw.headers()['content-type']).toBe('image/png');
  expect(
    (await diary.raw('GET', '/api/glyph-sets/zq-good/tzolkin-imix')).headers()['content-type'],
  ).toBe('image/svg+xml');
  // The payload and the stored chart do not know the choice (a display option).
  const row = (
    await diary.get<{ charts: { provider_id: string; payload: unknown }[] }>(
      `/api/entities/${born.id}/charts`,
    )
  ).charts.find((c) => c.provider_id === 'mesoamerican');
  expect(JSON.stringify(row?.payload)).not.toContain('zq-good');
});

test('hostile sets are never offered or served: a script, a symlink, an id that differs from the folder, too many files', async ({
  page,
  diary,
  server,
  request,
}) => {
  await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  await writeSet(server, GOOD);
  await writeSet(server, { ...GOOD, id: 'zq-forty', name: 'Zq Forty Set', entries: 40 }); // the limit itself is fine
  const hostile = await writeHostileSets(server);
  if (process.platform !== 'win32') expect(hostile).toHaveLength(4);

  // The list holds the two valid sets and nothing of the others, in the API and in the select.
  expect((await diary.get<SetList>('/api/glyph-sets')).items.map((i) => i.id)).toEqual([
    'zq-forty',
    'zq-good',
  ]);
  await openSettings(page);
  await expect(glyphSelect(page).locator('option')).toHaveText([
    BUILTIN,
    NONE,
    'Zq Forty Set (CC0-1.0)',
    'Zq Synthetic Set (CC0-1.0)',
  ]);

  // Each refused set answers 404 with the very body of a set that does not exist: nothing says why.
  const nothing = await diary.raw('GET', '/api/glyph-sets/zq-unknown/tzolkin-ajaw');
  expect(nothing.status()).toBe(404);
  const nothingBody = await nothing.text();
  for (const id of hostile) {
    const r = await diary.raw('GET', `/api/glyph-sets/${id}/tzolkin-ajaw`);
    expect(r.status(), id).toBe(404);
    expect(await r.text(), id).toBe(nothingBody);
    expect(r.headers()['content-type'], id).not.toMatch(/^image\//);
  }
  // A key the set does not list is the same plain 404.
  const noKey = await diary.raw('GET', '/api/glyph-sets/zq-good/tzolkin-nothing');
  expect(noKey.status()).toBe(404);
  expect(await noKey.text()).toBe(nothingBody);

  // A valid picture is an inline image that can do nothing but be drawn.
  const ok = await diary.raw('GET', '/api/glyph-sets/zq-good/tzolkin-ajaw');
  expect(ok.status()).toBe(200);
  expect(ok.headers()['content-type']).toBe('image/png');
  expect(ok.headers()['x-content-type-options']).toBe('nosniff');
  expect(ok.headers()['content-security-policy']).toContain('sandbox');
  expect((await ok.body()).equals(PNG)).toBe(true);

  // A session is needed for the list and for a picture.
  expect((await request.get('/api/glyph-sets/zq-good/tzolkin-ajaw')).status()).toBe(401);
  expect((await request.get('/api/glyph-sets')).status()).toBe(401);
});

test('a set removed from the folder: the tab shows no glyphs and no error, and the select names the loss until another is picked', async ({
  page,
  diary,
  server,
}) => {
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  await writeSet(server, GOOD);
  await mesoamerican(diary, { glyph_set: 'zq-good' });
  await openMm(page, born.id);
  await loaded(block(page, 'tzolkin').locator('img'));

  await rm(dirOf(server, 'zq-good'), { recursive: true, force: true });
  await openMm(page, born.id);
  await expect(panel(page).getByText(/Zq Synthetic Set/)).toHaveCount(0);
  await expect(panel(page).locator('img')).toHaveCount(0);
  await expect(panel(page)).not.toContainText('Glyphs:');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(
    block(page, 'calendar_round').getByRole('row', { name: "Tzolk'in 4 Ajaw" }),
  ).toBeVisible();

  // The setting is still the lost id; the select shows it as lost, and nothing else was chosen for the person.
  expect(await stored(diary)).toBe('zq-good');
  await openSettings(page);
  await expect(glyphSelect(page).locator('option')).toHaveText([BUILTIN, NONE, GONE]);
  await expect(glyphSelect(page).locator('option:checked')).toHaveText(GONE);
  // Picking another and saving drops the lost choice.
  await pick(page, BUILTIN);
  expect(await stored(diary)).toBeUndefined();
  await expect(glyphSelect(page).locator('option')).toHaveText([BUILTIN, NONE]);
  await openMm(page, born.id);
  await expect(block(page, 'tzolkin').locator('img')).toHaveCount(1);
});

test('the select works with the keyboard alone, and the tab and the settings row pass axe in light and dark', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(120_000);
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  await writeSet(server, GOOD);

  // The tab with its pictures and credit line.
  await openMm(page, born.id);
  await loaded(block(page, 'tzolkin').locator('img'));
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Mesoamerican tab with glyphs, ${scheme}`).toEqual([]);
  }

  // Tab leads from the K'iche' checkbox to the select; its type-ahead picks an option (on macOS Chromium ArrowDown does not change a
  // closed select); Enter on Save saves it.
  await openSettings(page);
  await charts(page)
    .getByRole('checkbox', { name: "Show the K'iche' name beside the Maya name of a day sign" })
    .focus();
  await page.keyboard.press('Tab');
  await expect(glyphSelect(page)).toBeFocused();
  await page.keyboard.type('No gl');
  await expect(glyphSelect(page)).toHaveValue('none');
  await expect(glyphSelect(page)).toHaveAccessibleDescription(/Display only/);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Settings, glyph select, ${scheme}`).toEqual([]);
  }
  await charts(page).getByRole('button', { name: 'Save: Charts' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await stored(diary)).toBe('none');
  await openMm(page, born.id);
  await expect(panel(page).locator('img')).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the pictures and a long credit line do not make the page scroll sideways, and the tab and the settings row pass axe', async ({
    page,
    diary,
    server,
  }) => {
    test.setTimeout(120_000);
    const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
    await on(diary);
    // The longest name (120) and credit (500) a manifest may hold.
    await writeSet(server, {
      ...GOOD,
      id: 'zq-long',
      name: `Zq ${'Long Synthetic Set '.repeat(7)}`.slice(0, 119).trim(),
      attribution: 'Synthetic test art, made in the test. '.repeat(13).slice(0, 499).trim(),
    });

    for (const choice of [null, 'zq-long']) {
      await mesoamerican(diary, { glyph_set: choice });
      await openMm(page, born.id);
      await loaded(block(page, 'tzolkin').locator('img'));
      await expect(block(page, 'tzolkin').getByText(/^Glyphs: /)).toBeVisible();
      expect(await fitsWidth(page), `tab, ${choice}`).toBe(true);
      expect(
        await panel(page)
          .locator('table')
          .evaluateAll((ts) =>
            ts.every((t) => t.getBoundingClientRect().right <= window.innerWidth),
          ),
      ).toBe(true);
      await animationsDone(page);
      expect(await serious(page), `tab on a phone, ${choice}`).toEqual([]);

      await openSettings(page);
      expect(await fitsWidth(page), `settings, ${choice}`).toBe(true);
      await animationsDone(page);
      expect(await serious(page), `settings on a phone, ${choice}`).toEqual([]);
    }
  });
});

test("privacy: the server log holds no set id, set name, credit or file name of a person's sets", async ({
  page,
  diary,
  server,
}) => {
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  await writeSet(server, GOOD);
  const hostile = await writeHostileSets(server);

  // Choose, draw, ask for each refused set and an unknown one, remove the set and look again.
  await openSettings(page);
  await pick(page, 'Zq Synthetic Set (CC0-1.0)');
  await openMm(page, born.id);
  await loaded(block(page, 'tzolkin').locator('img'));
  for (const id of hostile)
    expect((await diary.raw('GET', `/api/glyph-sets/${id}/tzolkin-ajaw`)).status()).toBe(404);
  expect((await diary.raw('GET', '/api/glyph-sets/zq-unknown/tzolkin-ajaw')).status()).toBe(404);
  await rm(dirOf(server, 'zq-good'), { recursive: true, force: true });
  await openMm(page, born.id);
  await openSettings(page);
  await expect(glyphSelect(page).locator('option:checked')).toHaveText(GONE);
  // One more request, to wait for its line: the log is read from the server's pipe.
  const lines = () => server.logs.filter((l) => l.includes('"/api/settings/charts"')).length;
  const before = lines();
  await diary.get('/api/settings/charts');
  await expect.poll(lines).toBeGreaterThan(before);
  const log = server.logs.join('\n').toLowerCase();
  // The requests for a picture are in the log (so the absence below means something), under a path that names no set or file.
  expect(log).toContain('/api/glyph-sets/:set/:key');
  for (const secret of [
    'zq-',
    'synthetic',
    'cc0-1.0',
    'made in the test',
    'tzolkin-ajaw.png',
    'glyph-sets/zq',
  ])
    expect(log, secret).not.toContain(secret);
  // Nor the set files' own names: the pack keys are in the URL only as `:key`.
  expect(log).not.toMatch(/glyph-sets\/[^:]/);
});

test('switched off again: no glyph request is made on the person page or in Settings', async ({
  page,
  diary,
  server,
}) => {
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await writeSet(server, GOOD);
  await mesoamerican(diary, { enabled: true, glyph_set: 'zq-good' });
  const seen: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (/^\/(glyphs\/|api\/glyph-sets)/.test(path)) seen.push(path);
  });

  // While it is on the requests are made (so the listener means something).
  await openMm(page, born.id);
  await loaded(block(page, 'tzolkin').locator('img'));
  await openSettings(page);
  expect(seen).toContain('/api/glyph-sets/zq-good/tzolkin-ajaw');
  expect(seen).toContain('/api/glyph-sets');

  await mesoamerican(diary, { enabled: false });
  seen.length = 0;
  await openApp(page, `/entities/${born.id}`);
  await expect(section(page).getByRole('tab')).toHaveCount(3);
  await openApp(page, '/settings#charts');
  await expect(
    charts(page).getByRole('switch', { name: 'Show the Mesoamerican calendars' }),
  ).not.toBeChecked();
  await expect(glyphSelect(page)).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  expect(seen).toEqual([]);
});
