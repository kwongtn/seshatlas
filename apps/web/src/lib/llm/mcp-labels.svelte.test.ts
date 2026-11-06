import { render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { ids } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { appNames } from '../mcp/apps.svelte.js';
import { connectedApp, pendingItem } from '../mcp/test-fixtures.js';
import AuthorLine from './AuthorLine.svelte';
import { destinationLabel, isToolCall } from './labels.js';
import PendingNote from './PendingNote.svelte';
import { exportRecord, interpretation } from './test-fixtures.svelte.js';

vi.mock('$app/state', () => import('./test-fixtures.svelte.js'));

beforeEach(() => {
  i18n.locale = 'en';
  appNames.clear();
  session.reset();
});

const login = (pending: number) =>
  session.set({
    state: 'logged_in',
    csrf_token: 't',
    user: { name: 'Ada', ui_locale: 'en' },
    pending_count: pending,
  });

describe('pending note on a reading', () => {
  it('counts the items for this reading and links to the queue limited to it', async () => {
    login(3);
    const other = '0192f3b2-7c1e-7a00-8000-000000000002';
    const api = installFakeApi({
      'GET /api/pending': () => ({
        items: [
          pendingItem(1),
          pendingItem(2),
          pendingItem(3, {
            reading: {
              id: other,
              occurred_at: '2026-10-31T17:48:00+08:00',
              tz: 'UTC',
              question: 'x',
              revision: 1,
            },
          }),
        ],
        next_cursor: null,
      }),
    });
    render(PendingNote, { readingId: ids.reading });
    const link = await screen.findByRole('link', { name: '2 pending' });
    expect(link).toHaveAttribute('href', `/pending?reading=${ids.reading}`);
    expect(api.callsTo('GET /api/pending')[0]?.input).toMatchObject({ query: { limit: 100 } });
    expect(await axeViolations()).toEqual([]);
  });

  it('asks nothing while the queue is empty, and shows nothing when none is for this reading', async () => {
    login(0);
    const api = installFakeApi({ 'GET /api/pending': () => ({ items: [], next_cursor: null }) });
    const { unmount } = render(PendingNote, { readingId: ids.reading });
    await new Promise((r) => setTimeout(r, 30));
    expect(api.callsTo('GET /api/pending')).toHaveLength(0);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    unmount();
    login(1);
    render(PendingNote, { readingId: ids.reading2 });
    await waitFor(() => expect(api.callsTo('GET /api/pending')).toHaveLength(1));
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('who wrote an accepted interpretation', () => {
  const viaApp = (clientId: string | null) =>
    interpretation({
      channel: clientId ? 'mcp' : 'paste',
      author: {
        type: 'llm',
        name: 'Claude',
        provider: 'anthropic',
        model: 'claude-fable-5-1',
        client_id: clientId,
      },
    });

  it('says which app it came through', async () => {
    installFakeApi({ 'GET /api/connected-apps': () => [connectedApp({ name: 'Claude app' })] });
    render(AuthorLine, { interpretation: viaApp('mcp_claude'), revision: 1, tz: 'UTC' });
    expect(await screen.findByText('via Claude app')).toBeInTheDocument();
    expect(screen.getByText('Written by Claude (anthropic/claude-fable-5-1)')).toBeInTheDocument();
  });

  it('says so when the app was deleted, and says nothing for pasted text', async () => {
    installFakeApi({ 'GET /api/connected-apps': () => [] });
    const { unmount } = render(AuthorLine, {
      interpretation: viaApp('mcp_gone'),
      revision: 1,
      tz: 'UTC',
    });
    expect(await screen.findByText('via a deleted app')).toBeInTheDocument();
    unmount();
    render(AuthorLine, { interpretation: viaApp(null), revision: 1, tz: 'UTC' });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/^via /)).not.toBeInTheDocument();
  });
});

describe('what has left the system', () => {
  it('calls a tool response "sent to <app> by a tool call" and a bundle "sent to <app>"', async () => {
    installFakeApi({ 'GET /api/connected-apps': () => [connectedApp({ name: 'Claude app' })] });
    await appNames.load();
    const tool = exportRecord({
      destination: 'mcp:mcp_claude',
      prompt_ref: null,
      variant: 'minimal',
    });
    const bundle = exportRecord({ destination: 'mcp:mcp_claude' });
    expect(destinationLabel(tool)).toBe('Sent to Claude app by a tool call');
    expect(isToolCall(tool)).toBe(true);
    expect(destinationLabel(bundle)).toBe('Sent to Claude app');
    expect(isToolCall(bundle)).toBe(false);
    expect(destinationLabel(exportRecord({ destination: 'mcp:mcp_gone', prompt_ref: null }))).toBe(
      'Sent to a deleted app by a tool call',
    );
    expect(destinationLabel(exportRecord({ destination: 'clipboard' }))).toBe('Copied');
    i18n.locale = 'zh-CN';
    expect(destinationLabel(tool)).toBe('已通过工具调用发送给 Claude app');
  });
});
