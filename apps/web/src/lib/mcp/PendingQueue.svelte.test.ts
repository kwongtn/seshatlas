import { AppError, type PendingItem as Item } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { ids } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { goto, interpretation, polyfillDialog, prediction } from '../llm/test-fixtures.svelte.js';
import { toasts } from '../toast.svelte.js';
import { appNames } from './apps.svelte.js';
import PendingQueue from './PendingQueue.svelte';
import { connectedApp, mcpStatus, pendingItem, permissionRequest } from './test-fixtures.js';

vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));
polyfillDialog();

beforeEach(() => {
  i18n.locale = 'en';
  appNames.clear();
  session.reset();
});
afterEach(() => toasts.clear());

type Handlers = Parameters<typeof installFakeApi>[0];
function setup(
  items: Item[],
  extra: Handlers = {},
  props: { client?: string; reading?: string } = {},
) {
  let rows = [...items];
  const api = installFakeApi({
    'GET /api/connected-apps': () => [connectedApp({ name: 'Claude app' })],
    'GET /api/pending': ({ query }) => ({
      items: rows.filter((r) => !query.client_id || r.client?.id === query.client_id),
      next_cursor: null,
    }),
    'GET /api/pending/count': () => ({ count: rows.length }),
    'POST /api/interpretations/:id/accept': ({ params, body }) => {
      rows = rows.filter((r) => r.id !== params.id);
      void body;
      return { interpretation: interpretation(), predictions: [] };
    },
    'POST /api/interpretations/:id/reject': ({ params }) => {
      rows = rows.filter((r) => r.id !== params.id);
      return { id: params.id, status: 'rejected', status_changed_at: '2026-10-31T19:00:00+08:00' };
    },
    ...extra,
  });
  render(PendingQueue, props);
  return api;
}

const TRAILER = {
  seshatlas_trailer: 1 as const,
  predictions: [{ text: 'A decision becomes clearer.', confidence: 0.6 }],
};
const withPrediction = (n = 1, over: Partial<Item> = {}) =>
  pendingItem(n, {
    structured: TRAILER,
    predictions: [
      {
        text: 'A decision becomes clearer.',
        horizon: { kind: 'relative', from: null, to: null, relative: '2-3 weeks' },
        confidence: 0.6,
        check_in_at: '2026-11-21T17:48:00+08:00',
      },
    ],
    ...over,
  });

/** The confirm step of accepting (decision 15): returns the dialog after pressing its confirming button. */
async function confirmAccept(button: string) {
  const dialog = await screen.findByRole('dialog', { name: 'Accept this interpretation?' });
  await userEvent.click(within(dialog).getByRole('button', { name: button }));
  return dialog;
}

describe('pending queue', () => {
  it('lists what an app proposed, labelled as the app’s and not yet the record', async () => {
    setup([
      withPrediction(1, {
        warnings: ['invented_card', 'stale_reading'],
        invented_cards: ['The Magician'],
        stale: true,
        reading_revision: 1,
        reading: {
          id: ids.reading,
          occurred_at: '2026-10-31T17:48:00+08:00',
          tz: 'Asia/Kuala_Lumpur',
          question: 'Beta now or later?',
          revision: 3,
        },
      }),
    ]);
    const card = await screen.findByRole('article', { name: 'Beta now or later?' });
    expect(within(card).getByText('Waiting for you')).toBeInTheDocument();
    expect(within(card).getByText(/from Claude app/)).toBeInTheDocument();
    expect(
      within(card).getByText(
        /Written by Claude \(anthropic\/claude-fable-5-1\), sent by the app Claude app\. Not your record yet\./,
      ),
    ).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Open the reading' })).toHaveAttribute(
      'href',
      `/readings/${ids.reading}`,
    );
    expect(
      within(card).getByText(/names a card that is not in your draw: The Magician/),
    ).toBeInTheDocument();
    expect(
      within(card).getByText(/It answers revision 1; the reading is now at revision 3/),
    ).toBeInTheDocument();
    expect(
      within(card).getByText('Accepting creates this prediction and its check-in:'),
    ).toBeInTheDocument();
    expect(within(card).getByText('A decision becomes clearer.')).toBeInTheDocument();
    expect(within(card).getByText(/“2-3 weeks”.*confidence 60%/)).toBeInTheDocument();
    expect(
      screen.getByText(
        /not part of your record: no reading, search, export, statistic or open loop shows them/,
      ),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the text of a hostile body as text', async () => {
    const body = [
      '<script>window.__pwned = 1</script>',
      '<img src=x onerror="window.__pwned = 2">',
      '[click me](javascript:window.__pwned=3)',
      '![x](https://tracker.example/p.png)',
      '<iframe src="https://evil.example"></iframe>',
      '# Heading',
    ].join('\n\n');
    setup([pendingItem(1, { body_markdown: body })]);
    const card = await screen.findByRole('article');
    expect(card.querySelector('script, img, iframe')).toBeNull();
    expect(card.querySelector('a[href^="javascript"]')).toBeNull();
    expect(within(card).getByText(/<script>window\.__pwned = 1<\/script>/)).toBeInTheDocument();
    expect(within(card).getByText('click me')).toBeInTheDocument();
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
    expect(await axeViolations()).toEqual([]);
  });

  it('warns that nothing is read without a structured part, and when it is broken', async () => {
    setup([
      pendingItem(1, { warnings: ['no_trailer'] }),
      pendingItem(2, { warnings: ['trailer_error'], trailer_error: 'bad json' }),
    ]);
    expect(
      await screen.findByText(
        /no structured part at the end, so accepting creates no predictions or check-ins/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/could not be read, so accepting creates no predictions/),
    ).toBeInTheDocument();
  });

  it('accepts as it is, refreshes the badge and says what was created', async () => {
    session.set({
      state: 'logged_in',
      csrf_token: 't',
      user: { name: 'Ada', ui_locale: 'en' },
      pending_count: 2,
    });
    const item = withPrediction(1);
    const api = setup([item, pendingItem(2)], {
      'POST /api/interpretations/:id/accept': () => ({
        interpretation: interpretation(),
        predictions: [prediction()],
      }),
    });
    const first = await screen.findByRole('article', { name: 'Question 1' });
    await userEvent.click(within(first).getByRole('button', { name: /^Accept as it is/ }));
    await confirmAccept('Accept');
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Question 1' })).not.toBeInTheDocument(),
    );
    const call = api.callsTo('POST /api/interpretations/:id/accept')[0];
    expect(call?.input).toMatchObject({ params: { id: item.id }, body: {} });
    expect(toasts.items.at(-1)?.message).toBe(
      'Accepted. It is now part of the reading, labelled as written by Claude, sent by Claude app. One prediction and its check-in were created.',
    );
    expect(toasts.items.at(-1)?.action?.label).toBe('Open the reading');
    await waitFor(() => expect(session.pendingCount).toBe(2)); // the fake count still lists the second one
    expect(screen.getByRole('article', { name: 'Question 2' })).toBeInTheDocument();
    await toasts.items.at(-1)?.action?.run();
    expect(goto).toHaveBeenCalledWith(`/readings/${ids.reading}`);
  });

  it('edits first: starts from the received text, previews it, and sends the edited text', async () => {
    const api = setup([withPrediction(1)]);
    const card = await screen.findByRole('article');
    await userEvent.click(within(card).getByRole('button', { name: /^Edit, then accept/ }));
    const box = within(card).getByRole('textbox', { name: 'Text of the interpretation' });
    expect(box).toHaveValue('The **Moon** asks for patience (1).');
    expect(box).toHaveFocus();
    expect(within(card).getByText(/still shown as written by Claude/)).toBeInTheDocument();
    expect(
      within(card).getByText(/unless your text ends with its own structured JSON block/),
    ).toBeInTheDocument();
    await userEvent.clear(box);
    await userEvent.type(box, 'Trimmed to **one** line.');
    await userEvent.click(within(card).getByRole('tab', { name: 'Preview' }));
    expect(within(card).getByText('one', { selector: 'strong' })).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Accept the edited text' }));
    expect(api.callsTo('POST /api/interpretations/:id/accept')).toHaveLength(0); // asked first
    await confirmAccept('Accept edited text');
    await waitFor(() =>
      expect(api.callsTo('POST /api/interpretations/:id/accept')).toHaveLength(1),
    );
    expect(api.callsTo('POST /api/interpretations/:id/accept')[0]?.input).toMatchObject({
      body: { body_markdown: 'Trimmed to **one** line.' },
    });
    expect(await screen.findByText('Nothing is waiting for you.')).toBeInTheDocument();
  });

  it('will not accept an empty edit, and cancelling changes nothing', async () => {
    const api = setup([pendingItem(1)]);
    const card = await screen.findByRole('article');
    await userEvent.click(within(card).getByRole('button', { name: /^Edit, then accept/ }));
    await userEvent.clear(within(card).getByRole('textbox'));
    expect(within(card).getByText('The text cannot be empty.')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Accept the edited text' })).toBeDisabled();
    await userEvent.click(within(card).getByRole('button', { name: 'Cancel' }));
    expect(within(card).getByText(/The \s*Moon|Moon/)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /^Edit, then accept/ })).toHaveFocus();
    expect(api.callsTo('POST /api/interpretations/:id/accept')).toHaveLength(0);
  });

  it('asks before rejecting, and says the text is kept for the audit log only', async () => {
    const api = setup([pendingItem(1), pendingItem(2)]);
    const first = await screen.findByRole('article', { name: 'Question 1' });
    await userEvent.click(within(first).getByRole('button', { name: /^Reject/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Reject this interpretation?' });
    expect(
      within(dialog).getByText(/kept for the audit log and shown nowhere else/),
    ).toBeInTheDocument();
    expect(api.callsTo('POST /api/interpretations/:id/reject')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.callsTo('POST /api/interpretations/:id/reject')).toHaveLength(0);
    await userEvent.click(within(first).getByRole('button', { name: /^Reject/ }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Reject it' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Question 1' })).not.toBeInTheDocument(),
    );
    expect(api.callsTo('POST /api/interpretations/:id/reject')).toHaveLength(1);
    expect(screen.getByRole('article', { name: 'Question 2' })).toBeInTheDocument();
  });

  it('copes with an item decided somewhere else', async () => {
    setup([pendingItem(1)], {
      'POST /api/interpretations/:id/accept': () => {
        throw new AppError('INTERPRETATION_NOT_PENDING');
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: /^Accept as it is/ }));
    await confirmAccept('Accept');
    expect(await screen.findByText('Nothing is waiting for you.')).toBeInTheDocument();
    expect(toasts.items.at(-1)?.message).toMatch(/no longer waiting|decided somewhere else/);
  });

  it('has an empty state that points to Connected apps', async () => {
    setup([]);
    expect(await screen.findByText('Nothing is waiting for you.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Connected apps' })).toHaveAttribute(
      'href',
      '/settings/apps',
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('can be limited to one app, which the route supports', async () => {
    const api = setup(
      [
        pendingItem(1),
        pendingItem(2, { client: { id: 'mcp_other', name: 'Other', status: 'approved' } }),
      ],
      {},
      { client: 'mcp_claude' },
    );
    expect(await screen.findByRole('article', { name: 'Question 1' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Question 2' })).not.toBeInTheDocument();
    expect(api.callsTo('GET /api/pending')[0]?.input).toMatchObject({
      query: { client_id: 'mcp_claude' },
    });
    expect(await screen.findByText('Only from Claude app')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Show everything that is waiting' })).toHaveAttribute(
      'href',
      '/pending',
    );
  });

  it('can be limited to one reading by reading the queue', async () => {
    const other = '0192f3b2-7c1e-7a00-8000-000000000002';
    setup(
      [
        pendingItem(1),
        pendingItem(2, {
          reading: {
            id: other,
            occurred_at: '2026-10-31T17:48:00+08:00',
            tz: 'UTC',
            question: 'Elsewhere',
            revision: 1,
          },
        }),
      ],
      {},
      { reading: other },
    );
    expect(await screen.findByRole('article', { name: 'Elsewhere' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Question 1' })).not.toBeInTheDocument();
    expect(screen.getByText('Only for one reading')).toBeInTheDocument();
  });

  it('loads more when there is more', async () => {
    const api = installFakeApi({
      'GET /api/connected-apps': () => [],
      'GET /api/pending': ({ query }) =>
        query.cursor
          ? { items: [pendingItem(2)], next_cursor: null }
          : { items: [pendingItem(1)], next_cursor: 'c1' },
    });
    render(PendingQueue);
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByRole('article', { name: 'Question 2' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(api.callsTo('GET /api/pending')).toHaveLength(2);
  });

  it('reads in Chinese and passes axe', async () => {
    i18n.locale = 'zh-CN';
    setup([withPrediction(1, { warnings: ['no_trailer'] })]);
    const card = await screen.findByRole('article');
    expect(within(card).getByText('等你确认')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /^原样采纳/ })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /^编辑后采纳/ })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /^拒绝/ })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await userEvent.click(within(card).getByRole('button', { name: /^编辑后采纳/ }));
    expect(await axeViolations()).toEqual([]);
  });
});

describe('confirming an accept (decision 15)', () => {
  it('says what will happen and accepts nothing until Accept is pressed; Cancel leaves it pending', async () => {
    const api = setup([withPrediction(1), pendingItem(2)]);
    const first = await screen.findByRole('article', { name: 'Question 1' });
    const accept = within(first).getByRole('button', { name: /^Accept as it is/ });
    await userEvent.click(accept);
    const dialog = await screen.findByRole('dialog', { name: 'Accept this interpretation?' });
    expect(
      within(dialog).getByText(
        'The text is added to the reading “Question 1”, labelled as written by Claude, sent by Claude app.',
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'One prediction and its check-in are created from its structured part.',
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'From then on it appears in search, exports and statistics, and apps that may read your readings can see it.',
      ),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    expect(api.callsTo('POST /api/interpretations/:id/accept')).toHaveLength(0);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.callsTo('POST /api/interpretations/:id/accept')).toHaveLength(0);
    expect(screen.getByRole('article', { name: 'Question 1' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Question 2' })).toBeInTheDocument();
    await waitFor(() => expect(accept).toHaveFocus());
  });

  it('says plainly when accepting creates no predictions', async () => {
    setup([pendingItem(1)]);
    await userEvent.click(await screen.findByRole('button', { name: /^Accept as it is/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Accept this interpretation?' });
    expect(
      within(dialog).getByText(
        'No predictions or check-ins are created: its structured part has none.',
      ),
    ).toBeInTheDocument();
  });

  it('confirms an edited text too, and cancelling keeps the edit open', async () => {
    const api = setup([withPrediction(1)]);
    const card = await screen.findByRole('article');
    await userEvent.click(within(card).getByRole('button', { name: /^Edit, then accept/ }));
    const box = within(card).getByRole('textbox', { name: 'Text of the interpretation' });
    await userEvent.clear(box);
    await userEvent.type(box, 'My trimmed version.');
    await userEvent.click(within(card).getByRole('button', { name: 'Accept the edited text' }));
    const dialog = await screen.findByRole('dialog', { name: 'Accept this interpretation?' });
    expect(
      within(dialog).getByText(/The text as you edited it is added to the reading “Question 1”/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/come from the structured part at the end of your text/),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.callsTo('POST /api/interpretations/:id/accept')).toHaveLength(0);
    expect(within(card).getByRole('textbox', { name: 'Text of the interpretation' })).toHaveValue(
      'My trimmed version.',
    );
  });

  it('keeps the dialog open and says so when accepting fails, then succeeds on retry', async () => {
    let attempt = 0;
    const api = setup([pendingItem(1)], {
      'POST /api/interpretations/:id/accept': () => {
        if (attempt++ === 0) throw new AppError('SERVICE_UNAVAILABLE');
        return { interpretation: interpretation(), predictions: [] };
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: /^Accept as it is/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Accept this interpretation?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Accept' }));
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Question 1' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Accept' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/interpretations/:id/accept')).toHaveLength(2),
    );
    expect(await screen.findByText('Nothing is waiting for you.')).toBeInTheDocument();
  });

  it('keeps Reject on its own confirmation', async () => {
    setup([pendingItem(1)]);
    await userEvent.click(await screen.findByRole('button', { name: /^Reject/ }));
    expect(
      await screen.findByRole('dialog', { name: 'Reject this interpretation?' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('dialog', { name: 'Accept this interpretation?' }),
    ).not.toBeInTheDocument();
  });

  it('asks in Chinese too', async () => {
    i18n.locale = 'zh-CN';
    setup([withPrediction(1)]);
    await userEvent.click(await screen.findByRole('button', { name: /^原样采纳/ }));
    const dialog = await screen.findByRole('dialog', { name: '采纳这条解读吗？' });
    expect(within(dialog).getByText(/文字会加到占卜“Question 1”里/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: '采纳' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the Pending page also lists permission requests', () => {
  const request = permissionRequest({
    client: { id: 'mcp_claude', name: 'Claude', kind: 'oauth', status: 'approved' },
  });

  it('shows both lists as tabs with their counts, proposals first, and nothing opens by itself', async () => {
    session.set({
      state: 'logged_in',
      csrf_token: 't',
      user: { name: 'Ada', ui_locale: 'en' },
      pending_count: 1,
      permission_request_count: 2,
    });
    setup([pendingItem(1)]);
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((t) => t.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Proposed text 1',
      'Permission requests 2',
    ]);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('article', { name: 'Question 1' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens on the requests tab when asked to, and tells the address when the tab is chosen', async () => {
    const chosen: string[] = [];
    installFakeApi({
      'GET /api/connected-apps': () => [connectedApp()],
      'GET /api/pending': () => ({ items: [], next_cursor: null }),
      'GET /api/permission-requests': () => ({ items: [request] }),
      'GET /api/mcp/status': () => mcpStatus(),
    });
    render(PendingQueue, { tab: 'requests', ontab: (id) => chosen.push(id) });
    expect(await screen.findByRole('article', { name: 'Claude' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Permission requests/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await userEvent.click(screen.getByRole('tab', { name: /Proposed text/ }));
    expect(chosen).toEqual(['proposals']);
  });
});
