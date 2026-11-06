// The western tab (M6.1 / W7): houses, angles and planets-in-houses tables equal the payload, the wheel is always drawn
// as an interactive second view of the same numbers (ADR-0069; with one remembered switch: names and written details, or
// symbols only), the "Options used" line names the choices in the
// settings' words, and every typed state is explained in plain words with the exact fix. en, zh-CN, zh-TW, axe.
import type { HousesState, WesternPayload } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { ASOF, CUSPS, westernWithHouses } from './test-fixtures.js';
import WesternChart from './WesternChart.svelte';

type Ok = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;
let payload: WesternPayload;
beforeAll(async () => {
  payload = await westernWithHouses();
});
beforeEach(async () => {
  localStorage.clear();
  await setUiLocale('en');
});
afterEach(() => setUiLocale('en'));

const clone = (p: WesternPayload): WesternPayload => JSON.parse(JSON.stringify(p));
const natalOf = (p: WesternPayload) => p.natal as Ok;
const show = (p: WesternPayload = payload, extra: { houseState?: HousesState } = {}) =>
  render(WesternChart, { payload: p, asOf: ASOF, birthHref: '/entities/e1/edit#birth', ...extra });
const cells = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((r) =>
      within(r)
        .queryAllByRole('cell')
        .map((c) => c.textContent ?? ''),
    );

describe('houses, angles and planets in houses', () => {
  it('the payload used has houses, Ceres left out for data files, and bodies in houses', () => {
    const n = natalOf(payload);
    expect(n.houses.status).toBe('ok');
    expect(n.unavailable).toEqual([{ id: 'ceres', reason: 'needs_data_files' }]);
    expect(n.bodies.every((b) => typeof b.house === 'number')).toBe(true);
    expect(n.angles.map((a) => a.body)).toEqual(
      expect.arrayContaining(['asc', 'mc', 'dsc', 'ic', 'vertex']),
    );
  });

  it('shows the twelve cusps as a table that equals the data', () => {
    show();
    const table = screen.getByRole('table', { name: 'Houses (Placidus)' });
    const cusps = (natalOf(payload).houses as Extract<Ok['houses'], { status: 'ok' }>).cusps;
    expect(cusps.map((c) => c.longitude)).toEqual(CUSPS);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(12);
    rows.forEach((row, i) => {
      const c = cusps[i];
      expect(within(row).getByRole('rowheader')).toHaveTextContent(String(i + 1));
      const [sign, degree] = within(row).getAllByRole('cell');
      expect(sign).toHaveTextContent(c?.sign.replace(/^./, (m) => m.toUpperCase()) ?? '');
      expect(degree).toHaveTextContent(`${c?.degree.toFixed(2)}°`);
    });
  });

  it('shows the angles, and each planet with its house', () => {
    show();
    const angles = screen.getByRole('table', { name: 'Angles' });
    expect(within(angles).getByRole('rowheader', { name: 'Ascendant' })).toBeInTheDocument();
    expect(within(angles).getByRole('rowheader', { name: 'Midheaven' })).toBeInTheDocument();
    expect(within(angles).getByRole('rowheader', { name: 'Vertex' })).toBeInTheDocument();
    const natal = screen.getByRole('table', { name: 'Natal planets' });
    expect(within(natal).getByRole('columnheader', { name: 'House' })).toBeInTheDocument();
    const rows = cells(natal);
    expect(rows).toHaveLength(natalOf(payload).bodies.length);
    expect(rows.map((r) => r[2])).toEqual(natalOf(payload).bodies.map((b) => String(b.house)));
    // Names come from the pack's labels: the nodes and Chiron are not in the catalog.
    expect(within(natal).getByRole('rowheader', { name: 'North Node' })).toBeInTheDocument();
    expect(within(natal).getByRole('rowheader', { name: 'Chiron' })).toBeInTheDocument();
  });

  it('names the natal house of a transiting planet', () => {
    show();
    const t = screen.getByRole('table', { name: `Planets on ${ASOF}` });
    expect(within(t).getByRole('columnheader', { name: 'Natal house' })).toBeInTheDocument();
    expect(cells(t)).toHaveLength(payload.transit.length);
  });

  it('says what was left out and why', () => {
    show();
    expect(screen.getByRole('heading', { name: 'Left out of this chart' })).toBeInTheDocument();
    expect(
      screen.getByText(/Ceres: needs the optional Swiss Ephemeris data file seas_18\.se1/),
    ).toBeInTheDocument();
  });
});

describe('Options used', () => {
  it('names the choices in the words of the settings, not their keys', () => {
    show();
    const line = screen.getByText(/^Options used:/).textContent ?? '';
    expect(line).toContain('House system: Placidus');
    expect(line).toContain('Zodiac: Tropical (回归黄道)');
    expect(line).toContain('Lunar nodes: True node');
    expect(line).toContain('Black Moon Lilith: Not shown');
    expect(line).toContain('Orb preset: Modern');
    expect(line).toContain('Minor aspects: off');
    expect(line).toContain('Data pack: built in');
    expect(line).not.toMatch(/house_system|whole-sign|orb_preset/);
    expect(screen.getByText(/^Orbs used:/)).toHaveTextContent('Conjunction 8°');
  });

  it('names a sidereal zodiac with its ayanamsa and the house system asked for', async () => {
    const p = await westernWithHouses({
      zodiac: 'sidereal',
      ayanamsa: 'fagan-bradley',
      house_system: 'whole-sign',
    });
    show(p);
    const line = screen.getByText(/^Options used:/).textContent ?? '';
    expect(line).toContain('Sidereal (恒星黄道), Fagan-Bradley');
    expect(line).toMatch(/subtracted at birth/);
    expect(line).toContain('House system: Whole Sign');
  });

  it('says when the polar fallback made the houses a different system', () => {
    const p = clone(payload);
    const h = natalOf(p).houses as Extract<Ok['houses'], { status: 'ok' }>;
    h.used = 'porphyry';
    h.fallback = 'polar_latitude';
    show(p);
    expect(
      screen.getByText(/inside the polar circle, where Placidus houses cannot be calculated/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/House system: Placidus \(calculated as Porphyry\)/),
    ).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Houses (Porphyry)' })).toBeInTheDocument();
  });
});

describe('the chart wheel', () => {
  it('is a named picture with a visible caption and a way to the tables; the tables stay the source', () => {
    const { container } = show();
    const svg = container.querySelector('svg.scene');
    expect(svg).not.toHaveAttribute('aria-hidden');
    expect(container.querySelector('figcaption')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Skip to the table' })).toHaveAttribute(
      'href',
      expect.stringMatching(/-tables$/),
    );
    // Everything the picture shows is in a table: one row per house and per body.
    expect(svg?.querySelectorAll('text[data-key$=".number"]')).toHaveLength(12);
    expect(screen.getByRole('table', { name: 'Natal planets' })).toBeInTheDocument();
  });

  const labelsOf = (c: HTMLElement) =>
    [...c.querySelectorAll('svg text[data-key^="western.body."]')].map((n) => n.textContent ?? '');

  it('has one switch above the wheel: names and written details, or symbols only; the choice is remembered', async () => {
    const user = userEvent.setup();
    const { container, unmount } = show();
    const toggle = screen.getByRole('switch', { name: 'Show written details' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    const figure = container.querySelector('figure') as HTMLElement;
    expect(toggle.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(labelsOf(container)).toContain('Sun');
    const details = container.querySelector('.details');
    expect(details).not.toHaveClass('visually-hidden');

    toggle.focus();
    await user.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    // The wheel stays, with symbols only.
    expect(container.querySelector('svg.scene')).not.toBeNull();
    expect(container.querySelector('svg path[data-key="western.body.sun.glyph"]')).not.toBeNull();
    expect(labelsOf(container)).not.toContain('Sun');
    expect(container.querySelector('svg text[data-key^="western.sign."]')).toBeNull();
    // The written details are not deleted: they are out of sight, still there for a screen reader.
    expect(details).toHaveClass('visually-hidden');
    expect(screen.getByRole('table', { name: 'Houses (Placidus)' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Natal planets' })).toBeInTheDocument();
    expect(screen.getByText(/^Options used:/)).toBeInTheDocument();
    expect(localStorage.getItem('seshatlas.charts.western.details')).toBe('0');

    unmount();
    const again = show();
    expect(screen.getByRole('switch', { name: 'Show written details' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(labelsOf(again.container)).not.toContain('Sun');
    expect(again.container.querySelector('.details')).toHaveClass('visually-hidden');
  });

  it('ignores the old wheel key and starts with the details on', () => {
    localStorage.setItem('seshatlas.charts.western.wheel', '0');
    show();
    expect(screen.getByRole('switch', { name: 'Show written details' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('keeps the warnings and notes visible when the details are off', () => {
    localStorage.setItem('seshatlas.charts.western.details', '0');
    const p = clone(payload);
    p.ephemeris.degraded = { reason: 'swisseph_load_failed' };
    const { container } = show(p);
    const note = screen.getByText(/Swiss Ephemeris is not in use on this server/);
    expect(note.closest('.visually-hidden')).toBeNull();
    expect(container.querySelector('.details')).toHaveClass('visually-hidden');
  });
});

describe('typed states', () => {
  const noHouses = (reason: string): WesternPayload => {
    const p = clone(payload);
    const n = natalOf(p);
    n.houses = { status: 'unavailable', reason } as Ok['houses'];
    n.angles = [];
    for (const b of n.bodies) delete b.house;
    return p;
  };

  it.each([
    ['latitude_missing', /need the latitude of the birth place/],
    ['longitude_missing', /need the longitude of the birth place/],
  ] as const)('explains %s and links to the birth place', (reason, text) => {
    const p = noHouses('location_required');
    const { container } = show(p, { houseState: { status: 'unavailable', reason } });
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit the birth place' })).toHaveAttribute(
      'href',
      '/entities/e1/edit#birth',
    );
    expect(screen.queryByRole('table', { name: /^Houses/ })).toBeNull();
    // The wheel is still drawn, from the planets only: no house spokes or numbers, and the page says why.
    expect(screen.getByRole('switch', { name: 'Show written details' })).toBeInTheDocument();
    const svg = container.querySelector('svg.scene');
    expect(svg).not.toHaveAttribute('aria-hidden');
    expect(
      svg?.querySelectorAll('.r-house, .r-angle, .r-number[data-key$=".number"]'),
    ).toHaveLength(0);
    expect(container.querySelector('figcaption')).toHaveTextContent(
      'Chart wheel with the planets only: the houses and angles need the birth place.',
    );
    // The planets are still there, without a house column.
    const natal = screen.getByRole('table', { name: 'Natal planets' });
    expect(within(natal).queryByRole('columnheader', { name: 'House' })).toBeNull();
  });

  it('falls back to the payload’s own reason when the server sent none', () => {
    show(noHouses('location_required'));
    expect(screen.getByText(/need the birth place with its coordinates/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit the birth place' })).toBeInTheDocument();
  });

  it.each([
    ['ephemeris_not_loaded', /Houses need the Swiss Ephemeris, which is not running/],
    ['unsupported', /cannot calculate houses/],
    ['out_of_range', /outside the range the ephemeris covers/],
  ])('explains %s without a link to a field', (reason, text) => {
    show(noHouses(reason));
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit the birth place' })).toBeNull();
  });

  it('says the Swiss Ephemeris is not in use when the payload was made without it', () => {
    const p = clone(payload);
    p.ephemeris.degraded = { reason: 'swisseph_load_failed' };
    show(p);
    expect(screen.getByText(/Swiss Ephemeris is not in use on this server/)).toBeInTheDocument();
  });

  it('shows a chart made without a birth time as before', () => {
    const p = clone(payload);
    p.natal = { status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' };
    const { container } = show(p);
    expect(screen.getByText('The natal chart needs a known birth time.')).toBeInTheDocument();
    // No natal chart: no wheel and no switch, and the transit tables are not hidden.
    expect(container.querySelector('svg.scene')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(container.querySelector('.details')).not.toHaveClass('visually-hidden');
  });
});

describe('interface languages', () => {
  it.each([
    ['zh-CN', /宫位/, '普拉西德制'],
    ['zh-TW', /宮位/, '普拉西德制'],
  ] as const)('%s: tables, wheel and options in Chinese', async (locale, heading, house) => {
    await setUiLocale(locale);
    show();
    expect(screen.getByRole('table', { name: heading })).toBeInTheDocument();
    expect(screen.getByText(/^(所用选项|所用選項)/).textContent).toContain(house);
    // The names are the pack's: Chinese in the wheel's tables too.
    const natal = screen.getByRole('table', { name: /^(本命行星|本命行星)$/ });
    expect(within(natal).getByRole('rowheader', { name: /^太[阳陽]$/ })).toBeInTheDocument();
  });

  it.each(['en', 'zh-CN', 'zh-TW'] as const)(
    'has no axe violations in %s (details on and off)',
    async (locale) => {
      await setUiLocale(locale);
      const user = userEvent.setup();
      show();
      expect(await axeViolations()).toEqual([]);
      await user.click(screen.getAllByRole('switch')[0] as HTMLElement);
      expect(await axeViolations()).toEqual([]);
    },
  );

  it.each(['en', 'zh-CN'] as const)(
    'has no axe violations for a chart without houses in %s',
    async (locale) => {
      await setUiLocale(locale);
      const p = clone(payload);
      natalOf(p).houses = { status: 'unavailable', reason: 'location_required' };
      show(p, { houseState: { status: 'unavailable', reason: 'latitude_missing' } });
      expect(await axeViolations()).toEqual([]);
    },
  );
});
