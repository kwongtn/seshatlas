// SPAWN SCRIPT (MRE R2a), not a test: `tsx runner.spawn.ts` runs one real job through the runner under the tsx command line, the way
// `tsx src/main.ts` runs the server in e2e, and prints one JSON line. runner.spawn.test.ts starts it. Not part of the build.
import { canonicalJson, derive } from '@seshatlas/core';
import { inputFor, people } from './runner.fixtures.js';
import { startRun } from './runner.js';

const input = inputFor(people(1)[0] as never, { keys: ['pillar_day', 'weekday'] });
const out = await startRun('job-1', input, { maxJobMs: 30_000 }).done;
console.log(
  JSON.stringify({
    ok: out.ok,
    same: out.ok && canonicalJson(out.result) === canonicalJson(await derive(input)),
    windows: out.ok ? out.result.windows.length : 0,
    code: out.ok ? null : out.code,
  }),
);
