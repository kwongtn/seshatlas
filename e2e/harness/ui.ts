// Small UI helpers shared by specs.
import { expect, type Page } from '@playwright/test';

/** Opens a wizard step (a collapsible section) if it is closed; clicking an open one would close it. */
export async function openStep(page: Page, name: RegExp | string) {
  const toggle = page.getByRole('button', { name });
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}

/** After Save: waits for the reading page and returns the new reading's id. */
export async function savedReadingId(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/readings\/[0-9a-f-]{36}$/);
  return page.url().split('/').at(-1) as string;
}

/**
 * The one question at the end of first-run setup (ADR-0078, Beginner mode). Specs that are about something else answer
 * "no", so that the rest of the spec sees the app as it always did.
 */
export async function answerFirstRun(page: Page, beginner = false) {
  await expect(
    page.getByRole('heading', { name: 'Are you new to divination or to this app?' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: beginner ? 'Yes, turn it on' : 'No, keep it off' })
    .click();
}

/** Every CSS transition and animation has run to its end, so that axe measures the colours a person ends up seeing. */
export const animationsDone = (page: Page) =>
  page.evaluate(async () => {
    // A finished animation is not waited for: in WebKit the `finished` promise of a transition on a pseudo-element (the edge shadow of
    // ScrollRegion) never settles, even after the transition has run to its end (found by MRE Z2).
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.playState !== 'finished')
        .map((a) => a.finished.catch(() => undefined)),
    );
  });
