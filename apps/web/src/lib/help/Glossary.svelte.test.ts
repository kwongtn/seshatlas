// The Glossary page (ADR-0081): reachable with Beginner mode off, grouped by scope, filtered on the client, deep links that focus
// an entry, and the states a page has: loading, an error, nothing installed, no match.
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Glossary from '../../routes/library/glossary/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { ARCANA, guide, guideList, MAJOR, scopeView, term } from '../../test/fixtures-guides.js';
import { setUrl } from '../browse/test-env.svelte.js';
import { i18n, loadArea, setUiLocale } from '../i18n/index.svelte.js';
import { guides } from './guides.svelte.js';

vi.mock('$app/state', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/navigation', () => import('../browse/test-env.svelte.js'));

const len = guide({
  id: 'len',
  ref: 'len@1.0.0',
  name: 'Lenormand terms',
  scope: 'lenormand',
  namespaces: ['lenormand'],
});
const TABLEAU = term('Tableau', 'All the cards of the deck laid out at once.', {
  from: { guide: 'len', version: '1.0.0', name: 'Lenormand terms', builtin: true, locale: 'en' },
});
const VIEWS = {
  tarot: scopeView('tarot', { 'tarot:arcana': ARCANA, 'tarot:major-arcana': MAJOR }),
  lenormand: scopeView('lenormand', { 'lenormand:tableau': TABLEAU }),
};

function server(
  list = guideList([guide(), len]),
  views: Record<string, ReturnType<typeof scopeView>> = VIEWS,
) {
  return installFakeApi({
    'GET /api/guides': () => list,
    'GET /api/guides/scopes/:scope': ({ params }) =>
      views[params.scope] ?? scopeView(params.scope, {}),
  });
}
const articles = () => [...document.querySelectorAll('article')].map((a) => a.id);

beforeAll(async () => {
  await loadArea('guides');
  Element.prototype.scrollIntoView = vi.fn();
});
beforeEach(() => {
  guides.reset();
  setUrl('/library/glossary');
});
afterEach(async () => {
  cleanup();
  await setUiLocale('en');
  i18n.locale = 'en';
});

describe('the Glossary page', () => {
  it('lists the terms of each scope under its own heading, in the file order, with the guide named', async () => {
    const api = server();
    render(Glossary);
    expect(await screen.findByRole('heading', { level: 1, name: 'Glossary' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Tarot' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Lenormand' })).toBeInTheDocument();
    expect(articles()).toEqual(['tarot:arcana', 'tarot:major-arcana', 'lenormand:tableau']);
    const arcana = within(document.getElementById('tarot:arcana') as HTMLElement);
    expect(arcana.getByRole('heading', { level: 3, name: 'Arcana' })).toBeInTheDocument();
    expect(arcana.getByText(ARCANA.short)).toBeInTheDocument();
    expect(arcana.getByText('arcanum', { selector: 'span' })).toBeInTheDocument(); // the other name
    expect(arcana.getByText('Draft, not yet reviewed')).toBeInTheDocument();
    expect(
      arcana.getAllByRole('listitem').length,
      'the body is rendered as Markdown, with its list',
    ).toBeGreaterThanOrEqual(2);
    expect(arcana.getByRole('link', { name: 'Major arcana' })).toHaveAttribute(
      'href',
      '#tarot:major-arcana',
    );
    expect(arcana.getByRole('link', { name: 'https://example.org/arcana' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    expect(arcana.getByText(/Fixture source, p\. 1/)).toBeInTheDocument();
    expect(
      arcana.getByText(
        'From the guide: Tarot terms. Explains a term, not a reading of your cards.',
      ),
    ).toBeInTheDocument();
    expect(
      within(document.getElementById('tarot:major-arcana') as HTMLElement).getByText(
        'Reviewed by Fixture owner',
      ),
    ).toBeInTheDocument();
    expect(
      within(document.getElementById('lenormand:tableau') as HTMLElement).getByText(
        /From the guide: Lenormand terms\./,
      ),
    ).toBeInTheDocument();
    // it is a page: no account data, only guide reads
    expect(api.calls.map((c) => c.key).sort()).toEqual([
      'GET /api/guides',
      'GET /api/guides/scopes/:scope',
      'GET /api/guides/scopes/:scope',
    ]);
  });

  it('has a labelled search field that filters on the term, its other names and its text', async () => {
    const user = userEvent.setup({ delay: null });
    server();
    render(Glossary);
    const box = await screen.findByRole('searchbox', { name: 'Filter the glossary' });
    expect(box).toHaveAttribute('type', 'search');
    expect(screen.getByRole('status')).toHaveTextContent('3 terms shown');

    await user.type(box, 'ARCANUM'); // an alias, any case
    expect(articles()).toEqual(['tarot:arcana']);
    expect(
      screen.queryByRole('heading', { level: 2, name: 'Lenormand' }),
      'a scope with no match disappears',
    ).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('1 term shown');

    await user.clear(box);
    await user.type(box, 'laid out');
    expect(articles()).toEqual(['lenormand:tableau']);
  });

  it('says so when nothing matches and clears the filter on request', async () => {
    const user = userEvent.setup({ delay: null });
    server();
    render(Glossary);
    const box = await screen.findByRole('searchbox', { name: 'Filter the glossary' });
    await user.type(box, 'zzz');
    expect(await screen.findByText('No term matches “zzz”')).toBeInTheDocument();
    expect(articles()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Clear the filter' }));
    expect(box).toHaveValue('');
    expect(articles()).toHaveLength(3);
  });

  it('scrolls to and focuses the entry a deep link names', async () => {
    setUrl('/library/glossary#tarot:major-arcana');
    server();
    render(Glossary);
    await waitFor(() => expect(document.getElementById('tarot:major-arcana')).toHaveFocus());
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('opens the entry even when a filter hides it, and follows a link inside the page', async () => {
    const user = userEvent.setup({ delay: null });
    server();
    render(Glossary);
    const box = await screen.findByRole('searchbox', { name: 'Filter the glossary' });
    await user.type(box, 'laid out');
    expect(articles()).toEqual(['lenormand:tableau']);
    setUrl('/library/glossary#tarot:arcana'); // what following a link to the term does
    await waitFor(() => expect(document.getElementById('tarot:arcana')).toHaveFocus());
    expect(box).toHaveValue('');
  });

  it('ignores an address that names nothing here', async () => {
    setUrl('/library/glossary#tarot:no-such-term');
    server();
    render(Glossary);
    await screen.findByRole('heading', { level: 2, name: 'Tarot' });
    expect(document.activeElement).toBe(document.body);
  });

  it('marks text that is not in the interface language', async () => {
    server(guideList([guide()]), {
      tarot: scopeView('tarot', {
        'tarot:arcana': term('阿卡纳', '简体文字。', {
          aliases: ['秘仪'],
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
    render(Glossary);
    const entry = within(await screen.findByRole('article'));
    expect(entry.getByRole('heading', { level: 3 })).toHaveAttribute('lang', 'zh-CN');
    expect(entry.getByText('简体文字。')).toHaveAttribute('lang', 'zh-CN');
    expect(entry.getByText('秘仪')).toHaveAttribute('lang', 'zh-CN');
  });

  it('says what a guide is and where to install one when none is installed', async () => {
    server(guideList([]));
    render(Glossary);
    expect(await screen.findByText('No guide is installed')).toBeInTheDocument();
    expect(screen.getByText(/never reads your cards/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Settings, Packs' })).toHaveAttribute(
      'href',
      '/settings/packs',
    );
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('is empty too when the guides have only background and no terms', async () => {
    server(guideList([guide()]), { tarot: scopeView('tarot', {}) });
    render(Glossary);
    expect(await screen.findByText('No guide is installed')).toBeInTheDocument();
  });

  it('shows a failed load with a retry', async () => {
    let fail = true;
    installFakeApi({
      'GET /api/guides': () =>
        fail ? new Response('down', { status: 503 }) : guideList([guide()]),
      'GET /api/guides/scopes/:scope': () => VIEWS.tarot,
    });
    render(Glossary);
    const alert = await screen.findByRole('alert');
    fail = false;
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Tarot' })).toBeInTheDocument();
  });

  it('shows a skeleton while it loads', async () => {
    installFakeApi({ 'GET /api/guides': () => new Promise<never>(() => {}) });
    render(Glossary);
    expect(await screen.findByRole('status')).toHaveTextContent('Loading');
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('has no axe violations, in English and Chinese', async () => {
    server();
    const { unmount } = render(Glossary);
    await screen.findByRole('heading', { level: 2, name: 'Tarot' });
    expect(await axeViolations()).toEqual([]);
    unmount();
    guides.reset();
    await setUiLocale('zh-CN');
    render(Glossary);
    expect(await screen.findByRole('heading', { level: 1, name: '术语表' })).toBeInTheDocument();
    await screen.findByRole('heading', { level: 2, name: '塔罗' });
    expect(screen.getByRole('searchbox', { name: '筛选术语表' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
