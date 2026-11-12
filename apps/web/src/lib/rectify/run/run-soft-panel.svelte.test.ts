// The soft stage on screen (MRE.6 SW): the run panel's soft part over the real run and case stores with a fake runner and client, and
// the soft panel fed from the run store. The levels come from the real estimate over the benchmark each test passes.
import { type Benchmark, CaseSettings, type CaseView, QuestionPack } from '@seshatlas/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { i18n, loadArea } from '#lib/i18n/index.svelte.js';
import { type CaseClient, CaseStore } from '#lib/rectify/case/store.svelte.js';
import { axeViolations } from '../../../test/axe.js';
import RunPanelHarness from '../../../test/RunPanelHarness.svelte';
import SoftPanelHarness from '../../../test/SoftPanelHarness.svelte';
import {
  EVENT,
  fakeClient,
  fakeRunner,
  hardResult,
  MANUAL,
  PACK_SOFT,
  soft,
  softResultFor,
} from './run.fakes.js';
import { BENCH, caps, caseView, ID, PILLAR } from './run.fixtures.js';
import { RunStore } from './run.svelte.js';

beforeAll(async () => {
  await Promise.all([loadArea('rectify'), loadArea('rectifyRun'), loadArea('rectifySoft')]);
});
afterEach(() => {
  i18n.locale = 'en';
});

/** A count of any size costs minutes. */
const DEAR: Benchmark = { ...BENCH, costs: { ...BENCH.costs, soft_unit_us: 1_000_000 } };
const view = (techniques: string[]) =>
  caseView({ answers: { ...PILLAR, ...EVENT }, settings: { soft: soft(techniques) } });

async function opened(
  v: CaseView,
  o: { bench?: Benchmark; client?: Parameters<typeof fakeClient>[0] } = {},
) {
  const caseClient = {
    get: vi.fn<CaseClient['get']>(async () => v),
    patch: vi.fn<CaseClient['patch']>(async (_id, body) => ({
      ...v,
      settings: body.settings ? CaseSettings.parse(body.settings) : v.settings,
    })),
    undo: vi.fn<CaseClient['undo']>(async () => v),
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
    resolveTz: async () => ({ tz: MANUAL, differs: false }),
    browser: true,
    debounceMs: 0,
    pollMs: 10,
    nowIso: () => '2026-11-12T12:00:00.000Z',
  });
  const mounted = render(RunPanelHarness, { cases, run });
  await run.refresh();
  await waitFor(() => expect(r.jobs).toHaveLength(1)); // the hard search is short
  r.jobs[0]?.finish(hardResult());
  await waitFor(() => expect(run.status).toBe('done'));
  return { cases, run, client, ...r, ...mounted };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const soft_ = () => document.querySelector<HTMLElement>('[data-soft-status]') as HTMLElement;
const live = () => document.querySelector<HTMLElement>('[data-run-live]') as HTMLElement;

describe('the soft count at the auto level', () => {
  it('runs by itself after the search, with progress and Cancel, then one line that it is up to date', async () => {
    const { jobs, run } = await opened(view(['astro_tech']));
    await waitFor(() => expect(jobs).toHaveLength(2));
    const progress = await screen.findByTestId('run-progress');
    expect(within(progress).getByText('Counting soft rules in this browser')).toBeVisible();
    expect(within(progress).getByRole('button', { name: 'Cancel the search' })).toBeVisible();
    expect(soft_()).toHaveAttribute('data-soft-status', 'running');
    // the hard stage is still done: the soft count does not turn the search back to running
    expect(document.querySelector('[data-run-panel]')).toHaveAttribute('data-status', 'done');
    jobs[1]?.on.progress?.({ phase: 'soft', done: 1, total: 4 });
    expect(await within(progress).findByText('Soft techniques')).toBeVisible();
    jobs[1]?.finish(softResultFor(jobs[1].input));
    await waitFor(() => expect(run.softStatus).toBe('done'));
    expect(
      await screen.findByText(
        'The soft count is up to date (in this browser). It re-orders the windows and none was removed.',
      ),
    ).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
    // a short count stays quiet for a screen reader
    expect(live().textContent).toBe('');
    expect(await axeViolations(document.body)).toEqual([]);
  });

  it('a cancelled count offers its own button and leaves the hard result as it was', async () => {
    const { jobs, run } = await opened(view(['astro_tech']));
    await screen.findByTestId('run-progress');
    const hard = run.result;
    await fireEvent.click(button('Cancel the search'));
    await waitFor(() => expect(run.softStatus).toBe('ready'));
    expect(run.result).toBe(hard);
    expect(await screen.findByText(/runs by itself after each search/)).toBeVisible();
    await fireEvent.click(button('Count the soft rules'));
    await waitFor(() => expect(jobs).toHaveLength(3));
  });

  it('a failed count says so, keeps the windows, and offers Try again', async () => {
    const { jobs, run } = await opened(view(['astro_tech']));
    await screen.findByTestId('run-progress');
    jobs[1]?.fail(new (await import('../runner/browser-runner.js')).RunnerError('WORKER_LOST'));
    await waitFor(() => expect(run.softStatus).toBe('failed'));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('The soft count did not finish')).toBeVisible();
    expect(within(alert).getByText('The windows from the search are unchanged.')).toBeVisible();
    await fireEvent.click(button('Try again'));
    await waitFor(() => expect(jobs).toHaveLength(3));
    expect(await axeViolations(document.body)).toEqual([]);
  });
});

describe('the soft count at the run level', () => {
  it('waits behind its warning and starts only when Count the soft rules is pressed', async () => {
    const { jobs, run } = await opened(view(['astro_tech']), { bench: DEAR });
    await waitFor(() => expect(run.softStatus).toBe('ready'));
    expect(run.softLevel).not.toBe('auto');
    const strong = run.softLevel === 'confirm';
    const warn = screen.getByRole('note', {
      name: strong ? 'This count is large' : 'Before the soft rules are counted',
    });
    expect(within(warn).getByText('It runs in this browser, on this device.')).toBeVisible();
    expect(within(warn).getByText(/Stopping it loses nothing/)).toBeVisible();
    expect(screen.getByText('Soft rules')).toBeVisible();
    expect(jobs).toHaveLength(1);
    expect(await axeViolations(document.body)).toEqual([]);

    await fireEvent.click(button(strong ? 'Count anyway' : 'Count the soft rules'));
    await waitFor(() => expect(jobs).toHaveLength(2));
    expect(await screen.findByTestId('run-progress')).toBeVisible();
    expect(live()).toHaveTextContent('Soft count started.');
    jobs[1]?.finish(softResultFor(jobs[1].input));
    await waitFor(() => expect(live()).toHaveTextContent('Soft count finished.'));
  });
});

describe('what cannot run', () => {
  it('lists a technique that needs the Swiss ephemeris, with the plain reason, when the server is off', async () => {
    await opened(view(['astro_tech', 'swiss_only']), {
      client: {
        capabilities: vi.fn(async () => caps({ available: false, operator_enabled: false })),
      },
    });
    const list = await screen.findByTestId('unavailable-list');
    expect(
      within(list).getByText(
        /Technique “Technique swiss_only”: The operator of this server has turned server compute off, and no other runner here provides it\. It needs the Swiss Ephemeris, which only the server has\./,
      ),
    ).toBeVisible();
  });

  it('says so in words when no ticked technique can run anywhere', async () => {
    const { run } = await opened(view(['swiss_only']), {
      client: {
        capabilities: vi.fn(async () => caps({ available: false, person_enabled: false })),
      },
    });
    expect(run.softStatus).toBe('none');
    expect(
      await screen.findByText(/No ticked technique can run here, so nothing is counted/),
    ).toBeVisible();
  });

  it('zh-CN has the same parts', async () => {
    await loadArea('rectifyRun');
    i18n.locale = 'zh-CN';
    await loadArea('rectify');
    await loadArea('rectifyRun');
    const { run } = await opened(view(['astro_tech']), { bench: DEAR });
    await waitFor(() => expect(run.softStatus).toBe('ready'));
    expect(screen.getByText('软性规则')).toBeVisible();
    expect(await axeViolations(document.body)).toEqual([]);
  });
});

describe('the life events line (MRE.6 B2)', () => {
  const line = () => document.querySelector<HTMLElement>('[data-run-events]')?.textContent?.trim();
  const noServer = {
    capabilities: vi.fn(async () => caps({ available: false, person_enabled: false })),
  };

  it('tells how many events were entered and how many techniques rank the windows with them', async () => {
    await opened(view(['astro_tech', 'bazi_tech']));
    await waitFor(() =>
      expect(line()).toBe('Life events: 1 entered; 2 techniques ranking the windows.'),
    );
  });

  it('counts the techniques that cannot run here, and names the plain reason when none can', async () => {
    await opened(view(['astro_tech', 'swiss_only']), { client: noServer });
    await waitFor(() =>
      expect(line()).toBe(
        'Life events: 1 entered; 1 technique ranking the windows, 1 not able to run here (listed below).',
      ),
    );
    document.body.innerHTML = '';
    await opened(view(['swiss_only']), { client: noServer });
    await waitFor(() =>
      expect(line()).toBe(
        'Life events: 1 entered; no ticked technique can run here, so nothing ranks the windows. Server compute is switched off in Settings, and no other runner here provides it.',
      ),
    );
  });

  it('says events can be added on the Life events tab when none exists', async () => {
    await opened(caseView({ answers: PILLAR, settings: { soft: soft(['astro_tech']) } }));
    await waitFor(() =>
      expect(line()).toBe(
        'Life events: none entered yet. Events can be added on the Life events tab.',
      ),
    );
  });

  it('says the ranking is off when the person switched it off, and that no technique is ticked when none is', async () => {
    await opened(
      caseView({
        answers: { ...PILLAR, ...EVENT },
        settings: { soft: soft(['astro_tech'], false) },
      }),
    );
    await waitFor(() =>
      expect(line()).toBe('Life events: 1 entered; the ranking is switched off (Set-up).'),
    );
    document.body.innerHTML = '';
    await opened(
      caseView({ answers: { ...PILLAR, ...EVENT }, settings: { soft: soft([], true) } }),
    );
    await waitFor(() =>
      expect(line()).toBe(
        'Life events: 1 entered; no technique is ticked (Set-up), so nothing ranks the windows.',
      ),
    );
  });

  it('the run store hands the pack to the case store, which then switches an untouched ranking on', async () => {
    const { cases, run } = await opened(caseView({ answers: { ...PILLAR, ...EVENT } }));
    await waitFor(() => expect(cases.settings?.soft.enabled).toBe(true));
    expect(cases.settings?.soft.techniques).toEqual(['astro_tech', 'bazi_tech', 'swiss_only']);
    await cases.flush();
    await run.refresh(); // the frame does this when a saved copy arrives
    await waitFor(() =>
      expect(line()).toMatch(/^Life events: 1 entered; \d techniques? ranking the windows/),
    );
  });

  it('is in zh-CN, without an axe violation', async () => {
    await loadArea('rectifyRun');
    i18n.locale = 'zh-CN';
    await loadArea('rectify');
    await loadArea('rectifyRun');
    await opened(view(['astro_tech', 'bazi_tech']));
    await waitFor(() => expect(line()).toBe('人生事件：已录入 1 条；2 项技法正在为时间窗排序。'));
    expect(await axeViolations(document.body)).toEqual([]);
  });
});

describe('the soft panel is fed from the run store', () => {
  const pack = QuestionPack.parse(PACK_SOFT);

  it('shows the counts of the soft stage for the hard windows, with the caveat and the pack named', async () => {
    const { jobs, run, cases } = await opened(view(['astro_tech']));
    await waitFor(() => expect(jobs).toHaveLength(2));
    jobs[1]?.finish(softResultFor(jobs[1].input, 3, 4));
    await waitFor(() => expect(run.softStatus).toBe('done'));
    const settings = cases.settings as CaseSettings;
    // The screen gives the HARD result (no counts); the panel takes the counts from the store.
    const hard = run.result as NonNullable<typeof run.result>;
    expect(hard.windows.every((w) => w.support === undefined)).toBe(true);
    const { container } = render(SoftPanelHarness, { run, result: hard, settings, pack });
    expect(within(container).getByText('About soft evidence')).toBeVisible();
    expect(
      within(container).getByText(/Rule of pack “x”\. Techniques not validated\./),
    ).toBeVisible();
    // The window's own count is the Candidates list's; the panel carries the control, made from the same store's counts (0 of 2 copies).
    expect(
      within(container).getByText(
        'Shifted copies of this window: the same rules held at least as often in 0 of 2.',
      ),
    ).toBeVisible();
    expect(within(container).queryByText(/the soft stage has not run/)).toBeNull();
  });

  it('says that nothing is counted yet while the counts are not there', async () => {
    const { run, cases } = await opened(view(['astro_tech']), { bench: DEAR });
    await waitFor(() => expect(run.softStatus).toBe('ready'));
    const hard = run.result as NonNullable<typeof run.result>;
    const { container } = render(SoftPanelHarness, {
      run,
      result: hard,
      settings: cases.settings as CaseSettings,
      pack,
    });
    expect(within(container).getByText(/No count yet: the soft stage has not run/)).toBeVisible();
  });
});
