// MRE.2b B2: the module worker entry that esbuild bundles: `derive` and `buildDeriveInput` as the browser runner (R1) will run them.
import { type DeriveParams, runDerive } from './run.js';

type Req = { id: number; params: DeriveParams };

self.onmessage = async (e: MessageEvent<Req>) => {
  const { id, params } = e.data;
  const t0 = performance.now();
  try {
    self.postMessage({ id, ok: true, ...(await runDerive(params)), ms: performance.now() - t0 });
  } catch (err) {
    self.postMessage({ id, ok: false, message: err instanceof Error ? err.message : String(err) });
  }
};
self.postMessage({ ready: true });
