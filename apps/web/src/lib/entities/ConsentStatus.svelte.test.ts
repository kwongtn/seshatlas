// The consent line inside "In exports" (ADR-0061): the status as text, Change and History as disclosure
// buttons, Esc / Cancel / Save returning focus to Change, one panel open at a time, read only in the trash.
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { i18n } from '../i18n/index.svelte.js';
import { toasts } from '../toast.svelte.js';
import ConsentStatus from './ConsentStatus.svelte';
import { AT, entityDetail, entityView, TZ } from './test-fixtures.js';

function setup(entity = entityView({ is_client: true }), readonly = false) {
  const onrecorded = vi.fn();
  const fake = installFakeApi({
    'POST /api/entities/:id/consent': () => entityDetail(entity).consent,
  });
  render(ConsentStatus, {
    entity,
    consent: entityDetail(entity).consent,
    tz: TZ,
    readonly,
    onrecorded,
  });
  return { fake, onrecorded };
}

beforeEach(() => toasts.clear());
afterEach(() => {
  i18n.locale = 'en';
  history.replaceState(null, '', '/');
});

describe('ConsentStatus', () => {
  it('says the status as text, with both panels closed', () => {
    setup();
    const line = screen.getByRole('group', { name: 'No consent recorded' });
    expect(line).toHaveTextContent(/is a client and no consent is recorded/);
    for (const name of ['Change', 'History']) {
      const button = within(line).getByRole('button', { name });
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(document.getElementById(button.getAttribute('aria-controls') ?? '')).toHaveAttribute(
        'hidden',
      );
    }
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('opens one panel at a time and toggles a panel closed again', async () => {
    const user = userEvent.setup();
    setup();
    const change = screen.getByRole('button', { name: 'Change' });
    const history = screen.getByRole('button', { name: 'History' });
    await user.click(change);
    expect(change).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('radio', { name: 'Agrees to LLM export' })).toHaveFocus();
    await user.click(history);
    expect(change).toHaveAttribute('aria-expanded', 'false');
    expect(history).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Nothing recorded yet.')).toBeVisible();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    await user.click(history);
    expect(history).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Nothing recorded yet.')).not.toBeVisible();
  });

  it('closes Change on Escape and on Cancel, discarding the draft and returning focus to Change', async () => {
    const user = userEvent.setup();
    const { fake } = setup();
    const change = screen.getByRole('button', { name: 'Change' });
    await user.click(change);
    await user.type(screen.getByRole('textbox', { name: /Note/ }), 'a draft');
    await user.keyboard('{Escape}');
    expect(change).toHaveAttribute('aria-expanded', 'false');
    expect(change).toHaveFocus();

    await user.click(change);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(change).toHaveAttribute('aria-expanded', 'false');
    expect(change).toHaveFocus();
    await user.click(change);
    expect(screen.getByRole('textbox', { name: /Note/ })).toHaveValue('');
    expect(fake.callsTo('POST /api/entities/:id/consent')).toHaveLength(0);
  });

  it('keeps Change open and shows the error when the date is missing', async () => {
    const user = userEvent.setup();
    const { fake } = setup();
    await user.click(screen.getByRole('button', { name: 'Change' }));
    await user.clear(screen.getByLabelText('When they said it'));
    await user.click(screen.getByRole('button', { name: 'Record consent' }));
    expect(await screen.findByText('Enter the date and time they said it.')).toBeVisible();
    expect(screen.getByLabelText('When they said it')).toHaveFocus();
    expect(fake.callsTo('POST /api/entities/:id/consent')).toHaveLength(0);
  });

  it('lists the records read only under History, newest first and marked current', async () => {
    const user = userEvent.setup();
    const entity = entityView({
      is_client: true,
      consent: { llm_export: true, redaction_min: 'strip' },
    });
    const base = entityDetail(entity).consent;
    const records = [
      {
        id: 'b2',
        llm_export: true,
        redaction_min: 'strip' as const,
        recorded_at: AT,
        note: 'By email',
        created_at: AT,
      },
      {
        id: 'b1',
        llm_export: false,
        redaction_min: null,
        recorded_at: AT,
        note: null,
        created_at: AT,
      },
    ];
    render(ConsentStatus, {
      entity,
      consent: { ...base, history: records },
      tz: TZ,
      onrecorded: vi.fn(),
    });
    await user.click(screen.getByRole('button', { name: 'History' }));
    const list = screen.getByRole('list', { name: 'History' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Current');
    expect(items[0]).toHaveTextContent('By email');
    expect(items[1]).toHaveTextContent('Did not agree');
    expect(within(list).queryByRole('button')).toBeNull();
  });

  it('has only History in the trash', () => {
    setup(entityView({ deleted_at: AT }), true);
    expect(screen.queryByRole('button', { name: 'Change' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
  });

  it('opens Change when the page is reached through #consent', async () => {
    history.replaceState(null, '', '/entities/x#consent');
    setup();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Change' })).toHaveAttribute(
        'aria-expanded',
        'true',
      ),
    );
  });
});
