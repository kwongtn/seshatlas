import { AppError, type EntityView } from '@seshatlas/core';
import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import { goto } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import EntityForm from './EntityForm.svelte';
import { contextPreview, eid, entityView, lunarToSolar, TZ } from './test-fixtures.js';

vi.mock('$app/state', () => import('../llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));

function api(overrides: Handlers = {}, opts: { lunar?: boolean; locale?: 'en' | 'zh-CN' } = {}) {
  return installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: opts.locale ?? 'en' }),
    'GET /api/context': ({ query }) => contextPreview(query.datetime, query.tz, opts.lunar ?? true),
    'GET /api/birth/lunar-to-solar': ({ query }) => lunarToSolar(query),
    'POST /api/entities': ({ body }) =>
      entityView({
        ...body,
        id: eid(9),
        pseudonym: body.pseudonym ?? 'Person A',
        birth: null,
        birth_lunar: null,
      }),
    ...overrides,
  });
}

beforeEach(() => {
  settingsStore.reset();
  goto.mockClear();
});
afterEach(() => {
  i18n.locale = 'en';
});

async function chooseLunar(user: ReturnType<typeof userEvent.setup>, year: string, month: string) {
  await user.click(screen.getByRole('radio', { name: 'Lunar (农历)' }));
  const y = screen.getByRole('spinbutton', { name: 'Year' });
  await user.clear(y);
  await user.type(y, year);
  await user.selectOptions(screen.getByRole('combobox', { name: 'Month' }), month);
}

describe('EntityForm: create', () => {
  it('saves aliases and a 农历 birth with 闰月, after showing the 公历 day it falls on', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm);
    await waitFor(() => expect(fake.callsTo('GET /api/settings')).toHaveLength(1));

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Alex Tan');
    const alias = screen.getByRole('textbox', { name: 'Aliases' });
    await user.type(alias, 'Alex{Enter}');
    await user.type(alias, '小亚');
    await user.click(screen.getByRole('button', { name: 'Add alias' }));
    await user.type(alias, 'alex{Enter}');
    expect(screen.getByRole('list', { name: 'Aliases' })).toHaveTextContent(/Alex.*小亚/);
    expect(screen.getByText('alex is already an alias')).toBeInTheDocument();

    await chooseLunar(user, '2025', '6');
    // The zone defaults to the one in Settings.
    expect(screen.getByRole('combobox', { name: 'Time zone' })).toHaveValue(TZ);
    await user.click(screen.getByRole('switch', { name: '闰月 (leap month)' }));
    await user.type(screen.getByLabelText('Time'), '09:30');
    expect(
      await screen.findByText(/^= Jul 25, 2025 \(公历\)$/, {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    // One dry-run request per date (it used to be about nine questions to the lunar provider).
    expect(fake.callsTo('GET /api/birth/lunar-to-solar').length).toBeLessThanOrEqual(3);
    expect(fake.callsTo('GET /api/context')).toHaveLength(0);
    expect(fake.callsTo('GET /api/birth/lunar-to-solar').at(-1)?.input).toMatchObject({
      query: { year: 2025, month: 6, day: 1, leap_month: true, tz: TZ },
    });

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/entities')).toHaveLength(1));
    expect(fake.callsTo('POST /api/entities')[0]?.input).toMatchObject({
      body: {
        type: 'person',
        name: 'Alex Tan',
        aliases: ['Alex', '小亚'],
        relationship: null,
        summary: '',
        privacy_class: 'private',
        is_client: false,
        gender: null,
        birth: {
          calendar: 'lunar',
          lunar: { year: 2025, month: 6, day: 1, leap_month: true },
          time: '09:30',
          tz: TZ,
          time_known: 'exact',
        },
      },
    });
    expect(fake.callsTo('POST /api/entities')[0]?.input).not.toHaveProperty('body.pseudonym');
    await waitFor(() => expect(goto).toHaveBeenCalledWith(`/entities/${eid(9)}`));
  });

  it('shows the live 农历 date of a 公历 date', async () => {
    const user = userEvent.setup();
    api();
    render(EntityForm);
    await user.click(screen.getByRole('radio', { name: 'Solar (公历)' }));
    await user.type(screen.getByLabelText('Date'), '2025-07-25');
    expect(
      await screen.findByText('农历 2025年闰六月初一 · 乙巳年', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    // Date only hides the time.
    expect(screen.getByLabelText('Time')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Date only' }));
    expect(screen.queryByLabelText('Time')).not.toBeInTheDocument();
  });

  it('explains an impossible 农历 date, and shows the server’s refusal at the field', async () => {
    const user = userEvent.setup();
    const fake = api({
      'POST /api/entities': () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [
            { code: 'LUNAR_DATE_INVALID', detail: 'No leap month 5', pointer: '/body/birth/lunar' },
          ],
        });
      },
    });
    render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Mei');
    await chooseLunar(user, '2025', '5');
    await user.click(screen.getByRole('switch', { name: '闰月 (leap month)' }));
    expect(
      await screen.findByText(/^2025年闰五月初一 is not in the calendar/, {}, { timeout: 4000 }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('Time'), '08:00');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const year = screen.getByRole('spinbutton', { name: 'Year' });
    await waitFor(() => expect(year).toHaveFocus());
    expect(year).toHaveAccessibleDescription(/This 农历 date does not exist/);
    expect(fake.callsTo('POST /api/entities')).toHaveLength(1);
  });

  it('converts a 农历 date even when the lunar provider is off, in one request', async () => {
    const user = userEvent.setup();
    const fake = api({}, { lunar: false });
    render(EntityForm);
    await chooseLunar(user, '2025', '6');
    expect(
      await screen.findByText(/^= Jun 25, 2025 \(公历\)$/, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(fake.callsTo('GET /api/birth/lunar-to-solar').length).toBeLessThanOrEqual(2);
  });

  it('still says the 公历 date’s 农历 date is worked out on save when the provider is off', async () => {
    const user = userEvent.setup();
    api({}, { lunar: false });
    render(EntityForm);
    await user.click(screen.getByRole('radio', { name: 'Solar (公历)' }));
    await user.type(screen.getByLabelText('Date'), '2025-07-25');
    expect(
      await screen.findByText(/worked out when you save/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
  });

  it('puts a taken pseudonym, and one that is a name, at the pseudonym field', async () => {
    const user = userEvent.setup();
    let calls = 0;
    api({
      'POST /api/entities': () => {
        calls += 1;
        if (calls === 1) throw new AppError('PSEUDONYM_TAKEN');
        throw new AppError('VALIDATION_FAILED', {
          errors: [{ code: 'PSEUDONYM_IS_NAME', detail: 'x', pointer: '/body/pseudonym' }],
        });
      },
    });
    render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Clara Client');
    const pseudonym = screen.getByRole('textbox', { name: /Pseudonym/ });
    await user.type(pseudonym, 'Person B');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(pseudonym).toHaveFocus());
    expect(pseudonym).toHaveAccessibleDescription(/Another entry already uses this pseudonym/);
    expect(screen.getByRole('alert')).toHaveTextContent('One field needs your attention.');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(pseudonym).toHaveAccessibleDescription(/cannot be the name or an alias/),
    );
  });

  it('checks the name and the coordinates before sending', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm);
    await user.click(screen.getByRole('radio', { name: 'Solar (公历)' }));
    await user.type(screen.getByLabelText('Date'), '1995-03-02');
    await user.type(screen.getByLabelText('Time'), '09:40');
    await user.type(screen.getByRole('spinbutton', { name: /Latitude/ }), '3.139');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const name = screen.getByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAccessibleDescription('Enter a name.');
    expect(screen.getByRole('spinbutton', { name: /Longitude/ })).toHaveAccessibleDescription(
      /both latitude and longitude, or neither/,
    );
    expect(fake.callsTo('POST /api/entities')).toHaveLength(0);
  });

  it('has no axe violations, in English and Chinese', async () => {
    const user = userEvent.setup();
    api();
    const { unmount } = render(EntityForm);
    await user.click(screen.getByRole('radio', { name: 'Lunar (农历)' }));
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(EntityForm);
    await user.click(screen.getByRole('radio', { name: '公历' }));
    expect(screen.getByRole('button', { name: '添加别名' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  }, 20_000);
});

describe('EntityForm: edit', () => {
  const lunarEntity = (): EntityView => entityView({ relationship: 'colleague' });

  it('opens a 农历 entry as entered, shows both stored dates, and sends only what changed', async () => {
    const user = userEvent.setup();
    const fake = api({
      'PATCH /api/entities/:id': () => lunarEntity(),
    });
    render(EntityForm, { entity: lunarEntity() });
    expect(screen.getByRole('radio', { name: 'Lunar (农历)' })).toBeChecked();
    expect(screen.getByRole('spinbutton', { name: 'Year' })).toHaveValue(2025);
    expect(screen.getByRole('combobox', { name: 'Month' })).toHaveValue('6');
    expect(screen.getByRole('switch', { name: '闰月 (leap month)' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByLabelText('Time')).toHaveValue('09:30');
    expect(screen.getByRole('textbox', { name: 'Pseudonym' })).toHaveValue('Person A');
    const stored = screen.getByText('Stored now').parentElement as HTMLElement;
    expect(stored).toHaveTextContent('July 25, 2025');
    expect(stored).toHaveTextContent('2025年闰六月初一');
    expect(
      await screen.findByText(/^= Jul 25, 2025 \(公历\)$/, {}, { timeout: 4000 }),
    ).toBeInTheDocument();

    const relationship = screen.getByRole('textbox', { name: /Relationship/ });
    await user.clear(relationship);
    await user.type(relationship, 'friend');
    await user.click(screen.getByRole('button', { name: 'Remove 小亚' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(fake.callsTo('PATCH /api/entities/:id')[0]?.input).toEqual({
      params: { id: eid(1) },
      query: undefined,
      body: { relationship: 'friend', aliases: ['Alex'] },
    });
  });

  it('keeps the grade and the source of an Adopt in the PATCH body when another birth field changes', async () => {
    const user = userEvent.setup();
    const rectified = entityView({
      birth: {
        datetime: '2025-07-25T09:30:00+08:00',
        tz: TZ,
        time_known: 'approximate',
        calendar: 'solar',
        source: 'rectified (MRE case c1, window 1-2, 2026-11-12)',
        reliability: 'C',
      },
      birth_lunar: null,
    });
    const fake = api({ 'PATCH /api/entities/:id': () => rectified });
    render(EntityForm, { entity: rectified });
    // Read only: shown with its words, not an input.
    expect(await screen.findByText('Reliability grade')).toBeInTheDocument();
    expect(screen.getByText(/Editing the birth data keeps this grade/)).toBeInTheDocument();
    expect(screen.getByText(/Written by Reverse engineer/)).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /Place name/ }), 'Kuala Lumpur');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(fake.callsTo('PATCH /api/entities/:id')[0]?.input).toMatchObject({
      body: {
        birth: {
          reliability: 'C',
          source: 'rectified (MRE case c1, window 1-2, 2026-11-12)',
          time_known: 'approximate',
          location: { name: 'Kuala Lumpur' },
        },
      },
    });
  });

  it('refuses an empty pseudonym on edit', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: lunarEntity() });
    const pseudonym = screen.getByRole('textbox', { name: 'Pseudonym' });
    await user.clear(pseudonym);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(pseudonym).toHaveFocus());
    expect(pseudonym).toHaveAccessibleDescription(/Enter a pseudonym/);
    expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(0);
  });
});

describe('EntityForm: suggested aliases', () => {
  const chip = (alias: string) => screen.queryByRole('button', { name: `Add alias ${alias}` });
  const why = /Redaction only knows names and aliases\. Add the short forms/;

  it('offers the first name and initials as chips, adds only on click, then the chip goes away', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm);
    expect(chip('Alex')).toBeNull();
    expect(screen.queryByText(why)).toBeNull();

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Alex Tan');
    expect(chip('Alex')).toBeInTheDocument();
    expect(chip('AT')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Suggested aliases' })).toBeInTheDocument();
    // Nothing was added by typing the name.
    expect(screen.queryByRole('list', { name: 'Aliases' })).toBeNull();
    expect(chip('AT')).toHaveAccessibleDescription(why);
    expect(
      screen.getByText(
        /Aliases of two or three capital letters such as “AT” are matched case-sensitively/,
      ),
    ).toBeInTheDocument();

    await user.click(chip('AT') as HTMLElement);
    expect(chip('AT')).toBeNull();
    expect(screen.getByRole('list', { name: 'Aliases' })).toHaveTextContent('AT');
    expect(screen.getByRole('status')).toHaveTextContent('Added alias AT');
    expect(screen.getByRole('textbox', { name: 'Aliases' })).toHaveFocus();
    // The capitals note goes with the initials chip.
    expect(screen.queryByText(/case-sensitively/)).toBeNull();

    await user.click(chip('Alex') as HTMLElement);
    expect(screen.queryByRole('list', { name: 'Suggested aliases' })).toBeNull();
    expect(screen.queryByText(why)).toBeNull();
    expect(screen.getByRole('list', { name: 'Aliases' })).toHaveTextContent(/AT.*Alex/);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/entities')).toHaveLength(1));
    expect(fake.callsTo('POST /api/entities')[0]?.input).toMatchObject({
      body: { name: 'Alex Tan', aliases: ['AT', 'Alex'] },
    });
  });

  it('says nothing about case for initials of four or more letters (those match in any case)', async () => {
    const user = userEvent.setup();
    api();
    render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Mary Jane Watson Smith');
    expect(chip('MJWS')).toBeInTheDocument();
    expect(screen.queryByText(/case-sensitively/)).toBeNull();
  });

  it('follows the name, skips what is already an alias, and offers nothing for a single word', async () => {
    const user = userEvent.setup();
    api();
    render(EntityForm);
    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.type(name, 'Alex');
    expect(screen.queryByRole('list', { name: 'Suggested aliases' })).toBeNull();
    await user.type(name, ' Tan');
    expect(chip('AT')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Aliases' }), 'alex{Enter}');
    expect(chip('Alex')).toBeNull();
    expect(chip('AT')).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, '王小明');
    expect(screen.queryByRole('list', { name: 'Suggested aliases' })).toBeNull();
  });

  it('offers nothing for a thing or an organisation, and again when it is a person', async () => {
    const user = userEvent.setup();
    api();
    render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Alex Tan');
    const type = screen.getByRole('combobox', { name: 'Type' });
    for (const other of ['organization', 'property', 'pet']) {
      await user.selectOptions(type, other);
      expect(screen.queryByRole('list', { name: 'Suggested aliases' })).toBeNull();
    }
    await user.selectOptions(type, 'person');
    expect(chip('AT')).toBeInTheDocument();
  });

  it('suggests only what is missing when editing', () => {
    api();
    render(EntityForm, { entity: entityView() });
    expect(chip('Alex')).toBeNull();
    expect(chip('AT')).toBeInTheDocument();
  });

  it('has no axe violations with chips showing, in English and Chinese', async () => {
    const user = userEvent.setup();
    api();
    const { unmount } = render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Alex Tan');
    expect(chip('AT')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    unmount();

    i18n.locale = 'zh-CN';
    render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: '名字' }), 'Alex Tan');
    const at = screen.getByRole('button', { name: '添加别名 AT' });
    expect(at).toHaveAccessibleDescription(/^脱敏只认得名字和别名/);
    expect(screen.getByRole('list', { name: '建议的别名' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('EntityForm: in exports (ADR-0024)', () => {
  const consentCalls = (fake: ReturnType<typeof api>) =>
    fake.callsTo('POST /api/entities/:id/consent');
  const consentHandler = {
    'POST /api/entities/:id/consent': () => ({
      status: 'granted' as const,
      export_allowed: true,
      redaction_min: 'pseudonymize' as const,
      history: [],
    }),
  };

  it('starts a new entry at the Settings default and records it as the entry’s choice', async () => {
    const user = userEvent.setup();
    const fake = api({
      ...consentHandler,
      'GET /api/settings': () => settings({ default_entity_redaction: 'pseudonymize' }),
    });
    render(EntityForm);
    const pseudonymize = await screen.findByRole('radio', { name: 'Use a pseudonym' });
    await waitFor(() => expect(pseudonymize).toBeChecked());
    expect(screen.getByRole('radio', { name: 'Show the real name' })).not.toBeChecked();
    expect(pseudonymize).toHaveAccessibleDescription(/become “Person A”/);
    expect(screen.getByRole('radio', { name: 'Remove' })).toHaveAccessibleDescription(/role word/);

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Mei');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(consentCalls(fake)).toHaveLength(1));
    expect(consentCalls(fake)[0]?.input).toMatchObject({
      params: { id: eid(9) },
      body: { llm_export: true, redaction_min: 'pseudonymize' },
    });
    await waitFor(() => expect(goto).toHaveBeenCalledWith(`/entities/${eid(9)}`));
  });

  it('records nothing when the entry keeps showing the real name', async () => {
    const user = userEvent.setup();
    const fake = api(consentHandler);
    render(EntityForm);
    expect(await screen.findByRole('radio', { name: 'Show the real name' })).toBeChecked();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Mei');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(goto).toHaveBeenCalled());
    expect(consentCalls(fake)).toHaveLength(0);
  });

  it('lets the person override the default, and hides the choice for a client', async () => {
    const user = userEvent.setup();
    const fake = api({
      ...consentHandler,
      'GET /api/settings': () => settings({ default_entity_redaction: 'pseudonymize' }),
    });
    render(EntityForm);
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Use a pseudonym' })).toBeChecked(),
    );
    await user.click(screen.getByRole('radio', { name: 'Show the real name' }));
    await user.click(screen.getByRole('switch', { name: 'This is a client' }));
    expect(screen.queryByRole('radio', { name: 'Remove' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'This is a client' }));
    expect(screen.getByRole('radio', { name: 'Show the real name' })).toBeChecked();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Mei');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(goto).toHaveBeenCalled());
    // Real name is what a new entry without a record already is: nothing to write.
    expect(consentCalls(fake)).toHaveLength(0);
  });

  const stripped = () =>
    entityView({
      consent: {
        llm_export: true,
        redaction_min: 'strip',
        recorded_at: '2026-10-31T17:48:00+08:00',
      },
    });

  it('opens an existing entry at what is recorded and writes nothing when it is unchanged', async () => {
    const user = userEvent.setup();
    const fake = api({ ...consentHandler, 'PATCH /api/entities/:id': () => stripped() });
    render(EntityForm, { entity: stripped() });
    expect(screen.getByRole('radio', { name: 'Remove' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(goto).toHaveBeenCalled());
    expect(consentCalls(fake)).toHaveLength(0);
  });

  it('writes a new record, keeping the person’s answer, when the choice changes', async () => {
    const user = userEvent.setup();
    const fake = api({ ...consentHandler, 'PATCH /api/entities/:id': () => stripped() });
    render(EntityForm, { entity: stripped() });
    await user.click(screen.getByRole('radio', { name: 'Show the real name' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(consentCalls(fake)).toHaveLength(1));
    expect(consentCalls(fake)[0]?.input).toMatchObject({
      params: { id: eid(1) },
      body: { llm_export: true, redaction_min: 'none' },
    });
  });

  it('keeps the entry saved and says so when the choice could not be recorded', async () => {
    const user = userEvent.setup();
    api({
      'POST /api/entities/:id/consent': () => {
        throw new AppError('INTERNAL');
      },
      'GET /api/settings': () => settings({ default_entity_redaction: 'strip' }),
    });
    render(EntityForm);
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Remove' })).toBeChecked());
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Mei');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(goto).toHaveBeenCalledWith(`/entities/${eid(9)}`));
    expect(toasts.items.some((x) => /not recorded/.test(x.message))).toBe(true);
  });

  it('has no axe violations with the choice, in English and Chinese', async () => {
    api();
    const { unmount } = render(EntityForm);
    expect(await screen.findByRole('radio', { name: 'Show the real name' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(EntityForm);
    expect(await screen.findByRole('radio', { name: '显示真实姓名' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
