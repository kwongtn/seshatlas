import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import Setup from './Setup.svelte';

const PASS = 'lantern copper river morning';

beforeEach(() => session.reset());

// MU.1b: the first-run screen is the same for a person. The server derives the username; the form never asks for one.
describe('Setup, first run', () => {
  it.each([
    [true, ['name', 'passphrase', 'setup_code', 'tz', 'ui_locale']],
    [false, ['name', 'passphrase', 'tz', 'ui_locale']],
  ])(
    'posts exactly the fields it posted before (setup code required: %s)',
    async (needsCode, keys) => {
      session.set({
        state: 'needs_setup',
        csrf_token: 'pre-session-csrf-token-000000',
        setup_code_required: needsCode,
      });
      const fake = installFakeApi({ 'POST /api/setup': () => loggedIn });
      render(Setup);
      expect(screen.queryByLabelText(/username/i)).not.toBeInTheDocument();
      await userEvent.type(screen.getByLabelText('Your name'), ' Mei ');
      await userEvent.type(screen.getByLabelText('Passphrase', { exact: true }), PASS);
      await userEvent.type(screen.getByLabelText('Type it again'), PASS);
      if (needsCode) await userEvent.type(screen.getByLabelText('Setup code'), ' K7Q2-9XPM ');
      await userEvent.click(screen.getByRole('button', { name: 'Create my diary' }));
      await waitFor(() => expect(fake.callsTo('POST /api/setup')).toHaveLength(1));
      const sent = JSON.parse(String(fake.fetch.mock.calls.at(-1)?.[1]?.body));
      expect(Object.keys(sent).sort()).toEqual(keys);
      expect(sent).toMatchObject({ name: 'Mei', passphrase: PASS, ui_locale: 'en' });
      if (needsCode) expect(sent.setup_code).toBe('K7Q2-9XPM');
    },
  );
});
