// MRE.3 T1: changing answers after the fact, in a real browser against the real server. Editing an answer on Review shows what that change
// did to the feasible time (the page's own search, in the browser worker); a deliberately wrong answer makes the search name the
// answers that cannot all be true together; ignoring the wrong one brings the windows back exactly as they were, and keeps the answer.
// Cases are made through the API with the person of harness/mre-flow.ts (born 1990-05-15 14:30, Kuala Lumpur); the edits are the page's.
import { expect, openApp, test } from '../fixtures.js';
import { createCase, installClock, patchCase } from '../harness/mre.js';
import {
  API_ANSWERS,
  pressRunIfAsked,
  quiet,
  reader,
  readMeter,
  step,
  WRONG_WEEKDAY,
} from '../harness/mre-flow.js';

test.beforeEach(({ page }, info) => installClock(page, info));

test('editing an answer on Review shows what it did to the feasible time, and Undo puts it back', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const made = await createCase(diary, {
    title: 'Review edit',
    answers: { birth_period: API_ANSWERS.birth_period, month_pillar: API_ANSWERS.month_pillar },
  });
  const read = reader(diary, made.id);
  await openApp(page, `/rectify/${made.id}/review`);
  await quiet(page, read);

  // The first result stands alone: every answer together, from the whole range to what the month pillar leaves.
  await expect(page.getByText('All answers together')).toBeVisible();
  const standing = await readMeter(page);
  expect(standing?.before).toMatchObject({ windows: 1, days: 365 });
  expect(standing?.after.days).toBeLessThan(365);
  const month = page.locator('[data-answer="month_pillar"]');
  await expect(month).toContainText('辛巳');
  await expect(month).toContainText('Used to narrow the search');
  await expect(page.getByText('It ran in this browser.')).toBeVisible();

  // Narrow the date range to May: the answer is saved and the search runs again by itself.
  await page.getByRole('button', { name: 'Edit: Dates or years the birth fell in' }).click();
  const editor = page.locator('[data-answer="birth_period"] form');
  await editor.getByLabel('From', { exact: true }).fill('1990-05-01');
  await editor.getByLabel('To', { exact: true }).fill('1990-05-31');
  await editor.getByRole('button', { name: 'Save' }).click();

  // The effect of the change: the time that was left, then what is left now, and the same figures in the summary the case keeps.
  await expect(page.locator('[data-answer="birth_period"]')).toContainText(
    '1990-05-01 to 1990-05-31',
  );
  await expect
    .poll(
      async () => {
        await pressRunIfAsked(page);
        return (await readMeter(page))?.before.days;
      },
      { message: 'the diff starts from the old result' },
    )
    .toBe(standing?.after.days);
  const diff = await readMeter(page);
  expect(diff?.after.days).toBeLessThan(diff?.before.days ?? 0);
  const edited = await read();
  await expect.poll(async () => (await read()).summary?.measure.days).toBe(diff?.after.days);
  expect(edited.answers.birth_period?.history).toHaveLength(1);

  // Undo is one step back: the old range returns, and the diff runs the other way.
  await page.getByRole('button', { name: 'Undo: Dates or years the birth fell in' }).click();
  await expect(page.locator('[data-answer="birth_period"]')).toContainText(
    '1990-01-01 to 1990-12-31',
  );
  await expect
    .poll(
      async () => {
        await pressRunIfAsked(page);
        return (await readMeter(page))?.after.days;
      },
      { message: 'the diff runs back up' },
    )
    .toBe(standing?.after.days);
  expect((await readMeter(page))?.before.days).toBe(diff?.after.days);
});

test('a deliberately wrong answer is named as a conflict, and ignoring it brings back the same windows', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  // The person skipped the weekday question earlier; the other three answers are true.
  const made = await createCase(diary, {
    title: 'Review conflict',
    answers: { ...API_ANSWERS, weekday: { state: 'skipped' } },
  });
  const read = reader(diary, made.id);
  await openApp(page, `/rectify/${made.id}/candidates`);
  await quiet(page, read);
  const headline = page.getByTestId('headline');
  const windows = page.locator('[data-window]');
  await expect(headline).toHaveText(/^1 window; narrowest 1 d, widest 1 d\.$/);
  const before = {
    id: await windows.first().getAttribute('data-window'),
    text: await windows.first().textContent(),
  };
  await expect(page.getByRole('heading', { name: 'Answers that disagree' })).toBeHidden();

  // Fill the weekday in, wrongly (Friday; the true day is a Tuesday). It is a skipped answer coming back, so it is "Answer", not "Edit".
  await step(page, 'Review').click();
  const row = page.locator('[data-answer="weekday"]');
  await expect(row).toContainText('Skipped');
  await page.getByRole('button', { name: 'Answer: Day of the week of the birth' }).click();
  const editor = row.locator('form');
  await editor.getByLabel('Weekday').selectOption({ label: 'Friday' });
  await editor.getByLabel('Confidence').selectOption({ label: 'Certain' });
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(row).toContainText('Friday');

  // Nothing fits any more, and the page says so before the next screen does.
  await expect
    .poll(
      async () => {
        await pressRunIfAsked(page);
        return (await readMeter(page))?.after.windows;
      },
      { message: 'the wrong answer empties the result' },
    )
    .toBe(0);
  await expect(
    page.getByText('No time is left that fits all these answers.').first(),
  ).toBeVisible();

  // Candidates names the set that cannot all be true, the range and the pillars among them, and does not say which one is wrong.
  await step(page, 'Candidates').click();
  await expect(headline).toHaveText('No window fits all the answers given.');
  const conflicts = page.getByRole('heading', { name: 'Answers that disagree' }).locator('..');
  await expect(conflicts).toContainText('Set 1');
  for (const name of [
    'Dates or years the birth fell in',
    'Month pillar (月柱) of the birth',
    'Day pillar (日柱) of the birth',
    'Day of the week of the birth',
  ])
    await expect(conflicts.getByText(name, { exact: true })).toBeVisible();
  await expect(windows).toHaveCount(0);

  // Ignoring the wrong answer keeps it and leaves it out of the search: the same window comes back, with the same id and the same row.
  await conflicts
    .getByRole('button', { name: 'Ignore the answer: Day of the week of the birth' })
    .click();
  await expect(headline).toHaveText(/^1 window; narrowest 1 d, widest 1 d\.$/);
  await expect(page.getByRole('heading', { name: 'Answers that disagree' })).toBeHidden();
  expect(await windows.first().getAttribute('data-window')).toBe(before.id);
  expect(await windows.first().textContent()).toBe(before.text);
  const kept = await read();
  expect(kept.settings.ignored_answers).toEqual(['weekday']);
  expect(kept.answers.weekday).toMatchObject({
    state: 'answered',
    value: { kind: 'weekday', weekday: 5 },
  });

  // Review shows it greyed and ignored, and its audit says the value is kept and left out.
  await step(page, 'Review').click();
  await expect(row).toContainText('Ignored');
  await expect(row).toContainText(
    'Ignored by choice. The value is kept, and the search leaves it out.',
  );
});

test('the conflict comes back when the ignored answer is used again', async ({ page, diary }) => {
  test.setTimeout(90_000);
  const made = await createCase(diary, {
    title: 'Review use again',
    answers: API_ANSWERS,
  });
  const read = reader(diary, made.id);
  // The wrong weekday is already ignored: the windows are the true ones.
  await patchCase(diary, made.id, {
    answers: { weekday: WRONG_WEEKDAY },
    settings: { ...(await read()).settings, ignored_answers: ['weekday'] },
  });
  await openApp(page, `/rectify/${made.id}/review`);
  await quiet(page, read);
  const row = page.locator('[data-answer="weekday"]');
  await expect(row).toContainText('Ignored');
  await page.getByRole('button', { name: 'Stop ignoring: Day of the week of the birth' }).click();

  await step(page, 'Candidates').click();
  await expect(page.getByTestId('headline')).toHaveText('No window fits all the answers given.');
  await expect(page.getByRole('heading', { name: 'Answers that disagree' })).toBeVisible();
});
