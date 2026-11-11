// E7: `derive` with its shared kernel cache and its question bound gives the bytes of the slow way (no cache, every question scored).
import { describe, expect, it } from 'vitest';
import { buildTzSegments } from '../civil/index.js';
import {
  degrade,
  falseFact,
  GOLDEN_FACT_KEYS,
  type GoldenPerson,
  goldenPack,
  goldenPeople,
  permute,
} from '../testing/golden.js';
import { mulberry32 } from '../testing/prng.js';
import { CaseSettings, type DeriveInput, DeriveResult, type QuestionPack } from '../types.js';
import { derive } from './derive.js';
import { buildDeriveInput } from './input.js';

const DAY = 86_400_000;
const people = goldenPeople(6);

const dayOf = (p: GoldenPerson, pad: number) => {
  const d = (n: number) =>
    new Date(Date.parse(`${p.local.slice(0, 10)}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
  return { from: d(-pad), to: d(pad), entered_as: 'solar' as const };
};

/** The golden pack with a reliability and an effort per question, so the ranks differ and the bound has something to decide. */
function variedPack(seed: number): QuestionPack {
  const next = mulberry32(seed);
  const base = goldenPack();
  return {
    ...base,
    questions: base.questions.map((q) => ({
      ...q,
      reliability: Math.round((0.3 + 0.69 * next()) * 100) / 100,
      effort: 1 + Math.floor(next() * 5),
    })),
  };
}

function inputFor(
  p: GoldenPerson,
  o: {
    pad: number;
    pack?: QuestionPack;
    answers?: DeriveInput['answers'];
    keys?: readonly string[];
    settings?: Record<string, unknown>;
  },
): DeriveInput {
  return buildDeriveInput({
    stage: 'hard',
    runner: 'browser-worker',
    settings: CaseSettings.parse({
      range: dayOf(p, o.pad),
      places: [p.place],
      gender: p.gender,
      ...o.settings,
    }),
    answers: o.answers ?? degrade(p, o.keys ?? []),
    pack: o.pack ?? goldenPack(),
    tz: {
      source: { kind: 'server' },
      places: { p1: buildTzSegments(p.place.tz, Date.UTC(1899, 11, 1), Date.UTC(2031, 5, 1)) },
    },
  });
}

const slow = async (input: DeriveInput) =>
  JSON.stringify(await derive(input, undefined, { uncached: true }));
const fast = async (input: DeriveInput) => JSON.stringify(await derive(input));

describe('derive: the cache and the question bound change no byte', () => {
  it('seeded people, answers, ranges, packs, civil rules and genders', async () => {
    const next = mulberry32(61);
    for (let i = 0; i < 12; i++) {
      const p = people[i % people.length] as GoldenPerson;
      const keys = permute([...GOLDEN_FACT_KEYS], next).slice(0, Math.floor(next() * 6));
      const pad = [5, 30, 120, 400][i % 4] as number;
      const settings =
        i % 3 === 0
          ? { gender: 'unknown' }
          : i % 3 === 1
            ? {
                civil: [
                  { id: 'tz', kind: 'tz_rule' },
                  { id: 'fix', kind: 'manual_offset', minutes: 480 },
                ],
              }
            : {};
      const input = inputFor(p, { pad, keys, settings, ...(i % 2 ? { pack: variedPack(i) } : {}) });
      const a = await slow(input);
      expect(await fast(input), `case ${i}`).toBe(a);
      expect(DeriveResult.safeParse(JSON.parse(a)).success).toBe(true);
    }
  }, 120_000);

  it('a contradiction is named the same way (the search shares walks with itself)', async () => {
    for (const [p, pad] of [
      [people[0], 30],
      [people[1], 200],
    ] as const) {
      const f = falseFact(p as GoldenPerson);
      const answers = degrade(p as GoldenPerson, ['pillar_year', 'pillar_month', 'pillar_day']);
      answers[f.key] = f.entry;
      const input = inputFor(p as GoldenPerson, { pad, answers, pack: variedPack(5) });
      const a = await slow(input);
      expect(JSON.parse(a).conflicts.length).toBeGreaterThan(0);
      expect(await fast(input)).toBe(a);
    }
  }, 120_000);

  it('three schools, one of them 真太阳时, two years, no answers', async () => {
    const schools = [
      { id: 'a', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
      { id: 'b', late_zi_next_day: false, true_solar_time: false, year_divide: 'lunar_new_year' },
      { id: 'c', late_zi_next_day: true, true_solar_time: true, year_divide: 'lichun' },
    ];
    const input = inputFor(people[0] as GoldenPerson, { pad: 365, settings: { schools } });
    expect(await fast(input)).toBe(await slow(input));
  }, 120_000);

  it('the cache lives in one call: the same input twice gives the same bytes, and a second derive starts cold', async () => {
    const input = inputFor(people[1] as GoldenPerson, {
      pad: 120,
      keys: ['pillar_day', 'sun_state'],
    });
    const a = await fast(input);
    expect(await fast(input)).toBe(a);
  });
});
