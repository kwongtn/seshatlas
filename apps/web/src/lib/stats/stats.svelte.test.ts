import { AppError, computeStats, type RouteInput, type StatsResult } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Stats from '../../routes/stats/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { type Handler, type Handlers, installFakeApi } from '../../test/fake-api.js';
import { loggedIn, rwsDeck, settings as settingsFixture } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { goto, lastGoto, setUrl } from '../browse/test-env.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { entityNames } from '../mentions/names.svelte.js';
import { settings } from '../settings.svelte.js';
import { ENTITY_ID, statsHandler, TZ } from './test-fixtures.js';

vi.mock('$app/state', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/navigation', () => import('../browse/test-env.svelte.js'));

const MOON = 'tarot:major:18';
const result = (query: Partial<RouteInput<'GET /api/stats'>['query']> = {}): StatsResult =>
  statsHandler()({ query: { granularity: 'month', ...query } } as RouteInput<'GET /api/stats'>);
const num = (x: number, digits = 2) =>
  new Intl.NumberFormat('en', { maximumFractionDigits: digits }).format(x);
const cells = (row: HTMLElement) => [...row.querySelectorAll('th, td')].map((c) => c.textContent);

// More people than any first page holds; Alex Tan is the one the tests look for.
const PEOPLE = [
  ...Array.from({ length: 130 }, (_, i) => ({
    id: `0192f3b2-7c1e-7e00-8000-${String(100 + i).padStart(12, '0')}`,
    type: 'person' as const,
    name: `Person ${String(i).padStart(3, '0')}`,
    aliases: [],
  })),
  { id: ENTITY_ID, type: 'person' as const, name: 'Alex Tan', aliases: ['Lex', '小亚'] },
];
const people: Handler<'GET /api/entity-suggestions'> = ({ query }) => {
  const q = query.q?.toLowerCase();
  return PEOPLE.filter(
    (p) => !q || [p.name, ...p.aliases].some((n) => n.toLowerCase().includes(q)),
  ).slice(0, query.limit);
};

function api(
  overrides: Handlers = {},
  {
    providers = ['lunar', 'moon'],
    locale = 'en',
  }: { providers?: string[]; locale?: 'en' | 'zh-CN' } = {},
) {
  const chain = locale === 'zh-CN' ? ['zh-CN', 'en'] : ['en'];
  return installFakeApi({
    'GET /api/settings': () => settingsFixture({ tz: TZ, providers, ui_locale: locale }),
    'GET /api/stats': statsHandler(),
    'GET /api/decks': () => [rwsDeck(chain)],
    'GET /api/decks/:ref': ({ params }) => {
      if (params.ref !== 'rws-1909') throw new AppError('NOT_FOUND');
      return rwsDeck(chain);
    },
    'GET /api/tags': () => [
      { name: 'work', color: null, description: null, count: 12 },
      { name: 'family', color: null, description: null, count: 12 },
    ],
    'GET /api/entity-suggestions': people,
    'GET /api/entity-names': ({ query }) =>
      PEOPLE.filter((p) => query.ids.includes(p.id)).map((p) => ({ ...p, deleted: false })),
    ...overrides,
  });
}

const section = (name: string | RegExp) => screen.findByRole('region', { name });

beforeEach(() => {
  session.set(loggedIn);
  settings.reset();
  entityNames.clear();
  setUrl('/stats');
});

afterEach(() => {
  i18n.locale = 'en';
});

describe('Statistics', () => {
  it('shows the overview and each pool’s card frequency against the expected count', async () => {
    const r = result();
    const pool = r.card_frequency.groups.find((g) => g.method === 'tarot');
    const moon = pool?.cards.find((c) => c.key === MOON);
    if (!pool || !moon) throw new Error('fixture');
    api();
    render(Stats);

    const overview = await section('Overview');
    const tile = (label: string) =>
      within(overview).getByText(label).nextElementSibling?.textContent;
    expect(tile('Readings')).toBe(String(r.readings));
    expect(tile('Cards counted')).toBe(String(r.placements));
    expect(tile('Months with readings')).toBe('Jan 2026 – Oct 2026');
    expect(within(overview).getByText('Counting: Spread positions')).toBeInTheDocument();

    const freq = await section('Card frequency');
    expect(
      await within(freq).findByRole('heading', { level: 3, name: /^Tarot · Rider/ }),
    ).toBeInTheDocument();
    expect(
      within(freq).getByText(
        `n = ${pool.n} · ${pool.cards.length} of 78 cards appeared · expected ${num(pool.expected)} times each`,
      ),
    ).toBeInTheDocument();
    expect(
      within(freq).getByText(
        `Expected count if every card were equally likely: ${num(pool.expected)}`,
      ),
    ).toBeInTheDocument();
    // The chart is one image with a summary; the top card leads it.
    expect(
      await within(freq).findByRole('img', { name: /^Times each card appeared, Tarot/ }),
    ).toHaveAccessibleName(expect.stringContaining(`Largest: The Moon ${moon.count}`));
    // Ten bars, then every card on request.
    expect(
      within(freq).getByRole('button', { name: `Show all ${pool.cards.length}` }),
    ).toHaveAttribute('aria-expanded', 'false');

    const table = within(freq).getByRole('table', { name: /^Times each card appeared, Tarot/ });
    expect(cells(await within(table).findByRole('row', { name: /^The Moon/ }))).toEqual([
      'The Moon',
      String(moon.count),
      `${Math.round(moon.share * 100)}%`,
      num(moon.expected),
      num(moon.ratio),
    ]);
    expect(within(table).getAllByRole('row')).toHaveLength(pool.cards.length + 1);
  });

  it('labels recurring cards as a heuristic, with n, expected, p-value and the caveats', async () => {
    const r = result();
    const pool = r.card_frequency.groups.find((g) => g.method === 'tarot');
    const moon = pool?.cards.find((c) => c.key === MOON);
    if (!pool || !moon) throw new Error('fixture');
    expect(moon.recurring).toBe(true);
    api();
    render(Stats);

    const rec = await section('Recurring cards (a heuristic)');
    expect(
      within(rec).getByText(
        'at least 2 times, at least twice the expected count, and a two-sided binomial p below 0.05.',
      ),
    ).toBeInTheDocument();
    const table = await within(rec).findByRole('table', { name: /^Recurring cards, Tarot/ });
    expect(cells(await within(table).findByRole('row', { name: /^The Moon/ }))).toEqual([
      'The Moon',
      String(moon.count),
      num(moon.expected),
      num(moon.ratio),
      moon.p_value < 0.001 ? '< 0.001' : num(moon.p_value, 3),
      String(pool.n),
    ]);
    expect(
      within(rec).getAllByText(/about 1 in 20 cards can pass by chance when many are tested/),
    ).toHaveLength(r.card_frequency.groups.length);
    expect(
      within(rec).getAllByText(
        new RegExp(`Small sample: n = ${pool.n} is smaller than the deck \\(78 cards\\)`),
      ),
    ).toHaveLength(1);
    expect(rec).not.toHaveTextContent(/telling you/i);
  });

  it('says plainly when no card meets the rule, and notes small numbers', async () => {
    setUrl(
      `/stats?from=${encodeURIComponent('2026-01-05T00:00:00+08:00')}&to=${encodeURIComponent('2026-01-06T00:00:00+08:00')}&method=tarot`,
    );
    api();
    render(Stats);
    const rec = await section('Recurring cards (a heuristic)');
    expect(within(rec).getByText('No card in this pool meets the rule.')).toBeInTheDocument();
    expect(
      screen.getByText(/^Only 1 reading matches\. With numbers this small/),
    ).toBeInTheDocument();
    // Lenormand appears only with grid readings.
    expect(screen.queryByRole('region', { name: 'Lenormand' })).not.toBeInTheDocument();
  });

  it('shows orientation, tarot balance and Lenormand with their tables', async () => {
    const r = result();
    api();
    render(Stats);
    const orient = await section('Orientation');
    const reversed = r.orientation
      .find((o) => o.deck_id === 'rws-1909')
      ?.orientations.find((o) => o.key === 'reversed');
    const t1 = await within(orient).findByRole('table', {
      name: /^Orientation of the cards, Rider/,
    });
    expect(cells(await within(t1).findByRole('row', { name: /^Reversed/ }))).toEqual([
      'Reversed',
      String(reversed?.count),
      `${Math.round((reversed?.share ?? 0) * 100)}%`,
    ]);

    const balance = await section('Suit and element balance');
    const b = r.tarot_balance;
    expect(
      within(balance).getByText(`n = ${b.n} tarot cards, ${b.minors} of them minor arcana`),
    ).toBeInTheDocument();
    const arcana = within(balance).getByRole('table', { name: 'Major, minor and court cards' });
    expect(cells(within(arcana).getByRole('row', { name: /^Major arcana/ }))).toEqual([
      'Major arcana',
      String(b.majors),
      `${Math.round(b.majors_ratio * 100)}%`,
    ]);
    const elements = within(balance).getByRole('table', { name: 'Elements' });
    expect(
      within(elements)
        .getAllByRole('row')
        .slice(1)
        .map((row) => cells(row)[0]),
    ).toEqual(
      b.elements.map((e) => ({ fire: 'Fire', water: 'Water', air: 'Air', earth: 'Earth' })[e.key]),
    );

    const len = await section('Lenormand');
    expect(within(len).getByText('3 grid readings')).toBeInTheDocument();
    const pairs = within(len).getByRole('table', { name: 'Adjacent pairs' });
    const top = r.lenormand.adjacent_pairs[0];
    expect(cells(within(pairs).getAllByRole('row')[1] as HTMLElement)).toEqual([
      `${top?.a} + ${top?.b}`,
      String(top?.count),
    ]);
  });

  it('switches the time view, and hides 农历 and moon views without their providers', async () => {
    const r = result();
    api();
    const user = userEvent.setup();
    render(Stats);
    const time = await section('Readings over time');
    const tablist = within(time).getByRole('tablist', { name: 'Count readings by' });
    await waitFor(() =>
      expect(
        within(tablist)
          .getAllByRole('tab')
          .map((t) => t.textContent?.trim()),
      ).toEqual(['Month', 'ISO week', '农历 month', 'Moon phase', 'Weekday']),
    );
    // Months are continuous from January to October, gaps as zero.
    const months = within(time).getByRole('table', { name: 'Readings per month' });
    expect(within(months).getAllByRole('row')).toHaveLength(11);
    expect(cells(within(months).getByRole('row', { name: /^Jan 2026/ }))).toEqual([
      'Jan 2026',
      String(r.time_series.month[0]?.count),
    ]);

    await user.click(within(tablist).getByRole('tab', { name: 'Moon phase' }));
    const moon = within(time).getByRole('table', { name: 'Readings per moon phase' });
    expect(
      within(moon)
        .getAllByRole('row')
        .slice(1)
        .map((row) => cells(row)),
    ).toEqual(
      r.time_series.moon_phase.map((m) => [
        {
          new: 'New moon',
          waxing_crescent: 'Waxing crescent',
          first_quarter: 'First quarter',
          waxing_gibbous: 'Waxing gibbous',
          full: 'Full moon',
          waning_gibbous: 'Waning gibbous',
          last_quarter: 'Last quarter',
          waning_crescent: 'Waning crescent',
        }[m.phase],
        String(m.count),
      ]),
    );

    await user.click(within(tablist).getByRole('tab', { name: '农历 month' }));
    const lunar = within(time).getByRole('table', { name: 'Readings per 农历 month' });
    const first = r.time_series.lunar_month[0];
    expect(within(lunar).getAllByRole('row')[1]).toHaveTextContent(`${first?.lunar_year} `);

    await user.click(within(tablist).getByRole('tab', { name: 'Weekday' }));
    const days = within(time).getByRole('table', { name: 'Readings per weekday' });
    expect(within(days).getAllByRole('row')[1]).toHaveTextContent('Monday');
  });

  it('offers no 农历 or moon view when the server runs neither provider', async () => {
    api({}, { providers: [] });
    render(Stats);
    const time = await section('Readings over time');
    await waitFor(() => expect(settings.current).not.toBeNull());
    expect(
      within(time)
        .getAllByRole('tab')
        .map((t) => t.textContent?.trim()),
    ).toEqual(['Month', 'ISO week', 'Weekday']);
  });

  it('shows categories and tags per period', async () => {
    const r = result();
    api();
    render(Stats);
    const trends = await section('Question categories and tags over time');
    const cats = within(trends).getByRole('table', {
      name: 'Readings per question category, by month',
    });
    const work = r.categories.categories.find((c) => c.key === 'work');
    const row = within(cats).getByRole('row', { name: /^work/ });
    expect(cells(row).slice(0, 2)).toEqual(['work', String(work?.total)]);
    expect(within(cats).getAllByRole('columnheader')).toHaveLength(r.categories.periods.length + 2);
    expect(within(cats).getByRole('row', { name: /^No category/ })).toBeInTheDocument();
    expect(
      within(trends).getByRole('table', { name: 'Readings per tag, by month' }),
    ).toBeInTheDocument();
  });

  it('labels quality as the person’s own judgement, with sample sizes per group', async () => {
    const r = result();
    const human = r.interpretation_quality.by_author.find((g) => g.key === 'human');
    const model = r.interpretation_quality.by_author.find((g) => g.key !== 'human');
    if (!human || !model) throw new Error('fixture');
    api();
    render(Stats);
    const q = await section('Interpretation quality');
    expect(
      within(q).getByText(
        'Ratings and outcomes are your own judgement, not a measure of divinatory truth.',
      ),
    ).toBeInTheDocument();
    expect(
      within(q).getByText(`${r.interpretation_quality.accepted} accepted interpretations`),
    ).toBeInTheDocument();
    const you = within(q)
      .getByRole('heading', { level: 4, name: 'You (written by hand)' })
      .closest('article') as HTMLElement;
    expect(
      within(you).getByText(
        `${human.interpretations} interpretations · ${human.rated} rated · 0 follow-ups`,
      ),
    ).toBeInTheDocument();
    expect(within(you).getByText('No follow-ups yet.')).toBeInTheDocument();
    expect(
      within(q).getByRole('heading', { level: 4, name: 'anthropic/claude-fable-5-1' }),
    ).toBeInTheDocument();
    expect(within(q).getByRole('heading', { level: 4, name: 'No template' })).toBeInTheDocument();
    expect(
      within(q).getByRole('heading', { level: 4, name: 'tpl.standard-tarot@1' }),
    ).toBeInTheDocument();

    const table = within(q).getByRole('table', { name: 'By provider and model' });
    expect(cells(within(table).getByRole('row', { name: /^anthropic/ }))).toEqual([
      'anthropic/claude-fable-5-1',
      String(model.interpretations),
      String(model.rated),
      ...model.ratings.map((x) => String(x.count)),
      String(model.followups),
      ...model.outcomes.map((o) => String(o.count)),
    ]);
  });

  it('says what to do next when nothing matches', async () => {
    api({ 'GET /api/stats': () => computeStats([]) });
    render(Stats);
    expect(await screen.findByText('No readings match yet')).toBeInTheDocument();
    expect(
      screen.getByText('Record a reading and its cards are counted here.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /New reading/ })).toHaveAttribute(
      'href',
      '/readings/new',
    );
  });

  it('applies the filter as one navigation, sends it to GET /api/stats and lists it as chips', async () => {
    const fake = api();
    const user = userEvent.setup();
    render(Stats);
    await section('Overview');
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const sheet = await screen.findByRole('dialog', { name: 'Filter statistics' });
    // Nothing is pre-chosen.
    expect(within(sheet).getByRole('combobox', { name: 'Deck' })).toHaveValue('');
    expect(within(sheet).getByRole('button', { name: 'Spread positions' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.type(within(sheet).getByLabelText('From'), '2026-02-01');
    await user.type(within(sheet).getByLabelText('Until'), '2026-06-30');
    await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Method' }), 'tarot');
    await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Deck' }), 'rws-1909');
    await user.type(within(sheet).getByRole('combobox', { name: 'Asked for' }), 'lex');
    await user.click(await within(sheet).findByRole('option', { name: /Alex Tan/ }));
    await user.type(within(sheet).getByRole('combobox', { name: 'Tags' }), 'work{Enter}');
    await user.click(within(sheet).getByRole('button', { name: 'Jumpers' }));
    await user.click(within(sheet).getByRole('radio', { name: 'ISO week' }));
    await user.click(within(sheet).getByRole('button', { name: 'Show statistics' }));

    // One navigation (one history entry) for the whole form.
    await waitFor(() => expect(lastGoto()).toContain('/stats?'));
    expect(goto).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(fake.callsTo('GET /api/stats').at(-1)?.input).toMatchObject({
        query: {
          method: 'tarot',
          deck: 'rws-1909',
          querent: ENTITY_ID,
          tags: ['work'],
          include_roles: ['position', 'jumper'],
          from: '2026-02-01T00:00:00+08:00',
          to: '2026-07-01T00:00:00+08:00',
          granularity: 'iso_week',
        },
      }),
    );

    const active = await section('Showing');
    expect(within(active).getByText('Asked for Alex Tan')).toBeInTheDocument();
    expect(within(active).getByText('Tag: work')).toBeInTheDocument();
    expect(within(active).getByText('Counting: Spread positions and Jumpers')).toBeInTheDocument();
    expect(within(active).getByText('Feb 1, 2026 – Jun 30, 2026')).toBeInTheDocument();

    await user.click(within(active).getByRole('button', { name: /Remove Tag: work/ }));
    await waitFor(() => expect(lastGoto()).not.toContain('tags='));
    expect(lastGoto()).toContain('deck=rws-1909');
  });

  it('asks for a person by searching the server, with Myself and Someone unnamed always at hand', async () => {
    const fake = api();
    const user = userEvent.setup();
    render(Stats);
    await section('Overview');
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const sheet = await screen.findByRole('dialog', { name: 'Filter statistics' });
    const box = within(sheet).getByRole('combobox', { name: 'Asked for' });
    expect(box).toHaveAccessibleDescription(/search your people and things by name or alias/);

    // Empty: the two fixed choices, then the most recently updated people (not a first page of 100).
    await user.click(box);
    const list = await within(sheet).findByRole('listbox', { name: 'Asked for' });
    await waitFor(() => expect(within(list).getAllByRole('option')).toHaveLength(22));
    expect(within(list).getAllByRole('option')[0]).toHaveTextContent('Myself');
    expect(within(list).getAllByRole('option')[1]).toHaveTextContent('Someone unnamed');
    expect(fake.callsTo('GET /api/entity-suggestions').at(-1)?.input).toMatchObject({
      query: { limit: 20 },
    });
    expect(fake.callsTo('GET /api/entities')).toHaveLength(0);

    // A person far down the alphabet is found by name; the search is debounced into one request.
    const before = fake.callsTo('GET /api/entity-suggestions').length;
    await user.type(box, 'Person 125');
    await waitFor(() =>
      expect(fake.callsTo('GET /api/entity-suggestions').at(-1)?.input).toMatchObject({
        query: { q: 'Person 125', limit: 20 },
      }),
    );
    expect(fake.callsTo('GET /api/entity-suggestions').length - before).toBeLessThanOrEqual(2);
    await user.click(await within(sheet).findByRole('option', { name: /Person 125/ }));
    const chosen = within(sheet).getByRole('list', { name: 'Chosen: asked for' });
    expect(within(chosen).getByText('Person 125')).toBeInTheDocument();
    expect(box).toHaveValue('');
    expect(within(sheet).getByRole('status')).toHaveTextContent('Asked for Person 125');

    // By keyboard: type, Enter takes the best match (the alias matches), and replaces the chip.
    await user.type(box, 'lex');
    await user.click(await within(sheet).findByRole('option', { name: /Alex Tan/ }));
    expect(within(chosen).getByText('Alex Tan')).toBeInTheDocument();
    expect(within(chosen).queryByText('Person 125')).not.toBeInTheDocument();

    // A fixed choice needs no server match.
    await user.type(box, 'my{Enter}');
    expect(within(chosen).getByText('Myself')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Show statistics' }));
    await waitFor(() => expect(lastGoto()).toContain('querent=self'));
  });

  it('never takes a stale match: Enter right after typing, before the search answers, chooses nothing', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    api({
      'GET /api/entity-suggestions': async (input) => {
        if (input.query.q === 'lex') await gate;
        return people(input);
      },
    });
    const user = userEvent.setup();
    render(Stats);
    await section('Overview');
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const sheet = await screen.findByRole('dialog', { name: 'Filter statistics' });
    const box = within(sheet).getByRole('combobox', { name: 'Asked for' });
    await user.click(box);
    await within(sheet).findByRole('option', { name: /Person 000/ });
    await user.type(box, 'lex{Enter}');
    expect(
      within(sheet).queryByRole('list', { name: 'Chosen: asked for' }),
    ).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('option', { name: /Person 000/ })).not.toBeInTheDocument();
    release();
    await user.click(await within(sheet).findByRole('option', { name: /Alex Tan/ }));
    expect(within(sheet).getByRole('list', { name: 'Chosen: asked for' })).toHaveTextContent(
      'Alex Tan',
    );
  });

  it('shows the name of the person in the address and lets you remove them', async () => {
    const fake = api();
    const user = userEvent.setup();
    setUrl(`/stats?querent=${ENTITY_ID}`);
    render(Stats);
    const active = await section('Showing');
    expect(await within(active).findByText('Asked for Alex Tan')).toBeInTheDocument();
    expect(fake.callsTo('GET /api/entity-names')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Filters (1)' }));
    const sheet = await screen.findByRole('dialog', { name: 'Filter statistics' });
    const chosen = within(sheet).getByRole('list', { name: 'Chosen: asked for' });
    expect(within(chosen).getByText('Alex Tan')).toBeInTheDocument();
    await user.click(within(chosen).getByRole('button', { name: 'Remove Alex Tan' }));
    expect(
      within(sheet).queryByRole('list', { name: 'Chosen: asked for' }),
    ).not.toBeInTheDocument();
    expect(within(sheet).getByRole('combobox', { name: 'Asked for' })).toHaveFocus();
    await user.click(within(sheet).getByRole('button', { name: 'Show statistics' }));
    await waitFor(() => expect(lastGoto()).not.toContain('querent='));
  });

  it('does not search for people until the filter is opened, and never invents a name for an unknown one', async () => {
    const fake = api();
    setUrl('/stats?querent=0192f3b2-7c1e-7e00-8000-0000000000ff');
    render(Stats);
    const active = await section('Showing');
    expect(await within(active).findByText('Asked for a person')).toBeInTheDocument();
    expect(fake.callsTo('GET /api/entity-suggestions')).toHaveLength(0);
  });

  it('has no axe violations with the "asked for" list open, in English and in Chinese', async () => {
    for (const locale of ['en', 'zh-CN'] as const) {
      settings.reset();
      api({}, { locale });
      setUrl(`/stats?querent=${ENTITY_ID}`);
      const user = userEvent.setup();
      const { unmount } = render(Stats);
      await section(locale === 'en' ? 'Overview' : '概览');
      await waitFor(() => expect(i18n.locale).toBe(locale));
      await user.click(screen.getByRole('button', { name: /^(Filters|筛选)/ }));
      const sheet = await screen.findByRole('dialog');
      const box = within(sheet).getByRole('combobox', { name: /^(Asked for|为谁而问)/ });
      await user.type(box, 'Alex');
      await within(sheet).findByRole('option', { name: /Alex Tan/ });
      expect(box).toHaveAttribute('aria-expanded', 'true');
      expect(await axeViolations()).toEqual([]);
      unmount();
    }
  }, 20_000);

  it('keeps the previous results while a new filter loads and says it is updating', async () => {
    let release: () => void = () => {};
    const handler = statsHandler();
    let first = true;
    api({
      'GET /api/stats': async (input) => {
        if (!first) await new Promise<void>((resolve) => (release = resolve));
        first = false;
        return handler(input);
      },
    });
    render(Stats);
    const overview = await section('Overview');
    const status = screen.getByRole('status', { name: '' });
    expect(status).toHaveTextContent('');

    setUrl('/stats?method=lenormand');
    expect(await screen.findByText('Updating…')).toBeInTheDocument();
    expect(overview).toBeInTheDocument();
    expect(overview.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true');

    release();
    await waitFor(() => expect(screen.queryByText('Updating…')).not.toBeInTheDocument());
    expect(
      within(await section('Overview')).getByText('Readings').nextElementSibling,
    ).toHaveTextContent('3');
  });

  it('has no axe violations, in English and in Chinese', async () => {
    api();
    const { unmount } = render(Stats);
    await section('Interpretation quality');
    await within(await section('Card frequency')).findByRole('heading', {
      level: 3,
      name: /^Tarot · Rider/,
    });
    expect(await axeViolations()).toEqual([]);
    unmount();

    settings.reset();
    api({}, { locale: 'zh-CN' });
    render(Stats);
    const time = await section('占卜的时间分布');
    await waitFor(() => expect(i18n.locale).toBe('zh-CN'));
    await userEvent.click(within(time).getByRole('tab', { name: '月相' }));
    expect(within(time).getByRole('table', { name: '每种月相的占卜次数' })).toHaveTextContent(
      /新月.*蛾眉月.*上弦月.*盈凸月.*满月.*亏凸月.*下弦月.*残月/,
    );
    expect(await section('反复出现的牌（经验法则）')).toBeInTheDocument();
    expect(
      screen.getByText('评分和结果是你自己的判断，并不衡量占卜的真实性。'),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  }, 20_000);
});
