// The Background section (ADR-0086): nothing with the mode off, nothing when no guide has an entry for the target, and with entries a closed
// disclosure under its own heading whose entries show the kind, the certainty (words and an icon), the guide's text with its sources and
// links, the review badge and the guide named. Heading levels follow the page's.
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { entry, guide, guideList, scopeView } from '../../test/fixtures-guides.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import Background from './Background.svelte';
import { guides } from './guides.svelte.js';

const DECK = { kind: 'deck', id: 'rws-1909' } as const;
const NAME = /^Background$/;

type Entries = ReturnType<typeof scopeView>['background'];
function server(on: boolean, background: Entries = []) {
  return installFakeApi({
    'GET /api/settings': () => fx.settings({ beginner_mode: on }),
    'GET /api/guides': () => guideList([guide()]),
    'GET /api/guides/scopes/:scope': ({ params }) =>
      scopeView(params.scope, {}, ['en'], background),
  });
}
const guideCalls = (api: ReturnType<typeof server>) =>
  api.calls.filter((c) => c.key.startsWith('GET /api/guides'));
const regionOf = (container: HTMLElement) => container.querySelector('[data-background]');
// The first test to load the scope also loads the catalog area and the Markdown reader cold, which can pass the default second.
const findRegion = (name: string | RegExp = NAME) =>
  screen.findByRole('region', { name }, { timeout: 5000 });
const lead = 'History and sources. Not a reading of your cards.';

beforeEach(() => {
  settings.reset();
  guides.reset();
});
afterEach(() => {
  cleanup();
  i18n.locale = 'en';
});

// Runs first on purpose: the stores are module state, so "never asked" can only be seen before a test turns the mode on.
describe('with Beginner mode off', () => {
  it('draws nothing and asks the server for nothing', async () => {
    const api = server(false, [entry('a', DECK)]);
    await settings.load(true);
    const { container } = render(Background, { props: { scope: 'tarot', target: DECK } });
    await new Promise((r) => setTimeout(r, 30));
    expect(regionOf(container)).toBeNull();
    expect(container.textContent).toBe('');
    expect(guideCalls(api)).toHaveLength(0);
  });
});

describe('with Beginner mode on', () => {
  it('draws nothing when no entry is about the target, and asks for the scope only', async () => {
    const api = server(true, [entry('other', { kind: 'deck', id: 'another-deck' })]);
    await settings.load(true);
    const { container } = render(Background, { props: { scope: 'tarot', target: DECK } });
    await waitFor(() => expect(guideCalls(api).length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(regionOf(container)).toBeNull();
    expect(guideCalls(api).map((c) => c.key)).toEqual(['GET /api/guides/scopes/:scope']);
  });

  it('is a closed disclosure under its own heading, with the line as the summary', async () => {
    server(true, [entry('a', DECK), entry('b', { kind: 'spread', id: 'some-spread' })]);
    await settings.load(true);
    const { container } = render(Background, { props: { scope: 'tarot', target: DECK } });
    const region = await findRegion();
    expect(
      within(region).getByRole('heading', { level: 2, name: 'Background' }),
    ).toBeInTheDocument();
    const details = region.querySelector('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(within(region).getByText(lead).closest('summary')).not.toBeNull();
    // Only the entries about the target; titles are headings one level under "Background".
    const titles = within(region).getAllByRole('heading', { level: 3, hidden: true });
    expect(titles.map((h) => h.textContent)).toEqual(['Title of a']);
    expect(container.querySelectorAll('[data-background-entry]')).toHaveLength(1);
  });

  it('has a summary that Tab reaches and that opens and closes (the keys are the browser’s, see the browser test)', async () => {
    const user = userEvent.setup({ delay: null });
    server(true, [entry('a', DECK)]);
    await settings.load(true);
    render(Background, { props: { scope: 'tarot', target: DECK } });
    const summary = (await screen.findByText(lead, {}, { timeout: 5000 })).closest(
      'summary',
    ) as HTMLElement;
    await user.tab();
    expect(summary).toHaveFocus();
    const details = summary.closest('details') as HTMLDetailsElement;
    await user.click(summary);
    expect(details.open).toBe(true);
    await user.click(summary);
    expect(details.open).toBe(false);
  });

  it('puts the headings one level under a section when asked for level 3', async () => {
    server(true, [entry('a', DECK)]);
    await settings.load(true);
    render(Background, { props: { scope: 'tarot', target: DECK, level: 3 } });
    const region = await findRegion();
    expect(
      within(region).getByRole('heading', { level: 3, name: 'Background' }),
    ).toBeInTheDocument();
    expect(within(region).getByRole('heading', { level: 4, hidden: true })).toHaveTextContent(
      'Title of a',
    );
  });

  it('says the certainty in words with an icon, the kind as a word, and never by colour alone', async () => {
    const certainties = [
      ['documented', 'Well documented'],
      ['traditional', 'Traditional account'],
      ['disputed', 'Disputed'],
      ['unknown', 'Origin unknown'],
    ] as const;
    const kinds = ['history', 'provenance', 'culture', 'iconography'] as const;
    server(
      true,
      certainties.map(([certainty], i) =>
        entry(`c${i}`, DECK, { certainty, kind: kinds[i] ?? 'history' }),
      ),
    );
    await settings.load(true);
    const { container } = render(Background, { props: { scope: 'tarot', target: DECK } });
    await findRegion();
    const items = [...container.querySelectorAll('[data-background-entry]')];
    certainties.forEach(([, words], i) => {
      const badge = items[i]?.querySelector('.badge');
      expect(badge, words).toHaveTextContent(words);
      expect(badge?.querySelector('svg')).not.toBeNull(); // the icon
    });
    expect([...container.querySelectorAll('.kind')].map((k) => k.textContent)).toEqual([
      'History',
      'Provenance',
      'Culture',
      'Iconography',
    ]);
    // Four different icons: the four states are told apart without the colour of the badge.
    const shapes = items.map((e) => e.querySelector('.badge svg')?.innerHTML);
    expect(new Set(shapes).size).toBe(4);
  });

  it('shows the body as Markdown, the sources with their links, a quotation with its licence, and the guide', async () => {
    const user = userEvent.setup({ delay: null });
    server(true, [
      entry('a', DECK, {
        body: 'It was *printed* in 1909.\n\n- first\n- second\n\n<script>alert(1)</script>',
        sources: [
          { cite: 'Waite, The Pictorial Key (1911), p. 5' },
          { cite: 'A web page', url: 'https://example.org/page', accessed: '2026-11-05' },
          { cite: 'A plain http address', url: 'http://example.org/old' },
          { cite: 'A book', quote: 'a short quotation', quote_license: 'public-domain' },
        ],
      }),
    ]);
    await settings.load(true);
    const { container } = render(Background, { props: { scope: 'tarot', target: DECK } });
    const summary = (await screen.findByText(lead, {}, { timeout: 5000 })).closest(
      'summary',
    ) as HTMLElement;
    await user.click(summary);
    const body = container.querySelector('.body') as HTMLElement;
    await waitFor(() => expect(body.querySelector('em')).toHaveTextContent('printed'));
    expect(body.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('script')).toBeNull(); // no raw HTML ever
    // Sources is closed until its own summary is opened; the list is read only after that.
    const entryEl = container.querySelector('[data-background-entry]') as HTMLElement;
    const sources = entryEl.querySelector('details') as HTMLDetailsElement;
    expect(sources.open).toBe(false);
    await user.click(sources.querySelector('summary') as HTMLElement);
    expect(sources.open).toBe(true);
    const list = within(entryEl).getByRole('list', { name: 'Sources' });
    expect(list.querySelectorAll('li')).toHaveLength(4);
    expect(list).toHaveTextContent('Waite, The Pictorial Key (1911), p. 5');
    const link = within(list).getByRole('link', { name: 'https://example.org/page' });
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAttribute('target', '_blank');
    expect(list).toHaveTextContent('(accessed 2026-11-05)');
    // Only https is a link; the address that is not stays out of sight.
    expect(within(list).queryByRole('link', { name: /old/ })).toBeNull();
    const quote = list.querySelector('blockquote') as HTMLElement;
    expect(quote).toHaveTextContent('a short quotation');
    expect(quote).toHaveTextContent('Quotation (licence: public-domain)');
    expect(container).toHaveTextContent('From the guide: Tarot history.');
  });

  it('shows a draft badge, a reviewed badge with the name, and none without a review', async () => {
    server(true, [
      entry('draft', DECK, {
        review: { status: 'draft', drafted_by: 'agent', date: '2026-11-06' },
      }),
      entry('done', DECK, {
        review: {
          status: 'reviewed',
          drafted_by: 'human',
          checked_by: 'Fixture owner',
          date: '2026-11-08',
        },
      }),
      entry('bare', DECK),
    ]);
    await settings.load(true);
    const { container } = render(Background, { props: { scope: 'tarot', target: DECK } });
    await findRegion();
    const text = (id: string) =>
      container.querySelector(`[data-background-entry="${id}"] .tags`)?.textContent ?? '';
    expect(text('draft')).toContain('Draft, not yet reviewed');
    expect(text('done')).toContain('Reviewed by Fixture owner');
    expect(text('bare')).not.toContain('Draft');
    expect(text('bare')).not.toContain('Reviewed');
  });

  it('lists the entries of several targets, a position with its name', async () => {
    server(true, [
      entry('s', { kind: 'spread', id: 'horseshoe-7' }),
      entry('p', { kind: 'position', spread: 'horseshoe-7', key: 'p2' }),
      entry('q', { kind: 'position', spread: 'horseshoe-7', key: 'p9' }),
    ]);
    await settings.load(true);
    const { container } = render(Background, {
      props: {
        scope: 'spreads',
        target: [
          { kind: 'spread', id: 'horseshoe-7' },
          { kind: 'position', spread: 'horseshoe-7', key: 'p2' },
        ],
        positionName: (key: string) => (key === 'p2' ? 'The present' : undefined),
      },
    });
    await findRegion();
    expect(
      [...container.querySelectorAll('[data-background-entry]')].map((e) =>
        e.getAttribute('data-background-entry'),
      ),
    ).toEqual(['s', 'p']);
    expect(container.querySelector('.where')).toHaveTextContent('Position: The present');
  });

  it('says it is not a reading of the chart for a chart', async () => {
    server(true, [entry('m', { kind: 'method', id: 'ziwei-default' })]);
    await settings.load(true);
    render(Background, {
      props: {
        scope: 'ziwei',
        target: { kind: 'method', id: 'ziwei-default' },
        subject: 'chart',
        level: 3,
      },
    });
    expect(
      await screen.findByText('History and sources. Not a reading of your chart.'),
    ).toBeInTheDocument();
  });

  it('reads in Chinese, and marks a text in another language than the interface', async () => {
    const from = (locale: string, converted?: true) => ({
      guide: 'tarot-history',
      version: '1.0.0',
      name: '塔罗史',
      builtin: true,
      locale,
      ...(converted ? { converted } : {}),
    });
    server(true, [
      entry('a', DECK, {
        title: '牌组的名字',
        certainty: 'disputed',
        review: { status: 'draft', drafted_by: 'agent', date: '2026-11-06' },
        from: from('zh-CN'),
      }),
      entry('b', DECK, { title: 'An English title', from: from('en') }),
      entry('c', DECK, { title: '牌組的名字', from: from('zh-CN', true) }),
    ]);
    await settings.load(true);
    i18n.locale = 'zh-CN';
    const { container } = render(Background, { props: { scope: 'tarot', target: DECK } });
    const region = await findRegion('背景');
    expect(within(region).getByText('历史与出处，不是对你的牌的解读。')).toBeInTheDocument();
    const titles = [...container.querySelectorAll('.title')];
    expect(titles.map((h) => h.getAttribute('lang'))).toEqual([null, 'en', 'zh-Hant']);
    const first = container.querySelector('[data-background-entry="a"]') as HTMLElement;
    expect(first).toHaveTextContent('有争议');
    expect(first).toHaveTextContent('草稿，尚未审核');
    expect(first).toHaveTextContent('来源：指南“塔罗史”。');
  });

  it('has no axe violations, closed, open, and with the Sources open too', async () => {
    const user = userEvent.setup({ delay: null });
    server(true, [
      entry('a', DECK, {
        certainty: 'disputed',
        review: { status: 'draft', drafted_by: 'agent', date: '2026-11-06' },
        sources: [
          { cite: 'A page', url: 'https://example.org/p', accessed: '2026-11-05' },
          { cite: 'A book', quote: 'short', quote_license: 'CC0-1.0' },
        ],
      }),
    ]);
    await settings.load(true);
    const { container } = render(Background, { props: { scope: 'tarot', target: DECK } });
    const summary = (await screen.findByText(lead, {}, { timeout: 5000 })).closest(
      'summary',
    ) as HTMLElement;
    expect(await axeViolations()).toEqual([]);
    await user.click(summary);
    expect(await axeViolations()).toEqual([]);
    await user.click(container.querySelector('[data-background-entry] summary') as HTMLElement);
    expect(await axeViolations()).toEqual([]);
  });
});
