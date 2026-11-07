// Settings > Packs > Guides (ADR-0081): asks for nothing while Beginner mode is off, then the guides of every scope and the choice.
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { ARCANA, guide, guideList, scopeView } from '../../test/fixtures-guides.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { guides } from '../help/guides.svelte.js';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import GuidePacks from './GuidePacks.svelte';

installPopover();

const builtin = guide();
const mine = guide({
  ref: 'me/tarot@2.0.0',
  id: 'me/tarot',
  version: '2.0.0',
  name: 'My tarot',
  source: 'import',
  builtin: false,
  active: false,
  default: false,
  review: { draft: 0, reviewed: 0, unmarked: 4 },
  counts: { terms: 4, entries: 1 },
});
const lenormand = guide({
  ref: 'len@1.0.0',
  id: 'len',
  name: 'Lenormand terms',
  scope: 'lenormand',
  namespaces: ['lenormand'],
  review: { draft: 0, reviewed: 3, unmarked: 0 },
});

/** The server: `active` follows the saved setting, the built-in when none. */
async function server(
  packs = [builtin, mine],
  { beginner = true, failPut }: { beginner?: boolean; failPut?: Response } = {},
  extra: Handlers = {},
) {
  let stored = fx.settings({ beginner_mode: beginner });
  const api = installFakeApi({
    'GET /api/settings': () => stored,
    'PUT /api/settings': ({ body }) => {
      if (failPut) return failPut;
      stored = { ...stored, ...body, updated_at: '2026-11-08T17:48:00+08:00' };
      return stored;
    },
    'GET /api/guides': () => {
      const choice = stored.guide_packs?.active ?? {};
      const items = packs.map((g) => {
        const chosen = choice[g.scope] ? packs.find((p) => p.id === choice[g.scope]) : undefined;
        const answering = chosen ?? packs.find((p) => p.scope === g.scope && p.builtin);
        return { ...g, active: g === answering };
      });
      return guideList(items, choice);
    },
    'GET /api/guides/scopes/:scope': ({ params }) =>
      scopeView(params.scope, params.scope === 'tarot' ? { 'tarot:arcana': ARCANA } : {}),
    ...extra,
  });
  await settings.load(true);
  return api;
}
const guideCalls = (api: Awaited<ReturnType<typeof server>>) =>
  api.calls.filter((c) => c.key.startsWith('GET /api/guides'));

beforeEach(() => {
  settings.reset();
  guides.reset();
});
afterEach(async () => {
  cleanup();
  resetPopovers();
  await setUiLocale('en');
  i18n.locale = 'en';
});

describe('with Beginner mode off', () => {
  it('asks for nothing until "Show guides" is pressed, then lists them', async () => {
    const api = await server([builtin, mine], { beginner: false });
    render(GuidePacks);
    const region = within(await screen.findByRole('region', { name: 'Guides' }));
    expect(region.getByText(/Nothing is loaded here until you ask/)).toBeInTheDocument();
    expect(region.getByRole('link', { name: 'Open the Glossary' })).toHaveAttribute(
      'href',
      '/library/glossary',
    );
    await new Promise((r) => setTimeout(r, 30));
    expect(guideCalls(api)).toHaveLength(0);

    await userEvent.click(region.getByRole('button', { name: 'Show guides' }));
    expect(
      await region.findByRole('heading', { level: 4, name: 'Tarot terms' }),
    ).toBeInTheDocument();
    expect(guideCalls(api).map((c) => c.key)).toEqual(['GET /api/guides']);
    expect(region.queryByRole('button', { name: 'Show guides' })).toBeNull();
    expect(document.querySelector('[data-hint]'), 'no (i) with the mode off').toBeNull();
  });
});

describe('with Beginner mode on', () => {
  it('lists the guides of each scope with their facts, review counts and the one that answers', async () => {
    await server([builtin, mine, lenormand]);
    render(GuidePacks);
    const region = within(await screen.findByRole('region', { name: 'Guides' }));
    expect(region.queryByRole('button', { name: 'Show guides' })).toBeNull();
    expect(await region.findByRole('heading', { level: 3, name: 'Tarot' })).toBeInTheDocument();
    expect(region.getByRole('heading', { level: 3, name: 'Lenormand' })).toBeInTheDocument();

    const rows = region.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('My tarot'); // sorted by name inside the scope
    expect(rows[0]).toHaveTextContent('me/tarot');
    expect(rows[0]).toHaveTextContent('2.0.0');
    expect(rows[0]).toHaveTextContent('Imported');
    expect(rows[0]).toHaveTextContent('4 terms, 1 background entry');
    expect(rows[0]).not.toHaveTextContent('draft'); // nothing marked: no label, no count
    expect(rows[0]).not.toHaveTextContent('Explains this tradition');
    expect(rows[1]).toHaveTextContent('Tarot terms');
    expect(rows[1]).toHaveTextContent('Built in');
    expect(rows[1]).toHaveTextContent('1 reviewed / 2 draft'); // words and an icon, not colour alone
    expect(rows[1]?.querySelector('svg')).not.toBeNull();
    expect(rows[1]).toHaveTextContent('Explains this tradition');
    expect(rows[2]).toHaveTextContent('3 reviewed / 0 draft');
    expect(region.getAllByText('Explains this tradition')).toHaveLength(2); // one per scope
    expect(region.getByText(/Draft, not yet reviewed/)).toBeInTheDocument();
    // only the guides that do not answer offer a button
    expect(region.getAllByRole('button', { name: /^Use /i })).toHaveLength(1); // My tarot only (the built-in answers; Lenormand's is alone)
  });

  it('shows one real (i), the first term of the first scope that has any', async () => {
    await server([builtin, mine, lenormand]);
    render(GuidePacks);
    const region = within(await screen.findByRole('region', { name: 'Guides' }));
    expect(await region.findByRole('button', { name: 'About Arcana' })).toBeInTheDocument();
    expect(region.getByText('Try one:')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-hint]'), 'one, not one per scope').toHaveLength(1);
  });

  it('chooses a guide, saves it, moves the marker and puts focus on the row', async () => {
    const api = await server();
    render(GuidePacks);
    const region = within(await screen.findByRole('region', { name: 'Guides' }));
    await userEvent.click(await region.findByRole('button', { name: 'Use this guide: My tarot' }));
    await waitFor(() =>
      expect(api.callsTo('PUT /api/settings').at(-1)?.input).toMatchObject({
        body: { guide_packs: { active: { tarot: 'me/tarot' } } },
      }),
    );
    const rows = await region.findAllByRole('listitem');
    await waitFor(() =>
      expect(region.getAllByRole('listitem')[0]).toHaveTextContent('Explains this tradition'),
    );
    expect(region.queryByRole('button', { name: 'Use this guide: My tarot' })).toBeNull();
    expect(
      region.getByRole('button', { name: 'Use the built-in guide for Tarot' }),
    ).toBeInTheDocument();
    expect(rows).toHaveLength(2);
    await waitFor(() =>
      expect(region.getByRole('heading', { level: 4, name: 'My tarot' })).toHaveFocus(),
    );
    expect(settings.current?.guide_packs?.active).toEqual({ tarot: 'me/tarot' });
  });

  it('"Use the built-in guide" clears the choice instead of pinning the built-in', async () => {
    const api = await server();
    await settings.save({
      ...settings.toInput(settings.current as NonNullable<typeof settings.current>),
      guide_packs: { active: { tarot: 'me/tarot' } },
    });
    render(GuidePacks);
    const region = within(await screen.findByRole('region', { name: 'Guides' }));
    await userEvent.click(
      await region.findByRole('button', { name: 'Use the built-in guide for Tarot' }),
    );
    await waitFor(() =>
      expect(api.callsTo('PUT /api/settings').at(-1)?.input).toMatchObject({
        body: { guide_packs: { active: {} } },
      }),
    );
    await waitFor(() =>
      expect(region.getByRole('button', { name: 'Use this guide: My tarot' })).toBeInTheDocument(),
    );
    expect(settings.current?.guide_packs?.active).toEqual({});
  });

  it('works with the keyboard alone', async () => {
    const api = await server();
    const user = userEvent.setup({ delay: null });
    render(GuidePacks);
    const region = within(await screen.findByRole('region', { name: 'Guides' }));
    const button = await region.findByRole('button', { name: 'Use this guide: My tarot' });
    for (let n = 0; n < 6 && document.activeElement !== button; n++) await user.tab();
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(api.callsTo('PUT /api/settings')).toHaveLength(1));
  });

  it("shows the server's finding and keeps the list as it was", async () => {
    await server([builtin, mine], {
      failPut: new Response(
        JSON.stringify({
          type: 'about:blank',
          title: 'Unknown guide.',
          status: 422,
          code: 'VALIDATION_FAILED',
          errors: [
            {
              code: 'GUIDE_PACK_UNKNOWN',
              detail: 'No such guide.',
              pointer: '/body/guide_packs/active/tarot',
            },
          ],
        }),
        { status: 422, headers: { 'content-type': 'application/problem+json' } },
      ),
    });
    render(GuidePacks);
    await userEvent.click(await screen.findByRole('button', { name: 'Use this guide: My tarot' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use this guide: My tarot' })).toBeInTheDocument();
  });

  it('says what a guide is when none is installed', async () => {
    await server([]);
    render(GuidePacks);
    expect(await screen.findByText('No guide is installed')).toBeInTheDocument();
    expect(
      screen.getByText(/explains the words of a tradition and names its sources/),
    ).toBeInTheDocument();
  });

  it('shows a failed list with a retry', async () => {
    let fail = true;
    await server(
      [builtin],
      {},
      {
        'GET /api/guides': () =>
          fail ? new Response('down', { status: 503 }) : guideList([builtin]),
      },
    );
    render(GuidePacks);
    const alert = await screen.findByRole('alert');
    fail = false;
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { level: 4, name: 'Tarot terms' }),
    ).toBeInTheDocument();
  });

  it('reads the list again after a guide was installed on the same page', async () => {
    const packs = [builtin];
    await server(packs);
    const { rerender } = render(GuidePacks, { refresh: 0 });
    const region = within(await screen.findByRole('region', { name: 'Guides' }));
    expect(
      await region.findByRole('heading', { level: 4, name: 'Tarot terms' }),
    ).toBeInTheDocument();
    expect(region.queryByRole('heading', { level: 4, name: 'My tarot' })).toBeNull();
    packs.push(mine);
    await rerender({ refresh: 1 });
    expect(await region.findByRole('heading', { level: 4, name: 'My tarot' })).toBeInTheDocument();
  });

  it('has no axe violations, in English and Chinese', async () => {
    await server([builtin, mine, lenormand]);
    const { unmount } = render(GuidePacks);
    await screen.findByRole('region', { name: 'Guides' });
    await screen.findByRole('button', { name: 'About Arcana' });
    expect(await axeViolations()).toEqual([]);
    unmount();
    await setUiLocale('zh-CN');
    render(GuidePacks);
    const region = within(await screen.findByRole('region', { name: '指南' }));
    expect(await region.findByRole('button', { name: '使用此指南：My tarot' })).toBeInTheDocument();
    expect(region.getAllByText('正在解释此传统')).toHaveLength(2);
    expect(await axeViolations()).toEqual([]);
  });
});
