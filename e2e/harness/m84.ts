// M8.4a helpers: the three FIXTURE chart-term guides (a handful of terms each, not real content), their import through the real
// import route, and the chart tabs of a person's page. The guides are chosen as the active guide of their scope, so a built-in
// guide that arrives later for the same scope cannot change what these tests read.
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp } from '../fixtures.js';
import { zipDir } from './data.js';
import { FIXTURES } from './paths.js';

export const CHART_GUIDES = [
  ['chart-terms-western', 'western-astrology'],
  ['chart-terms-ziwei', 'ziwei'],
  ['chart-terms-bazi', 'bazi'],
] as const;

/** Imports the fixture guides, chooses them for their scopes and sets the mode. */
export async function installChartGuides(diary: Diary, beginner = true) {
  for (const [dir] of CHART_GUIDES) {
    const response = await diary.importPack(zipDir(join(FIXTURES, 'packs/valid', dir)));
    expect(response.ok(), `${dir}: ${await response.text()}`).toBe(true);
  }
  await diary.updateSettings({
    beginner_mode: beginner,
    guide_packs: { active: Object.fromEntries(CHART_GUIDES.map(([id, scope]) => [scope, id])) },
  });
}

export const charts = (page: Page) => page.locator('#birth-charts');
export type ChartTab = 'western' | 'ziwei' | 'bazi';
const TAB: Record<ChartTab, RegExp> = {
  western: /Western natal|西方本命盘/,
  ziwei: /紫微/,
  bazi: /八字/,
};

/** Opens a person's page on a chart tab, with the picture drawn (the 紫微 tab shows the table until the picture is chosen). */
export async function openChart(page: Page, id: string, tab: ChartTab) {
  await openApp(page, `/entities/${id}`);
  await charts(page).getByRole('tab', { name: TAB[tab] }).click();
  if (tab === 'ziwei') {
    const picture = charts(page).getByRole('radio', { name: /Picture and table/ });
    if (await picture.count()) await picture.check();
  }
  await expect(charts(page).locator('figure [data-mark]').first()).toBeAttached();
  return charts(page);
}

/** The element a button controls (the legend's panel, an (i)'s popover). */
export const controlled = async (button: Locator) =>
  button.page().locator(`#${await button.getAttribute('aria-controls')}`);

/** Every `/api/guides` request the page makes from now on, as path and query. */
export function guideRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/api/guides')) seen.push(url.pathname + url.search);
  });
  return seen;
}

/** The drawn picture as markup with this instance's id prefix taken off, so two page loads can be compared. */
export const pictureMarkup = (figure: Locator) =>
  figure.locator('svg.scene').evaluate((el) => {
    const uid = (el.querySelector('title')?.id ?? '').replace(/-title$/, '');
    return uid ? el.outerHTML.split(`${uid}-`).join('') : el.outerHTML;
  });
