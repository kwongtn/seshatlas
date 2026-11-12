// MRE Z3: the page script. `window.__z3.run(params)` measures one case in a FRESH module worker (cold, as the browser runner starts one).
import type { DeriveParams } from '../mre-parity/derive/run.js';
import type { HardRow } from './measure.js';

type Out = { ok: true; row: HardRow } | { ok: false; message: string };

(window as unknown as { __z3: unknown }).__z3 = {
  userAgent: () => navigator.userAgent,
  run: (params: DeriveParams): Promise<Out> =>
    new Promise((done) => {
      const w = new Worker('/worker.js', { type: 'module' });
      w.onmessage = (e: MessageEvent<Out>) => {
        w.terminate();
        done(e.data);
      };
      w.onerror = (e) => {
        w.terminate();
        done({ ok: false, message: e.message || 'worker error' });
      };
      w.postMessage(params);
    }),
};
