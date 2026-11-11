// MRE R2a: the server runner (runner.ts + worker.ts). The real worker is checked against the in-process `derive` on golden people; the
// budgets, the error mapping and the Swiss backend are checked on a fixture worker that misbehaves on purpose.
import { canonicalJson, derive, JOB_PHASES, type Progress } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { FIXTURE_WORKER, inputFor, people, softSwissInput } from './runner.fixtures.js';
import { startRun } from './runner.js';

const FACTS = ['pillar_year', 'pillar_month', 'pillar_day', 'weekday', 'zodiac_animal'];
const fixture = (mode: string, extra: Partial<Parameters<typeof startRun>[2]> = {}) =>
  startRun('job-1', { mode } as never, { maxJobMs: 15_000, workerFile: FIXTURE_WORKER, ...extra });

describe('the real worker', () => {
  it.each([0, 1, 2])(
    'gives the same result as the in-process derive (golden person %i)',
    async (i) => {
      const input = inputFor(people(3)[i] as never, { keys: FACTS });
      const seen: Progress[] = [];
      const out = await startRun('job-1', input, {
        maxJobMs: 15_000,
        onProgress: (p) => seen.push(p),
      }).done;
      if (!out.ok) throw new Error(`${out.code} ${out.detail}`);
      expect(canonicalJson(out.result)).toBe(canonicalJson(await derive(input)));
      expect(out.result.windows.length).toBeGreaterThan(0);
      // phases arrive in the contract's order, none twice in a row out of order
      const order = seen.map((p) => JOB_PHASES.indexOf(p.phase));
      expect(order.length).toBeGreaterThan(1);
      expect(order).toEqual([...order].sort((a, b) => a - b));
    },
  );

  it('refuses an input that fails the schema before any work (INPUT_INVALID)', async () => {
    const out = await startRun('job-1', { stage: 'hard' } as never, { maxJobMs: 15_000 }).done;
    expect(out).toEqual({ ok: false, code: 'INPUT_INVALID', detail: 'schema' });
  });

  it('registers the Swiss backend for a job whose technique requires it, and says so in capabilities_used', async () => {
    const dir = bundledEphemerisDir();
    const out = await startRun('job-1', softSwissInput(), {
      maxJobMs: 15_000,
      ephemerisDirs: dir ? [dir] : [],
    }).done;
    if (!out.ok) throw new Error(`${out.code} ${out.detail}`);
    expect(out.result.capabilities_used).toContain('ephemeris.swiss');
  });

  it('cancel terminates a running derive and settles CANCELLED', async () => {
    // 20 years and no answers: the question phase alone takes seconds
    const input = inputFor(people(1)[0] as never, { keys: ['weekday'], padDays: 3650 });
    let run: ReturnType<typeof startRun> | undefined;
    const phase = new Promise<void>((resolve) => {
      run = startRun('job-1', input, {
        maxJobMs: 60_000,
        onProgress: (p) => {
          if (p.phase !== 'prepare') resolve();
        },
      });
    });
    await phase;
    const t0 = performance.now();
    run?.cancel();
    expect(await run?.done).toEqual({ ok: false, code: 'CANCELLED' });
    expect(performance.now() - t0).toBeLessThan(5000);
  }, 60_000);
});

describe('budgets and error mapping (fixture worker)', () => {
  it('the time budget ends the job: TIME_BUDGET', async () => {
    expect(await fixture('hang', { maxJobMs: 400 }).done).toEqual({
      ok: false,
      code: 'TIME_BUDGET',
    });
  });

  it('the memory limit maps to MEMORY', async () => {
    expect(await fixture('hog', { maxOldGenerationSizeMb: 24 }).done).toEqual({
      ok: false,
      code: 'MEMORY',
    });
  });

  it('a worker that goes quiet is lost: WORKER_LOST', async () => {
    expect(await fixture('hang', { silenceMs: 300 }).done).toEqual({
      ok: false,
      code: 'WORKER_LOST',
      detail: 'silence',
    });
  });

  it('a worker that exits is lost: WORKER_LOST', async () => {
    expect(await fixture('exit').done).toEqual({ ok: false, code: 'WORKER_LOST', detail: 'exit' });
  });

  it('forwards progress and heartbeats and maps an error event', async () => {
    const progress: Progress[] = [];
    const beats: number[] = [];
    const out = await fixture('noisy', {
      onProgress: (p) => progress.push(p),
      onHeartbeat: (t) => beats.push(t),
    }).done;
    expect(out).toEqual({ ok: false, code: 'INTERNAL', detail: 'fixture' });
    expect(progress).toEqual([{ phase: 'prepare', done: 1, total: 2 }]);
    expect(beats).toEqual([7]);
  });

  it('cancel on a worker that never answers settles CANCELLED', async () => {
    const run = fixture('hang');
    await new Promise((r) => setTimeout(r, 300));
    run.cancel();
    expect(await run.done).toEqual({ ok: false, code: 'CANCELLED' });
  });

  it('the Swiss Ephemeris loads inside a worker thread', async () => {
    const dir = bundledEphemerisDir();
    const out = await fixture('swiss', { ephemerisDirs: dir ? [dir] : [] }).done;
    expect(out).toEqual({ ok: false, code: 'INTERNAL', detail: 'true:swisseph' });
  });
});
