// The per-client audit card (M9 W3): fixed phrases only, newest first, "Show more" follows next_cursor.
import type { ClientAuditItem } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { installFakeApi } from '../../../test/fake-api.js';
import { loadArea, setUiLocale } from '../../i18n/index.svelte.js';
import { uid } from '../../llm/test-fixtures.svelte.js';
import ClientAuditCard from './ClientAuditCard.svelte';

beforeAll(() => loadArea('professionalReport'));
afterEach(() => setUiLocale('en'));

const ID = uid('d', 1);
const item = (n: number, over: Partial<ClientAuditItem> = {}): ClientAuditItem => ({
  at: `2026-11-${String(30 - n).padStart(2, '0')}T10:00:00+08:00`,
  kind: 'export',
  summary: 'export.bundle',
  ref: { type: 'reading', id: uid('0', n) },
  actor: 'user',
  ...over,
});

describe('ClientAuditCard', () => {
  it('writes each line from a fixed phrase and the actor, and links only readings', async () => {
    installFakeApi({
      'GET /api/entities/:id/audit': () => ({
        items: [
          item(1),
          item(2, { kind: 'mcp', summary: 'mcp.read', actor: 'mcp:abc-secret-client' }),
          item(3, {
            kind: 'consent',
            summary: 'consent.granted',
            ref: { type: 'consent', id: uid('9', 1) },
          }),
          item(4, {
            kind: 'report',
            summary: 'report.created',
            ref: { type: 'report', id: uid('9', 2) },
          }),
          item(5, {
            kind: 'report',
            summary: 'report.deleted',
            ref: { type: 'reading', id: uid('0', 5) },
          }),
          item(6, { kind: 'subject_export', summary: 'subject_export.created', ref: null }),
          item(7, { kind: 'retention', summary: 'retention.due', ref: null, actor: 'system' }),
          item(8, { summary: 'something.new', ref: null, actor: 'robot' }),
        ],
        next_cursor: null,
      }),
    });
    render(ClientAuditCard, { id: ID, tz: 'Asia/Kuala_Lumpur' });
    const region = within(await screen.findByRole('region', { name: 'Access and activity' }));
    const lines = await region.findAllByRole('listitem');
    expect(lines).toHaveLength(8);
    expect(lines[0]).toHaveTextContent('A bundle for a model was exported with this person in it.');
    expect(lines[0]).toHaveTextContent('You');
    expect(lines[1]).toHaveTextContent('A connected app read a reading that includes this person.');
    expect(lines[1]).toHaveTextContent('A connected app');
    // The client id of the app never reaches the page.
    expect(document.body).not.toHaveTextContent('abc-secret-client');
    expect(lines[2]).toHaveTextContent('Consent was recorded: this person agreed.');
    expect(lines[3]).toHaveTextContent('A report was created.');
    expect(lines[4]).toHaveTextContent('A report was deleted.');
    expect(lines[5]).toHaveTextContent('Everything about this person was downloaded.');
    expect(lines[6]).toHaveTextContent(
      'The retention period passed and this person was listed for review.',
    );
    expect(lines[6]).toHaveTextContent('Seshatlas');
    expect(lines[7]).toHaveTextContent('Other activity.');
    expect(lines[7]).toHaveTextContent('Another actor');
    expect(lines[7]).not.toHaveTextContent('something.new');
    // A reading is a link; a consent or a report (no reading id to reach its page) is plain text.
    const links = region.getAllByRole('link', { name: 'Open the reading' });
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      `/readings/${uid('0', 1)}`,
      `/readings/${uid('0', 2)}`,
      `/readings/${uid('0', 5)}`,
    ]);
    expect(region.queryByRole('button', { name: 'Show more' })).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('asks for the next page with the cursor and appends it, until there is no cursor', async () => {
    const user = userEvent.setup({ delay: null });
    const api = installFakeApi({
      'GET /api/entities/:id/audit': ({ query }) =>
        query.cursor === 'c1'
          ? { items: [item(3), item(4, { summary: 'report.created' })], next_cursor: null }
          : { items: [item(1), item(2)], next_cursor: 'c1' },
    });
    render(ClientAuditCard, { id: ID, tz: 'UTC' });
    const more = await screen.findByRole('button', { name: 'Show more' });
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    await user.click(more);
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(4));
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    const calls = api.callsTo('GET /api/entities/:id/audit');
    expect(calls.map((c) => (c.input as { query: { cursor?: string } }).query.cursor)).toEqual([
      undefined,
      'c1',
    ]);
    expect(calls.every((c) => (c.input as { params: { id: string } }).params.id === ID)).toBe(true);
  });

  it('says so when nothing has happened, and reads in Simplified Chinese', async () => {
    installFakeApi({ 'GET /api/entities/:id/audit': () => ({ items: [], next_cursor: null }) });
    render(ClientAuditCard, { id: ID, tz: 'UTC' });
    expect(await screen.findByText('Nothing has been recorded for this person yet.')).toBeVisible();
    await setUiLocale('zh-CN');
    expect(await screen.findByText('这个人还没有任何记录。')).toBeVisible();
    expect(screen.getByRole('region', { name: '访问与活动' })).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });
});
