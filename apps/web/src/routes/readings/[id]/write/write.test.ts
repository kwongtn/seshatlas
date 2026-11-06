import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goto, interpretation, setPage, uid } from '#lib/llm/test-fixtures.svelte.js';
import { axeViolations } from '../../../../test/axe.js';
import { installFakeApi } from '../../../../test/fake-api.js';
import { ids, readingDetail } from '../../../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

const MINE = interpretation({
  id: uid('c', 7),
  author: { type: 'human', name: 'Mei' },
  channel: 'manual',
  body_markdown: 'First draft.',
  language: 'en',
});

function setup(href: string) {
  const detail = readingDetail();
  detail.interpretations = [interpretation(), MINE];
  const api = installFakeApi({
    'GET /api/readings/:id': () => detail,
    'POST /api/readings/:id/interpretations': () => ({ interpretation: MINE, predictions: [] }),
    'PATCH /api/interpretations/:id': ({ body }) => ({
      ...MINE,
      body_markdown: body.body_markdown ?? '',
    }),
  });
  setPage(href, { id: ids.reading });
  render(Page);
  return api;
}

beforeEach(() => localStorage.clear());

describe('Write screen', () => {
  it('previews Markdown and saves your own interpretation', async () => {
    const api = setup(`/readings/${ids.reading}/write`);
    await userEvent.type(
      await screen.findByRole('textbox', { name: /Your interpretation/ }),
      '# Patience{Enter}Wait **calmly**.',
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Preview' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Patience' })).toBeInTheDocument();
    expect(screen.getByText('calmly').tagName).toBe('STRONG');
    expect(screen.getByText('Written by you')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(goto).toHaveBeenCalledWith(`/readings/${ids.reading}`));
    expect(api.callsTo('POST /api/readings/:id/interpretations')[0]?.input).toMatchObject({
      body: { channel: 'manual', body_markdown: '# Patience\nWait **calmly**.' },
    });
  });

  it('edits only your own text, with PATCH', async () => {
    const api = setup(`/readings/${ids.reading}/write?edit=${MINE.id}`);
    const box = await screen.findByRole('textbox', { name: /Your interpretation/ });
    expect(box).toHaveValue('First draft.');
    await userEvent.type(box, ' Revised.');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.callsTo('PATCH /api/interpretations/:id')).toHaveLength(1));
    expect(api.callsTo('PATCH /api/interpretations/:id')[0]?.input).toEqual({
      params: { id: MINE.id },
      body: { body_markdown: 'First draft. Revised.', language: 'en' },
    });
  });

  it('refuses to edit a model reply', async () => {
    setup(`/readings/${ids.reading}/write?edit=${ids.interpretation}`);
    expect(
      await screen.findByText('This interpretation cannot be edited here'),
    ).toBeInTheDocument();
  });
});
