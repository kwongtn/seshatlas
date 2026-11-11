// The Candidates screen (MRE.3 U5) on a real case store over a fake client and a plain stand-in for the run store. Requests that reach
// the network go through the real route table (fake API), so a body the contract refuses fails here.
import {
  type CaseSelection,
  CaseSettings,
  type CaseView,
  type DeriveResult,
  QuestionPack,
  TimeWindow,
  type Unavailable,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { installFakeApi } from '../../../test/fake-api.js';
import { settings as settingsFixture } from '../../../test/fixtures.js';
import { eid, entityDetail, entityView } from '../../entities/test-fixtures.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { polyfillDialog } from '../../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../../settings.svelte.js';
import { type CaseClient, CaseStore } from '../case/store.svelte.js';
import { caseView, ID, resultOf } from '../run/run.fixtures.js';
import CandidatesScreen from './CandidatesScreen.svelte';

polyfillDialog();
beforeAll(async () => {
  await Promise.all([
    loadArea('rectify'),
    loadArea('rectifyCandidates'),
    loadArea('rectifySoft'),
    loadArea('rectifyAdopt'),
  ]);
});
beforeEach(() => settingsStore.reset());
afterEach(() => {
  i18n.locale = 'en';
  vi.unstubAllGlobals();
});

const t = { en: 'x' };
const q = (id: string, text: string) => ({
  id,
  category: 'date',
  strength: 'hard',
  predicate: { kind: 'date_between' },
  reliability: 0.8,
  effort: 1,
  text: { en: text, 'zh-CN': `问：${text}` },
  why: t,
});
const PACK = QuestionPack.parse({
  ref: 'cand-test@1.0.0',
  hash: '0123456789abcdef',
  name: { en: 'Test pack' },
  questions: [
    q('born', 'Born between'),
    q('year_pillar', 'Year pillar'),
    q('certificate', 'Birth certificate'),
  ],
  techniques: [],
  schools: [
    {
      id: 'common',
      name: { en: 'Common', 'zh-CN': '通行' },
      conventions: { late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
    },
  ],
  default_school: 'common',
  margins: {},
  warnings: [],
});

const KL = { id: 'p1', name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869, tz: 'Asia/Kuala_Lumpur' };
const SETTINGS = CaseSettings.parse({
  range: { from: '1990-05-01', to: '1990-05-09', entered_as: 'solar' },
  places: [KL],
  gender: 'unknown',
  civil: [
    { id: 'tz', kind: 'tz_rule' },
    { id: 'lmt', kind: 'lmt' },
  ],
});

const MIN = 60_000;
const variant = (gender: 'female' | 'male' = 'female', civil = 'tz') => ({
  civil,
  school: 'common',
  gender,
  place: 'p1',
});
/** A window on 1990-05-<day> from 10:00 for `minutes`, Kuala Lumpur clock. */
function win(day: number, minutes: number, extra: Partial<TimeWindow> = {}) {
  const start = Date.UTC(1990, 4, day, 2, 0);
  const end = start + minutes * MIN;
  const hhmm = (ms: number) => new Date(ms + 8 * 3_600_000).toISOString().slice(0, 16);
  return TimeWindow.parse({
    id: `${start}-${end}`,
    start,
    end,
    variants: [variant()],
    local: [{ civil: 'tz', place: 'p1', from: hhmm(start), to: hhmm(end), offset_s: 28_800 }],
    supported_by: ['born'],
    ...extra,
  });
}
const W1 = win(1, 50, {
  variants: [variant('female'), variant('male')],
  supported_by: ['born', 'year_pillar'],
});
const W2 = win(2, 120, {
  variants: [variant('female', 'tz'), variant('female', 'lmt')],
  local: [
    {
      civil: 'tz',
      place: 'p1',
      from: '1990-05-02T10:00',
      to: '1990-05-02T12:00',
      offset_s: 28_800,
    },
    {
      civil: 'lmt',
      place: 'p1',
      from: '1990-05-02T09:38:46',
      to: '1990-05-02T11:38:46',
      offset_s: 24_406,
    },
  ],
});
const W3 = win(3, 30);
const W4 = win(4, 60);

interface Options {
  windows?: TimeWindow[];
  result?: Partial<DeriveResult> | null;
  current?: boolean;
  selection?: CaseSelection | null;
  status?: CaseView['status'];
  entity?: string | null;
  settings?: CaseSettings;
  unavailable?: Unavailable[];
  plan?: boolean;
}

async function opened(o: Options = {}) {
  let selection = o.selection ?? null;
  let settings = o.settings ?? SETTINGS;
  let status = o.status ?? 'open';
  const view = () =>
    caseView({
      settings,
      selection,
      status,
      entity_id: o.entity ?? null,
      packs: { rectification: { ref: PACK.ref, hash: PACK.hash } },
    });
  const client = {
    get: vi.fn<CaseClient['get']>(async () => view()),
    patch: vi.fn<CaseClient['patch']>(async (_id, body) => {
      if (body.selection !== undefined) selection = body.selection;
      if (body.settings) settings = CaseSettings.parse(body.settings);
      return view();
    }),
    undo: vi.fn<CaseClient['undo']>(async () => view()),
    saveVersion: vi.fn<CaseClient['saveVersion']>(async () => {}),
  };
  const api = installFakeApi({
    'GET /api/settings': () => settingsFixture(),
    'GET /api/entities/:id': () =>
      entityDetail(entityView({ birth: null, birth_lunar: null, name: 'Alex Tan' })),
    'POST /api/rectify/cases/:id/adopt': ({ body }) => ({
      case: caseView({ status: 'adopted' }),
      entity_id: o.entity ?? eid(1),
      birth: {
        datetime: body.birth_time,
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'approximate',
        calendar: 'solar',
        source: 'rectified (MRE case c, window 1-2, 2026-11-12)',
        reliability: 'C',
      },
      restore_revision: 1,
    }),
    'POST /api/rectify/cases/:id/adopt/undo': () => {
      status = 'open';
      return { case: view(), entity_id: o.entity ?? eid(1), birth: null };
    },
  });
  const store = new CaseStore(client, ID, { debounceMs: 0 });
  await store.load();
  const windows = o.windows ?? [W1, W2, W3];
  const run = {
    result:
      o.result === null ? null : resultOf({ windows, windows_total: windows.length, ...o.result }),
    resultCurrent: o.current ?? true,
    pack: PACK,
    plan: o.plan
      ? { hard: 'browser-worker' as const, soft: [], unavailable: o.unavailable ?? [] }
      : null,
    unavailable: o.unavailable ?? [],
  };
  const view_ = render(CandidatesScreen, { store, run });
  return { store, client, api, ...view_ };
}

const rows = () => document.querySelectorAll<HTMLElement>('li[data-window]');
const rowOf = (i: number) => within(rows()[i] as HTMLElement);

describe('the windows', () => {
  it('says there is no result before a search has run', async () => {
    const { container } = await opened({ result: null });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Candidates');
    expect(screen.getByText('No search result yet')).toBeInTheDocument();
    expect(container.querySelector('[data-screen="candidates"]')).not.toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('heads the list with the count, the narrowest and the widest, and shows each window with its clocks, conventions and answers', async () => {
    const { container } = await opened();
    expect(screen.getByTestId('headline')).toHaveTextContent(
      '3 windows; narrowest 30 min, widest 2 h.',
    );
    expect(rows()).toHaveLength(3);

    const first = rowOf(0);
    expect(first.getByRole('heading', { level: 3 })).toHaveTextContent('1990-05-01, 50 min wide');
    expect(first.getByText('Time-zone rule, Kuala Lumpur')).toBeInTheDocument();
    expect(first.getByText('1990-05-01 10:00 to 10:50')).toBeInTheDocument();
    expect(first.getByText('UTC+08:00')).toBeInTheDocument();
    expect(first.getByText('Conventions that fit: Common.')).toBeInTheDocument();
    expect(first.getByText('Fits as: female, male.')).toBeInTheDocument();
    expect(first.getByText('2 answers held')).toBeInTheDocument();
    expect(first.getByText('Year pillar')).toBeInTheDocument();

    // a clock rule per fit, with the offset used and seconds where the engine gave them
    const second = rowOf(1);
    expect(second.getByText('Local mean time, Kuala Lumpur')).toBeInTheDocument();
    expect(second.getByText('1990-05-02 09:38:46 to 11:38:46')).toBeInTheDocument();
    expect(second.getByText('UTC+06:46:46')).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('says so when no window fits, and when the list is shorter than the total', async () => {
    await opened({ windows: [], result: { windows_total: 0 } });
    expect(screen.getByTestId('headline')).toHaveTextContent(
      'No window fits all the answers given.',
    );
  });

  it('names a list cut at its cap, and shows the first twenty windows with a button for more', async () => {
    const many = Array.from({ length: 25 }, (_, i) => win(1 + (i % 28), 10 + i));
    // distinct ids: the same day twice would repeat an id
    const unique = many.filter((w, i) => many.findIndex((x) => x.id === w.id) === i);
    await opened({ windows: unique, result: { windows_total: 900 } });
    expect(screen.getByText(/The list holds the first \d+ of 900 windows/)).toBeInTheDocument();
    expect(rows()).toHaveLength(20);
    await userEvent.setup().click(screen.getByRole('button', { name: /^Show more/ }));
    expect(rows()).toHaveLength(unique.length);
  });

  it('asks for a new search before choosing from an older list', async () => {
    await opened({ current: false });
    expect(screen.getByRole('note')).toHaveTextContent(
      'Choosing and adopting wait for a new search',
    );
    for (const row of [0, 1, 2]) {
      expect(rowOf(row).getByRole('button', { name: 'Select this window' })).toBeDisabled();
      expect(rowOf(row).getByRole('button', { name: 'Adopt this window' })).toBeDisabled();
    }
  });
});

describe('choosing a window', () => {
  it('saves the selection, marks the window in words, and clears it again', async () => {
    const user = userEvent.setup();
    const { store, client } = await opened();
    await user.click(rowOf(2).getByRole('button', { name: 'Select this window' }));
    await store.flush();
    const body = client.patch.mock.calls[0]?.[1];
    expect(body?.selection).toMatchObject({ start: W3.start, end: W3.end, variant: variant() });
    expect(body?.selection?.selected_at).toMatch(/^\d{4}-\d\d-\d\dT/);

    expect(rowOf(2).getByText('Selected')).toBeInTheDocument();
    expect(rowOf(2).getByRole('button', { name: 'Select this window' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Selected window: 1990-05-03 10:00 to 10:30',
    );

    await user.click(screen.getByRole('button', { name: 'Clear the selection' }));
    await store.flush();
    expect(client.patch.mock.calls[1]?.[1]).toEqual({ selection: null });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('writes no single variant for a window that fits several', async () => {
    const user = userEvent.setup();
    const { store, client } = await opened();
    await user.click(rowOf(0).getByRole('button', { name: 'Select this window' }));
    await store.flush();
    expect(client.patch.mock.calls[0]?.[1]?.selection?.variant).toBeNull();
  });

  it('names a selection that is no longer in the list, in UTC', async () => {
    await opened({
      selection: {
        start: Date.UTC(1990, 0, 1, 1),
        end: Date.UTC(1990, 0, 1, 2),
        variant: null,
        selected_at: '2026-11-12T10:00:00Z',
      },
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Selected window: 1990-01-01 01:00 UTC to 1990-01-01 02:00 UTC',
    );
  });
});

describe('answers that disagree', () => {
  it('lists the sets with the causes and ignores or restores one answer through the settings', async () => {
    const user = userEvent.setup();
    const { store, client } = await opened({
      windows: [],
      result: {
        windows_total: 0,
        conflicts: [{ answers: ['born', 'year_pillar'], likely_causes: ['memory', 'school'] }],
      },
    });
    const section = within(screen.getByRole('region', { name: 'Answers that disagree' }));
    expect(section.getByText('Set 1')).toBeInTheDocument();
    expect(
      section.getByText('Causes the search could test: a remembered answer, a pillar convention.'),
    ).toBeInTheDocument();

    await user.click(section.getByRole('button', { name: 'Ignore the answer: Year pillar' }));
    await store.flush();
    expect(client.patch.mock.calls[0]?.[1]?.settings?.ignored_answers).toEqual(['year_pillar']);
    expect(section.getByText('Ignored')).toBeInTheDocument();

    await user.click(section.getByRole('button', { name: 'Use again: Year pillar' }));
    await store.flush();
    expect(client.patch.mock.calls[1]?.[1]?.settings?.ignored_answers).toEqual([]);
  });
});

describe('what the screen adds around the list', () => {
  it('names what would settle it, in the pack wording', async () => {
    await opened({ result: { settle: ['certificate'] } });
    const section = within(screen.getByRole('region', { name: 'What would settle it' }));
    expect(section.getByText('Birth certificate')).toBeInTheDocument();
    expect(section.getByRole('link', { name: 'Go to Questions' })).toHaveAttribute(
      'href',
      `/rectify/${ID}/questions`,
    );
  });

  it('says what is missing when the search is not bounded', async () => {
    await opened({
      windows: [],
      result: {
        windows_total: 0,
        low_input: {
          state: 'no_range',
          missing: ['range', 'place'],
          bounding_questions: ['born'],
          axes: { date_days: null, time_of_day_minutes: 1440 },
          offer_whole_span: true,
        },
      },
    });
    const section = within(screen.getByRole('region', { name: 'The search is not bounded yet' }));
    expect(section.getByText('Not given: a date range, a place.')).toBeInTheDocument();
    expect(section.getByText('Born between')).toBeInTheDocument();
    expect(section.getByRole('link', { name: 'Go to Set-up' })).toHaveAttribute(
      'href',
      `/rectify/${ID}/setup`,
    );
  });

  it('lists answers no runner here can use, with the reason of the run plan and what each needs', async () => {
    await opened({
      plan: true,
      unavailable: [
        {
          what: 'question',
          id: 'year_pillar',
          requires: 'ephemeris.swiss',
          reason: 'server_disabled_by_person',
        },
        {
          what: 'technique',
          id: 'swiss_only',
          requires: 'ephemeris.swiss',
          reason: 'server_disabled_by_person',
        },
      ],
    });
    const section = within(screen.getByRole('region', { name: 'Answers not used by this search' }));
    expect(section.getAllByRole('listitem')).toHaveLength(1);
    expect(section.getByText(/^Year pillar: .* It needs the Swiss Ephemeris/)).toBeInTheDocument();
  });

  it('mounts the soft panel only when soft evidence is on', async () => {
    const { unmount } = await opened();
    expect(screen.queryByTestId('soft-panel')).toBeNull();
    unmount();
    await opened({
      settings: CaseSettings.parse({ ...SETTINGS, soft: { enabled: true, techniques: [] } }),
    });
    expect(screen.getByRole('heading', { level: 2, name: 'Soft evidence' })).toBeInTheDocument();
    expect(screen.getByTestId('soft-panel')).toBeInTheDocument();
  });
});

describe('compare', () => {
  it('draws the compare of two or three ticked windows and refuses a fourth', async () => {
    const user = userEvent.setup();
    const { container } = await opened({ windows: [W1, W2, W3, W4] });
    const tick = (i: number) => rowOf(i).getByRole('checkbox', { name: 'Compare' });
    await user.click(tick(0));
    expect(container.querySelector('[data-compare]')).toBeNull();
    expect(screen.getByText('Tick Compare on two or three windows, up to 3.')).toBeInTheDocument();

    await user.click(tick(1));
    await waitFor(() => expect(container.querySelector('[data-compare]')).not.toBeNull());

    await user.click(tick(2));
    expect(tick(3)).toBeDisabled();
    expect(tick(0)).toBeEnabled();
    await user.click(tick(0));
    expect(tick(3)).toBeEnabled();
  });
});

describe('adopt', () => {
  it('opens the dialog on the window that was pressed, and reloads the case once it is adopted', async () => {
    const user = userEvent.setup();
    const person = eid(1);
    const { client, api } = await opened({ entity: person });
    await user.click(rowOf(0).getByRole('button', { name: 'Adopt this window' }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(within(dialog).getByLabelText('Time')).toHaveValue('10:25'));
    expect(within(dialog).getByLabelText('Date')).toHaveValue('1990-05-01');
    expect(client.get).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole('button', { name: 'Adopt this time' }));
    await waitFor(() => expect(client.get).toHaveBeenCalledTimes(2));
    expect(api.callsTo('POST /api/rectify/cases/:id/adopt')[0]?.input).toMatchObject({
      body: { window: { start: W1.start, end: W1.end } },
    });
  });

  it('keeps the dialog’s result view when the reload hands the screen a new case', async () => {
    const user = userEvent.setup();
    const { client } = await opened({ entity: eid(1) });
    await user.click(rowOf(0).getByRole('button', { name: 'Adopt this window' }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(within(dialog).getByLabelText('Time')).toHaveValue('10:25'));
    await user.click(within(dialog).getByRole('button', { name: 'Adopt this time' }));
    await waitFor(() => expect(client.get).toHaveBeenCalledTimes(2));
    expect(await within(dialog).findByText(/^Adopted\./)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Time')).toBeNull();
  });

  it('shows Restore for a case that is already adopted', async () => {
    await opened({ status: 'adopted', entity: eid(1) });
    expect(screen.getByRole('heading', { level: 2, name: 'Adopted' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Restore/ })).toBeInTheDocument();
  });
});

describe('restore', () => {
  it('keeps "Restored." on the screen after the reload makes the case open again', async () => {
    const user = userEvent.setup();
    const { client } = await opened({ status: 'adopted', entity: eid(1) });
    await user.click(screen.getByRole('button', { name: 'Restore the previous value' }));
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(client.get).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/^Restored\./)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Adopted' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restore the previous value' })).toBeNull();
  });
});

describe('languages', () => {
  it('reads in zh-CN, with the pack wording in the reader’s language', async () => {
    i18n.locale = 'zh-CN';
    const { container } = await opened({
      result: {
        conflicts: [{ answers: ['born', 'year_pillar'], likely_causes: ['memory'] }],
        settle: ['certificate'],
      },
    });
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('候选'),
    );
    expect(screen.getByTestId('headline')).toHaveTextContent(
      '3 个时间窗；最窄 30 分钟，最宽 2 小时。',
    );
    expect(screen.getAllByText('问：Born between').length).toBeGreaterThan(0);
    expect(await axeViolations(container)).toEqual([]);
  });
});
