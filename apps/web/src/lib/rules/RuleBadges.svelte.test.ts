import { render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { i18n } from '../i18n/index.svelte.js';
import RuleBadges from './RuleBadges.svelte';

const matches = [
  { key: 'p/a', label: { en: 'Career', 'zh-CN': '事业' }, pack: 'Mine' },
  { key: 'p/b', label: { en: 'English only' }, pack: 'Mine' },
];
afterEach(() => {
  i18n.locale = 'en';
});

describe('RuleBadges', () => {
  it('lists the labels in the interface language, falling back', async () => {
    const { container, unmount } = render(RuleBadges, { matches });
    const list = screen.getByRole('list', { name: 'Matched rules' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent?.trim()),
    ).toEqual(['Career', 'English only']);
    expect(within(list).getByText('Career')).toHaveAttribute('title', 'From the pack Mine');
    expect(await axeViolations(container)).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(RuleBadges, { matches });
    expect(screen.getByText('事业')).toBeInTheDocument();
    expect(screen.getByText('English only')).toBeInTheDocument();
  });

  it('shows nothing without a match', () => {
    const { container } = render(RuleBadges, { matches: [] });
    expect(container.textContent).toBe('');
  });
});
