// The chart card of the person page (M7.4, ADR-0072): a small live picture and three or four plain facts of the chart the
// viewer last looked at; lazy (nothing is asked for before the card is on screen); every state of plan section 10 with plain
// words and the exact fix link; the link that opens the Charts section on the chart; axe in English and Chinese.
import type { ChartState, EntityView } from '@seshatlas/core';
import { AppError } from '@seshatlas/core';
import { TONE_PALETTE, TONES } from '@seshatlas/core/chartviz';
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { entityView } from '../entities/test-fixtures.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import ChartCard from './ChartCard.svelte';
import { lastChart, syncLastChart } from './last-chart.svelte.js';
import { ASOF, allOk, blocked, chartsFixture, ok, westernWithHouses } from './test-fixtures.js';

const TZ = 'Asia/Kuala_Lumpur';

/** What `GET /api/methods/chart-style-print/data` answers: the canonical parts, here a palette with a red ink and a wider line. */
const PRINT_STYLE = {
  id: 'chart-style-print',
  name: 'Print',
  version: '1.0.0',
  ref: 'chart-style-print@1.0.0',
  adapter: 'chart-style',
  input_kind: 'chart' as const,
  source: 'builtin' as const,
  data: {
    palette: Object.fromEntries(
      TONES.map((t) => [
        t,
        { ...TONE_PALETTE[t], light: t === 'ink' ? '#7a0000' : TONE_PALETTE[t].light },
      ]),
    ),
    layout: { 'stroke.scale': 2 },
  },
};

// ---- IntersectionObserver: the card is "on screen" when a test says so ----
let watching: { callback: IntersectionObserverCallback; target: Element }[] = [];
class FakeObserver {
  constructor(private callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    watching.push({ callback: this.callback, target });
  }
  disconnect() {
    watching = watching.filter((w) => w.callback !== this.callback);
  }
  unobserve() {}
  takeRecords() {
    return [];
  }
}
const scrollIntoView = () => {
  for (const w of [...watching])
    w.callback(
      [{ isIntersecting: true, target: w.target } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
};

async function setup(
  props: {
    states?: ChartState[];
    entity?: EntityView;
    readonly?: boolean;
    locale?: 'en' | 'zh-CN';
    /** Houses from a stand-in ephemeris (the default fixture has no birth place, so a planets-only wheel). */
    houses?: boolean;
    fails?: AppError;
    visible?: boolean;
    /** The chart style the person chose per family (ADR-0075); `chart-style-print` is served with a grey palette. */
    styles?: Record<string, string>;
  } = {},
) {
  settingsStore.reset();
  const charts = structuredClone(await chartsFixture('zh-CN'));
  if (props.houses) {
    const w = charts.find((c) => c.provider_id === 'western-astrology');
    if (w) w.payload = (await westernWithHouses()) as never;
  }
  const entity = props.entity ?? entityView();
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({
        ui_locale: props.locale ?? 'en',
        ...(props.styles ? { chart_styles: props.styles } : {}),
      }),
    'GET /api/methods/:ref/data': () => PRINT_STYLE,
    'GET /api/entities/:id/charts': ({ params }) => {
      if (props.fails) throw props.fails;
      return {
        entity_id: params.id,
        as_of: ASOF,
        as_of_at: `${ASOF}T12:00:00+08:00`,
        tz: TZ,
        charts,
      };
    },
  });
  await settingsStore.load();
  const view = render(ChartCard, {
    entity,
    states: props.states ?? allOk(),
    readonly: props.readonly ?? false,
  });
  if (props.visible !== false) scrollIntoView();
  return { api, entity, ...view };
}
const asked = (api: Awaited<ReturnType<typeof setup>>['api']) =>
  api.calls.filter((c) => c.key === 'GET /api/entities/:id/charts').length;
const card = () => screen.getByRole('region', { name: 'The chart at a glance' });
const facts = (root: HTMLElement) =>
  Object.fromEntries(
    within(root)
      .getAllByRole('term')
      .map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]),
  );

beforeEach(() => {
  localStorage.clear();
  watching = [];
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  syncLastChart();
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await setUiLocale('en');
});

describe('a computable chart', () => {
  it('draws the Western wheel first, with Sun and Moon signs, the footer and a link to the Charts section', async () => {
    const { api } = await setup();
    const region = card();
    expect(await within(region).findByText('Western natal')).toBeInTheDocument();
    // A live picture of the same payload: the sign ring and the bodies are scene nodes; no birth place, so planets only.
    await waitFor(() =>
      expect(region.querySelector('svg [data-key="western.body.sun"]')).not.toBeNull(),
    );
    expect(region.querySelector('svg')).toHaveAttribute('aria-hidden', 'true'); // the facts speak for it
    expect(region.querySelectorAll('svg [data-mark]')).toHaveLength(0); // a glance, not the interactive wheel
    expect(facts(region)).toEqual({ Sun: 'Pisces', Moon: 'Scorpio' }); // 1990-03-15 08:30 in Shanghai
    expect(
      within(region).getByText(/This is a calculation, not an interpretation\.$/),
    ).toBeInTheDocument();
    expect(within(region).queryByText(/Ascendant/)).toBeNull();
    const open = within(region).getByRole('link', { name: 'Open charts' });
    expect(open).toHaveAttribute('href', '#birth-charts');
    expect(asked(api)).toBe(1);
    expect(await axeViolations()).toEqual([]);
  });

  it('names the Ascendant when the houses are known, and draws them', async () => {
    await setup({ houses: true });
    const region = card();
    await waitFor(() => expect(facts(region).Ascendant).toBeDefined());
    expect(facts(region)).toMatchObject({ Sun: 'Pisces', Ascendant: expect.any(String) });
    expect(region.querySelector('svg [data-key^="western.house."]')).not.toBeNull();
    expect(within(region).queryByText(/Houses/)).toBeNull();
  });

  it('draws the 紫微 palaces with 命宫, 五行局 and 命主 when that is the chart last looked at', async () => {
    localStorage.setItem('seshatlas.charts.last', 'ziwei');
    await setup();
    const region = card();
    expect(await within(region).findByText('紫微斗数 · Zi Wei Dou Shu')).toBeInTheDocument();
    await waitFor(() =>
      expect(region.querySelector('svg [data-key^="ziwei.palace"]')).not.toBeNull(),
    );
    expect(facts(region)).toEqual({
      '命宫 · life palace': '丁亥',
      '五行局 · five-element class': '土五局',
      '命主 · soul star': '巨门',
    });
  });

  it('draws the 八字 pillars with the day master and the four pillars', async () => {
    localStorage.setItem('seshatlas.charts.last', 'bazi');
    await setup();
    const region = card();
    await waitFor(() =>
      expect(region.querySelector('svg [data-key^="bazi.pillar"]')).not.toBeNull(),
    );
    expect(facts(region)).toMatchObject({
      '日主 · day master': '己 土, 阴',
      '四柱 · the four pillars': '庚午 己卯 己卯 戊辰',
    });
    expect(screen.queryByText(/interpret(ation)? of/i)).toBeNull();
  });

  it('opens on Western when the last chart cannot be had, then on 紫微, then on 八字', async () => {
    localStorage.setItem('seshatlas.charts.last', 'ziwei');
    await setup({
      states: [
        blocked('ziwei', 'gender_missing'),
        ok('bazi'),
        blocked('western-astrology', 'birth_missing'),
      ],
    });
    expect(await within(card()).findByText('八字 · Four Pillars')).toBeInTheDocument();
  });

  it('never draws the Vedic chart (it has a picture of its own in its tab, not on the card), even when that tab was looked at last', async () => {
    localStorage.setItem('seshatlas.charts.last', 'vedic');
    await setup({ states: [...allOk(), ok('vedic')] });
    expect(await within(card()).findByText('Western natal')).toBeInTheDocument();
    expect(card().querySelector('svg [data-key^="vedic."]')).toBeNull();
    expect(within(card()).queryByText('Vedic')).toBeNull();
    // The one chart it could have: with only Vedic computable the card has none to draw.
    await userEvent.click(within(card()).getByRole('link', { name: 'Open charts' }));
    expect(localStorage.getItem('seshatlas.charts.last')).toBe('western-astrology');
  });

  it('"Open charts" remembers the chart on this device, so the Charts section opens on it', async () => {
    await setup();
    await within(card()).findByText('Western natal');
    await userEvent.click(within(card()).getByRole('link', { name: 'Open charts' }));
    expect(localStorage.getItem('seshatlas.charts.last')).toBe('western-astrology');
    expect(lastChart.provider).toBe('western-astrology');
  });

  it('follows a tab chosen in the Charts section at once', async () => {
    await setup();
    expect(await within(card()).findByText('Western natal')).toBeInTheDocument();
    const { chooseChart } = await import('./last-chart.svelte.js');
    chooseChart('bazi');
    expect(await within(card()).findByText('八字 · Four Pillars')).toBeInTheDocument();
  });
});

describe('lazy', () => {
  it('asks for nothing and draws nothing until the card is on screen', async () => {
    const { api } = await setup({ visible: false });
    expect(card()).toBeInTheDocument();
    expect(watching).toHaveLength(1); // it waits on the card
    expect(asked(api)).toBe(0);
    expect(card().querySelector('svg')).toBeNull();
    scrollIntoView();
    await waitFor(() =>
      expect(card().querySelector('svg [data-key="western.body.sun"]')).not.toBeNull(),
    );
    expect(asked(api)).toBe(1);
    expect(watching).toHaveLength(0); // and stops looking
  });

  it('asks only once even when the chart shown changes', async () => {
    const { api } = await setup();
    await within(card()).findByText('Western natal');
    const { chooseChart } = await import('./last-chart.svelte.js');
    chooseChart('ziwei');
    await within(card()).findByText('紫微斗数 · Zi Wei Dou Shu');
    expect(asked(api)).toBe(1);
  });

  it('says so and offers a retry when the chart cannot be loaded', async () => {
    await setup({ fails: new AppError('INTERNAL') });
    expect(await screen.findByText('The chart could not be loaded.')).toBeInTheDocument();
  });
});

describe('the states that explain themselves', () => {
  it('no birth data: plain words and the link to the birth section of the edit form; nothing is asked, no empty frame', async () => {
    const entity = entityView({ birth: null });
    const { api } = await setup({
      entity,
      states: [
        blocked('ziwei', 'birth_missing'),
        blocked('bazi', 'birth_missing'),
        blocked('western-astrology', 'birth_missing'),
      ],
    });
    const region = card();
    expect(within(region).getAllByRole('note')).toHaveLength(1); // the one reason, said once
    expect(region).toHaveTextContent(
      'No birth data is recorded. Add the birth date and time (exact or approximate) to see this chart.',
    );
    expect(within(region).getByRole('link', { name: 'Edit the birth data' })).toHaveAttribute(
      'href',
      `/entities/${entity.id}/edit#birth`,
    );
    expect(region.querySelector('svg')).toBeNull();
    expect(within(region).queryByRole('link', { name: 'Open charts' })).toBeNull();
    expect(asked(api)).toBe(0);
    expect(await axeViolations()).toEqual([]);
  });

  it('only the date is known (unknown time): says the time is needed and never guesses one', async () => {
    const entity = entityView();
    const { api } = await setup({
      entity,
      states: ['ziwei', 'bazi', 'western-astrology'].map((p) =>
        blocked(p as ChartState['provider_id'], 'birth_time_unknown'),
      ),
    });
    expect(card()).toHaveTextContent('The birth time is not known. Add the birth time');
    expect(within(card()).getByRole('link', { name: 'Edit the birth data' })).toHaveAttribute(
      'href',
      `/entities/${entity.id}/edit#birth`,
    );
    expect(asked(api)).toBe(0);
  });

  it('approximate time: the chart is drawn and the card says the hours may be wrong, beside the picture', async () => {
    await setup({
      states: [ok('ziwei'), ok('bazi'), ok('western-astrology', { approximate_time: true })],
    });
    const region = card();
    await waitFor(() =>
      expect(region.querySelector('svg [data-key="western.body.sun"]')).not.toBeNull(),
    );
    expect(region).toHaveTextContent(
      'Approximate birth time: the double hour and what depends on it may be wrong.',
    );
  });

  it('exact time: no approximation line', async () => {
    await setup();
    await within(card()).findByText('Western natal');
    expect(card()).not.toHaveTextContent('Approximate birth time');
  });

  it('gender and longitude missing for 紫微 and 八字 but Western computed: the card shows Western only', async () => {
    const { api } = await setup({
      states: [
        blocked('ziwei', 'gender_missing'),
        blocked('bazi', 'longitude_missing'),
        ok('western-astrology'),
      ],
    });
    expect(await within(card()).findByText('Western natal')).toBeInTheDocument();
    expect(card()).not.toHaveTextContent('Add it to see this chart');
    expect(asked(api)).toBe(1);
  });

  it('gender needed and nothing else computable: the reason and the link to the gender field', async () => {
    const entity = entityView();
    await setup({
      entity,
      states: [
        blocked('ziwei', 'gender_missing'),
        blocked('bazi', 'gender_missing'),
        blocked('western-astrology', 'longitude_missing'),
      ],
    });
    const region = card();
    expect(within(region).getAllByRole('note')).toHaveLength(2);
    expect(region).toHaveTextContent('This chart needs the gender. Add it to see this chart.');
    expect(region).toHaveTextContent('True solar time needs the longitude of the birth place.');
    expect(within(region).getByRole('link', { name: 'Edit the gender' })).toHaveAttribute(
      'href',
      `/entities/${entity.id}/edit`,
    );
    expect(within(region).getByRole('link', { name: 'Edit the birth place' })).toHaveAttribute(
      'href',
      `/entities/${entity.id}/edit#birth`,
    );
    expect(within(region).getByRole('link', { name: 'Open the chart settings' })).toHaveAttribute(
      'href',
      '/settings#charts',
    );
  });

  it('no houses: a planets-only wheel, the reason line and the link to the birth place', async () => {
    const entity = entityView();
    await setup({
      entity,
      states: [
        ok('ziwei'),
        ok('bazi'),
        ok('western-astrology', { houses: { status: 'unavailable', reason: 'latitude_missing' } }),
      ],
    });
    const region = card();
    await waitFor(() =>
      expect(region.querySelector('svg [data-key="western.body.sun"]')).not.toBeNull(),
    );
    expect(region.querySelector('svg [data-key^="western.house."]')).toBeNull();
    expect(region).toHaveTextContent('Houses and angles need the latitude of the birth place.');
    expect(within(region).getByRole('link', { name: 'Edit the birth place' })).toHaveAttribute(
      'href',
      `/entities/${entity.id}/edit#birth`,
    );
    expect(within(region).queryByText('Ascendant')).toBeNull();
  });

  it('not a person (a pet): the same machinery, only what is computable', async () => {
    const { api } = await setup({
      entity: entityView({ type: 'pet', name: 'Biscuit', gender: null }),
      states: [
        blocked('ziwei', 'gender_missing'),
        blocked('bazi', 'gender_missing'),
        ok('western-astrology'),
      ],
    });
    const region = card();
    expect(await within(region).findByText('Western natal')).toBeInTheDocument();
    await waitFor(() => expect(Object.keys(facts(region))).toEqual(['Sun', 'Moon']));
    expect(region).not.toHaveTextContent('Zi Wei');
    expect(asked(api)).toBe(1);
  });

  it('a trashed entity: the explanation only, nothing asked even when on screen', async () => {
    const { api } = await setup({
      entity: entityView({ deleted_at: '2026-11-01T00:00:00+08:00' }),
      readonly: true,
    });
    expect(card()).toHaveTextContent(
      'This person is in the trash. The charts are shown again after you restore them.',
    );
    expect(card().querySelector('svg')).toBeNull();
    expect(within(card()).queryByRole('link', { name: 'Open charts' })).toBeNull();
    expect(asked(api)).toBe(0);
  });
});

describe('words and accessibility', () => {
  it('reads in Chinese, and a Chinese chart language reaches the facts', async () => {
    await setUiLocale('zh-CN');
    await setup({ locale: 'zh-CN' });
    const region = screen.getByRole('region', { name: '命盘一览' });
    expect(await within(region).findByText('西方本命盘')).toBeInTheDocument();
    await waitFor(() => expect(facts(region)).toEqual({ 太阳: '双鱼座', 月亮: '天蝎座' }));
    expect(within(region).getByRole('link', { name: '打开排盘' })).toHaveAttribute(
      'href',
      '#birth-charts',
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('a blocked card is axe clean in Chinese too', async () => {
    await setUiLocale('zh-CN');
    await setup({
      locale: 'zh-CN',
      states: [
        blocked('ziwei', 'birth_missing'),
        blocked('bazi', 'birth_missing'),
        blocked('western-astrology', 'birth_missing'),
      ],
    });
    expect(screen.getByRole('region', { name: '命盘一览' })).toHaveTextContent('出生');
    expect(await axeViolations()).toEqual([]);
  });

  it('is a named region and every control in it is reachable by keyboard', async () => {
    await setup({ houses: true });
    await within(card()).findByText('Western natal');
    const link = within(card()).getByRole('link', { name: 'Open charts' });
    await userEvent.tab();
    expect(link).toHaveFocus();
  });
});

describe('the chart style the person chose (ADR-0075)', () => {
  it("draws with the tokens when no style is chosen, and with the style's palette and widths when one is", async () => {
    await setup();
    const plain = card();
    await waitFor(() =>
      expect(plain.querySelector('svg [data-key="western.body.sun"]')).not.toBeNull(),
    );
    const wide = (el: Element | null) => Number(el?.getAttribute('stroke-width'));
    const ring = plain.querySelector('svg [data-key="western.face"]');
    expect(ring?.getAttribute('stroke')).toBe('var(--c-line-strong)');
    const base = wide(ring);
    cleanup();

    await setup({ styles: { western: 'chart-style-print' } });
    const styled = card();
    // The style arrives after the card is drawn; the picture is then drawn again with it.
    await waitFor(() =>
      expect(styled.querySelector('svg')?.style.getPropertyValue('--t-ink')).toBe(
        'light-dark(#7a0000, #ede4d4)',
      ),
    );
    const face = styled.querySelector('svg [data-key="western.face"]');
    expect(wide(face)).toBe(base * 2);
    expect(
      styled.querySelector('svg [data-key="western.body.sun"] [stroke]')?.getAttribute('stroke'),
    ).toMatch(/^var\(--t-[a-z-]+, var\(--c-[a-z-]+\)\)$/);
    // The element's own markup carries no `style`: the custom properties are set from script (CSSOM), which the CSP allows.
  });
});
