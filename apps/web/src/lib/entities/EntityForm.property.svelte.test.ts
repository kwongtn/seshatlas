// MM.7.1: the facts of a property on the entity form (SPEC 5.9): shown only for the type Property, a number input and a
// period select with no default, a hint that nothing is corrected for magnetic declination, accessible in both languages.
import { AppError } from '@seshatlas/core';
import { render, screen, waitFor } from '@testing-library/svelte';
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

function api(overrides: Handlers = {}) {
  return installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: 'en' }),
    'POST /api/entities': ({ body }) =>
      entityView({ ...body, id: eid(9), pseudonym: 'Property A', birth: null, birth_lunar: null }),
    'PATCH /api/entities/:id': () => house(null),
    ...overrides,
  });
}
const house = (property: { facing_degrees?: number; period?: number } | null) =>
  entityView({ type: 'property', name: 'The flat', birth: null, birth_lunar: null, property });

beforeEach(() => {
  settingsStore.reset();
  goto.mockClear();
});
afterEach(() => {
  i18n.locale = 'en';
});

const facing = () => screen.getByRole('spinbutton', { name: /Facing in degrees/ });
const period = () => screen.getByRole('combobox', { name: /Period/ });

describe('EntityForm: property facts', () => {
  it('shows the section only for the type Property, empty, with the compass hint', async () => {
    const user = userEvent.setup();
    api();
    render(EntityForm);
    expect(screen.queryByRole('spinbutton', { name: /Facing/ })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'property');
    expect(facing()).toHaveValue(null);
    expect(facing()).toHaveAccessibleName(
      'Facing in degrees (as measured with a compass) optional',
    );
    expect(facing()).toHaveAccessibleDescription(/magnetic declination/);
    expect(period()).toHaveValue('');
    expect(screen.getByRole('option', { name: 'Not set' })).toBeInTheDocument();
    expect(screen.getAllByRole('option', { name: /^[1-9]$/ })).toHaveLength(9);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'person');
    expect(screen.queryByRole('spinbutton', { name: /Facing/ })).not.toBeInTheDocument();
  });

  it('creates with the facts typed, and sends none for a person', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'property');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'The flat');
    await user.type(facing(), '123.456');
    await user.selectOptions(period(), '8');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/entities')).toHaveLength(1));
    expect(fake.callsTo('POST /api/entities')[0]?.input).toMatchObject({
      body: { type: 'property', property: { facing_degrees: 123.456, period: 8 } },
    });
  });

  it('refuses 360 before it is sent, and says why at the field', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'property');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'The flat');
    await user.type(facing(), '360');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(facing()).toHaveFocus());
    expect(facing()).toHaveAccessibleDescription(/0 up to but not including 360/);
    expect(fake.callsTo('POST /api/entities')).toHaveLength(0);
  });

  it('puts a server FACING_INVALID at the facing field', async () => {
    const user = userEvent.setup();
    api({
      'POST /api/entities': () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [
            { code: 'FACING_INVALID', detail: 'x', pointer: '/body/property/facing_degrees' },
          ],
        });
      },
    });
    render(EntityForm);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'property');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'The flat');
    await user.type(facing(), '90');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(facing()).toHaveFocus());
    expect(facing()).toHaveAccessibleDescription(/0 up to but not including 360/);
  });

  it('edits: shows the stored facts, sends only what changed, and null when both are cleared', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: house({ facing_degrees: 200, period: 7 }) });
    expect(facing()).toHaveValue(200);
    expect(period()).toHaveValue('7');
    await user.selectOptions(period(), '8');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(fake.callsTo('PATCH /api/entities/:id')[0]?.input).toMatchObject({
      body: { property: { facing_degrees: 200, period: 8 } },
    });
  });

  it('clears both facts with null', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: house({ facing_degrees: 200, period: 7 }) });
    await user.clear(facing());
    await user.selectOptions(period(), '');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    // nothing else is sent with it
    expect(fake.callsTo('PATCH /api/entities/:id')[0]?.input).toEqual({
      params: { id: eid(1) },
      query: undefined,
      body: { property: null },
    });
  });

  it('has no axe violations with the section shown, in English and Chinese', async () => {
    const user = userEvent.setup();
    api();
    const { unmount } = render(EntityForm, { entity: house({ facing_degrees: 200, period: 7 }) });
    expect(await axeViolations()).toEqual([]);
    await user.type(facing(), '1');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(EntityForm, { entity: house(null) });
    expect(screen.getByRole('spinbutton', { name: /朝向/ })).toHaveAccessibleDescription(/磁偏角/);
    expect(await axeViolations()).toEqual([]);
  }, 20_000);
});
