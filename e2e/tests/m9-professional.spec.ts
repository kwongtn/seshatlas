// M9 Professional, the journey (docs/handoffs/m9-contracts.md section 11; ADR-0115), in a real browser against the real server: a diary that
// never turns Professional on sees nothing new; turned on, the owner writes consent texts, keeps a client whose contact is encrypted at rest,
// records consent against a text version and a channel, sees "changed since" after an edit, makes a session, reports only what was accepted,
// prints (which records nothing) and finds no client word in the calendar feed.
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { callTool } from '../harness/m4.js';
import {
  agentInterpretation,
  appToken,
  dbBytes,
  enableProfessional,
  makeClient,
} from '../harness/m9.js';
import { savedReadingId } from '../harness/ui.js';

test('Professional off: no new field, choice or screen anywhere a one-person diary looks', async ({
  page,
  diary,
}) => {
  // A client made before Professional existed for this diary keeps its flag; nothing else about the screens changes.
  const client = await makeClient(diary, 'Early Client');

  // The person form: "This is a client" is the old switch; the M9 fields are not there.
  await openApp(page, `/entities/${client.id}/edit`);
  await expect(page.getByRole('switch', { name: 'This is a client' })).toBeChecked();
  await expect(
    page.getByText('Client details are hidden while Professional is off.'),
  ).toBeVisible();
  for (const field of [
    'Contact',
    'Preferred language',
    'Intake notes',
    'Referral source',
    'Review after (months)',
  ])
    await expect(page.getByLabel(field, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Client details' })).toHaveCount(0);

  // The person page, the people page and the main navigation name nothing professional.
  const friend = await diary.send<{ id: string }>('POST', '/api/entities', {
    type: 'person',
    name: 'Plain Friend',
  });
  await openApp(page, `/entities/${friend.id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Plain Friend' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Access and activity' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Subject access' })).toHaveCount(0);
  await openApp(page, '/entities');
  await expect(page.getByRole('link', { name: 'Clients', exact: true })).toHaveCount(0);
  const nav = page.getByRole('navigation', { name: 'Main' }).first();
  await expect(nav.getByRole('link', { name: /client|session|report|professional/i })).toHaveCount(
    0,
  );

  // The reading form: no "Kind of entry", the old "Who is it for" group.
  await openApp(page, '/readings/new');
  await expect(page.getByRole('group', { name: 'Who is it for' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Kind of entry' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Session' })).toHaveCount(0);

  // /clients says so and lists nothing; Settings holds the switch, off, and no consent text is asked for anywhere.
  await openApp(page, '/clients');
  await expect(page.getByText('Professional is off', { exact: true })).toBeVisible();
  await openApp(page, '/settings#professional');
  await expect(
    page.getByRole('switch', { name: 'Use the professional features' }),
  ).not.toBeChecked();
});

// Contract section 11.6: "a one-person instance that never switches professional.enabled on sees no new screen". A diary that already
// had a client before M9 (the flag and the consent gate are M3) gets the two lifecycle cards on that client's page anyway, because
// EntityDetail mounted them on `is_client` alone; the orchestrator decided (2026-11-19) to gate them on Professional being on.
test('Professional off: a client made before M9 sees no new card on its page (11.6)', async ({
  page,
  diary,
}) => {
  const client = await makeClient(diary, 'Early Client');
  await openApp(page, `/entities/${client.id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Early Client' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Access and activity' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Subject access' })).toHaveCount(0);
});

const CONTACT = 'zebra.contact@clients.example';
const INTAKE = 'Quokka intake: came after a long winter.';
const V1 = 'I agree that my reading may be copied to a language model, with my name replaced.';
const ACCEPTED = 'Rest first, then move.';
const PENDING = 'Act this very week.';
const SUMMARY = 'We talked about the move and the slow start of the new year.';
const V2 = `${V1} I understand I can withdraw this at any time.`;

test.describe('the journey', () => {
  test.use({ oauth: true });

  test('settings, consent texts, a client, consent, a session, a report, the print view and the calendar feed', async ({
    page,
    diary,
    server,
  }) => {
    test.setTimeout(240_000);
    await diary.updateSettings({ default_spread_id: 'single-card' });

    // ---- Settings > Professional: on, the three starter texts, Save, and it stays after a reload ----
    await openApp(page, '/settings#professional');
    const section = page.locator('#professional');
    const enabled = section.getByRole('switch', { name: 'Use the professional features' });
    await enabled.click();
    await expect(enabled).toBeChecked();
    await section.getByLabel('Your name on reports').fill('Dr Seshat Practitioner');
    await section.getByRole('button', { name: 'Add the three starter texts' }).click();
    await expect(section.getByRole('group', { name: /^Disclaimer [123]$/ })).toHaveCount(3);
    await section.getByRole('button', { name: 'Save: Professional' }).click();
    await expect(page.getByText('Settings saved')).toBeVisible();
    await page.reload();
    await expect(enabled).toBeChecked();
    await expect(section.getByLabel('Your name on reports')).toHaveValue('Dr Seshat Practitioner');
    await expect(section.getByRole('group', { name: /^Disclaimer [123]$/ })).toHaveCount(3);
    await expect(section.getByText('Identifier: starter-reflection')).toBeVisible();
    await expect(section.getByLabel('Title').first()).toHaveValue(
      'For reflection and entertainment',
    );
    await expect(section.getByText('3 of 10 used')).toBeVisible();

    // ---- Consent texts: v1, the same text again (refused in words), then v2 ----
    await openApp(page, '/settings/consent-texts');
    await expect(page.getByText('No consent text yet')).toBeVisible();
    const saveText = async (title: string, body: string, n: number) => {
      await page.getByLabel('Title', { exact: true }).fill(title);
      await page.getByLabel('Text', { exact: true }).fill(body);
      await page.getByRole('button', { name: `Save as version ${n}` }).click();
      const dialog = page.getByRole('dialog', { name: `Save as version ${n}?` });
      await expect(dialog).toContainText('cannot be edited or deleted afterwards');
      await dialog.getByRole('button', { name: `Save version ${n}` }).click();
    };
    await saveText('Consent for export', V1, 1);
    await expect(page.getByText('Version 1 saved.')).toBeVisible();
    const versions = page.getByRole('list', { name: 'Versions of the consent text, newest first' });
    await expect(versions.getByText('v1', { exact: true })).toBeVisible();
    await expect(versions.getByText('Latest')).toBeVisible();

    await saveText('Consent for export', V1, 2);
    await expect(
      page.getByText(
        'This is the same as the latest version. Change the text, or keep using that version.',
      ),
    ).toBeVisible();
    expect((await diary.get<{ items: unknown[] }>('/api/consent-texts')).items).toHaveLength(1);

    await saveText('Consent for export, with withdrawal', V2, 2);
    await expect(page.getByText('Version 2 saved.')).toBeVisible();
    await expect(versions.getByRole('listitem')).toHaveCount(2);
    await expect(versions.getByRole('listitem').first()).toContainText('v2');
    await versions.getByRole('listitem').first().getByText('Text of v2').click();
    await expect(versions.getByRole('listitem').first()).toContainText(V2);

    // ---- A client, made in the form: the contact round-trips on screen and is ciphertext in the database file ----
    await openApp(page, '/clients');
    await expect(page.getByText('No clients yet')).toBeVisible();
    await page.getByRole('link', { name: 'New client' }).first().click();
    await expect(page).toHaveURL(/\/entities\/new\?client=1$/);
    await expect(page.getByRole('switch', { name: 'This is a client' })).toBeChecked();
    await page.getByLabel('Name', { exact: true }).fill('Mira Client');
    const details = page.getByRole('region', { name: 'Client details' });
    await details.getByLabel('Contact').fill(CONTACT);
    await details.getByLabel('Preferred language').fill('en');
    await details.getByLabel('Intake notes').fill(INTAKE);
    await details.getByLabel('Referral source').fill('A friend of the family');
    await details.getByLabel('Review after (months)').fill('1');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page).toHaveURL(/\/entities\/[0-9a-f-]{36}$/);
    const clientId = page.url().split('/').at(-1) as string;
    const facts = page.getByRole('region', { name: 'Client details' });
    await expect(facts).toContainText(CONTACT);
    await expect(facts).toContainText(INTAKE);
    await expect(facts).toContainText('1 month after the last contact');
    // The API answers the owner in clear; the file on disk holds ciphertext only (and the plain intake note, which is the owner's own).
    const stored = await diary.get<{
      entity: { client: { contact: string; purge_after_months: number } };
    }>(`/api/entities/${clientId}`);
    expect(stored.entity.client).toMatchObject({ contact: CONTACT, purge_after_months: 1 });
    const bytes = await dbBytes(server);
    expect(bytes.includes('enc:v1:'), 'the contact is stored as an enc:v1: envelope').toBe(true);
    expect(bytes.includes(CONTACT), 'the plain contact is nowhere in db.sqlite').toBe(false);
    expect(bytes.includes(Buffer.from(CONTACT, 'utf16le')), 'nor as UTF-16').toBe(false);

    // ---- Without consent the client is blocked at the export gate ----
    const probe = await diary.createReading(
      readingBody({ question: 'A probe of the gate', querent: { type: 'entity', id: clientId } }),
    );
    const blocked = await diary.raw('POST', `/api/readings/${probe.reading.id}/exports`, {
      destination: 'clipboard',
    });
    expect(blocked.status()).toBe(409);
    expect(await blocked.json()).toMatchObject({ code: 'CONSENT_REQUIRED' });
    // The same gate for a connected app that may see clients: the reading of a consent-less client is not found.
    const app = await appToken(diary, ['readings:read', 'interpretations:write']);
    const asApp = (id: string) => callTool(server.url, app, 'get_reading', { reading_id: id });
    expect((await asApp(probe.reading.id)).isError).toBe(true);

    // ---- Consent, recorded against a text version and a channel ----
    await openApp(page, `/entities/${clientId}`);
    const consent = page.locator('#consent');
    await expect(page.getByRole('group', { name: 'No consent recorded' })).toBeVisible();
    await consent.getByRole('button', { name: 'Change' }).click();
    await consent.getByRole('radio', { name: 'Agrees to LLM export' }).check();
    await expect(
      consent.getByLabel('Consent text version').locator('option:checked'),
    ).toContainText('Version 2 (latest)');
    await consent.getByRole('button', { name: 'Record consent' }).click();
    await expect(consent.getByText('Choose how the consent was given.')).toBeVisible();
    await consent.getByLabel('How it was given').selectOption({ label: 'In person' });
    await consent.getByRole('button', { name: 'Record consent' }).click();
    await expect(page.getByRole('group', { name: 'Agreed to LLM export' })).toBeVisible();
    await consent.getByRole('button', { name: 'History' }).click();
    await expect(consent.getByRole('list', { name: 'History' })).toContainText(
      /Consent text version 2 · [0-9a-f]{8}/,
    );
    await expect(consent.getByRole('list', { name: 'History' })).toContainText('In person');
    const agreed = await diary.get<{
      consent: { history: { text_version: number; text_hash: string; channel: string }[] };
    }>(`/api/entities/${clientId}`);
    expect(agreed.consent.history[0]).toMatchObject({ text_version: 2, channel: 'in_person' });
    expect(agreed.consent.history[0]?.text_hash).toMatch(/^[0-9a-f]{64}$/);
    const allowed = await diary.raw('POST', `/api/readings/${probe.reading.id}/exports`, {
      destination: 'clipboard',
    });
    expect(allowed.status(), await allowed.text()).toBe(201);
    expect(((await allowed.json()) as { content: string }).content).not.toContain('Mira Client');
    const seen = await asApp(probe.reading.id);
    expect(seen.isError, seen.text).toBe(false);
    expect(seen.text).not.toContain('Mira Client');

    // ---- The text is edited (v3): the client's page and the clients list say it changed since ----
    await diary.send('POST', '/api/consent-texts', {
      title: 'Consent for export, third wording',
      body: `${V2} This now also covers photographs.`,
    });
    await openApp(page, `/entities/${clientId}`);
    await expect(
      page.getByText(
        'The consent text changed since Mira Client accepted version 2 (now version 3).',
      ),
    ).toBeVisible();
    await openApp(page, '/clients');
    const row = page
      .getByRole('list', { name: 'Clients', exact: true })
      .getByRole('listitem')
      .filter({ hasText: 'Mira Client' });
    await expect(row).toContainText('Consent text changed');
    await expect(row).toContainText('Accepted version 2; the latest is version 3.');

    // ---- A session, made in the reading form, for the client ----
    await openApp(page, '/readings/new');
    await expect(page.getByRole('combobox', { name: /^Card for/ })).toBeFocused();
    await page.keyboard.type('star');
    await page.keyboard.press('Enter');
    const kind = page.getByRole('group', { name: 'Kind of entry' });
    await kind.getByRole('radio', { name: 'Session' }).check();
    const fields = page.getByRole('group', { name: 'Session details' });
    await fields.getByRole('combobox', { name: 'Find a client' }).fill('Mira');
    await page.getByRole('option', { name: /Mira Client/ }).click();
    await fields.getByLabel('Length in minutes').fill('50');
    await fields.getByLabel('Fee').fill('1234.50');
    await fields.getByLabel('Currency').fill('eur');
    await fields
      .getByLabel('Booking reference or link')
      .fill('https://booking.example/appointments/4711');
    await fields.getByLabel('Summary for the client').fill(SUMMARY);
    const question = page.getByRole('textbox', { name: 'The question you asked' });
    await question.fill('What does the new year ask of me?');
    await question.press('ControlOrMeta+Enter');
    const sessionId = await savedReadingId(page);
    await expect(page.getByText('Session', { exact: true }).first()).toBeVisible();
    // Lists carry the Session badge too: one badge for one session, none on the plain reading.
    await openApp(page, '/timeline');
    await expect(page.getByText('A probe of the gate')).toBeVisible();
    await expect(page.getByRole('main').getByText('Session', { exact: true })).toHaveCount(1);
    await page.goBack();
    const card = page.getByRole('region', { name: 'Session', exact: true });
    await expect(card).toContainText('50 minutes');
    await expect(card).toContainText(SUMMARY);
    await expect(card.getByRole('link', { name: 'Create a report' })).toBeVisible();
    const made = await diary.get<{
      reading: {
        kind: string;
        querent: { type: string; id: string };
        session: Record<string, unknown>;
      };
    }>(`/api/readings/${sessionId}`);
    expect(made.reading).toMatchObject({
      kind: 'session',
      querent: { type: 'entity', id: clientId },
      session: { duration_min: 50, mode: 'in_person', fee: 1234.5, currency: 'EUR' },
    });

    // A person who is not a client cannot be the querent of a session: the server says so, top-level.
    const stranger = await diary.send<{ id: string }>('POST', '/api/entities', {
      type: 'person',
      name: 'Not A Client',
    });
    const refused = await diary.raw(
      'POST',
      '/api/readings',
      readingBody({
        kind: 'session',
        querent: { type: 'entity', id: stranger.id },
        session: {
          duration_min: 30,
          mode: 'online',
          fee: null,
          currency: null,
          booking_ref: null,
          client_visible_summary: null,
        },
      }),
    );
    expect(refused.status()).toBe(422);
    expect(await refused.json()).toMatchObject({ code: 'SESSION_CLIENT_REQUIRED' });

    // ---- Two agent proposals: one accepted by the person, one left pending (P10) ----
    const acceptedId = await agentInterpretation(diary, server.url, app, sessionId, ACCEPTED);
    await diary.send('POST', `/api/interpretations/${acceptedId}/accept`, {});
    const pendingId = await agentInterpretation(diary, server.url, app, sessionId, PENDING);
    const record = await diary.get<{ interpretations: { id: string; status: string }[] }>(
      `/api/readings/${sessionId}`,
    );
    expect(record.interpretations.map((i) => i.status)).toEqual(['accepted']);
    // P10 at the route: a report cannot take a proposal the person has not accepted.
    const notAccepted = await diary.raw('POST', `/api/readings/${sessionId}/reports`, {
      interpretation_ids: [pendingId],
    });
    expect(notAccepted.status()).toBe(422);
    expect(await notAccepted.json()).toMatchObject({ code: 'INTERPRETATION_NOT_ACCEPTED' });

    // ---- The report builder offers only what was accepted; the report is made and shown ----
    await openApp(page, `/readings/${sessionId}`);
    await page.getByRole('link', { name: 'Create a report' }).click();
    await expect(page).toHaveURL(new RegExp(`/readings/${sessionId}/report$`));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Report for this session' }),
    ).toBeVisible();
    const main = page.getByRole('main');
    await expect(main.getByRole('checkbox', { name: /^Interpretation \d/ })).toHaveCount(1);
    await expect(main).toContainText(ACCEPTED);
    await expect(main).not.toContainText(PENDING);
    // The starter disclaimers start ticked ("Included in reports by default"); the person unticks the third, so two are printed.
    await expect(
      main.getByRole('checkbox', { name: 'For reflection and entertainment' }),
    ).toBeChecked();
    await expect(
      main.getByRole('checkbox', { name: 'No medical, legal or financial advice' }),
    ).toBeChecked();
    await expect(main.getByRole('checkbox', { name: 'Adults only' })).toBeChecked();
    await main.getByRole('checkbox', { name: 'Adults only' }).uncheck();
    await main.getByRole('checkbox', { name: /^Interpretation 1/ }).check();
    await main.getByRole('checkbox', { name: 'Include the fee' }).check();
    await main.getByRole('button', { name: 'Create report' }).click();
    await expect(page).toHaveURL(new RegExp(`/readings/${sessionId}/report/[0-9a-f-]{36}$`));
    const reportId = page.url().split('/').at(-1) as string;
    const report = await diary.get<{
      entity_id: string;
      template_version: number;
      content: {
        client: { name: string };
        summary: string;
        interpretations: { body: string }[];
        disclaimers: { id: string }[];
        session: { fee?: { amount: number; currency: string } };
      };
    }>(`/api/reports/${reportId}`);
    expect(report).toMatchObject({ entity_id: clientId, template_version: 1 });
    expect(report.content.client.name).toBe('Mira Client');
    expect(report.content.summary).toBe(SUMMARY);
    expect(report.content.interpretations).toHaveLength(1);
    expect(report.content.interpretations[0]?.body).toContain(ACCEPTED);
    expect(JSON.stringify(report.content)).not.toContain(PENDING);
    expect(report.content.disclaimers.map((d) => d.id)).toEqual([
      'starter-reflection',
      'starter-no-advice',
    ]);
    expect(report.content.session.fee).toEqual({ amount: 1234.5, currency: 'EUR' });

    // ---- The print view: bare, light paper whatever the scheme, a PDF, and printing records nothing ----
    await expect(page.getByRole('heading', { level: 1, name: /^Mira Client/ })).toBeVisible();
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByText('Prepared by')).toBeVisible();
    await expect(page.getByText('Dr Seshat Practitioner')).toBeVisible();
    await expect(page.getByText(SUMMARY)).toBeVisible();
    await expect(page.getByText(ACCEPTED)).toBeVisible();
    await expect(page.getByText(PENDING)).toHaveCount(0);
    await expect(page.getByText('Adults only')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'No medical, legal or financial advice' }),
    ).toBeVisible();
    await page.emulateMedia({ media: 'screen', colorScheme: 'dark' });
    const paper = () =>
      page.evaluate(() => {
        const sheet = document.querySelector('main.sheet') as HTMLElement;
        const css = getComputedStyle(sheet);
        return {
          bg: css.backgroundColor,
          ink: css.color,
          theme: document.documentElement.dataset.theme,
          bar: getComputedStyle(document.querySelector('.bar') as HTMLElement).display,
          fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        };
      });
    expect(await paper(), 'screen, dark scheme').toMatchObject({
      bg: 'rgb(255, 255, 255)',
      ink: 'rgb(0, 0, 0)',
      theme: 'light',
    });
    await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
    expect(await paper(), 'print, dark scheme').toMatchObject({
      bg: 'rgb(255, 255, 255)',
      ink: 'rgb(0, 0, 0)',
      theme: 'light',
      bar: 'none',
      fits: true,
    });
    const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(8_000);
    await page.emulateMedia({ media: 'screen', colorScheme: 'light' });

    // Print is the browser's: no export record and no audit line is added by pressing it.
    const trail = async () => ({
      audit: (
        await diary.get<{ items: { at: string; kind: string }[] }>(
          `/api/entities/${clientId}/audit`,
        )
      ).items,
      left: (await diary.get<{ left_system: unknown }>(`/api/entities/${clientId}`)).left_system,
    });
    const before = await trail();
    expect(before.audit.map((i) => i.kind)).toContain('report');
    await page.evaluate(() => {
      window.print = () => {};
    });
    await page.getByRole('button', { name: 'Print or save as PDF' }).click();
    expect(await trail()).toEqual(before);

    // ---- The calendar feed carries the session as a bare event: no name, fee, summary or contact ----
    const feed = await diary.send<{ url: string }>('POST', '/api/settings/ics-feed');
    const ics = await diary.request.get(new URL(feed.url, server.url).toString());
    expect(ics.status()).toBe(200);
    const text = (await ics.text()).replace(/\r\n[ \t]/g, '');
    expect(text).toContain('SUMMARY:Seshatlas session');
    expect(text).toContain(`UID:${sessionId}@seshatlas-session`);
    expect(text).toContain(`/readings/${sessionId}`);
    for (const secret of [
      'Mira',
      'Client',
      '1234',
      'EUR',
      'booking.example',
      'slow start',
      'zebra',
      'Quokka',
      ACCEPTED,
      PENDING,
    ])
      expect(text, `the feed leaks "${secret}"`).not.toContain(secret);
  });
});

test.describe('a server without a field key', () => {
  test.use({ serverEnv: { SESHATLAS_FIELD_KEY: '' } });

  test('a contact is refused in words, nothing is saved, and the client saves without it', async ({
    page,
    diary,
  }) => {
    await enableProfessional(diary);
    await openApp(page, '/entities/new?client=1');
    await page.getByLabel('Name', { exact: true }).fill('Keyless Client');
    const details = page.getByRole('region', { name: 'Client details' });
    const contact = details.getByLabel('Contact');
    await contact.fill('keyless@clients.example');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(
      details.getByText(/To save a contact, the server needs SESHATLAS_FIELD_KEY/),
    ).toBeVisible();
    await expect(contact).toBeFocused();
    await expect(page).toHaveURL(/\/entities\/new/);
    expect((await diary.get<{ items: unknown[] }>('/api/entities?is_client=true')).items).toEqual(
      [],
    );

    // Emptied, the rest saves: the contact is never silently kept in plain text.
    await contact.fill('');
    await details.getByLabel('Intake notes').fill('Came by a friend.');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page).toHaveURL(/\/entities\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('region', { name: 'Client details' })).toContainText(
      'Came by a friend.',
    );
  });
});
