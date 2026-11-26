// M6.1 chart-data packs (ADR-0045, ADR-0052, ADR-0054): the chart adapters list their schools and presets in Settings > Packs, a
// second 紫微斗数 pack is imported, chosen ("Use this one") and changes exactly what it lists, a school changes exactly what
// the school presets, a hostile chart-data pack is refused with a plain message and nothing installed, and the school list of
// Settings > Charts follows the pack in use. Fixtures: `fixtures/packs/valid/ziwei-alt` (紫微 always 陷, 左辅 starts from 戌, one
// star of its own; hand-derived in `packages/core/src/providers/ziwei-data.test.ts`) and `fixtures/packs/invalid/*-data-*`.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { zipDir } from '../harness/data.js';
import { BORN, person } from '../harness/m6.js';
import { birthCharts, rows } from '../harness/m61.js';
import { FIXTURES } from '../harness/paths.js';

const ALT_DIR = join(FIXTURES, 'packs/valid/ziwei-alt');
const ALT = 'Zi Wei test pack';
const ZIWEI = 'Zi Wei Dou Shu: common tables and schools';
const BAZI = 'Bazi: common tables and conventions';
const WESTERN = 'Western astrology (aspects, orbs, bodies)';

const methods = (page: Page) => page.getByRole('region', { name: 'Method packs' });
const row = (page: Page, name: string) =>
  methods(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 4, name, exact: true }) });
const charts = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const zwGroup = (page: Page) =>
  charts(page).getByRole('group', { name: '紫微斗数 · Zi Wei Dou Shu' });
const upload = async (page: Page, name: string, dir: string) => {
  await page.getByLabel('Pack file (.zip)').setInputFiles({
    name: `${name}.zip`,
    mimeType: 'application/zip',
    buffer: zipDir(dir),
  });
  await page.getByRole('button', { name: 'Check and install' }).click();
};

/** The 紫微斗数 tab of a person (the first tab): its palace table as rows of text, keyed by palace. */
async function palaces(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  const table = birthCharts(page).getByRole('table', { name: /the twelve palaces/ });
  await expect(table).toBeVisible();
  const byName = new Map<string, string[]>();
  for (const r of await rows(table)) byName.set((r[0] ?? '').split(' ')[0] as string, r);
  // columns: palace, 干支, 主星, 辅星, 杂曜, 四化, 亮度
  return { table, palace: (name: string) => byName.get(name) as string[] };
}

const summary = (page: Page, term: string) =>
  birthCharts(page)
    .getByRole('tabpanel')
    .locator('dl > div')
    .filter({ has: page.locator('dt', { hasText: term }) })
    .locator('dd')
    .first();

test('Settings > Packs: the chart adapters are listed with their schools and presets, beside the I Ching', async ({
  page,
  diary,
}) => {
  void diary; // logged in
  await openApp(page, '/settings/packs');
  const list = methods(page);
  await expect(list.getByRole('heading', { level: 3 })).toHaveText([
    BAZI,
    'Appearance', // the chart styles (M7.7): chosen per picture family in Settings > Charts, so no "Use this one"
    'Feng Shui: Eight Mansions, 24 mountains, Lo Shu palaces, periods and year positions (tables)', // MM.7: the same
    'Gematria: the Hebrew letters and five ciphers (numbers only)', // MM.3c: the same
    'Hebrew date: month names, Omer pairings, the 72 names', // MM.3b: a built-in chart pack, off until switched on in Settings > Charts
    'Human Design: wheel, centres, channels and ordered rules (ids and numbers)', // MM.6: the same
    'I Ching',
    'KP (Krishnamurti Paddhati): the 249-part table of sign, star, sub and sub-sub lords', // MM.5c: the same
    'Mesoamerican calendars: names and conventions', // MM.3a: the same
    'Numerology: letter tables, sets of master numbers and conventions (numbers only)', // MM.3c: the same
    'Reverse engineer: default questions', // MRE: its one built-in pack (events and techniques included), no "Use this one"
    'Vedic (Jyotish): rashi, nakshatras, dignities, dasha and panchang tables', // MM.5a: the same
    WESTERN,
    ZIWEI,
  ]);
  await expect(row(page, ZIWEI)).toContainText('In use for new readings');
  await expect(row(page, ZIWEI)).toContainText(
    'Schools: Common, Zhongzhou, Year starts at 立春, Late 子 hour keeps the day',
  );
  await expect(row(page, BAZI)).toContainText(
    'Schools: Common, Day changes at 23:00, Luck start to the minute, Boundaries by day, Classical ten god names, Show 纳音 and 十二长生',
  );
  await expect(row(page, WESTERN)).toContainText(
    'Orb presets: Modern, Traditional (Lilly moieties), Tight',
  );
  // Languages are names, not codes; built-ins have nothing to choose.
  await expect(row(page, ZIWEI)).toContainText(/Languages: .*Chinese/);
  await expect(row(page, ZIWEI)).not.toContainText('zh-CN');
  await expect(list.getByRole('button', { name: /^Use this one/ })).toHaveCount(0);
  await expect(list).toContainText(
    'Chart data packs let you replace star tables, schools, aspects and orbs',
  );
});

test('a second 紫微 pack: import, choose, the chart changes as the pack says, and back again restores the built-in values', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const mira = await person(diary, 'Mira Chart');

  // The built-in chart first: 紫微 is 庙 at 午, 左辅 is in 官禄 (戌), no star of the pack's own.
  const before = await palaces(page, mira.id);
  expect(before.palace('命宫')[6]).toContain('紫微(庙)');
  expect(before.palace('官禄')[3]).toContain('左辅');
  expect(before.palace('夫妻')[3]).not.toContain('左辅');
  expect(before.palace('田宅')[3]).not.toContain('测试星');
  const builtIn = await rows(before.table);
  await expect(birthCharts(page)).toContainText('Chart-data pack: ziwei-default@1.0.0');

  // Import it through Settings: it appears next to the built-in, which stays in use.
  await openApp(page, '/settings/packs');
  await upload(page, 'ziwei-alt', ALT_DIR);
  const use = methods(page).getByRole('button', { name: `Use this one: ${ALT}` });
  await expect(use).toBeVisible();
  await expect(row(page, ALT)).toContainText('Imported');
  await expect(row(page, ALT)).toContainText('Schools: Alt, Plain');
  await expect(row(page, ALT)).toContainText('CC0-1.0');
  await expect(row(page, ZIWEI)).toContainText('In use for new readings');
  await expect(row(page, ALT)).not.toContainText('In use for new readings');
  // Importing chose nothing: the same chart.
  expect(await rows((await palaces(page, mira.id)).table)).toEqual(builtIn);

  // Choosing is the person's own act.
  await openApp(page, '/settings/packs');
  await use.click();
  await expect(row(page, ALT)).toContainText('In use for new readings');
  await expect(row(page, ZIWEI)).not.toContainText('In use for new readings');

  // The pack's changes, and only those: 紫微 陷 at 午, 左辅 from 戌 to 辰, one star of its own at 酉.
  const alt = await palaces(page, mira.id);
  expect(alt.palace('命宫')[6]).toContain('紫微(陷)');
  expect(alt.palace('夫妻')[3]).toContain('左辅');
  expect(alt.palace('官禄')[3]).not.toContain('左辅');
  expect(alt.palace('田宅')[3]).toContain('测试星');
  const changed = (await rows(alt.table)).flatMap((r, i) =>
    r.some((cell, j) => cell !== builtIn[i]?.[j]) ? [r[0]?.split(' ')[0]] : [],
  );
  // 命宫 (亮度 of 紫微), 夫妻 and 官禄 (左辅 moved), 田宅 (the new star): four palaces and no other.
  expect(changed.sort()).toEqual(['命宫', '夫妻', '官禄', '田宅'].sort());
  const charts = birthCharts(page);
  await expect(charts).toContainText('School: Alt; Chart-data pack: ziwei-alt@1.0.0');
  await expect(charts).toContainText('Stars the pack moved or added: 左辅 戌→辰、测试星 –→酉');
  // The calculation names its pack in the saved snapshot too (the person's record of what was used).
  const { charts: all } = await diary.get<{
    charts: {
      provider_id: string;
      payload: { chart_data?: { pack: string; school: string } } | null;
    }[];
  }>(`/api/entities/${mira.id}/charts`);
  expect(all.find((c) => c.provider_id === 'ziwei')?.payload?.chart_data).toMatchObject({
    pack: 'ziwei-alt@1.0.0',
    school: 'alt',
  });

  // Back to the built-in: every value is the built-in's again, and the pack is not named.
  await openApp(page, '/settings/packs');
  await methods(page)
    .getByRole('button', { name: `Use this one: ${ZIWEI}` })
    .click();
  await expect(row(page, ZIWEI)).toContainText('In use for new readings');
  const back = await palaces(page, mira.id);
  expect(await rows(back.table)).toEqual(builtIn);
  await expect(birthCharts(page)).toContainText('Chart-data pack: ziwei-default@1.0.0');
  await expect(birthCharts(page)).not.toContainText('ziwei-alt');
});

test('a school changes exactly what it presets: 立春 turns the year of a boundary birth and nothing of an ordinary one; an option set by hand beats the school', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  // 2024-02-06: after 立春 (4 Feb) and before 正月初一 (10 Feb), so the two conventions name different years.
  const tia = await person(diary, 'Tia Boundary', {
    birth: { ...BORN, datetime: '2024-02-06T12:00:00+08:00' },
  });
  const mira = await person(diary, 'Mira Chart'); // 2000-08-16, far from any boundary
  await palaces(page, tia.id);
  await expect(summary(page, '干支')).toHaveText(/^癸卯 /);
  const tiaPalaces = await rows((await palaces(page, tia.id)).table);
  const miraPalaces = await rows((await palaces(page, mira.id)).table);

  // Settings > Charts: the school list of the pack in use; choose 立春 and save.
  await openApp(page, '/settings#charts');
  const school = zwGroup(page).getByRole('combobox', { name: 'School', exact: true });
  await expect(school.locator('option')).toHaveText([
    'Pack default: Common',
    'Common',
    'Zhongzhou',
    'Year starts at 立春',
    'Late 子 hour keeps the day',
  ]);
  await school.selectOption({ label: 'Year starts at 立春' });
  await expect(
    zwGroup(page).getByText('The birth year and the periods change at 立春 instead of 正月初一.'),
  ).toBeVisible();
  await charts(page).getByRole('button', { name: 'Save: Charts' }).click();
  await expect(page.getByText('Chart settings saved.')).toBeVisible();

  // The boundary birth moves to the next year; the page names the school and the pack.
  await palaces(page, tia.id);
  await expect(summary(page, '干支')).toHaveText(/^甲辰 /);
  await expect(birthCharts(page)).toContainText('School: Year starts at 立春');
  await expect(birthCharts(page)).toContainText('Chart-data pack: ziwei-default@1.0.0');
  await expect(birthCharts(page)).toContainText(
    'Where the birth year turns: 立春 · start of spring',
  );
  expect(await rows((await palaces(page, tia.id)).table)).not.toEqual(tiaPalaces);
  // An ordinary birth is untouched: the school presets only the year and period turns.
  expect(await rows((await palaces(page, mira.id)).table)).toEqual(miraPalaces);

  // An option the person sets by hand wins over the school (ADR-0052): back to 正月初一 for the year.
  await openApp(page, '/settings#charts');
  await expect(school).toHaveValue('lichun-boundary');
  await zwGroup(page)
    .getByRole('combobox', { name: 'Where the birth year turns', exact: true })
    .selectOption('normal');
  await charts(page).getByRole('button', { name: 'Save: Charts' }).click();
  await expect(page.getByText('Chart settings saved.')).toBeVisible();
  await palaces(page, tia.id);
  await expect(summary(page, '干支')).toHaveText(/^癸卯 /);
  await expect(birthCharts(page)).toContainText('School: Year starts at 立春');
});

test('Settings > Charts follows the pack in use: its name, its schools and its way back', async ({
  page,
  diary,
}) => {
  const r = await diary.importPack(zipDir(ALT_DIR));
  expect(r.ok(), await r.text()).toBe(true);
  await openApp(page, '/settings#charts');
  await expect(zwGroup(page)).toContainText(
    'Chart-data pack in use: Zi Wei Dou Shu: common tables and schools (ziwei-default@1.0.0).',
  );
  await expect(
    zwGroup(page).getByRole('combobox', { name: 'School', exact: true }).locator('option'),
  ).toHaveCount(5);

  await diary.updateSettings({ method_packs: { active: { ziwei: 'ziwei-alt' } } });
  await page.reload();
  await expect(zwGroup(page)).toContainText(`Chart-data pack in use: ${ALT} (ziwei-alt@1.0.0).`);
  const school = zwGroup(page).getByRole('combobox', { name: 'School', exact: true });
  await expect(school.locator('option')).toHaveText(['Pack default: Alt', 'Alt', 'Plain']);
  await expect(school).toHaveValue('');
  // The western and 八字 groups name their own packs, not the 紫微 one.
  await expect(
    charts(page)
      .getByRole('group', { name: 'Western chart' })
      .getByRole('combobox', { name: 'Orb preset' })
      .locator('option'),
  ).toHaveText(['Pack default: Modern', 'Modern', 'Traditional (Lilly moieties)', 'Tight']);

  // "Choose another pack" leads to the list, where the choice is made.
  await zwGroup(page).getByRole('link', { name: 'Choose another pack' }).click();
  await expect(page).toHaveURL(/\/settings\/packs#methods$/);
  await expect(row(page, ALT)).toContainText('In use for new readings');

  // Remove the choice by switching back: the school list is the built-in's again.
  await methods(page)
    .getByRole('button', { name: `Use this one: ${ZIWEI}` })
    .click();
  await expect(row(page, ZIWEI)).toContainText('In use for new readings');
  await openApp(page, '/settings#charts');
  await expect(
    zwGroup(page).getByRole('combobox', { name: 'School', exact: true }).locator('option'),
  ).toHaveCount(5);
});

test.describe('a hostile chart-data pack', () => {
  for (const [folder, message] of [
    [
      'ziwei-data-bad-reference',
      '`s.transformations` names `missing`, which the file does not define.',
    ],
    [
      'ziwei-data-reserved-key',
      'The data uses a reserved key (__proto__, constructor or prototype).',
    ],
    ['ziwei-data-bad-label', 'A brightness row needs a star name and 12 labels'],
    [
      'bazi-data-bad-hidden-stems',
      '`t.branches` is not valid: a mapping of branches (子 to 亥) to one to three different stems.',
    ],
  ] as const) {
    test(`${folder}: refused in plain words, nothing installed`, async ({ page, diary }) => {
      const ids = async () =>
        (await diary.get<{ items?: { id: string }[] } | { id: string }[]>(
          '/api/methods',
        )) as unknown;
      const before = JSON.stringify(await ids());
      await openApp(page, '/settings/packs');
      await upload(page, folder, join(FIXTURES, 'packs/invalid', folder));
      await expect(page.getByText('The pack was not installed')).toBeVisible();
      await expect(page.getByText('Nothing was changed.', { exact: false })).toBeVisible();
      await expect(page.getByText(message, { exact: false })).toBeVisible();
      // Nothing was installed: the lists are the same, and the pack is nowhere to be chosen.
      expect(JSON.stringify(await ids())).toBe(before);
      const installed = await diary.get<{ items?: { id?: string; pack_id?: string }[] }>(
        '/api/packs',
      );
      expect(JSON.stringify(installed)).not.toContain(folder.replace('-data-', '-'));
      await expect(methods(page).getByRole('button', { name: /^Use this one/ })).toHaveCount(0);
      // I Ching, 紫微, 八字 and western, the three built-in chart styles (M7.7), the one Reverse engineer pack (MRE) and the Mesoamerican, Hebrew, Human Design, Vedic, Feng Shui, Numerology, Gematria and KP packs (MM).
      await expect(methods(page).getByRole('listitem')).toHaveCount(16);
    });
  }
});
