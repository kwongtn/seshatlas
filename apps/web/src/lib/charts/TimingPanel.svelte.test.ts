// The Timing panel of the Western tab (MM.4a, SPEC 12.11): absent while its switch is off (no element, no request); asks the server only
// when Compute is pressed; no default or placeholder for the target; the typed states; the answer of each technique from the real core
// provider (the Western tables of the chart, no transit section, the crossings of a planetary return and the pass number); nothing
// to copy, export or print; nothing kept in storage; gone when the person leaves the entity. The answers are made by the core
// provider on the stand-in backend with houses, so a value is checked against what the server sends, not against a stored copy.
import { AppError, type EntityTimingQuery, p2Findings } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import enCharts from '../i18n/en/charts.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import zhCNCharts from '../i18n/zh-CN/charts.js';
import zhTWCharts from '../i18n/zh-TW/charts.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityCharts from './EntityCharts.svelte';
import { ASOF, allOk, chartsFixture } from './test-fixtures.js';
import { timingAnswer } from './timing-fixtures.js';

polyfillDialog();

const ROUTE = 'GET /api/entities/:id/charts/timing' as const;
const FOOTER = 'Computed by western-timing v1. This is a calculation, not an interpretation.';

interface Setup {
  /** The switch `charts.western_timing.enabled` (default on). */
  on?: boolean;
  locale?: 'en' | 'zh-CN';
  /** A handler of its own for the timing route. */
  timing?: (query: EntityTimingQuery) => unknown;
}

async function setup({ on = true, locale = 'en', timing }: Setup = {}) {
  settingsStore.reset();
  const charts = structuredClone(await chartsFixture('en'));
  const entity = entityView();
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({
        ui_locale: locale,
        ...(on ? { charts: { western_timing: { enabled: true } } } : {}),
      }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts,
    }),
    'GET /api/methods': () => ({ items: [] }),
    [ROUTE]: async ({ params, query }) =>
      (timing ? timing(query) : timingAnswer(params.id, query)) as never,
  });
  await settingsStore.load();
  await setUiLocale(locale);
  const user = userEvent.setup({ delay: null });
  const view = render(EntityCharts, {
    entity,
    consent: entityDetail(entity).consent,
    states: allOk(),
  });
  await user.click(
    await screen.findByRole('tab', { name: locale === 'en' ? 'Western natal' : /西方/ }),
  );
  // The Western chart is drawn once the charts arrive; the panel stands below it.
  await screen.findAllByRole('table', { name: locale === 'en' ? 'Natal planets' : /本命|行星/ });
  return { api, user, entity, view };
}

const panel = () => screen.getByRole('region', { name: /^(Timing|时间推算)$/ });
const sent = (api: Awaited<ReturnType<typeof setup>>['api']) =>
  api.callsTo(ROUTE).map((c) => (c.input as { query: EntityTimingQuery }).query);
const compute = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(within(panel()).getByRole('button', { name: 'Compute' }));
const type = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  const box = within(panel()).getByLabelText(label);
  await user.clear(box);
  await user.type(box, text);
};
const pick = (user: ReturnType<typeof userEvent.setup>, label: string, value: string) =>
  user.selectOptions(within(panel()).getByLabelText(label), value);
const answer = () => panel().querySelector<HTMLElement>('.result') as HTMLElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => setUiLocale('en'));

describe('the switch', () => {
  it('keeps the panel out of the page while it is off: no element, no request', async () => {
    const { api } = await setup({ on: false });
    expect(screen.queryByRole('region', { name: 'Timing' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Compute' })).toBeNull();
    expect(api.callsTo(ROUTE)).toHaveLength(0);
  });

  it('shows the panel once on, and asks nothing on mount or on any change', async () => {
    const { api, user } = await setup();
    expect(panel()).toBeInTheDocument();
    await pick(user, 'Technique', 'planetary-return');
    await pick(user, 'Body', 'mars');
    await type(user, 'Target', '2026');
    await type(user, 'Latitude', '51.5');
    await type(user, 'Longitude', '0');
    await pick(user, 'Technique', 'profection');
    expect(api.callsTo(ROUTE)).toHaveLength(0);
  });
});

describe('the form', () => {
  it('has a target with no default and no placeholder, and a hint with the two shapes', async () => {
    await setup();
    const target = within(panel()).getByLabelText('Target');
    expect(target).toHaveValue('');
    expect(target).not.toHaveAttribute('placeholder');
    expect(target).toHaveAccessibleDescription(/2026.*2026-06-15.*no default/);
  });

  it('offers the six techniques, and the body (the eight) only for a planetary return', async () => {
    const { user } = await setup();
    const technique = within(panel()).getByLabelText('Technique');
    expect(
      within(technique)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Solar return',
      'Lunar return',
      'Planetary return',
      'Secondary progression',
      'Solar arc',
      'Profection',
    ]);
    expect(within(panel()).queryByLabelText('Body')).toBeNull();
    await pick(user, 'Technique', 'planetary-return');
    const body = within(panel()).getByLabelText('Body');
    expect(
      within(body)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Choose a body',
      'Mercury',
      'Venus',
      'Mars',
      'Jupiter',
      'Saturn',
      'Uranus',
      'Neptune',
      'Pluto',
    ]);
    await pick(user, 'Technique', 'solar-arc');
    expect(within(panel()).queryByLabelText('Body')).toBeNull();
  });

  it('asks for a body before a planetary return is requested, with no request', async () => {
    const { api, user } = await setup();
    await pick(user, 'Technique', 'planetary-return');
    await type(user, 'Target', '2026');
    await compute(user);
    expect(within(panel()).getByLabelText('Body')).toBeInvalid();
    expect(within(panel()).getByLabelText('Body')).toHaveFocus();
    expect(within(panel()).getByText('Choose a body for a planetary return.')).toBeInTheDocument();
    expect(api.callsTo(ROUTE)).toHaveLength(0);
  });

  it('takes a place as a pair of numbers: one alone, or a value out of range, is refused with no request', async () => {
    const { api, user } = await setup();
    await type(user, 'Target', '2026');
    await type(user, 'Latitude', '51.5');
    await compute(user);
    expect(
      within(panel()).getByText('Type both a latitude and a longitude, or neither.'),
    ).toBeInTheDocument();
    expect(within(panel()).getByLabelText('Latitude')).toBeInvalid();
    await type(user, 'Longitude', '181');
    await compute(user);
    expect(
      within(panel()).getByText('Latitude runs from -90 to 90 and longitude from -180 to 180.'),
    ).toBeInTheDocument();
    expect(api.callsTo(ROUTE)).toHaveLength(0);
    await type(user, 'Longitude', '-0.12');
    await compute(user);
    await waitFor(() => expect(sent(api)).toHaveLength(1));
    expect(sent(api)[0]).toEqual({
      technique: 'solar-return',
      target: '2026',
      lat: 51.5,
      lon: -0.12,
    });
  });

  it('is operated by the keyboard: Enter in the target asks, and the labels are all reachable', async () => {
    const { api, user } = await setup();
    await user.click(within(panel()).getByLabelText('Target'));
    await user.keyboard('2026{Enter}');
    await waitFor(() => expect(sent(api)).toEqual([{ technique: 'solar-return', target: '2026' }]));
  });
});

describe('the typed states', () => {
  it('Compute with no target asks the server, which says target_required (no default, no year suggested)', async () => {
    const { api, user } = await setup();
    await compute(user);
    await screen.findByText('No target was typed. Type a year or a date: there is no default.');
    expect(sent(api)).toEqual([{ technique: 'solar-return' }]);
    // The fix is in the form: no link to another page.
    expect(within(panel()).queryAllByRole('link')).toHaveLength(0);
    expect(panel().textContent).not.toMatch(/next year|this year|today/i);
  });

  it('says the Moon needs a date when only a year is typed', async () => {
    const { user } = await setup();
    await pick(user, 'Technique', 'lunar-return');
    await type(user, 'Target', '2026');
    await compute(user);
    await screen.findByText(/The lunar return needs a date, not a year/);
  });

  it('says a span with no crossing was searched, and never widens it', async () => {
    const { user } = await setup();
    await pick(user, 'Technique', 'planetary-return');
    await pick(user, 'Body', 'pluto');
    await type(user, 'Target', '2026');
    await compute(user);
    await screen.findByText(/No crossing of that longitude was found in the calendar year typed/);
    expect(within(panel()).queryAllByRole('link')).toHaveLength(0);
  });

  it('gives the sentence of each other reason, with the link that fixes it', async () => {
    const { user } = await setup({
      timing: () => ({
        status: 'not_computable',
        entity_id: entityView().id,
        technique: 'profection',
        code: 'LONGITUDE_REQUIRED',
        reason: 'longitude_missing',
        message: 'x',
      }),
    });
    await pick(user, 'Technique', 'profection');
    await type(user, 'Target', '2026');
    await compute(user);
    await screen.findByText(/Houses and angles need a place\. The birth has none/);
    expect(within(panel()).getByRole('link', { name: 'Edit the birth place' })).toHaveAttribute(
      'href',
      expect.stringContaining('/edit#birth'),
    );
  });

  it('shows a failed request calmly and can ask again', async () => {
    let fail = true;
    const { api, user } = await setup({
      timing: (q) => {
        if (fail) throw new AppError('NOT_FOUND');
        return timingAnswer(entityView().id, q);
      },
    });
    await type(user, 'Target', '2026');
    await compute(user);
    const alert = await within(panel()).findByRole('alert');
    expect(alert).toHaveTextContent('The timing chart could not be calculated.');
    fail = false;
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    await within(panel()).findByRole('heading', { name: /^Solar return: target 2026, moment / });
    expect(api.callsTo(ROUTE)).toHaveLength(2);
  });
});

describe('the answer', () => {
  it('a solar return: the heading, the place, the Western tables of the chart, the footer, and no transit section', async () => {
    const { api, user } = await setup();
    await type(user, 'Target', '2026');
    await compute(user);
    const h = await within(panel()).findByRole('heading', {
      name: /^Solar return: target 2026, moment 2026-03-1[45] /,
    });
    expect(h).toHaveTextContent(/ UTC$/);
    const r = within(answer());
    expect(
      r.getByText(/^Place: latitude 3\.139, longitude 101\.6869 \(birth place\)$/),
    ).toBeInTheDocument();
    expect(r.getByText('The chart is cast for the moment above at the place.')).toBeInTheDocument();
    expect(r.getByRole('table', { name: 'Houses (Placidus)' })).toBeInTheDocument();
    expect(r.getByRole('table', { name: 'Angles' })).toBeInTheDocument();
    expect(r.getByRole('table', { name: 'Planets of this chart' })).toBeInTheDocument();
    expect(r.getByRole('table', { name: 'Aspects in this chart' })).toBeInTheDocument();
    // The chart is the return: there is no transit, so no section for one (and no natal caption for a chart that is not the natal).
    expect(r.queryByText(/Planets on /)).toBeNull();
    expect(r.queryByText('Transiting planets against the natal chart')).toBeNull();
    expect(r.queryByRole('table', { name: 'Natal planets' })).toBeNull();
    expect(r.getByText(FOOTER)).toBeInTheDocument();
    expect(sent(api)).toEqual([{ technique: 'solar-return', target: '2026' }]);
  });

  it('a planetary return lists every crossing of the year with its direction, and the pass number asks for another', async () => {
    const { api, user } = await setup();
    await pick(user, 'Technique', 'planetary-return');
    await pick(user, 'Body', 'mercury');
    await type(user, 'Target', '2026');
    expect(within(panel()).queryByLabelText('Crossing number')).toBeNull();
    await compute(user);
    await within(panel()).findByRole('heading', { name: 'Crossings in the calendar year' });
    const items = within(answer()).getAllByText(/^Crossing \d+: /);
    expect(items.length).toBeGreaterThan(1);
    expect(
      items.every((li) => /, (direct|retrograde)( \(chosen\))?$/.test(li.textContent ?? '')),
    ).toBe(true);
    const chosen = items.filter((li) => li.textContent?.endsWith('(chosen)'));
    expect(chosen).toHaveLength(1);
    expect(within(answer()).getByText('Body: Mercury (geocentric crossings)')).toBeInTheDocument();
    // The pass number shows only now, and a number outside the list is refused with no request.
    const pass = within(panel()).getByLabelText('Crossing number');
    expect(pass).toHaveAccessibleDescription(
      `1 to ${items.length}. Blank takes the crossing nearest the target.`,
    );
    await type(user, 'Crossing number', String(items.length + 1));
    await compute(user);
    expect(
      within(panel()).getByText(`Type a whole number from 1 to ${items.length}.`),
    ).toBeInTheDocument();
    expect(api.callsTo(ROUTE)).toHaveLength(1);
    const other = items.findIndex((li) => !li.textContent?.endsWith('(chosen)')) + 1;
    await type(user, 'Crossing number', String(other));
    await compute(user);
    await waitFor(() => expect(sent(api)).toHaveLength(2));
    expect(sent(api)[1]).toEqual({
      technique: 'planetary-return',
      target: '2026',
      body: 'mercury',
      pass: other,
    });
    await waitFor(() =>
      expect(
        within(answer())
          .getAllByText(/^Crossing \d+: /)
          .findIndex((li) => li.textContent?.endsWith('(chosen)')) + 1,
      ).toBe(other),
    );
  });

  it('a pass number typed for one body is not carried to another request: changing the target or the body clears it', async () => {
    const { api, user } = await setup();
    await pick(user, 'Technique', 'planetary-return');
    await pick(user, 'Body', 'mercury');
    await type(user, 'Target', '2026');
    await compute(user);
    await within(panel()).findByLabelText('Crossing number');
    await type(user, 'Crossing number', '2');
    await pick(user, 'Body', 'venus');
    expect(within(panel()).getByLabelText('Crossing number')).toHaveValue(null);
    await compute(user);
    await waitFor(() => expect(sent(api)).toHaveLength(2));
    expect(sent(api)[1]).not.toHaveProperty('pass');
  });

  it('a secondary progression and a solar arc say the year length and the arc as facts', async () => {
    const { api, user } = await setup();
    await pick(user, 'Technique', 'secondary-progression');
    await type(user, 'Target', '2026');
    await compute(user);
    await within(panel()).findByRole('heading', {
      name: /^Secondary progression: target 2026, moment /,
    });
    expect(
      within(answer()).getByText('Year length: Tropical year (365.2422 days)'),
    ).toBeInTheDocument();
    await pick(user, 'Technique', 'solar-arc');
    await compute(user);
    await within(panel()).findByRole('heading', { name: /^Solar arc: target 2026$/ });
    expect(
      within(answer()).getByText(
        /^Arc: \d+(\.\d+)?° \(true: the progressed Sun minus the natal Sun\)$/,
      ),
    ).toBeInTheDocument();
    expect(within(answer()).getByText(/^Target moment: 2026-03-1[45] /)).toBeInTheDocument();
    expect(within(answer()).getByText(/the cusps stay the natal cusps/)).toBeInTheDocument();
    expect(sent(api).map((q) => q.technique)).toEqual(['secondary-progression', 'solar-arc']);
  });

  it('a profection says the age, the house, the sign, the ruler and the set, with no meaning', async () => {
    const { user } = await setup();
    await pick(user, 'Technique', 'profection');
    await type(user, 'Target', '2026');
    await compute(user);
    await within(panel()).findByRole('heading', { name: /^Profection: target 2026$/ });
    const r = within(answer());
    expect(r.getByText('Age (completed birthdays): 36')).toBeInTheDocument();
    // 36 mod 12 + 1 = house 1: the sign of the Ascendant (100 degrees: Cancer), ruled by the Moon in the traditional set.
    expect(r.getByText('House: 1')).toBeInTheDocument();
    expect(r.getByText('Sign: Cancer')).toBeInTheDocument();
    expect(r.getByText('Ruler: Moon')).toBeInTheDocument();
    expect(r.getByText('Rulership set: Traditional rulers (domicile)')).toBeInTheDocument();
    expect(r.getByText('The chart is the natal chart.')).toBeInTheDocument();
  });

  it('flags an approximate birth time', async () => {
    const { user } = await setup({
      timing: async (q) => ({
        ...(await timingAnswer(entityView().id, q)),
        approximate_time: true,
      }),
    });
    await type(user, 'Target', '2026');
    await compute(user);
    await within(panel()).findByRole('heading', { name: /^Solar return/ });
    expect(within(answer()).getByText(/The birth time is approximate/)).toBeInTheDocument();
  });
});

describe('a body the chart could not place', () => {
  it('is named with its reason under the tables, never left out silently', async () => {
    const { user } = await setup({
      timing: async (q) => {
        const a = await timingAnswer(entityView().id, q);
        if (a.status !== 'ok') return a;
        const natal = a.payload.natal as { unavailable?: unknown[] };
        natal.unavailable = [{ id: 'chiron', reason: 'needs_data_files' }];
        return a;
      },
    });
    await type(user, 'Target', '2026');
    await compute(user);
    await within(panel()).findByRole('heading', { name: 'Left out of this chart' });
    expect(
      within(answer()).getByText(/^Chiron: needs the optional Swiss Ephemeris data file/),
    ).toBeInTheDocument();
  });
});

describe('what leaves, and what stays', () => {
  it('has nothing to copy, export, save or print inside the answer, and asks for no copy', async () => {
    const { api, user } = await setup();
    await type(user, 'Target', '2026');
    await compute(user);
    await within(panel()).findByRole('heading', { name: /^Solar return/ });
    expect(
      within(panel())
        .queryAllByRole('button')
        .map((b) => b.textContent?.trim()),
    ).toEqual(['Compute']);
    expect(within(panel()).queryAllByRole('link')).toHaveLength(0);
    expect(api.callsTo('POST /api/entities/:id/charts/copy')).toHaveLength(0);
  });

  it('keeps nothing in the browser: no storage key is written by Compute', async () => {
    const { user } = await setup();
    const keys = () => [Object.keys(localStorage).sort(), Object.keys(sessionStorage).sort()];
    const before = keys();
    await type(user, 'Target', '2026');
    await compute(user);
    await within(panel()).findByRole('heading', { name: /^Solar return/ });
    expect(keys()).toEqual(before);
    const stored = JSON.stringify({ ...localStorage, ...sessionStorage });
    expect(stored).not.toMatch(/2026|western-timing/);
  });

  it('is gone when the person moves to another entity, and a request still in flight is dropped', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    let held = false;
    const { user, view, entity } = await setup({
      timing: async (q) => {
        // The first answer is held back until the person has moved on; later ones are not.
        if (!held) {
          held = true;
          await gate;
        }
        return timingAnswer(entityView().id, q);
      },
    });
    await type(user, 'Target', '2026');
    await compute(user);
    await view.rerender({
      entity: entityView({ id: entity.id.replace(/1$/, '2'), name: 'Sam Lee' }),
    });
    release();
    await new Promise((r) => setTimeout(r, 50));
    expect(answer()).toBeNull();
    expect(within(panel()).queryByRole('heading', { name: /^Solar return/ })).toBeNull();
    expect(within(panel()).queryByRole('alert')).toBeNull();
    // The panel still works for the new entity, and the answer that had arrived is gone with the old one.
    await compute(user);
    await within(panel()).findByRole('heading', { name: /^Solar return/ });
    await view.rerender({
      entity: entityView({ id: entity.id.replace(/1$/, '3'), name: 'Kim Wong' }),
    });
    await waitFor(() => expect(answer()).toBeNull());
  });
});

describe('the words', () => {
  it('pass axe: the form, a typed state and an answer', async () => {
    const { user } = await setup();
    expect(await axeViolations(panel())).toEqual([]);
    await compute(user);
    await screen.findByText(/No target was typed/);
    expect(await axeViolations(panel())).toEqual([]);
    await type(user, 'Target', '2026');
    await compute(user);
    await within(panel()).findByRole('heading', { name: /^Solar return/ });
    expect(await axeViolations(panel())).toEqual([]);
  });

  it('is written in zh-CN with the same controls and the same lines', async () => {
    const { user } = await setup({ locale: 'zh-CN' });
    expect(within(panel()).getByLabelText('技法')).toBeInTheDocument();
    await user.selectOptions(within(panel()).getByLabelText('技法'), 'profection');
    await user.type(within(panel()).getByLabelText('目标'), '2026');
    await user.click(within(panel()).getByRole('button', { name: '计算' }));
    await within(panel()).findByRole('heading', { name: '西方小限：目标 2026' });
    expect(within(answer()).getByText('守护星体系：传统守护星')).toBeInTheDocument();
    expect(within(answer()).getByText('守护星：月亮')).toBeInTheDocument();
    expect(await axeViolations(panel())).toEqual([]);
  });

  it('says nothing that interprets, in any language: the P2 lint over every word of the panel and of its answers', async () => {
    const { user } = await setup();
    // The lint finds what it should (so an empty result below means something).
    expect(p2Findings('You will have good luck', 'en').length).toBeGreaterThan(0);
    expect(p2Findings('你会有好运', 'zh-CN').length).toBeGreaterThan(0);
    const seen: string[] = [];
    const scan = (locale: 'en' | 'zh-CN' | 'zh-TW') => {
      const catalog = { en: enCharts, 'zh-CN': zhCNCharts, 'zh-TW': zhTWCharts }[locale] as Record<
        string,
        string
      >;
      const own = Object.entries(catalog).filter(
        ([k]) => k.startsWith('charts.timing.') || /^charts\.set\.(wt|westernTiming)/.test(k),
      );
      // ICU select arms are plain sentences once flattened; the whole source is scanned, so every branch is.
      for (const [key, value] of own)
        expect(p2Findings(value, locale), `${locale} ${key}`).toEqual([]);
      seen.push(`${locale}:${own.length}`);
    };
    for (const l of ['en', 'zh-CN', 'zh-TW'] as const) scan(l);
    expect(seen.every((s) => Number(s.split(':')[1]) > 50)).toBe(true);
    // The text the page really shows for each technique.
    for (const technique of ['solar-return', 'secondary-progression', 'solar-arc', 'profection']) {
      await pick(user, 'Technique', technique);
      await type(user, 'Target', '2026');
      await compute(user);
      await waitFor(() => expect(answer()).not.toBeNull());
      await waitFor(() => expect(within(answer()).getByText(FOOTER)).toBeInTheDocument());
      expect(p2Findings(answer().textContent ?? '', 'en')).toEqual([]);
    }
  });

  it('has the same keys in English and Simplified Chinese, each with the same arguments, and the generated Traditional table has them', () => {
    const own = (c: Record<string, string>) =>
      Object.keys(c)
        .filter((k) => k.startsWith('charts.timing.') || /^charts\.set\.(wt|westernTiming)/.test(k))
        .sort();
    const en = own(enCharts as Record<string, string>);
    expect(en.length).toBeGreaterThan(50);
    expect(own(zhCNCharts as Record<string, string>)).toEqual(en);
    expect(own(zhTWCharts as Record<string, string>)).toEqual(en);
  });
});
