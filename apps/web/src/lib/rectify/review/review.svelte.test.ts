import {
  type AnswerEntry,
  type AnswersMap,
  AppError,
  CaseSettings,
  type DeriveResult,
  QuestionPack,
} from '@seshatlas/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { type CaseClient, CaseStore } from '../case/store.svelte.js';
import { at, caseView, ID, measure, resultOf } from '../run/run.fixtures.js';
import ReviewScreen from './ReviewScreen.svelte';
import { FakeRun } from './review.fake.svelte.js';

beforeAll(async () => {
  await Promise.all([loadArea('rectify'), loadArea('rectifyReview')]);
});
afterEach(() => {
  i18n.locale = 'en';
});

const text = (en: string, zh: string) => ({ en, 'zh-CN': zh });
const question = (
  id: string,
  category: string,
  predicate: object,
  en: string,
  extra: object = {},
) => ({
  id,
  category,
  strength: 'hard',
  predicate,
  reliability: 0.8,
  effort: 1,
  text: text(en, `${en} (zh)`),
  why: text('why', 'why'),
  ...extra,
});
const PACK = QuestionPack.parse({
  ref: 'review-test@1.0.0',
  hash: '0123456789abcdef',
  name: text('Test pack', '测试'),
  questions: [
    question('born', 'date', { kind: 'date_between' }, 'Dates the birth fell in'),
    question('hour', 'time_of_day', { kind: 'hour_branch_in' }, 'Hour of birth'),
    question(
      'year_pillar',
      'chart_facts',
      { kind: 'pillar_equals', pillar: 'year' },
      'Year pillar',
    ),
    question(
      'marriage',
      'events',
      { kind: 'technique_rule', technique: 't' },
      'Date of a marriage',
      { strength: 'soft', repeat: 3 },
    ),
  ],
  techniques: [],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});

const entry = (
  a: Omit<AnswerEntry, 'answered_at' | 'history'>,
  history: AnswerEntry['history'] = [],
): AnswerEntry => ({ ...a, answered_at: at, history });
const ANSWERS: AnswersMap = {
  born: entry({
    state: 'answered',
    value: { kind: 'date_range', from: '1990-05-01', to: '1990-05-03' },
    precision: 'day',
    confidence: 'certain',
  }),
  hour: entry({
    state: 'answered',
    value: { kind: 'branches', branches: [0, 1] },
    precision: '15min',
  }),
  year_pillar: entry({
    state: 'answered',
    value: { kind: 'ganzhi', ganzhi: { stem: 6, branch: 6 } },
    confidence: 'think_so',
  }),
};

/** A server that keeps what was patched, with the history the real one keeps (newest first). */
function server(initial: AnswersMap) {
  const answers: AnswersMap = structuredClone(initial);
  let settings = CaseSettings.parse({});
  const now = () => caseView({ answers, settings });
  const client = {
    get: vi.fn<CaseClient['get']>(async () => now()),
    patch: vi.fn<CaseClient['patch']>(async (_id, body) => {
      for (const [key, input] of Object.entries(body.answers ?? {})) {
        const prev = answers[key];
        const { history, ...snapshot } = prev ?? { history: [] };
        answers[key] = {
          ...input,
          answered_at: at,
          history: prev
            ? [{ ...snapshot } as AnswerEntry['history'][number], ...history].slice(0, 5)
            : [],
        };
      }
      if (body.settings) settings = CaseSettings.parse(body.settings);
      return now();
    }),
    undo: vi.fn<CaseClient['undo']>(async (_id, key) => {
      const e = answers[key];
      const [first, ...rest] = e?.history ?? [];
      if (first) answers[key] = { ...first, history: rest };
      return now();
    }),
    saveVersion: vi.fn<CaseClient['saveVersion']>(async () => {}),
  };
  return client;
}

async function opened(
  o: { answers?: AnswersMap; pack?: QuestionPack | null; setup?: (run: FakeRun) => void } = {},
) {
  const client = server(o.answers ?? ANSWERS);
  const store = new CaseStore(client, ID, { debounceMs: 0 });
  await store.load();
  const run = new FakeRun();
  run.pack = o.pack === undefined ? PACK : o.pack;
  o.setup?.(run);
  const view = render(ReviewScreen, { store, run });
  return { client, store, run, ...view };
}

const rowOf = (key: string) => {
  const li = document.querySelector<HTMLElement>(`[data-answer="${key}"]`);
  if (!li) throw new Error(`no row ${key}`);
  return within(li);
};
const saved = async (store: CaseStore) => {
  await store.flush();
  return store.case?.answers;
};
const heard = () =>
  screen
    .getAllByRole('status')
    .map((s) => s.textContent)
    .join(' ');

const searched = (windows: number, hash: string, over: Partial<DeriveResult> = {}) =>
  resultOf({
    input_hash: hash.repeat(64).slice(0, 64),
    measure_before: { ...measure, windows: 9 },
    measure_after: { ...measure, windows },
    ...over,
  });

describe('the groups and the answers', () => {
  it('lists every answer under its category with what it holds, and writes nothing on its own', async () => {
    const { container, client } = await opened({
      answers: {
        ...ANSWERS,
        zz: entry({ state: 'answered', value: { kind: 'text', text: 'kept words' } }),
      },
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Review');
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Effect of the last change',
      'Date',
      'Time of day',
      'Chart facts',
      'Not in this pack',
    ]);
    expect(rowOf('born').getByRole('heading', { level: 3 })).toHaveTextContent(
      'Dates the birth fell in',
    );
    expect(rowOf('born').getByText('1990-05-01 to 1990-05-03')).toBeInTheDocument();
    expect(rowOf('born').getByText('Precision: To the day')).toBeInTheDocument();
    expect(rowOf('born').getByText('Confidence: Certain')).toBeInTheDocument();
    expect(rowOf('hour').getByText('子, 丑')).toBeInTheDocument();
    expect(rowOf('hour').getByText('Precision: Within 15 minutes')).toBeInTheDocument();
    expect(rowOf('year_pillar').getByText('庚午')).toBeInTheDocument();
    expect(rowOf('year_pillar').getByText('Confidence: Think so')).toBeInTheDocument();
    expect(rowOf('zz').getByText('kept words')).toBeInTheDocument();
    expect(screen.getByText(/has no question with these ids/)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(client.patch).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('numbers a repeated question and tells its buttons apart', async () => {
    await opened({
      answers: {
        'marriage#1': entry({
          state: 'answered',
          value: { kind: 'event', category: 'marriage', date: '2015-06' },
        }),
        'marriage#2': entry({ state: 'skipped' }),
      },
    });
    expect(screen.getByRole('heading', { level: 2, name: 'Dated events' })).toBeInTheDocument();
    expect(rowOf('marriage#1').getByText('Marriage, 2015-06')).toBeInTheDocument();
    expect(rowOf('marriage#2').getByText('Skipped')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit: Date of a marriage #1' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Answer: Date of a marriage #2' }),
    ).toBeInTheDocument();
  });

  it('groups everything as plain answers while the pack is not here', async () => {
    await opened({ pack: null });
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Effect of the last change',
      'Answers',
    ]);
    expect(rowOf('born').getByRole('heading', { level: 3 })).toHaveTextContent('born');
    // no question, but the value has a kind, so it can still be edited
    expect(screen.getByRole('button', { name: 'Edit: born' })).toBeInTheDocument();
  });

  it('says so when there is nothing to review, and points to the questions', async () => {
    await opened({ answers: {} });
    expect(screen.getByText('No answers yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Questions' })).toHaveAttribute(
      'href',
      `/rectify/${ID}/questions`,
    );
  });

  it('says why when the case cannot be loaded', async () => {
    const client = server({});
    client.get.mockRejectedValue(new AppError('NOT_FOUND'));
    const store = new CaseStore(client, ID);
    await store.load();
    render(ReviewScreen, { store, run: new FakeRun() });
    expect(screen.getByRole('alert')).toHaveTextContent('This case could not be loaded.');
  });
});

describe('clear, skip, ignore and undo', () => {
  it('clear and skip save the new state, keep focus in the row, and say it', async () => {
    const { store, client } = await opened();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Clear: Year pillar' }));
    expect(await saved(store)).toMatchObject({ year_pillar: { state: 'cleared' } });
    expect(client.patch).toHaveBeenCalledWith(ID, {
      answers: { year_pillar: { state: 'cleared' } },
    });
    expect(await rowOf('year_pillar').findByText('Cleared')).toBeInTheDocument();
    expect(rowOf('year_pillar').queryByRole('button', { name: /^Clear:/ })).toBeNull();
    // the button that was pressed is gone: the focus went to the row's Edit button, not to the page
    expect(screen.getByRole('button', { name: 'Answer: Year pillar' })).toHaveFocus();
    expect(heard()).toContain('Cleared: Year pillar');

    await user.click(screen.getByRole('button', { name: 'Skip: Year pillar' }));
    expect(await saved(store)).toMatchObject({ year_pillar: { state: 'skipped' } });
    expect(await rowOf('year_pillar').findByText('Skipped')).toBeInTheDocument();
    expect(heard()).toContain('Skipped: Year pillar');
  });

  it('ignore keeps the value and marks it; stop ignoring puts it back', async () => {
    const { store, client } = await opened();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Ignore: Hour of birth' }));
    await store.flush();
    expect(store.case?.settings.ignored_answers).toEqual(['hour']);
    expect(client.patch.mock.calls[0]?.[1]).toMatchObject({
      settings: { ignored_answers: ['hour'] },
    });
    expect(rowOf('hour').getByText('Ignored')).toBeInTheDocument();
    expect(rowOf('hour').getByText('子, 丑')).toBeInTheDocument();
    expect(rowOf('hour').getByText(/Ignored by choice/)).toBeInTheDocument();
    expect(heard()).toContain('Now ignored: Hour of birth');
    await user.click(screen.getByRole('button', { name: 'Stop ignoring: Hour of birth' }));
    await store.flush();
    expect(store.case?.settings.ignored_answers).toEqual([]);
    expect(rowOf('hour').queryByText('Ignored')).toBeNull();
  });

  it('undo appears once there is a step to go back to, and brings the earlier value back', async () => {
    const { store, client } = await opened();
    const user = userEvent.setup();
    expect(screen.queryByRole('button', { name: /^Undo:/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Clear: Year pillar' }));
    await store.flush();
    await user.click(await screen.findByRole('button', { name: 'Undo: Year pillar' }));
    expect(client.undo).toHaveBeenCalledWith(ID, 'year_pillar');
    expect(await rowOf('year_pillar').findByText('庚午')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Undo:/ })).toBeNull());
    expect(heard()).toContain('Change undone: Year pillar');
  });
});

describe('editing an answer', () => {
  it('changes the hour branches and the precision, then saves through the store and closes', async () => {
    const { store, client } = await opened();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Edit: Hour of birth' }));
    const form = screen.getByRole('form', { name: 'Change this answer' });
    // the first field has the focus
    expect(within(form).getByRole('checkbox', { name: '子' })).toHaveFocus();
    expect(within(form).getByRole('checkbox', { name: '子' })).toBeChecked();
    expect(within(form).getByRole('checkbox', { name: '寅' })).not.toBeChecked();
    await user.click(within(form).getByRole('checkbox', { name: '寅' }));
    await user.selectOptions(within(form).getByLabelText('Precision'), 'Within 1 hour');
    await user.selectOptions(within(form).getByLabelText('Confidence'), 'Guess');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await saved(store)).toMatchObject({
      hour: {
        state: 'answered',
        value: { kind: 'branches', branches: [0, 1, 2] },
        precision: '60min',
        confidence: 'guess',
      },
    });
    expect(client.patch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit: Hour of birth' })).toHaveFocus();
    expect(await rowOf('hour').findByText('子, 丑, 寅')).toBeInTheDocument();
  });

  it('refuses an end before the start and sends nothing', async () => {
    const { client } = await opened();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Edit: Dates the birth fell in' }));
    const form = screen.getByRole('form', { name: 'Change this answer' });
    await fireEvent.input(within(form).getByLabelText('To'), { target: { value: '1990-04-01' } });
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(within(form).getByRole('alert')).toHaveTextContent(
      'The end must not be before the start.',
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(client.patch).not.toHaveBeenCalled();
    await user.click(within(form).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit: Dates the birth fell in' })).toHaveFocus();
  });

  it('answers a cleared date question in any of the three ways it takes', async () => {
    const { store } = await opened({ answers: { born: entry({ state: 'cleared' }) } });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Answer: Dates the birth fell in' }));
    const form = screen.getByRole('form', { name: 'Change this answer' });
    await user.selectOptions(within(form).getByLabelText('Enter as'), 'A range of years');
    await fireEvent.input(within(form).getByLabelText('From year'), { target: { value: '1988' } });
    await fireEvent.input(within(form).getByLabelText('To year'), { target: { value: '1990' } });
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await saved(store)).toMatchObject({
      born: { state: 'answered', value: { kind: 'year_range', from_year: 1988, to_year: 1990 } },
    });
    expect(await rowOf('born').findByText('1988 to 1990')).toBeInTheDocument();
  });

  it('has no accessibility violations with an editor open, in English and in Simplified Chinese', async () => {
    const { container } = await opened();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Edit: Dates the birth fell in' }));
    expect(await axeViolations(container)).toEqual([]);
    i18n.locale = 'zh-CN';
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('复核'),
    );
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('the audit', () => {
  const rows = (n: number) => ({ ...measure, windows: n });
  const AUDIT = [
    { answer: 'born', role: 'pruned' as const, before: rows(9), after: rows(4) },
    { answer: 'hour', role: 'inert' as const, reason: 'guess', before: rows(4), after: rows(4) },
    {
      answer: 'year_pillar',
      role: 'unavailable' as const,
      reason: 'needs_capability',
      requires: 'ephemeris.swiss' as const,
      before: rows(4),
      after: rows(4),
    },
  ];

  it('says before any search that none has finished', async () => {
    await opened();
    expect(rowOf('born').getByText('No search has finished yet.')).toBeInTheDocument();
  });

  it('words each row of the last search, and where it ran and what it used', async () => {
    const { run } = await opened();
    run.deliver(
      resultOf({ audit: AUDIT, capabilities_used: ['civil.tz', 'kernel.pillars'] }),
      'server',
    );
    await waitFor(() =>
      expect(rowOf('born').getByText(/Used to narrow the search/)).toBeInTheDocument(),
    );
    expect(
      rowOf('born').getByText(/from 9 windows, 1 day, 1 h a day to 4 windows/),
    ).toBeInTheDocument();
    expect(rowOf('hour').getByText(/Marked as a guess/)).toBeInTheDocument();
    expect(rowOf('year_pillar').getByText(/Needs the Swiss Ephemeris/)).toBeInTheDocument();
    const last = screen.getByRole('region', { name: 'Last search' });
    expect(last).toHaveTextContent('It ran on the server.');
    expect(last).toHaveTextContent(
      'Parts used: the civil time zone data, the pillar and calendar part.',
    );
    expect(within(last).queryByText('The answers have changed since this search.')).toBeNull();
  });

  it('says when a search needed no optional part, and when the answers have moved on since', async () => {
    const { run } = await opened();
    run.deliver(resultOf({ audit: AUDIT, capabilities_used: [] }));
    run.resultCurrent = false;
    await waitFor(() =>
      expect(
        screen.getByText(/No calendar, sun, angle or ephemeris part was needed\./),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText('The answers have changed since this search.')).toBeInTheDocument();
  });

  it('puts the ignore flag and a missing row in words without waiting for a search', async () => {
    const { run, store } = await opened();
    run.deliver(resultOf({ audit: [AUDIT[0] as (typeof AUDIT)[number]] }));
    await waitFor(() =>
      expect(rowOf('hour').getByText('Not in the last search.')).toBeInTheDocument(),
    );
    store.setIgnored('born', true);
    await waitFor(() => expect(rowOf('born').getByText(/Ignored by choice/)).toBeInTheDocument());
  });

  it('words a skipped answer as having no effect', async () => {
    const { run } = await opened({ answers: { born: entry({ state: 'skipped' }) } });
    run.deliver(resultOf());
    expect(
      rowOf('born').getByText('No value was given, so this answer has no effect.'),
    ).toBeInTheDocument();
  });
});

describe('the live diff', () => {
  it('shows where the search stands at first, then the effect of the change once the new result arrives', async () => {
    const { run } = await opened({ setup: (r) => r.deliver(searched(4, 'a')) });
    const diff = screen.getByRole('region', { name: 'Effect of the last change' });
    expect(within(diff).getByText('All answers together')).toBeInTheDocument();
    expect(diff).toHaveTextContent('From 9 windows');
    expect(diff).toHaveTextContent('to 4 windows');

    // an edit: the old result is kept while the search runs again
    run.resultCurrent = false;
    run.status = 'running';
    await waitFor(() =>
      expect(within(diff).getByText('Searching again after the change…')).toBeInTheDocument(),
    );
    expect(within(diff).getByText('Result of the earlier search')).toBeInTheDocument();

    run.deliver(searched(1, 'b'));
    await waitFor(() => expect(diff).toHaveTextContent('From 4 windows'));
    expect(diff).toHaveTextContent('to 1 window,');
    expect(within(diff).queryByText('All answers together')).toBeNull();
    expect(within(diff).queryByRole('button')).toBeNull();
  });

  it('says when the change left the feasible time as it was', async () => {
    const { run } = await opened({ setup: (r) => r.deliver(searched(4, 'a')) });
    run.deliver(searched(4, 'b'));
    await waitFor(() =>
      expect(
        screen.getByText('The last change left the feasible time as it was.'),
      ).toBeInTheDocument(),
    );
  });

  it('waits for the person behind a button when the search is not small, and runs it once', async () => {
    const { run } = await opened({
      setup: (r) => {
        r.level = 'run';
        r.status = 'ready';
      },
    });
    const user = userEvent.setup();
    expect(screen.getByText('Nothing has been computed yet.')).toBeInTheDocument();
    expect(run.runs).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Show the effect of this change' }));
    expect(run.runs).toHaveLength(1);
    // no way around the strong confirmation: the button runs without `confirmed`
    expect(run.runs[0]?.confirmed).toBeUndefined();
  });

  it('sends a large search to the run panel, which asks first, and starts nothing', async () => {
    const { run } = await opened({
      setup: (r) => {
        r.level = 'confirm';
        r.status = 'ready';
      },
    });
    expect(screen.getByText(/Start it from the run panel above/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show the effect of this change' })).toBeNull();
    expect(run.runs).toEqual([]);
  });

  it('runs nothing by itself at a small search either (the run store does that) and says so', async () => {
    const { run } = await opened({ setup: (r) => (r.status = 'ready') });
    expect(screen.getByText('The search starts by itself in a moment.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show the effect of this change' })).toBeNull();
    expect(run.runs).toEqual([]);
  });

  it('says so when the last search failed or no search can start, and the answers stay editable', async () => {
    const { run } = await opened({ setup: (r) => (r.status = 'failed') });
    expect(screen.getByText(/The last search did not finish/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit: Hour of birth' })).toBeEnabled();
    run.status = 'blocked';
    await waitFor(() => expect(screen.getByText(/No search can start yet/)).toBeInTheDocument());
  });
});

describe('the other languages', () => {
  it('reads in Simplified Chinese with the same structure', async () => {
    const { container } = await opened({ setup: (r) => r.deliver(searched(4, 'a')) });
    i18n.locale = 'zh-CN';
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('复核'),
    );
    expect(screen.getByRole('heading', { level: 2, name: '日期' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '修改：Dates the birth fell in (zh)' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('审计').length).toBeGreaterThan(0);
    expect(await axeViolations(container)).toEqual([]);
  });
});
