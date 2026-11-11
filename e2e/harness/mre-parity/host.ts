// MRE.0 B1: the page script. It owns one module Web Worker, as the browser runner (R1) will, and exposes it to the test.
import { handle, type Req, type Res } from './handle.js';
import type { BatteryCase, Kernel } from './kernels.js';

const t0 = performance.now();
const worker = new Worker('/worker.js', { type: 'module' });
let next = 1;
const pending = new Map<number, { ok: (r: Res) => void; fail: (e: Error) => void }>();
let startupMs = -1;
let failure: string | null = null;
const ready = new Promise<void>((ok, fail) => {
  worker.onmessage = (e: MessageEvent<Res | { ready: true }>) => {
    if ('ready' in e.data) {
      startupMs = performance.now() - t0;
      ok();
      return;
    }
    const p = pending.get(e.data.id);
    pending.delete(e.data.id);
    if (e.data.op === 'error') p?.fail(new Error(e.data.message));
    else p?.ok(e.data);
  };
  worker.onerror = (e) => {
    failure = e.message || 'worker error';
    const err = new Error(failure);
    fail(err);
    for (const p of pending.values()) p.fail(err);
  };
});
type Body = Req extends infer R ? (R extends Req ? Omit<R, 'id'> : never) : never;
const ask = async (req: Body): Promise<Res> => {
  await ready;
  const id = next++;
  return new Promise((ok, fail) => {
    pending.set(id, { ok, fail });
    worker.postMessage({ ...req, id });
  });
};

(window as unknown as { __mre: unknown }).__mre = {
  ready: async () => {
    await ready;
    return { startupMs, userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency };
  },
  run: async (kernel: Kernel, cases: BatteryCase[]) => ask({ op: 'run', kernel, cases }),
  bench: async () => ask({ op: 'bench' }),
  /** The same benchmark on the page's main thread: the control for CPU throttling, which may not reach a worker. */
  benchMain: async () => handle({ id: 0, op: 'bench' }),
  failure: () => failure,
};
