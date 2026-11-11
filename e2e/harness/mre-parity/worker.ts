// MRE.0 B1: the module worker entry that esbuild bundles (this is the file whose size matters).
import { handle, type Req } from './handle.js';

self.onmessage = async (e: MessageEvent<Req>) => {
  self.postMessage(await handle(e.data));
};
self.postMessage({ ready: true });
