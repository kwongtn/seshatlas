// MRE.3 T1: coming back to a case, and a search that does not finish, in a real browser against the real server. The address of a case
// goes to the step the person was last on (kept in this browser only); a reload keeps the screen, the saved answers and the result;
// leaving a case writes a saved version; and when a search fails, the answers stay saved and editable and the browser can take over.
// The failing search is a real one: the operator allows one server search a day (SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY=1), the case
// asks the server first, and the second search is refused by the server's own quota.
import { expect, openApp, test } from '../fixtures.js';
import { createCase, installClock } from '../harness/mre.js';
import {
  API_ANSWERS,
  answerFirstKnown,
  answerNext,
  pressRunIfAsked,
  quiet,
  reach,
  reader,
  readMeter,
  saved,
  step,
} from '../harness/mre-flow.js';

test.beforeEach(({ page }, info) => installClock(page, info));

test('the address of a case goes back to the step it was on, and a reload keeps the screen and the result', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const empty = await createCase(diary, { title: 'Resume empty' });
  const answered = await createCase(diary, { title: 'Resume answered', answers: API_ANSWERS });
  const read = reader(diary, answered.id);

  // Nothing remembered yet: Set-up for a case with no answers, Questions for one that has some.
  await openApp(page, `/rectify/${empty.id}`);
  await expect(page).toHaveURL(new RegExp(`/rectify/${empty.id}/setup$`));
  await openApp(page, `/rectify/${answered.id}`);
  await expect(page).toHaveURL(new RegExp(`/rectify/${answered.id}/questions$`));

  // The step last opened is the one the bare address goes back to, for this case only.
  await step(page, 'Review').click();
  await expect(page).toHaveURL(/\/review$/);
  await openApp(page, `/rectify/${answered.id}`);
  await expect(page).toHaveURL(new RegExp(`/rectify/${answered.id}/review$`));
  await openApp(page, `/rectify/${empty.id}`);
  await expect(page).toHaveURL(new RegExp(`/rectify/${empty.id}/setup$`));

  // A reload on Candidates stays there, runs the search again over the saved answers, and lists the same window.
  await openApp(page, `/rectify/${answered.id}/candidates`);
  const hash = await quiet(page, read);
  const headline = page.getByTestId('headline');
  await expect(headline).toHaveText(/^1 window; narrowest 1 d, widest 1 d\.$/);
  const windowId = await page.locator('[data-window]').first().getAttribute('data-window');
  await page.reload();
  await expect(page).toHaveURL(/\/candidates$/);
  await expect(headline).toHaveText(/^1 window; narrowest 1 d, widest 1 d\.$/);
  expect(await page.locator('[data-window]').first().getAttribute('data-window')).toBe(windowId);
  expect(await quiet(page, read)).toBe(hash);

  await openApp(page, `/rectify/${answered.id}`);
  await expect(page).toHaveURL(new RegExp(`/rectify/${answered.id}/candidates$`));
});

test('leaving a case writes a saved version, the list opens it where it was left, and a reload keeps the answer and the result', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const made = await createCase(diary, {
    title: 'Resume answers',
    answers: { birth_period: API_ANSWERS.birth_period },
  });
  const read = reader(diary, made.id);
  await openApp(page, `/rectify/${made.id}/questions`);
  await quiet(page, read);

  // One answer through the form, saved by itself.
  const given = await answerFirstKnown(page, read);
  await expect(saved(page)).toBeVisible();
  const count = (await read()).answer_count;
  expect(count).toBeGreaterThanOrEqual(2);
  const total = given.after.summary?.measure.total_ms;

  // Leaving the case writes a saved version of what this visit changed.
  await page.getByRole('link', { name: 'All cases' }).click();
  await expect(page).toHaveURL(/\/rectify$/);
  await expect
    .poll(async () =>
      (
        await diary.get<{ items: { reason: string | null; answer_count: number }[] }>(
          `/api/rectify/cases/${made.id}/revisions`,
        )
      ).items.map((r) => `${r.reason}:${r.answer_count}`),
    )
    .toContain(`leave:${count}`);

  // The list opens the case on the step it was left on, and a reload there keeps the screen, the answer and the search over it.
  await page.getByRole('link', { name: 'Resume answers' }).click();
  await expect(page).toHaveURL(new RegExp(`/rectify/${made.id}/questions$`));
  await page.reload();
  await expect(page).toHaveURL(/\/questions$/);
  await quiet(page, read);
  expect((await read()).answer_count).toBe(count);
  expect((await read()).summary?.measure.total_ms).toBe(total);
  await step(page, 'Review').click();
  await expect(page.locator(`[data-answer="${given.id}"]`)).toBeVisible();
  await expect
    .poll(
      async () => {
        await pressRunIfAsked(page);
        return readMeter(page);
      },
      { message: 'the meter of the reloaded case' },
    )
    .toMatchObject({ before: { days: 365 } });
});

test.describe('a search that does not finish', () => {
  // One server search a day: the first one works, the next is refused by the server's own quota.
  test.use({ serverEnv: { SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY: '1' } });

  test('the answers stay saved and editable, and the browser can take the search over', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    const made = await createCase(diary, {
      title: 'Failing search',
      settings: { runner_order: ['server', 'browser-worker'] },
      answers: { birth_period: API_ANSWERS.birth_period },
    });
    const read = reader(diary, made.id);
    await openApp(page, `/rectify/${made.id}/questions`);
    // The server writes the summary of a search only if the case did not change while it ran (the page records the zone data on the
    // case about then), so this test reads the panel, not the summary, for the server's search.
    await reach(page, 'done');
    await expect(page.getByText('The result is up to date (on the server).')).toBeVisible();
    const standing = await readMeter(page);
    expect(standing?.after.days).toBe(365);

    // The next answer is saved, but its search is refused: the page says so in words and keeps the earlier result in view.
    const first = await answerNext(page);
    expect(first).toBeDefined();
    await reach(page, 'failed');
    const alert = page.getByRole('alert').filter({ hasText: 'The search did not finish' });
    await expect(alert).toContainText('The daily number of server searches is used up.');
    await expect(alert).toContainText('The answers are saved and can still be changed.');
    await expect.poll(async () => (await read()).answer_count).toBe(2);
    expect(await readMeter(page)).toEqual(standing);

    // The answers are still editable while the search is failing: the next question can be answered, and it is saved.
    const next = await answerNext(page);
    expect(next).toBeDefined();
    expect(next).not.toBe(first);
    await expect.poll(async () => (await read()).answer_count).toBe(3);
    await expect(saved(page)).toBeVisible();
    await reach(page, 'failed');

    // Review says the search did not finish and still lets an answer be changed, and changed back.
    await step(page, 'Review').click();
    await expect(
      page.getByText('The last search did not finish. The answers can still be changed here.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Clear: Dates or years the birth fell in' }).click();
    await expect(page.locator('[data-answer="birth_period"]')).toContainText('Cleared');
    await page.getByRole('button', { name: 'Undo: Dates or years the birth fell in' }).click();
    await expect(page.locator('[data-answer="birth_period"]')).toContainText(
      '1990-01-01 to 1990-12-31',
    );
    await expect.poll(async () => (await read()).answers.birth_period?.state).toBe('answered');

    // The browser takes the search over, with all the answers, and the failure is gone.
    await reach(page, 'failed');
    await page.getByRole('button', { name: 'Run in this browser' }).click();
    await reach(page, 'done');
    await expect(page.getByText('The result is up to date (in this browser).')).toBeVisible();
    await expect(alert).toBeHidden();
    expect((await readMeter(page))?.after.days).toBeLessThan(365);
    await expect
      .poll(async () => (await read()).summary?.runner, {
        message: 'the browser wrote the summary',
      })
      .toBe('browser-worker');
  });
});
