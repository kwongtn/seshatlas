// TEST FIXTURE (MRE R2a): a worker that speaks the job protocol and misbehaves on purpose, so the runner's budgets and error mapping are
// proved without a slow real derive. The mode is read from the `input` of the `start` message. Not part of the build.
import { parentPort, workerData } from 'node:worker_threads';
import { getEphemerisBackend } from '@seshatlas/core';
import { installSwissBackend } from './swiss-backend.js';

const port = parentPort;
port?.on('message', async (m: { type: string; job: string; input?: { mode?: string } }) => {
  if (m.type !== 'start') return;
  const say = (e: object) => port?.postMessage({ job: m.job, ...e });
  switch (m.input?.mode) {
    case 'hang':
      setInterval(() => {}, 1000);
      break;
    case 'hog': {
      const keep: number[][] = [];
      // No JS callback per element: a hot callback gets a concurrent Maglev compile, and when that background thread allocates at the
      // heap limit V8 aborts the whole process (SIGABRT, seen once in `check`) instead of ending just this worker.
      for (;;) keep.push(new Array<number>(1_000_000).fill(0));
    }
    case 'exit':
      process.exit(3);
      break;
    case 'noisy':
      say({ type: 'progress', progress: { phase: 'prepare', done: 1, total: 2 } });
      say({ type: 'heartbeat', at_ms: 7 });
      say({ type: 'error', code: 'INTERNAL', detail: 'fixture' });
      break;
    case 'swiss': {
      const ok = await installSwissBackend(workerData.ephemerisDirs);
      say({ type: 'error', code: 'INTERNAL', detail: `${ok}:${getEphemerisBackend().id}` });
      break;
    }
  }
});
port?.postMessage({ type: 'ready' });
