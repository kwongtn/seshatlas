// M6.1 owner decisions in the browser (ADR-0053, SPEC 17.1): About names the licence (AGPL-3.0-or-later) with a working /LICENSE
// link, offers the source code (or says it is not offered), and credits the Swiss Ephemeris; the one real rule among "things no
// app may ever do" says so and the jokes do not; a powerful permission asks a second time (consent screen and permission
// dialog), ordinary ones do not; horseshoe-7 and cross-6 carry no "unconfirmed" note anywhere. The connector is played over
// HTTP; the browser is the owner (as in m41b-risk-provenance.spec.ts, whose helpers these tests use).
import { expect, openApp, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';
import { register } from '../harness/m4.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { answerCallback, authorize, LABEL, mcpCall, settled } from '../harness/m41.js';
import { secondConfirm, still } from '../harness/m61.js';
import { openStep } from '../harness/ui.js';

const POWERFUL = 'Private details of people';
const WRITES = 'Propose interpretations';
const CHART = { entity_id: '0192f3b2-7c1e-7a00-8000-000000000009' };

test.describe('About', () => {
  // The server sends /LICENSE as a sandboxed plain-text document; the browser then refuses Playwright's own injected
  // helper script there and says so on the console. Nothing of the app is blocked (the page has no script).
  test.use({ allowConsole: /Blocked script execution in '[^']*\/LICENSE'/ });

  test('names the licence with a working link to its text, the missing source link, and the Swiss Ephemeris credit', async ({
    page,
    diary,
  }) => {
    void diary; // logged in
    await openApp(page, '/about');
    await settled(page);
    const licence = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Licence', exact: true }) });
    await expect(licence).toContainText(
      'either version 3 of the License, or (at your option) any later version (AGPL-3.0-or-later)',
    );
    await expect(licence).toContainText('(AGPL-3.0-or-later)');
    const link = licence.getByRole('link', { name: 'Read the licence text' });
    await expect(link).toHaveAttribute('href', '/LICENSE');

    // The link works: the server answers the text as plain text, and following it shows it.
    const file = await page.request.get('/LICENSE');
    expect(file.status()).toBe(200);
    expect(file.headers()['content-type']).toMatch(/^text\/plain/);
    // (the licence's own title is centred with spaces; the text begins with the title)
    expect((await file.text()).trimStart().startsWith('GNU AFFERO GENERAL PUBLIC LICENSE')).toBe(
      true,
    );
    await link.click();
    await expect(page).toHaveURL(/\/LICENSE$/);
    await expect(page.locator('body')).toContainText(/^\s*GNU AFFERO GENERAL PUBLIC LICENSE/);

    // No source URL was set by the operator: the page says so and asks the reader to ask for it. No empty link.
    await page.goBack();
    await settled(page);
    const source = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Source code', exact: true }) });
    await expect(source).toContainText(
      'The person running this server has not published a link to its source code.',
    );
    await expect(source).toContainText('Under the AGPL they must make the source code');
    await expect(page.getByRole('link', { name: 'Source code of this server' })).toHaveCount(0);

    // The Swiss Ephemeris, its holder, its licence, and a link to its own site.
    const credits = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Works by others', exact: true }) });
    await expect(credits).toContainText(
      'Seshatlas includes the following works. Each stays under its own licence.',
    );
    const swiss = credits.getByRole('link', { name: 'Swiss Ephemeris' });
    await expect(swiss).toHaveAttribute('href', 'https://www.astro.com/swisseph/');
    await expect(credits).toContainText('Astrodienst AG. Licence: AGPL-3.0.');
  });

  // The owner's note (2026-11-06): vibe-coded, may be wrong, issues and pull requests welcome. The GitHub address is a placeholder
  // (apps/web/src/lib/about/project.ts): plain text, no link, until the owner sets it.
  test('says how it was made, with the GitHub address still to be added, and fits a phone', async ({
    page,
    diary,
  }) => {
    void diary; // logged in
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, '/about');
    await settled(page);
    const note = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'A note on how this was made', exact: true }),
    });
    await expect(note).toContainText('“vibe-coded”');
    await expect(note).toContainText('There may be mistakes or discrepancies');
    await expect(note).toContainText('Check anything that matters against a source you trust.');
    await expect(note).toContainText('issues and pull requests are welcome');
    await expect(note).toContainText('GitHub page: address to be added');
    await expect(note.getByRole('link')).toHaveCount(0);
    expect(await fitsWidth(page), 'nothing scrolls the page sideways at 390 px').toBe(true);
    expect(await serious(page)).toEqual([]);
  });

  test.describe('with a source URL set by the operator', () => {
    test.use({ serverEnv: { SESHATLAS_SOURCE_URL: 'https://example.org/me/seshatlas-source' } });

    test('offers the source code of this version, with a link', async ({ page, diary }) => {
      void diary; // logged in
      await openApp(page, '/about');
      await settled(page);
      const source = page
        .locator('section')
        .filter({ has: page.getByRole('heading', { name: 'Source code', exact: true }) });
      await expect(source).toContainText(
        'The person running this server offers the source code of this version here:',
      );
      await expect(
        source.getByRole('link', { name: 'Source code of this server' }),
      ).toHaveAttribute('href', 'https://example.org/me/seshatlas-source');
      await expect(source).not.toContainText('has not published a link');
      // The same answer from the API (public: the AGPL's offer does not need a login).
      const about = await page.request.get('/api/about');
      expect(((await about.json()) as { source_url: string }).source_url).toBe(
        'https://example.org/me/seshatlas-source',
      );
    });
  });
});

test("Settings > Permissions: only the real rule carries 'Not a joke. Really.'", async ({
  page,
  diary,
}) => {
  await diary.send('POST', '/api/connected-apps/local-tokens', { name: 'Some Bridge' });
  await openApp(page, '/settings/permissions');
  const never = page.getByRole('region', { name: 'Things no app may ever do' });
  const items = never.getByRole('listitem');
  await expect(items).toHaveCount(7);
  const texts = await items.allInnerTexts();
  const real = texts.flatMap((t, i) => (t.includes('Draw or pick a card for you') ? [i] : []));
  expect(real, 'the real rule is one entry').toHaveLength(1);
  for (const [i, text] of texts.entries()) {
    if (i === real[0]) expect(text).toContain('Not a joke. Really.');
    else expect(text, `entry ${i + 1} is a joke`).not.toContain('Not a joke');
  }
  await expect(page.getByText('Not a joke. Really.')).toHaveCount(1);
  await expect(page.getByText('This one is a real rule.')).toHaveCount(1);
});

test.describe('the second confirm before a powerful permission', () => {
  test.use({ oauth: true });
  test.describe.configure({ timeout: 120_000 });

  test('consent screen: only ordinary permissions ticked, Approve goes straight on', async ({
    page,
    diary: _diary,
    server,
  }) => {
    const origin = server.url;
    await answerCallback(page);
    const tokens = await authorize(page, origin, await register(origin, 'Ordinary App'), {
      scope: 'packs:read readings:read stats:read',
      decide: async (p) => {
        await expect(p.getByText('You are giving it 3 permissions.')).toBeVisible();
        await p.getByRole('button', { name: 'Approve' }).click();
        await expect(p.getByRole('dialog')).toHaveCount(0);
      },
    });
    expect(tokens.scope.split(' ').sort()).toEqual(['packs:read', 'readings:read', 'stats:read']);
  });

  test('consent screen: powerful permissions ask again, naming the app and each one; focus stays in the question; a returning app is not asked for what it holds', async ({
    page,
    diary: _diary,
    server,
  }) => {
    const origin = server.url;
    await answerCallback(page);
    const clientId = await register(origin, 'Both App');
    const first = await authorize(page, origin, clientId, {
      scope: `readings:read entities:read_sensitive interpretations:write`,
      decide: async (p) => {
        const approve = p.getByRole('button', { name: 'Approve' });
        await p.getByRole('checkbox', { name: POWERFUL }).check();
        await p.getByRole('checkbox', { name: WRITES }).check();
        await approve.click();
        const sure = secondConfirm(p, 'Both App');
        // It names the app and each powerful permission with its plain-language line, and not the ordinary one.
        await expect(sure).toContainText(POWERFUL);
        await expect(sure).toContainText(WRITES);
        await expect(sure).not.toContainText(LABEL['readings:read'] as string);
        await expect(sure).toContainText(
          /Both App.{0,2} would be able to use these high-risk permissions:/,
        ); // (bidi isolates around a name)
        await expect(sure).toContainText(
          'It works on the app’s very next call. You can take it back at any time in Settings',
        );
        const back = sure.getByRole('button', { name: 'Go back' });
        const yes = sure.getByRole('button', { name: 'Yes, give it these' });
        await expect(back).toBeFocused(); // the safe choice has the focus
        await still(sure);
        // Focus never reaches the page behind (a native modal dialog: the page is inert), in both directions.
        const strayed = () =>
          p.evaluate(() => {
            const a = document.activeElement;
            return (
              !!a && a !== document.body && !document.querySelector('dialog[open]')?.contains(a)
            );
          });
        await p.keyboard.press('Tab');
        await expect(yes).toBeFocused();
        await p.keyboard.press('Tab');
        expect(await strayed(), 'Tab does not reach the page behind the dialog').toBe(false);
        await p.keyboard.press('Shift+Tab');
        await p.keyboard.press('Shift+Tab');
        expect(await strayed(), 'Shift+Tab does not reach the page behind the dialog').toBe(false);
        await back.focus();
        // "Go back" with the button: the choices are kept and the focus returns to Approve. Escape does the same.
        await p.keyboard.press('Escape');
        await expect(sure).toBeHidden();
        await expect(approve).toBeFocused();
        await approve.click();
        await back.click();
        await expect(sure).toBeHidden();
        await expect(approve).toBeFocused();
        await expect(p.getByRole('checkbox', { name: POWERFUL })).toBeChecked();
        await expect(p.getByRole('checkbox', { name: WRITES })).toBeChecked();
        await approve.click();
        await yes.click();
      },
    });
    expect(first.scope.split(' ').sort()).toEqual([
      'entities:read_sensitive',
      'interpretations:write',
      'readings:read',
    ]);

    // The same app comes back: what it holds is ticked already and nothing new is given, so nobody is asked again.
    const again = await authorize(page, origin, clientId, {
      scope: 'readings:read entities:read_sensitive interpretations:write',
      decide: async (p) => {
        await expect(p.getByRole('checkbox', { name: POWERFUL })).toBeChecked();
        await p.getByRole('button', { name: 'Approve' }).click();
        await expect(p.getByRole('dialog')).toHaveCount(0);
      },
    });
    expect(again.scope.split(' ').sort()).toEqual(first.scope.split(' ').sort());
  });

  test('permission dialog: Allow asks again for a powerful permission and not for ordinary ones', async ({
    page,
    diary,
    server,
  }) => {
    const origin = server.url;
    await answerCallback(page);

    // An app holding only decks asks for a chart: it lacks calendar facts (ordinary) and the powerful one.
    const clientId = await register(origin, 'Step App');
    const tokens = await authorize(page, origin, clientId, {
      scope: 'packs:read',
      decide: (p) => p.getByRole('button', { name: 'Approve' }).click(),
    });
    expect((await mcpCall(origin, tokens.access_token, 'get_entity_chart', CHART)).status).toBe(
      403,
    );
    await page.goto('/pending?tab=requests');
    await settled(page);
    await page.getByRole('button', { name: 'Review the request from Step App' }).click();
    const dialog = page.getByRole('dialog', { name: /Step App.* is asking for more access/ });
    const allow = dialog.getByRole('button', { name: 'Allow', exact: true });

    // Only the ordinary one ticked: Allow gives it at once.
    await expect(dialog.getByRole('checkbox', { name: POWERFUL })).not.toBeChecked();
    await allow.click();
    await expect(secondConfirm(page, 'Step App')).toHaveCount(0);
    await expect(page.getByText(/can now use .*Calendar and sky facts/)).toBeVisible();
    expect(
      (await diary.get<{ scopes: string[] }>(`/api/connected-apps/${clientId}`)).scopes.sort(),
    ).toEqual(['context:read', 'packs:read']);

    // The app asks again for the powerful one: ticking it makes Allow ask a second time.
    expect((await mcpCall(origin, tokens.access_token, 'get_entity_chart', CHART)).status).toBe(
      403,
    );
    await page.goto('/pending?tab=requests');
    await settled(page);
    await page.getByRole('button', { name: 'Review the request from Step App' }).click();
    await dialog.getByRole('checkbox', { name: POWERFUL }).check();
    await allow.click();
    const sure = secondConfirm(page, 'Step App');
    await expect(sure).toContainText(POWERFUL);
    await expect(sure.getByRole('button', { name: 'Go back' })).toBeFocused();
    await sure.getByRole('button', { name: 'Go back' }).click(); // the button, as well as Escape (m41b)
    await expect(sure).toBeHidden();
    await expect(allow).toBeFocused();
    expect(
      (await diary.get<{ scopes: string[] }>(`/api/connected-apps/${clientId}`)).scopes,
      'going back gave nothing',
    ).not.toContain('entities:read_sensitive');
    await allow.click();
    await sure.getByRole('button', { name: 'Yes, give it this' }).click();
    await expect(page.getByText(/can now use .*It works on its very next call/)).toBeVisible();
    expect(
      (await diary.get<{ scopes: string[] }>(`/api/connected-apps/${clientId}`)).scopes,
    ).toContain('entities:read_sensitive');
  });
});

test.describe('horseshoe-7 and cross-6 are plain built-in spreads', () => {
  const UNCONFIRMED = /unconfirmed|not confirmed|owner review|needs review/i;

  test('no "unconfirmed" note in the Library, the wizard or the reading page', async ({
    page,
    diary,
  }) => {
    const { reading } = await diary.createReading(horseshoeBody());
    for (const ref of ['horseshoe-7@1.0.0', 'cross-6@0.1.0']) {
      await openApp(page, `/library/spreads/${encodeURIComponent(ref)}`);
      await settled(page);
      await expect(page.locator('main')).not.toContainText(UNCONFIRMED);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(/Horseshoe|Cross/i);
    }
    await openApp(page, '/library');
    await settled(page);
    await expect(page.locator('main')).not.toContainText(UNCONFIRMED);

    // The wizard: choosing each spread shows its positions and no caution.
    await openApp(page, '/readings/new');
    await openStep(page, /^Spread/);
    for (const ref of ['horseshoe-7@1.0.0', 'cross-6@0.1.0']) {
      await page.getByLabel('Spread', { exact: true }).selectOption(ref);
      await expect(page.getByLabel('Spread', { exact: true })).toHaveValue(ref);
      await expect(page.locator('main')).not.toContainText(UNCONFIRMED);
    }
    await openApp(page, `/readings/${reading.id}`);
    await settled(page);
    await expect(page.locator('main')).not.toContainText(UNCONFIRMED);
  });
});
