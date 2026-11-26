// MM.3c.1: the spellings on the entity form (SPEC 5.9): two labelled inputs for every type, the Hebrew one right to
// left, empty on a new entry whatever the name, a server finding at its own field, accessible in both languages.
import { AppError } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import { goto } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityForm from './EntityForm.svelte';
import { eid, entityView } from './test-fixtures.js';

vi.mock('$app/state', () => import('../llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));

// bet with a dagesh and a sheva, resh with a qamats, aleph, and direction marks (a pointed paste); and without them
const POINTED = '‏בְּרָא‎';
const BARA = 'ברא';

function api(overrides: Handlers = {}) {
  return installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: 'en' }),
    'POST /api/entities': ({ body }) =>
      entityView({ ...body, id: eid(9), pseudonym: 'Person B', birth: null, birth_lunar: null }),
    'PATCH /api/entities/:id': () => clara,
    ...overrides,
  });
}
const clara = entityView({
  name: 'Clara',
  birth: null,
  birth_lunar: null,
  spellings: { latin: 'Klara', hebrew: BARA },
});

beforeEach(() => {
  settingsStore.reset();
  goto.mockClear();
});
afterEach(() => {
  i18n.locale = 'en';
});

const latin = () => screen.getByRole('textbox', { name: /Spelling in Latin letters/ });
const hebrew = () => screen.getByRole('textbox', { name: /Spelling in Hebrew letters/ });

describe('EntityForm: spellings', () => {
  it('shows a section with two labelled inputs, hints linked, the Hebrew one right to left', () => {
    api();
    render(EntityForm);
    expect(screen.getByRole('heading', { name: 'Spelling for counting letters' })).toBeVisible();
    expect(latin()).toHaveAccessibleName('Spelling in Latin letters optional');
    expect(latin()).toHaveAccessibleDescription(/Used only by the numerology and gematria views/);
    expect(latin()).not.toHaveAttribute('dir');
    expect(hebrew()).toHaveAccessibleName('Spelling in Hebrew letters optional');
    expect(hebrew()).toHaveAccessibleDescription(/Points and accents are removed when you save/);
    expect(hebrew()).toHaveAttribute('dir', 'rtl');
    expect(hebrew()).toHaveAttribute('lang', 'he');
  });

  it('is shown for every type', async () => {
    const user = userEvent.setup();
    api();
    render(EntityForm);
    for (const type of ['pet', 'property', 'project', 'event', 'organization', 'other', 'person']) {
      await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), type);
      expect(latin(), type).toBeInTheDocument();
      expect(hebrew(), type).toBeInTheDocument();
    }
  });

  it('starts empty on a new entry, even when a name is typed, and sends none', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Clara Client');
    expect(latin()).toHaveValue('');
    expect(hebrew()).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/entities')).toHaveLength(1));
    // the fake API parses the body, so the server default (null) shows whether or not the key was sent
    expect(fake.callsTo('POST /api/entities')[0]?.input).toMatchObject({
      body: { name: 'Clara Client', spellings: null },
    });
  });

  it('creates with both spellings typed, and saves a pointed paste without its points', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Clara');
    await user.type(latin(), 'Klara');
    await user.click(hebrew());
    await user.paste(POINTED);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/entities')).toHaveLength(1));
    expect(fake.callsTo('POST /api/entities')[0]?.input).toMatchObject({
      body: { spellings: { latin: 'Klara', hebrew: BARA } },
    });
  });

  it('refuses Latin letters in the Hebrew field before it is sent, and says why at the field', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Clara');
    await user.type(hebrew(), 'abc');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(hebrew()).toHaveFocus());
    expect(hebrew()).toBeInvalid();
    expect(hebrew()).toHaveAccessibleDescription(/Use Hebrew letters and spaces only\./);
    expect(latin()).toBeValid();
    expect(fake.callsTo('POST /api/entities')).toHaveLength(0);
  });

  it('puts a server SPELLING_INVALID at its own field, not as an unplaced message', async () => {
    const user = userEvent.setup();
    api({
      'POST /api/entities': () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [{ code: 'SPELLING_INVALID', detail: 'x', pointer: '/body/spellings/latin' }],
        });
      },
    });
    render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Clara');
    await user.type(latin(), 'Klara');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(latin()).toHaveFocus());
    expect(latin()).toHaveAccessibleDescription(
      /Use 1 to 200 characters, with no control characters\./,
    );
    expect(hebrew()).toBeValid();
    expect(within(screen.getByRole('alert')).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('puts a server SPELLING_INVALID at the Hebrew field with the Hebrew message', async () => {
    const user = userEvent.setup();
    api({
      'POST /api/entities': () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [{ code: 'SPELLING_INVALID', detail: 'x', pointer: '/body/spellings/hebrew' }],
        });
      },
    });
    render(EntityForm);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Clara');
    await user.type(hebrew(), BARA);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(hebrew()).toHaveFocus());
    expect(hebrew()).toHaveAccessibleDescription(/Use Hebrew letters and spaces only\./);
    expect(within(screen.getByRole('alert')).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('edits: shows the stored values, sends nothing when untouched, and only spellings when changed', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: clara });
    expect(latin()).toHaveValue('Klara');
    expect(hebrew()).toHaveValue(BARA);
    await user.clear(latin());
    await user.type(latin(), 'Clarah');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(fake.callsTo('PATCH /api/entities/:id')[0]?.input).toEqual({
      params: { id: eid(1) },
      query: undefined,
      body: { spellings: { latin: 'Clarah', hebrew: BARA } },
    });
  });

  it('clears both with null', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: clara });
    await user.clear(latin());
    await user.clear(hebrew());
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(fake.callsTo('PATCH /api/entities/:id')[0]?.input).toEqual({
      params: { id: eid(1) },
      query: undefined,
      body: { spellings: null },
    });
  });

  it('has no axe violations, with values, with errors, and in Chinese', async () => {
    const user = userEvent.setup();
    api();
    const { unmount } = render(EntityForm, { entity: clara });
    expect(await axeViolations()).toEqual([]);
    await user.type(hebrew(), 'x');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(hebrew()).toBeInvalid());
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(EntityForm, { entity: clara });
    expect(screen.getByRole('textbox', { name: /拉丁字母拼写/ })).toHaveAccessibleDescription(
      /不取代姓名/,
    );
    const he = screen.getByRole('textbox', { name: /希伯来字母拼写/ });
    expect(he).toHaveAttribute('dir', 'rtl');
    expect(he).toHaveAccessibleDescription(/元音符号/);
    expect(await axeViolations()).toEqual([]);
  }, 20_000);
});
