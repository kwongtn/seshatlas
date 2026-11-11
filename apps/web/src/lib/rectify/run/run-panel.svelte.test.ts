// The run panel (MRE.3 U3) over the real run store and the real case store, with a fake browser runner (jobs finished by hand), a fake
// server client and fake civil-time data. The levels come from the real estimate (R3) over the benchmark each test passes.
import {
  AppError,
  type Benchmark,
  CaseSettings,
  type CaseView,
  type DeriveInput,
  type DeriveResult,
  type Progress,
  QuestionPack,
  type TzSet,
} from '@seshatlas/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { i18n, loadArea } from '#lib/i18n/index.svelte.js';
import { type CaseClient, CaseStore } from '#lib/rectify/case/store.svelte.js';
import { axeViolations } from '../../../test/axe.js';
import RunPanelHarness from '../../../test/RunPanelHarness.svelte';
import { RunnerError } from '../runner/browser-runner.js';
import {
  BENCH,
  caps,
  caseView,
  estimateOf,
  ID,
  LONG,
  MEDIUM,
  PACK,
  PILLAR,
  resultOf,
  SLOW,
} from './run.fixtures.js';
import { type RunClient, type RunnerLike, RunStore } from './run.svelte.js';

beforeAll(async () => {
  await Promise.all([loadArea('rectify'), loadArea('rectifyRun')]);
});
afterEach(() => {
  i18n.locale = 'en';
});

const MANUAL: TzSet = { source: { kind: 'manual' }, places: {} };

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  promise.catch(() => {});
  return { promise, resolve, reject };
}

/** A browser runner whose jobs the test finishes, fails and reports on by hand. */
function fakeRunner(bench: Benchmark = BENCH) {
  const jobs: {
    input: DeriveInput;
    on: { progress?: (p: Progress) => void };
    finish(r: DeriveResult): void;
    fail(e: unknown): void;
    cancel: ReturnType<typeof vi.fn>;
  }[] = [];
  const runner = {
    warm: vi.fn(async () => {}),
    benchmark: vi.fn(async () => bench),
    dispose: vi.fn(),
    start: vi.fn((input: DeriveInput, on: { progress?: (p: Progress) => void } = {}) => {
      const d = deferred<DeriveResult>();
      const job = {
        input,
        on,
        finish: d.resolve,
        fail: d.reject,
        cancel: vi.fn(() => d.reject(new RunnerError('CANCELLED'))),
      };
      jobs.push(job);
      return { job: `job-${jobs.length}`, result: d.promise, cancel: job.cancel };
    }),
  } satisfies RunnerLike;
  return { runner, jobs };
}

function fakeClient(over: Partial<RunClient> = {}) {
  return {
    pack: vi.fn(async () => ({ pack: PACK })),
    capabilities: vi.fn(async () => caps()),
    estimate: vi.fn(async () => estimateOf('run', 'server')),
    derive: vi.fn(async () => ({ mode: 'inline' as const, result: resultOf() })),
    job: vi.fn(),
    cancelJob: vi.fn(async () => ({})),
    putSummary: vi.fn(async () => ({})),
    ...over,
  } satisfies RunClient;
}

interface Options {
  view?: CaseView;
  bench?: Benchmark;
  client?: Partial<RunClient>;
  differs?: boolean;
  clock?: () => number;
}

/** Both stores on a fake server, the panel mounted, the first estimate made. */
async function opened(o: Options = {}) {
  const view = o.view ?? caseView();
  const caseClient = {
    get: vi.fn<CaseClient['get']>(async () => view),
    patch: vi.fn<CaseClient['patch']>(async (_id, body) => ({
      ...view,
      settings: body.settings ? CaseSettings.parse(body.settings) : view.settings,
    })),
    undo: vi.fn<CaseClient['undo']>(async () => view),
    saveVersion: vi.fn<CaseClient['saveVersion']>(async () => {}),
  };
  const cases = new CaseStore(caseClient, ID, { debounceMs: 0 });
  await cases.load();
  const client = fakeClient(o.client);
  const r = fakeRunner(o.bench);
  const run = new RunStore({
    cases,
    client,
    runner: r.runner,
    resolveTz: async () => ({ tz: MANUAL, differs: o.differs ?? false }),
    browser: true,
    debounceMs: 0,
    pollMs: 10,
    nowIso: () => '2026-11-12T12:00:00.000Z',
    ...(o.clock ? { clock: o.clock } : {}),
  });
  const view_ = render(RunPanelHarness, { cases, run });
  await run.refresh();
  return { cases, run, client, caseClient, ...r, ...view_ };
}

const LONG_CASE = () => caseView({ answers: PILLAR, settings: { range: LONG } });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** The panel's live region (named by its attribute: the frame's own role=status is the Saved line). */
const live = () => document.querySelector<HTMLElement>('[data-run-live]') as HTMLElement;

describe('the auto level', () => {
  it('a short search runs by itself: progress with Cancel, then one quiet line that the result is up to date', async () => {
    const { jobs, run } = await opened();
    expect(jobs).toHaveLength(1);
    const progress = await screen.findByTestId('run-progress');
    expect(within(progress).getByText('Searching in this browser')).toBeVisible();
    jobs[0]?.on.progress?.({ phase: 'pillars', done: 1, total: 4 });
    expect(await within(progress).findByText('Pillars')).toBeVisible();
    const bar = within(progress).getByRole('progressbar', { name: 'Progress of the search' });
    expect(bar).toHaveAttribute('value', '1');
    expect(bar).toHaveAttribute('max', '4');
    expect(within(progress).getByText('1 of 4')).toBeVisible();
    jobs[0]?.finish(resultOf());
    await waitFor(() => expect(run.status).toBe('done'));
    expect(await screen.findByText('The result is up to date (in this browser).')).toBeVisible();
    expect(screen.getByText(/Estimated time in this browser/)).toBeVisible();
    // no warning and no button: the search needed neither
    expect(screen.queryByText('Before this search starts')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    // a short search stays quiet for a screen reader
    expect(live().textContent).toBe('');
  });

  it('Cancel stops it, keeps the case as it is, and offers Run (it does not start again by itself)', async () => {
    const { jobs, run } = await opened();
    await screen.findByTestId('run-progress');
    await fireEvent.click(button('Cancel the search'));
    expect(jobs[0]?.cancel).toHaveBeenCalled();
    await waitFor(() => expect(run.status).toBe('ready'));
    expect(await screen.findByText(/runs by itself after each change/)).toBeVisible();
    await fireEvent.click(button('Run the search'));
    await waitFor(() => expect(jobs).toHaveLength(2));
  });
});

describe('the run level: the warning, then Run', () => {
  it('says where it runs, the battery, and that stopping loses nothing, and starts nothing until Run is pressed', async () => {
    const { jobs, run } = await opened({ view: LONG_CASE(), bench: MEDIUM });
    expect(run.level).toBe('run');
    const warn = screen.getByRole('note', { name: 'Before this search starts' });
    expect(within(warn).getByText('It runs in this browser, on this device.')).toBeVisible();
    expect(within(warn).getByText(/may run warm and the charge may drop faster/)).toBeVisible();
    expect(within(warn).getByText(/Stopping it loses nothing/)).toBeVisible();
    expect(screen.getByText(/Estimated time in this browser/)).toBeVisible();
    expect(jobs).toHaveLength(0);

    await fireEvent.click(button('Run the search'));
    await waitFor(() => expect(jobs).toHaveLength(1));
    expect(await screen.findByTestId('run-progress')).toBeVisible();
    // a search of any length above a second says so, and how it ended
    expect(live()).toHaveTextContent('Search started.');
    jobs[0]?.finish(resultOf());
    await waitFor(() => expect(live()).toHaveTextContent('Search finished.'));
    expect(screen.queryByRole('button', { name: 'Run the search' })).toBeNull();
  });

  it('the time left comes from the rate seen in the step, and is blank until the step has moved', async () => {
    let now = 0;
    const { jobs } = await opened({ view: LONG_CASE(), bench: MEDIUM, clock: () => now });
    await fireEvent.click(button('Run the search'));
    await waitFor(() => expect(jobs).toHaveLength(1));
    const progress = await screen.findByTestId('run-progress');
    jobs[0]?.on.progress?.({ phase: 'pillars', done: 0, total: 100 });
    expect(await within(progress).findByText('Working out the time left…')).toBeVisible();
    now = 1000;
    jobs[0]?.on.progress?.({ phase: 'pillars', done: 50, total: 100 });
    expect(await within(progress).findByText('About 1 second left in this step.')).toBeVisible();
    now = 2000;
    jobs[0]?.on.progress?.({ phase: 'pillars', done: 51, total: 100 });
    expect(await within(progress).findByText('About 2 seconds left in this step.')).toBeVisible();
  });

  it('after a change the earlier result stays with the warning back, and a cancelled new search keeps it', async () => {
    const { jobs, run, cases } = await opened({ view: LONG_CASE(), bench: MEDIUM });
    await fireEvent.click(button('Run the search'));
    await waitFor(() => expect(jobs).toHaveLength(1));
    jobs[0]?.finish(resultOf());
    await waitFor(() => expect(run.status).toBe('done'));

    // a slightly different range: still a long search, so the level stays `run`
    cases.patchSettings({ range: { ...LONG, from: '1970-01-02' } });
    await cases.flush();
    await run.refresh();
    expect(run.resultCurrent).toBe(false);
    expect(
      await screen.findByText(/result shown is from earlier answers or settings/),
    ).toBeVisible();
    expect(screen.getByRole('note', { name: 'Before this search starts' })).toBeVisible();

    await fireEvent.click(button('Run the search'));
    await waitFor(() => expect(jobs).toHaveLength(2));
    await fireEvent.click(await screen.findByRole('button', { name: 'Cancel the search' }));
    await waitFor(() => expect(run.status).toBe('ready'));
    expect(run.result).not.toBeNull();
    expect(
      await screen.findByText(/result shown is from earlier answers or settings/),
    ).toBeVisible();
  });
});

describe('the strong confirmation', () => {
  it('repeats the estimate by the button, offers narrowing and the server, and runs only on the repeat', async () => {
    const { jobs, run, client } = await opened({ view: LONG_CASE(), bench: SLOW });
    expect(run.level).toBe('confirm');
    const warn = screen.getByRole('note', { name: 'This search is large' });
    // the estimate is shown twice: on its own and again by the button
    expect(screen.getAllByText(/Estimated time in this browser/)).toHaveLength(2);
    expect(within(warn).getByRole('link', { name: /Shorten the date range/ })).toHaveAttribute(
      'href',
      `/rectify/${ID}/setup`,
    );
    expect(within(warn).getByRole('link', { name: /bounds the dates/ })).toHaveAttribute(
      'href',
      `/rectify/${ID}/questions`,
    );
    const go = within(warn).getByRole('button', { name: 'Run it anyway' });
    expect(go).toHaveAccessibleDescription(/Estimated time in this browser/);
    expect(jobs).toHaveLength(0);

    // the server option asks the server for its own estimate and says so
    await fireEvent.click(
      within(warn).getByRole('button', { name: 'Run it on the server instead' }),
    );
    await waitFor(() => expect(client.estimate).toHaveBeenCalled());
    expect(await screen.findByText('It runs on the server.')).toBeVisible();
    expect(screen.queryByText(/may run warm/)).toBeNull();
  });

  it('Run it anyway starts the search with the confirmation', async () => {
    const { jobs } = await opened({ view: LONG_CASE(), bench: SLOW });
    await fireEvent.click(button('Run it anyway'));
    await waitFor(() => expect(jobs).toHaveLength(1));
  });

  it('the server is not offered when it is switched off', async () => {
    await opened({
      view: LONG_CASE(),
      bench: SLOW,
      client: {
        capabilities: vi.fn(async () => caps({ available: false, operator_enabled: false })),
      },
    });
    expect(screen.queryByRole('button', { name: 'Run it on the server instead' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Run it anyway' })).toBeVisible();
  });

  it('a range over 60 years is the strong one whatever the time', async () => {
    const view = caseView({
      settings: { range: { from: '1900-01-01', to: '1990-12-31', entered_as: 'solar' } },
    });
    await opened({ view });
    expect(screen.getByRole('note', { name: 'This search is large' })).toBeVisible();
    // the estimate and its notes are shown twice, as the strong confirmation repeats them
    expect(screen.getAllByText(/longer than 60 years/)).toHaveLength(2);
  });
});

describe('a search that ended without a result', () => {
  it('a lost browser worker says so, keeps the answers, and offers Try again and the server', async () => {
    const { jobs, run } = await opened();
    await screen.findByTestId('run-progress');
    jobs[0]?.fail(new RunnerError('WORKER_LOST'));
    await waitFor(() => expect(run.status).toBe('failed'));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('The search did not finish')).toBeVisible();
    expect(within(alert).getByText(/stopped answering for too long/)).toBeVisible();
    expect(
      within(alert).getByText('The answers are saved and can still be changed.'),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
    await fireEvent.click(within(alert).getByRole('button', { name: 'Run on the server' }));
    await waitFor(() => expect(run.preferred).toBe('server'));
  });

  it('a search the server refused as too large offers the browser', async () => {
    const view = caseView({ settings: { runner_order: ['server', 'browser-worker'] } });
    const { run } = await opened({
      view,
      client: {
        estimate: vi.fn(async () => estimateOf('auto', 'server')),
        derive: vi.fn(async () => {
          throw new AppError('COMPUTE_TOO_LARGE');
        }),
      },
    });
    await waitFor(() => expect(run.status).toBe('failed'));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/refused the search as too large/)).toBeVisible();
    await fireEvent.click(within(alert).getByRole('button', { name: 'Run in this browser' }));
    await waitFor(() => expect(run.preferred).toBe('browser-worker'));
  });

  it('words the server’s daily limit from the finding, not from the message', async () => {
    const view = caseView({ settings: { runner_order: ['server', 'browser-worker'] } });
    const { run } = await opened({
      view,
      client: {
        estimate: vi.fn(async () => estimateOf('auto', 'server')),
        derive: vi.fn(async () => {
          throw new AppError('COMPUTE_BUSY', {
            errors: [{ code: 'JOBS_PER_DAY', detail: 'x' }],
          });
        }),
      },
    });
    await waitFor(() => expect(run.status).toBe('failed'));
    expect(
      await screen.findByText('The daily number of server searches is used up.'),
    ).toBeVisible();
  });
});

describe('what cannot run here', () => {
  const swiss = QuestionPack.parse({
    ...PACK,
    techniques: PACK.techniques.map((x) => ({
      ...x,
      name: { en: 'Swiss transits', 'zh-CN': '瑞士行运' },
    })),
  });
  const view = () =>
    caseView({ settings: { soft: { enabled: true, techniques: ['swiss_only'] } } });
  const off = (over: Parameters<typeof caps>[0]) => ({
    pack: vi.fn(async () => ({ pack: swiss })),
    capabilities: vi.fn(async () => caps(over)),
  });

  it('lists a technique with the chooser’s plain reason and the part it needs', async () => {
    await opened({ view: view(), client: off({ available: false, operator_enabled: false }) });
    const list = await screen.findByTestId('unavailable-list');
    expect(within(list).getByText('Cannot run here')).toBeVisible();
    expect(
      within(list).getByText(
        'Technique “Swiss transits”: The operator of this server has turned server compute off, and no other runner here provides it. It needs the Swiss Ephemeris, which only the server has.',
      ),
    ).toBeVisible();
  });

  it('the person’s own switch reads differently, and zh-CN is complete', async () => {
    await opened({ view: view(), client: off({ available: false, person_enabled: false }) });
    expect(await screen.findByText(/switched off in Settings/)).toBeVisible();
    i18n.locale = 'zh-CN';
    expect(
      await screen.findByText(
        '技术“瑞士行运”：“设置”中已关闭服务器计算，而此处没有其他运行环境提供它。它需要瑞士星历表（只有服务器具备）。',
      ),
    ).toBeVisible();
  });

  it('lists nothing when everything can run', async () => {
    await opened({ view: view(), client: off({}) });
    expect(screen.queryByTestId('unavailable-list')).toBeNull();
  });
});

describe('notes that belong to the case', () => {
  it('a case with no date range offers the whole span as one explicit choice, and sets the range through the case store', async () => {
    const { cases, jobs } = await opened({ view: caseView({ settings: { range: null } }) });
    // nothing to search: the empty search finishes at once
    jobs[0]?.finish(resultOf());
    const offer = await screen.findByRole('button', {
      name: 'Search the whole span (1900-01-01 to 2030-12-31)',
    });
    expect(screen.getByText(/estimate is shown before anything runs/)).toBeVisible();
    expect(screen.getByText(/no date range to search yet/)).toBeVisible();
    await fireEvent.click(offer);
    expect(cases.settings?.range).toEqual({
      from: '1900-01-01',
      to: '2030-12-31',
      entered_as: 'solar',
    });
  });

  it('says when the civil-time data of this browser differs from the recorded data', async () => {
    const { jobs } = await opened({ differs: true });
    jobs[0]?.finish(resultOf());
    expect(await screen.findByText(/civil-time data in this browser differs/)).toBeVisible();
  });

  it('says when the server cannot be reached, and Try again asks again', async () => {
    const { client } = await opened({
      client: {
        capabilities: vi.fn(async () => {
          throw new Error('offline');
        }),
      },
    });
    expect(await screen.findByText(/server could not be reached/)).toBeVisible();
    await fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0] as HTMLElement);
    await waitFor(() => expect(client.capabilities).toHaveBeenCalledTimes(2));
  });

  it('a saved result from an older engine says so until a new search has finished', async () => {
    const { jobs, run } = await opened({ view: caseView({ stale: ['engine'] }) });
    expect(screen.getByText(/older version of the engine/)).toBeVisible();
    jobs[0]?.finish(resultOf());
    await waitFor(() => expect(run.status).toBe('done'));
    expect(screen.queryByText(/older version of the engine/)).toBeNull();
  });
});

describe('nothing can run', () => {
  it('without the question pack it says so and offers Try again', async () => {
    await opened({ client: { pack: vi.fn(async () => ({ pack: null })) } });
    expect(await screen.findByText(/question pack could not be loaded/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
    expect(screen.queryByText(/Estimated time/)).toBeNull();
  });

  it('a range outside 1900-2030 names the span and links to Set-up', async () => {
    const view = caseView({
      settings: { range: { from: '1850-01-01', to: '1851-01-01', entered_as: 'solar' } },
    });
    await opened({ view });
    expect(await screen.findByText(/reaches outside 1900-01-01 to 2030-12-31/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open Set-up' })).toHaveAttribute(
      'href',
      `/rectify/${ID}/setup`,
    );
  });
});

describe('accessibility', () => {
  it('axe finds nothing in the main states, in English and Simplified Chinese', async () => {
    for (const locale of ['en', 'zh-CN'] as const) {
      i18n.locale = locale;
      // the strong confirmation
      const confirm = await opened({ view: LONG_CASE(), bench: SLOW });
      expect(await axeViolations(confirm.container)).toEqual([]);
      confirm.unmount();
      // running
      const running = await opened({ view: LONG_CASE(), bench: MEDIUM });
      await fireEvent.click(button(locale === 'en' ? 'Run the search' : '运行搜索'));
      await screen.findByTestId('run-progress');
      running.jobs[0]?.on.progress?.({ phase: 'pillars', done: 3, total: 9 });
      expect(await axeViolations(running.container)).toEqual([]);
      // a failure
      running.jobs[0]?.fail(new RunnerError('WORKER_LOST'));
      await screen.findByRole('alert');
      expect(await axeViolations(running.container)).toEqual([]);
      running.unmount();
    }
  });
});
