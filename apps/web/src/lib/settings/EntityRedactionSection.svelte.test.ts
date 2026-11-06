// The Settings default for how a new person or thing appears in exports (ADR-0024).
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import EntityRedactionSection from './EntityRedactionSection.svelte';

afterEach(() => {
  i18n.locale = 'en';
});

async function withSettings(initial = fx.settings()) {
  let stored = initial;
  const api = installFakeApi({
    'GET /api/settings': () => stored,
    'PUT /api/settings': ({ body }) => {
      stored = { ...stored, ...body, updated_at: '2026-10-31T17:48:00+08:00' };
      return stored;
    },
  });
  await settings.load(true);
  return api;
}

describe('EntityRedactionSection', () => {
  it('shows the default, explains each choice and saves it with the whole document', async () => {
    const api = await withSettings();
    render(EntityRedactionSection);
    const user = userEvent.setup({ delay: null });
    const region = within(screen.getByRole('region', { name: 'New people in exports' }));
    const select = region.getByRole('combobox', { name: 'A new entry appears in exports as' });
    expect(select).toHaveValue('none');
    expect(select).toHaveAccessibleDescription(/as you wrote them/);

    await user.selectOptions(select, 'pseudonymize');
    expect(select).toHaveAccessibleDescription(/become the entry’s pseudonym/);
    await user.click(screen.getByRole('button', { name: /Save.*New people in exports/ }));
    const call = api.callsTo('PUT /api/settings').at(-1);
    expect(call?.input).toMatchObject({
      body: {
        default_entity_redaction: 'pseudonymize',
        redaction_defaults: { clipboard: 'none', file: 'none' },
      },
    });
    await waitFor(() => expect(settings.current?.default_entity_redaction).toBe('pseudonymize'));
  });

  it('opens at what is stored and has no axe violations, in English and Chinese', async () => {
    await withSettings(fx.settings({ default_entity_redaction: 'strip' }));
    const { unmount } = render(EntityRedactionSection);
    expect(screen.getByRole('combobox', { name: 'A new entry appears in exports as' })).toHaveValue(
      'strip',
    );
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(EntityRedactionSection);
    expect(screen.getByRole('combobox', { name: '新条目在导出中显示为' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
