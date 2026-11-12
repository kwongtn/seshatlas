// MRE.6 B3: the Candidates list ordered by support. With dated life events and the soft stage on, the windows are listed by the share of
// pack rules held out of rules tried, with a headline in counts, a text badge, a "By support / By time" control and a "Rules for this
// window" disclosure per window. The order is a view: the same windows are listed with soft off, by support and by time. Nothing here
// reads "now"; the estimate level is the machine's own benchmark, so a Run button is pressed when it shows.
// Real server (production mode), real built web app, a real module Web Worker, the built-in pack `rectification-default`.
import type { Page } from '@playwright/test';
import type { AnswerInput, CaseSettingsInput } from '../../packages/core/src/rectify/types.js';
import { expect, test } from '../fixtures.js';
import { createCase, KL } from '../harness/mre.js';
import { YEAR_1990 } from '../harness/mre-flow.js';

const TECHNIQUES = ['western_transit_angles', 'bazi_dayun_liunian'];
const PACK_NAME = 'Reverse engineer: default questions';

/** Born in Kuala Lumpur in 1990, a day pillar and a two-hour 时辰: a handful of narrow windows through the year. */
const SETTINGS = {
  places: [KL],
  gender: 'female',
  range: { ...YEAR_1990, entered_as: 'solar' },
} satisfies CaseSettingsInput;
const HARD: Record<string, AnswerInput> = {
  birth_period: {
    state: 'answered',
    value: { kind: 'date_range', ...YEAR_1990 },
    precision: 'day',
    confidence: 'certain',
  },
  day_pillar: {
    state: 'answered',
    value: { kind: 'ganzhi', ganzhi: { stem: 6, branch: 4 } },
    confidence: 'certain',
  },
  birth_hour_branch: {
    state: 'answered',
    value: { kind: 'branches', branches: [7] },
    confidence: 'certain',
  },
};
const event = (
  category: string,
  date: string,
  precision: AnswerInput['precision'],
): AnswerInput => ({
  state: 'answered',
  value: { kind: 'event', category, date } as AnswerInput['value'],
  precision,
  confidence: 'certain',
});
/** Four dated events: enough for the hold-out check to run (it needs four). */
const EVENTS: Record<string, AnswerInput> = {
  marriage: event('marriage', '2015-06', 'month'),
  child_birth: event('child_birth', '2018-03-12', 'day'),
  relocation: event('relocation', '2012', 'year'),
  education: event('education', '2008-09', 'month'),
};

const panel = (page: Page) => page.locator('[data-run-panel]');
const softPart = (page: Page) => page.locator('[data-soft-status]');
const list = (page: Page) => page.locator('ol.rows > li[data-window]');
const headline = (page: Page) => page.getByTestId('support-headline');
const ids = (page: Page) =>
  list(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-window') ?? ''));

async function openCase(page: Page, id: string) {
  await page.goto(`/rectify/${id}/candidates`);
  await expect(panel(page)).toBeVisible();
}

/** Waits for the hard result of a search that may or may not start by itself, pressing Run when it waits for the person. */
async function untilHard(page: Page) {
  const run = panel(page).getByRole('button', { name: /^(Run the search|Try again)$/ });
  await expect(async () => {
    if (await run.isVisible()) await run.click();
    await expect(panel(page)).toHaveAttribute('data-status', 'done', { timeout: 2_000 });
  }).toPass({ timeout: 45_000 });
}

/** The same for the soft count: it starts by itself when short, else it waits behind its own button. */
async function untilSoft(page: Page) {
  const run = softPart(page).getByRole('button', {
    name: /^(Count the soft rules|Count anyway|Try again)$/,
  });
  await expect(async () => {
    if (await run.isVisible()) await run.click();
    await expect(softPart(page)).toHaveAttribute('data-soft-status', 'done', { timeout: 2_000 });
  }).toPass({ timeout: 45_000 });
}

test('lists the windows by support with a headline in counts, and the same windows without events', async ({
  page,
  diary,
}) => {
  const plain = await createCase(diary, { title: 'No events', settings: SETTINGS, answers: HARD });
  const on = await createCase(diary, {
    title: 'Support on',
    settings: { ...SETTINGS, soft: { enabled: true, techniques: TECHNIQUES } },
    answers: { ...HARD, ...EVENTS },
  });

  // No dated event, so no count: the hard windows in time order and no order control. A dated event is part of the hard input, but it
  // only adds counts, so the windows below are these.
  await openCase(page, plain.id);
  await untilHard(page);
  const baseline = await ids(page);
  expect(baseline.length).toBeGreaterThan(1);
  await expect(page.getByRole('radio', { name: 'By support' })).toHaveCount(0);

  // Dated events and the soft stage on: the same windows, now with counts.
  await openCase(page, on.id);
  await untilHard(page);
  await untilSoft(page);
  const bySupport = await ids(page);
  expect([...bySupport].sort()).toEqual([...baseline].sort());
  await expect(page.getByRole('radio', { name: 'By support' })).toBeChecked();

  // The headline is arithmetic only, the caveat line stays, and no probability is printed.
  await expect(headline(page)).toContainText(new RegExp(`^${baseline.length} windows?\\. `));
  await expect(headline(page)).toContainText(
    /Highest support: .+, rules held \d+ of \d+ tried; windows of the same width shifted in steps of 20 minutes held between \d+ of \d+ and \d+ of \d+\./,
  );
  await expect(
    headline(page).getByText(`Rule of pack “${PACK_NAME}”. Techniques not validated.`),
  ).toBeVisible();
  await expect(headline(page)).toContainText(/Hold-out check\./);
  expect((await headline(page).textContent()) ?? '').not.toMatch(/%|probab|likel/i);
  // Highest support is a word on the window, and the control verdict says plainly whether it is above the shifted windows.
  await expect(list(page).first().getByText('Highest support')).toBeVisible();
  await expect(page.getByTestId('control-verdict')).toContainText(/^(Above|Not above) the control/);
  await expect(
    list(page)
      .first()
      .getByText(/^Rules held: \d+ of \d+ tried$/),
  ).toBeVisible();

  // Switching the order moves windows and drops none.
  await page.getByRole('radio', { name: 'By time' }).check();
  const byTime = await ids(page);
  expect([...byTime].sort()).toEqual([...baseline].sort());
  expect(byTime).toEqual(baseline);
  expect(await list(page).count()).toBe(baseline.length);
  // The choice is remembered in this browser.
  await page.reload();
  await expect(panel(page)).toBeVisible();
  await expect(page.getByRole('radio', { name: 'By time' })).toBeChecked();
  expect(await ids(page)).toEqual(baseline);
  await page.getByRole('radio', { name: 'By support' }).check();
  expect(await ids(page)).toEqual(bySupport);
});

test('a window opens its rules: the pack, the source and, for each rule, held or not held', async ({
  page,
  diary,
}) => {
  const made = await createCase(diary, {
    title: 'Rules',
    settings: { ...SETTINGS, soft: { enabled: true, techniques: TECHNIQUES } },
    answers: { ...HARD, ...EVENTS },
  });
  await openCase(page, made.id);
  await untilHard(page);
  const hardCount = await list(page).count();
  await untilSoft(page);
  // The count only adds lines: the same windows are listed.
  expect(await list(page).count()).toBe(hardCount);

  const first = list(page).first();
  await first.locator('summary', { hasText: 'Rules for this window' }).click();
  const lines = first.getByTestId('rule-lines');
  await expect(lines).toBeVisible();
  // One block per dated event, in the pack's own words and the date as entered.
  await expect(lines.getByRole('heading', { name: 'Date of a marriage: 2015-06' })).toBeVisible();
  await expect(
    lines.getByRole('heading', { name: 'Date of a move to another city or country: 2012' }),
  ).toBeVisible();
  // A technique and a rule of the pack are named on the line above each outcome.
  await expect(lines.getByText(/^Transits to the angles, /).first()).toBeVisible();

  // Every line names the pack and a source and says exactly held or not held (the result names the rules; nothing is only "counted").
  const outcome = new RegExp(`^Rule of pack “${PACK_NAME}” \\(source .+\\): (held|not held)$`);
  const seen: string[] = [];
  for (const row of await list(page).all()) {
    const summary = row.locator('summary', { hasText: 'Rules for this window' });
    if (!(await row.getByTestId('rule-lines').isVisible())) await summary.click();
    const texts = await row.locator('[data-testid="rule-lines"] li .line').allInnerTexts();
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) {
      expect(text).toMatch(outcome);
      seen.push(text.replace(/^.*\): /, ''));
    }
  }
  expect(seen).toContain('held');
  expect(seen).toContain('not held');
  await expect(page.getByText(/: counted$/)).toHaveCount(0);
  // The lines agree with the count of their window: the number of lines that held is the "held" of "Rules held: n of m tried".
  for (const row of await list(page).all()) {
    const texts = await row.locator('li .line').allInnerTexts();
    const m = (await row.getByText(/^Rules held: \d+ of \d+ tried$/).textContent())?.match(
      /^Rules held: (\d+) of (\d+) tried$/,
    );
    expect(texts.filter((x) => x.endsWith(': held')).length).toBe(Number(m?.[1]));
    expect(texts.length).toBe(Number(m?.[2]));
  }
});

test('without a dated event the screen says what they are for and links to Life events', async ({
  page,
  diary,
}) => {
  const made = await createCase(diary, {
    title: 'No events',
    settings: { ...SETTINGS, soft: { enabled: true, techniques: TECHNIQUES } },
    answers: HARD,
  });
  await openCase(page, made.id);
  await untilHard(page);
  const note = page.getByTestId('no-events');
  await expect(note).toContainText('Dated events let the windows be ordered by support');
  await expect(note.getByRole('link', { name: 'Open Life events' })).toHaveAttribute(
    'href',
    `/rectify/${made.id}/events`,
  );
  await expect(page.getByRole('radio', { name: 'By support' })).toHaveCount(0);
  expect(await list(page).count()).toBeGreaterThan(0);
});

test('at 390 px the headline, the order control and a window fit without sideways scroll', async ({
  page,
  diary,
}) => {
  const made = await createCase(diary, {
    title: 'Phone',
    settings: { ...SETTINGS, soft: { enabled: true, techniques: TECHNIQUES } },
    answers: { ...HARD, ...EVENTS },
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openCase(page, made.id);
  await untilHard(page);
  await untilSoft(page);
  await expect(headline(page)).toBeVisible();
  await list(page).first().locator('summary', { hasText: 'Rules for this window' }).click();
  await expect(page.getByRole('radio', { name: 'By time' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
