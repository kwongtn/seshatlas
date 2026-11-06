import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import PassphraseSection from './PassphraseSection.svelte';

const NEW = 'river lantern morning copper';

describe('PassphraseSection', () => {
  it('asks again for a wrong current passphrase, then rotates the session', async () => {
    session.set(loggedIn);
    const fake = installFakeApi({
      'POST /api/session/passphrase': ({ body }) =>
        body.current === 'old passphrase here'
          ? { ...loggedIn, csrf_token: 'rotated-csrf-token-0000000000' }
          : new Response(
              JSON.stringify({ type: 'about:blank', title: 'x', status: 401, code: 'AUTH_FAILED' }),
              {
                status: 401,
                headers: { 'content-type': 'application/problem+json' },
              },
            ),
    });
    render(PassphraseSection);
    await userEvent.type(screen.getByLabelText('Current passphrase'), 'not it');
    await userEvent.type(screen.getByLabelText('New passphrase'), NEW);
    await userEvent.type(screen.getByLabelText('Type it again'), NEW);
    await userEvent.click(screen.getByRole('button', { name: /Save/ }));
    expect(await screen.findByText('That is not the current passphrase.')).toBeInTheDocument();
    expect(screen.getByLabelText('Current passphrase')).toHaveFocus();
    await userEvent.type(screen.getByLabelText('Current passphrase'), 'old passphrase here');
    await userEvent.click(screen.getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(session.info?.csrf_token).toBe('rotated-csrf-token-0000000000'));
    expect(fake.callsTo('POST /api/session/passphrase').at(-1)?.input).toMatchObject({
      body: { current: 'old passphrase here', passphrase: NEW },
    });
    expect(screen.getByLabelText('New passphrase')).toHaveValue('');
    expect(await axeViolations()).toEqual([]);
  });
});
