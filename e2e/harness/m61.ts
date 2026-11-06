// M6.1 helpers: the published chart the Western specs check against, the ephemeris status, the chart section locators and
// the screenshot folder of the M6.1 walk. Expected values come from the verified core fixtures, not from the app's output:
// `apps/server/src/ephemeris/swiss.test.ts` ("published charts", astrotheme.com, Placidus, rating AA).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp } from '../fixtures.js';

/** Ayrton Senna, 21 Mar 1960 02:35 -03:00, São Paulo: published Asc 11°15' Aquarius, MC 8°14' Scorpio, Sun 0°37' Aries in house 2. */
export const SENNA = {
  calendar: 'solar',
  datetime: '1960-03-21T02:35:00-03:00',
  tz: 'America/Sao_Paulo',
  time_known: 'exact',
  location: { name: 'São Paulo', lat: -23.55, lon: -46.6333 },
} as const;

/** What a Placidus chart of `SENNA` must show (a minute of arc of slack: the place's coordinates are the usual ones). */
export const SENNA_PLACIDUS = {
  asc: { sign: 'Aquarius', degree: 11.25 },
  mc: { sign: 'Scorpio', degree: 8.23 },
  dsc: { sign: 'Leo' },
  ic: { sign: 'Taurus' },
  sun: { sign: 'Aries', degree: 0.62, house: '2' },
} as const;

/** The part of `GET /api/ephemeris` the specs read. */
export interface EphemerisStatus {
  backend: 'swiss' | 'astronomy-engine';
  houses_available: boolean;
  asteroids_available: boolean;
  reason?: string;
  planet_years: { from: number; to: number }[];
  asteroid_years: { from: number; to: number }[];
  data_files: { name: string; source: string; status: string; reason: string | null }[];
}

export const ephemeris = (diary: Diary) => diary.get<EphemerisStatus>('/api/ephemeris');

/** `serverEnv` that makes the Swiss Ephemeris fail to load (the server then runs on astronomy-engine, with a typed reason). */
export const NO_SWISS = {
  NODE_OPTIONS: `--import ${new URL('./no-sweph.mjs', import.meta.url).href}`,
};

export const HOUSES_SKIP =
  'this server runs without houses (astronomy-engine): no Asc, MC or cusps to check';

/** The entity page's chart section and its Western tab. */
export const birthCharts = (page: Page) => page.getByRole('region', { name: 'Birth charts' });

export async function westernTab(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  const charts = birthCharts(page);
  await charts.getByRole('tab', { name: /Western natal/ }).click();
  await expect(charts.getByRole('table', { name: 'Natal planets' })).toBeVisible();
  await expect(charts.locator('.sk')).toHaveCount(0);
  return charts;
}

/** The cells of a table's body rows as text: [row header, ...cells]. */
export const rows = (table: Locator): Promise<string[][]> =>
  table
    .locator('tbody tr')
    .evaluateAll((trs) =>
      trs.map((tr) =>
        [...tr.children].map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim()),
      ),
    );

/** The cells of one row as text: [row header, ...cells]. */
export const cells = (row: Locator): Promise<string[]> =>
  row.evaluate((tr) =>
    [...tr.children].map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim()),
  );

/** The row of a body (or house number) by its row header. */
export const rowOf = (table: Locator, name: string) =>
  table
    .locator('tbody tr')
    .filter({ has: table.page().getByRole('rowheader', { name, exact: true }) });

export const deg = (text: string | undefined) => Number.parseFloat((text ?? '').replace('°', ''));

/** `M61_SHOTS=<dir>`: where the screenshot walk writes (nothing is committed); null when not asked for. */
export function shotsDir(...parts: string[]): string | null {
  const root = process.env.M61_SHOTS;
  if (!root) return null;
  const dir = join(root, ...parts);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** The second confirm before a powerful permission is given (ADR-0053), by the app it names (en, zh-CN, zh-TW titles). */
export const secondConfirm = (page: Page, app: string) =>
  page.getByRole('dialog', {
    name: new RegExp(
      `^(Give .*${app}.* powerful access\\?|要给 .*${app}.* 很大的权限吗？|要給 .*${app}.* 很大的權限嗎？)$`,
    ),
  });

/** Waits until a dialog has stopped fading in (axe must not look at a half-transparent one). */
export const still = (el: Locator) =>
  el.evaluate((d) => Promise.all(d.getAnimations({ subtree: true }).map((a) => a.finished)));
