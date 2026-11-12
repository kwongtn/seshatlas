// MRE SO2: the Western soft techniques (packages/core/src/rectify/soft/western) against what only the server has: the built-in
// rectification-default pack (events and techniques included) read from disk, and the Swiss Ephemeris (server-only, so this test lives here as angles-swiss.test.ts does).
// The "error budget" of a technique that accepts astronomy-engine in place of Swiss is measured, not assumed. Seeds are fixed (mulberry32 rule: a
// fixed arithmetic sequence), no random source. Set WESTERN_REPORT=1 to print the measured differences.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildQuestionPack,
  type Capability,
  type EphemerisBackend,
  EVENT_CATEGORIES,
  getEphemerisBackend,
  julianDay,
  type Place,
  type QuestionPack,
  type SoftContext,
  setEphemerisBackend,
  type Technique,
  techniqueIssues,
  westernSoft,
} from '@seshatlas/core';
import { methodsDir } from '@seshatlas/packs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';

const DAY = 86_400_000;
const norm360 = (x: number) => ((x % 360) + 360) % 360;
const wrap180 = (x: number) => norm360(x + 180) - 180;
const report = (line: string) => {
  if (process.env.WESTERN_REPORT) console.info(line);
};
const PLACE: Place = { id: 'p1', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' };
const ASTRONOMY = new Set<Capability>(['kernel.angles', 'ephemeris.astronomy']);
const BOTH = new Set<Capability>(['kernel.angles', 'ephemeris.astronomy', 'ephemeris.swiss']);
const BODIES = [
  'sun',
  'moon',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
] as const;
/** The R3 sequence of Roberts (2018): the i-th point of [0,1)^2, a fixed arithmetic rule. */
const G = 1.324717957244746;
const point = (i: number): [number, number] => [
  (0.5 + (i + 1) / G) % 1,
  (0.5 + (i + 1) / G ** 2) % 1,
];
const Y1900 = Date.UTC(1900, 0, 1);
const Y2030 = Date.UTC(2031, 0, 1);

const ctx = (t: Technique, birth: number, capabilities: ReadonlySet<Capability>): SoftContext => ({
  variant: { civil: 'tz', school: 'common', gender: 'female', place: 'p1' },
  space: [],
  place: PLACE,
  civil: { id: 'tz', kind: 'tz_rule' },
  school: { id: 'common', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
  segments: [],
  margin: 0,
  precision: undefined,
  capabilities,
  technique: t,
  window: { start: birth - 60_000, end: birth + 60_000 },
});

afterEach(() => setEphemerisBackend(null));

describe('the built-in rectification-default pack through the Western techniques', () => {
  const read = (name: string) =>
    parse(readFileSync(join(methodsDir, 'rectification-default', name), 'utf8')) as Record<
      string,
      unknown
    >;
  const pack = buildQuestionPack('rectification-default@1.0.0', {
    'questions.yaml': read('questions.yaml'),
    'techniques.yaml': read('techniques.yaml'),
    'schools.yaml': read('schools.yaml'),
  }) as QuestionPack;
  const western = pack.techniques.filter((t) => t.tradition === 'western');

  it('has the three Western techniques and every rule of them can be read', () => {
    expect(western.map((t) => t.kind)).toEqual([
      'western.transit_to_angle',
      'western.secondary_progression',
      'western.solar_arc',
    ]);
    for (const t of western) expect(techniqueIssues(t)).toEqual([]);
  });

  it('scores every rule of every event at every date precision without a refusal, held never above tried', () => {
    const birth = Date.UTC(1988, 6, 9, 3, 30);
    let rules = 0;
    for (const t of western)
      for (const category of EVENT_CATEGORIES) {
        const expected = t.rules.filter((r) => r.event === category).length;
        for (const date of ['2012-03-14', '2012-03', '2012']) {
          const { score } = westernSoft(
            { kind: 'event', category, date },
            { kind: 'technique_rule', technique: t.id },
            ctx(t, birth, ASTRONOMY),
          );
          expect(score.tried).toBe(expected);
          expect(score.held).toBeLessThanOrEqual(score.tried);
          rules += score.tried;
        }
      }
    expect(rules).toBeGreaterThan(60);
  });
});

describe('astronomy-engine against the Swiss Ephemeris', () => {
  let sw: EphemerisBackend;
  const astronomy = getEphemerisBackend();
  beforeAll(async () => {
    expect(astronomy.id).toBe('astronomy-engine');
    sw = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
  });
  const lon = (b: EphemerisBackend, body: (typeof BODIES)[number], ms: number) => {
    const r = b.body({ body, jd: julianDay(ms), ayanamsa: null });
    if (!r.ok) throw new Error(`${b.id} refused ${body}`);
    return r.lon;
  };
  /** The budget a Western technique declares when it accepts astronomy-engine for Swiss. */
  const BUDGET = 0.02;

  it(`gives Sun to Pluto within ${BUDGET} degrees on 1900-2030`, () => {
    let worst = 0;
    for (let i = 0; i < 300; i++) {
      const [u] = point(i);
      const ms = Y1900 + Math.floor(u * (Y2030 - Y1900));
      for (const body of BODIES)
        worst = Math.max(worst, Math.abs(wrap180(lon(astronomy, body, ms) - lon(sw, body, ms))));
    }
    report(`worst planet longitude gap, astronomy-engine vs Swiss: ${worst.toFixed(5)} deg`);
    expect(worst).toBeLessThanOrEqual(BUDGET);
  });

  it('gives the same held counts through the accepted alternative as through Swiss on seeded cases', () => {
    const t: Technique = {
      id: 'tech_w',
      kind: 'western.transit_to_angle',
      tradition: 'western',
      name: { en: 'Text' },
      enabled_default: false,
      requires: ['kernel.angles', 'ephemeris.swiss'],
      accepts: [{ capability: 'ephemeris.astronomy', error_budget_deg: BUDGET }],
      orb_by_precision: { day: 3, month: 3, year: 3 },
      rules: EVENT_CATEGORIES.map((event) => ({
        id: `r_${event}`,
        event,
        significators: ['planet:venus', 'planet:jupiter', 'planet:saturn', 'angle:asc', 'angle:mc'],
        label: { en: 'Text' },
      })),
      source: 'a test',
    };
    setEphemerisBackend(sw);
    let swissHeld = 0;
    for (let i = 0; i < 60; i++) {
      const [u, v] = point(i);
      const birth = Date.UTC(1940, 0, 1) + Math.floor(u * 50 * 365.25 * DAY);
      const date = new Date(birth + Math.floor(v * 40 * 365.25 * DAY) + DAY)
        .toISOString()
        .slice(0, 10);
      const category = EVENT_CATEGORIES[
        i % EVENT_CATEGORIES.length
      ] as (typeof EVENT_CATEGORIES)[number];
      const call = (caps: ReadonlySet<Capability>) =>
        westernSoft(
          { kind: 'event', category, date },
          { kind: 'technique_rule', technique: t.id },
          ctx(t, birth, caps),
        ).score;
      const viaSwiss = call(BOTH);
      const viaAstronomy = call(ASTRONOMY);
      expect(viaAstronomy, `case ${i}`).toEqual(viaSwiss);
      swissHeld += viaSwiss.held;
    }
    expect(swissHeld).toBeGreaterThan(5); // the comparison is not between two empty answers
  });
});
