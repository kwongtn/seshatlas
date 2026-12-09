// Vitest global setup of the `server-pg` project (vitest.pg.config.ts): one migrated template database per run,
// handed to the workers through `provide` (see pg-scratch.ts), dropped with everything else of the run at the end.
import type { TestProject } from 'vitest/node';
import { prefixFromEnv, startRun, stopRun } from './pg-scratch.js';

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const url = process.env.SESHATLAS_TEST_DATABASE_URL;
  if (!url) throw new Error('SESHATLAS_TEST_DATABASE_URL is not set (corepack pnpm pg:up first)');
  const run = await startRun(url, prefixFromEnv());
  project.provide('pgRun', run);
  return () => stopRun(run);
}
