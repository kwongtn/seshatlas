// Rule packs (SPEC §6.6, §10.5, ADR-0162) and the regrouped halves (半相重组, §7.7) on the reading page, with the generic fixture pack:
// every rules pack runs (no "Use this one"), matches and the chosen half live in the page only (nothing stored or sent).
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { zipDir } from '../harness/data.js';
import { reply } from '../harness/m4.js';
import { ichingBody, serious, settled } from '../harness/m5.js';
import { FIXTURES } from '../harness/paths.js';
import { animationsDone } from '../harness/ui.js';

const PACK = zipDir(join(FIXTURES, 'packs/valid/rules-example'));
const WORKED = 'Career, nuclear 未济, line 3 moving';
const RULE_TEXT = [
  'career-nuclear-64-line-3',
  'example-two',
  'example-three',
  'example-four',
  WORKED,
  '事业，互卦未济，三爻动',
  'Example rule two',
  'Example rule three',
  'Example rule four',
];
const TITLE = 'Regrouped halves (半相重组)';

const matched = (page: Page) => page.getByRole('list', { name: 'Matched rules' });
const regrouped = (page: Page) => page.getByRole('region', { name: TITLE });
const rows = (page: Page) => regrouped(page).getByRole('listitem');
const openRegroup = (page: Page) => page.locator('.regroup summary').click();

/** Opens a reading and waits for the rules to have been read, so that "no badge" means no match. */
async function openReading(page: Page, id: string) {
  const rules = page.waitForResponse(/\/api\/methods\/rules-example[^/]*\/data/);
  await openApp(page, `/readings/${id}`);
  await rules;
  await settled(page);
  await page.waitForLoadState('networkidle');
}

async function reading(diary: Diary, lines: number[], over: Record<string, unknown> = {}) {
  return (await diary.createReading(ichingBody(lines, over))).reading.id;
}

/** The worked case of the fixture: tagged `career`, with an accepted interpretation holding one open prediction. */
async function workedCase(diary: Diary) {
  const id = await reading(diary, [7, 8, 9, 8, 7, 7], { tags: ['career'] });
  await diary.send('POST', `/api/readings/${id}/interpretations`, {
    channel: 'paste',
    author: { provider: 'local', model: 'e2e-model' },
    body_markdown: reply('Wait.', 'Something to check.', []),
  });
  const detail = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(detail.predictions.map((p) => p.status)).toEqual(['open']);
  return id;
}

async function expectRows(page: Page, numbers: number[]) {
  await expect(rows(page).locator('.pair')).toHaveText(['12', '21', '13', '31', '23', '32']);
  await expect(rows(page).locator('strong')).toHaveText(numbers.map((n) => `Hexagram ${n}`));
}

/** Everything this origin keeps in web storage and IndexedDB, as one string. */
const stored = (page: Page) =>
  page.evaluate(async () => {
    const dump: unknown[] = [Object.entries(localStorage), Object.entries(sessionStorage)];
    const done = <T>(r: IDBRequest<T>) =>
      new Promise<T>((ok, no) => {
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      });
    for (const { name } of await indexedDB.databases()) {
      const db = await done(indexedDB.open(name as string));
      for (const s of db.objectStoreNames) {
        const store = db.transaction(s).objectStore(s);
        dump.push(name, s, await done(store.getAllKeys()), await done(store.getAll()));
      }
      db.close();
    }
    return JSON.stringify(dump);
  });

test('a rules pack flags readings, the regrouped halves follow the chosen half, nothing is stored or sent', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const sent: string[] = [];
  page.on('request', (r) => {
    if (['POST', 'PUT', 'PATCH'].includes(r.method())) sent.push(r.postData() ?? '');
  });

  // Import through Settings as the administrator: listed, and there is nothing to choose.
  await openApp(page, '/settings/packs');
  await page
    .getByLabel('Pack file (.zip)')
    .setInputFiles({ name: 'rules-example.zip', mimeType: 'application/zip', buffer: PACK });
  await page.getByRole('button', { name: 'Check and install' }).click();
  const methods = page.getByRole('region', { name: 'Method packs' });
  const group = methods
    .locator('.group')
    .filter({ has: page.getByRole('heading', { level: 3, name: 'Rules', exact: true }) });
  await expect(group.getByRole('heading', { level: 4, name: 'rules-example' })).toBeVisible();
  await expect(group.getByRole('button', { name: /^Use this one/ })).toHaveCount(0);
  await expect(group).not.toContainText('In use');

  const worked = await workedCase(diary);
  const plain = await reading(diary, [7, 8, 9, 8, 7, 7]);
  const oneHalf = await reading(diary, [7, 7, 8, 7, 7, 6]);
  const bothHalves = await reading(diary, [7, 9, 8, 7, 6, 8]);
  // Lines 1 and 6 move: only the upper half regroups to 28, which `example-four` asks for.
  const flip = await reading(diary, [9, 7, 8, 7, 7, 6], { question_category: 'career' });

  await openReading(page, plain);
  await expect(matched(page)).toHaveCount(0);

  await openReading(page, oneHalf);
  await expect(rows(page).first()).toBeHidden();
  await openRegroup(page);
  await expectRows(page, [28, 61, 43, 10, 9, 44]);
  for (const [i, name] of ['大过', '中孚', '夬', '履', '小畜', '姤'].entries())
    await expect(rows(page).nth(i)).toContainText(name);

  await openReading(page, bothHalves);
  await openRegroup(page);
  await expect(regrouped(page)).toContainText('choose the half to regroup');
  await expect(rows(page)).toHaveCount(0);
  await regrouped(page).getByRole('radio', { name: 'Lower half' }).check();
  await expectRows(page, [49, 38, 17, 54, 21, 55]);
  await page.reload();
  await settled(page);
  await openRegroup(page);
  await expect(regrouped(page).getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(rows(page)).toHaveCount(0);

  await openReading(page, flip);
  await openRegroup(page);
  await expect(matched(page)).toHaveCount(0);
  await regrouped(page).getByRole('radio', { name: 'Upper half' }).check();
  await expect(matched(page)).toHaveText('Example rule four');
  await regrouped(page).getByRole('radio', { name: 'Lower half' }).check();
  await expect(matched(page)).toHaveCount(0);

  await openReading(page, worked);
  await expect(matched(page)).toHaveText(WORKED);
  // A write from this page: the outcome closes the prediction, so the rule that wants an open one lets go.
  const before = sent.length;
  await page.getByRole('button', { name: 'Record what happened' }).click();
  const dialog = page.getByRole('dialog', { name: 'What happened?' });
  await dialog.getByText('It happened', { exact: true }).click();
  await dialog.getByLabel('What happened').fill('It did.');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(matched(page)).toHaveCount(0);
  expect(sent.length).toBeGreaterThan(before);
  for (const text of RULE_TEXT) {
    expect(sent.join('\n'), 'request bodies').not.toContain(text);
  }

  const kept = await stored(page);
  expect(kept, 'the dump sees what the app stores').toContain('seshatlas:last-user');
  for (const text of RULE_TEXT) expect(kept, 'web storage and IndexedDB').not.toContain(text);
});

for (const locale of ['en', 'zh-CN'] as const)
  for (const scheme of ['light', 'dark'] as const)
    test(`axe: a badge and the open regrouped halves (${locale}, ${scheme})`, async ({
      page,
      diary,
    }) => {
      const imported = await diary.importPack(PACK);
      expect(imported.ok(), await imported.text()).toBe(true);
      const id = await workedCase(diary);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await openReading(page, id);
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.locator('.rules .badge')).toBeVisible();
        await openRegroup(page);
        await expect(page.locator('.regroup li')).toHaveCount(6);
        await animationsDone(page);
        expect.soft(await serious(page), `${width}px`).toEqual([]);
      }
    });
