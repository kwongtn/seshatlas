// MRE.3 T1: what the flow specs (mre-flow, mre-review, mre-resume) share. One synthetic person whose facts are literals, a driver that
// answers the question the Questions screen is showing (through the real form fields, like a person), and readers for the figures a
// screen prints. Nothing here draws or picks: the person is fixed, and the screen decides which question comes next.
//
// The person: born 1990-05-15 at 14:30 in Kuala Lumpur (UTC+8 then), female. The pillars, the lunar date and the weekday below were
// computed once with the production providers (`baziFacts`, `lunarFacts`), the way `packages/core/src/rectify/testing/golden.ts` does,
// and written down here as literals so the spec reads on its own.
import type { Locator, Page } from '@playwright/test';
import type { CaseView } from '../../packages/core/src/rectify/api.js';
import type { AnswerInput } from '../../packages/core/src/rectify/types.js';
import { type Diary, expect } from '../fixtures.js';
import { readCase } from './mre.js';

/** The true instant (UTC epoch ms) of the person's birth. */
export const BORN_AT = 642_753_000_000;
/** A year range around the birth (the range most flows start from). */
export const YEAR_1990 = { from: '1990-01-01', to: '1990-12-31' } as const;

/** What a person can know of the birth, by the id of the question of the built-in pack that asks for it. */
export type Fact =
  | { kind: 'ganzhi'; stem: number; branch: number }
  | { kind: 'branches'; branches: number[] }
  | { kind: 'weekday'; weekday: number }
  | { kind: 'lunar_date'; month: number; day: number }
  | { kind: 'clock'; from: string; to: string }
  | { kind: 'date_range'; from: string; to: string };

/** True facts. 庚午 年, 辛巳 月, 庚辰 日, 癸未 時; Tuesday; the 21st of the 4th lunar month; 14:00 to 15:00 on the clock. */
export const TRUE_FACTS: Readonly<Record<string, Fact>> = {
  year_pillar: { kind: 'ganzhi', stem: 6, branch: 6 },
  month_pillar: { kind: 'ganzhi', stem: 7, branch: 5 },
  day_pillar: { kind: 'ganzhi', stem: 6, branch: 4 },
  hour_pillar: { kind: 'ganzhi', stem: 9, branch: 7 },
  birth_hour_branch: { kind: 'branches', branches: [7] },
  weekday: { kind: 'weekday', weekday: 2 },
  lunar_birthday: { kind: 'lunar_date', month: 4, day: 21 },
  birth_clock_rough: { kind: 'clock', from: '14:00', to: '15:00' },
  birth_period: { kind: 'date_range', ...YEAR_1990 },
};

/** The same pack answers as the API takes them (a case made without clicking). Every one is certain. */
export const API_ANSWERS = {
  birth_period: {
    state: 'answered',
    value: { kind: 'date_range', ...YEAR_1990 },
    precision: 'day',
    confidence: 'certain',
  },
  month_pillar: {
    state: 'answered',
    value: { kind: 'ganzhi', ganzhi: { stem: 7, branch: 5 } },
    confidence: 'certain',
  },
  day_pillar: {
    state: 'answered',
    value: { kind: 'ganzhi', ganzhi: { stem: 6, branch: 4 } },
    confidence: 'certain',
  },
} satisfies Record<string, AnswerInput>;

/** A weekday that the person's day and month pillars cannot have (the true one is Tuesday): the "deliberately wrong" answer. */
export const WRONG_WEEKDAY: AnswerInput = {
  state: 'answered',
  value: { kind: 'weekday', weekday: 5 },
  confidence: 'certain',
};

const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The card the Questions screen shows now (a `section` carrying the id of its question), or null. */
export const card = (page: Page): Locator => page.locator('[data-question]');
export const cardId = (page: Page): Promise<string | null> =>
  card(page)
    .getAttribute('data-question', { timeout: 2_000 })
    .catch(() => null);

/** The run panel of the case frame: `data-status` is `preparing`, `ready`, `running`, `done`, `failed` or `blocked`. */
export const runPanel = (page: Page): Locator => page.locator('[data-run-panel]');

/** Fills the open question card with a fact, certain and as exact as the form allows, and presses Save answer. */
export async function answerCard(page: Page, fact: Fact): Promise<void> {
  const q = card(page);
  switch (fact.kind) {
    case 'ganzhi':
      await q
        .getByRole('combobox', { name: 'Stem and branch' })
        .selectOption({ label: `${STEMS[fact.stem]}${BRANCHES[fact.branch]}` });
      break;
    case 'branches':
      for (const b of fact.branches)
        await q.getByRole('checkbox', { name: new RegExp(`^${BRANCHES[b]}`) }).check();
      break;
    case 'weekday':
      await q
        .getByRole('combobox', { name: 'Weekday' })
        .selectOption({ label: WEEKDAYS[fact.weekday] ?? '' });
      break;
    case 'lunar_date':
      await q.getByLabel('Lunar month').fill(String(fact.month));
      await q.getByLabel('Lunar day').fill(String(fact.day));
      break;
    case 'clock':
      await q.getByRole('textbox', { name: 'Clock time', exact: true }).fill(fact.from);
      await q.getByRole('textbox', { name: /^Until/ }).fill(fact.to);
      await q
        .getByRole('combobox', { name: 'How exact is it' })
        .selectOption({ label: 'To the minute' });
      break;
    case 'date_range':
      await q.getByLabel('From', { exact: true }).fill(fact.from);
      await q.getByLabel('To', { exact: true }).fill(fact.to);
      await q
        .getByRole('combobox', { name: 'How exact is it' })
        .selectOption({ label: 'To the day' });
      break;
  }
  await q.getByRole('radio', { name: 'Certain', exact: true }).check();
  await q.getByRole('button', { name: 'Save answer' }).click();
}

/** Leaves the open card with Skip (the question is dropped from the search; the case keeps the word). */
export const skipCard = (page: Page) =>
  card(page).getByRole('button', { name: 'Skip', exact: true }).click();

/**
 * The figures of the first feasible-time meter on the page, read from the sentence the meter gives assistive technology:
 * "From 1 window, 365 days, 24 h a day, to 1 window, 365 days, 24 h a day. ..." (a second half of zeros is an empty result).
 */
export type Figures = { windows: number; days: number; hours_per_day: number };
export async function readMeter(page: Page): Promise<{ before: Figures; after: Figures } | null> {
  const text = await page
    .getByRole('group', { name: 'Feasible time' })
    .first()
    .locator('.visually-hidden')
    .first()
    .textContent({ timeout: 2_000 })
    .catch(() => null);
  const m = text?.match(
    /From (\d+) windows?, (\d+) days?, ([\d.,]+) h a day, to (\d+) windows?, (\d+) days?, ([\d.,]+) h a day/,
  );
  if (!m) return null;
  // The meter prints windows, days and hours a day; the total is not on the page.
  const measure = (w: string, d: string, h: string) => ({
    windows: Number(w),
    days: Number(d),
    hours_per_day: Number(h.replace(',', '')),
  });
  return {
    before: measure(m[1] ?? '', m[2] ?? '', m[3] ?? ''),
    after: measure(m[4] ?? '', m[5] ?? '', m[6] ?? ''),
  };
}

/** The case as the server holds it, read again and again by the helpers below. */
export type Read = () => Promise<CaseView>;
export const reader =
  (diary: Diary, id: string): Read =>
  () =>
    readCase(diary, id);

/** The case id out of the address of one of its screens. */
export const caseIdOf = (page: Page): string => {
  const id = new URL(page.url()).pathname.match(/^\/rectify\/([^/]+)/)?.[1];
  if (!id) throw new Error(`not a case address: ${page.url()}`);
  return id;
};

/**
 * A search that is large enough to want a button (the estimate is about the machine it runs on, so which searches start by themselves
 * depends on how busy the machine is) is started the way a person would: by pressing Run. Does nothing in any other state.
 */
export async function pressRunIfAsked(page: Page, label = 'Run the search'): Promise<void> {
  if ((await runPanel(page).getAttribute('data-status')) !== 'ready') return;
  await page
    .getByRole('button', { name: label, exact: true })
    .click({ timeout: 2_000 })
    .catch(() => {});
}

/** Waits for the run panel to reach a state, pressing Run when the search waits for it. */
export async function reach(page: Page, wanted: 'done' | 'failed'): Promise<void> {
  await expect
    .poll(
      async () => {
        await pressRunIfAsked(page);
        return runPanel(page).getAttribute('data-status');
      },
      { timeout: 30_000, message: `the search is ${wanted}` },
    )
    .toBe(wanted);
}

/**
 * Waits until the case is quiet: the run panel says the result is for today's answers and the browser has written the summary of that
 * search. Returns the hash of that summary. (A save clears the summary on the server, so a null summary is "not yet".)
 */
export async function quiet(page: Page, read: Read): Promise<string> {
  await reach(page, 'done');
  let hash: string | null = null;
  await expect
    .poll(async () => (hash = (await read()).summary?.input_hash ?? null), {
      timeout: 30_000,
      message: 'a summary of the last search is on the case',
    })
    .not.toBeNull();
  return hash as unknown as string;
}

/** Waits until the summary of a search for other answers than `previous` is on the case, and the panel is done. */
export async function settledAfter(page: Page, read: Read, previous: string): Promise<CaseView> {
  let latest: CaseView | undefined;
  await expect
    .poll(
      async () => {
        await pressRunIfAsked(page);
        latest = await read();
        const hash = latest.summary?.input_hash ?? null;
        return hash !== null && hash !== previous ? hash : null;
      },
      { timeout: 30_000, message: 'the summary of a search for the new answers is on the case' },
    )
    .not.toBeNull();
  await reach(page, 'done');
  return latest as CaseView;
}

/**
 * The question on the card: answered with the true fact when the person has one (then the case after the search for it), else
 * skipped (then null). `undefined` when no question is on the screen.
 */
export async function answerOrSkip(
  page: Page,
  read: Read,
): Promise<{ id: string; after: CaseView | null } | undefined> {
  const id = await cardId(page);
  if (!id) return undefined;
  const fact = TRUE_FACTS[id];
  if (!fact) {
    await skipCard(page);
    await expect(page.locator(`[data-question="${id}"]`)).toHaveCount(0);
    return { id, after: null };
  }
  const before = await quiet(page, read);
  await answerCard(page, fact);
  return { id, after: await settledAfter(page, read, before) };
}

/** Answers the first question on screen the person has a fact for (skipping the others) without waiting for any search. Its id, or undefined when none is left. */
export async function answerNext(page: Page): Promise<string | undefined> {
  for (let turn = 0; turn < 12; turn++) {
    const id = await cardId(page);
    if (!id) return undefined;
    const fact = TRUE_FACTS[id];
    if (fact) {
      await answerCard(page, fact);
      return id;
    }
    await skipCard(page);
    await expect(page.locator(`[data-question="${id}"]`)).toHaveCount(0);
  }
  return undefined;
}

/** `answerOrSkip` until a true answer was given: the question and the case after the search for it. */
export async function answerFirstKnown(
  page: Page,
  read: Read,
): Promise<{ id: string; after: CaseView }> {
  for (let turn = 0; turn < 12; turn++) {
    const given = await answerOrSkip(page, read);
    if (!given) break;
    if (given.after) return { id: given.id, after: given.after };
  }
  throw new Error('no question the person has a fact for was asked');
}

/** The tabs of a case, by name. */
export const step = (page: Page, name: 'Set-up' | 'Questions' | 'Candidates' | 'Review') =>
  page.getByRole('navigation', { name: 'Steps of this case' }).getByRole('link', { name });

/** The quiet "Saved" of the frame. */
export const saved = (page: Page): Locator => page.getByRole('status').filter({ hasText: 'Saved' });
