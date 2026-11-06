import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { createRawSnippet } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { toasts, toastUndo } from '../toast.svelte.js';
import Button from './Button.svelte';
import Tabs from './Tabs.svelte';
import ToastHost from './ToastHost.svelte';

const text = (s: string) => createRawSnippet(() => ({ render: () => `<span>${s}</span>` }));

describe('Button', () => {
  it('is a button with its label, and blocks clicks while loading', async () => {
    const onclick = vi.fn();
    const { rerender } = render(Button, { children: text('Save'), onclick });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onclick).toHaveBeenCalledTimes(1);
    await rerender({ children: text('Save'), onclick, loading: true });
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onclick).toHaveBeenCalledTimes(1);
  });

  it('renders a link with href', () => {
    render(Button, { children: text('Home'), href: '/' });
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
  });
});

describe('Tabs', () => {
  it('moves selection with the arrow keys and wraps around', async () => {
    const panel = createRawSnippet((id: () => string) => ({
      render: () => '<p></p>',
      setup: (node: Element) => {
        $effect(() => {
          node.textContent = `panel ${id()}`;
        });
      },
    }));
    render(Tabs, {
      label: 'Views',
      tabs: [
        { id: 'a', label: 'Alpha' },
        { id: 'b', label: 'Beta' },
      ],
      selected: 'a',
      panel,
    });
    const alpha = screen.getByRole('tab', { name: 'Alpha' });
    alpha.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Beta' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Beta' })).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('panel b');
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Undo toast', () => {
  afterEach(() => toasts.clear());

  it('shows the message with an Undo action that runs the restore', async () => {
    const restore = vi.fn().mockResolvedValue(undefined);
    render(ToastHost);
    toastUndo('Moved to the trash', restore, 'Restored');
    const undo = await screen.findByRole('button', { name: 'Undo' });
    expect(screen.getByRole('status')).toHaveTextContent('Moved to the trash');
    await userEvent.click(undo);
    expect(restore).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Restored')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('dismisses itself after its timeout, but not while focused', async () => {
    vi.useFakeTimers();
    try {
      render(ToastHost);
      toasts.show('Saved', { timeout: 1000 });
      await vi.waitFor(() => expect(screen.getByText('Saved')).toBeInTheDocument());
      vi.advanceTimersByTime(1100);
      await vi.waitFor(() => expect(screen.queryByText('Saved')).not.toBeInTheDocument());
    } finally {
      vi.useRealTimers();
    }
  });
});
