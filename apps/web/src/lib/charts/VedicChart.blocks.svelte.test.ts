// The three Vedic blocks of the tab (MM.5b divisional charts and MM.5d Ashtakavarga and rule-held lines, SPEC 12.13): each section is there
// only while the payload holds its key, after the panchang; every value stands in a cell of its own; a line states a placement that holds
// with its pack and its source and never names a pattern of the tradition; a rule that does not hold has no line and no count; each reason
// a block is not shown is one plain sentence. Every value below is `computed, not a published value`: a hand-made payload of the shape
// core's provider writes (the payload of the three blocks is core's tests'). The tab with no block key is unchanged: `VedicChart.svelte.test.ts`.
import type { VedicPayload } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { vedicPayloadFixture } from './test-fixtures.js';
import VedicChart from './VedicChart.svelte';

beforeEach(async () => {
  localStorage.clear();
  await setUiLocale('en');
});
afterEach(() => setUiLocale('en'));

type Block<K extends 'vargas' | 'ashtakavarga' | 'rule_held'> = NonNullable<VedicPayload[K]>;
const NINE = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'rahu',
  'ketu',
] as const;
const sign = (i: number) =>
  [
    'mesha',
    'vrishabha',
    'mithuna',
    'karka',
    'simha',
    'kanya',
    'tula',
    'vrischika',
    'dhanu',
    'makara',
    'kumbha',
    'meena',
  ][i % 12] as string;

const VARGAS: Block<'vargas'> = {
  status: 'ok',
  set: 'dashavarga',
  rules: 'bphs',
  lagna: { status: 'ok' },
  rows: [1, 9].map((varga, r) => ({
    varga,
    lagna: sign(r + 3),
    grahas: Object.fromEntries(NINE.map((g, i) => [g, sign(i + r)])) as never,
  })),
};
const POINTS = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'] as const;
const ASHTAKAVARGA: Block<'ashtakavarga'> = {
  status: 'ok',
  table: 'pvr-form',
  hash: 'abcd',
  contributors: ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'lagna'],
  bav: POINTS.map((target, t) => ({
    target,
    points: Array.from({ length: 12 }, (_, i) => (i + t) % 9),
  })),
  lagna: { points: Array.from({ length: 12 }, (_, i) => (i * 3) % 9) },
  sav: Array.from({ length: 12 }, (_, i) => 20 + i),
};
const RULE_HELD: Block<'rule_held'> = {
  status: 'ok',
  set: 'with-2',
  hash: 'ef01',
  searched: ['mars-with-2', 'seven-in-arc', 'saturn-moon-3'],
  held: [
    { rule: 'mars-with-2', kind: 'house-from', subject: 'mars', reference: 'lagna', house: 7 },
    { rule: 'mars-with-2', kind: 'house-from', subject: 'mars', reference: 'moon', house: 2 },
    { rule: 'seven-in-arc', kind: 'all-in-arc', arc: 'rahu' },
    {
      rule: 'saturn-moon-3',
      kind: 'house-from',
      subject: 'saturn',
      reference: 'moon',
      house: 1,
      as_of: '2026-11-05T04:00:00Z',
    },
  ],
  not_searched: [],
};

const payload = (blocks: Partial<VedicPayload> = {}, labels: Record<string, unknown> = {}) => {
  const p = vedicPayloadFixture();
  return {
    ...p,
    ...blocks,
    labels: {
      ...p.labels,
      vargas: { '1': 'Rashi', '9': 'Navamsa' },
      rule_held: {
        'mars-with-2': 'PyJHora, vedic-astrology-toolkit; read 2026-11-26',
        'seven-in-arc': 'PyJHora; read 2026-11-26',
        'saturn-moon-3': 'dashaflow, vedic-astrology-toolkit; read 2026-11-26',
      },
      ...labels,
    },
  } as VedicPayload;
};
const show = (p: VedicPayload, birthHref: string | undefined = '/e/edit#birth') =>
  render(VedicChart, { payload: p, birthHref });
const section = (name: string) =>
  document.querySelector<HTMLElement>(`[data-section="${name}"]`) as HTMLElement;
const rows = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((r) =>
      [...within(r).queryAllByRole('rowheader'), ...within(r).queryAllByRole('cell')].map(
        (c) => c.textContent?.trim() ?? '',
      ),
    );

describe('the Vedic tab with no block key (computed, not a published value)', () => {
  it('shows none of the three sections', () => {
    show(payload());
    for (const s of ['vargas', 'ashtakavarga', 'rule-held']) expect(section(s)).toBeNull();
  });
});

describe('the divisional charts (computed, not a published value)', () => {
  it('is one table after the panchang: a row for each division, the Ascendant and the nine grahas, each sign name in its own cell', () => {
    show(payload({ vargas: VARGAS }));
    const s = within(section('vargas'));
    expect(s.getByRole('heading', { name: 'Divisional charts (Vargas)' })).toBeInTheDocument();
    expect(s.getByText('Set: Dashavarga; rules: bphs')).toBeInTheDocument();
    const table = s.getByRole('table', {
      name: 'The rashi that each graha and the Ascendant fall in, for each division',
    });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual([
      'Varga',
      'Division',
      'Ascendant',
      'Sun',
      'Moon',
      'Mars',
      'Mercury',
      'Jupiter',
      'Venus',
      'Saturn',
      'Rahu',
      'Ketu',
    ]);
    expect(rows(table)).toEqual([
      [
        'D1',
        'Rashi',
        'Karka',
        'Mesha',
        'Vrishabha',
        'Mithuna',
        'Karka',
        'Simha',
        'Kanya',
        'Tula',
        'Vrischika',
        'Dhanu',
      ],
      [
        'D9',
        'Navamsa',
        'Simha',
        'Vrishabha',
        'Mithuna',
        'Karka',
        'Simha',
        'Kanya',
        'Tula',
        'Vrischika',
        'Dhanu',
        'Makara',
      ],
    ]);
    const all = [...document.querySelectorAll('[data-section]')].map((d) =>
      d.getAttribute('data-section'),
    );
    expect(all.indexOf('vargas')).toBeGreaterThan(all.indexOf('day'));
  });

  it('names a division that the labels do not hold by its number only, and carries no strength, flag or part number', () => {
    show(payload({ vargas: VARGAS }, { vargas: {} }));
    const table = within(section('vargas')).getByRole('table');
    expect(rows(table).map((r) => r.slice(0, 2))).toEqual([
      ['D1', 'D1'],
      ['D9', 'D9'],
    ]);
    expect(section('vargas').textContent).not.toMatch(/vargottama|strength|weight|part \d/i);
  });

  it('says the Ascendant column is not shown, with the one fix link, when there is no place (and a dash in its cells)', () => {
    const rowsNoLagna =
      VARGAS.status === 'ok' ? VARGAS.rows.map((r) => ({ ...r, lagna: null })) : [];
    show(
      payload({
        lagna: { status: 'unavailable', reason: 'location_required' },
        vargas: {
          ...VARGAS,
          lagna: { status: 'unavailable', reason: 'location_required' },
          rows: rowsNoLagna,
        } as Block<'vargas'>,
      }),
    );
    const s = within(section('vargas'));
    expect(
      s.getByText(/^Ascendant: Not shown: this part needs the birth place/),
    ).toBeInTheDocument();
    expect(rows(s.getByRole('table')).map((r) => r[2])).toEqual(['-', '-']);
    // The Ascendant section already offers the link: it is not offered twice.
    expect(screen.getAllByRole('link', { name: /Add a birth place/ })).toHaveLength(1);
    expect(s.queryByRole('link')).toBeNull();
  });

  it('says the place is not part of the export, and what to do when the pack has no table', () => {
    const { unmount } = show(payload({ vargas: { status: 'unavailable', reason: 'not_in_pack' } }));
    expect(
      within(section('vargas')).getByText(
        'The active pack has no divisional-chart table: choose a pack that has one, or switch the block off.',
      ),
    ).toBeInTheDocument();
    unmount();
    show(
      payload({
        vargas: {
          ...VARGAS,
          lagna: { status: 'unavailable', reason: 'place_withheld' },
        } as Block<'vargas'>,
      }),
    );
    expect(
      within(section('vargas')).getByText(
        'Ascendant: Not shown: the birth place is not part of this export.',
      ),
    ).toBeInTheDocument();
  });
});

describe('the Ashtakavarga (computed, not a published value)', () => {
  it('is a table of numbers, a row for each rashi: the seven grahas, the Ascendant and the seven added, each in its own cell', () => {
    show(payload({ ashtakavarga: ASHTAKAVARGA }));
    const s = within(section('ashtakavarga'));
    expect(s.getByRole('heading', { name: 'Ashtakavarga' })).toBeInTheDocument();
    expect(s.getByText('Pack: vedic-default@1.0.0; table: pvr-form')).toBeInTheDocument();
    const table = s.getByRole('table', {
      name: 'Points in each rashi, for each graha and the Ascendant',
    });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual([
      'Rashi',
      'Sun',
      'Moon',
      'Mars',
      'Mercury',
      'Jupiter',
      'Venus',
      'Saturn',
      'Ascendant',
      'Seven added',
    ]);
    const body = rows(table);
    expect(body).toHaveLength(12);
    expect(body[0]).toEqual(['Mesha', '0', '1', '2', '3', '4', '5', '6', '0', '20']);
    expect(body[11]).toEqual(['Meena', '2', '3', '4', '5', '6', '7', '8', '6', '31']);
    // Every number stands alone: no cell holds two.
    for (const r of body) for (const c of r.slice(1)) expect(c).toMatch(/^\d+$/);
  });

  it('shows one plain sentence for a pack with no table, and for a missing place with the one fix link', () => {
    const { unmount } = show(
      payload({ ashtakavarga: { status: 'unavailable', reason: 'not_in_pack' } }),
    );
    expect(
      within(section('ashtakavarga')).getByText('This pack has no Ashtakavarga table.'),
    ).toBeInTheDocument();
    unmount();
    show(
      payload({
        lagna: { status: 'unavailable', reason: 'location_required' },
        ashtakavarga: { status: 'unavailable', reason: 'location_required' },
      }),
    );
    expect(
      within(section('ashtakavarga')).getByText(/Not shown: this part needs the birth place/),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Add a birth place/ })).toHaveLength(1);
  });

  it('offers the fix link itself when the Ascendant did not (a payload where only the block is missing the place)', () => {
    show(payload({ ashtakavarga: { status: 'unavailable', reason: 'location_required' } }));
    expect(
      within(section('ashtakavarga')).getByRole('link', { name: /Add a birth place/ }),
    ).toHaveAttribute('href', '/e/edit#birth');
  });
});

describe('the rule-held lines (computed, not a published value)', () => {
  it('is a plain sentence for each placement that holds, counted by signs, with the pack, the rule and its source', () => {
    show(payload({ rule_held: RULE_HELD }));
    const s = within(section('rule-held'));
    expect(s.getByRole('heading', { name: 'Rule held' })).toBeInTheDocument();
    expect(s.getByText('Pack: vedic-default@1.0.0; set: with-2')).toBeInTheDocument();
    expect(s.getByText('Searched: mars-with-2, seven-in-arc, saturn-moon-3')).toBeInTheDocument();
    expect(s.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Mars is in house 7 from the Ascendant, counted by signs (pack vedic-default@1.0.0, rule mars-with-2, source: PyJHora, vedic-astrology-toolkit; read 2026-11-26)',
      'Mars is in house 2 from the Moon, counted by signs (pack vedic-default@1.0.0, rule mars-with-2, source: PyJHora, vedic-astrology-toolkit; read 2026-11-26)',
      'All the grahas of the rule lie in the seven signs counted from the sign of Rahu, by whole signs (pack vedic-default@1.0.0, rule seven-in-arc, source: PyJHora; read 2026-11-26)',
      'Saturn, at 2026-11-05T04:00:00Z, is in house 1 from the Moon, counted by signs (pack vedic-default@1.0.0, rule saturn-moon-3, source: dashaflow, vedic-astrology-toolkit; read 2026-11-26)',
    ]);
  });

  it('has no line and no count when nothing holds: only the ids searched', () => {
    show(payload({ rule_held: { ...RULE_HELD, held: [] } as Block<'rule_held'> }));
    const s = within(section('rule-held'));
    expect(s.queryAllByRole('listitem')).toHaveLength(0);
    expect(s.getByText(/^Searched: /)).toBeInTheDocument();
    expect(section('rule-held').textContent).not.toMatch(
      /\bnone\b|\bno rule\b|not held|nothing|\bcount/i,
    );
  });

  it('says which reference was not searched and why: no place, place withheld, a position that could not be computed', () => {
    show(
      payload({
        rule_held: {
          ...RULE_HELD,
          held: [],
          not_searched: [
            { rule: 'mars-with-2', reference: 'lagna', reason: 'place_withheld' },
            { rule: 'saturn-moon-3', reference: 'moon', reason: 'ephemeris_not_loaded' },
          ],
        } as Block<'rule_held'>,
      }),
    );
    const s = within(section('rule-held'));
    expect(
      s.getByText(
        'Not searched: rule mars-with-2, the Ascendant. Not shown: the birth place is not part of this export.',
      ),
    ).toBeInTheDocument();
    expect(
      s.getByText(
        'Not searched: rule saturn-moon-3, the Moon. Not shown: the position at the as-of instant could not be computed.',
      ),
    ).toBeInTheDocument();
  });

  it('says what to do when the pack has no rule table', () => {
    show(payload({ rule_held: { status: 'unavailable', reason: 'not_in_pack' } }));
    expect(
      within(section('rule-held')).getByText('This pack has no rule table.'),
    ).toBeInTheDocument();
  });

  it('names no pattern of the tradition, whatever the rule ids: the words come from the catalog, never from the code', () => {
    show(payload({ vargas: VARGAS, ashtakavarga: ASHTAKAVARGA, rule_held: RULE_HELD }));
    expect(document.body.textContent).not.toMatch(
      /manglik|\bmangal\b|\bkuja\b|kala\s*sarp|kaal\s*sarp|sade\s*sati|sadhe\s*sati|dosha/i,
    );
  });
});

describe('the three blocks together (computed, not a published value)', () => {
  it('have no violation an automated check finds, and are written in zh-CN', async () => {
    const { unmount } = show(
      payload({ vargas: VARGAS, ashtakavarga: ASHTAKAVARGA, rule_held: RULE_HELD }),
    );
    expect(await axeViolations()).toEqual([]);
    unmount();
    await setUiLocale('zh-CN');
    show(payload({ vargas: VARGAS, ashtakavarga: ASHTAKAVARGA, rule_held: RULE_HELD }));
    expect(
      within(section('vargas')).getByRole('heading', { name: '分盘（Vargas）' }),
    ).toBeInTheDocument();
    expect(within(section('ashtakavarga')).getAllByRole('columnheader').at(-1)).toHaveTextContent(
      '七曜相加',
    );
    expect(within(section('rule-held')).getAllByRole('listitem')[0]).toHaveTextContent(
      '火星位于自上升点起的第 7 宫，按星座计（资料包 vedic-default@1.0.0，规则 mars-with-2，来源：PyJHora, vedic-astrology-toolkit; read 2026-11-26）',
    );
  });
});
