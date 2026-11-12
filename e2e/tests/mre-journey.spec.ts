// MRE INT: the owner's journey in one run, with no shortcut through Set-up. A new case (about ten years, one place), two hard questions
// answered on the Questions step, three dated life events typed on the Life events step, then the Candidates step: the ranking has
// turned on by itself (PK + B1 + B2), the windows are listed by support (B3) with the exact held / not held lines (D) and the same
// windows as a case without events. Nothing on these two steps says what an event means. Set `MRE_INT_SHOTS=<dir>` to keep screenshots of
// the Life events and Candidates steps at 1280 and 390 px.
import type { Page } from '@playwright/test';
import type { AnswerInput } from '../../packages/core/src/rectify/types.js';
import { expect, openApp, test } from '../fixtures.js';
import { createCase, installClock, KL, readCase } from '../harness/mre.js';
import { answerNext, caseIdOf, step } from '../harness/mre-flow.js';

test.beforeEach(({ page }, info) => installClock(page, info));

const SHOTS = process.env.MRE_INT_SHOTS;
const MARRIAGE = 'Date of a marriage';
const BEREAVEMENT = 'Date of the death of a close relative';
const ILLNESS = 'Date of a serious illness or an accident';

const lifeTab = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Steps of this case' })
    .getByRole('link', { name: 'Life events' });
const panel = (page: Page) => page.locator('[data-run-panel]');
const softPart = (page: Page) => page.locator('[data-soft-status]');
const list = (page: Page) => page.locator('ol.rows > li[data-window]');

async function enter(
  page: Page,
  what: string,
  f: { precision: string; year: string; month?: string; day?: string },
) {
  await page.getByRole('button', { name: `Add an entry: ${what}` }).click();
  await page.getByLabel('How exact is the date').selectOption(f.precision);
  await page.getByLabel('Year').fill(f.year);
  if (f.month) await page.getByLabel(/^Month/).fill(f.month);
  if (f.day) await page.getByLabel(/^Day/).fill(f.day);
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('button', { name: 'Save entry' })).toHaveCount(0);
}

/** Waits for the hard result, pressing Run when the search waits for the person. */
async function untilHard(page: Page) {
  const run = panel(page).getByRole('button', { name: /^(Run the search|Try again)$/ });
  await expect(async () => {
    if (await run.isVisible()) await run.click();
    await expect(panel(page)).toHaveAttribute('data-status', 'done', { timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
}

/** The same for the soft count. */
async function untilSoft(page: Page) {
  const run = softPart(page).getByRole('button', {
    name: /^(Count the soft rules|Count anyway|Try again)$/,
  });
  await expect(async () => {
    if (await run.isVisible()) await run.click();
    await expect(softPart(page)).toHaveAttribute('data-soft-status', 'done', { timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
}

const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  const { w, h } = await page.evaluate(() => ({
    w: document.documentElement.scrollWidth,
    h: document.documentElement.scrollHeight,
  }));
  // The top of a long page is what is read; a screenshot of twenty open windows would be 40,000 px tall.
  await page.screenshot({
    path: `${SHOTS}/${name}.png`,
    fullPage: true,
    clip: { x: 0, y: 0, width: w, height: Math.min(h, 2600) },
  });
};

/** Words that would say what an event means, or speak to the reader (P2). */
const MEANING =
  /\b(you|your|yours|means|meaning|indicates?|signif(y|ies)|will|predicts?|destiny|fate)\b/i;

test('the journey: ten years and one place, two hard answers, three life events, then the windows by support', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const made = await createCase(diary, {
    title: 'Journey',
    settings: {
      places: [KL],
      gender: 'female',
      range: { from: '1985-01-01', to: '1994-12-31', entered_as: 'solar' },
    },
  });
  await openApp(page, `/rectify/${made.id}/questions`);
  const id = caseIdOf(page);
  const read = () => readCase(diary, id);

  // Two hard questions, as the screen asks them.
  const first = await answerNext(page);
  const second = await answerNext(page);
  expect(first).toBeTruthy();
  expect(second).toBeTruthy();
  await expect.poll(async () => (await read()).answer_count).toBeGreaterThanOrEqual(2);
  const before = await read();
  expect(before.settings.soft?.enabled ?? false).toBe(false);

  // The Life events tab: three dated events, none of which turned anything on yet but the first.
  await lifeTab(page).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Life events');
  await enter(page, MARRIAGE, { precision: 'month', year: '2015', month: '6' });
  await enter(page, BEREAVEMENT, { precision: 'day', year: '2019', month: '3', day: '9' });
  await enter(page, ILLNESS, { precision: 'year', year: '2021' });
  await expect(page.getByRole('status').filter({ hasText: 'events entered' })).toHaveText(
    '3 events entered',
  );
  // Ranking turned on by itself: the setting is saved, and Set-up was never opened.
  await expect
    .poll(async () => {
      const s = (await read()).settings.soft;
      return Boolean(s?.enabled) && (s?.techniques.length ?? 0) > 0;
    })
    .toBe(true);
  const lifeText = (await page.locator('main').textContent()) ?? '';
  expect(lifeText).not.toMatch(MEANING);

  // Candidates: the hard windows first, then the soft count.
  await step(page, 'Candidates').click();
  await untilHard(page);
  await untilSoft(page);
  // The headline counts every window; the list shows the first twenty, by the share of rules held (a tie keeps time order).
  const headline = page.getByTestId('support-headline');
  const total = Number(((await headline.textContent()) ?? '').match(/^(\d+) windows?\. /)?.[1]);
  expect(total).toBeGreaterThan(1);
  const shares = (
    await list(page).evaluateAll((els) =>
      els.map((e) => (e.textContent ?? '').match(/Rules held: (\d+) of (\d+) tried/)),
    )
  ).map((m) => Number(m?.[1]) / Number(m?.[2]));
  expect(shares.length).toBeGreaterThan(1);
  expect(shares).toEqual([...shares].sort((a, b) => b - a));
  await expect(page.getByTestId('support-headline')).toContainText('Techniques not validated');
  await expect(page.getByRole('radio', { name: 'By support' })).toBeChecked();
  await expect(list(page).first().getByText('Highest support')).toBeVisible();
  await expect(page.getByTestId('control-verdict')).toContainText(/^(Above|Not above) the control/);
  await list(page).first().locator('summary', { hasText: 'Rules for this window' }).click();
  const lines = list(page).first().getByTestId('rule-lines');
  await expect(lines).toBeVisible();
  await shot(page, 'candidates-1280');
  const texts = await lines.locator('li .line').allInnerTexts();
  expect(texts.length).toBeGreaterThan(0);
  expect(texts.every((t) => /: (held|not held)$/.test(t))).toBe(true);
  // Every window opens: both words appear somewhere in the list.
  const seen = new Set<string>();
  for (const row of await list(page).all()) {
    if (!(await row.getByTestId('rule-lines').isVisible()))
      await row.locator('summary', { hasText: 'Rules for this window' }).click();
    for (const t of await row.locator('li .line').allInnerTexts())
      seen.add(t.replace(/^.*\): /, ''));
  }
  expect([...seen].sort()).toEqual(['held', 'not held']);
  const candText = (await page.locator('main').textContent()) ?? '';
  expect(candText).not.toMatch(MEANING);
  // Back on Life events with the count done: the run panel's lines have settled.
  await lifeTab(page).click();
  await expect(page.locator('[data-run-events]')).toContainText(
    /^Life events: 3 entered; \d+ techniques? ranking the windows/,
  );
  await shot(page, 'life-events-1280');

  // The same windows as a case with the same hard answers and no events.
  const hard = Object.fromEntries(
    Object.entries((await read()).answers)
      .filter(([k, a]) => !k.includes('#') && a.state === 'answered')
      .map(([k, a]) => [
        k,
        { state: a.state, value: a.value, precision: a.precision, confidence: a.confidence },
      ]),
  ) as Record<string, AnswerInput>;
  const plain = await createCase(diary, {
    title: 'Journey, no events',
    settings: before.settings,
    answers: hard,
  });
  await page.goto(`/rectify/${plain.id}/candidates`);
  await untilHard(page);
  await expect(page.getByRole('radio', { name: 'By support' })).toHaveCount(0);
  await expect(page.getByTestId('headline')).toHaveText(new RegExp(`^${total} windows?; `));

  // 390 px: the same two steps.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/rectify/${id}/events`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Life events');
  await expect(page.getByRole('status').filter({ hasText: '3 events entered' })).toBeVisible();
  await shot(page, 'life-events-390');
  await page.goto(`/rectify/${id}/candidates`);
  await untilHard(page);
  await untilSoft(page);
  await list(page).first().locator('summary', { hasText: 'Rules for this window' }).click();
  await shot(page, 'candidates-390');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
