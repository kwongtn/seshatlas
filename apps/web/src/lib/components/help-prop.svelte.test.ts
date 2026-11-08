// The `help` prop of Field, TextInput and Switch (ADR-0080): an (i) in the label row, never inside the label.
import { cleanup, render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { loadArea } from '../i18n/index.svelte.js';
import RiskBadge from '../mcp/RiskBadge.svelte';
import SettingsSection from '../settings/SettingsSection.svelte';
import { settings } from '../settings.svelte.js';
import DataTable from '../stats/DataTable.svelte';
import Page from './Page.svelte';
import Switch from './Switch.svelte';
import TagInput from './TagInput.svelte';
import TextInput from './TextInput.svelte';
import Titled from './Titled.svelte';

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

const body = (html: string) => createRawSnippet(() => ({ render: () => html }));

describe('the other places that carry an (i)', () => {
  beforeAll(() => loadArea('mcp'));
  beforeEach(() => mode(true));

  it('Page: at the end of the lead, and the heading is untouched', async () => {
    render(Page, {
      title: 'Open loops',
      lead: 'Waiting.',
      help: 'app:bundle',
      children: body('<p>x</p>'),
    });
    const button = await screen.findByRole('button', { name: 'About Bundle' });
    expect(button.closest('p.lead')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Open loops' })).toBeInTheDocument();
  });

  it('Page: with no lead the (i) sits beside the title, which keeps its own name (ADR-0084)', async () => {
    render(Page, { title: 'Horseshoe (7)', help: 'app:bundle', children: body('<p>x</p>') });
    const button = await screen.findByRole('button', { name: 'About Bundle' });
    const heading = screen.getByRole('heading', { level: 1, name: 'Horseshoe (7)' });
    expect(heading.contains(button)).toBe(false);
    expect(button.closest('p.lead')).toBeNull();
  });

  it('Titled: beside the heading, which keeps its own name', async () => {
    render(Titled, { term: 'app:redaction', children: body('<h2>Privacy</h2>') });
    const button = await screen.findByRole('button', { name: 'About Redaction' });
    expect(button.closest('h2')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Privacy' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('DataTable: in a column header that asks for one, not in the cells', async () => {
    render(DataTable, {
      caption: 'Counts',
      collapsible: false,
      head: ['Card', { label: 'Pool size (n)', help: 'app:stats-n' }],
      rows: [['The Star', 4]],
    });
    const button = await screen.findByRole('button', { name: 'About Pool size (n)' });
    expect(button.closest('th')).not.toBeNull();
    expect(screen.getAllByRole('columnheader')).toHaveLength(2);
    expect(document.querySelectorAll('[data-hint]')).toHaveLength(1);
  });

  it('SettingsSection: beside the title, so the region is still named by the title', async () => {
    render(SettingsSection, {
      id: 'mirror',
      title: 'Plain-file mirror',
      help: 'app:mirror',
      children: body('<p>x</p>'),
    });
    await screen.findByRole('button', { name: 'About Plain-file mirror' });
    expect(screen.getByRole('region', { name: 'Plain-file mirror' })).toBeInTheDocument();
  });

  it('TagInput: beside the label', async () => {
    render(TagInput, { label: 'Tags', tags: [], help: 'app:tags' });
    const button = await screen.findByRole('button', { name: 'About Tags' });
    expect(button.closest('label')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Tags' })).toBeInTheDocument();
  });

  it('RiskBadge: only when asked', async () => {
    const plain = render(RiskBadge, { risk: 'low' });
    await new Promise((r) => setTimeout(r, 20));
    expect(plain.container.querySelector('[data-hint]')).toBeNull();
    plain.unmount();
    render(RiskBadge, { risk: 'high', help: true });
    expect(await screen.findByRole('button', { name: 'About Risk level' })).toBeInTheDocument();
  });
});
