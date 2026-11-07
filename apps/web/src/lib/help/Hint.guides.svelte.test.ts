// <Hint> with a guide term (ADR-0081): nothing is asked while the mode is off; with it on the term of a scope loads that scope only,
// shows the guide's words with its name and a Glossary link, and follows a change of guide.
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { ARCANA, guide, guideList, scopeView, term } from '../../test/fixtures-guides.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import { guides } from './guides.svelte.js';
import Hint from './Hint.svelte';

installPopover();

type View = ReturnType<typeof scopeView>;
function server(on: boolean, views: Record<string, View>, list = guideList([guide()])) {
  return installFakeApi({
    'GET /api/settings': () => fx.settings({ beginner_mode: on }),
    'GET /api/guides': () => list,
    'GET /api/guides/scopes/:scope': ({ params }) =>
      views[params.scope] ?? scopeView(params.scope, {}),
  });
}
const guideCalls = (api: ReturnType<typeof server>) =>
  api.calls.filter((c) => c.key.startsWith('GET /api/guides'));
const popoverOf = (button: HTMLElement) =>
  document.getElementById(button.getAttribute('aria-controls') ?? '') as HTMLElement;

beforeEach(() => {
  settings.reset();
  guides.reset();
});
afterEach(() => {
  cleanup();
  resetPopovers();
  i18n.locale = 'en';
});

// Runs first on purpose: the stores are module state, so "never asked" can only be seen before a test turns the mode on.
describe('with Beginner mode off', () => {
  it('draws nothing and asks the server for no guide', async () => {
    const api = server(false, { tarot: scopeView('tarot', { 'tarot:arcana': ARCANA }) });
    await settings.load(true);
    const { container } = render(Hint, { term: 'tarot:arcana' });
    await new Promise((r) => setTimeout(r, 30));
    expect(container.querySelector('[data-hint]')).toBeNull();
    expect(guideCalls(api)).toHaveLength(0);
  });
});

describe('with Beginner mode on', () => {
  it('shows the words of the guide of the term, its name, the footer and a link to the Glossary entry', async () => {
    const user = userEvent.setup({ delay: null });
    const api = server(true, { tarot: scopeView('tarot', { 'tarot:arcana': ARCANA }) });
    await settings.load(true);
    render(Hint, { term: 'tarot:arcana' });
    const button = await screen.findByRole('button', { name: 'About Arcana' });
    await user.click(button);
    const pop = popoverOf(button);
    expect(pop).toHaveTextContent(ARCANA.short);
    expect(pop).toHaveTextContent(
      'From the guide: Tarot terms. Explains a term, not a reading of your cards.',
    );
    const link = within(pop).getByRole('link', { name: 'Glossary' });
    expect(link).toHaveAttribute('href', '/library/glossary#tarot:arcana');
    await user.click(within(pop).getByRole('button', { name: 'More' }));
    expect(await within(pop).findByText('major arcana')).toBeInTheDocument();
    expect(pop.querySelectorAll('li')).toHaveLength(2);
    expect(guideCalls(api).map((c) => c.key)).toEqual([
      'GET /api/guides',
      'GET /api/guides/scopes/:scope',
    ]);
  });

  it('asks for the scope of each term only, and once for Hints of the same scope', async () => {
    const api = server(
      true,
      {
        tarot: scopeView('tarot', { 'tarot:arcana': ARCANA }),
        lenormand: scopeView('lenormand', {
          'lenormand:tableau': term('Tableau', 'All the cards laid out at once.'),
        }),
      },
      guideList([
        guide(),
        guide({
          id: 'len',
          ref: 'len@1.0.0',
          scope: 'lenormand',
          namespaces: ['lenormand'],
          name: 'Lenormand terms',
        }),
      ]),
    );
    await settings.load(true);
    render(Hint, { term: 'tarot:arcana' });
    render(Hint, { term: 'tarot:major-arcana' }); // the guide has no such term: no (i)
    await screen.findByRole('button', { name: 'About Arcana' });
    expect(
      guideCalls(api).map(
        (c) => (c.input as { params?: { scope: string } }).params?.scope ?? 'list',
      ),
    ).toEqual(['list', 'tarot']);
    render(Hint, { term: 'lenormand:tableau' });
    await screen.findByRole('button', { name: 'About Tableau' });
    expect(guideCalls(api)).toHaveLength(3);
    expect(document.querySelectorAll('[data-hint]')).toHaveLength(2);
  });

  it('leaves the app terms to the catalog when the guides cannot be read', async () => {
    installFakeApi({
      'GET /api/settings': () => fx.settings({ beginner_mode: true }),
      'GET /api/guides': () => new Response('down', { status: 503 }),
    });
    await settings.load(true);
    render(Hint, { term: 'app:bundle' });
    render(Hint, { term: 'tarot:arcana' });
    await screen.findByRole('button', { name: 'About Bundle' });
    expect(document.querySelectorAll('[data-hint]')).toHaveLength(1);
  });

  it('follows a change of guide after an invalidation', async () => {
    const views: Record<string, View> = { tarot: scopeView('tarot', { 'tarot:arcana': ARCANA }) };
    server(true, views);
    await settings.load(true);
    render(Hint, { term: 'tarot:arcana' });
    await screen.findByRole('button', { name: 'About Arcana' });

    views.tarot = scopeView('tarot', {
      'tarot:arcana': term('Arcana (mine)', 'My own wording.', {
        from: {
          guide: 'me/tarot',
          version: '2.0.0',
          name: 'My tarot',
          builtin: false,
          locale: 'en',
        },
      }),
    });
    guides.invalidate();
    const button = await screen.findByRole('button', { name: 'About Arcana (mine)' });
    await userEvent.setup({ delay: null }).click(button);
    expect(popoverOf(button)).toHaveTextContent('My own wording.');
    expect(popoverOf(button)).toHaveTextContent('From the guide: My tarot.');
  });

  it('says which language the text is in when it differs from the interface', async () => {
    server(true, {
      tarot: scopeView('tarot', {
        'tarot:arcana': term('阿卡纳', '简体。', {
          from: {
            guide: 'tarot-terms',
            version: '1.0.0',
            name: 'Tarot terms',
            builtin: true,
            locale: 'zh-CN',
          },
        }),
      }),
    });
    await settings.load(true);
    render(Hint, { term: 'tarot:arcana' });
    const button = await screen.findByRole('button', { name: 'About 阿卡纳' });
    const pop = popoverOf(button);
    expect(pop.querySelector('.title')).toHaveAttribute('lang', 'zh-CN');
    expect(pop.querySelector('.short')).toHaveAttribute('lang', 'zh-CN');
  });

  it('has no axe violations open, with the Glossary link', async () => {
    const user = userEvent.setup({ delay: null });
    server(true, { tarot: scopeView('tarot', { 'tarot:arcana': ARCANA }) });
    await settings.load(true);
    render(Hint, { term: 'tarot:arcana' });
    await user.click(await screen.findByRole('button', { name: 'About Arcana' }));
    await waitFor(async () => expect(await axeViolations()).toEqual([]));
  });
});
