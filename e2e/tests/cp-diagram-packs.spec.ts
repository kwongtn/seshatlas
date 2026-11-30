// CP-3 (ADR-0134, ADR-0135, SPEC 12.18 and 14.3): diagram packs and a person's own glyph sets in a real browser. An administrator imports each
// of the three example packs (packages/packs/examples/diagram/: our own geometry, CC0) THROUGH Settings: the review shows the credits, the
// sentence "the importer is responsible for having the right to use and store it" and the acknowledgement, and the Import button waits for
// the tick; a member has no import (the server agrees). Installing chooses nothing: the person ticks the picture in Settings, and only then
// does the section "Pictures from imported packs" stand under the chart of the pack's own provider. The figure, its table twin, the credit
// line and the credits; Save as SVG and PNG with the credit line in the footer and the <desc>; the print view; the three gates (consent,
// chart, place) with the pack's typed refusals; a pack switched off between the pick and the save; a phone; the keyboard; axe. A pack with a
// personal-use credit is left out of the mirror (a NOT-SHARED.yaml stub). The own glyph set: upload, review, acknowledgement, the pictures
// beside the Mesoamerican table, replace, findings, delete.
//
// Expected values: the 2012-12-21 Long Count 13.0.0.0.0 is the published fixture of SPEC 12.9; the Kua number, the mansions and the Human
// Design channels are COMPUTED by the repository's own providers, "not published values", and the test names say so.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Locator, Page, Response } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import {
  CREDIT_LINE,
  exampleZip,
  glyphSetZip,
  importDiagram,
  installExample,
  PACKS,
  personalUse,
  setPackEnabled,
  westernPlacePack,
} from '../harness/cp.js';
import { zipDir } from '../harness/data.js';
import { serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { dbRows } from '../harness/m9.js';
import { ephemeris, rows } from '../harness/m61.js';
import { overflowOffenders } from '../harness/m86.js';
import { FIVE, joined } from '../harness/mu.js';
import { FIXTURES } from '../harness/paths.js';
import { newDataDir, removeDir, type Server, seshatctl } from '../harness/server.js';
import { animationsDone } from '../harness/ui.js';

test.use({ serverEnv: FIVE });

const NAME = 'Priya Cycles';
const AS_OF = '2026-06-15';
/** 2012-12-21 (the end of the 13th baktun, SPEC 12.9) in the owner's zone, with a place that a file must not carry. */
const BORN = {
  calendar: 'solar',
  datetime: '2012-12-21T10:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
} as const;
/** Brussels 1992-12-09 00:35: the Human Design vector of the neighbours (a test vector, not a published value). */
const BRUSSELS = {
  calendar: 'solar',
  datetime: '1992-12-09T00:35:00+01:00',
  tz: 'Europe/Brussels',
  time_known: 'exact',
  location: { name: 'Brussels', lat: 50.8467, lon: 4.3525 },
} as const;
const NOT_IN_A_FILE: readonly (readonly [string, RegExp])[] = [
  ['a script', /<script/i],
  ['a link', /href/i],
  ['an event handler', /\son[a-z]+\s*=/i],
  ['an image', /<image|<foreignObject/i],
  ['the name', /Priya|Cycles/],
  ['the birth date or time', /2012-12-21|2012年|10:00/],
  ['the birth place', /Kuala|Lumpur/],
  ['a coordinate of the place', /3\.139|101\.68/],
  ['the zone', /Asia\/|\+08:00/],
];

const SAVE = /Save as a picture|另存为图片/;
const DIALOG = /Save this chart as a picture|把这张盘存成图片/;
const ACK = 'I have read the credits and I take responsibility.';
const RESPONSIBLE = 'The importer is responsible for having the right to use and store it.';
const REVIEW = 'Diagram pack: review before it is installed';
const SECTION = 'Pictures from imported packs';
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const WORDS = [
  'North',
  'Northeast',
  'East',
  'Southeast',
  'South',
  'Southwest',
  'West',
  'Northwest',
];

// ---- places on the pages ----
const charts = (page: Page) => page.locator('#birth-charts');
const tabOf = (page: Page, re: RegExp) => charts(page).getByRole('tab', { name: re });
const FS = /^Feng Shui/;
const MM = /^Mesoamerican calendars/;
const HD = /^Human Design/;
const WEST = /^Western natal/;
const section = (page: Page) => charts(page).getByRole('region', { name: SECTION });
const pic = (page: Page, p: { kind: string }) =>
  section(page).locator(`section.dp[data-kind="${p.kind}"]`);
const dialog = (page: Page) => page.getByRole('dialog', { name: DIALOG });
const left = (page: Page) =>
  page.getByRole('region', { name: 'What has left the system about this entry' });
const picker = (page: Page) => page.getByRole('region', { name: SECTION });
const importing = (page: Page) => page.getByRole('region', { name: 'Import a pack' });
const review = (page: Page) => importing(page).getByRole('region', { name: REVIEW });

/** What a person chose: the kinds of `chart_diagrams` (installing a pack chooses none). */
const choose = (diary: Diary, ...kinds: string[]) =>
  diary.updateSettings({ chart_diagrams: { kinds } });
const chosen = async (diary: Diary) =>
  (await diary.get<{ chart_diagrams?: { kinds: string[] } }>('/api/settings')).chart_diagrams
    ?.kinds ?? [];
const systems = (diary: Diary) =>
  diary.send('PATCH', '/api/settings/charts', {
    feng_shui: { enabled: true },
    mesoamerican: { enabled: true },
    human_design: { enabled: true },
  });

/** Opens the chart of an entity on a tab and waits for the figure of a pack to be drawn there. */
async function openPic(page: Page, id: string, tab: RegExp, p: { kind: string }) {
  await openApp(page, `/entities/${id}`);
  await tabOf(page, tab).click();
  await expect(tabOf(page, tab)).toHaveAttribute('aria-selected', 'true');
  const box = pic(page, p);
  await expect(box.locator('figure svg.scene')).toBeVisible();
  return box;
}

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
const requestExport = (diary: Diary, id: string, body: Record<string, unknown>) =>
  diary.raw('POST', `/api/entities/${id}/charts/export`, body);
const exportsOf = async (diary: Diary, id: string) =>
  (
    await diary.get<{
      left_system: {
        exports: {
          destination: string;
          chart_ref?: { view?: string; pack?: { id: string; version: string; hash?: string } };
        }[];
      };
    }>(`/api/entities/${id}`)
  ).left_system.exports;

/** The audit rows of an action (instance-level events have no user, so the per-person API does not list them; this reads the database). */
const auditOf = (server: Server, action: string) =>
  dbRows<{ target_id: string; details: string }>(
    server,
    'SELECT target_id, details FROM audit_events WHERE action = ? ORDER BY created_at',
    action,
  ).map((r) => ({
    target_id: r.target_id,
    details: JSON.parse(r.details) as Record<string, unknown>,
  }));

/** The words of the footer group of a saved file, its wrapped lines joined with a space. */
const footerOf = (svg: string) =>
  [...(/<g id="footer">([\s\S]*?)<\/g>/.exec(svg)?.[1] ?? '').matchAll(/<text\b[^>]*>([^<]*)</g)]
    .map((m) => m[1])
    .join(' ');

const isPng = (bytes: Buffer) =>
  bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
const chunkTypes = (bytes: Buffer) => {
  const types: string[] = [];
  for (let at = 8; at + 8 <= bytes.length; at += 12 + bytes.readUInt32BE(at))
    types.push(bytes.toString('latin1', at + 4, at + 8));
  return types;
};
const recordAnswers = (page: Page) => {
  const answers: Response[] = [];
  page.on('response', (r) => {
    if (r.url().endsWith('/charts/export') && r.request().method() === 'POST') answers.push(r);
  });
  return answers;
};
async function saved(page: Page, button: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog(page).getByRole('button', { name: button }).click(),
  ]);
  const { readFileSync } = await import('node:fs');
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
}
const decoded = (page: Page) =>
  expect
    .poll(() =>
      dialog(page)
        .locator('img')
        .evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)),
    )
    .toBeGreaterThan(0);
async function openDialog(page: Page, box: Locator) {
  await box.getByRole('button', { name: SAVE }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  return dialog(page);
}

/** The rows of the table twin of a pack's picture. */
const twin = (box: Locator) => box.locator('table.calc');

// =================================================================================================================================
// The import through Settings
// =================================================================================================================================

const CREDITS = {
  eight: [
    [
      'Layout',
      'CC0-1.0',
      'The Seshatlas project',
      'Not given',
      'Layout by the Seshatlas project, CC0',
      'Shared',
    ],
  ],
  maya: [
    [
      'Layout',
      'CC0-1.0',
      'The Seshatlas project',
      'Not given',
      'Layout by the Seshatlas project, CC0',
      'Shared',
    ],
    [
      'Art',
      'CC0-1.0',
      'The Seshatlas project',
      'Not given',
      'Shell drawn by the Seshatlas project, CC0',
      'Shared',
    ],
  ],
  centres: [
    [
      'Layout',
      'CC0-1.0',
      'The Seshatlas project',
      'Not given',
      'Layout by the Seshatlas project, CC0',
      'Shared',
    ],
  ],
} as const;

for (const [key, p, names] of [
  ['eight', PACKS.eight, ['Eight sectors (example)', 'Feng Shui']],
  ['maya', PACKS.maya, ['Long Count numerals (example)', 'Mesoamerican calendars']],
  ['centres', PACKS.centres, ['Nine centres and 36 channels (example)', 'Human Design']],
] as const) {
  test(`an administrator imports ${p.id} through Settings: the review shows the credits, the responsible sentence and the acknowledgement; the Import button waits for the tick; nothing is chosen by installing; the audit event holds the acknowledgement`, async ({
    page,
    diary,
    server,
  }) => {
    test.setTimeout(90_000);
    await openApp(page, '/settings/packs');
    const box = importing(page);
    await box.getByLabel('Pack file (.zip)').setInputFiles({
      name: `${p.dir}.zip`,
      mimeType: 'application/zip',
      buffer: exampleZip(p),
    });
    const panel = review(page);
    await expect(panel).toBeVisible();
    await expect(panel).toContainText(
      `${names[0]} (${p.ref}). It draws the chart of: ${names[1]}.`,
    );
    await expect(panel).toContainText(
      'An import is for the whole server: every account sees this pack in its list. Nobody gets its pictures until they choose them.',
    );
    // The credits, one row each: what, licence, author, source, attribution, use.
    const table = panel.getByRole('table', { name: 'Credits' });
    expect(await rows(table)).toEqual(CREDITS[key].map((r) => [...r]));
    await expect(panel).toContainText(RESPONSIBLE);
    // No P2 note for a pack of our own, and nothing is installed yet.
    await expect(
      panel.getByRole('heading', { name: /note.* on the words of the pack/ }),
    ).toHaveCount(0);
    expect((await diary.get<{ items: unknown[] }>('/api/chart-diagrams')).items).toHaveLength(0);

    // The box is off and the Import button is disabled until it is ticked.
    const ack = panel.getByRole('checkbox', { name: ACK });
    const go = box.getByRole('button', { name: 'Check and install' });
    await expect(ack).not.toBeChecked();
    await expect(go).toBeDisabled();
    if (key === 'eight') {
      // By keyboard alone: Space ticks the box, Enter on the button sends the form.
      await ack.focus();
      await page.keyboard.press('Space');
      await expect(ack).toBeChecked();
      await expect(go).toBeEnabled();
      await page.keyboard.press('Space');
      await expect(go).toBeDisabled();
      await page.keyboard.press('Space');
      await go.focus();
      await page.keyboard.press('Enter');
    } else {
      await ack.check();
      await expect(go).toBeEnabled();
      await go.click();
    }
    await expect(box.getByRole('heading', { name: 'Installed 1 pack' })).toBeVisible();
    await expect(box).toContainText(p.ref);
    await expect(box).toContainText(
      'Nothing is turned on by the import. Each person chooses pictures in Settings, under Charts.',
    );

    // The pack is there for everyone; it is chosen by nobody.
    const listed = await diary.get<{
      items: { id: string; version: string; kinds: { kind: string }[] }[];
    }>('/api/chart-diagrams');
    expect(listed.items.map((i) => [i.id, i.version, i.kinds.map((k) => k.kind)])).toEqual([
      [p.id, '1.0.0', [p.kind]],
    ]);
    expect(await chosen(diary)).toEqual([]);
    // Method packs: its own group, no "Use this one" (the pictures are ticked in Settings, Charts).
    const methods = page.getByRole('region', { name: 'Method packs' });
    await expect(methods).toContainText(
      'Diagram pack pictures are ticked in Settings, Charts, Pictures from imported packs.',
    );
    await expect(methods.getByRole('button', { name: /^Use this one/ })).toHaveCount(0);
    // The audit event: the importer's acknowledgement, with the credits' licences and the pack's checksum, and no pack text.
    const event = auditOf(server, 'pack.import').find((e) => e.target_id === p.ref);
    expect(event?.details).toMatchObject({
      id: p.id,
      version: '1.0.0',
      acknowledged: true,
      credits: CREDITS[key].map((r) => ({
        what: r[0].toLowerCase(),
        licence: 'CC0-1.0',
        use: 'shared',
      })),
    });
    expect(String(event?.details.hash)).toMatch(/^sha256:[0-9a-f]{64}$/);
  });
}

test('the import without the acknowledgement is refused by the server (422 DIAGRAM_ACK_REQUIRED) and installs nothing; an ordinary deck still imports with no extra step; a diagram pack that does not read is refused with its findings and no box', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  // The server does not trust the screen: without `ack` it refuses, with a typed code that never carries pack text.
  const refused = await importDiagram(diary, exampleZip(PACKS.eight), false);
  expect(refused.status()).toBe(422);
  const body = (await refused.json()) as { errors: { code: string }[] };
  expect(body.errors.map((e) => e.code)).toContain('DIAGRAM_ACK_REQUIRED');
  expect((await diary.get<{ items: unknown[] }>('/api/chart-diagrams')).items).toHaveLength(0);

  // An ordinary deck: no review panel, no box, the button is enabled at once, and the old flow ends as it always did.
  await openApp(page, '/settings/packs');
  const box = importing(page);
  await box.getByLabel('Pack file (.zip)').setInputFiles({
    name: 'kipper-mini.zip',
    mimeType: 'application/zip',
    buffer: zipDir(join(FIXTURES, 'packs/valid/kipper-mini')),
  });
  await expect(box.getByRole('button', { name: 'Check and install' })).toBeEnabled();
  await expect(box.getByRole('checkbox')).toHaveCount(0);
  await expect(box.getByRole('region', { name: REVIEW })).toHaveCount(0);
  await box.getByRole('button', { name: 'Check and install' }).click();
  await expect(box.getByRole('heading', { name: 'Installed 1 pack' })).toBeVisible();
  await expect(box).toContainText('fixture/kipper-mini@1.0.0');
  await expect(box).not.toContainText('Nothing is turned on by the import');

  // A diagram pack that does not read (a provider the grammar refuses): the findings, no box, no import.
  await box.getByLabel('Pack file (.zip)').setInputFiles({
    name: 'broken.zip',
    mimeType: 'application/zip',
    buffer: exampleZip(PACKS.eight, (path, text) =>
      path === 'diagram.yaml' ? text.replace('provider: feng-shui', 'provider: moon') : text,
    ),
  });
  const panel = review(page);
  await expect(panel).toHaveCount(0);
  const problems = importing(page).getByRole('region', { name: 'This pack cannot be installed' });
  await expect(problems).toBeVisible();
  await expect(problems).toContainText('The check found the following, and nothing was installed.');
  await expect(problems.getByRole('listitem')).not.toHaveCount(0);
  await expect(problems.getByRole('checkbox')).toHaveCount(0);
  await expect(box.getByRole('button', { name: 'Check and install' })).toBeDisabled();
  expect((await diary.get<{ items: unknown[] }>('/api/chart-diagrams')).items).toHaveLength(0);
});

test('the words of an imported pack are linted as warnings at import (P2): they are listed, never block, and the pack stays installable', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  await openApp(page, '/settings/packs');
  const box = importing(page);
  await box.getByLabel('Pack file (.zip)').setInputFiles({
    name: 'words.zip',
    mimeType: 'application/zip',
    // A text of the table twin that speaks to the reader and forecasts: a second person, a prediction.
    buffer: exampleZip(PACKS.eight, (path, text) =>
      path === 'diagram.yaml' ? text.replace('"South at top"', '"You will be lucky"') : text,
    ),
  });
  const panel = review(page);
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { name: /on the words of the pack$/ })).toBeVisible();
  await expect(panel).toContainText('A note does not stop the import.');
  const notes = await panel.locator('.warnings li').allInnerTexts();
  expect(notes.length).toBeGreaterThan(0);
  expect(notes.join(' ')).toMatch(/diagram\.yaml/);
  await panel.getByRole('checkbox', { name: ACK }).check();
  await expect(box.getByRole('button', { name: 'Check and install' })).toBeEnabled();
  await box.getByRole('button', { name: 'Check and install' }).click();
  await expect(box.getByRole('heading', { name: 'Installed 1 pack' })).toBeVisible();
  expect((await diary.get<{ items: unknown[] }>('/api/chart-diagrams')).items).toHaveLength(1);
});

// =================================================================================================================================
// A member, and the person's own choice
// =================================================================================================================================

test('a member has no import and no glyph upload and the server agrees; the member sees the packs in the picker, and installing chose nothing for anybody: a second account has no section until it ticks', async ({
  page,
  diary,
  server,
  browser,
}) => {
  test.setTimeout(150_000);
  await installExample(diary, PACKS.eight);
  await installExample(diary, PACKS.maya);
  await systems(diary);
  const mine = await person(diary, NAME, { birth: BORN });

  // The administrator who imported them has chosen nothing: no section on the chart page.
  await openApp(page, `/entities/${mine.id}`);
  await tabOf(page, FS).click();
  await expect(tabOf(page, FS)).toHaveAttribute('aria-selected', 'true');
  await expect(charts(page).getByRole('tabpanel').locator('[data-section="kua"]')).toBeVisible();
  await expect(section(page)).toHaveCount(0);

  const bea = await joined(browser, server, diary, {
    username: 'bea',
    name: 'Bea Member',
    passphrase: 'maple harbour lantern quiet',
  });
  try {
    // Nothing for a member to import, upload or review; the routes refuse with ADMIN_ONLY.
    await bea.page.goto('/settings/packs');
    await expect(bea.page.getByRole('heading', { name: 'Installed packs' })).toBeVisible();
    await expect(bea.page.getByLabel('Pack file (.zip)')).toHaveCount(0);
    await expect(bea.page.getByRole('region', { name: 'Import a pack' })).toHaveCount(0);
    for (const call of [
      bea.diary.raw('POST', '/api/chart-diagrams/validate', {}),
      bea.diary.raw('POST', '/api/packs/import', {}),
      bea.diary.raw('POST', '/api/glyph-sets/validate', {}),
      bea.diary.raw('DELETE', '/api/glyph-sets/anything'),
    ]) {
      const res = await call;
      expect(res.status()).toBe(403);
      expect(((await res.json()) as { code?: string }).code).toBe('ADMIN_ONLY');
    }

    // The picker lists the packs for the member too, with the credits and the note that the import is the server's.
    await bea.diary.send('PATCH', '/api/settings/charts', {
      feng_shui: { enabled: true },
      mesoamerican: { enabled: true },
    });
    await bea.page.goto('/settings');
    const list = picker(bea.page);
    await expect(list).toBeVisible();
    const eight = list.getByRole('group', { name: 'Eight sectors (example)' });
    await expect(eight).toContainText('diagram-eight-sectors@1.0.0');
    await expect(eight).toContainText('Draws the chart of: Feng Shui.');
    await expect(eight).toContainText(
      'Imported by an administrator, for every account on this server.',
    );
    await expect(
      eight.getByRole('list', { name: 'Credits of Eight sectors (example)' }),
    ).toContainText('Layout: licence CC0-1.0, by The Seshatlas project. Use: shared.');
    await expect(list.getByRole('checkbox')).toHaveCount(2);
    await expect(list.getByRole('checkbox', { checked: true })).toHaveCount(0);
    expect(await chosen(bea.diary)).toEqual([]);
    // No glyph upload for a member (the switch is on, the disclosure is the administrator's).
    await bea.page.goto('/settings#charts');
    const bch = bea.page.getByRole('region', { name: 'Charts', exact: true });
    await expect(bch.getByRole('combobox', { name: 'Day-sign glyphs' })).toBeVisible();
    await expect(bch.getByText('Add a set of your own pictures')).toHaveCount(0);

    // Bea's own chart: still no section; her tick adds it to HER page only.
    const hers = await person(bea.diary, 'Bea Born', { birth: BORN });
    await bea.page.goto(`/entities/${hers.id}`);
    await tabOf(bea.page, FS).click();
    await expect(
      charts(bea.page).getByRole('tabpanel').locator('[data-section="kua"]'),
    ).toBeVisible();
    await expect(section(bea.page)).toHaveCount(0);
    await bea.page.goto('/settings');
    await picker(bea.page).getByRole('checkbox', { name: 'Eight sectors (example)' }).check();
    await expect(
      bea.page.getByText('The choice of pictures from imported packs is saved.'),
    ).toBeVisible();
    expect(await chosen(bea.diary)).toEqual([PACKS.eight.kind]);
    expect(await chosen(diary)).toEqual([]);
    await bea.page.goto(`/entities/${hers.id}`);
    await tabOf(bea.page, FS).click();
    await expect(pic(bea.page, PACKS.eight).locator('figure svg.scene')).toBeVisible();
    // The administrator's page is untouched by it.
    await openApp(page, `/entities/${mine.id}`);
    await tabOf(page, FS).click();
    await expect(charts(page).getByRole('tabpanel').locator('[data-section="kua"]')).toBeVisible();
    await expect(section(page)).toHaveCount(0);
  } finally {
    await bea.context.close();
  }
});

test('the person chooses the kind in Settings: the picker shows licence, author and the instance-wide note, a tick saves at once and by keyboard, it survives a reload, and a chosen kind whose pack is gone is kept in "Chosen, but not available" until it is unticked', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(150_000);
  await installExample(diary, PACKS.eight);
  await installExample(diary, PACKS.maya);
  await openApp(page, '/settings');
  const list = picker(page);
  await expect(list).toBeVisible();
  await expect(list).toContainText('Importing a pack turns it on for nobody');
  const maya = list.getByRole('group', { name: 'Long Count numerals (example)' });
  await expect(maya).toContainText('diagram-maya-numerals@1.0.0');
  await expect(
    maya
      .getByRole('list', { name: 'Credits of Long Count numerals (example)' })
      .getByRole('listitem'),
  ).toHaveText([
    'Layout: licence CC0-1.0, by The Seshatlas project. Use: shared.',
    'Art: licence CC0-1.0, by The Seshatlas project. Use: shared.',
  ]);
  await expect(maya).toContainText(
    'Imported by an administrator, for every account on this server.',
  );
  await expect(list.getByRole('checkbox', { checked: true })).toHaveCount(0);

  // A mouse tick saves at once; the toast says so; the setting holds exactly that kind.
  const box = maya.getByRole('checkbox', { name: 'Long Count numerals (example)' });
  await box.check();
  await expect(
    page.getByText('The choice of pictures from imported packs is saved.'),
  ).toBeVisible();
  expect(await chosen(diary)).toEqual([PACKS.maya.kind]);
  // By keyboard alone: Tab to the other pack's box, Space ticks it.
  const eight = list.getByRole('checkbox', { name: 'Eight sectors (example)' });
  await eight.focus();
  await expect(eight).toBeFocused();
  await page.keyboard.press('Space');
  await expect(eight).toBeChecked();
  await expect.poll(() => chosen(diary)).toEqual([PACKS.maya.kind, PACKS.eight.kind]);
  await page.reload();
  await expect(picker(page).getByRole('checkbox', { checked: true })).toHaveCount(2);

  // The pack is switched off (the server reads the table again after an import): the choice stays and is listed as not available.
  setPackEnabled(server, PACKS.eight.id, false);
  expect((await importDiagram(diary, westernPlacePack('diagram-reload-one', true))).ok()).toBe(
    true,
  );
  await page.reload();
  const gone = picker(page).getByRole('group', { name: 'Chosen, but not available' });
  await expect(gone).toBeVisible();
  await expect(gone).toContainText(PACKS.eight.kind);
  await expect(gone).toContainText(
    'Not available: the pack is not installed, is switched off, or this version cannot read it.',
  );
  await expect(picker(page).getByRole('group', { name: 'Eight sectors (example)' })).toHaveCount(0);
  // Untick it: it is removed from the choice; the other stays.
  await gone.getByRole('checkbox').uncheck();
  await expect.poll(() => chosen(diary)).toEqual([PACKS.maya.kind]);
  await expect(picker(page).getByRole('group', { name: 'Chosen, but not available' })).toHaveCount(
    0,
  );
});

// =================================================================================================================================
// The pictures on the chart page
// =================================================================================================================================

test('the section stands under the chart of the right provider only: Feng Shui and Mesoamerican each have their own picture, no other tab has one; the figure, its table twin (the compass equals the Eight Mansions table; the Long Count is the published 13.0.0.0.0), the credit line and the credits are there; one tab stop and the keys; the pack option turns the compass (the Kua number and the mansions are computed, not published values)', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await installExample(diary, PACKS.eight);
  await installExample(diary, PACKS.maya);
  await systems(diary);
  await choose(diary, PACKS.eight.kind, PACKS.maya.kind);
  const born = await person(diary, NAME, { birth: BORN });
  // The pack list is loaded once for the page, so the Feng Shui picture is waited for first: the absences below are then real.
  const fs = await openPic(page, born.id, FS, PACKS.eight);
  for (const tab of [/^紫微斗数/, /^八字/, WEST]) {
    await tabOf(page, tab).click();
    await expect(tabOf(page, tab)).toHaveAttribute('aria-selected', 'true');
    await expect(charts(page).getByRole('tabpanel')).toBeVisible();
    await expect(section(page)).toHaveCount(0);
  }
  await tabOf(page, FS).click();
  await expect(fs.locator('figure svg.scene')).toBeVisible();

  // Feng Shui: the compass.
  await expect(section(page).locator('section.dp')).toHaveCount(1);
  await expect(section(page).getByRole('heading', { level: 3, name: SECTION })).toBeVisible();
  await expect(
    fs.getByRole('heading', { level: 4, name: 'Eight sectors (example)' }),
  ).toBeVisible();
  await expect(fs.locator('[data-drawn-by]')).toHaveText(
    'Drawn by pack diagram-eight-sectors 1.0.0, imported by an administrator.',
  );
  const marks = await fs
    .locator('figure [data-mark]')
    .evaluateAll((all) => all.map((m) => m.getAttribute('aria-label')));
  expect(marks).toEqual(COMPASS);
  // The table twin: one row for each mark, in the figure's order; the mansions are the built-in table's (same payload).
  const builtin = await rows(
    charts(page).getByRole('tabpanel').locator('table[data-table="mansions"]'),
  );
  const t = twin(fs);
  await expect(t.locator('caption')).toHaveText('Mansions by direction');
  await expect(t.locator('thead th')).toHaveText(['Direction', 'Mansion']);
  expect(await rows(t)).toEqual(
    builtin.map(([d, m]) => [
      WORDS[COMPASS.indexOf(d as string)],
      (m as string).replace(/ \(.*\)$/, ''),
    ]),
  );
  // Computed, not a published value: the Kua number of a woman born 2012-12-21 is 9 and the centre of the compass says so.
  await expect(fs.locator('figure svg.scene')).toContainText('9');
  await expect(fs.locator('figure svg.scene')).toContainText('South at top');
  // The credit line and the credits: always shown.
  await expect(fs.locator('[data-credit-line]')).toHaveText(CREDIT_LINE.eight);
  await expect(fs.getByRole('listitem').filter({ hasText: 'Layout: licence CC0-1.0' })).toHaveText(
    'Layout: licence CC0-1.0, by The Seshatlas project. Use: shared.',
  );
  // One tab stop; the keys tour the sectors.
  await expect(fs.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  await fs.locator('figure [data-mark]').first().focus();
  await page.keyboard.press('End');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('NW');
  await page.keyboard.press('Home');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('N');
  // The pack's own option turns the picture (South at the top by default): the print address carries the word.
  const above = async (a: string, b: string) =>
    ((await fs.locator(`figure [data-mark][aria-label="${a}"]`).boundingBox())?.y ?? 0) <
    ((await fs.locator(`figure [data-mark][aria-label="${b}"]`).boundingBox())?.y ?? 0);
  expect(await above('S', 'N')).toBe(true);
  await fs.getByRole('combobox', { name: 'orientation' }).selectOption('north_up');
  await expect(fs.locator('figure svg.scene')).toContainText('North at top');
  expect(await above('N', 'S')).toBe(true);
  await expect(fs.getByRole('link', { name: 'Print view' })).toHaveAttribute(
    'href',
    /opt=orientation%3Anorth_up/,
  );
  // The Mesoamerican section is not on this tab.
  await expect(section(page).locator(`section.dp[data-kind="${PACKS.maya.kind}"]`)).toHaveCount(0);

  // Mesoamerican: the Long Count of 2012-12-21 is 13.0.0.0.0 (SPEC 12.9, a published fixture).
  await tabOf(page, MM).click();
  const mm = pic(page, PACKS.maya);
  await expect(mm.locator('figure svg.scene')).toBeVisible();
  await expect(section(page).locator('section.dp')).toHaveCount(1);
  await expect(section(page).locator(`section.dp[data-kind="${PACKS.eight.kind}"]`)).toHaveCount(0);
  await expect(twin(mm).locator('caption')).toHaveText('Long Count positions');
  expect(await rows(twin(mm))).toEqual([
    ['Baktun', '13'],
    ['Katun', '0'],
    ['Tun', '0'],
    ['Winal', '0'],
    ['Kin', '0'],
  ]);
  // 13 = two bars and three dots; each of the four zeros is the shell of the pack's own art.
  await expect(mm.locator('figure [data-key^="lc.bar.baktun."]')).toHaveCount(2);
  await expect(mm.locator('figure [data-key^="lc.dot.baktun."]')).toHaveCount(3);
  await expect(
    mm.locator('figure [data-key^="lc.zero."]:not([data-key*=".baktun"])').first(),
  ).toBeAttached();
  await expect(mm.locator('[data-credit-line]')).toHaveText(CREDIT_LINE.maya);
  await expect(mm.getByRole('listitem').filter({ hasText: /^(Layout|Art): licence/ })).toHaveText([
    'Layout: licence CC0-1.0, by The Seshatlas project. Use: shared.',
    'Art: licence CC0-1.0, by The Seshatlas project. Use: shared.',
  ]);
  // The detail choice is the pack's own and does not leave the page unless saved.
  await mm.getByRole('radio', { name: 'Marks only' }).check();
  await expect(mm.locator('figure [data-mark]')).toHaveCount(5);
});

test('Human Design: the nine centres and the 36 channels draw under its tab with the same line for every channel and no colour or weight for a defined one: a solid line against a dashed one and a word in the table twin (the vector is a test vector and the channels are computed, not published values)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  test.skip(
    !(await ephemeris(diary)).houses_available,
    'this server runs without the Swiss Ephemeris: the chart is a typed state',
  );
  await installExample(diary, PACKS.centres);
  await systems(diary);
  await choose(diary, PACKS.centres.kind);
  const born = await person(diary, 'Brussels Born', { birth: BRUSSELS, gender: 'male' });
  const hd = await openPic(page, born.id, HD, PACKS.centres);
  const fig = hd.locator('figure');
  await expect(
    fig.locator('[data-key^="hd.centre."][data-key$=".1"], [data-key="hd.centre.1"]').first(),
  ).toBeAttached();
  const lines = fig.locator('line[data-key^="hd.channel."]');
  const solid = fig.locator('line[data-key^="hd.channel."]:not([data-key^="hd.channel.off."])');
  const dashed = fig.locator('line[data-key^="hd.channel.off."]');
  // 36 channels in all; the three the payload lists are solid (computed: 11-56, 12-22, 47-64), the other 33 are dashed.
  expect((await solid.count()) + (await dashed.count())).toBe(36);
  await expect(solid).toHaveCount(3);
  expect(
    await solid.evaluateAll((all) =>
      all.map((l) => l.getAttribute('data-key')?.replace('hd.channel.', '')).sort(),
    ),
  ).toEqual(['11-56', '12-22', '47-64']);
  // Neutral: every channel line has the same stroke and the same width, whatever the payload says.
  const looks = await lines.evaluateAll((all) => [
    ...new Set(all.map((l) => `${getComputedStyle(l).stroke}|${getComputedStyle(l).strokeWidth}`)),
  ]);
  expect(looks).toHaveLength(1);
  // The table twin says it in words: 9 centres and 36 channels, three channels "Defined".
  const t = await rows(twin(hd));
  expect(t.filter(([k]) => k === 'Centre')).toHaveLength(9);
  expect(t.filter(([k]) => k === 'Channel')).toHaveLength(36);
  expect(
    t
      .filter(([k, , s]) => k === 'Channel' && s === 'Defined')
      .map(([, id]) => id)
      .sort(),
  ).toEqual(['11-56', '12-22', '47-64']);
  expect(t.filter(([k, , s]) => k === 'Centre' && s === 'Defined')).toHaveLength(4);
  await expect(hd.locator('[data-credit-line]')).toContainText(
    'diagram diagram-nine-centres@1.0.0 layout CC0-1.0',
  );
});

// =================================================================================================================================
// Save, print
// =================================================================================================================================

test('Save as SVG and PNG through the dialog: the preview is the pack, the saved SVG carries the credit line in its footer and its <desc> (outlined or editable), no name, date or place; the PNG has the right size and no metadata chunk; one record names the pack kind, its id, version and checksum', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(180_000);
  await installExample(diary, PACKS.eight);
  await systems(diary);
  await choose(diary, PACKS.eight.kind);
  const born = await person(diary, NAME, { birth: BORN });
  const box = await openPic(page, born.id, FS, PACKS.eight);
  const answers = recordAnswers(page);
  const dlg = await openDialog(page, box);
  // The dialog is the pack's: no choice of built-in picture, the leaves list names the credit line.
  await expect(dlg.getByRole('radio', { name: /Eight Mansions/ })).toHaveCount(0);
  await expect(dlg).toContainText('A picture drawn by an imported pack');
  await expect(dlg.locator('li[data-credit-line]')).toContainText(CREDIT_LINE.eight);
  expect(answers.length).toBeGreaterThan(0);
  for (const r of answers)
    expect(r.request().postDataJSON()).toMatchObject({
      chart: PACKS.eight.kind,
      preview: true,
      format: 'svg',
      options: { density: 'labelled' },
    });
  expect(await exportsOf(diary, born.id)).toHaveLength(0); // looking leaves nothing behind

  // Default text mode (shapes): the line is in the <desc> and the footer is drawn as shapes, so there is no <text> at all.
  const outlined = await requestExport(
    diary,
    born.id,
    exportBody(PACKS.eight.kind, { preview: true, text_mode: undefined }),
  );
  expect(outlined.status()).toBe(200);
  const shapes = await outlined.text();
  expect(shapes).not.toMatch(/<text|font-family/);
  expect(shapes).toMatch(
    new RegExp(`<desc[^>]*>[^<]*${CREDIT_LINE.eight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
  );

  // The file as the browser saves it, as editable text so that the words of the footer can be read.
  await dlg.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(dlg.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  const file = await saved(page, 'Download SVG');
  expect(file.name).toMatch(/^seshatlas-pack-eight-sectors-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.svg$/);
  const svg = file.bytes.toString('utf8');
  expect(svg).toMatch(/^<svg\b/);
  expect(footerOf(svg), 'the footer').toContain(CREDIT_LINE.eight);
  expect(svg, 'the description').toMatch(
    new RegExp(
      `<desc[^>]*>[^<]*${CREDIT_LINE.eight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^<]*</desc>`,
    ),
  );
  expect(svg, 'the control: the pack drew its centre').toMatch(/<text[^>]*>9<\/text>/);
  for (const [what, re] of NOT_IN_A_FILE) expect(svg, what).not.toMatch(re);
  await expect(dialog(page)).toBeHidden();
  await expect(left(page).getByText('Saved as an SVG file')).toBeVisible();

  // The PNG: 2400 on the long side by default, 1200 when asked, clean of metadata.
  const again = await openDialog(page, box);
  await again.getByRole('radio', { name: 'PNG' }).check();
  await expect(again.getByRole('radio', { name: 'Medium, 2400 px' })).toBeChecked();
  await expect(again.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  const png = await saved(page, 'Download PNG');
  expect(png.name).toMatch(/^seshatlas-pack-eight-sectors-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.png$/);
  expect(isPng(png.bytes)).toBe(true);
  expect(Math.max(png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20))).toBe(2400);
  const types = chunkTypes(png.bytes);
  expect(types[0]).toBe('IHDR');
  expect(types.at(-1)).toBe('IEND');
  for (const type of ['tEXt', 'zTXt', 'iTXt', 'eXIf', 'iCCP', 'tIME'])
    expect(types, type).not.toContain(type);
  const small = await requestExport(
    diary,
    born.id,
    exportBody(PACKS.eight.kind, { format: 'png', text_mode: undefined, png_size: 1200 }),
  );
  expect(small.status()).toBe(200);
  const b = await small.body();
  expect(Math.max(b.readUInt32BE(16), b.readUInt32BE(20))).toBe(1200);

  // The records: the kind, the pack and its checksum (the one the list route gives), and nothing of the picture, the name or the place.
  const records = await exportsOf(diary, born.id);
  const hash = (await diary.get<{ hash: string }>(`/api/chart-diagrams/${PACKS.eight.ref}`)).hash;
  // The SVG and the PNG of the dialog, and the direct 1200 px request: three files, three records.
  const one = ['file', PACKS.eight.kind, { id: PACKS.eight.id, version: '1.0.0', hash }];
  expect(records.map((r) => [r.destination, r.chart_ref?.view, r.chart_ref?.pack])).toEqual([
    one,
    one,
    one,
  ]);
  expect(JSON.stringify(records)).not.toMatch(/Priya|Kuala|3\.139|2012-12-21/);
  const audit = auditOf(server, 'entity.chart_export');
  expect(audit).toHaveLength(3);
  expect(JSON.stringify(audit)).toContain(PACKS.eight.id);
  expect(JSON.stringify(audit)).toContain(hash);
  expect(JSON.stringify(audit)).not.toMatch(/Priya|Kuala|3\.139/);
});

test('the Maya picture saved as SVG carries its credit line with the art credit in the <desc> and the footer; the print view shows the picture, the credit line and the credits and none of the controls', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await installExample(diary, PACKS.maya);
  await systems(diary);
  await choose(diary, PACKS.maya.kind);
  const born = await person(diary, NAME, { birth: BORN });
  const res = await requestExport(diary, born.id, exportBody(PACKS.maya.kind));
  expect(res.status()).toBe(200);
  const svg = await res.text();
  const line = CREDIT_LINE.maya.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  expect(svg).toMatch(new RegExp(`<desc[^>]*>[^<]*${line}`));
  expect(footerOf(svg), 'the footer').toContain(CREDIT_LINE.maya);
  for (const [what, re] of NOT_IN_A_FILE) expect(svg, what).not.toMatch(re);

  // The print view of the picture.
  const box = await openPic(page, born.id, MM, PACKS.maya);
  const print = box.getByRole('link', { name: 'Print view' });
  await expect(print).toHaveAttribute(
    'href',
    /\/chart\/print\?kind=pack%3Adiagram-maya-numerals%2Flong-count-numerals/,
  );
  await print.click();
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
  await expect(page.locator('figure svg.scene')).toBeVisible();
  await expect(page.locator('[data-credit-line]')).toHaveText(CREDIT_LINE.maya);
  await expect(
    page.getByRole('listitem').filter({ hasText: /^(Layout|Art): licence CC0-1\.0/ }),
  ).toHaveCount(2);
  await expect(page.getByRole('button', { name: SAVE })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Marks only' })).toHaveCount(0);
  expect(await rows(twin(page.locator('main')))).toEqual([
    ['Baktun', '13'],
    ['Katun', '0'],
    ['Tun', '0'],
    ['Winal', '0'],
    ['Kin', '0'],
  ]);
});

// =================================================================================================================================
// The gates and the typed refusals
// =================================================================================================================================

test('the consent and chart gates: under strip the file is refused 409 CHARTS_WITHHELD and the dialog says why; a system that is off is CHART_SYSTEM_OFF; a pack that is not installed is DIAGRAM_PACK_UNKNOWN (not_installed) and never another picture; nothing is written by a refusal', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await installExample(diary, PACKS.eight);
  await systems(diary);
  await choose(diary, PACKS.eight.kind);
  const born = await person(diary, NAME, { birth: BORN });
  expect(
    (await requestExport(diary, born.id, exportBody(PACKS.eight.kind, { preview: true }))).status(),
  ).toBe(200);

  // A pack that is not there: one typed reason, 422, and no other picture in its place.
  for (const kind of ['pack:nobody/nothing', 'pack:diagram-eight-sectors/another-kind']) {
    const res = await requestExport(diary, born.id, exportBody(kind));
    expect(res.status(), kind).toBe(422);
    const json = (await res.json()) as {
      errors: { code: string; pointer?: string; detail?: string }[];
    };
    expect(json.errors[0]?.code, kind).toBe('DIAGRAM_PACK_UNKNOWN');
    expect(json.errors[0]?.pointer).toBe('/body/chart');
    expect(JSON.stringify(json)).not.toMatch(/Priya|Cycles|Kuala|2012/);
  }

  // The chart gate: under `strip` the charts do not leave (they carry the birth date), and the screen is still the owner's own.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  const held = await requestExport(diary, born.id, exportBody(PACKS.eight.kind));
  expect(held.status()).toBe(409);
  const json = (await held.json()) as { code: string; errors: { code: string }[] };
  expect(json.code).toBe('CONSENT_REQUIRED');
  expect(json.errors.map((e) => e.code)).toContain('CHARTS_WITHHELD');
  expect(JSON.stringify(json)).not.toMatch(/Priya|Cycles|Kuala|2012/);
  const box = await openPic(page, born.id, FS, PACKS.eight);
  await box.getByRole('button', { name: SAVE }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page)).toContainText('birth date');
  await expect(dialog(page).getByRole('alert')).toContainText(
    'A stripped export never lets a chart leave',
  );
  await expect(dialog(page).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await diary.updateSettings({ redaction_defaults: { clipboard: 'none', file: 'none' } });

  // The system the pack draws is switched off: refused before anything is drawn, and the section goes with the tab.
  await diary.send('PATCH', '/api/settings/charts', { feng_shui: { enabled: false } });
  const off = await requestExport(diary, born.id, exportBody(PACKS.eight.kind));
  expect(off.status()).toBe(422);
  expect(JSON.stringify(await off.json())).toContain('CHART_SYSTEM_OFF');
  await page.reload();
  await expect(charts(page).getByRole('tab').first()).toBeVisible();
  await expect(tabOf(page, FS)).toHaveCount(0);
  await expect(section(page)).toHaveCount(0);
  expect(await exportsOf(diary, born.id)).toHaveLength(0);
});

test('the place gate: a pack that reads the birth place draws the cusps where the place may leave; where it may not, the pack with an absent branch is a picture without the place and the pack without one is CHART_NEEDS_PLACE, and the dialog says so (the cusps are computed, not published values)', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  test.skip(
    !(await ephemeris(diary)).houses_available,
    'this server runs without houses (astronomy-engine): no cusps to check',
  );
  const ring = { id: 'diagram-test-ring', kind: 'pack:diagram-test-ring/ring' };
  const bare = { id: 'diagram-test-bare', kind: 'pack:diagram-test-bare/ring' };
  for (const [id, branch] of [
    [ring.id, true],
    [bare.id, false],
  ] as const) {
    const r = await importDiagram(diary, westernPlacePack(id, branch));
    expect(r.ok(), await r.text()).toBe(true);
  }
  await choose(diary, ring.kind, bare.kind);
  const born = await person(diary, NAME, { birth: BORN });
  const lines = (svg: string) => svg.match(/<line /g)?.length ?? 0;
  const latitude = /<text[^>]*>3\.14<\/text>/;

  // The place may leave: both draw the twelve cusps and the ring package's latitude.
  const withPlace = await (
    await requestExport(diary, born.id, exportBody(ring.kind, { preview: true }))
  ).text();
  expect(lines(withPlace)).toBe(12);
  expect(withPlace).toMatch(latitude);
  expect(
    (await requestExport(diary, born.id, exportBody(bare.kind, { preview: true }))).status(),
  ).toBe(200);

  // The place may not leave (the date may): the absent branch draws the ring alone; the pack without one is refused.
  const cur = await diary.get<{ redaction_options: Record<string, unknown> }>('/api/settings');
  await diary.updateSettings({
    redaction_defaults: { clipboard: 'none', file: 'pseudonymize' },
    redaction_options: { ...cur.redaction_options, keep_birth_data: true, keep_locations: false },
  });
  const r0 = (await exportsOf(diary, born.id)).length;
  const without = await requestExport(diary, born.id, exportBody(ring.kind));
  expect(without.status()).toBe(200);
  const plain = await without.text();
  expect(lines(plain)).toBe(0);
  expect(plain).not.toMatch(/3\.14|3\.139|101\.68|Kuala/);
  const refused = await requestExport(diary, born.id, exportBody(bare.kind));
  expect(refused.status()).toBe(422);
  const json = (await refused.json()) as {
    code: string;
    errors: { code: string; pointer?: string }[];
  };
  expect(json.errors[0]).toMatchObject({ code: 'CHART_NEEDS_PLACE', pointer: '/body/chart' });
  expect(JSON.stringify(json)).not.toMatch(/Priya|Cycles|Kuala|3\.139|cusp/);
  // Only the file that was drawn is recorded.
  expect((await exportsOf(diary, born.id)).length).toBe(r0 + 1);

  // On the screen the place is the owner's own: the pack draws the cusps; the dialog says what the saved file will lack.
  const box = await openPic(page, born.id, WEST, bare);
  await expect(box.locator('figure line[data-key^="cusp."]')).toHaveCount(12);
  await box.getByRole('button', { name: SAVE }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page)).toContainText('This pack reads the birth place.');
  await expect(dialog(page)).toContainText(
    'This pack reads the birth place, and no place is recorded or the place may not leave under the privacy settings, and the pack has no drawing without it.',
  );
  await expect(dialog(page).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
});

test('a pack switched off between the pick and the save: the dialog says it is switched off (DIAGRAM_PACK_UNKNOWN, disabled), writes nothing and offers no other picture; switched on again it draws', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(150_000);
  await installExample(diary, PACKS.eight);
  await systems(diary);
  await choose(diary, PACKS.eight.kind);
  const born = await person(diary, NAME, { birth: BORN });
  const box = await openPic(page, born.id, FS, PACKS.eight);
  const dlg = await openDialog(page, box);
  await expect(dlg.getByRole('button', { name: 'Download SVG' })).toBeEnabled();

  // Switched off now (the server reads its pack table again after the next import).
  setPackEnabled(server, PACKS.eight.id, false);
  expect((await importDiagram(diary, westernPlacePack('diagram-reload-two', true))).ok()).toBe(
    true,
  );
  const res = await requestExport(diary, born.id, exportBody(PACKS.eight.kind));
  expect(res.status()).toBe(422);
  const json = (await res.json()) as { errors: { code: string; detail?: string }[] };
  expect(json.errors[0]?.code).toBe('DIAGRAM_PACK_UNKNOWN');
  expect(JSON.stringify(json)).toContain('disabled');
  // The dialog asks again when a choice changes and says it in a sentence.
  await dlg.getByRole('radio', { name: 'PNG' }).check();
  await expect(dlg.getByRole('alert')).toHaveText(
    'The diagram pack for this picture is switched off.',
  );
  await expect(dlg.getByRole('button', { name: 'Download PNG' })).toBeDisabled();
  await page.keyboard.press('Escape');
  expect(await exportsOf(diary, born.id)).toHaveLength(0);

  // The chart page does not draw it either (the pack is not in the list); on again, it is back.
  const listed = page.waitForResponse((r) => r.url().endsWith('/api/chart-diagrams') && r.ok());
  await page.reload();
  await listed;
  await expect(tabOf(page, FS)).toBeVisible();
  await tabOf(page, FS).click();
  await expect(charts(page).getByRole('tabpanel').locator('[data-section="kua"]')).toBeVisible();
  await expect(pic(page, PACKS.eight)).toHaveCount(0);
  setPackEnabled(server, PACKS.eight.id, true);
  expect((await importDiagram(diary, westernPlacePack('diagram-reload-three', true))).ok()).toBe(
    true,
  );
  expect(
    (await requestExport(diary, born.id, exportBody(PACKS.eight.kind, { preview: true }))).status(),
  ).toBe(200);
  await page.reload();
  await tabOf(page, FS).click();
  await expect(pic(page, PACKS.eight).locator('figure svg.scene')).toBeVisible();
});

// =================================================================================================================================
// A phone, axe
// =================================================================================================================================

test('on a 390 px phone the chart-page section, the picker and the review panel do not scroll the page sideways, and their controls are reachable', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await installExample(diary, PACKS.eight);
  await installExample(diary, PACKS.maya);
  await systems(diary);
  await choose(diary, PACKS.eight.kind, PACKS.maya.kind);
  const born = await person(diary, NAME, { birth: BORN });
  await page.setViewportSize({ width: 390, height: 844 });

  const mm = await openPic(page, born.id, MM, PACKS.maya);
  await animationsDone(page);
  expect(await overflowOffenders(page)).toEqual([]);
  await expect(mm.getByRole('button', { name: SAVE })).toBeVisible();
  await expect(mm.getByRole('link', { name: 'Print view' })).toBeVisible();
  const right = await mm.evaluate((el) => el.getBoundingClientRect().right);
  expect(right).toBeLessThanOrEqual(390);
  // The dialog fits too.
  await mm.getByRole('button', { name: SAVE }).click();
  await expect(dialog(page)).toBeVisible();
  expect(await overflowOffenders(page)).toEqual([]);
  await page.keyboard.press('Escape');

  await openApp(page, '/settings#chart-diagrams');
  await expect(picker(page)).toBeVisible();
  await animationsDone(page);
  expect(await overflowOffenders(page)).toEqual([]);
  await expect(
    picker(page).getByRole('checkbox', { name: 'Eight sectors (example)' }),
  ).toBeVisible();

  await openApp(page, '/settings/packs');
  await importing(page)
    .getByLabel('Pack file (.zip)')
    .setInputFiles({
      name: 'maya.zip',
      mimeType: 'application/zip',
      buffer: exampleZip(PACKS.maya),
    });
  // A pack already installed: the review is still read (the conflict is told after the send).
  await expect(review(page)).toBeVisible();
  await animationsDone(page);
  expect(await overflowOffenders(page)).toEqual([]);
  const ack = review(page).getByRole('checkbox', { name: ACK });
  await ack.scrollIntoViewIfNeeded();
  await expect(ack).toBeVisible();
  await ack.check();
  await expect(importing(page).getByRole('button', { name: 'Check and install' })).toBeEnabled();
  expect(await overflowOffenders(page)).toEqual([]);
});

test('axe: the picker, the import review and the pack picture on a chart page have no serious violation, in light and dark', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await installExample(diary, PACKS.eight);
  await installExample(diary, PACKS.maya);
  await systems(diary);
  await choose(diary, PACKS.maya.kind);
  const born = await person(diary, NAME, { birth: BORN });
  const found: string[] = [];
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await openApp(page, '/settings#chart-diagrams');
    await expect(picker(page).getByRole('checkbox')).toHaveCount(2);
    await animationsDone(page);
    found.push(...(await serious(page)).map((l) => `picker ${scheme}: ${l}`));

    await openApp(page, '/settings/packs');
    await importing(page)
      .getByLabel('Pack file (.zip)')
      .setInputFiles({
        name: 'eight.zip',
        mimeType: 'application/zip',
        buffer: exampleZip(PACKS.centres),
      });
    await expect(review(page)).toBeVisible();
    await animationsDone(page);
    found.push(...(await serious(page)).map((l) => `review ${scheme}: ${l}`));

    await openPic(page, born.id, MM, PACKS.maya);
    await animationsDone(page);
    found.push(...(await serious(page)).map((l) => `section ${scheme}: ${l}`));
  }
  expect(found).toEqual([]);
});

// =================================================================================================================================
// 简体中文
// =================================================================================================================================

test('in 简体中文 the import review, the picker and the chart section say the same things in Chinese (the responsible sentence, the acknowledgement, the credit lines)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await diary.updateSettings({ ui_locale: 'zh-CN' });
  await openApp(page, '/settings/packs');
  const box = page.getByRole('region', { name: '导入卡包' });
  await box.getByLabel('卡包文件（.zip）').setInputFiles({
    name: 'eight.zip',
    mimeType: 'application/zip',
    buffer: exampleZip(PACKS.eight),
  });
  const panel = box.getByRole('region', { name: '图示资料包：安装前的审阅' });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('导入者有责任确保自己有权使用并保存它。');
  const go = box.getByRole('button', { name: '检查并安装' });
  await expect(go).toBeDisabled();
  await panel.getByRole('checkbox', { name: '我已读过署名，并承担责任。' }).check();
  await expect(go).toBeEnabled();
  await go.click();
  await expect(box).toContainText(PACKS.eight.ref);

  await systems(diary);
  const born = await person(diary, NAME, { birth: BORN });
  await openApp(page, '/settings#chart-diagrams');
  const list = page.getByRole('region', { name: '来自已导入资料包的图' });
  await expect(list).toContainText('由管理员导入，服务器上的每个账号都能看到。');
  await list.getByRole('checkbox').check();
  await expect.poll(() => chosen(diary)).toEqual([PACKS.eight.kind]);

  await openApp(page, `/entities/${born.id}`);
  await tabOf(page, /^风水/).click();
  const sec = charts(page).getByRole('region', { name: '来自已导入资料包的图' });
  await expect(sec.locator('figure svg.scene')).toBeVisible();
  await expect(sec.locator('[data-drawn-by]')).toHaveText(
    '由资料包 diagram-eight-sectors 1.0.0 绘制，管理员导入。',
  );
  await expect(sec.getByRole('listitem').filter({ hasText: '版式' })).toHaveText(
    '版式：许可 CC0-1.0，作者 The Seshatlas project。用途：可共享。',
  );
  await expect(sec.locator('[data-credit-line]')).toHaveText(CREDIT_LINE.eight);
});

// =================================================================================================================================
// A pack that is not shared, and the mirror
// =================================================================================================================================

test('a pack with a personal-use credit: the review and the picker say so, and the mirror leaves its files out and writes a NOT-SHARED.yaml stub with the credits (ADR-0135); the pack that is shared is copied whole; the importer names what it did not install', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(180_000);
  // Through the screen: the review says the mirror leaves it out, and the picker badge says it.
  await openApp(page, '/settings/packs');
  const box = importing(page);
  await box.getByLabel('Pack file (.zip)').setInputFiles({
    name: 'eight-personal.zip',
    mimeType: 'application/zip',
    buffer: exampleZip(PACKS.eight, personalUse),
  });
  const panel = review(page);
  await expect(panel).toBeVisible();
  expect((await rows(panel.getByRole('table', { name: 'Credits' }))).map((r) => r.at(-1))).toEqual([
    'Personal use only',
  ]);
  await expect(panel).toContainText(
    'A credit says personal use only: the backup keeps the pack, and the mirror leaves its files out.',
  );
  await panel.getByRole('checkbox', { name: ACK }).check();
  await box.getByRole('button', { name: 'Check and install' }).click();
  await expect(box.getByRole('heading', { name: 'Installed 1 pack' })).toBeVisible();
  await installExample(diary, PACKS.maya);
  await openApp(page, '/settings#chart-diagrams');
  const eight = picker(page).getByRole('group', { name: 'Eight sectors (example)' });
  await expect(eight.getByText('Personal use only: the mirror leaves it out')).toBeVisible();
  await expect(
    eight.getByRole('list', { name: 'Credits of Eight sectors (example)' }),
  ).toContainText('Use: personal only.');
  await expect(
    picker(page)
      .getByRole('group', { name: 'Long Count numerals (example)' })
      .getByText('Personal use only'),
  ).toHaveCount(0);

  // The mirror: written from the server's own route (as Settings does it).
  await diary.send('POST', '/api/mirror/export', {});
  const mirror = join(server.dataDir, 'mirror');
  const files = (await readdir(join(mirror, 'packs'), { recursive: true })).map((f) =>
    f.toString(),
  );
  const under = (ref: string) =>
    files.filter((f) => f.includes(`${ref}/`) || f.startsWith(`${ref}/`));
  const personal = under(PACKS.eight.ref);
  expect(personal.map((f) => f.split('/').at(-1))).toEqual(['NOT-SHARED.yaml']);
  expect(files.some((f) => f.endsWith('diagram-eight-sectors@1.0.0/diagram.yaml'))).toBe(false);
  const shared = under(PACKS.maya.ref).map((f) => f.split('/').at(-1));
  expect(shared).toEqual(expect.arrayContaining(['method.yaml', 'diagram.yaml', 'art.yaml']));
  const stubPath = personal.find((f) => f.endsWith('NOT-SHARED.yaml')) as string;
  const stub = await readFile(join(mirror, 'packs', stubPath), 'utf8');
  expect(stub).toContain(`ref: ${PACKS.eight.ref}`);
  expect(stub).toContain('reason: personal_use');
  expect(stub).toContain('use: personal');
  expect(stub).toContain('licence: CC0-1.0');
  expect(stub).toContain('Layout by the Seshatlas project, CC0');
  // Nothing else of the pack leaves with the stub: not its description, its names or its table.
  const text = (
    await Promise.all(
      files
        .filter((f) => /\.(ya?ml|json|md)$/.test(f))
        .map((f) => readFile(join(mirror, 'packs', f), 'utf8')),
    )
  ).join('\n');
  expect(stub).not.toMatch(/eight mansions of a Kua number|Mansions by direction|Eight sectors/);
  expect(text, 'the pack is in no file of the mirror').not.toMatch(/Mansions by direction/);
  expect(text, 'the shared pack is').toMatch(/Long Count positions/);
  const index = await readFile(join(mirror, 'index.yaml'), 'utf8');
  expect(index).toMatch(/shared: false/);
  expect(index.match(/shared: false/g)).toHaveLength(1);

  // The backup of the same server keeps the pack whole: the files are still where the pack is installed, and the pack still draws.
  const kept = await readdir(join(server.dataDir, 'packs', 'method', PACKS.eight.ref));
  expect(kept).toEqual(expect.arrayContaining(['diagram.yaml', 'method.yaml']));
  expect(
    (
      await diary.get<{ items: { id: string; shareable: boolean }[] }>('/api/chart-diagrams')
    ).items.map((i) => [i.id, i.shareable]),
  ).toEqual([
    [PACKS.eight.id, false],
    [PACKS.maya.id, true],
  ]);

  // Rebuilding an empty install from the mirror: the shared pack comes back, the stub installs nothing and is named.
  const fresh = await newDataDir();
  try {
    const out = await seshatctl(['import', 'mirror', mirror], fresh);
    expect(out).toContain(PACKS.eight.ref);
    expect(out).toMatch(/not installed|left out/i);
  } finally {
    await removeDir(fresh);
  }
});

// =================================================================================================================================
// A person's own glyph set (T1)
// =================================================================================================================================

test("an administrator uploads a set of their own pictures: the review shows the credits and the size, the install waits for the acknowledgement, the pictures stand beside the Tzolk'in row, replacing needs a confirm, a set with a script in it is refused with its findings, and deleting takes the pictures away (the Tzolk'in sign 4 Ajaw is the published fixture)", async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(180_000);
  const born = await person(diary, NAME, { birth: BORN });
  await openApp(page, '/settings#charts');
  const settingsCharts = page.getByRole('region', { name: 'Charts', exact: true });
  // The switch comes first: the glyph choice and the upload belong to the Mesoamerican chart.
  await expect(settingsCharts.getByText('Add a set of your own pictures')).toHaveCount(0);
  await settingsCharts.getByRole('switch', { name: 'Show the Mesoamerican calendars' }).check();
  const disclosure = settingsCharts.getByText('Add a set of your own pictures');
  await expect(disclosure).toBeVisible();
  await disclosure.click();
  const up = settingsCharts.getByRole('group', { name: 'Add a set of your own pictures' });
  const file = up.getByLabel('Set file (.zip)');
  const reviewSet = up.getByRole('button', { name: 'Review the set' });
  const set = (name: string, buffer: Buffer) =>
    file.setInputFiles({ name, mimeType: 'application/zip', buffer });

  // A set with a script in one picture: the findings, no box, no install button; nothing is installed.
  await set(
    'hostile.zip',
    glyphSetZip('cp-hostile', 'Hostile Set', {
      svg: (k) =>
        (k === 'tzolkin-ik'
          ? '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'
          : undefined) as string,
    }),
  );
  await reviewSet.click();
  const hostile = up.getByRole('group', { name: 'Review the set' });
  await expect(hostile).toContainText('This set cannot be installed');
  await expect(hostile.getByRole('listitem')).not.toHaveCount(0);
  await expect(hostile.getByRole('checkbox')).toHaveCount(0);
  await expect(up.getByRole('button', { name: 'Install the set' })).toHaveCount(0);
  expect((await diary.get<{ items: unknown[] }>('/api/glyph-sets')).items).toHaveLength(0);

  // A good set: the review lists id, name, licence, attribution and the size; the button waits for the tick.
  await set('mine.zip', glyphSetZip('cp-mine', 'My Day Signs'));
  await reviewSet.click();
  const good = up.getByRole('group', { name: 'Review the set' });
  await expect(good).toContainText('cp-mine');
  await expect(good).toContainText('My Day Signs');
  await expect(good).toContainText('CC0-1.0');
  await expect(good).toContainText('Drawn for this test, CC0');
  await expect(good).toContainText('21 files');
  await expect(good).toContainText(RESPONSIBLE);
  const install = up.getByRole('button', { name: 'Install the set' });
  await expect(install).toBeDisabled();
  await good.getByRole('checkbox', { name: ACK }).check();
  await expect(install).toBeEnabled();
  await install.click();
  await expect(page.getByText('The set My Day Signs is installed.')).toBeVisible();
  await expect(up).toContainText('Sets installed on this server');
  await expect(up.getByRole('listitem').filter({ hasText: 'My Day Signs' })).toContainText(
    'cp-mine',
  );
  const listed = await diary.get<{ items: { id: string; name: string; licence: string }[] }>(
    '/api/glyph-sets',
  );
  expect(listed.items.map((i) => [i.id, i.name, i.licence])).toEqual([
    ['cp-mine', 'My Day Signs', 'CC0-1.0'],
  ]);
  // The audit event of the install holds the acknowledgement, the licence and the zip's hash, and no file.
  expect(auditOf(server, 'glyph_set.install').map((e) => e.details)).toMatchObject([
    { set_id: 'cp-mine', licence: 'CC0-1.0', acknowledged: true },
  ]);

  // The same id again: a plain confirm first, then it is replaced.
  await set('mine2.zip', glyphSetZip('cp-mine', 'My Day Signs'));
  await reviewSet.click();
  await up
    .getByRole('group', { name: 'Review the set' })
    .getByRole('checkbox', { name: ACK })
    .check();
  await up.getByRole('button', { name: 'Install the set' }).click();
  await expect(up.getByRole('alert')).toContainText('cp-mine');
  await up.getByRole('button', { name: 'Replace the set' }).click();
  await expect(page.getByText('The set My Day Signs is replaced.')).toBeVisible();
  expect((await diary.get<{ items: unknown[] }>('/api/glyph-sets')).items).toHaveLength(1);

  // Choose it for the Mesoamerican chart: the pictures stand beside the Tzolk'in row.
  await settingsCharts
    .getByRole('combobox', { name: 'Day-sign glyphs' })
    .selectOption({ label: 'My Day Signs (CC0-1.0)' });
  await settingsCharts.getByRole('button', { name: 'Save: Charts' }).click();
  await expect(
    page.getByText('Chart settings saved. Charts are recalculated when you open them.'),
  ).toBeVisible();
  await openApp(page, `/entities/${born.id}`);
  await tabOf(page, MM).click();
  const tzolkin = charts(page).locator('[data-section="tzolkin"]');
  await expect(tzolkin.getByRole('row', { name: /Ajaw/ })).toBeVisible();
  const img = tzolkin.locator('img');
  await expect(img).toHaveAttribute('src', '/api/glyph-sets/cp-mine/tzolkin-ajaw');
  await img.scrollIntoViewIfNeeded();
  await expect
    .poll(() => img.evaluate((e: HTMLImageElement) => (e.complete ? e.naturalWidth : 0)))
    .toBeGreaterThan(0);

  // Delete: the name in the button, a confirm, then the pictures are gone (the choice is left as it is, no picture is drawn).
  await openApp(page, '/settings#charts');
  const again = page.getByRole('region', { name: 'Charts', exact: true });
  await again.getByText('Add a set of your own pictures').click();
  await again.getByRole('button', { name: 'Delete the set My Day Signs' }).click();
  await expect(again).toContainText('Delete the set My Day Signs');
  await again.getByRole('button', { name: 'Keep the set' }).click();
  expect((await diary.get<{ items: unknown[] }>('/api/glyph-sets')).items).toHaveLength(1);
  await again.getByRole('button', { name: 'Delete the set My Day Signs' }).click();
  await again.getByRole('button', { name: 'Delete the set', exact: true }).click();
  await expect(page.getByText('The set My Day Signs is deleted.')).toBeVisible();
  await expect(again.getByText('No set is installed.')).toBeVisible();
  expect((await diary.get<{ items: unknown[] }>('/api/glyph-sets')).items).toHaveLength(0);
  expect((await diary.raw('GET', '/api/glyph-sets/cp-mine/tzolkin-ajaw')).status()).toBe(404);
  await openApp(page, `/entities/${born.id}`);
  await tabOf(page, MM).click();
  await expect(
    charts(page).locator('[data-section="tzolkin"]').getByRole('row', { name: /Ajaw/ }),
  ).toBeVisible();
  await expect(charts(page).locator('[data-section="tzolkin"] img')).toHaveCount(0);
  expect(auditOf(server, 'glyph_set.replace')).toHaveLength(1);
  expect(auditOf(server, 'glyph_set.delete').map((e) => e.details)).toEqual([
    { set_id: 'cp-mine' },
  ]);
});
