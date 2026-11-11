// MRE.3 T1: the Reverse engineer flow in a real browser against the real server. A case is made from a title alone, the first question
// is the one that bounds the search, and every true answer given through the form shrinks the feasible time while the true instant
// stays inside what is left. The search runs in the browser's own worker (nothing here is faked), and the browser writes the summary
// of each search back to the case, which is what these tests read as the ground truth of what the page computed.
// The person is the one of harness/mre-flow.ts: born 1990-05-15 14:30 in Kuala Lumpur.
import { expect, openApp, test } from '../fixtures.js';
import { createCase, installClock } from '../harness/mre.js';
import {
  answerFirstKnown,
  answerOrSkip,
  BORN_AT,
  cardId,
  caseIdOf,
  quiet,
  reader,
  readMeter,
  saved,
  step,
  YEAR_1990,
} from '../harness/mre-flow.js';

test.beforeEach(({ page }, info) => installClock(page, info));

const DAY_MS = 86_400_000;

test('a case made from a title alone: the first question bounds the search and each true answer shrinks the feasible time', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  void diary;

  // The section is in the navigation and starts with no cases.
  await openApp(page, '/');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Reverse engineer' })
    .click();
  await expect(page).toHaveURL(/\/rectify$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reverse engineer');
  await expect(page.getByText('No cases yet')).toBeVisible();

  // A title is all a case needs; it opens on Set-up with nothing set.
  await page.getByLabel('Title').fill('Flow case');
  await page.getByRole('button', { name: 'Create case' }).click();
  await expect(page).toHaveURL(/\/rectify\/[^/]+\/setup$/);
  const id = caseIdOf(page);
  const read = reader(diary, id);
  expect((await read()).answer_count).toBe(0);

  // With no date range nothing bounds the search: the screen says what is missing and offers the questions that would bound it.
  await step(page, 'Questions').click();
  await expect(page.getByRole('heading', { name: 'What is missing' })).toBeVisible();
  const bounding = page
    .getByText('An answer to one of these questions bounds the search:')
    .locator('..');
  await expect(
    bounding.getByRole('button', { name: 'Dates or years the birth fell in' }),
  ).toBeVisible();
  expect(await cardId(page)).toBe('birth_period');
  expect(await readMeter(page)).toMatchObject({ after: { windows: 0, days: 0 } });

  // Answer, one question at a time, what the person knows. The screen chooses the order; the tests hold to what must stay true.
  const measures: { id: string; total_ms: number; days: number }[] = [];
  for (let turn = 0; turn < 12; turn++) {
    const given = await answerOrSkip(page, read);
    if (!given) break;
    const m = given.after?.summary?.measure;
    if (m) measures.push({ id: given.id, total_ms: m.total_ms, days: m.days });
  }

  // The range came first: a range of 1990 is 365 days of 24 hours, and the note about what is missing is gone.
  expect(measures[0]).toMatchObject({ id: 'birth_period', days: 365, total_ms: 365 * DAY_MS });
  await expect(page.getByRole('heading', { name: 'What is missing' })).toBeHidden();
  // At least two more true answers were asked and given, and each one left the feasible time as it was or smaller.
  expect(measures.length).toBeGreaterThanOrEqual(3);
  for (const [i, m] of measures.entries())
    if (i > 0)
      expect(m.total_ms, `after ${m.id}`).toBeLessThanOrEqual(measures[i - 1]?.total_ms ?? 0);
  const first = measures[0]?.total_ms ?? 0;
  const final = measures.at(-1)?.total_ms ?? first;
  expect(final).toBeLessThan(first / 100);

  // What is left holds the true instant, and the page shows the figures the browser computed.
  const done = await read();
  expect(done.summary?.measure.windows).toBeGreaterThanOrEqual(1);
  const narrowest = done.summary?.best[0];
  expect(narrowest && narrowest.start <= BORN_AT && BORN_AT < narrowest.end).toBe(true);
  expect(done.answer_count).toBeGreaterThanOrEqual(measures.length);
  const meter = await readMeter(page);
  expect(meter?.before.days).toBe(365);
  expect(meter?.after.days).toBe(done.summary?.measure.days);

  // The Candidates step lists the windows of that search.
  await step(page, 'Candidates').click();
  await expect(page.getByTestId('headline')).toHaveText(
    /^\d+ windows?; narrowest .+, widest .+\.$/,
  );
  const row = page
    .getByRole('list')
    .filter({ has: page.getByRole('button', { name: 'Select this window' }) })
    .locator('li')
    .first();
  await expect(row).toContainText(/\d{4}-\d{2}-\d{2}, .+ wide/);
  await expect(row).toContainText(/\d+ answers? held/);

  // Back on the list the case carries the summary of its last search.
  await page.getByRole('link', { name: 'All cases' }).click();
  await expect(page).toHaveURL(/\/rectify$/);
  const caseRow = page.getByRole('listitem').filter({ hasText: 'Flow case' });
  await expect(caseRow).toContainText(`${done.answer_count} answers`);
  await expect(caseRow).toContainText(/\d+ windows?, \d+ days?, [\d.]+ h a day/);
  await expect(caseRow).toContainText('in a browser');
});

test('a date range typed in Set-up bounds the search by itself, and the first answer after it shrinks it', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const made = await createCase(diary, { title: 'Range in Set-up' });
  const read = reader(diary, made.id);
  await openApp(page, `/rectify/${made.id}/setup`);
  await expect(page.getByText('No range is set.')).toBeVisible();

  // The end first: a start typed with an empty end would propose the default twenty years.
  await page.getByLabel('To', { exact: true }).fill(YEAR_1990.to);
  await page.getByLabel('From', { exact: true }).fill(YEAR_1990.from);
  await expect(page.getByText(/Searching .+ to .+ \(solar dates\): 365 days/)).toBeVisible();
  await expect(saved(page)).toBeVisible();
  expect((await read()).settings.range).toEqual({ ...YEAR_1990, entered_as: 'solar' });

  // The search ran over the whole range, and the question that bounds the range is no longer the first.
  await step(page, 'Questions').click();
  await quiet(page, read);
  await expect(page.getByRole('heading', { name: 'What is missing' })).toBeHidden();
  expect(await readMeter(page)).toMatchObject({ after: { windows: 1, days: 365 } });
  expect(await cardId(page)).not.toBe('birth_period');

  const turn = await answerFirstKnown(page, read);
  expect(turn.after.summary?.measure.days).toBeLessThan(365);
  const best = turn.after.summary?.best[0];
  expect(best && best.start <= BORN_AT && BORN_AT < best.end).toBe(true);
});
