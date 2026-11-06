import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { ids, readingDetail } from '../../test/fixtures.js';
import ToastHost from '../components/ToastHost.svelte';
import { i18n } from '../i18n/index.svelte.js';
import { toasts } from '../toast.svelte.js';
import ExportActions from './ExportActions.svelte';
import FollowUpDialog from './FollowUpDialog.svelte';
import InterpretationList from './InterpretationList.svelte';
import PredictionList from './PredictionList.svelte';
import {
  AT,
  followUp,
  interpretation,
  polyfillDialog,
  prediction,
  uid,
} from './test-fixtures.svelte.js';

polyfillDialog();

afterEach(() => {
  toasts.clear();
  i18n.locale = 'en';
});

const human = interpretation({
  id: uid('c', 2),
  author: { type: 'human', name: 'Mei' },
  channel: 'manual',
  body_markdown: 'My own *reading*.',
  prompt_ref: null,
  created_at: '2026-11-01T09:00:00+08:00',
});

describe('FollowUpDialog', () => {
  it('needs an outcome, then posts what the person recorded', async () => {
    const api = installFakeApi({
      'POST /api/readings/:id/followups': ({ body }) => ({
        followup: followUp({ outcome: body.outcome, text: body.text, rating: body.rating }),
        prediction: prediction({ status: 'partly' }),
      }),
    });
    const onsaved = vi.fn();
    render(FollowUpDialog, {
      open: true,
      readingId: ids.reading,
      prediction: prediction(),
      onsaved,
    });
    const dialog = screen.getByRole('dialog', { name: 'What happened?' });
    expect(within(dialog).getByText('The beta ships within three weeks.')).toBeInTheDocument();
    // Nothing is chosen for the person.
    for (const r of within(dialog).getAllByRole('radio')) expect(r).not.toBeChecked();
    expect(within(dialog).getAllByText('Your own judgement').length).toBeGreaterThan(0);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Choose what happened.')).toBeInTheDocument();
    expect(api.callsTo('POST /api/readings/:id/followups')).toHaveLength(0);

    await userEvent.click(within(dialog).getByRole('radio', { name: 'Partly' }));
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: /What happened/ }),
      'Shipped late.',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: '4 of 5' }));
    expect(await axeViolations()).toEqual([]);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onsaved).toHaveBeenCalledTimes(1));
    const [call] = api.callsTo('POST /api/readings/:id/followups');
    expect(call?.input).toMatchObject({
      params: { id: ids.reading },
      body: { prediction_id: ids.prediction, outcome: 'partly', text: 'Shipped late.', rating: 4 },
    });
  });
});

describe('InterpretationList', () => {
  it('labels who wrote each one and shows warnings, oldest first', async () => {
    const detail = readingDetail();
    detail.reading.revision = 2;
    detail.interpretations = [
      human,
      interpretation({
        invented_cards: ['The Tower'],
        trailer_error: 'predictions.0.text: expected string',
        structured: { seshatlas_trailer: 1, summary: 'Patience pays.' },
      }),
    ];
    render(InterpretationList, { detail, onreload: vi.fn() });
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent?.trim());
    expect(headings).toEqual(['Written by Claude (anthropic/claude-fable-5-1)', 'Written by you']);
    expect(screen.getAllByText('Accepted')).toHaveLength(2);
    expect(screen.getAllByText('Interpreted against revision 1')).toHaveLength(2);
    expect(
      screen.getByText(/names a card that is not in your draw: The Tower/),
    ).toBeInTheDocument();
    expect(screen.getByText(/could not be read, so no predictions were taken/)).toBeInTheDocument();
    expect(screen.getByText('Patience pays.')).toBeInTheDocument();
    // Edit only for the person's own text.
    expect(screen.getAllByRole('link', { name: 'Edit' })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      `/readings/${ids.reading}/write?edit=${human.id}`,
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('rates as your own judgement and deletes with Undo', async () => {
    const api = installFakeApi({
      'PATCH /api/interpretations/:id': ({ body }) =>
        interpretation({ rating: body.rating ?? null }),
      'DELETE /api/interpretations/:id': ({ params }) => ({ id: params.id, deleted_at: AT }),
      'POST /api/interpretations/:id/restore': ({ params }) => ({
        id: params.id,
        deleted_at: null,
      }),
    });
    const onreload = vi.fn();
    const detail = readingDetail();
    detail.interpretations = [interpretation({ rating: 2 })];
    render(ToastHost);
    render(InterpretationList, { detail, onreload });

    await userEvent.click(screen.getByRole('button', { name: '5 of 5' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(
      api.callsTo('PATCH /api/interpretations/:id').map((c) => (c.input as { body: unknown }).body),
    ).toEqual([{ rating: 5 }, { rating: null }]);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/interpretations/:id/restore')).toHaveLength(1),
    );
    expect(onreload).toHaveBeenCalled();
  });

  it('says what to do when there are none', async () => {
    render(InterpretationList, { detail: readingDetail(), onreload: vi.fn() });
    expect(screen.getByText('No interpretations yet')).toBeInTheDocument();
    for (const name of ['Export for a model', 'Paste a reply', 'Write your own']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
    expect(await axeViolations()).toEqual([]);
  });
});

describe('PredictionList', () => {
  function detailWithPredictions() {
    const detail = readingDetail();
    detail.interpretations = [interpretation()];
    detail.predictions = [
      prediction(),
      prediction({ id: uid('d', 2), text: 'A new colleague helps.', status: 'confirmed' }),
    ];
    detail.followups = [followUp({ prediction_id: uid('d', 2), text: 'Ana joined.', rating: 4 })];
    return detail;
  }

  it('groups predictions with status, horizon, check-in and follow-ups', async () => {
    render(PredictionList, { detail: detailWithPredictions(), onreload: vi.fn() });
    expect(
      screen.getByRole('heading', { name: /Predictions · Written by Claude/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Waiting')).toBeInTheDocument();
    expect(screen.getAllByText(/“1-3 weeks” · Nov 7, 2026 – Nov 21, 2026/)).toHaveLength(2);
    expect(screen.getByText('Check in Nov 21, 2026')).toBeInTheDocument();
    expect(screen.getByText('Happened')).toBeInTheDocument();
    expect(screen.getByText('It happened')).toBeInTheDocument();
    expect(screen.getByText('Rated 4 of 5', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Ana joined.')).toBeInTheDocument();
    expect(screen.getAllByText('Your own judgement').length).toBeGreaterThanOrEqual(2);
    expect(await axeViolations()).toEqual([]);
  });

  it('withdraws, records, and adds a prediction by hand', async () => {
    const api = installFakeApi({
      'PATCH /api/predictions/:id': ({ body }) => prediction({ status: body.status ?? 'open' }),
      'POST /api/readings/:id/followups': () => ({
        followup: followUp(),
        prediction: prediction({ status: 'confirmed' }),
      }),
      'POST /api/interpretations/:id/predictions': ({ body }) =>
        prediction({ id: uid('d', 9), text: body.text }),
      'DELETE /api/followups/:id': ({ params }) => ({ id: params.id, deleted_at: AT }),
      'POST /api/followups/:id/restore': ({ params }) => ({ id: params.id, deleted_at: null }),
    });
    const onreload = vi.fn();
    render(ToastHost);
    render(PredictionList, { detail: detailWithPredictions(), onreload });

    await userEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    expect(api.callsTo('PATCH /api/predictions/:id')[0]?.input).toEqual({
      params: { id: ids.prediction },
      body: { status: 'withdrawn' },
    });

    toasts.clear();
    await userEvent.click(screen.getByRole('button', { name: 'Delete this note' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(api.callsTo('POST /api/followups/:id/restore')).toHaveLength(1));

    await userEvent.click(screen.getByRole('button', { name: 'Add a prediction' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a prediction' });
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'What to check' }),
      'The launch goes well',
    );
    await userEvent.click(within(dialog).getByRole('radio', { name: 'In words' }));
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Time frame' }),
      'by end of month',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/interpretations/:id/predictions')).toHaveLength(1),
    );
    expect(api.callsTo('POST /api/interpretations/:id/predictions')[0]?.input).toMatchObject({
      params: { id: ids.interpretation },
      body: {
        text: 'The launch goes well',
        horizon: { kind: 'relative', relative: 'by end of month' },
      },
    });
    expect(onreload).toHaveBeenCalled();
  });
});

describe('ExportActions', () => {
  it('links to every step of the loop', async () => {
    render(ExportActions, { readingId: ids.reading });
    expect(screen.getByRole('link', { name: 'Compare' })).toHaveAttribute(
      'href',
      `/readings/${ids.reading}/compare`,
    );
    expect(screen.getByRole('link', { name: 'Paste a reply' })).toHaveAttribute(
      'href',
      `/readings/${ids.reading}/paste`,
    );
    expect(await axeViolations()).toEqual([]);
  });
});
