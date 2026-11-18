// The consent flow of a client while Professional is on (M9, slice W1a): the consent text version and the channel
// are asked for and sent together with an agreement, the changed-text notice, and the history lines. With Professional
// off, or for a person who is not a client, the form is the one it always was.
import type { ConsentTextView, EntityConsentState, EntityView } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { i18n, loadArea } from '../i18n/index.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import ExportsCard from './ExportsCard.svelte';
import { AT, entityDetail, entityView, TZ } from './test-fixtures.js';

vi.mock('$app/state', () => import('../llm/test-fixtures.svelte.js'));

const PRO = { enabled: true, practitioner_name: null, disclaimers: [] };
const HASH = 'a1b2c3d4'.padEnd(64, 'e');
const text = (version: number, title: string, body: string): ConsentTextView => ({
  id: `0192f3b2-7c1e-7f00-8000-${String(version).padStart(12, '0')}`,
  version,
  title,
  body,
  text_hash: HASH,
  created_at: AT,
});
const TEXTS = [
  text(2, 'Consent v2', 'Second wording.\nSecond line.'),
  text(1, 'Consent v1', 'First wording.'),
];
const client = () => entityView({ is_client: true });

interface Opts {
  pro?: boolean;
  texts?: ConsentTextView[];
  entity?: EntityView;
  state?: Partial<EntityConsentState>;
  readonly?: boolean;
}

async function setup(o: Opts = {}) {
  const entity = o.entity ?? client();
  const onrecorded = vi.fn();
  const fake = installFakeApi({
    'GET /api/settings': () =>
      settings({
        ui_locale: i18n.locale as 'en',
        ...(o.pro === false ? {} : { professional: PRO }),
      }),
    'GET /api/consent-texts': () => ({ items: o.texts ?? TEXTS }),
    'POST /api/entities/:id/consent': () => entityDetail(entity).consent,
  });
  await settingsStore.load();
  render(ExportsCard, {
    entity,
    consent: { ...entityDetail(entity).consent, ...o.state },
    tz: TZ,
    readonly: o.readonly ?? false,
    onrecorded,
  });
  return { fake, onrecorded, user: userEvent.setup() };
}

const posted = (fake: Awaited<ReturnType<typeof setup>>['fake']) =>
  fake.callsTo('POST /api/entities/:id/consent');

beforeAll(() => loadArea('professional'));
beforeEach(() => {
  settingsStore.reset();
  toasts.clear();
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('ExportsCard: consent of a client, Professional on', () => {
  it('asks for the text version (the latest chosen, its text readable) and the channel, and sends both', async () => {
    const { fake, user } = await setup();
    await user.click(screen.getByRole('button', { name: 'Change' }));
    const version = await screen.findByRole('combobox', { name: /Consent text version/ });
    expect(
      within(version)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Version 2 (latest): Consent v2', 'Version 1: Consent v1']);
    expect(version).toHaveValue('2');

    // The chosen text is one click away, as written.
    await user.click(screen.getByText('Read this version'));
    expect(screen.getByText(/Second wording\./)).toBeVisible();
    await user.selectOptions(version, '1');
    expect(screen.getByText('First wording.')).toBeVisible();
    await user.selectOptions(version, '2');

    await user.selectOptions(
      screen.getByRole('combobox', { name: /How it was given/ }),
      'In person',
    );
    await user.click(screen.getByRole('button', { name: 'Record consent' }));
    await waitFor(() => expect(posted(fake)).toHaveLength(1));
    expect(posted(fake)[0]?.input).toMatchObject({
      body: {
        llm_export: true,
        redaction_min: 'pseudonymize',
        text_version: 2,
        channel: 'in_person',
      },
    });
  });

  it('will not record an agreement without a channel, and says where', async () => {
    const { fake, user } = await setup();
    await user.click(screen.getByRole('button', { name: 'Change' }));
    await screen.findByRole('combobox', { name: /Consent text version/ });
    await user.click(screen.getByRole('button', { name: 'Record consent' }));
    expect(await screen.findByText('Choose how the consent was given.')).toBeVisible();
    expect(screen.getByRole('combobox', { name: /How it was given/ })).toHaveFocus();
    expect(posted(fake)).toHaveLength(0);
  });

  it('sends the version and channel only with an agreement, so a refusal is recorded as before', async () => {
    const { fake, user } = await setup();
    await user.click(screen.getByRole('button', { name: 'Change' }));
    await screen.findByRole('combobox', { name: /Consent text version/ });
    await user.click(screen.getByRole('radio', { name: 'Does not agree' }));
    expect(
      screen.queryByRole('combobox', { name: /Consent text version/ }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Record consent' }));
    await waitFor(() => expect(posted(fake)).toHaveLength(1));
    expect(posted(fake)[0]?.input).toMatchObject({ body: { llm_export: false } });
    expect(posted(fake)[0]?.input).not.toHaveProperty('body.text_version');
    expect(posted(fake)[0]?.input).not.toHaveProperty('body.channel');
  });

  it('with no text written, says so with a link, and blocks only an agreement', async () => {
    const { fake, user } = await setup({ texts: [] });
    await user.click(screen.getByRole('button', { name: 'Change' }));
    const note = await screen.findByText(/No consent text is written yet/);
    expect(within(note).getByRole('link', { name: 'Write the consent text' })).toHaveAttribute(
      'href',
      '/settings/consent-texts',
    );
    const record = screen.getByRole('button', { name: 'Record consent' });
    expect(record).toBeDisabled();
    expect(record).toHaveAccessibleDescription(/No consent text is written yet/);
    await user.click(screen.getByRole('radio', { name: 'Does not agree' }));
    expect(screen.getByRole('button', { name: 'Record consent' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Record consent' }));
    await waitFor(() => expect(posted(fake)).toHaveLength(1));
  });

  it('when the texts cannot be loaded, says so and holds an agreement back, with a way to try again', async () => {
    let failing = true;
    const entity = client();
    const fake = installFakeApi({
      'GET /api/settings': () => settings({ professional: PRO }),
      'GET /api/consent-texts': () => {
        if (failing) throw new Error('boom');
        return { items: TEXTS };
      },
      'POST /api/entities/:id/consent': () => entityDetail(entity).consent,
    });
    await settingsStore.load();
    render(ExportsCard, {
      entity,
      consent: entityDetail(entity).consent,
      tz: TZ,
      onrecorded: vi.fn(),
    });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Change' }));
    const alert = await screen.findByText('The consent texts could not be loaded.');
    expect(screen.getByRole('button', { name: 'Record consent' })).toBeDisabled();
    failing = false;
    await user.click(
      within(alert.closest('p') as HTMLElement).getByRole('button', { name: 'Try again' }),
    );
    expect(await screen.findByRole('combobox', { name: /Consent text version/ })).toHaveValue('2');
    expect(screen.getByRole('button', { name: 'Record consent' })).toBeEnabled();
    expect(fake.callsTo('GET /api/consent-texts')).toHaveLength(2);
  });

  it('says the text changed, still counts the old consent, and records again on the latest version', async () => {
    const { fake, user } = await setup({
      entity: entityView({
        is_client: true,
        consent: { llm_export: true, redaction_min: 'pseudonymize' },
      }),
      state: {
        status: 'granted',
        export_allowed: true,
        current_text_version: 2,
        text_changed: true,
        history: [
          {
            id: '0192f3b2-7c1e-7a00-8000-000000000b01',
            llm_export: true,
            redaction_min: 'pseudonymize',
            recorded_at: AT,
            note: null,
            text_version: 1,
            text_hash: HASH,
            channel: 'email',
            created_at: AT,
          },
        ],
      },
    });
    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent(
      'The consent text changed since Alex Tan accepted version 1 (now version 2). Their consent still counts',
    );
    await user.click(within(notice).getByRole('button', { name: 'Record consent again' }));
    expect(screen.getByRole('button', { name: 'Change' })).toHaveAttribute('aria-expanded', 'true');
    const version = await screen.findByRole('combobox', { name: /Consent text version/ });
    expect(version).toHaveValue('2');
    expect(screen.getByRole('radio', { name: 'Agrees to LLM export' })).toBeChecked();
    // Asking again does not toggle the panel shut.
    await user.click(within(notice).getByRole('button', { name: 'Record consent again' }));
    expect(screen.getByRole('button', { name: 'Change' })).toHaveAttribute('aria-expanded', 'true');

    // History: version, a short fingerprint and the channel.
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(screen.getByRole('list', { name: 'History' })).toHaveTextContent(
      'Consent text version 1 · a1b2c3d4 · By email',
    );
    expect(posted(fake)).toHaveLength(0);
  });

  it('shows no notice when the text did not change, and none in the trash', async () => {
    await setup({ state: { current_text_version: 2, text_changed: false } });
    expect(screen.queryByText(/The consent text changed/)).not.toBeInTheDocument();
  });

  it('has no Record again button in the trash', async () => {
    await setup({
      readonly: true,
      state: {
        current_text_version: 2,
        text_changed: true,
        history: [
          {
            id: '0192f3b2-7c1e-7a00-8000-000000000b01',
            llm_export: true,
            redaction_min: 'pseudonymize',
            recorded_at: AT,
            note: null,
            text_version: 1,
            text_hash: HASH,
            channel: null,
            created_at: AT,
          },
        ],
      },
    });
    expect(screen.getByText(/The consent text changed/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Record consent again' })).not.toBeInTheDocument();
  });

  it('reads in Chinese and has no axe violations', async () => {
    i18n.locale = 'zh-CN';
    const { user } = await setup({
      state: {
        current_text_version: 2,
        text_changed: true,
        history: [
          {
            id: '0192f3b2-7c1e-7a00-8000-000000000b01',
            llm_export: true,
            redaction_min: 'pseudonymize',
            recorded_at: AT,
            note: null,
            text_version: 1,
            text_hash: HASH,
            channel: 'paper',
            created_at: AT,
          },
        ],
      },
    });
    expect(screen.getByText(/同意文本已更新（现为第 2 版）/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: '更改' }));
    expect(await screen.findByRole('combobox', { name: /同意文本版本/ })).toBeVisible();
    expect(screen.getByRole('combobox', { name: /同意的方式/ })).toBeVisible();
    expect(await axeViolations()).toEqual([]);
    await user.click(screen.getByRole('button', { name: '历史' }));
    expect(screen.getByRole('list', { name: '历史' })).toHaveTextContent(
      '同意文本第 1 版 · a1b2c3d4 · 纸质',
    );
  });
});

describe('ExportsCard: nothing new when it is not asked for', () => {
  it('Professional off: the form of a client is the one it always was', async () => {
    const { fake, user } = await setup({ pro: false });
    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByRole('form', { name: 'Record what they said' })).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: /Consent text version/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /How it was given/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Record consent' }));
    await waitFor(() => expect(posted(fake)).toHaveLength(1));
    expect(posted(fake)[0]?.input).not.toHaveProperty('body.text_version');
    expect(posted(fake)[0]?.input).not.toHaveProperty('body.channel');
    expect(fake.callsTo('GET /api/consent-texts')).toHaveLength(0);
  });

  it('Professional on, not a client: the form is unchanged and no text is fetched', async () => {
    const { fake, user } = await setup({ entity: entityView() });
    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(
      screen.queryByRole('combobox', { name: /Consent text version/ }),
    ).not.toBeInTheDocument();
    expect(fake.callsTo('GET /api/consent-texts')).toHaveLength(0);
  });
});
