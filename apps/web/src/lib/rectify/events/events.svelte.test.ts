import {
  type AnswerEntry,
  type AnswerValue,
  AppError,
  type CaseView,
  QuestionPack,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { type CaseClient, CaseStore } from '../case/store.svelte.js';
import QuestionsScreen from '../questions/QuestionsScreen.svelte';
import { caseView, ID } from '../run/run.fixtures.js';
import type { RunStore } from '../run/run.svelte.js';
import EventsScreen from './EventsScreen.svelte';

vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

beforeAll(async () => {
  await Promise.all([loadArea('rectify'), loadArea('rectifyEvents'), loadArea('rectifyQuestions')]);
});
afterEach(() => {
  i18n.locale = 'en';
});

const t = (en: string, zh?: string) => ({ en, 'zh-CN': zh ?? en });
const soft = (id: string, text: ReturnType<typeof t>, repeat: number) => ({
  id,
  category: 'events',
  strength: 'soft' as const,
  predicate: { kind: 'technique_rule', technique: 'tech' },
  repeat,
  reliability: 0.6,
  effort: 3,
  text,
  why: t('Rules of the techniques are tried in every window.'),
});
const PACK = QuestionPack.parse({
  ref: 'events-screen-test@1.0.0',
  hash: '0123456789abcdef',
  name: t('Test pack'),
  questions: [
    {
      id: 'weekday',
      category: 'date',
      strength: 'hard',
      predicate: { kind: 'weekday' },
      reliability: 0.8,
      effort: 1,
      text: t('Which weekday was the birth?'),
      why: t('The weekday cuts the days to one in seven.'),
    },
    soft('marriage', t('Date of a marriage', '一次结婚的日期'), 3),
    soft('bereavement', t('Date of a bereavement', '一次丧亲的日期'), 6),
    soft('relocation', t('Date of a move', '一次搬迁的日期'), 1),
  ],
  techniques: [],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});

type Run = Pick<RunStore, 'pack' | 'blockedBy'>;

async function mount(o: { run?: Partial<Run>; view?: CaseView; loadFails?: boolean } = {}) {
  let view = o.view ?? caseView();
  const before: Record<string, (typeof view.answers)[string]> = {};
  const client = {
    get: vi.fn<CaseClient['get']>(async () => {
      if (o.loadFails) throw new AppError('NOT_FOUND');
      return view;
    }),
    patch: vi.fn<CaseClient['patch']>(async (_id, body) => {
      const answers = { ...view.answers };
      for (const [key, a] of Object.entries(body.answers ?? {})) {
        const was = answers[key];
        if (was) before[key] = was;
        answers[key] = { ...a, answered_at: '2026-11-12T10:00:00+08:00', history: [] };
      }
      view = { ...view, answers };
      return view;
    }),
    undo: vi.fn<CaseClient['undo']>(async (_id, key) => {
      const was = before[key];
      if (was) view = { ...view, answers: { ...view.answers, [key]: was } };
      return view;
    }),
    saveVersion: vi.fn<CaseClient['saveVersion']>(async () => {}),
  };
  const store = new CaseStore(client, ID, { debounceMs: 0 });
  await store.load();
  const run: Run = { pack: PACK, blockedBy: null, ...o.run };
  const mounted = render(EventsScreen, { store, run });
  /** The answers the store sent, as a flat map (the last value of a key wins). */
  const sent = async () => {
    await store.flush();
    return Object.assign({}, ...client.patch.mock.calls.map(([, body]) => body.answers ?? {}));
  };
  return { ...mounted, client, store, sent, user: userEvent.setup() };
}

const answered = (value: AnswerValue, over: Partial<AnswerEntry> = {}): AnswerEntry => ({
  state: 'answered',
  value,
  answered_at: '2026-11-12T10:00:00+08:00',
  history: [],
  ...over,
});
const marriage = (date: string, over: Partial<AnswerEntry> = {}) =>
  answered({ kind: 'event', category: 'marriage', date }, over);

const kind = (id: string) =>
  within(document.querySelector<HTMLElement>(`[data-kind="${id}"]`) as HTMLElement);
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 2, name });

/** Opens the form of a kind, fills the year (and more), and presses Save. */
async function addEntry(
  user: ReturnType<typeof userEvent.setup>,
  what: string,
  f: {
    precision?: string;
    year: string;
    month?: string;
    day?: string;
    confidence?: string;
    note?: string;
  },
) {
  await user.click(screen.getByRole('button', { name: `Add an entry: ${what}` }));
  if (f.precision)
    await user.selectOptions(screen.getByLabelText('How exact is the date'), f.precision);
  await user.type(screen.getByLabelText('Year'), f.year);
  if (f.month) await user.type(screen.getByLabelText(/^Month/), f.month);
  if (f.day) await user.type(screen.getByLabelText(/^Day/), f.day);
  if (f.confidence) await user.click(screen.getByRole('radio', { name: f.confidence }));
  if (f.note) await user.type(screen.getByLabelText(/^Note/), f.note);
  await user.click(screen.getByRole('button', { name: 'Save entry' }));
}

describe('the kinds of event', () => {
  it('lists the pack’s event questions in pack order and words, and nothing else', async () => {
    const { container } = await mount();
    expect(await heading('Date of a marriage')).toBeVisible();
    expect(container.querySelector('[data-screen="events"]')).not.toBeNull();
    const kinds = [...container.querySelectorAll('[data-kind]')].map((e) =>
      e.getAttribute('data-kind'),
    );
    expect(kinds).toEqual(['marriage', 'bereavement', 'relocation']);
    expect(screen.queryByText('Which weekday was the birth?')).toBeNull();
  });

  it('names a kind by the interface language', async () => {
    i18n.locale = 'zh-CN';
    await mount();
    expect(await heading('一次结婚的日期')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('已录入 0 个事件');
  });

  it('says what the step does in arithmetic terms and what is kept, and that nothing leaves', async () => {
    await mount();
    const how = await screen.findByRole('region', { name: 'How entries are used' });
    expect(how).toHaveTextContent('compared with the pack’s rules for each candidate window');
    expect(how).toHaveTextContent('never remove one');
    expect(how).toHaveTextContent('The techniques are not validated');
    expect(how).toHaveTextContent('They stay on this server, in its database');
    expect(how).toHaveTextContent('no export, bundle, clipboard copy or MCP tool');
    expect(how).toHaveTextContent('deleting the case permanently deletes them');
  });

  it('points to Set-up while soft techniques are off, and not once they are on', async () => {
    const off = await mount();
    const link = await screen.findByRole('link', { name: 'Open Set-up' });
    expect(link).toHaveAttribute('href', `/rectify/${ID}/setup`);
    off.unmount();
    await mount({ view: caseView({ settings: { soft: { enabled: true, techniques: [] } } }) });
    await heading('Date of a marriage');
    expect(screen.queryByRole('link', { name: 'Open Set-up' })).toBeNull();
  });

  it('says there is no pack, no event question, or that the case could not be opened', async () => {
    const none = await mount({ run: { pack: null, blockedBy: 'no_pack' } });
    expect(await screen.findByText(/No rectification question pack is installed/)).toBeVisible();
    none.unmount();
    const hard = QuestionPack.parse({ ...PACK, questions: PACK.questions.slice(0, 1) });
    const empty = await mount({ run: { pack: hard } });
    expect(await screen.findByText(/has no event questions/)).toBeVisible();
    empty.unmount();
    await mount({ loadFails: true });
    expect(await screen.findByText('This case could not be opened.')).toBeVisible();
  });

  it('shows a skeleton while the pack loads', async () => {
    const { getByRole } = await mount({ run: { pack: null } });
    expect(getByRole('status')).toHaveTextContent('Loading');
  });
});

describe('adding, editing and removing entries', () => {
  it('adds several entries of one kind under separate keys, and counts all entries in a polite live region', async () => {
    const { user, sent } = await mount();
    await heading('Date of a marriage');
    const live = screen.getByRole('status', { name: '' });
    expect(live).toHaveTextContent('0 events entered');

    await addEntry(user, 'Date of a marriage', { year: '2015', precision: 'month', month: '6' });
    await waitFor(() => expect(live).toHaveTextContent('1 event entered'));
    await addEntry(user, 'Date of a marriage', { year: '2020', confidence: 'Certain' });
    await addEntry(user, 'Date of a bereavement', {
      year: '2019',
      precision: 'day',
      month: '3',
      day: '9',
      note: 'a short note',
    });
    await waitFor(() => expect(live).toHaveTextContent('3 events entered'));

    expect(await sent()).toEqual({
      'marriage#1': {
        state: 'answered',
        value: { kind: 'event', category: 'marriage', date: '2015-06' },
        precision: 'month',
        confidence: 'think_so',
      },
      'marriage#2': {
        state: 'answered',
        value: { kind: 'event', category: 'marriage', date: '2020' },
        precision: 'year',
        confidence: 'certain',
      },
      'bereavement#1': {
        state: 'answered',
        value: { kind: 'event', category: 'bereavement', date: '2019-03-09', note: 'a short note' },
        precision: 'day',
        confidence: 'think_so',
      },
    });
    const marriages = kind('marriage').getAllByRole('listitem');
    expect(marriages.map((li) => li.textContent)).toEqual([
      expect.stringContaining('2015-06 · To the month · I think so'),
      expect.stringContaining('2020 · To the year · Certain'),
    ]);
    expect(kind('bereavement').getByText('a short note')).toBeVisible();
  });

  it('stores "not sure" as the year with the date as typed', async () => {
    const { user, sent } = await mount();
    await heading('Date of a marriage');
    await addEntry(user, 'Date of a marriage', { precision: 'unsure', year: '2015', month: '6' });
    expect((await sent())['marriage#1']).toMatchObject({
      value: { date: '2015-06' },
      precision: 'year',
    });
    expect(kind('marriage').getByRole('listitem')).toHaveTextContent('2015-06 · Not sure');
  });

  it('refuses an incomplete date and sends nothing', async () => {
    const { user, client } = await mount();
    await heading('Date of a marriage');
    await user.click(screen.getByRole('button', { name: 'Add an entry: Date of a marriage' }));
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('incomplete or cannot exist');
    await user.selectOptions(screen.getByLabelText('How exact is the date'), 'month');
    await user.type(screen.getByLabelText('Year'), '2015');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(screen.getByRole('alert')).toBeVisible();
    expect(client.patch).not.toHaveBeenCalled();
  });

  it('edits an entry in place under the same key, and Cancel leaves it as it was', async () => {
    const { user, sent } = await mount({
      view: caseView({ answers: { 'marriage#1': marriage('2015-06', { precision: 'month' }) } }),
    });
    await heading('Date of a marriage');
    await user.click(screen.getByRole('button', { name: 'Edit entry 1: Date of a marriage' }));
    expect(screen.getByLabelText('How exact is the date')).toHaveValue('month');
    expect(screen.getByLabelText('Year')).toHaveValue('2015');
    expect(screen.getByLabelText(/^Month/)).toHaveValue('6');
    await user.clear(screen.getByLabelText(/^Month/));
    await user.type(screen.getByLabelText(/^Month/), '7');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(kind('marriage').getByRole('listitem')).toHaveTextContent('2015-06');

    await user.click(screen.getByRole('button', { name: 'Edit entry 1: Date of a marriage' }));
    await user.clear(screen.getByLabelText(/^Month/));
    await user.type(screen.getByLabelText(/^Month/), '7');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await sent()).toEqual({
      'marriage#1': {
        state: 'answered',
        value: { kind: 'event', category: 'marriage', date: '2015-07' },
        precision: 'month',
        confidence: 'think_so',
      },
    });
    expect(kind('marriage').getByRole('listitem')).toHaveTextContent('2015-07');
  });

  it('removes an entry by marking its answer cleared, and Undo restores it', async () => {
    const { user, sent, client } = await mount({
      view: caseView({
        answers: { 'marriage#1': marriage('2015-06'), 'marriage#2': marriage('2020') },
      }),
    });
    await heading('Date of a marriage');
    const live = screen.getByRole('status', { name: '' });
    expect(live).toHaveTextContent('2 events entered');
    await user.click(screen.getByRole('button', { name: 'Remove entry 1: Date of a marriage' }));
    expect(await sent()).toEqual({ 'marriage#1': { state: 'cleared' } });
    expect(live).toHaveTextContent('1 event entered');
    expect(live).toHaveTextContent('Entry removed.');
    expect(kind('marriage').getAllByRole('listitem')).toHaveLength(1);

    await user.click(within(live).getByRole('button', { name: 'Undo' }));
    expect(client.undo).toHaveBeenCalledWith(ID, 'marriage#1');
    await waitFor(() => expect(live).toHaveTextContent('2 events entered'));
    expect(live).not.toHaveTextContent('Entry removed.');
  });

  it('puts a new entry in a cleared slot, and stops at the pack’s limit for a kind', async () => {
    const { user, sent } = await mount({
      view: caseView({
        answers: {
          'relocation#1': answered({ kind: 'event', category: 'relocation', date: '2001' }),
        },
      }),
    });
    await heading('Date of a move');
    // one slot, taken: no Add button, and the limit is said
    expect(screen.queryByRole('button', { name: 'Add an entry: Date of a move' })).toBeNull();
    expect(kind('relocation').getByText('At most 1 entry for this kind.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Remove entry 1: Date of a move' }));
    await addEntry(user, 'Date of a move', { year: '2003' });
    expect((await sent())['relocation#1']).toMatchObject({ value: { date: '2003' } });
  });
});

describe('Skip, I don’t know and Prefer not to say', () => {
  it.each([
    ['Skip', 'skipped', 'Skipped.'],
    ['I don’t know', 'unknown', 'Marked “I don’t know”.'],
    ['Prefer not to say', 'declined', 'Marked “Prefer not to say”.'],
  ] as const)(
    '%s leaves the kind out, says so, and can be taken back',
    async (label, state, said) => {
      const { user, sent } = await mount();
      await heading('Date of a marriage');
      await user.click(screen.getByRole('button', { name: `${label}: Date of a marriage` }));
      expect(await sent()).toEqual({ 'marriage#1': { state } });
      expect(kind('marriage').getByText(new RegExp(said))).toBeVisible();
      expect(kind('marriage').getByText(/Nothing is compared for this kind/)).toBeVisible();
      // no second Skip while it is skipped; the way back is offered
      expect(screen.queryByRole('button', { name: `${label}: Date of a marriage` })).toBeNull();
      await user.click(
        screen.getByRole('button', { name: 'Enter dates after all: Date of a marriage' }),
      );
      expect((await sent())['marriage#1']).toEqual({ state: 'cleared' });
      expect(
        await screen.findByRole('button', { name: `${label}: Date of a marriage` }),
      ).toBeVisible();
    },
  );

  it('are not offered once a kind has an entry, and an entry replaces the mark', async () => {
    const { user, sent } = await mount();
    await heading('Date of a marriage');
    await user.click(screen.getByRole('button', { name: 'Skip: Date of a marriage' }));
    await addEntry(user, 'Date of a marriage', { year: '2015' });
    expect((await sent())['marriage#1']).toMatchObject({
      state: 'answered',
      value: { date: '2015' },
    });
    expect(screen.queryByRole('button', { name: 'Skip: Date of a marriage' })).toBeNull();
    expect(kind('marriage').queryByText(/Nothing is compared/)).toBeNull();
    expect(kind('marriage').getAllByRole('listitem')).toHaveLength(1);
  });
});

describe('the keyboard', () => {
  it('opens a form with the first field focused, saves with Enter, and returns to the heading of the kind', async () => {
    const { user, sent } = await mount();
    const h = await heading('Date of a marriage');
    const add = screen.getByRole('button', { name: 'Add an entry: Date of a marriage' });
    add.focus();
    await user.keyboard('{Enter}');
    const precision = screen.getByLabelText('How exact is the date');
    await waitFor(() => expect(precision).toHaveFocus());
    await user.tab();
    expect(screen.getByLabelText('Year')).toHaveFocus();
    await user.keyboard('1999{Enter}');
    expect((await sent())['marriage#1']).toMatchObject({ value: { date: '1999' } });
    await waitFor(() => expect(h).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Save entry' })).toBeNull();
  });

  it('closes a form with the Cancel button and keeps one form open at a time', async () => {
    const { user } = await mount();
    await heading('Date of a marriage');
    await user.click(screen.getByRole('button', { name: 'Add an entry: Date of a marriage' }));
    expect(screen.getAllByRole('button', { name: 'Save entry' })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Add an entry: Date of a bereavement' }));
    expect(screen.getAllByRole('button', { name: 'Save entry' })).toHaveLength(1);
    expect(kind('bereavement').getByRole('button', { name: 'Save entry' })).toBeVisible();
    await user.keyboard('{Tab}');
    await user.click(kind('bereavement').getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Save entry' })).toBeNull();
  });
});

describe('the link from the Questions step', () => {
  const link = async (pack: QuestionPack | null) => {
    const store = new CaseStore(
      { get: async () => caseView(), patch: vi.fn(), undo: vi.fn(), saveVersion: vi.fn() },
      ID,
    );
    await store.load();
    const run = {
      result: null,
      pack,
      resultCurrent: true,
      status: 'done',
      blockedBy: null,
    } as const;
    render(QuestionsScreen, { store, run, today: '2026-11-12' });
    await screen.findByRole('heading', { level: 1 });
  };

  it('leads to the Life events step when the pack asks about events', async () => {
    await link(PACK);
    expect(await screen.findByRole('link', { name: 'Add life events' })).toHaveAttribute(
      'href',
      `/rectify/${ID}/events`,
    );
  });

  it('is not shown when the pack has no event question', async () => {
    await link(QuestionPack.parse({ ...PACK, questions: PACK.questions.slice(0, 1) }));
    expect(screen.queryByRole('link', { name: 'Add life events' })).toBeNull();
  });
});

describe('accessibility', () => {
  const withEntries = () =>
    caseView({
      answers: {
        'marriage#1': marriage('2015-06', { precision: 'month' }),
        'bereavement#1': {
          state: 'skipped',
          answered_at: '2026-11-12T10:00:00+08:00',
          history: [],
        },
      },
    });

  it.each(['en', 'zh-CN'] as const)(
    'has no violations when empty, with entries, and with a form open (%s)',
    async (locale) => {
      i18n.locale = locale;
      const empty = await mount();
      await heading(/Date of a marriage|一次结婚的日期/);
      expect(await axeViolations(empty.container)).toEqual([]);
      empty.unmount();

      const full = await mount({ view: withEntries() });
      await heading(/Date of a marriage|一次结婚的日期/);
      expect(await axeViolations(full.container)).toEqual([]);
      await full.user.click(
        screen.getAllByRole('button', { name: /^(Edit|编辑)/ })[0] as HTMLElement,
      );
      expect(await axeViolations(full.container)).toEqual([]);
    },
  );
});
