import {
  AppError,
  type CaseView,
  type DeriveResult,
  type NextQuestion,
  QuestionPack,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { type CaseClient, CaseStore } from '../case/store.svelte.js';
import { caseView, ID, resultOf } from '../run/run.fixtures.js';
import type { RunStore } from '../run/run.svelte.js';
import QuestionsScreen from './QuestionsScreen.svelte';

vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

beforeAll(async () => {
  await Promise.all([loadArea('rectify'), loadArea('rectifyQuestions')]);
});
afterEach(() => {
  i18n.locale = 'en';
});

const t = (en: string, zh?: string) => ({ en, 'zh-CN': zh ?? en });
const base = {
  strength: 'hard' as const,
  reliability: 0.8,
  effort: 1,
};
const PACK = QuestionPack.parse({
  ref: 'questions-test@1.0.0',
  hash: '0123456789abcdef',
  name: t('Test pack'),
  questions: [
    {
      ...base,
      id: 'weekday',
      category: 'date',
      predicate: { kind: 'weekday' },
      text: t('Which weekday was the birth?', '出生是星期几？'),
      why: t('The weekday cuts the days to one in seven.', '星期几把日期减少到七分之一。'),
      help: t('A weekday is the day of the local calendar date.'),
    },
    {
      ...base,
      id: 'birth_clock',
      category: 'time_of_day',
      predicate: { kind: 'clock_between' },
      text: t('About what clock time was the birth?'),
      why: t('A clock time keeps only the matching hours of each day.'),
    },
    {
      ...base,
      id: 'dark_or_light',
      category: 'circumstances',
      predicate: { kind: 'sun_state' },
      options: ['dark', 'light', 'dawn_or_dusk'],
      text: t('Was it dark or light outside?'),
      why: t('The sun state keeps the hours with that light.'),
    },
    {
      ...base,
      id: 'born',
      category: 'date',
      predicate: { kind: 'date_between' },
      text: t('When was the birth, roughly?'),
      why: t('A date bounds the search.'),
    },
    {
      ...base,
      id: 'hour_branch',
      category: 'time_of_day',
      predicate: { kind: 'hour_branch_in' },
      text: t('Which two-hour period?'),
      why: t('A period keeps two hours a day.'),
    },
    {
      ...base,
      id: 'doc_clock',
      category: 'documents',
      predicate: { kind: 'clock_between' },
      text: t('What time does the certificate state?'),
      why: t('A stated time cuts most of the day.'),
    },
    {
      ...base,
      id: 'events',
      category: 'events',
      strength: 'soft',
      predicate: { kind: 'technique_rule', technique: 'tech' },
      repeat: 3,
      text: t('An event with a date'),
      why: t('Events only rank windows.'),
    },
  ],
  techniques: [],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});

const wide = { total_ms: 86_400_000 * 30, windows: 30, days: 30, hours_per_day: 24 };
const narrow = { total_ms: 3_600_000 * 4, windows: 2, days: 2, hours_per_day: 2 };
const next = (question: string, gain = 2): NextQuestion => ({
  question,
  gain_bits: gain,
  effort: 1,
  rank: gain,
  from: wide,
  to_expected: narrow,
});
const result = (over: Partial<DeriveResult> = {}) =>
  resultOf({
    measure_before: wide,
    measure_after: wide,
    next_questions: [next('weekday'), next('birth_clock'), next('dark_or_light')],
    settle: ['doc_clock'],
    ...over,
  });

type Run = Pick<RunStore, 'result' | 'pack' | 'resultCurrent' | 'status' | 'blockedBy'>;
const runOf = (over: Partial<Run> = {}): Run => ({
  result: result(),
  pack: PACK,
  resultCurrent: true,
  status: 'done',
  blockedBy: null,
  ...over,
});

async function mount(o: { run?: Partial<Run>; view?: CaseView; loadFails?: boolean } = {}) {
  let view = o.view ?? caseView();
  const client = {
    get: vi.fn<CaseClient['get']>(async () => {
      if (o.loadFails) throw new AppError('NOT_FOUND');
      return view;
    }),
    // The server keeps what was sent, as the real one does (answered_at stamped, history empty).
    patch: vi.fn<CaseClient['patch']>(async (_id, body) => {
      const answers = { ...view.answers };
      for (const [key, a] of Object.entries(body.answers ?? {}))
        answers[key] = { ...a, answered_at: '2026-11-12T10:00:00+08:00', history: [] };
      view = { ...view, answers };
      return view;
    }),
    undo: vi.fn<CaseClient['undo']>(async () => view),
    saveVersion: vi.fn<CaseClient['saveVersion']>(async () => {}),
  };
  const store = new CaseStore(client, ID, { debounceMs: 0 });
  await store.load();
  const mounted = render(QuestionsScreen, { store, run: runOf(o.run), today: '2026-11-12' });
  /** The answers the store sent, as a flat map. */
  const sent = async () => {
    await store.flush();
    return Object.assign({}, ...client.patch.mock.calls.map(([, body]) => body.answers ?? {}));
  };
  return { ...mounted, client, store, sent, user: userEvent.setup() };
}

const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 2, name });

describe('the question on screen', () => {
  it('shows the engine’s first question with why it is asked and what the answer is expected to do', async () => {
    const { container } = await mount();
    expect(await heading('Which weekday was the birth?')).toBeVisible();
    expect(container.querySelector('[data-screen="questions"]')).not.toBeNull();
    const why = screen.getByRole('group', { name: 'Why this is asked' });
    expect(why).toHaveTextContent('The weekday cuts the days to one in seven.');
    expect(why).toHaveTextContent(
      'Feasible time now: 30 windows, 30 days, 24 h a day. Expected after an answer: about 2 windows, 2 days, 2 h a day.',
    );
    expect(screen.getByText('3 questions suggested now')).toBeVisible();
    expect(screen.getByRole('group', { name: 'Feasible time' })).toHaveTextContent('30 windows');
    // the others the engine ranked, to pick from; and the record that would settle it
    const others = screen.getByRole('region', { name: 'Other questions suggested now' });
    expect(
      within(others)
        .getAllByRole('button')
        .map((b) => b.textContent?.trim()),
    ).toEqual(['About what clock time was the birth?', 'Was it dark or light outside?']);
    expect(screen.getByRole('heading', { name: 'What would settle it' })).toBeInTheDocument();
  });

  it('shows the pack’s help for a question behind a disclosure', async () => {
    await mount();
    expect(await screen.findByText('More about this question')).toBeVisible();
    expect(
      screen.getByText('A weekday is the day of the local calendar date.'),
    ).toBeInTheDocument();
  });

  it('names a question by the interface language', async () => {
    i18n.locale = 'zh-CN';
    await mount();
    expect(await heading('出生是星期几？')).toBeVisible();
    expect(screen.getByRole('group', { name: '为什么问这个' })).toHaveTextContent(
      '星期几把日期减少到七分之一。',
    );
  });

  it('has no sentence the pack did not write about why: no gain line without the engine’s numbers', async () => {
    await mount({ run: { result: null, status: 'failed' } });
    await heading('Which weekday was the birth?');
    expect(screen.getByRole('group', { name: 'Why this is asked' })).not.toHaveTextContent(
      'Expected after',
    );
  });
});

describe('answering', () => {
  it('saves the answer through the case store with the confidence, then moves to the next question and focuses it', async () => {
    const { user, sent } = await mount();
    await heading('Which weekday was the birth?');
    await user.selectOptions(screen.getByLabelText('Weekday'), '2');
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(await sent()).toEqual({
      weekday: {
        state: 'answered',
        value: { kind: 'weekday', weekday: 2 },
        confidence: 'think_so',
      },
    });
    const next = await heading('About what clock time was the birth?');
    await waitFor(() => expect(next).toHaveFocus());
    expect(screen.queryByRole('heading', { name: 'Which weekday was the birth?' })).toBeNull();
    expect(screen.getByText('2 questions suggested now')).toBeVisible();
  });

  it('keeps the first card from taking focus on load', async () => {
    await mount();
    const first = await heading('Which weekday was the birth?');
    expect(first).not.toHaveFocus();
  });

  it('sends a clock time with its rounding and confidence', async () => {
    const { user, sent } = await mount();
    await heading('Which weekday was the birth?');
    await user.click(screen.getByRole('button', { name: 'About what clock time was the birth?' }));
    await heading('About what clock time was the birth?');
    await user.type(screen.getByLabelText('Clock time'), '07:30');
    await user.selectOptions(screen.getByLabelText('How exact is it'), '5min');
    await user.click(screen.getByRole('radio', { name: 'Certain' }));
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(await sent()).toEqual({
      birth_clock: {
        state: 'answered',
        value: { kind: 'clock', from: '07:30' },
        precision: '5min',
        confidence: 'certain',
      },
    });
  });

  it('says so and sends nothing when the fields do not make an answer', async () => {
    const { user, client, store } = await mount();
    await heading('Which weekday was the birth?');
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('incomplete');
    await store.flush();
    expect(client.patch).not.toHaveBeenCalled();
  });

  it('asks for a choice among the question’s own options', async () => {
    const { user, sent } = await mount();
    await heading('Which weekday was the birth?');
    await user.click(screen.getByRole('button', { name: 'Was it dark or light outside?' }));
    await heading('Was it dark or light outside?');
    const select = screen.getByLabelText('Answer');
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Choose…', 'Dark outside', 'Light outside', 'Dawn or dusk']);
    await user.selectOptions(select, 'light');
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(await sent()).toMatchObject({
      dark_or_light: { value: { kind: 'choice', option: 'light' } },
    });
  });

  it('takes the hours of a 时辰 question as checkboxes', async () => {
    const { user, sent } = await mount({
      run: { result: result({ next_questions: [next('hour_branch')] }) },
    });
    await heading('Which two-hour period?');
    await user.click(screen.getByRole('checkbox', { name: /^子/ }));
    await user.click(screen.getByRole('checkbox', { name: /^亥/ }));
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(await sent()).toMatchObject({
      hour_branch: { value: { kind: 'branches', branches: [0, 11] } },
    });
  });

  it('lets a date question be answered as a date range, a range of years or an age', async () => {
    const { user, sent } = await mount({
      run: { result: result({ next_questions: [next('born')] }) },
    });
    await heading('When was the birth, roughly?');
    expect(screen.getByRole('radio', { name: 'A date range' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'A range of years' }));
    await user.type(screen.getByLabelText('From year'), '1980');
    await user.type(screen.getByLabelText('To year'), '1985');
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(await sent()).toMatchObject({
      born: { value: { kind: 'year_range', from_year: 1980, to_year: 1985 } },
    });
  });
});

describe('leaving a question', () => {
  it.each([
    ['Skip', 'skipped'],
    ['I don’t know', 'unknown'],
    ['Prefer not to say', 'declined'],
  ] as const)('%s is saved as %s, and the question is not asked again', async (label, state) => {
    const { user, sent } = await mount();
    await heading('Which weekday was the birth?');
    await user.click(screen.getByRole('button', { name: label }));
    expect(await sent()).toEqual({ weekday: { state } });
    expect(await heading('About what clock time was the birth?')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Which weekday was the birth?' })).toBeNull();
  });

  it('does not offer a question again after Skip even when it can take more answers', async () => {
    const { user } = await mount({
      run: { result: result({ next_questions: [next('events'), next('weekday')] }) },
    });
    await heading('An event with a date');
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(await heading('Which weekday was the birth?')).toBeVisible();
  });
});

describe('a question that takes several answers', () => {
  it('numbers them from 1 and offers the question again until its limit', async () => {
    const { user, sent } = await mount({
      run: { result: result({ next_questions: [next('events')] }) },
    });
    await heading('An event with a date');
    await user.selectOptions(screen.getByLabelText('Kind of event'), 'marriage');
    await user.type(screen.getByLabelText('Year'), '2010');
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    // the same question is open again, for slot 2
    await user.selectOptions(await screen.findByLabelText('Kind of event'), 'divorce');
    await user.type(screen.getByLabelText('Year'), '2015');
    await user.type(screen.getByLabelText(/^Month/), '3');
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(await sent()).toEqual({
      'events#1': {
        state: 'answered',
        value: { kind: 'event', category: 'marriage', date: '2010' },
        precision: 'year',
        confidence: 'think_so',
      },
      'events#2': {
        state: 'answered',
        value: { kind: 'event', category: 'divorce', date: '2015-03' },
        precision: 'month',
        confidence: 'think_so',
      },
    });
  });
});

describe('records that would settle it', () => {
  it('moves to the records, and enters one with certain and exact as the start', async () => {
    const { user, sent } = await mount();
    await heading('Which weekday was the birth?');
    await user.click(screen.getByRole('button', { name: 'I have a document' }));
    expect(screen.getByRole('heading', { name: 'What would settle it' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'What time does the certificate state?' }));
    await heading('What time does the certificate state?');
    expect(screen.getByLabelText('How exact is it')).toHaveValue('exact');
    expect(screen.getByRole('radio', { name: 'Certain' })).toBeChecked();
    // a record has no "I have a document" link of its own
    expect(screen.queryByRole('button', { name: 'I have a document' })).toBeNull();
    await user.type(screen.getByLabelText('Clock time'), '14:05');
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(await sent()).toMatchObject({
      doc_clock: {
        value: { kind: 'clock', from: '14:05' },
        precision: 'exact',
        confidence: 'certain',
      },
    });
    // answered, it leaves the list
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'What would settle it' })).toBeNull(),
    );
  });

  it('has no records section and no link when the engine names none', async () => {
    await mount({ run: { result: result({ settle: [] }) } });
    await heading('Which weekday was the birth?');
    expect(screen.queryByRole('heading', { name: 'What would settle it' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'I have a document' })).toBeNull();
  });
});

describe('when little is known', () => {
  const low = (state: 'nothing' | 'time_axis_only' | 'no_range', over = {}) =>
    result({
      measure_after: { total_ms: 0, windows: 0, days: 0, hours_per_day: 0 },
      next_questions: [next('weekday')],
      low_input: {
        state,
        missing: ['range'],
        bounding_questions: ['born'],
        axes: { date_days: null, time_of_day_minutes: 180 },
        offer_whole_span: true,
        ...over,
      },
    });

  it.each([
    ['nothing', 'Nothing narrows the search yet'],
    ['time_axis_only', 'Only the time of day is limited so far, to about 3 h of 24 h.'],
    ['no_range', 'need a date range to search in, and none is set'],
  ] as const)(
    'says what is missing for %s and which answer bounds the search',
    async (state, words) => {
      await mount({ run: { result: low(state) } });
      const note = await screen.findByRole('region', { name: 'What is missing' });
      expect(note).toHaveTextContent(words);
      expect(within(note).getByRole('list', { name: 'Not set' })).toHaveTextContent('A date range');
      expect(
        within(note).getByRole('link', { name: 'Set a date range in Set-up' }),
      ).toHaveAttribute('href', `/rectify/${ID}/setup`);
      // the engine’s question is still there: nothing is blocked
      expect(
        screen.getByRole('heading', { level: 2, name: 'Which weekday was the birth?' }),
      ).toBeVisible();
    },
  );

  it('puts a bounding question on screen when it is picked', async () => {
    const { user } = await mount({ run: { result: low('no_range') } });
    const note = await screen.findByRole('region', { name: 'What is missing' });
    await user.click(within(note).getByRole('button', { name: 'When was the birth, roughly?' }));
    const card = await heading('When was the birth, roughly?');
    await waitFor(() => expect(card).toHaveFocus());
  });

  it('shows no note when the answers give a range', async () => {
    await mount();
    await heading('Which weekday was the birth?');
    expect(screen.queryByRole('region', { name: 'What is missing' })).toBeNull();
  });
});

describe('without a result, and the other states', () => {
  it('follows the pack’s order with a note when the search failed, and keeps answers editable', async () => {
    const { user, sent } = await mount({ run: { result: null, status: 'failed' } });
    expect(await heading('Which weekday was the birth?')).toBeVisible();
    expect(screen.getByText(/follow the order of the pack/)).toBeVisible();
    await user.selectOptions(screen.getByLabelText('Weekday'), '0');
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(await sent()).toMatchObject({ weekday: { value: { kind: 'weekday', weekday: 0 } } });
  });

  it('says the next question is being worked out while the first search runs', async () => {
    await mount({ run: { result: null, status: 'running' } });
    expect(await screen.findByText('Working out the next question…')).toBeVisible();
  });

  it('says suggestions are from earlier answers while the result is not for the current ones', async () => {
    await mount({ run: { resultCurrent: false } });
    expect(await screen.findByText(/come from an earlier set of answers/)).toBeVisible();
  });

  it('says when no question is suggested, and when more wait for a smaller range', async () => {
    await mount({
      run: { result: result({ next_questions: [], settle: [], questions_trimmed: true }) },
    });
    expect(await screen.findByText(/No question is suggested now/)).toBeVisible();
    expect(screen.getByText('More questions wait for a smaller date range.')).toBeVisible();
  });

  it('says there is no pack when none is installed, and shows a skeleton while one loads', async () => {
    const { unmount } = await mount({
      run: { pack: null, blockedBy: 'no_pack', result: null, status: 'blocked' },
    });
    expect(await screen.findByText(/No rectification question pack is installed/)).toBeVisible();
    unmount();
    const loading = await mount({ run: { pack: null, result: null, status: 'preparing' } });
    expect(loading.getByRole('status')).toHaveTextContent('Loading');
  });

  it('shows why a case could not be opened', async () => {
    await mount({ loadFails: true });
    expect(await screen.findByText('This case could not be opened.')).toBeVisible();
  });
});

describe('accessibility', () => {
  it.each(['en', 'zh-CN'] as const)(
    'has no violations on a question, the records and a low-input note (%s)',
    async (locale) => {
      i18n.locale = locale;
      const low = result({
        low_input: {
          state: 'no_range',
          missing: ['range', 'place'],
          bounding_questions: ['born'],
          axes: { date_days: null, time_of_day_minutes: 1440 },
          offer_whole_span: true,
        },
      });
      const { container } = await mount({ run: { result: low } });
      await heading(/Which weekday|出生是星期几/);
      expect(await axeViolations(container)).toEqual([]);
    },
  );

  it.each([
    ['born', 'When was the birth, roughly?'],
    ['hour_branch', 'Which two-hour period?'],
    ['dark_or_light', 'Was it dark or light outside?'],
    ['events', 'An event with a date'],
    ['doc_clock', 'What time does the certificate state?'],
  ] as const)('has no violations on the %s form', async (id, title) => {
    const { container } = await mount({ run: { result: result({ next_questions: [next(id)] }) } });
    await heading(title);
    expect(await axeViolations(container)).toEqual([]);
  });
});
