// M5 I Ching conventions (ADR-0161): the person's Settings change how a cast is entered and shown, never what it stores. The
// settings are written through the real route (`diary.updateSettings`); the screens are the real ones.
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { savedReadingId, setPersonal } from '../harness/ui.js';

const line = (page: Page, n: number) =>
  page.getByRole('group', { name: new RegExp(`^Line ${n}\\b`) });

/** The new-reading page with the I Ching entry open. */
async function openEntry(page: Page) {
  await openApp(page);
  await setPersonal(page, 'recent:method', JSON.stringify('iching'));
  await page.goto('/readings/new');
  await expect(page.getByRole('textbox', { name: 'Your cast' })).toBeVisible();
}

test('from the top, the other way round, in Fu Xi order: six typed values from the top are stored as the usual values', async ({
  page,
  diary,
}) => {
  test.setTimeout(60_000);
  await diary.updateSettings({
    iching: {
      hexagram_order: 'fu-xi',
      entry_from: 'top',
      changing_lines: 'reversed',
      hexagram_sequence: ['primary', 'relating', 'nuclear'],
      hexagram_flow: 'column',
      changing_mark: 'traditional',
    },
  });
  await openEntry(page);

  // The first line on the page is the top one, and the hint says so.
  await expect(page.getByRole('group', { name: /^Line \d/ }).first()).toHaveAccessibleName(
    'Line 6 (top)',
  );
  await expect(page.getByText(/^Start with the top line\./)).toBeVisible();
  // 7 and 8 are the lines that change here: the choices are numbered the way the person reads them.
  await expect(line(page, 6).getByRole('radio', { name: '7 Old yang (changing)' })).toBeAttached();

  await page.getByLabel('The question you asked').fill('Another way round');
  await page.locator('label', { hasText: 'Other' }).click();
  const cast = page.getByRole('textbox', { name: 'Your cast' });
  // 7 8 9 8 6 7 from the top: 7 is old yang (9), 8 old yin (6), 9 young yang (7), 6 young yin (8), so from the bottom 9 8 6 7 6 9.
  await cast.fill('789867');
  await cast.press('Enter');
  const preview = page.getByRole('group', { name: 'Your hexagram' });
  await expect(preview).toContainText('Changing lines: 1, 3, 5, 6.'); // 9 and 6 change
  await expect(preview.getByRole('group', { name: 'Primary hexagram' })).toContainText(
    '(Fu Xi order)',
  );

  // A hexagram typed by its Fu Xi number: 8 is 泰.
  await cast.fill('8');
  await cast.press('Enter');
  await expect(preview.getByRole('group', { name: 'Primary hexagram' })).toContainText(
    'Hexagram 8 (Fu Xi order)',
  );
  await expect(preview.getByRole('group', { name: 'Primary hexagram' })).toContainText('泰');

  await cast.fill('789867');
  await cast.press('Enter');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const id = await savedReadingId(page);
  const { reading } = await diary.get<{ reading: { cast: { lines: number[] } } }>(
    `/api/readings/${id}`,
  );
  expect(
    reading.cast.lines,
    'a saved cast always holds the usual values, bottom line first',
  ).toEqual([9, 8, 6, 7, 6, 9]);
});

test('when no line changes there are only yin and yang, and a moving line is refused', async ({
  page,
  diary,
}) => {
  test.setTimeout(60_000);
  await diary.updateSettings({ iching: { changing_lines: 'none' } });
  await openEntry(page);
  await expect(line(page, 1).getByRole('radio')).toHaveCount(2);
  await line(page, 1).getByRole('radio').first().focus();
  await page.keyboard.type('69');
  await expect(page.locator('input[name^="line-"]:checked')).toHaveCount(2);

  const cast = page.getByRole('textbox', { name: 'Your cast' });
  await cast.fill('3 5 2');
  await cast.press('Enter');
  await expect(page.getByText(/Your settings say that no line changes/).first()).toBeVisible();
  await expect(page.locator('input[name^="line-"]:checked')).toHaveCount(2); // nothing was set by it
});

test('the three hexagrams in the order and layout chosen, with a dot at the centre of a changing line', async ({
  page,
  diary,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await diary.updateSettings({
    iching: {
      hexagram_sequence: ['nuclear', 'relating', 'primary'],
      hexagram_flow: 'row',
      changing_mark: 'dot',
    },
  });
  await openEntry(page);
  const cast = page.getByRole('textbox', { name: 'Your cast' });
  await cast.fill('789867');
  await cast.press('Enter');
  const preview = page.getByRole('group', { name: 'Your hexagram' });
  const names = await preview
    .getByRole('group')
    .evaluateAll((els) =>
      els
        .map((el) => document.getElementById(el.getAttribute('aria-labelledby') ?? '')?.textContent)
        .filter(Boolean),
    );
  expect(names).toEqual(['Nuclear hexagram', 'Relating hexagram', 'Primary hexagram']);
  // Side by side: the nuclear and primary summaries share a row.
  const [first, last] = await Promise.all([
    preview.getByRole('group', { name: 'Nuclear hexagram' }).boundingBox(),
    preview.getByRole('group', { name: 'Primary hexagram' }).boundingBox(),
  ]);
  expect(first && last && Math.abs(first.y - last.y) < 8, 'in a row').toBe(true);
  // The changing lines (7 8 9 8 6 7: lines 3 and 5) carry a dot, not the ring or the cross.
  await expect(preview.locator('circle.dot')).not.toHaveCount(0);
  await expect(preview.locator('circle.ring, path.cross')).toHaveCount(0);
});
