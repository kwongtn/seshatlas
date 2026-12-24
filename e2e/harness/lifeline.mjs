// Test-only preload (--import, harness/server.ts): the server stops when its stdin closes, which happens when the process that started it
// ends in any way. `stop()` alone is not enough: a test that times out while its server starts, or a killed worker, never calls it.
import { isMainThread } from 'node:worker_threads';

// A worker thread's stdin is empty and ends at once: it must not stop the server.
if (isMainThread) process.stdin.on('close', () => process.kill(process.pid, 'SIGTERM')).resume();
