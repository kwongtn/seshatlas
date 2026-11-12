// The soft stage in the run store (MRE.6 SW): planned, priced and run after a completed hard stage, on the windows it left, at the same
// three levels; a failed or cancelled soft stage leaves the hard result alone. Fake runner and client; the last test uses the real engine.
import {
  type Benchmark,
  type CaseView,
  type DeriveInput,
  derive,
  type TzSet,
} from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RunnerError } from '../runner/browser-runner.js';
import { resolveTz } from '../runner/tz-source.js';
import {
  EVENT,
  type FakeJob,
  fakeClient,
  fakeRunner,
  HARD_WINDOWS,
  hardResult,
  MANUAL,
  MARRIAGE,
  PACK_SOFT,
  soft,
  softResultFor,
} from './run.fakes.js';
import { BENCH, caps, caseView, ID, PILLAR } from './run.fixtures.js';
import { type CaseSource, type RunnerLike, RunStore } from './run.svelte.js';

class FakeCases implements CaseSource {
  readonly id = ID;
  case: CaseView | null;
  unsaved = false;
  flush = vi.fn(async () => true);
  patchSettings = vi.fn<CaseSource['patchSettings']>();
  constructor(c: CaseView | null) {
    this.case = c;
  }
}

/** Soft counting costs `soft_unit_us` per unit: a big one makes any soft stage cost minutes. */
const DEAR: Benchmark = { ...BENCH, costs: { ...BENCH.costs, soft_unit_us: 1_000_000 } };

const SOFT_ON = (techniques: string[]) =>
  caseView({ answers: { ...PILLAR, ...EVENT }, settings: { soft: soft(techniques) } });

function open(
  view: CaseView,
  a: { bench?: Benchmark; client?: Parameters<typeof fakeClient>[0]; runner?: RunnerLike } = {},
) {
  const cases = new FakeCases(view);
  const client = fakeClient(a.client);
  const r = fakeRunner(a.bench);
  const s = new RunStore({
    cases,
    client,
    runner: a.runner ?? r.runner,
    resolveTz: vi.fn(async () => ({ tz: MANUAL, differs: false })),
    browser: true,
    debounceMs: 400,
    pollMs: 10,
    nowIso: () => '2026-11-12T12:00:00.000Z',
  });
  return { s, cases, client, ...r };
}

const settle = () => vi.advanceTimersByTimeAsync(0);
async function ranHard(s: RunStore, jobs: FakeJob[]) {
  s.schedule();
  await vi.advanceTimersByTimeAsync(400);
  await settle();
  jobs[0]?.finish(hardResult());
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('when the soft stage runs', () => {
  it('soft off: it never runs and nothing is priced for it', async () => {
    const { s, jobs, client } = open(
      caseView({
        answers: { ...PILLAR, ...EVENT },
        settings: { soft: soft(['astro_tech'], false) },
      }),
    );
    await ranHard(s, jobs);
    await settle();
    expect(s.status).toBe('done');
    expect(jobs).toHaveLength(1);
    expect(s.softStatus).toBe('off');
    expect(s.softResult).toBeNull();
    expect(client.estimate).not.toHaveBeenCalledWith(ID, expect.anything());
  });

  it('soft on with no technique ticked is off as well', async () => {
    const { s, jobs } = open(SOFT_ON([]));
    await ranHard(s, jobs);
    expect(jobs).toHaveLength(1);
    expect(s.softStatus).toBe('off');
  });

  it('after the hard stage is done, not before: the soft input scores exactly the hard windows', async () => {
    const { s, jobs } = open(SOFT_ON(['astro_tech', 'bazi_tech']));
    s.schedule();
    await vi.advanceTimersByTimeAsync(400);
    await settle();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.input.stage).toBe('hard');
    expect(s.softStatus).toBe('waiting');

    const hard = hardResult();
    jobs[0]?.finish(hard);
    await settle();
    expect(s.status).toBe('done');
    // Priced at the auto level (a few events over two windows), so it starts by itself.
    expect(jobs).toHaveLength(2);
    const input = jobs[1]?.input as DeriveInput;
    expect(input.stage).toBe('soft');
    expect(input.windows?.map((w) => w.id)).toEqual(HARD_WINDOWS.map((w) => w.id));
    expect(input.technique_ids).toEqual(['astro_tech', 'bazi_tech']);
    expect(s.softStatus).toBe('running');
    // The hard status stays the hard stage's: the soft count does not make the hard result "running" again.
    expect(s.status).toBe('done');

    jobs[1]?.finish(softResultFor(input));
    await settle();
    expect(s.softStatus).toBe('done');
    expect(s.softCurrent).toBe(true);
    expect(s.result?.stage).toBe('hard');
    expect(s.result?.windows).toEqual(HARD_WINDOWS);
    expect(s.softResult?.stage).toBe('soft');
    expect(s.softResult?.windows.map((w) => w.support?.held)).toEqual([3, 0]);
    expect(s.softResult?.windows.map(({ support: _, ...w }) => w)).toEqual(HARD_WINDOWS);
  });

  it('turning soft on does not run the hard stage again, and turning it off drops the counts', async () => {
    const { s, jobs, cases } = open(caseView({ answers: { ...PILLAR, ...EVENT } }));
    await ranHard(s, jobs);
    const hard = s.result;
    expect(jobs).toHaveLength(1);

    cases.case = SOFT_ON(['astro_tech']);
    s.schedule();
    await vi.advanceTimersByTimeAsync(400);
    await settle();
    expect(jobs).toHaveLength(2);
    expect(jobs[1]?.input.stage).toBe('soft');
    jobs[1]?.finish(softResultFor(jobs[1].input));
    await settle();
    expect(s.softResult).not.toBeNull();
    expect(s.result).toBe(hard);

    cases.case = caseView({ answers: { ...PILLAR, ...EVENT } });
    s.schedule();
    await vi.advanceTimersByTimeAsync(400);
    await settle();
    expect(jobs).toHaveLength(2);
    expect(s.softResult).toBeNull();
    expect(s.softStatus).toBe('off');
    expect(s.result).toBe(hard);
  });

  it('a hard result with no window leaves nothing to score', async () => {
    const { s, jobs } = open(SOFT_ON(['astro_tech']));
    s.schedule();
    await vi.advanceTimersByTimeAsync(400);
    await settle();
    jobs[0]?.finish(hardResult({ windows: [], windows_total: 0 }));
    await settle();
    expect(jobs).toHaveLength(1);
    expect(s.softStatus).toBe('waiting');
  });
});

describe('the three levels', () => {
  it('a dear count waits for the press, and Run starts it', async () => {
    const { s, jobs } = open(SOFT_ON(['astro_tech']), { bench: DEAR });
    await ranHard(s, jobs);
    expect(s.softLevel).not.toBe('auto');
    expect(s.softStatus).toBe('ready');
    await vi.advanceTimersByTimeAsync(5000);
    expect(jobs).toHaveLength(1);
    const ran = s.runSoft(s.softLevel === 'confirm' ? { confirmed: true } : {});
    await settle();
    expect(jobs).toHaveLength(2);
    jobs[1]?.finish(softResultFor(jobs[1].input));
    expect(await ran).toBe(true);
    expect(s.softStatus).toBe('done');
  });

  it('the strong confirmation needs the repeat: runSoft() without it refuses', async () => {
    // Four hundred and some events make the count several minutes even at a modest cost.
    const events = Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => [`marriage#${i + 1}`, MARRIAGE]),
    );
    const bench: Benchmark = { ...BENCH, costs: { ...BENCH.costs, soft_unit_us: 5_000_000 } };
    const { s, jobs } = open(
      caseView({ answers: { ...PILLAR, ...events }, settings: { soft: soft(['bazi_tech']) } }),
      { bench },
    );
    await ranHard(s, jobs);
    expect(s.softLevel).toBe('confirm');
    expect(await s.runSoft()).toBe(false);
    expect(jobs).toHaveLength(1);
    const ran = s.runSoft({ confirmed: true });
    await settle();
    expect(jobs).toHaveLength(2);
    jobs[1]?.finish(softResultFor(jobs[1].input));
    expect(await ran).toBe(true);
  });
});

describe('cancel and failure leave the hard result alone', () => {
  it('cancel keeps the hard result, waits for a press and runs again on it', async () => {
    const { s, jobs } = open(SOFT_ON(['astro_tech']));
    await ranHard(s, jobs);
    const hard = s.result;
    expect(s.softStatus).toBe('running');
    s.cancel();
    await settle();
    expect(jobs[1]?.cancel).toHaveBeenCalled();
    expect(s.softStatus).toBe('ready');
    expect(s.softCancelled).toBe(true);
    expect(s.softFailure).toBeNull();
    expect(s.result).toBe(hard);
    expect(s.status).toBe('done');
    await vi.advanceTimersByTimeAsync(5000);
    expect(jobs).toHaveLength(2); // not started again by itself

    const again = s.runSoft();
    await settle();
    expect(jobs).toHaveLength(3);
    jobs[2]?.finish(softResultFor(jobs[2].input));
    expect(await again).toBe(true);
    expect(s.softCancelled).toBe(false);
    expect(s.result).toBe(hard);
  });

  it('a failed soft run is told in words, keeps the hard result, and Try again works', async () => {
    const { s, jobs } = open(SOFT_ON(['astro_tech']));
    await ranHard(s, jobs);
    const hard = s.result;
    jobs[1]?.fail(new RunnerError('WORKER_LOST'));
    await settle();
    expect(s.softStatus).toBe('failed');
    expect(s.softFailure).toEqual({ code: 'WORKER_LOST', runner: 'browser-worker' });
    expect(s.failure).toBeNull(); // the hard stage did not fail
    expect(s.status).toBe('done');
    expect(s.result).toBe(hard);
    expect(s.softResult).toBeNull();

    const again = s.runSoft();
    await settle();
    expect(jobs).toHaveLength(3);
    jobs[2]?.finish(softResultFor(jobs[2].input));
    expect(await again).toBe(true);
    expect(s.softFailure).toBeNull();
    expect(s.softStatus).toBe('done');
  });

  it('an edit that leaves the soft input alone (the title) does not restart a count that is running', async () => {
    const { s, jobs, cases } = open(SOFT_ON(['astro_tech']));
    await ranHard(s, jobs);
    expect(jobs).toHaveLength(2);
    cases.case = { ...(cases.case as CaseView), title: 'Renamed' };
    s.schedule();
    await vi.advanceTimersByTimeAsync(400);
    await settle();
    expect(jobs).toHaveLength(2);
    expect(jobs[1]?.cancel).not.toHaveBeenCalled();
    jobs[1]?.finish(softResultFor(jobs[1].input));
    await settle();
    expect(s.softStatus).toBe('done');
  });

  it('new answers stop a soft run that is still going and score the new windows', async () => {
    const { s, jobs, cases } = open(SOFT_ON(['astro_tech']));
    await ranHard(s, jobs);
    expect(s.softStatus).toBe('running');
    cases.case = caseView({
      answers: { ...PILLAR, ...EVENT },
      settings: {
        soft: soft(['astro_tech']),
        range: { from: '1990-05-01', to: '1990-05-04', entered_as: 'solar' },
      },
    });
    s.schedule();
    await vi.advanceTimersByTimeAsync(400);
    await settle();
    expect(jobs[1]?.cancel).toHaveBeenCalled();
    expect(jobs[2]?.input.stage).toBe('hard');
    expect(s.softStatus).toBe('waiting');
  });
});

describe('what cannot run is listed, never dropped', () => {
  it('a technique only the server can run, with the server off, is unavailable with its plain reason', async () => {
    const { s, jobs } = open(SOFT_ON(['astro_tech', 'swiss_only']), {
      client: {
        capabilities: vi.fn(async () => caps({ available: false, operator_enabled: false })),
      },
    });
    await ranHard(s, jobs);
    expect(s.unavailable).toEqual([
      {
        what: 'technique',
        id: 'swiss_only',
        requires: 'ephemeris.swiss',
        reason: 'server_disabled_by_operator',
      },
    ]);
    // The other technique still runs: nothing is degraded to stand in for the missing one.
    expect(jobs).toHaveLength(2);
    expect(jobs[1]?.input.technique_ids).toEqual(['astro_tech']);
  });

  it('when no ticked technique can run, nothing runs and the reason stays listed', async () => {
    const { s, jobs } = open(SOFT_ON(['swiss_only']), {
      client: {
        capabilities: vi.fn(async () => caps({ available: false, person_enabled: false })),
      },
    });
    await ranHard(s, jobs);
    expect(jobs).toHaveLength(1);
    expect(s.softStatus).toBe('none');
    expect(s.unavailable.map((u) => [u.id, u.reason])).toEqual([
      ['swiss_only', 'server_disabled_by_person'],
    ]);
  });

  it('switching the soft stage on after a hard run does not claim that no technique can run before it is planned again', async () => {
    const { s, cases, jobs } = open(
      caseView({
        answers: { ...PILLAR, ...EVENT },
        settings: { soft: soft(['astro_tech'], false) },
      }),
    );
    await ranHard(s, jobs);
    expect(s.softStatus).toBe('off');
    // The ranking turns on by itself (MRE B2): the plan held now was made with the stage off and lists nothing to run.
    cases.case = SOFT_ON(['astro_tech']);
    expect(s.softStatus).toBe('waiting');
  });

  it('techniques served by two runners run once on each and the counts add', async () => {
    const client = fakeClient({
      derive: vi.fn(async (_id: string, _tz: TzSet, softPart?: { windows: unknown[] }) => ({
        mode: 'inline' as const,
        result: softResultFor({ windows: softPart?.windows } as DeriveInput, 2, 5),
      })),
    });
    const { s, jobs } = open(SOFT_ON(['astro_tech', 'swiss_only']), { client });
    await ranHard(s, jobs);
    // The server's own estimate is asked over the hard windows.
    expect(client.estimate).toHaveBeenCalledWith(ID, { windows: 2 });
    expect(jobs).toHaveLength(2);
    expect(jobs[1]?.input.technique_ids).toEqual(['astro_tech']);
    jobs[1]?.finish(softResultFor(jobs[1].input, 3, 4));
    await settle();
    expect(client.derive).toHaveBeenCalledWith(ID, MANUAL, {
      windows: HARD_WINDOWS,
      technique_ids: ['swiss_only'],
    });
    expect(s.softStatus).toBe('done');
    const first = s.softResult?.windows[0]?.support;
    expect(first).toMatchObject({ held: 5, tried: 9, holdout_stable: null });
    expect(first?.control.map((c) => [c.shift_min, c.held, c.tried])).toEqual([
      [-20, 2, 9],
      [20, 0, 9],
    ]);
    expect(s.softResult?.charts).toEqual({ made: 4, skipped: 2 });
    expect(s.softResult?.windows_total).toBe(2);
  });
});

describe('soft never prunes (the real engine)', () => {
  // A person born in Kuala Lumpur on 1990-05-15; the hard answer is the year pillar, the soft one a dated event.
  const KL = { id: 'p1', name: 'KL', lat: 3.139, lon: 101.687, tz: 'Asia/Kuala_Lumpur' };
  const RANGE = { from: '1990-05-14', to: '1990-05-16', entered_as: 'solar' as const };
  const rule = (id: string) => ({
    id,
    event: 'marriage' as const,
    significators: [
      'planet:venus',
      'planet:jupiter',
      'angle:asc',
      'angle:mc',
      'aspect:conjunction',
    ],
    label: { en: id },
  });
  const pack = {
    ...PACK_SOFT,
    techniques: PACK_SOFT.techniques.map((t) =>
      t.id === 'astro_tech' ? { ...t, rules: [rule('r1'), rule('r2')] } : t,
    ),
  };
  const view = (enabled: boolean): CaseView =>
    caseView({
      answers: { ...PILLAR, ...EVENT },
      settings: {
        range: RANGE,
        places: [KL],
        gender: 'female',
        soft: soft(['astro_tech'], enabled),
      },
    });

  /** A runner that runs the engine itself, so the windows are real. */
  function engineRunner(): RunnerLike {
    return {
      warm: async () => {},
      benchmark: async () => BENCH,
      dispose: () => {},
      start: (input) => ({ job: 'engine', result: derive(input), cancel: () => {} }),
    };
  }

  async function ranOn(enabled: boolean) {
    const cases = new FakeCases(view(enabled));
    const s = new RunStore({
      cases,
      client: fakeClient({ pack: vi.fn(async () => ({ pack })) }),
      runner: engineRunner(),
      resolveTz: (a) =>
        resolveTz({
          ...a,
          fetchSegments: async () => {
            throw new Error('offline');
          },
        }),
      browser: true,
      debounceMs: 0,
    });
    s.schedule();
    for (let i = 0; i < 40 && (s.status !== 'done' || (enabled && s.softStatus !== 'done')); i++) {
      await vi.advanceTimersByTimeAsync(50);
    }
    return s;
  }

  it('the hard windows and ids are identical with soft on and off; soft only adds counts', async () => {
    const off = await ranOn(false);
    const on = await ranOn(true);
    expect(off.status).toBe('done');
    expect(on.status).toBe('done');
    expect(off.result?.windows.length).toBeGreaterThan(0);
    expect(on.result?.windows).toEqual(off.result?.windows);
    expect(on.result?.windows.map((w) => w.id)).toEqual(off.result?.windows.map((w) => w.id));
    expect(on.result?.measure_after).toEqual(off.result?.measure_after);
    expect(off.softResult).toBeNull();
    expect(on.softStatus).toBe('done');
    expect(on.softResult?.windows.every((w) => w.support !== undefined)).toBe(true);
    expect(on.softResult?.windows.map(({ support: _, ...w }) => w)).toEqual(off.result?.windows);
    expect(on.softResult?.windows.some((w) => (w.support?.tried ?? 0) > 0)).toBe(true);
  });
});
