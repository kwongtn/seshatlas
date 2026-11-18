// The People entry in Settings (MU.2): nothing for a member or a one-person diary.
import { render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn, loggedInAs } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import PeopleLink from './PeopleLink.svelte';

vi.mock('$app/paths', () => ({ resolve: (route: string) => route }));

const one = (max: number, count = 1) => ({
  items: Array.from({ length: count }, (_, i) => ({
    id: `018f0000-0000-7000-8000-00000000000${i + 1}`,
    username: `u${i}name`,
    display_name: `U${i}`,
    role: 'admin' as const,
    status: 'active' as const,
    created_at: '2026-11-19T09:00:00+08:00',
    last_login_ms: null,
    sessions: 0,
    attachment_bytes: 0,
    quota_bytes: null,
    you: i === 0,
  })),
  max_users: max,
  open_invites: 0,
});

beforeEach(() => session.reset());

describe('PeopleLink', () => {
  it('is not there for a one-person diary, and asks nothing of a member', async () => {
    session.set(loggedIn);
    const fake = installFakeApi({ 'GET /api/people': () => one(1) });
    const { container } = render(PeopleLink);
    await waitFor(() => expect(fake.callsTo('GET /api/people')).toHaveLength(1));
    await Promise.resolve();
    expect(container.querySelector('section')).toBeNull();

    session.set(loggedInAs('bea', 'member'));
    const f2 = installFakeApi({ 'GET /api/people': () => one(10) });
    const m = render(PeopleLink);
    await Promise.resolve();
    expect(f2.callsTo('GET /api/people')).toHaveLength(0);
    expect(m.container.querySelector('section')).toBeNull();
  });

  it('shows the link once the server takes more than one person, or already has them', async () => {
    session.set(loggedInAs('ada', 'admin'));
    installFakeApi({ 'GET /api/people': () => one(10) });
    render(PeopleLink);
    expect(await screen.findByRole('link', { name: 'Open People' })).toHaveAttribute(
      'href',
      '/settings/people',
    );
  });

  it('shows it for a one-person limit that already holds two accounts', async () => {
    session.set(loggedInAs('ada', 'admin'));
    installFakeApi({ 'GET /api/people': () => one(1, 2) });
    render(PeopleLink);
    expect(await screen.findByRole('link', { name: 'Open People' })).toBeInTheDocument();
  });

  it('shows nothing when the list cannot be read', async () => {
    session.set(loggedInAs('ada', 'admin'));
    installFakeApi({});
    const { container } = render(PeopleLink);
    await new Promise((r) => setTimeout(r, 50));
    expect(container.querySelector('section')).toBeNull();
  });
});
