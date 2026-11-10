// The top of every learn page: the honest paragraph, the sandbox person named as fictional, the lab switcher with the current lab marked,
// the link to the other places, the offline message, and the one button. Words only; the browser spec covers the rest.
import { cleanup, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { learnLink } from '../link.svelte.js';
import LearnShell from './LearnShell.svelte';

vi.mock('$app/paths', () => ({ resolve: (route: string) => route }));
const here = vi.hoisted(() => ({
  page: { url: new URL('http://localhost/learn/ziwei'), params: {} },
}));
vi.mock('$app/state', () => here);

beforeAll(() => loadArea('learn'));
afterEach(() => {
  cleanup();
  learnLink.heard(true);
  i18n.locale = 'en';
  here.page.url = new URL('http://localhost/learn/ziwei');
});

describe('the shell', () => {
  it('says what the section is: a sandbox, nothing saved, nothing leaves the device but the server’s calculations, mechanics only', () => {
    render(LearnShell);
    const intro = screen.getByRole('region', { name: 'Learn' });
    expect(intro).toHaveTextContent('A sandbox for moving values and watching a chart change.');
    expect(intro).toHaveTextContent('Nothing here is saved');
    expect(intro).toHaveTextContent('nothing leaves this device except the calculations');
    expect(intro).toHaveTextContent('It never says what anything means.');
  });

  it('names the sandbox person as fictional and links the places where recorded people live', () => {
    render(LearnShell);
    expect(
      screen.getByText(/fictional person and an invented place, called Sampleton/),
    ).toBeInTheDocument();
    const intro = screen.getByRole('region', { name: 'Learn' });
    expect(within(intro).getByRole('link', { name: 'People & things' })).toHaveAttribute(
      'href',
      '/entities',
    );
    expect(within(intro).getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('the switcher links the overview and the three labs and marks the current one with aria-current', () => {
    render(LearnShell);
    const nav = screen.getByRole('navigation', { name: 'Labs' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Overview', '/learn'],
      ['Western lab', '/learn/western'],
      ['紫微 time stack', '/learn/ziwei'],
      ['八字 time stack', '/learn/bazi'],
    ]);
    expect(
      links.filter((l) => l.getAttribute('aria-current') === 'page').map((l) => l.textContent),
    ).toEqual(['紫微 time stack']);
  });

  it('marks the overview on the index, with or without a trailing slash', () => {
    here.page.url = new URL('http://localhost/learn/');
    render(LearnShell);
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the offline message only after a request got no answer, and clears it when one does', async () => {
    render(LearnShell);
    expect(screen.queryByText(/needs your server/)).not.toBeInTheDocument();
    learnLink.heard(false);
    expect(await screen.findByRole('status', { name: '' })).toBeTruthy();
    expect(screen.getByText(/This section needs your server/)).toBeInTheDocument();
    learnLink.heard(true);
    await vi.waitFor(() => expect(screen.queryByText(/needs your server/)).not.toBeInTheDocument());
  });

  it('is in Chinese when the interface is, and axe finds nothing in either language', async () => {
    const { container } = render(LearnShell);
    expect(await axeViolations(container)).toEqual([]);
    i18n.locale = 'zh-CN';
    await vi.waitFor(() =>
      expect(screen.getByRole('navigation', { name: '实验室' })).toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: '概览' })).toHaveAttribute('href', '/learn');
    expect(screen.getByRole('link', { name: '紫微斗数时间层' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(await axeViolations(container)).toEqual([]);
  });
});
