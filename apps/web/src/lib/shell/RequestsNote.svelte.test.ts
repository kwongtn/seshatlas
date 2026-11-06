import { render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import RequestsNote from './RequestsNote.svelte';

const loggedIn = (n: number) =>
  session.set({
    state: 'logged_in',
    csrf_token: 't',
    user: { name: 'Ada', ui_locale: 'en' },
    permission_request_count: n,
  });

beforeEach(() => {
  i18n.locale = 'en';
  session.reset();
});

describe('the "asking for more access" note', () => {
  it('says nothing when nothing is asking', () => {
    loggedIn(0);
    render(RequestsNote);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('is a quiet note with a link, not an alert, and takes no focus', async () => {
    loggedIn(1);
    render(RequestsNote);
    const note = screen.getByRole('complementary', { name: 'Apps asking for more access' });
    expect(note).toHaveTextContent('1 app is asking for more access');
    expect(note).toHaveTextContent('Nothing changes until you answer');
    expect(
      screen.getByRole('link', { name: 'Review the requests for more access' }),
    ).toHaveAttribute('href', '/pending?tab=requests');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(note.contains(document.activeElement)).toBe(false);
    expect(await axeViolations()).toEqual([]);
  });

  it('counts, and reads in Chinese', async () => {
    i18n.locale = 'zh-CN';
    loggedIn(3);
    render(RequestsNote);
    expect(screen.getByText('3 个应用请求更多权限')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
