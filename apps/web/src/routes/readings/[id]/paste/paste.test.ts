import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '#lib/i18n/index.svelte.js';
import { recentModels } from '#lib/llm/recent.js';
import { exportRecord, goto, interpretation, setPage, uid } from '#lib/llm/test-fixtures.svelte.js';
import { axeViolations } from '../../../../test/axe.js';
import { installFakeApi } from '../../../../test/fake-api.js';
import { ids, readingDetail } from '../../../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

const OLDER = uid('e', 2);
const TRAILER = {
  seshatlas_trailer: 1,
  summary: 'Steady work, then a wait.',
  themes: ['patience', 'craft'],
  predictions: [{ text: 'The beta is ready', horizon: { relative: '2-3 weeks' } }],
  questions_for_querent: ['Who decides the date?'],
  cards_referenced: ['The Moon', 'Eight of Pentacles', 'The Tower'],
  flags: ['insufficient_context'],
};
const REPLY = `The **Moon** asks for patience. You can see that the work is steady, and it will be ready when the team is.\n\n\`\`\`json\n${JSON.stringify(TRAILER, null, 2)}\n\`\`\`\n`;
const BROKEN =
  'A calm answer.\n\n```json\n{ "seshatlas_trailer": 1, "predictions": [ { "text": 42 } ] }\n```\n';

function setup() {
  const api = installFakeApi({
    'GET /api/readings/:id': () => readingDetail(),
    'GET /api/readings/:id/exports': () => [
      exportRecord(),
      exportRecord({ id: OLDER, created_at: '2026-10-30T10:00:00+08:00' }),
    ],
    'POST /api/readings/:id/interpretations': () => ({
      interpretation: interpretation(),
      predictions: [],
    }),
  });
  setPage(`/readings/${ids.reading}/paste`, { id: ids.reading });
  render(Page);
  return api;
}

async function fill(
  reply: string,
  labels = { text: /The full reply/, provider: /Provider/, model: /Model/ },
) {
  const box = await screen.findByRole('textbox', { name: labels.text });
  await userEvent.click(box);
  await userEvent.paste(reply);
  await userEvent.type(screen.getByRole('combobox', { name: labels.provider }), 'anthropic');
  await userEvent.type(screen.getByRole('combobox', { name: labels.model }), 'claude-fable-5-1');
}

beforeEach(() => {
  localStorage.clear();
  i18n.locale = 'en';
});

describe('Paste-back screen', () => {
  it('previews the trailer, flags an invented card and saves the reply as pasted', async () => {
    const api = setup();
    await fill(REPLY);
    const found = screen.getByRole('region', { name: 'What the reply contains' });
    expect(await within(found).findByText('Steady work, then a wait.')).toBeInTheDocument();
    expect(within(found).getByText('The beta is ready')).toBeInTheDocument();
    // "2-3 weeks" from 31 Oct: dates from the core horizon grammar, check-in at the end.
    expect(
      within(found).getByText(/“2-3 weeks” · Nov 14, 2026 – Nov 21, 2026 · Check in Nov 21, 2026/),
    ).toBeInTheDocument();
    expect(within(found).getByText('Who decides the date?')).toBeInTheDocument();
    expect(within(found).getByText('Says it needs more context')).toBeInTheDocument();
    const warning = within(found).getByRole('alert');
    expect(warning).toHaveTextContent('The Tower');
    expect(warning).not.toHaveTextContent('Moon');
    expect(
      screen.getByText('It will be shown as “Written by anthropic/claude-fable-5-1”.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /Detect automatically \(looks like English\)/ }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'Save the reply' }));
    await waitFor(() => expect(goto).toHaveBeenCalledWith(`/readings/${ids.reading}`));
    const [post] = api.callsTo('POST /api/readings/:id/interpretations');
    expect(post?.input).toMatchObject({
      params: { id: ids.reading },
      body: {
        channel: 'paste',
        body_markdown: REPLY,
        author: { provider: 'anthropic', model: 'claude-fable-5-1' },
        export_record_id: ids.exportRecord, // the most recent export by default
      },
    });
    expect(post?.input).not.toHaveProperty('body.language');
    expect(recentModels()).toEqual({
      providers: ['anthropic'],
      models: [{ provider: 'anthropic', model: 'claude-fable-5-1' }],
    });
  });

  it('notes a broken trailer calmly and still saves the full text', async () => {
    const api = setup();
    await fill(BROKEN);
    expect(
      await screen.findByText(/could not be read\. The reply is still saved exactly as pasted/),
    ).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: /Answers the export/ }),
      'none',
    );
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'en');
    await userEvent.click(screen.getByRole('button', { name: 'Save the reply' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/readings/:id/interpretations')).toHaveLength(1),
    );
    expect(api.callsTo('POST /api/readings/:id/interpretations')[0]?.input).toMatchObject({
      body: { channel: 'paste', body_markdown: BROKEN, language: 'en', export_record_id: null },
    });
  });

  it('asks for the reply, provider and model before saving', async () => {
    const api = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Save the reply' }));
    expect(screen.getByText('Paste the reply first.')).toBeInTheDocument();
    expect(screen.getByText('Name the provider.')).toBeInTheDocument();
    expect(screen.getByText('Name the model.')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('combobox', { name: /Provider/ }), 'Open AI');
    expect(
      screen.getByText('Use lowercase letters, digits, dots, dashes or underscores.'),
    ).toBeInTheDocument();
    expect(api.callsTo('POST /api/readings/:id/interpretations')).toHaveLength(0);
  });

  it('has no axe violations in Chinese', async () => {
    i18n.locale = 'zh-CN';
    setup();
    await fill(REPLY, { text: /完整回复/, provider: /提供方/, model: /模型/ });
    expect(await screen.findByText('Steady work, then a wait.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: '粘贴回复' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
