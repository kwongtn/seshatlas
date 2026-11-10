// M8.5 L8b helpers shared by `m85-a11y.spec.ts` and `m85-motion.spec.ts`: the modes of the sweep (locale, theme, width, forced colours, 200% text),
// the four routes of the section and how each is made ready. Everything here reads the DOM by role, test id or class; nothing reads the wall clock (see m85-clock.ts).
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp } from '../fixtures.js';
import { axeScan, overflowOffenders, zoomProblems } from './m86.js';
import { animationsDone } from './ui.js';

/** The fixed instant of the manual Western scenes: 2026-03-01 04:00 UTC. */
export const AT = Date.UTC(2026, 2, 1, 4, 0);

export type Locale = 'en' | 'zh-CN' | 'zh-TW';
export interface Mode {
  name: string;
  locale: Locale;
  theme: 'light' | 'dark';
  width: number;
  height: number;
  /** `forced-colors: active`. */
  forced?: boolean;
  /** The root font size doubled after the page is open (200% text, as ADR-0087 did it). */
  zoom?: boolean;
}

const desktop = { width: 1280, height: 900 };
const phone = { width: 390, height: 844 };
export const MODES: readonly Mode[] = [
  { name: 'en light 1280', locale: 'en', theme: 'light', ...desktop },
  { name: 'en dark 1280', locale: 'en', theme: 'dark', ...desktop },
  { name: 'zh-CN light 1280', locale: 'zh-CN', theme: 'light', ...desktop },
  { name: 'zh-TW dark 1280', locale: 'zh-TW', theme: 'dark', ...desktop },
  {
    name: 'en light 640 (a 200% page zoom of 1280)',
    locale: 'en',
    theme: 'light',
    width: 640,
    height: 450,
  },
  { name: 'en light 320', locale: 'en', theme: 'light', width: 320, height: 640 },
  { name: 'zh-CN dark 390', locale: 'zh-CN', theme: 'dark', ...phone },
  { name: 'zh-TW light 390', locale: 'zh-TW', theme: 'light', ...phone },
  { name: 'en forced colours light 390', locale: 'en', theme: 'light', forced: true, ...phone },
  {
    name: 'zh-CN forced colours dark 1280',
    locale: 'zh-CN',
    theme: 'dark',
    forced: true,
    ...desktop,
  },
  { name: 'en 200% text 390', locale: 'en', theme: 'light', zoom: true, ...phone },
  { name: 'zh-CN 200% text 1280', locale: 'zh-CN', theme: 'dark', zoom: true, ...desktop },
];

/** The language, the colour scheme, forced colours and the window of a mode (the 200% text comes after the page is open: `zoomIn`). */
export async function applyMode(page: Page, diary: Diary, mode: Mode) {
  if (mode.locale !== 'en') await diary.updateSettings({ ui_locale: mode.locale });
  await page.setViewportSize({ width: mode.width, height: mode.height });
  await page.emulateMedia({
    colorScheme: mode.theme,
    ...(mode.forced ? { forcedColors: 'active' as const } : {}),
  });
}

export const zoomIn = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });

export const h1 = (page: Page) => page.getByRole('heading', { level: 1 });

export type LabId = 'index' | 'western' | 'ziwei' | 'bazi';
export const LABS: Record<LabId, { path: string; ready: (page: Page) => Promise<void> }> = {
  index: {
    path: '/learn',
    ready: async (page) => {
      await expect(page.locator('main ul.labs')).toBeVisible();
    },
  },
  western: {
    path: '/learn/western',
    ready: async (page) => {
      await expect(page.getByRole('figure').first()).toBeVisible();
      await expect(page.getByTestId('readout')).toBeAttached();
    },
  },
  ziwei: {
    path: '/learn/ziwei',
    ready: async (page) => {
      await expect(page.getByTestId('palace-table')).toBeVisible();
      await expect(page.getByTestId('arrow-table')).toBeVisible();
    },
  },
  bazi: {
    path: '/learn/bazi',
    ready: async (page) => {
      await expect(page.getByTestId('natal-table')).toBeVisible();
      await expect(page.getByTestId('cycle-table')).toBeVisible();
    },
  },
};

/** Opens a learn route (with a fragment) and waits until the lab has its first answer and the network is quiet. */
export async function openLab(page: Page, lab: LabId, hash = '') {
  const before = page.url();
  await openApp(page, `${LABS[lab].path}${hash}`);
  // A change of the fragment alone is no navigation, and a lab reads its fragment once, when it opens.
  if (before !== page.url() && before.split('#')[0] === page.url().split('#')[0])
    await page.reload();
  await expect(h1(page)).toBeVisible();
  await LABS[lab].ready(page);
  await page.waitForLoadState('networkidle');
}

/** The Western lab's numbers are the server's own (not interpolated) and the readout is not busy. */
export async function westernSettled(page: Page) {
  await expect(page.getByTestId('readout')).toHaveAttribute('aria-busy', 'false');
  // attached, not visible: on a phone the readout is the second tab and may be the hidden one
  await expect(page.locator('[data-testid=readout] [data-source=exact]')).toBeAttached();
}

/** Types a value into the native date or time twin (they are `input[type=date|time]`, whatever the language). */
export async function typeInto(field: Locator, value: string) {
  await field.fill(value);
  await field.press('Enter');
}

/**
 * A state of the page, scanned: axe (WCAG 2.2 AA tags, any impact), no sideways scrolling in a narrow window or at 200% text, and at 200% text
 * nothing clipped or on top of anything. Returns one line per problem, each starting with the label; the caller collects them and expects none.
 */
export async function sweep(page: Page, label: string, opts: { narrow: boolean; zoom: boolean }) {
  await animationsDone(page);
  const found: string[] = [];
  // On a phone the page's own fixed chrome (the tab bar) can half cover a control at the scroll position a click left behind; axe's target-size
  // reads what is on screen. Such a control is left out of THAT scan (ADR-0087, finding 8); the keyboard test of the sweep judges that it scrolls clear.
  for (const line of (await axeScan(page, opts.narrow)).lines) found.push(`${label}: axe ${line}`);
  if (opts.narrow || opts.zoom)
    for (const line of await overflowOffenders(page))
      found.push(`${label}: scrolls sideways ${line}`);
  if (opts.zoom)
    for (const line of (await zoomProblems(page))
      // the figure's marks are role=button groups that overlap where bodies are close; its skip link is a 1 px clip until focused (M7.1b, M8.6)
      .filter((p) => !/^g[.#" ]/.test(p) && !p.startsWith('a.skip'))
      .slice(0, 6))
      found.push(`${label}: 200% text ${line}`);
  return found;
}
