// MRE.2b R1: the module Web Worker of the browser runner. Vite builds this file as a chunk of its own, so none of the engine is in the
// app's entry chunk; `iztro` stays a lazy import inside core and loads only when a 紫微 step runs.
import { createHandler, type WorkerOut } from './worker-handler.js';

/** A turn of the event loop that is cheap (a message on a private channel), unlike `setTimeout`, which browsers clamp to 4 ms. */
function makeTurn(): () => Promise<void> {
  const { port1, port2 } = new MessageChannel();
  let waiting: (() => void) | null = null;
  port1.onmessage = () => {
    const resolve = waiting;
    waiting = null;
    resolve?.();
  };
  return () =>
    new Promise<void>((resolve) => {
      waiting = resolve;
      port2.postMessage(0);
    });
}

const post = (event: WorkerOut): void => self.postMessage(event);
const handle = createHandler({ post, now: () => performance.now(), turn: makeTurn() });

self.onmessage = (e: MessageEvent<unknown>) => {
  void handle(e.data);
};
post({ type: 'ready' });
