import {
  AppError,
  CaseSettings,
  type CaseView,
  type QuestionPack,
  type RectifyCapabilities,
} from '@seshatlas/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { installFakeApi } from '../../../test/fake-api.js';
import { contextPreview, lunarToSolar } from '../../entities/test-fixtures.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { type CaseClient, CaseStore } from '../case/store.svelte.js';
import SetupScreen from './SetupScreen.svelte';

beforeAll(async () => {
  await Promise.all([loadArea('rectify'), loadArea('rectifySetup'), loadArea('rectifySoft')]);
});
afterEach(() => {
  i18n.locale = 'en';
  vi.unstubAllGlobals();
});

const ID = 'c'.repeat(26);
const KL = { id: 'p1', name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869, tz: 'Asia/Kuala_Lumpur' };

const PACK: QuestionPack = {
  ref: 'rectification-default@1.0.0',
  hash: 'a'.repeat(16),
  name: { en: 'Default questions', 'zh-CN': '默认问题' },
  questions: [],
  techniques: [],
  schools: [
    {
      id: 'common',
      name: { en: 'Common', 'zh-CN': '通行' },
      conventions: { late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
    },
    {
      id: 'solar',
      name: { en: 'True solar time', 'zh-CN': '真太阳时' },
      conventions: { late_zi_next_day: true, true_solar_time: true, year_divide: 'lichun' },
    },
  ],
  default_school: 'common',
  margins: {},
  warnings: [],
};

const caps = (
  over: Partial<RectifyCapabilities['compute']['server']> = {},
): RectifyCapabilities => ({
  engine_version: '1.0.0',
  compute: {
    server: {
      available: true,
      operator_enabled: true,
      person_enabled: true,
      max_job_seconds: 60,
      per_user_concurrent: 1,
      jobs_per_day: 50,
      ...over,
    },
  },
  runners: {},
  active_pack: PACK.ref,
});

function view(settings: CaseSettings): CaseView {
  return {
    id: ID,
    title: 'Case',
    status: 'open',
    entity_id: null,
    answer_count: 0,
    summary: null,
    stale: [],
    created_at: '2026-11-12T10:00:00+08:00',
    updated_at: '2026-11-12T10:00:00+08:00',
    deleted_at: null,
    answers: {},
    settings,
    packs: { rectification: { ref: PACK.ref, hash: PACK.hash } },
    engine_version: '1.0.0',
    selection: null,
    notes: '',
    revision: 0,
    input_hash: null,
  };
}

interface Options {
  settings?: Partial<CaseSettings>;
  pack?: QuestionPack | null;
  capabilities?: RectifyCapabilities;
  packFails?: boolean;
}

/** A store on a fake server that keeps what was patched, with the screen mounted on it. */
async function opened(o: Options = {}) {
  let settings = CaseSettings.parse(o.settings ?? {});
  const client = {
    get: vi.fn<CaseClient['get']>(async () => view(settings)),
    patch: vi.fn<CaseClient['patch']>(async (_id, body) => {
      if (body.settings) settings = CaseSettings.parse(body.settings);
      return view(settings);
    }),
    undo: vi.fn<CaseClient['undo']>(async () => view(settings)),
    saveVersion: vi.fn<CaseClient['saveVersion']>(async () => {}),
  };
  const api = installFakeApi({
    'GET /api/rectify/pack': () => {
      if (o.packFails) throw new AppError('NOT_FOUND');
      const pack = o.pack === undefined ? PACK : o.pack;
      return { pack, installed: pack ? [{ ref: pack.ref, active: true }] : [] };
    },
    'GET /api/rectify/capabilities': () => o.capabilities ?? caps(),
    'GET /api/birth/lunar-to-solar': ({ query }) => lunarToSolar(query),
    'GET /api/context': ({ query }) => contextPreview(query.datetime, query.tz),
  });
  const store = new CaseStore(client, ID, { debounceMs: 0 });
  await store.load();
  const screen_ = render(SetupScreen, { store });
  // the pack arrives after the first paint
  if (!o.packFails)
    await waitFor(() =>
      expect(document.body.textContent).toMatch(
        /Presets from the pack|No rectification pack|预设来自|没有安装/,
      ),
    );
  return { store, client, api, ...screen_ };
}

const saved = async (store: CaseStore) => {
  await store.flush();
  return store.case?.settings as CaseSettings;
};
// The soft switch also shows notes (the test pack has no techniques), so the range's own note is looked for inside its section.
const rangeSection = () => within(screen.getByRole('region', { name: 'Date range' }));
const setDate = (label: string, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });

describe('the Set-up screen', () => {
  it('shows every part with what the case holds, writes nothing on its own, and has no axe violations', async () => {
    const { container, client } = await opened({ settings: { places: [KL], gender: 'female' } });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Set-up');
    for (const h of [
      'Date range',
      'Places',
      'Gender',
      'Clock rules to try',
      'Pillar conventions to try',
      'Where searches run',
    ])
      expect(screen.getByRole('heading', { level: 2, name: h })).toBeInTheDocument();
    expect(screen.getByLabelText('Latitude')).toHaveValue(3.139);
    expect(screen.getByRole('radio', { name: 'Female' })).toBeChecked();
    expect(screen.getByRole('group', { name: 'Soft techniques' })).toBeInTheDocument();
    expect(screen.getByText('No range is set.')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 400)); // past every debounce
    expect(client.patch).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('says why when the case cannot be loaded', async () => {
    const client = {
      get: vi.fn<CaseClient['get']>(async () => {
        throw new AppError('NOT_FOUND');
      }),
      patch: vi.fn<CaseClient['patch']>(),
      undo: vi.fn<CaseClient['undo']>(),
      saveVersion: vi.fn<CaseClient['saveVersion']>(),
    };
    installFakeApi({});
    const store = new CaseStore(client, ID);
    await store.load();
    render(SetupScreen, { store });
    expect(screen.getByRole('alert')).toHaveTextContent('This case could not be loaded.');
  });
});

describe('the date range', () => {
  it('proposes 20 years from a start, saves the pair, and does not warn at exactly the default length', async () => {
    const { store } = await opened();
    await setDate('From', '1985-03-04');
    expect(screen.getByLabelText('To')).toHaveValue('2005-03-03');
    expect((await saved(store)).range).toEqual({
      from: '1985-03-04',
      to: '2005-03-03',
      entered_as: 'solar',
    });
    expect(
      screen.getByText(/Searching .* \(solar dates\): 7,?305 days, about 20 years/),
    ).toBeInTheDocument();
    expect(rangeSection().queryByRole('note')).toBeNull();
  });

  it('warns over 20 and over 60 years without refusing', async () => {
    const { store } = await opened();
    await setDate('From', '1950-01-01');
    await setDate('To', '1975-01-01');
    expect(rangeSection().getByRole('note')).toHaveTextContent('over 20 years');
    await setDate('To', '2015-01-01');
    expect(rangeSection().getByRole('note')).toHaveTextContent('over 60 years');
    expect((await saved(store)).range?.to).toBe('2015-01-01');
  });

  it('cannot put a range outside 1900 to 2030, or an end before its start, into the case', async () => {
    const { store, client } = await opened({
      settings: { range: { from: '1990-01-01', to: '1995-01-01', entered_as: 'solar' } },
    });
    await setDate('From', '1850-01-01');
    expect(
      await screen.findByText('Dates must be from 1900-01-01 to 2030-12-31.'),
    ).toBeInTheDocument();
    await setDate('From', '1990-01-01');
    await setDate('To', '2031-06-01');
    expect(
      await screen.findByText('Dates must be from 1900-01-01 to 2030-12-31.'),
    ).toBeInTheDocument();
    await setDate('To', '1989-01-01');
    expect(await screen.findByText('The end must not be before the start.')).toBeInTheDocument();
    expect(await saved(store)).toBeDefined();
    expect(client.patch).not.toHaveBeenCalled();
    expect(store.settings?.range).toEqual({
      from: '1990-01-01',
      to: '1995-01-01',
      entered_as: 'solar',
    });
  });

  it('uses the whole span as an explicit choice, and removes a range', async () => {
    const { store } = await opened();
    await userEvent.click(
      screen.getByRole('button', { name: 'Use the whole span, 1900-01-01 to 2030-12-31' }),
    );
    expect((await saved(store)).range).toEqual({
      from: '1900-01-01',
      to: '2030-12-31',
      entered_as: 'solar',
    });
    expect(rangeSection().getByRole('note')).toHaveTextContent('over 60 years');
    await userEvent.click(screen.getByRole('button', { name: 'Remove the range' }));
    expect((await saved(store)).range).toBeNull();
    expect(screen.getByLabelText('From')).toHaveValue('');
    expect(screen.getByText('No range is set.')).toBeInTheDocument();
  });

  it('takes 农历 days, shows the solar day the server finds, and saves the solar pair as entered lunar', async () => {
    const { store, api, container } = await opened();
    await userEvent.click(screen.getByRole('radio', { name: 'Lunar dates (农历)' }));
    const start = screen.getByRole('group', { name: 'Start of the range' });
    const end = screen.getByRole('group', { name: 'End of the range' });
    await userEvent.type(within(start).getByLabelText('Lunar year'), '2000');
    await userEvent.type(within(end).getByLabelText('Lunar year'), '2005');
    await waitFor(() => expect(screen.getAllByText(/^Solar date: /)).toHaveLength(2));
    const range = (await saved(store)).range;
    expect(range).toEqual({ from: '2000-02-05', to: '2005-02-09', entered_as: 'lunar' });
    expect(api.callsTo('GET /api/birth/lunar-to-solar').length).toBeGreaterThanOrEqual(2);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('says so when the lunar calendar has no such day, and saves nothing for it', async () => {
    const { store, client } = await opened();
    await userEvent.click(screen.getByRole('radio', { name: 'Lunar dates (农历)' }));
    const start = screen.getByRole('group', { name: 'Start of the range' });
    await userEvent.type(within(start).getByLabelText('Lunar year'), '2000');
    await userEvent.click(within(start).getByRole('switch', { name: 'Leap month' }));
    expect(await screen.findByText('The lunar calendar has no such day.')).toBeInTheDocument();
    await store.flush();
    expect(client.patch).not.toHaveBeenCalled();
  });

  it('shows a saved lunar range in the lunar fields again, and writes nothing for it', async () => {
    const { client, store } = await opened({
      settings: { range: { from: '2000-02-05', to: '2005-02-09', entered_as: 'lunar' } },
    });
    expect(screen.getByRole('radio', { name: 'Lunar dates (农历)' })).toBeChecked();
    await waitFor(() =>
      expect(
        screen.getAllByLabelText('Lunar year').map((e) => (e as HTMLInputElement).value),
      ).toEqual(['2000', '2005']),
    );
    await waitFor(() => expect(screen.getAllByText(/^Solar date: /)).toHaveLength(2));
    await store.flush();
    expect(client.patch).not.toHaveBeenCalled();
  });
});

describe('places', () => {
  it('saves nothing until every place is whole, then saves them together', async () => {
    const { store, client } = await opened();
    expect(screen.getByText(/No place is set/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add a place' }));
    expect(screen.getByText(/Not saved yet\. Places are saved together/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Latitude'), '3.139');
    await userEvent.type(screen.getByLabelText('Longitude'), '101.6869');
    await store.flush();
    expect(client.patch).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole('combobox', { name: 'Time zone' }), 'kuala');
    await userEvent.click(await screen.findByRole('option', { name: 'Asia/Kuala Lumpur' }));
    expect((await saved(store)).places).toEqual([
      { id: 'p1', lat: 3.139, lon: 101.6869, tz: 'Asia/Kuala_Lumpur' },
    ]);
    expect(screen.queryByText(/Not saved yet\. Places/)).toBeNull();
  });

  it('flags an edited field that is out of range and keeps the saved place', async () => {
    const { store, client } = await opened({ settings: { places: [KL] } });
    await fireEvent.input(screen.getByLabelText('Latitude'), { target: { value: '95' } });
    expect(await screen.findByText('A number from -90 to 90.')).toBeInTheDocument();
    await store.flush();
    expect(client.patch).not.toHaveBeenCalled();
    expect(store.settings?.places).toEqual([KL]);
  });

  it('removes a place, stops at five, and gives the freed id to the next one', async () => {
    const places = ['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => ({ ...KL, id, name: `Place ${id}` }));
    const { store } = await opened({ settings: { places } });
    expect(screen.getByRole('button', { name: 'Add a place' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Remove place 2' }));
    expect((await saved(store)).places.map((p) => p.id)).toEqual(['p1', 'p3', 'p4', 'p5']);
    await userEvent.click(screen.getByRole('button', { name: 'Add a place' }));
    expect(screen.getByRole('group', { name: 'Place 5' })).toBeInTheDocument();
  });
});

describe('gender, clock rules and conventions', () => {
  it('saves the gender', async () => {
    const { store } = await opened();
    await userEvent.click(screen.getByRole('radio', { name: 'Male' }));
    expect((await saved(store)).gender).toBe('male');
  });

  it('keeps one clock rule ticked, adds local mean time and fixed offsets, and refuses a bad offset', async () => {
    const { store } = await opened();
    const tz = screen.getByRole('checkbox', {
      name: 'The time-zone rule of the place on that date',
    });
    expect(tz).toBeChecked();
    expect(tz).toBeDisabled();
    expect(screen.getByText('At least one rule stays ticked.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: /Local mean time/ }));
    expect((await saved(store)).civil.map((v) => v.kind)).toEqual(['tz_rule', 'lmt']);
    expect(screen.getByText(/This needs a place/)).toBeInTheDocument();
    expect(tz).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Add a fixed offset' }));
    const minutes = screen.getByLabelText('Fixed offset 1, minutes east of UTC');
    await fireEvent.input(minutes, { target: { value: '480' } });
    expect(screen.getByText('That is UTC+08:00.')).toBeInTheDocument();
    expect((await saved(store)).civil[2]).toEqual({
      id: 'off1',
      kind: 'manual_offset',
      minutes: 480,
    });

    await fireEvent.input(minutes, { target: { value: '9999' } });
    expect(await screen.findByText('A whole number from -840 to 840.')).toBeInTheDocument();
    expect((await saved(store)).civil[2]).toEqual({
      id: 'off1',
      kind: 'manual_offset',
      minutes: 480,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Remove fixed offset 1' }));
    expect((await saved(store)).civil.map((v) => v.id)).toEqual(['tz', 'lmt']);
  });

  it('lists the pack presets with the conventions each holds, and saves the ticked ones', async () => {
    const { store } = await opened();
    const common = screen.getByRole('checkbox', { name: 'Common' });
    expect(common).toBeChecked();
    expect(common).toBeDisabled();
    expect(common).toHaveAccessibleDescription(
      'late 子时 (23:00 to 24:00) belongs to the next day; clock time; the year turns at 立春',
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'True solar time' }));
    expect((await saved(store)).schools.map((s) => s.id)).toEqual(['common', 'solar']);
    expect((await saved(store)).schools[1]).toEqual({
      id: 'solar',
      late_zi_next_day: true,
      true_solar_time: true,
      year_divide: 'lichun',
    });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Common' }));
    expect((await saved(store)).schools.map((s) => s.id)).toEqual(['solar']);
    expect(screen.getByRole('checkbox', { name: 'True solar time' })).toBeDisabled();
  });

  it('keeps a school the pack does not have, labelled, and without a pack lists only what the case holds', async () => {
    const odd = {
      id: 'mine',
      label: 'My school',
      late_zi_next_day: false,
      true_solar_time: true,
      year_divide: 'lunar_new_year' as const,
    };
    await opened({ settings: { schools: [odd] }, pack: null });
    expect(screen.getByText(/No rectification pack is installed/)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'My school' })).toHaveAccessibleDescription(
      /Set on this case, not from the pack\. late 子时 belongs to the same day; true solar time; the year turns at 正月初一/,
    );
  });

  it('says when the pack could not be read', async () => {
    await opened({ packFails: true });
    expect(await screen.findByText(/The pack could not be loaded/)).toBeInTheDocument();
  });
});

describe('where searches run', () => {
  it('saves the order', async () => {
    const { store } = await opened();
    await userEvent.selectOptions(
      screen.getByLabelText('Order'),
      'The server first, then this browser',
    );
    expect((await saved(store)).runner_order).toEqual(['server', 'browser-worker']);
    await userEvent.selectOptions(screen.getByLabelText('Order'), 'This browser only');
    expect((await saved(store)).runner_order).toEqual(['browser-worker']);
  });

  it('names who switched the server off when the order uses it', async () => {
    await opened({ capabilities: caps({ available: false, operator_enabled: false }) });
    expect(
      await screen.findByText('Server compute is switched off by the operator of this server.'),
    ).toBeInTheDocument();
  });

  it('says it is the person when they switched it off, and stays quiet for a browser-only order', async () => {
    const { unmount } = await opened({
      capabilities: caps({ available: false, person_enabled: false }),
    });
    expect(
      await screen.findByText('Server compute is switched off in Settings.'),
    ).toBeInTheDocument();
    unmount();
    await opened({
      settings: { runner_order: ['browser-worker'] },
      capabilities: caps({ available: false, operator_enabled: false }),
    });
    expect(screen.queryByText(/switched off (by the operator|in Settings)/)).toBeNull();
  });
});

describe('languages', () => {
  it('reads in zh-CN, with the pack preset name in the reader’s language', async () => {
    i18n.locale = 'zh-CN';
    const { container } = await opened();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('设置');
    expect(screen.getByRole('checkbox', { name: '通行' })).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });
});
