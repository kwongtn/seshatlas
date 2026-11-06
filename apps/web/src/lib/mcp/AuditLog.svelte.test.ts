import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { ids } from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import { goto, setPage } from '../llm/test-fixtures.svelte.js';
import { settings } from '../settings.svelte.js';
import AuditLog from './AuditLog.svelte';
import { appNames } from './apps.svelte.js';
import { auditEvent, connectedApp } from './test-fixtures.js';

vi.mock('$app/state', () => import('../llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));

beforeEach(() => {
  i18n.locale = 'en';
  settings.reset();
  appNames.clear();
  setPage('/settings/audit');
});

type Handlers = Parameters<typeof installFakeApi>[0];
const setup = (items = [auditEvent(1)], extra: Handlers = {}) => {
  const api = installFakeApi({
    'GET /api/connected-apps': () => [connectedApp({ name: 'Claude app' })],
    'GET /api/audit-events': () => ({ items, next_cursor: null }),
    ...extra,
  });
  render(AuditLog);
  return api;
};

describe('audit log', () => {
  it('reads each event as a sentence with the app’s name, the result and the target', async () => {
    setup([
      auditEvent(1, { details: { tool: 'get_reading', result: 'ok' } }),
      auditEvent(2, {
        details: { tool: 'get_entity', result: 'FORBIDDEN', ids: ['x', 'y'] },
        target_type: 'entity',
        target_id: ids.interpretation,
      }),
      auditEvent(3, {
        actor: 'user',
        action: 'mcp.client_revoked',
        target_type: 'oauth_client',
        target_id: 'mcp_claude',
        details: {},
      }),
      auditEvent(4, {
        actor: 'mcp:mcp_gone',
        details: { tool: 'search_readings', result: 'CONSENT_REQUIRED' },
        target_type: 'server',
        target_id: null,
      }),
    ]);
    const list = await screen.findByRole('list', { name: 'Events, newest first' });
    await waitFor(() =>
      expect(within(list).getAllByText('Claude app used the tool get_reading.')).toHaveLength(1),
    );
    expect(within(list).getByText('Done')).toBeInTheDocument();
    expect(within(list).getByText('Refused: missing permission')).toBeInTheDocument();
    expect(within(list).getByText('and 1 more')).toBeInTheDocument();
    expect(within(list).getByText('You revoked Claude app.')).toBeInTheDocument();
    expect(
      within(list).getByText('An app that was deleted used the tool search_readings.'),
    ).toBeInTheDocument();
    expect(within(list).getByText('Held back: no consent')).toBeInTheDocument();
    expect(within(list).getAllByRole('link', { name: /^Reading / })[0]).toHaveAttribute(
      'href',
      `/readings/${ids.reading}`,
    );
    expect(within(list).getByRole('link', { name: /^Person or thing / })).toHaveAttribute(
      'href',
      `/entities/${ids.interpretation}`,
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('shows metadata only, even when the server sends more', async () => {
    setup([
      auditEvent(1, {
        details: { tool: 'get_reading', result: 'ok', body: 'THE PRIVATE TEXT', name: 'Alex Tan' },
      }),
    ]);
    await screen.findByRole('list');
    expect(document.body.textContent).not.toContain('THE PRIVATE TEXT');
    expect(document.body.textContent).not.toContain('Alex Tan');
    expect(screen.getByText(/never what was said/)).toBeInTheDocument();
  });

  it('filters by who and what through the address', async () => {
    const api = setup();
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Who' }), 'mcp:');
    expect(goto).toHaveBeenLastCalledWith(
      '/settings/audit?actor=mcp%3A',
      expect.objectContaining({ replace: true }),
    );
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'What' }),
      'interpretation.accepted',
    );
    expect(String(goto.mock.lastCall?.[0])).toContain('action=interpretation.accepted');
    // the address drives the query
    setPage('/settings/audit?actor=mcp%3Amcp_claude&action=mcp.tool_call');
    await waitFor(() =>
      expect(api.callsTo('GET /api/audit-events').at(-1)?.input).toMatchObject({
        query: { actor: 'mcp:mcp_claude', action: 'mcp.tool_call' },
      }),
    );
    expect(
      await screen.findByRole('option', { name: 'Claude app (tool calls)' }),
    ).toBeInTheDocument();
  });

  it('offers older events with the cursor', async () => {
    const api = installFakeApi({
      'GET /api/connected-apps': () => [],
      'GET /api/audit-events': ({ query }) =>
        query.cursor
          ? {
              items: [auditEvent(2, { details: { tool: 'older_one', result: 'ok' } })],
              next_cursor: null,
            }
          : { items: [auditEvent(1)], next_cursor: 'c1' },
    });
    render(AuditLog);
    await userEvent.click(await screen.findByRole('button', { name: 'Load older events' }));
    expect(await screen.findByText(/older_one/)).toBeInTheDocument();
    expect(api.callsTo('GET /api/audit-events').at(-1)?.input).toMatchObject({
      query: { cursor: 'c1' },
    });
    expect(screen.queryByRole('button', { name: 'Load older events' })).not.toBeInTheDocument();
  });

  it('has an empty state', async () => {
    setup([]);
    expect(
      await screen.findByText('Nothing has been recorded yet for this filter.'),
    ).toBeInTheDocument();
  });

  it('reads in Chinese and passes axe', async () => {
    i18n.locale = 'zh-CN';
    setup([
      auditEvent(1),
      auditEvent(2, {
        actor: 'user',
        action: 'interpretation.rejected',
        target_type: 'interpretation',
        details: {},
      }),
    ]);
    await screen.findByRole('list', { name: '事件列表，最新的在前' });
    await waitFor(() =>
      expect(screen.getByText('Claude app使用了工具 get_reading。')).toBeInTheDocument(),
    );
    expect(screen.getByText('你拒绝了一条解读。')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
