// Invariants over a generated diary (deterministic integer mixing; no randomness anywhere, P1).
import { describe, expect, it } from 'vitest';
import type { PlacementRole } from '../domain/enums.js';
import { toOffsetTimestamp } from '../time.js';
import { computeStats } from './report.js';
import type { StatsPlacement, StatsReading } from './types.js';

const mix = (i: number) => {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};
const at = <T>(list: readonly T[], i: number): T => list[mix(i) % list.length] as T;

const ZONES = ['Asia/Kuala_Lumpur', 'America/New_York', 'Europe/London', 'Pacific/Auckland'];
const ROLES: PlacementRole[] = ['position', 'position', 'position', 'jumper', 'clarifier', 'extra'];
const SUITS = ['wands', 'cups', 'swords', 'pentacles'];
const RANKS = ['01', '02', '05', '10', 'page', 'knight', 'queen', 'king'];
const OUTCOMES = ['happened', 'partly', 'did_not', 'unclear'] as const;

function tarotCard(i: number): Omit<StatsPlacement, 'role' | 'orientation_key'> {
  if (mix(i) % 5 === 0)
    return {
      card_ref: `rws/m${i % 22}`,
      deck_id: 'rws',
      deck_size: 78,
      canonical: `tarot:major:${String(i % 22).padStart(2, '0')}`,
      card: { arcana: 'major' },
    };
  if (mix(i) % 11 === 0)
    return {
      card_ref: `rws/odd-${i % 3}`,
      deck_id: 'rws',
      deck_size: 78,
      canonical: null,
      card: null,
    };
  const suit = at(SUITS, i + 1);
  const rank = at(RANKS, i + 2);
  return {
    card_ref: `rws/${suit}-${rank}`,
    deck_id: 'rws',
    deck_size: 78,
    canonical: `tarot:${suit}:${rank}`,
    card: { arcana: 'minor', suit, rank },
  };
}

function reading(i: number): StatsReading {
  const method = at(['tarot', 'tarot', 'tarot', 'lenormand', 'oracle'], i);
  const t = Date.UTC(2024, 0, 1) + (mix(i) % (3 * 365)) * 86_400_000 + (mix(i + 7) % 86_400) * 1000;
  const tz = at(ZONES, i + 3);
  const placements: StatsPlacement[] = Array.from({ length: 1 + (mix(i + 9) % 10) }, (_, j) => {
    const k = i * 100 + j;
    const base =
      method === 'tarot'
        ? tarotCard(k)
        : method === 'lenormand'
          ? {
              card_ref: `len/${k % 36}`,
              deck_id: 'len',
              deck_size: 36,
              canonical: `lenormand:${String((k % 36) + 1).padStart(2, '0')}`,
              card: null,
              row: 1 + (j >> 2),
              col: 1 + (j % 4),
              house: j + 1,
            }
          : {
              card_ref: `orc/${k % 44}`,
              deck_id: 'orc',
              deck_size: 44,
              canonical: null,
              card: null,
            };
    return {
      ...base,
      role: at(ROLES, k),
      orientation_key: at(['upright', 'reversed', 'deg:12'], k + 5),
    };
  });
  const interpretations = Array.from({ length: mix(i + 4) % 3 }, (_, j) => ({
    id: `i${i}-${j}`,
    status: at(['accepted', 'accepted', 'rejected', 'pending'] as const, i + j),
    author:
      mix(i + j) % 2
        ? ({ type: 'human' } as const)
        : { type: 'llm' as const, provider: 'p', model: at(['a', 'b'], j) },
    prompt_ref: mix(i + j + 1) % 3 ? { template_id: 'tpl.t', template_version: 1 + (j % 2) } : null,
    rating: mix(i + j + 2) % 4 ? 1 + (mix(i + j + 3) % 5) : null,
  }));
  return {
    id: `r${String(i).padStart(4, '0')}`,
    method,
    deck_id: placements[0]?.deck_id ?? null,
    querent: at(['self', 'anonymous', 'e1'], i + 6),
    occurred_at: toOffsetTimestamp(t, tz),
    tz,
    question_category: at(['work', 'love', null], i + 8),
    tags: [...new Set([at(['a', 'b', 'c'], i), at(['a', 'b', 'd'], i + 1)])],
    placements,
    interpretations,
    followups: Array.from({ length: mix(i + 5) % 3 }, (_, j) => ({
      interpretation_id: j === 0 ? null : (interpretations[0]?.id ?? null),
      outcome: at(OUTCOMES, i + j),
    })),
  };
}

const diary = Array.from({ length: 400 }, (_, i) => reading(i));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const inUnit = (x: number) => x >= 0 && x <= 1;

describe('statistics invariants', () => {
  for (const include_roles of [undefined, ['position', 'jumper', 'clarifier', 'extra']] as const) {
    const s = computeStats(diary, { include_roles });
    const label = include_roles ? 'all roles' : 'positions';

    it(`counts sum to totals (${label})`, () => {
      expect(sum(s.card_frequency.groups.map((g) => g.n))).toBe(s.placements);
      for (const g of s.card_frequency.groups) expect(sum(g.cards.map((c) => c.count))).toBe(g.n);
      expect(sum(s.orientation.map((o) => o.n))).toBe(s.placements);
      for (const o of s.orientation) {
        expect(sum(o.orientations.map((r) => r.count))).toBe(o.n);
        expect(sum(o.orientations.map((r) => r.share))).toBeCloseTo(1, 12);
      }
      const b = s.tarot_balance;
      expect(b.majors + b.minors + b.unknown).toBe(b.n);
      expect(sum(b.suits.map((r) => r.count))).toBeLessThanOrEqual(b.minors);
      expect(sum(b.elements.map((r) => r.count))).toBeLessThanOrEqual(b.minors);
      const t = s.time_series;
      for (const series of [t.iso_week, t.month, t.lunar_month, t.moon_phase, t.weekday])
        expect(sum(series.map((r) => r.count))).toBe(s.readings);
      expect(sum(s.categories.categories.map((c) => c.total))).toBe(s.readings);
      for (const grouping of [
        s.interpretation_quality.by_author,
        s.interpretation_quality.by_prompt,
      ]) {
        expect(sum(grouping.map((g) => g.interpretations))).toBe(s.interpretation_quality.accepted);
        for (const g of grouping) {
          expect(sum(g.ratings.map((r) => r.count))).toBe(g.rated);
          expect(g.rated).toBeLessThanOrEqual(g.interpretations);
          expect(sum(g.outcomes.map((o) => o.count))).toBe(g.followups);
        }
      }
    });

    it(`ratios and p-values lie in [0, 1]; recurring follows the rule (${label})`, () => {
      const b = s.tarot_balance;
      for (const x of [
        b.majors_ratio,
        b.court_ratio,
        ...b.suits.map((r) => r.share),
        ...b.elements.map((r) => r.share),
      ])
        expect(inUnit(x)).toBe(true);
      for (const g of s.card_frequency.groups)
        for (const c of g.cards) {
          expect(inUnit(c.p_value) && inUnit(c.share)).toBe(true);
          expect(c.recurring).toBe(c.count >= 2 && c.count >= 2 * g.expected && c.p_value < 0.05);
        }
    });
  }

  it('is deterministic and independent of input order', () => {
    expect(computeStats([...diary].reverse())).toEqual(computeStats(diary));
  });

  it('a filter only ever narrows', () => {
    const everything = computeStats(diary);
    for (const filter of [
      { method: 'tarot' },
      { querent: 'self' },
      { tags: ['a'] },
      { date_range: { from: '2025-01-01T00:00:00Z' } },
    ]) {
      const s = computeStats(diary, filter);
      expect(s.readings).toBeLessThanOrEqual(everything.readings);
      expect(s.placements).toBeLessThanOrEqual(everything.placements);
    }
    expect(computeStats(diary, { method: 'none-such' }).readings).toBe(0);
  });

  it('an empty selection gives empty, well-formed results', () => {
    const s = computeStats([]);
    expect(s.card_frequency.groups).toEqual([]);
    expect(s.tarot_balance.majors_ratio).toBe(0);
    expect(s.time_series.moon_phase).toHaveLength(8);
    expect(s.time_series.weekday).toHaveLength(7);
    expect(s.interpretation_quality).toEqual({ accepted: 0, by_author: [], by_prompt: [] });
  });
});
