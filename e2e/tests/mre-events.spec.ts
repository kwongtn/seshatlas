// MRE.6 B1: the Life events step in a real browser against the real server. Dated events are entered per kind from the active pack,
// several of each, and saved on their own (the quiet "Saved" of the frame). They survive a reload, a removal is a cleared answer, they
// leave through no bundle, and the step holds at 390 px. The events are answers of the pack's event questions (`marriage#1`, ...),
// so the API read here is the ground truth of what the page saved.
import type { Page } from '@playwright/test';
import type { CaseView } from '../../packages/core/src/rectify/api.js';
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { axeScan } from '../harness/m86.js';
import { createCase, installClock, readCase } from '../harness/mre.js';
import { caseIdOf, saved } from '../harness/mre-flow.js';

test.beforeEach(({ page }, info) => installClock(page, info));

const WORD = 'quillmark event';
const MARRIAGE = 'Date of a marriage';
const BEREAVEMENT = 'Date of the death of a close relative';

/** Opens the form of a kind and saves one entry. */
async function enter(
  page: Page,
  what: string,
  f: {
    precision: string;
    year: string;
    month?: string;
    day?: string;
    confidence?: string;
    note?: string;
  },
) {
  await page.getByRole('button', { name: `Add an entry: ${what}` }).click();
  await page.getByLabel('How exact is the date').selectOption(f.precision);
  await page.getByLabel('Year').fill(f.year);
  if (f.month) await page.getByLabel(/^Month/).fill(f.month);
  if (f.day) await page.getByLabel(/^Day/).fill(f.day);
  if (f.confidence) await page.getByRole('radio', { name: f.confidence }).check();
  if (f.note) await page.getByLabel(/^Note/).fill(f.note);
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('button', { name: 'Save entry' })).toHaveCount(0);
}

const events = (c: CaseView) =>
  Object.fromEntries(
    Object.entries(c.answers).map(([key, a]) => [
      key,
      a.state === 'answered' && a.value?.kind === 'event'
        ? [a.value.date, a.precision, a.confidence]
        : a.state,
    ]),
  );

test('three events are entered through the page, persist across a reload, one is removed, and none reaches a bundle', async ({
  page,
  diary,
}) => {
  const made = await createCase(diary, { title: 'Quillmark title' });
  await openApp(page, `/rectify/${made.id}/events`);
  const id = caseIdOf(page);

  // The step is a tab between Questions and Candidates, with its own heading, and the Questions step links to it.
  const tabs = page.getByRole('navigation', { name: 'Steps of this case' }).getByRole('link');
  await expect(tabs).toHaveText(['Set-up', 'Questions', 'Life events', 'Candidates', 'Review']);
  await expect(tabs.nth(2)).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Life events');
  await expect(page.getByRole('region', { name: 'How entries are used' })).toContainText(
    'never remove one',
  );
  const count = page.getByRole('status').filter({ hasText: 'events entered' });
  await expect(count).toHaveText('0 events entered');

  await enter(page, MARRIAGE, { precision: 'month', year: '2015', month: '6' });
  await enter(page, MARRIAGE, { precision: 'year', year: '2020', confidence: 'Certain' });
  await enter(page, BEREAVEMENT, {
    precision: 'day',
    year: '2019',
    month: '3',
    day: '9',
    note: WORD,
  });
  await expect(count).toHaveText('3 events entered');
  await expect(saved(page)).toBeVisible();
  await expect
    .poll(async () => events(await readCase(diary, id)))
    .toEqual({
      'marriage#1': ['2015-06', 'month', 'think_so'],
      'marriage#2': ['2020', 'year', 'certain'],
      'bereavement#1': ['2019-03-09', 'day', 'think_so'],
    });

  // They are still there after a reload, under their kinds, with the note.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Life events');
  await expect(count).toHaveText('3 events entered');
  const marriage = page.locator('[data-kind="marriage"]');
  await expect(marriage.getByRole('listitem')).toHaveText([
    /2015-06 · To the month · I think so/,
    /2020 · To the year · Certain/,
  ]);
  await expect(page.locator('[data-kind="bereavement"]')).toContainText(WORD);

  // Removing one clears its answer; the other marriage keeps its number.
  await page.getByRole('button', { name: `Remove entry 2: ${MARRIAGE}` }).click();
  await expect(count).toContainText('2 events entered');
  await expect
    .poll(async () => events(await readCase(diary, id)))
    .toMatchObject({ 'marriage#1': ['2015-06', 'month', 'think_so'], 'marriage#2': 'cleared' });

  // The Questions step leads here.
  await page
    .getByRole('navigation', { name: 'Steps of this case' })
    .getByRole('link', { name: 'Questions' })
    .click();
  await page.getByRole('link', { name: 'Add life events' }).click();
  await expect(page).toHaveURL(/\/events$/);

  // Nothing of a case, its title or a note, is in a reading's bundle (the control: the bundle does hold the reading).
  const { reading } = await diary.createReading(
    readingBody({ question: 'Quillreading about the harbour?' }),
  );
  const preview = await diary.send<{ markdown: string; json: unknown }>(
    'POST',
    `/api/readings/${reading.id}/bundle-preview`,
    { redaction_profile: 'none' },
  );
  const text = `${preview.markdown}\n${JSON.stringify(preview.json)}`.toLowerCase();
  expect(text).toContain('quillreading');
  for (const secret of [WORD, 'quillmark title', '2015-06', '2019-03-09'])
    expect(text).not.toContain(secret);
});

test('a kind can be skipped and taken back, and a wrong date is refused with nothing saved', async ({
  page,
  diary,
}) => {
  const made = await createCase(diary, { title: 'Skips' });
  await openApp(page, `/rectify/${made.id}/events`);
  await page.getByRole('button', { name: `Skip: ${MARRIAGE}` }).click();
  await expect(page.locator('[data-kind="marriage"]')).toContainText('Skipped.');
  await expect
    .poll(async () => events(await readCase(diary, made.id)))
    .toEqual({ 'marriage#1': 'skipped' });
  await page.getByRole('button', { name: `Enter dates after all: ${MARRIAGE}` }).click();
  await expect
    .poll(async () => events(await readCase(diary, made.id)))
    .toEqual({ 'marriage#1': 'cleared' });

  await page.getByRole('button', { name: `Add an entry: ${MARRIAGE}` }).click();
  await page.getByLabel('How exact is the date').selectOption('day');
  await page.getByLabel('Year').fill('2015');
  await page.getByLabel(/^Month/).fill('2');
  await page.getByLabel(/^Day/).fill('30');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('alert')).toContainText('incomplete or cannot exist');
  expect(events(await readCase(diary, made.id))).toEqual({ 'marriage#1': 'cleared' });
});

test('holds at 390 px: no sideways scroll, no accessibility violation with entries, a form open and a kind skipped', async ({
  page,
  diary,
}) => {
  const made = await createCase(diary, {
    title: 'Narrow',
    answers: {
      'marriage#1': {
        state: 'answered',
        value: { kind: 'event', category: 'marriage', date: '2015-06', note: 'a short note' },
        precision: 'month',
        confidence: 'think_so',
      },
      'divorce#1': { state: 'skipped' },
    },
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, `/rectify/${made.id}/events`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Life events');
  await expect(page.locator('[data-kind="marriage"]').getByRole('listitem')).toBeVisible();

  const sideways = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  expect(await sideways()).toBeLessThanOrEqual(0);
  expect((await axeScan(page, true)).lines).toEqual([]);

  await page.getByRole('button', { name: `Edit entry 1: ${MARRIAGE}` }).click();
  await expect(page.getByRole('button', { name: 'Save entry' })).toBeVisible();
  expect(await sideways()).toBeLessThanOrEqual(0);
  expect((await axeScan(page, true)).lines).toEqual([]);
});
