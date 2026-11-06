// M4.2 review (K2): the permission dialog must not tick a powerful permission when it cannot tell it is one, and every
// string about where an app came from is text, whatever the app or a proxy made it say.
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { toasts } from '../toast.svelte.js';
import AppProvenance from './AppProvenance.svelte';
import PermissionDialog from './PermissionDialog.svelte';
import { permissionRequest, scopeInfos } from './test-fixtures.js';

vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));
polyfillDialog();

beforeEach(() => {
  i18n.locale = 'en';
  session.set({
    state: 'logged_in',
    csrf_token: 't',
    user: { name: 'Ada', ui_locale: 'en' },
    pending_count: 0,
    permission_request_count: 1,
  });
});
afterEach(() => toasts.clear());

describe('K2: a permission the screen cannot classify is not pre-ticked', () => {
  // The screens that open the dialog wait for the catalogue today; this is the dialog's own guard if one stops waiting.
  it('opens with nothing ticked when it has no catalogue, even for a powerful request', async () => {
    render(PermissionDialog, {
      open: true,
      catalogue: [],
      onanswered: vi.fn(),
      request: permissionRequest({
        scopes: ['readings:read', 'entities:read_sensitive', 'interpretations:write'],
        risk: 'high',
      }),
    });
    const dialog = await screen.findByRole('dialog', { name: /is asking for more access$/ });
    const boxes = within(dialog).getAllByRole('checkbox');
    expect(boxes.length).toBeGreaterThan(0);
    for (const box of boxes) expect(box).not.toBeChecked();
    expect(within(dialog).getByRole('button', { name: 'Allow' })).toBeDisabled();
  });

  it('still ticks the ordinary permissions the catalogue describes', async () => {
    render(PermissionDialog, {
      open: true,
      catalogue: scopeInfos(),
      onanswered: vi.fn(),
      request: permissionRequest({
        scopes: ['readings:read', 'entities:read_sensitive'],
        risk: 'high',
      }),
    });
    const dialog = await screen.findByRole('dialog', { name: /is asking for more access$/ });
    expect(within(dialog).getByRole('checkbox', { name: 'Your readings' })).toBeChecked();
    expect(
      within(dialog).getByRole('checkbox', { name: 'Private details of people' }),
    ).not.toBeChecked();
  });
});

describe('K: provenance strings are text', () => {
  const RLO = String.fromCharCode(0x202e);
  it('shows a hostile network or host as characters, never as markup', () => {
    const hostile = '<img src=x onerror="document.title=1"><script>document.title=2</script>';
    const { container } = render(AppProvenance, {
      registeredAt: '2026-10-31T18:00:00+08:00',
      approvedAt: null,
      lastUsedAt: null,
      from: hostile,
      hosts: [hostile, `evil.test${RLO}/gpj.exe`],
    });
    expect(container.querySelector('img, script')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=');
    expect(document.title).not.toBe('1');
    expect(document.title).not.toBe('2');
    // the bidi override in a host is dropped, not obeyed
    expect(container.textContent).not.toContain(RLO);
  });
});
