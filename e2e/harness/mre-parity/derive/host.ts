// MRE.2b B2: the page script. One module Web Worker, as the browser runner (R1) will own, exposed to the test as `window.__mreDerive`.
import type { DeriveParams } from './run.js';

type Out =
  | { id: number; ok: true; input_hash: string; json: string; ms: number }
  | { id: number; ok: false; message: string };

const worker = new Worker('/worker.js', { type: 'module' });
let next = 1;
const pending = new Map<number, (r: Out) => void>();
let failure: string | null = null;
const ready = new Promise<string>((ok, fail) => {
  worker.onmessage = (e: MessageEvent<Out | { ready: true }>) => {
    if ('ready' in e.data) return ok(navigator.userAgent);
    pending.get(e.data.id)?.(e.data);
    pending.delete(e.data.id);
  };
  worker.onerror = (e) => {
    failure = e.message || 'worker error';
    fail(new Error(failure));
    for (const p of pending.values()) p({ id: 0, ok: false, message: failure });
  };
});

(window as unknown as { __mreDerive: unknown }).__mreDerive = {
  ready: async () => ({ userAgent: await ready }),
  derive: async (params: DeriveParams): Promise<Out> => {
    await ready;
    const id = next++;
    return new Promise((ok) => {
      pending.set(id, ok);
      worker.postMessage({ id, params });
    });
  },
  failure: () => failure,
};
