import { render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ScrollRegion from './ScrollRegion.svelte';

const children = createRawSnippet(() => ({ render: () => '<p>content</p>' }));

/** jsdom has no layout: pretend the region is `scroll` px wide inside `client` px. */
function overflow(scroll: number, client: number) {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scroll);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(client);
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.restoreAllMocks());

describe('ScrollRegion', () => {
  it('prints its hint, joins the tab order and shows the edge shadow only while it overflows', async () => {
    overflow(900, 300);
    const { container } = render(ScrollRegion, {
      label: 'Grid',
      hint: 'Scroll sideways to see all 9 columns',
      children,
    });
    const region = await screen.findByRole('region', { name: 'Grid' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(screen.getByText('Scroll sideways to see all 9 columns')).toBeVisible();
    expect(region).toHaveAccessibleDescription('Scroll sideways to see all 9 columns');
    expect(container.querySelector('.frame')).toHaveClass('more');
  });

  it('is plain when the content fits: no hint, no tab stop, no shadow', async () => {
    overflow(300, 300);
    const { container } = render(ScrollRegion, {
      label: 'Grid',
      hint: 'Scroll sideways',
      children,
    });
    const region = await screen.findByRole('region', { name: 'Grid' });
    expect(region).not.toHaveAttribute('tabindex');
    expect(screen.queryByText('Scroll sideways')).toBeNull();
    expect(container.querySelector('.frame')).not.toHaveClass('more');
  });
});
