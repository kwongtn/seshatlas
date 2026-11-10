// M8.5 L8b: the learners' specs do not depend on the wall clock. A live scene opens at "now", and "now" decides what is on screen (the
// 时辰, the day, whether a layer can step forward: Increase 流时 is disabled in the last 时辰 of a day, 23:00 to 24:00 in Kuala Lumpur,
// the suite's zone). So every learn spec starts its page's clock at this one instant, 20:15 in Kuala Lumpur (a 戌 hour, nowhere near an
// edge of a minute-long cadence, a 时辰, a day or a month), and lets it run at the pace of real time from there. A test that installs and
// steps a clock by hand (`page.clock.install`, `pauseAt`, `runFor`) is left alone by `startClock`: it names its own instant.
import { readFileSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';

export const FIXED_NOW = new Date('2026-11-10T12:15:00Z');

/** The page's clock reads FIXED_NOW at the start and keeps pace with real time from there. */
export const fixedClock = (page: Page) => page.clock.install({ time: FIXED_NOW });

/**
 * `Date` alone is fixed (timers, `requestAnimationFrame` and `performance.now` stay real): for the frame-budget spec, whose
 * measurement is of the page's own frames and must not run on an emulated clock.
 */
export const fixedDate = (page: Page) => page.clock.setFixedTime(FIXED_NOW);

/**
 * True when the body of the test installs a clock itself (`page.clock.install`, or a helper of the spec that does): read from the spec's
 * source, from the line of the `test(` call to the line of the next `test(` or `test.describe(`.
 */
function installsItsOwnClock(info: TestInfo): boolean {
  const lines = readFileSync(info.file, 'utf8').split('\n');
  const from = info.line - 1;
  let to = from + 1;
  while (to < lines.length && !/^\s*test(\.describe)?\(/.test(lines[to] ?? '')) to++;
  return lines.slice(from, to).some((l) => /clock\.install|frozenAt\(/.test(l));
}

/**
 * What every learn spec runs before each test: the page's clock starts at FIXED_NOW. Three kinds of test are left alone: one that installs and
 * steps a clock by hand (an early install before its own changes how its `pauseAt` plays out: measured, a stepping test failed 3 runs in 8
 * with the early install and none in 8 without), and a frame-budget test, which measures the page's own `requestAnimationFrame` timestamps that
 * an emulated clock would replace: that one gets the fixed `Date` only.
 */
export async function startClock(page: Page, info: TestInfo) {
  if (/frame budget/i.test(info.titlePath.join(' '))) return fixedDate(page);
  if (installsItsOwnClock(info)) return;
  await fixedClock(page);
}
