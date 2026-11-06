// Hand-computed expectations over fixtures/stats/basic.yaml (five readings; see the comments there).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { tarotBalance } from './balance.js';
import { categoryTrends } from './categories.js';
import { cardFrequency } from './frequency.js';
import { lenormandStats } from './lenormand.js';
import { orientationDistribution } from './orientation.js';
import { interpretationQuality } from './quality.js';
import { computeStats } from './report.js';
import { selectReadings } from './select.js';
import { isoWeek, timeSeries } from './timeseries.js';
import type { StatsReading } from './types.js';

const { readings } = parse(
  readFileSync(join(import.meta.dirname, '../../../../fixtures/stats/basic.yaml'), 'utf8'),
) as { readings: StatsReading[] };
const all = selectReadings(readings);
const ids = (rs: StatsReading[]) => rs.map((r) => r.id);

describe('selectReadings', () => {
  it('orders by instant and keeps position placements by default', () => {
    expect(ids(selectReadings([...readings].reverse()))).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    expect(all[0]?.placements.map((p) => p.role)).toEqual(['position', 'position', 'position']);
  });

  it('applies every filter field', () => {
    expect(ids(selectReadings(readings, { method: 'tarot' }))).toEqual(['r1', 'r2', 'r3']);
    expect(ids(selectReadings(readings, { deck: 'lenormand-classic' }))).toEqual(['r4', 'r5']);
    expect(ids(selectReadings(readings, { querent: 'self' }))).toEqual(['r1', 'r2', 'r5']);
    expect(ids(selectReadings(readings, { tags: ['career', 'q1'] }))).toEqual(['r1']);
    expect(
      ids(selectReadings(readings, { canonical: ['tarot:major:16', 'tarot:cups:03'] })),
    ).toEqual(['r1']);
    expect(ids(selectReadings(readings, { canonical: ['tarot:major:17'] }))).toEqual([]);
    const jumpers = selectReadings(readings, {
      canonical: ['tarot:major:17'],
      include_roles: ['jumper'],
    });
    expect(ids(jumpers)).toEqual(['r1']);
    expect(jumpers[0]?.placements).toHaveLength(1);
  });

  it('date range: from inclusive, to exclusive, compared as instants', () => {
    const range = { from: '2026-02-18T15:30:00Z', to: '2026-03-20T09:00:00+08:00' };
    expect(ids(selectReadings(readings, { date_range: range }))).toEqual(['r2', 'r3']);
  });
});

describe('cardFrequency', () => {
  const f = cardFrequency(all);
  const group = (space: string, method: string) =>
    f.groups.find((g) => g.key_space === space && g.method === method);

  it('pools canonical tarot keys across 78-card decks', () => {
    const g = group('canonical', 'tarot');
    expect(g).toMatchObject({ deck_ids: ['rws-1909', 'thoth'], deck_size: 78, n: 8, p: 1 / 78 });
    expect(g?.expected).toBeCloseTo(8 / 78, 15);
    expect(g?.caveats).toEqual(['multiple_comparisons', 'small_sample']);
    expect(g?.cards.map((c) => [c.key, c.count])).toEqual([
      ['tarot:major:16', 3],
      ['tarot:cups:03', 1],
      ['tarot:pentacles:07', 1],
      ['tarot:pentacles:king', 1],
      ['tarot:swords:queen', 1],
      ['tarot:wands:01', 1],
    ]);
    const tower = g?.cards[0];
    // P(X ≥ 3) = 1 − q^8 − 8pq^7 − 28p²q^6 with p = 1/78, q = 77/78 (the lower side holds no outcome
    // as unlikely as 3, since P(0) = q^8 ≈ 0.90).
    expect(tower?.p_value).toBeCloseTo(0.000112447808325799, 15);
    expect(tower?.ratio).toBeCloseTo(3 / (8 / 78), 12);
    expect(tower?.recurring).toBe(true);
    // Seen once: ratio 9.75 but p = 1 − q^8 = 0.0981, and one draw is not a recurrence anyway.
    expect(g?.cards[1]).toMatchObject({ key: 'tarot:cups:03', recurring: false });
    expect(g?.cards[1]?.p_value).toBeCloseTo(0.09807800137769111, 14);
    expect(g?.cards[1]?.card_refs).toEqual(['rws-1909/cups-03']);
    expect(g?.cards[2]?.card_refs).toEqual(['thoth/disks-07']);
  });

  it('keeps cards without canonical keys per deck, and never flags a single draw', () => {
    const g = group('card_ref', 'tarot');
    expect(g).toMatchObject({ deck_ids: ['rws-1909'], n: 1 });
    // SPEC's rule alone would flag this (1 ≥ 2/78 and p = 1/78 < 0.05); min_count 2 does not.
    expect(g?.cards[0]).toMatchObject({ key: 'rws-1909/custom-x', count: 1, recurring: false });
    expect(g?.cards[0]?.p_value).toBeCloseTo(1 / 78, 15);
  });

  it('pools Lenormand separately: P(X ≥ 2) for n = 6, p = 1/36', () => {
    const g = group('canonical', 'lenormand');
    expect(g).toMatchObject({ deck_size: 36, n: 6 });
    expect(g?.cards.map((c) => [c.key, c.count, c.recurring])).toEqual([
      ['lenormand:01', 2, true],
      ['lenormand:02', 2, true],
      ['lenormand:03', 1, false],
      ['lenormand:04', 1, false],
    ]);
    // 1 − (35/36)^6 − 6·(1/36)·(35/36)^5
    expect(g?.cards[0]?.p_value).toBeCloseTo(0.010743132472754501, 14);
  });

  it('labels itself a heuristic', () => {
    expect(f.heuristic).toBe(true);
    expect(f.rule).toEqual({
      min_count: 2,
      min_ratio: 2,
      alpha: 0.05,
      test: 'binomial_two_sided_small_p_values',
    });
  });
});

describe('orientationDistribution', () => {
  it('shares per deck', () => {
    expect(orientationDistribution(all)).toEqual([
      {
        deck_id: 'lenormand-classic',
        n: 6,
        orientations: [{ key: 'upright', count: 6, share: 1 }],
      },
      {
        deck_id: 'rws-1909',
        n: 8, // r1 3, r2 3, r3 2 (the tower and custom-x; the Thoth card counts for thoth)
        orientations: [
          { key: 'upright', count: 5, share: 5 / 8 },
          { key: 'reversed', count: 3, share: 3 / 8 },
        ],
      },
      { deck_id: 'thoth', n: 1, orientations: [{ key: 'upright', count: 1, share: 1 }] },
    ]);
  });
});

describe('tarotBalance', () => {
  it('classifies by canonical key first, elements from correspondences then the suit', () => {
    expect(tarotBalance(all)).toEqual({
      n: 9,
      majors: 3,
      minors: 5,
      courts: 2,
      unknown: 1,
      majors_ratio: 3 / 8,
      court_ratio: 2 / 8,
      suits: [
        { key: 'pentacles', count: 2, share: 2 / 5 },
        { key: 'cups', count: 1, share: 1 / 5 },
        { key: 'swords', count: 1, share: 1 / 5 },
        { key: 'wands', count: 1, share: 1 / 5 },
      ],
      // cups → Water (card, lower-cased); swords → air (default); wands → air (card override);
      // pentacles king → earth (default); disks 07 → earth (card).
      elements: [
        { key: 'air', count: 2, share: 2 / 5 },
        { key: 'earth', count: 2, share: 2 / 5 },
        { key: 'water', count: 1, share: 1 / 5 },
        { key: 'fire', count: 0, share: 0 },
      ],
    });
  });
});

describe('timeSeries', () => {
  const t = timeSeries(all);

  it('buckets on the reading wall clock', () => {
    expect(t.readings).toBe(5);
    expect(t.iso_week).toEqual([
      { key: '2026-W08', count: 2 },
      { key: '2026-W10', count: 1 },
      { key: '2026-W12', count: 2 },
    ]);
    expect(t.month).toEqual([
      { key: '2026-02', count: 2 },
      { key: '2026-03', count: 3 },
    ]);
    // r3 is Tuesday in New York although it is already Wednesday in UTC.
    expect(t.weekday.map((w) => w.count)).toEqual([0, 2, 1, 0, 1, 1, 0]);
  });

  it('农历 months and moon octants come from the providers', () => {
    expect(t.lunar_month).toEqual([
      { key: '2026-01', lunar_year: 2026, month: 1, leap: false, count: 3 },
      { key: '2026-02', lunar_year: 2026, month: 2, leap: false, count: 2 },
    ]);
    expect(Object.fromEntries(t.moon_phase.map((m) => [m.phase, m.count]))).toEqual({
      new: 3,
      waxing_crescent: 1,
      first_quarter: 0,
      waxing_gibbous: 0,
      full: 1,
      waning_gibbous: 0,
      last_quarter: 0,
      waning_crescent: 0,
    });
  });

  it('orders a 闰月 after the regular month of the same number', () => {
    const at = (occurred_at: string) => ({ ...(all[0] as StatsReading), occurred_at });
    // HKO T2025: 六月初一 2025-06-25, 闰六月初一 2025-07-25, 七月初一 2025-08-23.
    const keys = timeSeries([
      at('2025-08-23T12:00:00+08:00'),
      at('2025-07-25T12:00:00+08:00'),
      at('2025-07-01T12:00:00+08:00'),
    ]).lunar_month.map((m) => m.key);
    expect(keys).toEqual(['2025-06', '2025-06-leap', '2025-07']);
  });

  it('isoWeek handles year boundaries (ISO 8601)', () => {
    expect(isoWeek('2026-01-01')).toEqual({ key: '2026-W01', weekday: 4 });
    expect(isoWeek('2025-12-29')).toEqual({ key: '2026-W01', weekday: 1 });
    expect(isoWeek('2021-01-03')).toEqual({ key: '2020-W53', weekday: 7 });
    expect(isoWeek('2024-12-30')).toEqual({ key: '2025-W01', weekday: 1 });
  });
});

describe('categoryTrends', () => {
  it('counts categories and tags per month', () => {
    const c = categoryTrends(all);
    expect(c.periods).toEqual(['2026-02', '2026-03']);
    expect(c.categories).toEqual([
      { key: 'love', total: 2, by_period: [{ key: '2026-03', count: 2 }] },
      { key: 'work', total: 2, by_period: [{ key: '2026-02', count: 2 }] },
      { key: null, total: 1, by_period: [{ key: '2026-03', count: 1 }] },
    ]);
    expect(c.tags).toEqual([
      {
        key: 'career',
        total: 3,
        by_period: [
          { key: '2026-02', count: 2 },
          { key: '2026-03', count: 1 },
        ],
      },
      { key: 'lenormand', total: 1, by_period: [{ key: '2026-03', count: 1 }] },
      { key: 'q1', total: 1, by_period: [{ key: '2026-02', count: 1 }] },
    ]);
  });

  it('per ISO week', () => {
    expect(categoryTrends(all, 'iso_week').periods).toEqual(['2026-W08', '2026-W10', '2026-W12']);
  });
});

describe('interpretationQuality', () => {
  const q = interpretationQuality(all);
  const outcomes = (h: number, p: number, d: number, u: number) => [
    { outcome: 'happened', count: h },
    { outcome: 'partly', count: p },
    { outcome: 'did_not', count: d },
    { outcome: 'unclear', count: u },
  ];
  const ratings = (...counts: number[]) => counts.map((count, i) => ({ rating: i + 1, count }));

  it('ignores rejected interpretations and their follow-ups', () => {
    expect(q.accepted).toBe(4);
  });

  it('groups by author', () => {
    expect(q.by_author).toEqual([
      // i1 (4; happened via its prediction, partly via the whole-reading follow-up), i4 (2; did_not)
      {
        key: 'anthropic/claude-x',
        interpretations: 2,
        rated: 2,
        ratings: ratings(0, 1, 0, 1, 0),
        followups: 3,
        outcomes: outcomes(1, 1, 1, 0),
      },
      // i3 (5; the whole-reading follow-up of r1)
      {
        key: 'human',
        interpretations: 1,
        rated: 1,
        ratings: ratings(0, 0, 0, 0, 1),
        followups: 1,
        outcomes: outcomes(0, 1, 0, 0),
      },
      // i5 (unrated; the whole-reading follow-up of r4)
      {
        key: 'openai/gpt-x',
        interpretations: 1,
        rated: 0,
        ratings: ratings(0, 0, 0, 0, 0),
        followups: 1,
        outcomes: outcomes(0, 0, 0, 1),
      },
    ]);
  });

  it('groups by prompt template and version', () => {
    expect(q.by_prompt.map((g) => [g.key, g.interpretations, g.rated, g.followups])).toEqual([
      ['tpl.standard-tarot@1', 2, 2, 3],
      ['none', 1, 1, 1],
      ['tpl.lenormand-gt@2', 1, 0, 1],
    ]);
  });
});

describe('lenormandStats', () => {
  it('counts orthogonal neighbours and houses', () => {
    expect(lenormandStats(all)).toEqual({
      grid_readings: 2,
      adjacent_pairs: [
        { a: 'lenormand:01', b: 'lenormand:02', count: 2 },
        { a: 'lenormand:01', b: 'lenormand:03', count: 1 },
        { a: 'lenormand:02', b: 'lenormand:04', count: 1 },
        { a: 'lenormand:03', b: 'lenormand:04', count: 1 },
      ],
      houses: [
        { key: 'lenormand:01', house: 1, count: 1 },
        { key: 'lenormand:01', house: 2, count: 1 },
        { key: 'lenormand:02', house: 1, count: 1 },
        { key: 'lenormand:02', house: 2, count: 1 },
        { key: 'lenormand:03', house: 3, count: 1 },
        { key: 'lenormand:04', house: 4, count: 1 },
      ],
    });
  });
});

describe('computeStats', () => {
  it('filters once and reports every metric', () => {
    const s = computeStats(readings, { method: 'tarot' });
    expect(s.filter.include_roles).toEqual(['position']);
    expect([s.readings, s.placements]).toEqual([3, 9]);
    expect(s.lenormand.grid_readings).toBe(0);
    expect(s.interpretation_quality.accepted).toBe(3);
    expect(s.time_series.readings).toBe(3);
  });

  it('includes extra roles on request', () => {
    const s = computeStats(readings, { method: 'tarot', include_roles: ['position', 'jumper'] });
    expect(s.placements).toBe(10);
    expect(s.card_frequency.groups[0]?.cards.some((c) => c.key === 'tarot:major:17')).toBe(true);
  });
});
