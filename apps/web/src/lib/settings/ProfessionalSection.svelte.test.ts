// M9 Professional, Settings (W2): the switch, the practitioner's name and the disclaimers library, saved as the `professional` group.
import { AppError, type Settings } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { i18n, loadArea, setUiLocale } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import ProfessionalSection from './ProfessionalSection.svelte';

beforeAll(() => loadArea('professionalSettings'));
afterEach(async () => {
  settings.reset();
  await setUiLocale('en');
});

const NOW = '2026-11-19T10:00:00+08:00';
const disclaimer = (id: string, title = `Title ${id}`) => ({
  id,
  title,
  body: `Body of ${id}`,
  in_reports: true,
});

async function withSettings(initial: Settings, extra: Parameters<typeof installFakeApi>[0] = {}) {
  let stored = initial;
  const api = installFakeApi({
    'GET /api/settings': () => stored,
    'PUT /api/settings': ({ body }) => {
      stored = { ...stored, ...body, updated_at: NOW } as Settings;
      return stored;
    },
    ...extra,
  });
  await settings.load(true);
  return api;
}

const putBody = (api: Awaited<ReturnType<typeof withSettings>>) =>
  (api.callsTo('PUT /api/settings').at(-1)?.input as { body?: Record<string, unknown> } | undefined)
    ?.body ?? {};
const rows = () => screen.queryAllByRole('group', { name: /^Disclaimer \d+$/ });
const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Save: Professional' }));

describe('ProfessionalSection', () => {
  it('starts off, explains what the switch turns on and saves exactly the professional group', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await withSettings(fx.settings());
    render(ProfessionalSection);
    const region = within(screen.getByRole('region', { name: 'Professional' }));
    const sw = region.getByRole('switch', { name: 'Use the professional features' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(/nothing changes for a one-person diary/);
    expect(sw).toHaveAccessibleDescription(/deletes nothing/);

    await user.click(sw);
    await user.type(region.getByLabelText('Your name on reports'), '  Mei Lin ');
    await save(user);

    expect(putBody(api)).toMatchObject({
      name: 'Mei',
      professional: { enabled: true, practitioner_name: 'Mei Lin', disclaimers: [] },
    });
    await waitFor(() => expect(settings.current?.professional?.enabled).toBe(true));
    expect(settings.current?.professional?.practitioner_name).toBe('Mei Lin');
  });

  it('sends a blank practitioner name as null and keeps what is stored', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await withSettings(
      fx.settings({
        professional: { enabled: true, practitioner_name: 'Mei Lin', disclaimers: [] },
      }),
    );
    render(ProfessionalSection);
    const name = screen.getByLabelText('Your name on reports');
    expect(name).toHaveValue('Mei Lin');
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    await user.clear(name);
    await save(user);
    expect(putBody(api).professional).toEqual({
      enabled: true,
      practitioner_name: null,
      disclaimers: [],
    });
  });

  it('adds a disclaimer, focuses its title and derives the id from the title at Save, then keeps it', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await withSettings(fx.settings());
    render(ProfessionalSection);
    expect(screen.getByText('No disclaimers yet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add a disclaimer' }));
    const [row] = rows();
    expect(row).toBeDefined();
    const title = within(row as HTMLElement).getByLabelText('Title');
    await waitFor(() => expect(title).toHaveFocus());
    expect(within(row as HTMLElement).getByRole('checkbox')).toBeChecked();
    await user.type(title, 'Café notice!');
    await user.type(within(row as HTMLElement).getByLabelText('Text'), '  Be kind. ');
    await save(user);

    expect(putBody(api).professional).toEqual({
      enabled: false,
      practitioner_name: null,
      disclaimers: [
        { id: 'cafe-notice', title: 'Café notice!', body: 'Be kind.', in_reports: true },
      ],
    });
    expect(await screen.findByText(/Identifier: cafe-notice/)).toBeInTheDocument();

    // A rename keeps the id (reports cite it).
    await user.type(title, ' two');
    await save(user);
    expect(putBody(api).professional).toMatchObject({
      disclaimers: [{ id: 'cafe-notice', title: 'Café notice! two' }],
    });
  });

  it('makes ids unique and falls back for titles with no Latin letters', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await withSettings(
      fx.settings({
        professional: {
          enabled: false,
          practitioner_name: null,
          disclaimers: [disclaimer('notice')],
        },
      }),
    );
    render(ProfessionalSection);
    for (const text of ['Notice', '仅供娱乐', '仅供反思']) {
      await user.click(screen.getByRole('button', { name: 'Add a disclaimer' }));
      const row = rows().at(-1) as HTMLElement;
      await user.type(within(row).getByLabelText('Title'), text);
      await user.type(within(row).getByLabelText('Text'), 'x');
    }
    await save(user);
    const sent = (putBody(api).professional as { disclaimers: { id: string }[] }).disclaimers;
    expect(sent.map((d) => d.id)).toEqual(['notice', 'notice-2', 'disclaimer', 'disclaimer-2']);
  });

  it('asks for a title and a text before saving, and sends nothing', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await withSettings(fx.settings());
    render(ProfessionalSection);
    await user.click(screen.getByRole('button', { name: 'Add a disclaimer' }));
    await save(user);
    expect(api.callsTo('PUT /api/settings')).toHaveLength(0);
    const row = within(rows()[0] as HTMLElement);
    expect(row.getByText('Give the disclaimer a title.')).toBeInTheDocument();
    expect(row.getByText('Write the text of the disclaimer.')).toBeInTheDocument();
    expect(row.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
    expect(row.getByLabelText('Title')).toHaveFocus();
  });

  it('shows the server finding DISCLAIMER_DUPLICATE next to the title of the row it names', async () => {
    const user = userEvent.setup({ delay: null });
    await withSettings(
      fx.settings({
        professional: {
          enabled: true,
          practitioner_name: null,
          disclaimers: [disclaimer('one'), disclaimer('two')],
        },
      }),
      {
        'PUT /api/settings': () => {
          throw new AppError('VALIDATION_FAILED', {
            errors: [
              {
                code: 'DISCLAIMER_DUPLICATE',
                detail: 'Disclaimer id "two" is used twice',
                pointer: '/body/professional/disclaimers/1/id',
              },
            ],
          });
        },
      },
    );
    render(ProfessionalSection);
    await save(user);
    const [first, second] = rows() as [HTMLElement, HTMLElement];
    const title = within(second).getByLabelText('Title');
    expect(
      await within(second).findByText(/Another disclaimer already has the identifier “two”/),
    ).toBeInTheDocument();
    expect(title).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(title).toHaveFocus());
    expect(within(first).getByLabelText('Title')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('alert')).toHaveTextContent('Some fields need your attention.');
  });

  it('adds the three starter texts to the draft without saving, once', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await withSettings(fx.settings());
    render(ProfessionalSection);
    const starters = screen.getByRole('button', { name: 'Add the three starter texts' });
    expect(
      screen.getByText(/not legal advice: review them against the rules where you work/),
    ).toBeInTheDocument();
    await user.click(starters);

    expect(api.callsTo('PUT /api/settings')).toHaveLength(0);
    expect(rows()).toHaveLength(3);
    expect(screen.getByDisplayValue('For reflection and entertainment')).toBeInTheDocument();
    expect(screen.getByDisplayValue('No medical, legal or financial advice')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Adults only')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('3 starter texts added');
    expect(starters).toBeDisabled();
    expect(screen.getByText('The starter texts are already in the list.')).toBeInTheDocument();
    // They are editable, and the first title has focus.
    const first = within(rows()[0] as HTMLElement).getByLabelText('Title');
    await waitFor(() => expect(first).toHaveFocus());

    await save(user);
    const sent = (
      putBody(api).professional as { disclaimers: { id: string; in_reports: boolean }[] }
    ).disclaimers;
    expect(sent.map((d) => d.id)).toEqual([
      'starter-reflection',
      'starter-no-advice',
      'starter-adults',
    ]);
    expect(sent.every((d) => d.in_reports)).toBe(true);
  });

  it('stops at ten disclaimers and says why', async () => {
    const user = userEvent.setup({ delay: null });
    const many = Array.from({ length: 9 }, (_, i) => disclaimer(`d-${i}`));
    await withSettings(
      fx.settings({ professional: { enabled: true, practitioner_name: null, disclaimers: many } }),
    );
    render(ProfessionalSection);
    expect(screen.getByText('9 of 10 used')).toBeInTheDocument();
    expect(
      screen.getByText('The three starter texts need room for three more disclaimers.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add the three starter texts' })).toBeDisabled();
    const add = screen.getByRole('button', { name: 'Add a disclaimer' });
    await user.click(add);
    expect(rows()).toHaveLength(10);
    expect(add).toBeDisabled();
    expect(screen.getByText(/The limit of 10 disclaimers is reached/)).toBeInTheDocument();
  });

  it('reorders with the buttons and keeps focus on a button that still works', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await withSettings(
      fx.settings({
        professional: {
          enabled: true,
          practitioner_name: null,
          disclaimers: [disclaimer('a'), disclaimer('b'), disclaimer('c')],
        },
      }),
    );
    render(ProfessionalSection);
    expect(screen.getByRole('button', { name: 'Move disclaimer 1 up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move disclaimer 3 down' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Move disclaimer 3 up' }));
    expect(screen.getByRole('status')).toHaveTextContent('Disclaimer moved to place 2 of 3.');
    expect(screen.getAllByLabelText('Title').map((el) => (el as HTMLInputElement).value)).toEqual([
      'Title a',
      'Title c',
      'Title b',
    ]);
    // The pressed button is now row 2's; it still works, so it keeps focus.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Move disclaimer 2 up' })).toHaveFocus(),
    );
    await user.click(screen.getByRole('button', { name: 'Move disclaimer 2 up' }));
    // At the top, "up" is disabled: focus moves to "down" rather than falling to the page.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Move disclaimer 1 down' })).toHaveFocus(),
    );

    await save(user);
    const sent = (putBody(api).professional as { disclaimers: { id: string }[] }).disclaimers;
    expect(sent.map((d) => d.id)).toEqual(['c', 'a', 'b']);
  });

  it('removes a disclaimer from the draft, moves focus nearby and saves the shorter list', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await withSettings(
      fx.settings({
        professional: {
          enabled: true,
          practitioner_name: null,
          disclaimers: [disclaimer('a'), disclaimer('b')],
        },
      }),
    );
    render(ProfessionalSection);
    await user.click(screen.getByRole('button', { name: 'Remove disclaimer 1' }));
    expect(api.callsTo('PUT /api/settings')).toHaveLength(0);
    expect(rows()).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('Press Save to keep this change');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Remove disclaimer 1' })).toHaveFocus(),
    );
    await save(user);
    expect((putBody(api).professional as { disclaimers: { id: string }[] }).disclaimers).toEqual([
      expect.objectContaining({ id: 'b' }),
    ]);

    // The last one goes: focus lands on the add button.
    await user.click(screen.getByRole('button', { name: 'Remove disclaimer 1' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Add a disclaimer' })).toHaveFocus(),
    );
  });

  it('links to the consent texts and says the contact needs SESHATLAS_FIELD_KEY', async () => {
    await withSettings(fx.settings());
    render(ProfessionalSection);
    expect(screen.getByRole('link', { name: 'Open consent texts' })).toHaveAttribute(
      'href',
      '/settings/consent-texts',
    );
    expect(screen.getByText(/SESHATLAS_FIELD_KEY/)).toBeInTheDocument();
  });

  it('has no axe violations with disclaimers, in English and Chinese', async () => {
    await withSettings(
      fx.settings({
        professional: {
          enabled: true,
          practitioner_name: 'Mei Lin',
          disclaimers: [disclaimer('a'), disclaimer('b')],
        },
      }),
    );
    const { unmount } = render(ProfessionalSection);
    expect(await axeViolations()).toEqual([]);
    unmount();
    await setUiLocale('zh-CN');
    render(ProfessionalSection);
    expect(screen.getByRole('region', { name: '专业功能' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: '使用专业功能' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '添加三条起步文字' })).toBeEnabled();
    expect(screen.getAllByRole('group', { name: /^免责声明 \d+$/ })).toHaveLength(2);
    expect(await axeViolations()).toEqual([]);
  });

  it('writes the starter texts in the interface language', async () => {
    const user = userEvent.setup({ delay: null });
    await withSettings(fx.settings());
    await setUiLocale('zh-CN');
    render(ProfessionalSection);
    await user.click(screen.getByRole('button', { name: '添加三条起步文字' }));
    expect(screen.getByDisplayValue('仅供反思与娱乐')).toBeInTheDocument();
    expect(screen.getByDisplayValue('仅限成年人')).toBeInTheDocument();
    expect(i18n.locale).toBe('zh-CN');
  });
});
