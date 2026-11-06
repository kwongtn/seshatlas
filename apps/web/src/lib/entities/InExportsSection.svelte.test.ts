// "In exports" on the entity page (ADR-0024): the current choice, a save that records a new consent
// record and keeps the person's answer on `llm_export`, nothing for a client.
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { i18n } from '../i18n/index.svelte.js';
import { toasts } from '../toast.svelte.js';
import InExportsSection from './InExportsSection.svelte';
import { AT, entityDetail, entityView, TZ } from './test-fixtures.js';

const record = (floor: 'none' | 'pseudonymize' | 'strip', llm_export = true) => ({
  llm_export,
  redaction_min: floor,
  recorded_at: AT,
});

function setup(entity = entityView(), readonly = false) {
  const onrecorded = vi.fn();
  const fake = installFakeApi({
    'POST /api/entities/:id/consent': () => entityDetail(entity).consent,
  });
  render(InExportsSection, {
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
});

describe('InExportsSection', () => {
  it('starts at the real name when nothing is recorded, and saves only a change', async () => {
    const user = userEvent.setup();
    const { fake, onrecorded } = setup();
    const region = within(screen.getByRole('region', { name: 'In exports' }));
    expect(region.getByRole('radio', { name: 'Show the real name' })).toBeChecked();
    expect(region.getByRole('radio', { name: 'Use a pseudonym' })).toHaveAccessibleDescription(
      /become “Person A”; emails and phone numbers are removed/,
    );
    expect(region.getByRole('button', { name: 'Save' })).toBeDisabled();

    await user.click(region.getByRole('radio', { name: 'Remove' }));
    await user.click(region.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onrecorded).toHaveBeenCalledOnce());
    expect(fake.callsTo('POST /api/entities/:id/consent')[0]?.input).toMatchObject({
      body: { llm_export: true, redaction_min: 'strip' },
    });
    expect(toasts.items.at(-1)?.message).toBe('Saved how Alex Tan appears in exports.');
  });

  it('opens at what is recorded and keeps a refusal as a refusal', async () => {
    const user = userEvent.setup();
    const { fake } = setup(entityView({ consent: record('pseudonymize', false) }));
    const region = within(screen.getByRole('region', { name: 'In exports' }));
    expect(region.getByRole('radio', { name: 'Use a pseudonym' })).toBeChecked();
    expect(region.getByText(/every bundle that names them is refused/)).toBeInTheDocument();
    await user.click(region.getByRole('radio', { name: 'Remove' }));
    await user.click(region.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/entities/:id/consent')).toHaveLength(1));
    expect(fake.callsTo('POST /api/entities/:id/consent')[0]?.input).toMatchObject({
      body: { llm_export: false, redaction_min: 'strip' },
    });
  });

  it('says a client is always at least a pseudonym and offers no choice', () => {
    setup(entityView({ is_client: true }));
    const region = within(screen.getByRole('region', { name: 'In exports' }));
    expect(region.queryByRole('radio')).not.toBeInTheDocument();
    expect(
      region.getByText(/A client appears as at least a pseudonym \(Pseudonyms for people now\)/),
    ).toBeInTheDocument();
  });

  it('is read only in the trash', () => {
    setup(entityView({ deleted_at: AT }), true);
    const region = within(screen.getByRole('region', { name: 'In exports' }));
    expect(region.getByRole('radio', { name: 'Remove' })).toBeDisabled();
    expect(region.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('shows a failure and has no axe violations, in English and Chinese', async () => {
    const user = userEvent.setup();
    installFakeApi({
      'POST /api/entities/:id/consent': () => {
        throw new Error('boom');
      },
    });
    const entity = entityView();
    const { unmount } = render(InExportsSection, {
      entity,
      consent: entityDetail(entity).consent,
      tz: TZ,
      onrecorded: vi.fn(),
    });
    expect(await axeViolations()).toEqual([]);
    await user.click(screen.getByRole('radio', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    setup();
    expect(screen.getByRole('radio', { name: '显示真实姓名' })).toBeChecked();
    expect(await axeViolations()).toEqual([]);
  });
});
