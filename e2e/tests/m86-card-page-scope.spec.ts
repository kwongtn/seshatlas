// The card page asks for the guide scope of its deck's system (runes), not the canonical key's prefix (rune): the built-in runes guide's
// entry for a rune shows on that rune's card page, the same as in the wizard's card panel (found in the batch 2 review).
import { expect, openApp, test } from '../fixtures.js';

test('a rune card page shows the built-in guide entry about that rune', async ({ page, diary }) => {
  await diary.updateSettings({ beginner_mode: true, help_asked_at: new Date().toISOString() });
  await openApp(page, `/cards/${encodeURIComponent('rune:elder:fehu')}?deck=elder-futhark%401.0.0`);
  const section = page.locator('[data-background]');
  await expect(section).toHaveCount(1);
  await section.locator('summary').first().click();
  await expect(page.locator('[data-background-entry="rune-fehu"]')).toBeVisible();
  await expect(page.locator('[data-background-entry]')).toHaveCount(1); // only this rune's, not the others
});
