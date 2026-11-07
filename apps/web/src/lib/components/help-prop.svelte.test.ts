// The `help` prop of Field, TextInput and Switch (ADR-0080): an (i) in the label row, never inside the label.
import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { settings } from '../settings.svelte.js';
import Switch from './Switch.svelte';
import TextInput from './TextInput.svelte';

installPopover();

async function mode(on: boolean) {
  installFakeApi({ 'GET /api/settings': () => fx.settings({ beginner_mode: on }) });
  await settings.load(true);
}

beforeEach(() => settings.reset());
afterEach(() => {
  cleanup();
  resetPopovers();
});

describe('the help prop', () => {
  it('puts the (i) beside the label of a text field, outside the label and its name', async () => {
    await mode(true);
    render(TextInput, { label: 'Export', help: 'app:bundle', value: '' });
    const button = await screen.findByRole('button', { name: 'About Bundle' });
    expect(button.closest('label')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Export' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('draws nothing with the mode off, nor beside a hidden label', async () => {
    await mode(false);
    const off = render(TextInput, { label: 'Export', help: 'app:bundle', value: '' });
    await new Promise((r) => setTimeout(r, 20));
    expect(off.container.querySelector('[data-hint]')).toBeNull();
    off.unmount();
    await mode(true);
    const hidden = render(TextInput, {
      label: 'Export',
      hideLabel: true,
      help: 'app:bundle',
      value: '',
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(hidden.container.querySelector('[data-hint]')).toBeNull();
  });

  it('puts the (i) after a switch, outside the switch button', async () => {
    await mode(true);
    render(Switch, { label: 'Send', help: 'app:redaction', checked: false });
    const button = await screen.findByRole('button', { name: 'About Redaction' });
    expect(button.closest('[role="switch"]')).toBeNull();
    expect(screen.getByRole('switch', { name: 'Send' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
