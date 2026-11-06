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
