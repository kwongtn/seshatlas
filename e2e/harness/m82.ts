// Shared by the M8.2 specs (ADR-0080): a route table with data behind it, and the three checks that walk it with Beginner
// mode on: the density budget (plan 3.3), every (i) opens with its text, axe with an (i) open.
import { join } from 'node:path';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { expect, openApp } from '../fixtures.js';
import { serious } from './m5.js';
import { animationsDone } from './ui.js';

/** A route by name; `act` brings the screen into the state that shows the (i) (a card in focus, a section open). */
export type Route = [name: string, path: string, act?: (page: Page) => Promise<void>];

/** At most this many (i) per route, counted in the page (visible or not), by viewport width. */
export const BUDGET = { 1280: 8, 390: 6 } as const;

export async function open(page: Page, [, route, act]: Route) {
  await openApp(page, route);
  await page.waitForLoadState('networkidle');
  await act?.(page);
}

/** Opens the collapsed step or disclosure that holds a hidden (i), so that it can be pressed like a person would. */
export async function reveal(button: Locator) {
  const toggle = await button.evaluate((el) => {
    const id = el.closest('[hidden][id]')?.id;
    return id ? `[aria-controls="${id}"]` : null;
  });
  if (toggle) await button.page().locator(toggle).first().click();
}

export const termsOn = (page: Page) =>
  page
    .locator('[data-hint]')
    .evaluateAll((all) => all.map((el) => el.getAttribute('data-hint') as string));

export async function checkBudget(page: Page, routes: Route[], testInfo: TestInfo) {
  const table: string[] = [];
  for (const width of [1280, 390] as const) {
    await page.setViewportSize({ width, height: 900 });
    const over: string[] = [];
    for (const r of routes) {
      const name = r[0];
      await open(page, r);
      const terms = await termsOn(page);
      // M82_SHOTS=<dir>: a picture of every route for a person to look at (nothing is committed).
      if (process.env.M82_SHOTS)
        await page.screenshot({
          path: join(process.env.M82_SHOTS, `${width}-${name.replace(/\W+/g, '-')}.png`),
          fullPage: true,
        });
      table.push(`${width} | ${name} | ${terms.length} | ${terms.join(', ')}`);
      expect(new Set(terms).size, `${name}: a term shows once per screen`).toBe(terms.length);
      if (terms.length > BUDGET[width]) over.push(`${name}: ${terms.length} (${terms.join(', ')})`);
    }
    expect(over, `routes over ${BUDGET[width]} (i) at ${width}px`).toEqual([]);
  }
  await testInfo.attach('placements', { body: table.join('\n'), contentType: 'text/plain' });
  if (process.env.M82_TABLE) console.log(table.join('\n'));
}

export async function checkOpens(page: Page, routes: Route[]) {
  for (const r of routes) {
    const name = r[0];
    await open(page, r);
    for (const term of await termsOn(page)) {
      const button = page.locator(`[data-hint="${term}"]`).first();
      await reveal(button);
      await expect(button, `${name}: ${term} is on the screen`).toBeVisible();
      await button.scrollIntoViewIfNeeded();
      await button.click();
      const pop = page.locator(`#${await button.getAttribute('aria-controls')}`);
      await expect(pop, `${name}: ${term} opens`).toBeVisible();
      expect((await pop.textContent())?.length ?? 0, `${name}: ${term} has text`).toBeGreaterThan(
        40,
      );
      await page.keyboard.press('Escape');
      await expect(pop, `${name}: ${term} closes`).toBeHidden();
    }
  }
}

/** Axe with the first (i) of each named route open (a half-faded popover has half its contrast, so wait for the fade). */
export async function checkAxe(page: Page, routes: Route[], names: string[]) {
  for (const r of routes.filter(([n]) => names.includes(n))) {
    await open(page, r);
    const button = page.locator('[data-hint]').first();
    await reveal(button);
    await button.click();
    await expect(page.locator('[popover]:popover-open[data-placed]')).toHaveCount(1);
    await animationsDone(page);
    expect.soft(await serious(page), `${r[0]} with an (i) open`).toEqual([]);
  }
}
