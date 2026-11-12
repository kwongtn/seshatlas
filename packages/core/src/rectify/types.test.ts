import { describe, expect, expectTypeOf, it } from 'vitest';
import type { CasePurgeResult } from './api.js';
import { intIn, mulberry32 } from './testing/prng.js';
import {
  AnswerEntry,
  AnswerInput,
  AnswerValue,
  CaseSettings,
  DeriveInput,
  DeriveResult,
  HARD_PREDICATE_KINDS,
  type HardEvaluation,
  IntervalSet,
  PREDICATE_REQUIRES,
  PREDICATE_VALUE_KINDS,
  type PruneInput,
  Question,
  RUNNER_PROVIDES,
  RuleRef,
  type SoftEvaluation,
  TimeWindow,
  UnitCounts,
  WorkerEvent,
} from './types.js';

const at = '2026-11-06T10:00:00+08:00';

describe('rectify types', () => {
  it('a pillar answer needs a 干支 whose stem and branch share parity', () => {
    expect(AnswerValue.safeParse({ kind: 'ganzhi', ganzhi: { stem: 0, branch: 0 } }).success).toBe(
      true,
    );
    expect(AnswerValue.safeParse({ kind: 'ganzhi', ganzhi: { stem: 0, branch: 1 } }).success).toBe(
      false,
    );
  });

  it('only an answered question has a value', () => {
    expect(AnswerInput.safeParse({ state: 'skipped' }).success).toBe(true);
    expect(AnswerInput.safeParse({ state: 'answered' }).success).toBe(false);
    expect(
      AnswerInput.safeParse({ state: 'skipped', value: { kind: 'text', text: 'x' } }).success,
    ).toBe(false);
    const entry = { state: 'cleared', answered_at: at, history: [] };
    expect(AnswerEntry.safeParse(entry).success).toBe(true);
    expect(
      AnswerEntry.safeParse({
        ...entry,
        history: Array.from({ length: 6 }, () => ({ state: 'cleared', answered_at: at })),
      }).success,
    ).toBe(false);
  });

  it('empty settings parse to the defaults: the case needs only a title', () => {
    const s = CaseSettings.parse({});
    expect(s.range).toBeNull();
    expect(s.runner_order).toEqual(['browser-worker', 'server']);
    expect(s.soft.enabled).toBe(false);
    expect(CaseSettings.safeParse({ unknown_key: 1 }).success).toBe(false);
  });

  it('interval sets are sorted, disjoint and not touching', () => {
    expect(
      IntervalSet.safeParse([
        { start: 0, end: 5 },
        { start: 6, end: 9 },
      ]).success,
    ).toBe(true);
    expect(
      IntervalSet.safeParse([
        { start: 0, end: 5 },
        { start: 5, end: 9 },
      ]).success,
    ).toBe(false);
    expect(IntervalSet.safeParse([{ start: 4, end: 4 }]).success).toBe(false);
  });

  it('a soft question must name a technique rule, a hard one a hard kind', () => {
    const base = {
      id: 'q1',
      category: 'events',
      reliability: 0.5,
      effort: 1,
      text: { en: 'a' },
      why: { en: 'b' },
    };
    expect(
      Question.safeParse({ ...base, strength: 'hard', predicate: { kind: 'weekday' } }).success,
    ).toBe(true);
    expect(
      Question.safeParse({ ...base, strength: 'soft', predicate: { kind: 'weekday' } }).success,
    ).toBe(false);
    expect(
      Question.safeParse({
        ...base,
        strength: 'soft',
        predicate: { kind: 'technique_rule', technique: 't1' },
      }).success,
    ).toBe(true);
  });

  it('every hard kind has value kinds and requirements; the server provides everything the browser does', () => {
    for (const k of HARD_PREDICATE_KINDS) {
      expect(PREDICATE_VALUE_KINDS[k].length).toBeGreaterThan(0);
      for (const c of PREDICATE_REQUIRES[k]) expect(RUNNER_PROVIDES.server).toContain(c);
    }
    for (const c of RUNNER_PROVIDES['browser-worker']) expect(RUNNER_PROVIDES.server).toContain(c);
    expect(RUNNER_PROVIDES['browser-worker']).not.toContain('ephemeris.swiss');
  });

  it('the worker protocol has a closed set of events', () => {
    expect(WorkerEvent.safeParse({ type: 'heartbeat', job: 'j1', at_ms: 500 }).success).toBe(true);
    expect(WorkerEvent.safeParse({ type: 'error', job: 'j1', code: 'CANCELLED' }).success).toBe(
      true,
    );
    expect(WorkerEvent.safeParse({ type: 'error', job: 'j1', code: 'SOMETHING' }).success).toBe(
      false,
    );
  });

  it('a derive input is checked as a whole', () => {
    expect(DeriveInput.safeParse({}).success).toBe(false);
  });

  it('the prune path takes intervals only: a soft score does not type-check (P-rule, contracts 11)', () => {
    const hard: HardEvaluation = { kind: 'hard', intervals: [] };
    const soft: SoftEvaluation = { kind: 'soft', score: { held: 1, tried: 2 } };
    const ok: PruneInput = [hard];
    // @ts-expect-error a soft evaluation is not a hard one
    const bad: PruneInput = [soft];
    expect([ok.length, bad.length]).toEqual([1, 1]);
    expectTypeOf<HardEvaluation>().not.toMatchTypeOf<SoftEvaluation>();
  });

  it('the estimate counts take the optional question-phase fields; the rest stay strict', () => {
    const base = {
      days: 1,
      segments: 1,
      variants: 1,
      sun_days: 0,
      angle_solves: 0,
      charts: 0,
      soft_units: 0,
    };
    expect(
      UnitCounts.safeParse({ ...base, question_segments: 5, question_share: 0.3, search_factor: 1 })
        .success,
    ).toBe(true);
    expect(UnitCounts.safeParse({ ...base, question_share: 1.5 }).success).toBe(false);
    expect(UnitCounts.safeParse({ ...base, bogus: 1 }).success).toBe(false);
    expectTypeOf<CasePurgeResult['purged']['revisions']>().toEqualTypeOf<number>();
  });

  it('the seeded generator is deterministic and stays in range', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    const xs = Array.from({ length: 50 }, () => intIn(a, 3, 9));
    expect(xs).toEqual(Array.from({ length: 50 }, () => intIn(b, 3, 9)));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...xs)).toBeLessThanOrEqual(9);
    expect(new Set(xs).size).toBeGreaterThan(3);
  });

  it('questions_skipped is optional, lists prices, and refuses a negative price or a bad id', () => {
    const skipped = DeriveResult.shape.questions_skipped;
    expect(skipped.safeParse(undefined).success).toBe(true);
    expect(skipped.safeParse([{ id: 'pillar_year', cost_ms: 900, left_ms: 120 }]).success).toBe(
      true,
    );
    expect(skipped.safeParse([{ id: 'pillar_year', cost_ms: -1, left_ms: 0 }]).success).toBe(false);
    expect(skipped.safeParse([{ id: 'Bad Id', cost_ms: 1, left_ms: 0 }]).success).toBe(false);
  });
  it('the per-rule outcome is optional and strict: older results parse, a stray field or a negative index does not (MRE.6 D)', () => {
    const win = {
      id: '1-2000',
      start: 1,
      end: 2000,
      variants: [{ civil: 'tz', school: 'common', gender: 'female', place: null }],
      local: [],
      supported_by: [],
    };
    const support = { held: 1, tried: 2, control: [], holdout_stable: null };
    const ok = (extra: object) =>
      TimeWindow.safeParse({ ...win, support: { ...support, ...extra } }).success;
    expect(ok({})).toBe(true);
    expect(ok({ held_rules: [3], untried_rules: [0, 1] })).toBe(true);
    expect(ok({ held_rules: [-1] })).toBe(false);
    expect(ok({ untried_rules: [1.5] })).toBe(false);
    expect(ok({ held: 1 })).toBe(true);
    expect(ok({ bogus: 1 })).toBe(false);
    const ref = { answer: 'marriage#2', technique: 'western_transit_angles', rule: 'r1' };
    expect(RuleRef.safeParse(ref).success).toBe(true);
    expect(RuleRef.safeParse({ ...ref, extra: 1 }).success).toBe(false);
    expect(RuleRef.safeParse({ ...ref, rule: 'Bad Rule' }).success).toBe(false);
    expect(DeriveResult.shape.rules.safeParse(undefined).success).toBe(true);
    expect(DeriveResult.shape.rules.safeParse([ref]).success).toBe(true);
  });
});
