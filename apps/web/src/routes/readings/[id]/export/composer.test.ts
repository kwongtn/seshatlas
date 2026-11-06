// The prompt composer on the export screen (SPEC §10.3): pool and template panes, button and drag reordering,
// live preview with the token line, variables with unknown ones flagged, saving to the personal pack.
import type { PersonalPrompts, PromptCatalog } from '@seshatlas/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastHost from '#lib/components/ToastHost.svelte';
import { i18n } from '#lib/i18n/index.svelte.js';
import {
  bundleRender,
  polyfillDialog,
  promptCatalog,
  setPage,
} from '#lib/llm/test-fixtures.svelte.js';
import { settings as appSettings } from '#lib/settings.svelte.js';
import { toasts } from '#lib/toast.svelte.js';
import { axeViolations } from '../../../../test/axe.js';
import { installFakeApi } from '../../../../test/fake-api.js';
import { ids, readingDetail, settings } from '../../../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

const MINE = 'user-prompts@1.0.0';
const NOW = '2026-11-05T10:00:00+08:00';

/** The built-in catalog plus one block and one template of the person's own. */
function catalogWithMine(): PromptCatalog {
  const base = promptCatalog();
  return {
    blocks: [
      ...base.blocks,
      {
        id: 'persona.my-1a2b3c4d',
        category: 'persona',
        title: 'My voice',
        body: 'Speak plainly to {{querent.name}}.',
        toggle: null,
        methods: [],
        pack_ref: MINE,
      },
    ],
    templates: [
      ...base.templates,
      {
        id: 'tpl.my-aaaa1111',
        version: 1,
        name: 'My reading',
        description: null,
        blocks: ['persona.my-1a2b3c4d', 'method.tarot-core', 'guardrail.no-fatalism'],
        order_mode: 'category',
        default_toggles: {},
        default_variant: 'full',
        variables: {},
        pack_ref: MINE,
      },
    ],
  };
}

const storedMine: PersonalPrompts = {
  blocks: [
    {
      id: 'persona.my-1a2b3c4d',
      category: 'persona',
      title: { en: 'My voice' },
      body: { en: 'Speak plainly to {{querent.name}}.' },
      created_at: NOW,
      updated_at: NOW,
      deleted_at: null,
    },
  ],
  templates: [
    {
      id: 'tpl.my-aaaa1111',
      version: 1,
      name: { en: 'My reading' },
      blocks: ['persona.my-1a2b3c4d', 'method.tarot-core', 'guardrail.no-fatalism'],
      order_mode: 'category',
      variables: {},
      created_at: NOW,
      updated_at: NOW,
      deleted_at: null,
    },
  ],
};

function setup(
  locale: 'en' | 'zh-CN' = 'en',
  more: { name: string; missing: boolean; reason?: string }[] = [],
) {
  appSettings.reset();
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: locale }),
    'GET /api/readings/:id': () => readingDetail(),
    'GET /api/prompts': () => catalogWithMine(),
    'GET /api/prompts/personal': () => storedMine,
    'GET /api/readings/:id/exports': () => [],
    'POST /api/readings/:id/bundle-preview': ({ body }) => {
      const blocks = body.template_draft?.blocks ?? [];
      return bundleRender(
        `# Preview\n\nblocks: ${blocks.join(' ')}\ntone: ${body.template_draft?.variables?.tone ?? '⟨missing: tone⟩'}`,
        {
          token_estimate: 100 + blocks.length * 10,
          token_budget: 8000,
          variables: [
            { name: 'querent.name', missing: false },
            { name: 'tone', missing: !body.template_draft?.variables?.tone },
            ...more,
          ],
        },
      );
    },
    'POST /api/prompts/personal/templates': ({ body }) => ({
      id: 'tpl.my-bbbb2222',
      version: 1,
      ...body,
      order_mode: body.order_mode ?? 'category',
      variables: body.variables ?? {},
      created_at: NOW,
      updated_at: NOW,
      deleted_at: null,
    }),
    'PUT /api/prompts/personal/templates/:id': ({ params, body }) => ({
      id: params.id,
      version: 2,
      ...body,
      order_mode: body.order_mode ?? 'category',
      variables: body.variables ?? {},
      created_at: NOW,
      updated_at: NOW,
      deleted_at: null,
    }),
    'POST /api/prompts/personal/blocks': ({ body }) => ({
      id: `${body.category}.my-99999999`,
      ...body,
      created_at: NOW,
      updated_at: NOW,
      deleted_at: null,
    }),
    'DELETE /api/prompts/personal/:kind/:id': ({ params }) => ({ id: params.id, deleted_at: NOW }),
    'POST /api/prompts/personal/:kind/:id/restore': ({ params }) => ({
      id: params.id,
      deleted_at: null,
    }),
  });
  setPage(`/readings/${ids.reading}/export`, { id: ids.reading });
  render(ToastHost);
  render(Page);
  return api;
}

const blockList = () => screen.getByRole('list', { name: 'Blocks in this template' });
const titles = () =>
  within(blockList())
    .getAllByRole('listitem')
    .map((li) => li.querySelector('.name')?.textContent);
const lastDraft = (api: ReturnType<typeof setup>) =>
  api.callsTo('POST /api/readings/:id/bundle-preview').at(-1)?.input as {
    body: {
      template_draft: { blocks: string[]; order_mode: string; variables: Record<string, string> };
    };
  };

beforeEach(() => {
  i18n.locale = 'en';
  polyfillDialog();
});
afterEach(() => toasts.clear());

describe('Prompt composer', () => {
  it('starts from the standard template of the method, in category order, and groups the pool', async () => {
    const api = setup();
    await screen.findByText(/# Preview/);
    expect(titles()).toEqual([
      'Reflective tarot reader',
      'Tarot: read by position',
      'Include the querent’s profile',
      'Concise answer with JSON trailer',
      'No fatalism',
    ]);
    expect(lastDraft(api).body).toMatchObject({ template_id: 'tpl.standard-tarot' });
    const pool = screen.getByRole('region', { name: 'Blocks' });
    expect(within(pool).getByRole('heading', { name: /^Persona/ })).toBeInTheDocument();
    expect(within(pool).getByRole('heading', { name: /^Guardrails/ })).toBeInTheDocument();
    // Built-in blocks are read-only (duplicate to edit); your own can be edited and deleted.
    expect(within(pool).queryByRole('button', { name: /^Edit “Reflective/ })).toBeNull();
    expect(
      within(pool).getByRole('button', { name: /^Duplicate “Reflective/ }),
    ).toBeInTheDocument();
    expect(within(pool).getByRole('button', { name: 'Edit “My voice”' })).toBeInTheDocument();
    expect(within(pool).getByRole('button', { name: 'Delete “My voice”' })).toBeInTheDocument();
    expect(
      screen.getByText('Prompt size now: about 150 tokens, budget 8,000.'),
    ).toBeInTheDocument();
  });

  it('searches the pool by title and text', async () => {
    setup();
    await screen.findByText(/# Preview/);
    const search = screen.getByRole('searchbox', { name: 'Search blocks' });
    await userEvent.type(search, 'plainly');
    const pool = screen.getByRole('region', { name: 'Blocks' });
    expect(within(pool).getByText('My voice')).toBeInTheDocument();
    expect(within(pool).queryByText('No fatalism')).toBeNull();
    await userEvent.clear(search);
    await userEvent.type(search, 'zzzz');
    expect(await within(pool).findByText('No block matches your search.')).toBeInTheDocument();
  });

  it('adds, moves with buttons, announces, and removes; the preview follows each edit', async () => {
    const api = setup();
    await screen.findByText(/# Preview/);
    await userEvent.click(
      screen.getByRole('button', { name: 'Add “Traditional tarot reader” to the template' }),
    );
    expect(titles().slice(0, 2)).toEqual(['Reflective tarot reader', 'Traditional tarot reader']);
    await waitFor(() =>
      expect(lastDraft(api).body.template_draft.blocks).toContain('persona.traditional-reader'),
    );
    await screen.findByText('Prompt size now: about 160 tokens, budget 8,000.');

    const up = screen.getByRole('button', { name: 'Move “Traditional tarot reader” up' });
    await userEvent.click(up);
    expect(titles().slice(0, 2)).toEqual(['Traditional tarot reader', 'Reflective tarot reader']);
    expect(
      screen.getByText('“Traditional tarot reader” is now number 1 of 6.'),
    ).toBeInTheDocument();
    // At the top it cannot go further up, and the keyboard stays on a working control.
    expect(
      screen.getByRole('button', { name: 'Move “Traditional tarot reader” up' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Move “Traditional tarot reader” down' }),
    ).toHaveFocus();
    await waitFor(() =>
      expect(lastDraft(api).body.template_draft.blocks.slice(0, 2)).toEqual([
        'persona.traditional-reader',
        'persona.reflective-reader',
      ]),
    );

    await userEvent.click(
      screen.getByRole('button', { name: 'Remove “Traditional tarot reader” from the template' }),
    );
    expect(titles()).not.toContain('Traditional tarot reader');
    expect(
      screen.getByText('“Traditional tarot reader” removed from the template.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(lastDraft(api).body.template_draft.blocks).not.toContain('persona.traditional-reader'),
    );
  });

  it('keeps a block among its own category until the order is manual', async () => {
    const api = setup();
    await screen.findByText(/# Preview/);
    const up = () => screen.getByRole('button', { name: 'Move “No fatalism” up' });
    expect(up()).toBeDisabled(); // the only guardrail: the category above is not its own
    await userEvent.click(screen.getByRole('radio', { name: 'Manual' }));
    expect(up()).toBeEnabled();
    await userEvent.click(up());
    expect(titles().indexOf('No fatalism')).toBe(3);
    await waitFor(() => expect(lastDraft(api).body.template_draft.order_mode).toBe('manual'));
    expect(lastDraft(api).body.template_draft.blocks.at(-2)).toBe('guardrail.no-fatalism');
  });

  it('reorders by drag and drop as a shortcut for the buttons', async () => {
    setup();
    await screen.findByText(/# Preview/);
    await userEvent.click(
      screen.getByRole('button', { name: 'Add “Traditional tarot reader” to the template' }),
    );
    const [first, second] = within(blockList()).getAllByRole('listitem');
    if (!first || !second) throw new Error('no rows');
    await fireEvent.dragStart(second);
    await fireEvent.dragOver(first);
    await fireEvent.drop(first);
    expect(titles().slice(0, 2)).toEqual(['Traditional tarot reader', 'Reflective tarot reader']);
  });

  it('flags unknown variables, counts them, and lets a plain name take a value', async () => {
    const api = setup();
    expect(await screen.findByText('1 unknown variable')).toBeInTheDocument();
    const vars = screen.getByRole('region', { name: 'Variables' });
    expect(within(vars).getByText('Unknown')).toBeInTheDocument();
    expect(within(vars).getByText('querent.name')).toBeInTheDocument();
    expect(within(vars).queryByRole('textbox', { name: 'Value for querent.name' })).toBeNull(); // known: not editable here
    await userEvent.type(within(vars).getByRole('textbox', { name: 'Value for tone' }), 'warm');
    await waitFor(() =>
      expect(lastDraft(api).body.template_draft.variables).toEqual({ tone: 'warm' }),
    );
    expect(await screen.findByText('No unknown variables')).toBeInTheDocument();
  });

  it('describes the chart variables and says in plain words why one is left out', async () => {
    setup('en', [
      { name: 'ziwei.natal', missing: false },
      { name: 'bazi.pillars', missing: true, reason: 'birth_time_unknown' },
      { name: 'western.footer', missing: false },
      { name: 'ziwei.daily', missing: true, reason: 'redaction_profile' },
    ]);
    await screen.findByText('ziwei.natal');
    const vars = screen.getByRole('region', { name: 'Variables' });
    const natal = within(vars).getByText('ziwei.natal').closest('li') as HTMLElement;
    expect(natal).toHaveTextContent(/natal chart.*\(needs the querent’s birth data\)/);
    expect(within(natal).getByText('Filled')).toBeInTheDocument();
    const bazi = within(vars).getByText('bazi.pillars').closest('li') as HTMLElement;
    expect(bazi).toHaveTextContent('Left out: the querent’s birth time is not known.');
    expect(within(vars).getByText('ziwei.daily').closest('li')).toHaveTextContent(
      'the redaction profile hides birth data',
    );
    const footer = within(vars).getByText('western.footer').closest('li') as HTMLElement;
    expect(footer).not.toHaveTextContent('needs the querent');
    expect(await axeViolations()).toEqual([]);
  });

  it('saves as a template with the draft, toggles and variant; built-in templates offer no new version', async () => {
    const api = setup();
    await screen.findByText(/# Preview/);
    expect(screen.queryByRole('button', { name: 'Save as new version' })).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove “No fatalism” from the template' }),
    );
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save as template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save as template' });
    const name = within(dialog).getByRole('textbox', { name: /^Name/ });
    await userEvent.clear(name);
    await userEvent.type(name, 'Softer reading');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/prompts/personal/templates')).toHaveLength(1),
    );
    expect(api.callsTo('POST /api/prompts/personal/templates')[0]?.input).toMatchObject({
      body: {
        name: { en: 'Softer reading' },
        blocks: [
          'persona.reflective-reader',
          'method.tarot-core',
          'context.querent',
          'output.concise-and-trailer',
        ],
        order_mode: 'category',
        defaults: { variant: 'full', toggles: { querent: true, history: 3 } },
      },
    });
    expect(await screen.findByText('Saved as your template, version 1')).toBeInTheDocument();
  });

  it('saves the next version of your own template, and discards changes', async () => {
    const api = setup();
    await screen.findByText(/# Preview/);
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Start from' }),
      'tpl.my-aaaa1111',
    );
    expect(titles()).toEqual(['My voice', 'Tarot: read by position', 'No fatalism']);
    const save = screen.getByRole('button', { name: 'Save as new version' });
    expect(save).toBeDisabled(); // nothing changed
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove “No fatalism” from the template' }),
    );
    expect(save).toBeEnabled();
    expect(screen.getByText(/Adds version 2 of this template/)).toBeInTheDocument();
    await userEvent.click(save);
    await waitFor(() =>
      expect(api.callsTo('PUT /api/prompts/personal/templates/:id')).toHaveLength(1),
    );
    expect(api.callsTo('PUT /api/prompts/personal/templates/:id')[0]?.input).toMatchObject({
      params: { id: 'tpl.my-aaaa1111' },
      body: { name: { en: 'My reading' }, blocks: ['persona.my-1a2b3c4d', 'method.tarot-core'] },
    });
    expect(await screen.findByText('Saved as version 2')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: 'Remove “Tarot: read by position” from the template' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(titles()).toEqual(['My voice', 'Tarot: read by position', 'No fatalism']);
  });

  it('duplicates a built-in block into your pack and adds the copy in its place', async () => {
    const api = setup();
    await screen.findByText(/# Preview/);
    await userEvent.click(
      screen.getByRole('button', { name: /^Duplicate “Reflective tarot reader”/ }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Duplicate block' });
    expect(within(dialog).getByRole('textbox', { name: /^Title/ })).toHaveValue(
      'Reflective tarot reader (copy)',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.callsTo('POST /api/prompts/personal/blocks')).toHaveLength(1));
    expect(api.callsTo('POST /api/prompts/personal/blocks')[0]?.input).toMatchObject({
      body: { category: 'persona', title: { en: 'Reflective tarot reader (copy)' } },
    });
    // The fake catalog does not grow, so the copy shows as not installed; what matters is that it replaced the original.
    await waitFor(() => expect(titles()).toContain('Not installed: persona.my-99999999'));
    await waitFor(() =>
      expect(lastDraft(api).body.template_draft.blocks[0]).toBe('persona.my-99999999'),
    );
    expect(titles()).not.toContain('Reflective tarot reader');
  });

  it('deletes your own block with an undo', async () => {
    const api = setup();
    await screen.findByText(/# Preview/);
    await userEvent.click(screen.getByRole('button', { name: 'Delete “My voice”' }));
    await waitFor(() =>
      expect(api.callsTo('DELETE /api/prompts/personal/:kind/:id')[0]?.input).toMatchObject({
        params: { kind: 'blocks', id: 'persona.my-1a2b3c4d' },
      }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/prompts/personal/:kind/:id/restore')).toHaveLength(1),
    );
    expect(await screen.findByText('Block restored')).toBeInTheDocument();
  });

  it('has no axe violations, in English and Chinese', async () => {
    setup();
    await screen.findByText(/# Preview/);
    await userEvent.click(
      screen.getByRole('button', { name: 'Add “Traditional tarot reader” to the template' }),
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('speaks Chinese', async () => {
    i18n.locale = 'zh-CN';
    setup('zh-CN');
    expect(await screen.findByRole('heading', { name: '组合提示词' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '另存为模板' })).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: '此模板中的模块' })).toBeInTheDocument();
    expect(await screen.findByText('1 个未知变量')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
