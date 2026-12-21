// M5 I Ching (SPEC §7.7, ADR-0040): the person casts however they like and types in the six lines. Nothing is
// pre-selected, nothing casts for them (P1); Save waits for all six; the hexagram appears live; the reading page
// shows the figure, the classical text labelled as such, and the derived facts; search and the Library find it.
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { fitsWidth, ichingBody, serious, settled } from '../harness/m5.js';
import { openStep, savedReadingId, setPersonal } from '../harness/ui.js';

/** The cast of the spec: 7 8 9 6 7 8 from the bottom = hexagram 63 (既济) changing lines 3 and 4 to 17 (随). */
const CAST = [7, 8, 9, 6, 7, 8];

const line = (page: Page, n: number) =>
  page.getByRole('group', { name: new RegExp(`^Line ${n}\\b`) });

test('cast by buttons and the keys 6-9: Save waits for six lines, the hexagram is live, the reading shows it', async ({
  page,
  diary,
}) => {
  test.setTimeout(60_000);
  await openApp(page, '/readings/new');
  await openStep(page, /^Method and deck/);
  await page.getByRole('combobox', { name: 'Method' }).selectOption('iching');

  // No deck, spread or card to choose; nothing is chosen for the person (P1).
  await expect(page.getByRole('combobox', { name: 'Deck' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Spread/ })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: /^Card for/ })).toHaveCount(0);
  await expect(page.locator('input[name^="tech-"]')).toHaveCount(5);
  await expect(
    page.locator('input[name^="tech-"]:checked, input[name^="line-"]:checked'),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /cast for me|random|toss|throw|draw|generate/i }),
  ).toHaveCount(0);
  await expect(page.getByText(/cast for me|cast it for me/i)).toHaveCount(0);
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeDisabled();
  const preview = page.getByRole('group', { name: 'Your hexagram' });
  await expect(preview).toContainText('The hexagram appears once all six lines are set.');
  await expect(preview).toContainText('6 lines left.');

  await page.getByLabel('The question you asked').fill('Should I wait?');
  await page.locator('label', { hasText: 'Three coins' }).click();
  await expect(save).toBeDisabled(); // the technique alone is not enough

  // Lines 1 and 2 with the buttons (value labels), lines 3-5 with the keys 9, 6, 7: each moves up to the next line.
  await line(page, 1).locator('label', { hasText: 'Young yang' }).click();
  await line(page, 2).locator('label', { hasText: 'Young yin' }).click();
  await line(page, 3).getByRole('radio').first().focus();
  await page.keyboard.type('967');
  await expect(preview).toContainText('1 line left.');
  await expect(preview).toContainText('The hexagram appears once all six lines are set.');
  await expect(save).toBeDisabled();
  await page.keyboard.type('8'); // on line 6 the focus stays
  await expect(preview).toContainText('All six lines are set.');
  await expect(save).toBeEnabled();

  // The live hexagram: primary and relating by the pack's table, changing lines marked, trigram names.
  await expect(preview.getByRole('img').first()).toHaveAccessibleName(
    'Hexagram figure, top line to bottom: yin; yang; yin, changing; yang, changing; yin; yang',
  );
  await expect(preview).toContainText('Changing lines: 3, 4.');
  const primary = preview.getByRole('group', { name: 'Primary hexagram' });
  await expect(primary).toContainText('Hexagram 63');
  await expect(primary).toContainText('既济');
  await expect(primary).toContainText('Jì Jì');
  await expect(primary).toContainText('Already across; completed');
  await expect(primary.getByText('Lower trigram').locator('..')).toContainText('离');
  await expect(primary.getByText('Upper trigram').locator('..')).toContainText('坎');
  const relating = preview.getByRole('group', { name: 'Relating hexagram' });
  await expect(relating).toContainText('Hexagram 17');
  await expect(relating).toContainText('随');
  await expect(relating).toContainText('Following');
  const nuclear = preview.getByRole('group', { name: 'Nuclear hexagram' });
  await expect(nuclear).toContainText('Hexagram 64');
  await expect(nuclear).toContainText('Not yet across');

  await save.click();
  const id = await savedReadingId(page);
  const { reading, placements } = await diary.get<{
    reading: {
      method: string;
      cast: { technique: string; lines: number[] };
      deck_ref: string | null;
    };
    placements: unknown[];
  }>(`/api/readings/${id}`);
  expect(reading).toMatchObject({
    method: 'iching',
    deck_ref: null,
    cast: { technique: 'three-coin', lines: CAST },
  });
  expect(placements).toEqual([]);

  // The reading page: the figure, both hexagrams, the classical text labelled as such, derived facts.
  const cast = page.getByRole('region', { name: 'I Ching cast' });
  await expect(cast).toBeVisible();
  await expect(cast.getByRole('img').first()).toHaveAccessibleName(
    'Hexagram figure, top line to bottom: yin; yang; yin, changing; yang, changing; yin; yang',
  );
  await expect(cast).toContainText('Three coins');
  await expect(cast).toContainText('7, 8, 9, 6, 7, 8');
  await expect(cast.getByRole('group', { name: 'Primary hexagram' })).toContainText('既济');
  await expect(cast.getByRole('group', { name: 'Relating hexagram' })).toContainText('随');

  const classical = cast.getByRole('region', {
    name: 'Classical text (public domain, from the method pack; not written by Seshatlas)',
  });
  await expect(classical).toBeVisible();
  const judgment = classical.getByRole('figure').filter({ hasText: '卦辞' });
  await expect(judgment).toContainText('Judgment of the primary hexagram (卦辞)');
  await expect(judgment.locator('[lang="zh-Hant"]')).toHaveText('既濟：亨小。利貞。初吉終亂。');
  const three = classical.getByRole('figure').filter({ hasText: 'Changing line 3 (爻辞)' });
  await expect(three.locator('[lang="zh-Hant"]')).toHaveText(
    '九三：高宗伐鬼方，三年克之，小人勿用。',
  );
  const four = classical.getByRole('figure').filter({ hasText: 'Changing line 4 (爻辞)' });
  await expect(four.locator('[lang="zh-Hant"]')).toHaveText('六四：繻有衣袽，終日戒。');
  // Only the changing lines' texts are shown, and the app wrote none of them (P2).
  await expect(classical.getByRole('figure')).toHaveCount(3);
  await expect(classical).not.toContainText('初九：曳其輪');
  // Method-neutral copy: there are no cards in a cast (was "write your own reading of the cards").
  await expect(page.getByRole('main')).not.toContainText(/of the cards/i);

  // The nuclear hexagram is a summary like the other two (ADR-0161); the derived-facts table keeps the trigrams and changing lines.
  const nuclearOnPage = cast.getByRole('group', { name: 'Nuclear hexagram' });
  await expect(nuclearOnPage).toContainText('Hexagram 64');
  await expect(nuclearOnPage).toContainText('未济');
  const derived = cast.getByRole('region', { name: 'Derived facts (not an interpretation)' });
  await expect(derived).toContainText('3, 4');

  // The same facts are in the export bundle.
  const bundle = await diary.send<{ content: string }>('POST', `/api/readings/${id}/exports`, {
    destination: 'clipboard',
    format: 'markdown',
    redaction_profile: 'none',
  });
  expect(bundle.content).toContain('## Method facts');
  expect(bundle.content).toMatch(/63/);
});

test('typed entry: one field, the shape told from what is typed; the person still saves the lines', async ({
  page,
  diary,
}) => {
  test.setTimeout(60_000);
  await openApp(page, '/readings/new');
  await openStep(page, /^Method and deck/);
  await page.getByRole('combobox', { name: 'Method' }).selectOption('iching');
  await page.getByLabel('The question you asked').fill('Typed, not chosen');
  await page.locator('label', { hasText: 'Other' }).click();

  // Open by default, the button to the right of the box; typing shows what it was read as but sets nothing until the person
  // presses Enter (or the button).
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const cast = page.getByRole('textbox', { name: 'Your cast' });
  await expect(cast).toBeVisible();
  const set = page.getByRole('button', { name: 'Set the lines' });
  const [box, button] = await Promise.all([cast.boundingBox(), set.boundingBox()]);
  expect(button?.x, 'the button is to the right of the box').toBeGreaterThanOrEqual(
    (box?.x ?? 0) + (box?.width ?? 0),
  );
  expect(Math.abs((button?.y ?? 0) - (box?.y ?? 0)), 'on the same row').toBeLessThan(8);

  // The explanation is in a toggletip next to the label, not on the page.
  const help = page.getByRole('button', { name: 'How to type your cast' });
  await expect(page.getByText('Two trigrams and a moving line', { exact: true })).toBeHidden();
  await help.click();
  const explain = page.getByRole('group', { name: 'How to type your cast' });
  await expect(explain.getByText('Two trigrams and a moving line', { exact: true })).toBeVisible();
  await expect(
    explain.getByRole('list', { name: 'Trigram numbers' }).getByRole('listitem'),
  ).toHaveCount(8);
  await page.keyboard.press('Escape');
  await expect(explain).toBeHidden();

  await cast.fill('3 5 2');
  await expect(
    page.getByText('Reading as: Two trigrams and a moving line: upper trigram 3 ☲ 离'),
  ).toBeVisible();
  await expect(page.locator('input[name^="line-"]:checked')).toHaveCount(0);
  await expect(save).toBeDisabled();
  await cast.press('Enter');
  await expect(page.locator('input[name^="line-"]:checked')).toHaveCount(6);

  const preview = page.getByRole('group', { name: 'Your hexagram' });
  await expect(preview.getByRole('group', { name: 'Primary hexagram' })).toContainText(
    'Hexagram 50',
  );
  await expect(preview.getByRole('group', { name: 'Relating hexagram' })).toContainText(
    'Hexagram 56',
  );
  await expect(preview.getByRole('group', { name: 'Nuclear hexagram' })).toContainText(
    'Hexagram 43',
  );
  await expect(preview).toContainText('Changing line: 2.');

  // What it cannot read keeps the lines as they were, says which shape it looked like and what is wrong, and keeps the focus.
  await cast.fill('9 5 2');
  await cast.press('Enter');
  await expect(cast).toBeFocused();
  await expect(page.getByText('Reading as: Two trigrams and a moving line')).toBeVisible();
  await expect(
    page.getByText('The upper trigram is a number from 1 to 8 or a name').first(),
  ).toBeVisible();
  await expect(page.locator('input[name^="line-"]:checked')).toHaveCount(6);

  // Six digits, and a hexagram with its changing lines, are told apart without being asked.
  await cast.fill('789867');
  await expect(page.getByText('Reading as: Six line values: 7 8 9 8 6 7')).toBeVisible();
  await cast.fill('11 25');
  await expect(
    page.getByText('Reading as: A hexagram and its changing lines: hexagram 11'),
  ).toBeVisible();
  await cast.fill('3 5 2');
  await cast.press('Enter');

  await save.click();
  const id = await savedReadingId(page);
  const { reading } = await diary.get<{
    reading: { cast: { technique: string; lines: number[] } };
  }>(`/api/readings/${id}`);
  expect(reading.cast).toMatchObject({ technique: 'other', lines: [8, 9, 7, 7, 8, 7] });
});

// The typed field on a phone: the box takes what the button leaves, the button stays on its right, the error and the
// (i) box fit, and nothing scrolls sideways, down to 320 px and in each language's button text.
for (const [width, locale, scheme] of [
  [390, 'en', 'light'],
  [320, 'en', 'dark'],
  [320, 'zh-TW', 'light'],
] as const) {
  test(`typed entry fits ${width}px in ${locale}, ${scheme}: button on the right of the box, no sideways scrolling, axe clean with the (i) box open`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(60_000);
    await diary.updateSettings({ ui_locale: locale });
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: scheme });
    await openApp(page);
    await setPersonal(page, 'recent:method', JSON.stringify('iching'));
    await page.goto('/readings/new');
    await settled(page);
    const cast = page.getByRole('textbox', { name: /^(Your cast|起卦結果)$/ });
    const set = page.getByRole('button', { name: /^(Set the lines|設為六爻)$/ });
    await expect(cast).toBeVisible();
    const [box, button] = await Promise.all([cast.boundingBox(), set.boundingBox()]);
    expect(box && button && button.x >= box.x + box.width, 'the button is on the right').toBe(true);
    expect(button && box && Math.abs(button.y - box.y) < 8, 'on the same row').toBe(true);
    expect(button && button.x + button.width <= width, 'the button is inside the screen').toBe(
      true,
    );
    expect(box && box.width >= 120, 'the box keeps room to type').toBe(true);
    expect(await fitsWidth(page), 'no sideways scrolling').toBe(true);

    await cast.fill('9 5 2');
    await cast.press('Enter'); // the problem shows, in words
    await expect(page.locator('.error').first()).toBeVisible();
    expect(await fitsWidth(page), 'with a problem showing').toBe(true);

    await page.locator('button[data-toggletip]').click();
    const pop = page.locator('[popover]:popover-open[data-placed]');
    await expect(pop).toHaveCount(1);
    const at = await pop.boundingBox();
    expect(at && at.x >= 0 && at.x + at.width <= width, 'the (i) box is inside the screen').toBe(
      true,
    );
    expect(await fitsWidth(page), 'with the (i) box open').toBe(true);
    expect(await serious(page), 'axe with the problem showing and the (i) box open').toEqual([]);
  });
}

test('search finds an I Ching reading by hexagram number and by Chinese name', async ({
  page,
  diary,
}) => {
  const { reading } = await diary.createReading(ichingBody(CAST));
  await openApp(page, '/search');
  const box = page.getByRole('searchbox', { name: 'Search your diary' });
  const results = page.getByRole('region', { name: 'Readings' });
  for (const q of ['hexagram 63', '63', '既济', '随']) {
    await box.fill(q);
    await expect(
      results.getByRole('link', { name: /Should I wait/ }),
      `search "${q}"`,
    ).toBeVisible();
    await expect(results.getByRole('link', { name: /Should I wait/ })).toHaveAttribute(
      'href',
      `/readings/${reading.id}`,
    );
  }
  await box.fill('hexagram 12');
  await expect(page.getByText('Nothing found for “hexagram 12”')).toBeVisible();
});

test('the Library lists the I Ching and browses its 64 hexagrams with a filter', async ({
  page,
  diary,
}) => {
  void diary;
  await openApp(page, '/library?tab=methods');
  await expect(page.getByRole('tab', { name: /Methods/, selected: true })).toBeVisible();
  await page.getByRole('link', { name: 'I Ching' }).click();
  await expect(page).toHaveURL(/\/library\/methods\/iching$/);
  const status = page.getByRole('status').filter({ hasText: 'hexagrams' });
  await expect(status).toHaveText('64 of 64 hexagrams');
  const table = page.getByRole('table', { name: 'The 64 hexagrams, in King Wen order' });
  await expect(table.getByRole('rowheader')).toHaveCount(64);
  const search = page.getByRole('searchbox', { name: /Search hexagrams/ });
  await search.fill('泰');
  await expect(status).toHaveText('1 of 64 hexagrams');
  await expect(table.getByRole('rowheader')).toHaveText(['11']);
  await search.fill('6');
  await expect(table.getByRole('rowheader')).toHaveText(['6', '60', '61', '62', '63', '64']);
  await search.fill('flourishing');
  await expect(table.getByRole('rowheader')).toContainText(['11']);
  await search.fill('zzzz');
  await expect(page.getByText('No hexagram matches your search.')).toBeVisible();
  await search.fill('');
  await expect(table.getByRole('rowheader')).toHaveCount(64);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the forming hexagram is above the six lines, and a line offers its four values two by two', async ({
    page,
    diary,
  }) => {
    void diary;
    await openApp(page, '/readings/new');
    await openStep(page, /^Method and deck/);
    await page.getByRole('combobox', { name: 'Method' }).selectOption('iching');
    const preview = page.getByRole('group', { name: 'Your hexagram' });
    await expect(preview).toBeVisible();
    const first = line(page, 1);
    const [p, l] = [await preview.boundingBox(), await first.boundingBox()];
    expect(p && l && p.y + p.height <= l.y + 1, 'preview ends before line 1 starts').toBe(true);

    // 2 x 2, not 3 + 1.
    const tops = await first
      .locator('label')
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(tops).toHaveLength(4);
    expect(tops[0]).toBe(tops[1]);
    expect(tops[2]).toBe(tops[3]);
    expect(tops[2]).toBeGreaterThan(tops[0] as number);
    expect(await fitsWidth(page), 'no sideways scrolling').toBe(true);
  });
});
