// The exports and consent card (ADR-0062, amending ADR-0061): the status as text with one line of what
// leaves now, Change and History as disclosure buttons that open inside the card, how a person who is not a
// client appears in exports, Esc / Cancel / Save returning focus to Change, one panel open at a time, read only.
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { i18n } from '../i18n/index.svelte.js';
import { toasts } from '../toast.svelte.js';
import ExportsCard from './ExportsCard.svelte';
import { AT, entityDetail, entityView, TZ } from './test-fixtures.js';

function setup(entity = entityView({ is_client: true }), readonly = false) {
  const onrecorded = vi.fn();
  const fake = installFakeApi({
    'POST /api/entities/:id/consent': () => entityDetail(entity).consent,
  });
  render(ExportsCard, {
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

const record = (floor: 'none' | 'pseudonymize' | 'strip', llm_export = true) => ({
  llm_export,
  redaction_min: floor,
  recorded_at: AT,
});

describe('ExportsCard', () => {
  it('says the status as text, one line of what leaves now, and nothing else while both panels are closed', () => {
    setup();
    const card = screen.getByRole('group', { name: 'No consent recorded' });
    expect(card).toHaveAttribute('id', 'consent');
    // A client: the one line replaces the old "appears as at least a pseudonym" sentence; blocked, so it explains.
    expect(card).toHaveTextContent(/In exports: Pseudonyms for people, names and aliases become “/);
    expect(card).not.toHaveTextContent(/A client appears as at least a pseudonym/);
    expect(card).toHaveTextContent(/is a client and no consent is recorded/);
    for (const name of ['Change', 'History']) {
      const button = within(card).getByRole('button', { name });
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(document.getElementById(button.getAttribute('aria-controls') ?? '')).toHaveAttribute(
        'hidden',
      );
    }
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('does not repeat the long explanation when exports are not blocked', () => {
    setup(entityView());
    const card = screen.getByRole('group', { name: 'Consent not needed' });
    expect(card).toHaveTextContent(
      'In exports: Show the real name, names and stories go as written.',
    );
    expect(card).not.toHaveTextContent(/is not a client and no consent is recorded/);
    expect(card).not.toHaveClass('blocked');
  });

  it('shows the blocking explanation for a refusal and keeps the card tinted', () => {
    setup(entityView({ consent: record('pseudonymize', false) }));
    const card = screen.getByRole('group', { name: 'Refused LLM export' });
    expect(card).toHaveTextContent(/said no to LLM export/);
    expect(card).toHaveClass('blocked');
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
    render(ExportsCard, {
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

  it('lets a person who is not a client choose how they appear, and records only a change', async () => {
    const user = userEvent.setup();
    const { fake, onrecorded } = setup(entityView());
    const change = screen.getByRole('button', { name: 'Change' });
    await user.click(change);
    const radios = within(document.getElementById('consent') as HTMLElement);
    expect(radios.getByRole('radio', { name: 'Show the real name' })).toBeChecked();
    expect(radios.getByRole('radio', { name: 'Show the real name' })).toHaveFocus();
    expect(radios.getByRole('radio', { name: 'Use a pseudonym' })).toHaveAccessibleDescription(
      /become “Person A”; emails and phone numbers are removed/,
    );
    const form = radios.getByRole('button', { name: 'Save' }).closest('form') as HTMLFormElement;
    expect(within(form).getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.click(within(form).getByRole('radio', { name: 'Remove' }));
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onrecorded).toHaveBeenCalledOnce());
    expect(fake.callsTo('POST /api/entities/:id/consent')[0]?.input).toMatchObject({
      body: { llm_export: true, redaction_min: 'strip' },
    });
    expect(toasts.items.at(-1)?.message).toBe('Saved how Alex Tan appears in exports.');
    expect(change).toHaveAttribute('aria-expanded', 'false');
    expect(change).toHaveFocus();
  });

  it('keeps a refusal as a refusal when the choice changes', async () => {
    const user = userEvent.setup();
    const { fake } = setup(entityView({ consent: record('pseudonymize', false) }));
    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByRole('radio', { name: 'Use a pseudonym' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/entities/:id/consent')).toHaveLength(1));
    expect(fake.callsTo('POST /api/entities/:id/consent')[0]?.input).toMatchObject({
      body: { llm_export: false, redaction_min: 'strip' },
    });
  });

  it('offers a client no choice of how they appear, only the consent form', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.queryByRole('radio', { name: 'Show the real name' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Record what they said' })).toBeInTheDocument();
  });

  it('shows a failed save in the card and has no axe violations, in English and Chinese', async () => {
    const user = userEvent.setup();
    installFakeApi({
      'POST /api/entities/:id/consent': () => {
        throw new Error('boom');
      },
    });
    const entity = entityView();
    const { unmount } = render(ExportsCard, {
      entity,
      consent: entityDetail(entity).consent,
      tz: TZ,
      onrecorded: vi.fn(),
    });
    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(await axeViolations()).toEqual([]);
    await user.click(screen.getByRole('radio', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    setup(entityView({ is_client: true }));
    expect(screen.getByRole('group', { name: '未记录同意' })).toHaveTextContent(
      /导出时：人物使用化名，名字和别名换成“/,
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('has only History in the trash', () => {
    setup(entityView({ deleted_at: AT }), true);
    expect(screen.queryByRole('button', { name: 'Change' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Consent not needed' })).toHaveTextContent(
      'In exports:',
    );
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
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
