// Small gaps in the web app (docs/handoffs/web-m3-status.md "Known gaps"): the per-entity zip stays
// available in the trash, the statistics "asked for" filter searches every person on the server, and the
// `@` list opens under the caret's line in a roomy field.
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { seedPeople } from '../harness/m3.js';

test.describe('the per-entity zip (E1)', () => {
  test('is still offered for an entry in the trash, downloads, and is refused from another site', async ({
    page,
    diary,
  }) => {
    const { alex } = await seedPeople(diary);
    await diary.send('DELETE', `/api/entities/${alex.id}`);
    await openApp(page, `/entities/${alex.id}`);
    await expect(page.getByText(/This entry is in the trash/)).toBeVisible();

    const link = page.getByRole('link', {
      name: 'Download the full subject-access file for Alex Tan (.zip)',
    });
    await expect(link).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    expect(download.suggestedFilename()).toMatch(/^seshatlas-entity-[0-9a-z]+\.zip$/);
    await expect(download.failure()).resolves.toBeNull();

    // A GET carries no CSRF token, so the route itself refuses a request another site started.
    const path = `/api/entities/${alex.id}/export`;
    const cross = await diary.raw('GET', path, undefined, { 'sec-fetch-site': 'cross-site' });
    expect(cross.status()).toBe(403);
    expect(((await cross.json()) as { code: string }).code).toBe('CSRF_FAILED');
    expect(
      (await diary.raw('GET', path, undefined, { 'sec-fetch-site': 'same-origin' })).status(),
    ).toBe(200);
  });
});

test.describe('the statistics "asked for" filter (E2)', () => {
  test('finds a person beyond the first hundred, keeps the choice in the address and shows the name', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    for (let i = 0; i < 104; i++)
      await diary.send('POST', '/api/entities', {
        type: 'person',
        name: `Person ${String(i).padStart(3, '0')}`,
      });
    const zelda = await diary.send<{ id: string }>('POST', '/api/entities', {
      type: 'person',
      name: 'Zelda Wong',
      aliases: ['Zed'],
    });
    await diary.createReading(
      readingBody({ question: 'For Zelda', querent: { type: 'entity', id: zelda.id } }),
    );
    await diary.createReading(readingBody({ question: 'For me', querent: { type: 'self' } }));

    await openApp(page, '/stats');
    await page.getByRole('button', { name: 'Filters' }).click();
    const sheet = page.getByRole('dialog', { name: 'Filter statistics' });
    const box = sheet.getByRole('combobox', { name: 'Asked for' });

    // By keyboard: the alias finds her; Enter takes the best match; the choice is a removable chip.
    await box.click();
    await box.pressSequentially('zed');
    await expect(sheet.getByRole('option', { name: /Zelda Wong/ })).toBeVisible();
    await expect(box).toHaveAttribute('aria-activedescendant', /.+/);
    await box.press('Enter');
    const chosen = sheet.getByRole('list', { name: 'Chosen: asked for' });
    await expect(chosen).toContainText('Zelda Wong');
    await sheet.getByRole('button', { name: 'Show statistics' }).click();

    await expect(page).toHaveURL(new RegExp(`querent=${zelda.id}`));
    await expect(page.getByRole('region', { name: 'Showing' })).toContainText(
      'Asked for Zelda Wong',
    );
    await expect(page.getByRole('region', { name: 'Overview', exact: true })).toContainText('1');

    // The address alone is enough to show her name, after a reload and in the filter.
    await page.reload();
    await expect(page.getByRole('region', { name: 'Showing' })).toContainText(
      'Asked for Zelda Wong',
    );
    await page.getByRole('button', { name: 'Filters (1)' }).click();
    await expect(sheet.getByRole('list', { name: 'Chosen: asked for' })).toContainText(
      'Zelda Wong',
    );

    // Myself is a fixed choice; choosing it replaces her.
    await box.pressSequentially('mys');
    await expect(box).toHaveAttribute('aria-activedescendant', /.+/);
    await box.press('Enter');
    await expect(chosen).toContainText('Myself');
    await expect(chosen).not.toContainText('Zelda Wong');
    await sheet.getByRole('button', { name: 'Show statistics' }).click();
    await expect(page).toHaveURL(/querent=self/);
  });
});

test.describe('the @ list opens under the caret line (E3)', () => {
  // The browser, not our measurement, decides where the caret is: the test moves it by visual line
  // (ArrowDown follows the soft wrapping) and compares the list with the text area's own line height.
  async function openSummary(page: import('@playwright/test').Page) {
    await openApp(page, '/entities/new');
    const field = page.getByRole('textbox', { name: /^Summary/ });
    await field.click();
    return field;
  }

  async function geometry(page: import('@playwright/test').Page) {
    return page.evaluate(() => {
      const el = document.querySelector('textarea') as HTMLTextAreaElement;
      const list = document.querySelector('[role="listbox"]:not([hidden])') as HTMLElement;
      const css = getComputedStyle(el);
      const f = el.getBoundingClientRect();
      return {
        listTop: list.getBoundingClientRect().top,
        fieldTop: f.top,
        fieldBottom: f.bottom,
        border: Number.parseFloat(css.borderTopWidth),
        pad: Number.parseFloat(css.paddingTop),
        line: Number.parseFloat(css.lineHeight),
      };
    });
  }

  test('follows a line of hard breaks, then a soft-wrapped line', async ({ page, diary }) => {
    await seedPeople(diary);
    const field = await openSummary(page);
    await field.fill('first line\nsecond line\nthird line');
    await field.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 0));
    await field.press('ArrowDown'); // the start of the second line
    await field.pressSequentially('@Al');
    await expect(page.getByRole('option', { name: /Alex Tan/ })).toBeVisible();
    // A list left over from the bare "@" has nothing active; Enter would then be a newline.
    await expect(field).toHaveAttribute('aria-activedescendant', /.+/);

    const g = await geometry(page);
    const under = g.fieldTop + g.border + g.pad + 2 * g.line + 4; // below two lines, 4px gap
    expect(Math.abs(g.listTop - under), 'under the second line').toBeLessThanOrEqual(3);
    expect(g.listTop, 'inside the field, not under all three lines').toBeLessThan(
      g.fieldBottom - g.line / 2,
    );

    // Still a plain list for the keyboard: Enter inserts the name.
    await page.keyboard.press('Enter');
    await expect(field).toHaveValue(/^first line\n@Alex Tan second line\nthird line$/);
    await expect(page.getByRole('listbox')).toBeHidden();

    // Soft wrapping: one long paragraph, the caret on its second visual line.
    await field.fill(`${'wide '.repeat(120)}end`);
    await field.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 0));
    await field.press('ArrowDown');
    await field.pressSequentially('@Al');
    await expect(page.getByRole('option', { name: /Alex Tan/ })).toBeVisible();
    const w = await geometry(page);
    const second = w.fieldTop + w.border + w.pad + 2 * w.line + 4;
    expect(Math.abs(w.listTop - second), 'under the second visual line').toBeLessThanOrEqual(3);
    expect(w.fieldBottom - w.fieldTop, 'the paragraph does wrap').toBeGreaterThan(
      w.pad * 2 + 4 * w.line,
    );
  });

  test('holds with Chinese text and with a text area that scrolls', async ({ page, diary }) => {
    await seedPeople(diary);
    const field = await openSummary(page);
    // Chinese breaks between any two characters, not at spaces.
    await field.fill('今天运势如何，我应该怎么做呢？'.repeat(30));
    await field.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 0));
    await field.press('ArrowDown');
    await field.pressSequentially('@Al');
    await expect(page.getByRole('option', { name: /Alex Tan/ })).toBeVisible();
    const zh = await geometry(page);
    expect(
      Math.abs(zh.listTop - (zh.fieldTop + zh.border + zh.pad + 2 * zh.line + 4)),
    ).toBeLessThanOrEqual(3);
    await page.keyboard.press('Escape');

    // 80 paragraphs that wrap: the field stops growing and gets a scrollbar, which narrows its lines.
    await field.fill(
      Array.from({ length: 80 }, (_, i) => `${i} ${'lorem ipsum '.repeat(14)}`).join('\n'),
    );
    await field.evaluate((el: HTMLTextAreaElement) => {
      el.setSelectionRange(0, 0);
      el.scrollTop = 0;
    });
    for (let i = 0; i < 5; i++) await field.press('ArrowDown');
    await field.pressSequentially('@Al');
    await expect(page.getByRole('option', { name: /Alex Tan/ })).toBeVisible();
    const top = await geometry(page);
    expect(
      await field.evaluate((el: HTMLTextAreaElement) => el.scrollHeight > el.clientHeight),
      'it scrolls',
    ).toBe(true);
    // The fifth ArrowDown (a visual line) has not scrolled yet: the caret is on the sixth line.
    expect(
      Math.abs(top.listTop - (top.fieldTop + top.border + top.pad + 6 * top.line + 4)),
    ).toBeLessThanOrEqual(3);
    await page.keyboard.press('Escape');

    // At the end of the text the field has scrolled to it: the list sits under the last visible line.
    await field.press('ControlOrMeta+End');
    await field.evaluate((el: HTMLTextAreaElement) =>
      el.setSelectionRange(el.value.length, el.value.length),
    );
    await field.pressSequentially(' @Al');
    await expect(page.getByRole('option', { name: /Alex Tan/ })).toBeVisible();
    const end = await geometry(page);
    expect(end.listTop).toBeGreaterThan(end.fieldTop + end.line * 3);
    expect(end.listTop).toBeLessThanOrEqual(end.fieldBottom + end.line);
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test('the list stays below the field', async ({ page, diary }) => {
      await seedPeople(diary);
      const field = await openSummary(page);
      await field.fill('first line\nsecond line\nthird line');
      await field.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 0));
      await field.press('ArrowDown');
      await field.pressSequentially('@Al');
      await expect(page.getByRole('option', { name: /Alex Tan/ })).toBeVisible();
      const g = await geometry(page);
      expect(g.listTop, 'below the whole field').toBeGreaterThanOrEqual(g.fieldBottom);
    });
  });
});
