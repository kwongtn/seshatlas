// The report builder (M9 W3): it offers only accepted interpretations, sends exactly what was ticked, maps the server's refusals to plain
// sentences, lists the reports already made and deletes one only after saying it is only the saved copy.
import { AppError, type ReadingDetail } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { type Handlers, installFakeApi } from '../../../test/fake-api.js';
import * as fx from '../../../test/fixtures.js';
import { loadArea, setUiLocale } from '../../i18n/index.svelte.js';
import {
  followUp,
  goto,
  interpretation,
  polyfillDialog,
  uid,
} from '../../llm/test-fixtures.svelte.js';
import { settings } from '../../settings.svelte.js';
import ReportBuilder from './ReportBuilder.svelte';
import { CLIENT_ID, REPORT_ID, reportView } from './test-fixtures.js';

vi.mock('$app/navigation', () => import('../../llm/test-fixtures.svelte.js'));
polyfillDialog();

beforeAll(() => loadArea('professionalReport'));
afterEach(async () => {
  settings.reset();
  goto.mockClear();
  await setUiLocale('en');
});

const ID = fx.ids.reading;
const SESSION = {
  duration_min: 45,
  mode: 'online' as const,
  fee: 80,
  currency: 'MYR',
  booking_ref: 'BK-7',
  client_visible_summary: 'We talked about the move.',
};
const A = interpretation({ id: uid('c', 1), body_markdown: 'The **Moon** asks for patience.' });
const B = interpretation({
  id: uid('c', 2),
  body_markdown: 'My own take.',
  author: { type: 'human', name: 'Mei' },
  channel: 'manual',
});
// The detail returns accepted ones only; these three are the second lock (they must never be offered even if one came through).
const PENDING = interpretation({
  id: uid('c', 3),
  status: 'pending',
  body_markdown: 'Pending words.',
});
const REJECTED = interpretation({
  id: uid('c', 4),
  status: 'rejected',
  body_markdown: 'Rejected words.',
});
const DELETED = interpretation({
  id: uid('c', 5),
  deleted_at: '2026-11-19T10:00:00+08:00',
  body_markdown: 'Trashed words.',
});

function detail(
  over: Partial<ReadingDetail> = {},
  reading: Partial<ReadingDetail['reading']> = {},
): ReadingDetail {
  const base = fx.readingDetail(undefined, {
    kind: 'session',
    querent: { type: 'entity', id: CLIENT_ID },
    session: SESSION,
    ...reading,
  });
  return {
    ...base,
    querent_name: 'Mira Chen',
    interpretations: [A, B, PENDING, REJECTED, DELETED],
    ...over,
  };
}

const DISCLAIMERS = [
  { id: 'reflection', title: 'For reflection', body: 'Reflection only.', in_reports: true },
  { id: 'adults', title: 'Adults only', body: 'For adults.', in_reports: false },
];

async function setup(
  opts: { detail?: ReadingDetail; handlers?: Handlers; disclaimers?: typeof DISCLAIMERS } = {},
) {
  const api = installFakeApi({
    'GET /api/readings/:id': () => opts.detail ?? detail(),
    'GET /api/readings/:id/reports': () => ({ items: [] }),
    'GET /api/settings': () =>
      fx.settings({
        professional: {
          enabled: true,
          practitioner_name: 'Mei Lin',
          disclaimers: opts.disclaimers ?? DISCLAIMERS,
        },
      }),
    ...opts.handlers,
  });
  await settings.load(true);
  render(ReportBuilder, { id: ID });
  return api;
}

const rawBody = (api: ReturnType<typeof installFakeApi>) => {
  const call = api.fetch.mock.calls.find(
    ([url, init]) => String(url).endsWith('/reports') && init?.method === 'POST',
  );
  return JSON.parse(String(call?.[1]?.body));
};

describe('ReportBuilder', () => {
  it('offers only the accepted interpretations, with their text', async () => {
    await setup();
    const group = await screen.findByRole('group', { name: 'Interpretations' });
    const boxes = within(group).getAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toHaveAccessibleName(/^Interpretation 1, Written by Claude/);
    expect(boxes[1]).toHaveAccessibleName(/^Interpretation 2, Written by you/);
    expect(boxes[0]).toHaveAccessibleDescription(/The Moon asks for patience\./);
    expect(boxes[1]).toHaveAccessibleDescription('My own take.');
    for (const hidden of ['Pending words.', 'Rejected words.', 'Trashed words.'])
      expect(screen.queryByText(hidden)).toBeNull();
    // The summary is shown read only, with the way to edit the session.
    expect(screen.getByText('We talked about the move.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Edit the session' })).toHaveAttribute(
      'href',
      `/readings/${ID}/edit`,
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('pre-ticks the disclaimers marked for reports, keeps the fee off, and sends exactly what is ticked', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await setup({
      detail: detail({
        followups: [followUp({ text: 'Walk daily.' }), followUp({ id: uid('f', 2), text: '' })],
      }),
      handlers: { 'POST /api/readings/:id/reports': () => reportView() },
    });
    const create = await screen.findByRole('button', { name: 'Create report' });
    const fee = screen.getByRole('checkbox', { name: 'Include the fee' });
    const plan = screen.getByRole('checkbox', { name: 'Include the follow-up plan' });
    expect(fee).not.toBeChecked();
    expect(fee).toHaveAccessibleDescription(/RM\s?80|MYR\s?80|80/);
    expect(plan).toHaveAccessibleDescription(
      '1 follow-up note with text is printed, oldest first.',
    );
    const reflection = screen.getByRole('checkbox', { name: 'For reflection' });
    const adults = screen.getByRole('checkbox', { name: 'Adults only' });
    expect(reflection).toBeChecked();
    expect(adults).not.toBeChecked();

    // The summary is there, so a report can be made with nothing ticked; here: the second interpretation, the plan, the fee, both disclaimers.
    await user.click(screen.getByRole('checkbox', { name: /^Interpretation 2/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Interpretation 1/ }));
    await user.click(plan);
    await user.click(fee);
    await user.click(adults);
    await user.click(create);

    await waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    // In the order shown, not the order ticked.
    expect(rawBody(api)).toEqual({
      interpretation_ids: [A.id, B.id],
      include_followups: true,
      include_fee: true,
      disclaimer_ids: ['reflection', 'adults'],
    });
    expect(goto).toHaveBeenCalledWith(`/readings/${ID}/report/${REPORT_ID}`);
  });

  it('sends the plain defaults when only the summary is used', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await setup({ handlers: { 'POST /api/readings/:id/reports': () => reportView() } });
    await user.click(await screen.findByRole('button', { name: 'Create report' }));
    await waitFor(() => expect(goto).toHaveBeenCalled());
    expect(rawBody(api)).toEqual({
      interpretation_ids: [],
      include_followups: false,
      include_fee: false,
      disclaimer_ids: ['reflection'],
    });
  });

  it('disables the fee and the plan when there is nothing to print, and blocks an empty report', async () => {
    await setup({
      detail: detail(
        { interpretations: [] },
        { session: { ...SESSION, fee: null, currency: null, client_visible_summary: null } },
      ),
    });
    const create = await screen.findByRole('button', { name: 'Create report' });
    expect(create).toBeDisabled();
    expect(
      screen.getByText(
        'Nothing to print yet. Add a summary to the session or tick an interpretation.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'Include the fee' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Include the follow-up plan' })).toBeDisabled();
    expect(screen.getByText('No fee is recorded on this session.')).toBeVisible();
    expect(screen.getByText(/This session has no accepted interpretation/)).toBeVisible();
    expect(screen.getByText('This session has no summary yet.', { exact: false })).toBeVisible();
  });

  it('points to Settings when no disclaimer is defined', async () => {
    await setup({ disclaimers: [] });
    expect(
      await screen.findByText('No disclaimers are defined. A report does not need one.'),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Add them in Settings, under Professional' }),
    ).toHaveAttribute('href', '/settings#professional');
  });

  it.each([
    [new AppError('REPORT_NOTHING_SELECTED'), /would be empty/],
    [new AppError('INTERPRETATION_NOT_ACCEPTED'), /no longer accepted/],
    [new AppError('REPORT_NOT_SESSION'), /not a session/],
    [
      new AppError('SESSION_CLIENT_REQUIRED'),
      /in the trash, no longer marked as a client, or deleted/,
    ],
    [
      new AppError('VALIDATION_FAILED', {
        errors: [{ code: 'DISCLAIMER_UNKNOWN', detail: 'x', pointer: '/body/disclaimer_ids/0' }],
      }),
      /removed in Settings/,
    ],
  ])('says in plain words why a report was refused (%#)', async (failure, message) => {
    const user = userEvent.setup({ delay: null });
    await setup({
      handlers: {
        'POST /api/readings/:id/reports': () => {
          throw failure;
        },
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Create report' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(goto).not.toHaveBeenCalled();
  });

  it('is only for sessions: any other reading gets a plain message and a link back', async () => {
    await setup({ detail: detail({}, { kind: 'reading', session: null }) });
    expect(await screen.findByText('Reports are for sessions')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to the reading' })).toHaveAttribute(
      'href',
      `/readings/${ID}`,
    );
    expect(screen.queryByRole('button', { name: 'Create report' })).toBeNull();
  });

  it('lists the reports already made, and deletes one only after saying it is just the saved copy', async () => {
    const user = userEvent.setup({ delay: null });
    let items = [reportView()];
    const api = await setup({
      handlers: {
        'GET /api/readings/:id/reports': () => ({ items }),
        'DELETE /api/reports/:id': ({ params }) => {
          items = items.filter((r) => r.id !== params.id);
          return { id: params.id };
        },
      },
    });
    const list = within(await screen.findByRole('region', { name: 'Reports already made' }));
    expect(await list.findByText('Template version 1')).toBeVisible();
    expect(list.getByRole('link', { name: /^Open the report made/ })).toHaveAttribute(
      'href',
      `/readings/${ID}/report/${REPORT_ID}`,
    );

    await user.click(list.getByRole('button', { name: /^Delete the report made/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this report?' });
    expect(within(dialog).getByText(/deletes only this saved copy of the report/)).toBeVisible();
    expect(api.callsTo('DELETE /api/reports/:id')).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Delete the report' }));
    await waitFor(() => expect(api.callsTo('DELETE /api/reports/:id')).toHaveLength(1));
    expect(api.callsTo('DELETE /api/reports/:id')[0]?.input).toEqual({ params: { id: REPORT_ID } });
    expect(
      await within(await screen.findByRole('region', { name: 'Reports already made' })).findByText(
        'No report has been made from this session yet.',
      ),
    ).toBeVisible();
  });

  it('reads in Simplified Chinese and passes axe', async () => {
    await setup();
    await screen.findByRole('button', { name: 'Create report' });
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('button', { name: '生成报告' })).toBeVisible();
    expect(screen.getByRole('group', { name: '解读' })).toBeVisible();
    expect(screen.getByRole('checkbox', { name: '包含费用' })).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });
});
