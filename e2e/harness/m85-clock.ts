// M8.5 L8b: the learners' specs do not depend on the wall clock. A live scene opens at "now", and "now" decides what is on screen (the
// 时辰, the day, whether a layer can step forward: Increase 流时 is disabled in the last 时辰 of a day, 23:00 to 24:00 in Kuala Lumpur,
// the suite's zone). So every learn spec starts its page's clock at this one instant, 20:15 in Kuala Lumpur (a 戌 hour, nowhere near an
// edge of a minute-long cadence, a 时辰, a day or a month), and lets it run at the pace of real time from there. A test that steps a
// clock by hand (`page.clock.install`, `pauseAt`, `runFor`) installs its own after this and wins.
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
 * What every learn spec runs before each test: the page's clock starts at FIXED_NOW. A frame-budget test (its title path says
 * "frame budget") measures the page's own `requestAnimationFrame` timestamps, which an emulated clock would replace, so it gets the
 * fixed `Date` only.
 */
export const startClock = (page: Page, info: TestInfo) =>
  /frame budget/i.test(info.titlePath.join(' ')) ? fixedDate(page) : fixedClock(page);
