// MRE Z3: the module worker bundled for a browser (B2's esbuild setup). One case per message; the host starts a fresh worker for each.
import type { DeriveParams } from '../mre-parity/derive/run.js';
import { measureHard } from './measure.js';

self.onmessage = async (e: MessageEvent<DeriveParams>) => {
  try {
    self.postMessage({ ok: true, row: await measureHard(e.data, () => performance.now()) });
  } catch (err) {
    self.postMessage({ ok: false, message: err instanceof Error ? err.message : String(err) });
  }
};
