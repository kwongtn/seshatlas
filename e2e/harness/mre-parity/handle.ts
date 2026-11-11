// MRE.0 B1: the message handler shared by the worker and (as a control) the page's main thread.
import { type BenchResult, runBench } from './bench.js';
import { type BatteryCase, type Kernel, runCase } from './kernels.js';

export type Req =
  | { id: number; op: 'run'; kernel: Kernel; cases: BatteryCase[] }
  | { id: number; op: 'bench' };
export type Res =
  | { id: number; op: 'run'; results: unknown[]; ms: number }
  | { id: number; op: 'bench'; bench: BenchResult }
  | { id: number; op: 'error'; message: string };

export async function handle(req: Req): Promise<Res> {
  try {
    if (req.op === 'bench')
      return { id: req.id, op: 'bench', bench: await runBench(() => performance.now()) };
    const t0 = performance.now();
    const results: unknown[] = [];
    for (const c of req.cases) results.push(await runCase(req.kernel, c));
    return { id: req.id, op: 'run', results, ms: performance.now() - t0 };
  } catch (e) {
    return {
      id: req.id,
      op: 'error',
      message: e instanceof Error ? `${e.name}: ${e.message}` : 'unknown',
    }; // never leave the page waiting
  }
}
