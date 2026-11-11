// MRE.2b B2: the battery. 30 golden people (E5a, `goldenPeople`) through the REAL `rectification-default` pack (the folder read with
// `readPackDir`, parsed with the pack loader's YAML reader, built with `buildQuestionPack`), each degraded to two answer sets:
//   whole  four to five facts whose boundaries fall on whole seconds (pillars, 时辰, clock, weekday, 农历, 起运, date range);
//   root   facts whose edges are found by bisection (sun, Moon sign, ASC, MC) plus the month pillar to bound the date.
// Seeded (`mulberry32`, GOLDEN_SEED); nothing here reads a clock or a random source. Node only (the browser gets plain JSON params).
import { join } from 'node:path';
import { readPackDir } from '../../../../packages/core/src/node/read-dir.js';
import { parseYaml } from '../../../../packages/core/src/packs/yaml.js';
import { ascMc } from '../../../../packages/core/src/rectify/angles/index.js';
import { buildTzSegments } from '../../../../packages/core/src/rectify/civil/index.js';
import { buildQuestionPack } from '../../../../packages/core/src/rectify/pack/index.js';
import {
  type GoldenPerson,
  goldenEntry,
  goldenPeople,
  permute,
} from '../../../../packages/core/src/rectify/testing/golden.js';
import { mulberry32 } from '../../../../packages/core/src/rectify/testing/prng.js';
import {
  type AnswersMap,
  type AnswerValue,
  CaseSettings,
  GOLDEN_SEED,
  type QuestionPack,
} from '../../../../packages/core/src/rectify/types.js';
import { REPO } from '../../paths.js';
import type { DeriveParams } from './run.js';

export const PEOPLE = 30;
export const PACK_DIR = join(REPO, 'packages/packs/methods/rectification-default');
const DAY = 86_400_000;
const YEAR = 366 * DAY;

/** The golden fact names (E5a's, plus `asc_sign` and `mc_sign` made here from K3's `ascMc`) and the question of the real pack that asks each. */
const PACK_ID: Readonly<Record<string, string>> = {
  pillar_year: 'year_pillar',
  pillar_month: 'month_pillar',
  pillar_day: 'day_pillar',
  pillar_hour: 'hour_pillar',
  hour_branch: 'birth_hour_branch',
  sun_state: 'dark_or_light',
  weekday: 'weekday',
  lunar_date: 'lunar_birthday',
  zodiac_animal: 'zodiac_animal',
  yun_age: 'yun_age',
  moon_sign: 'moon_sign',
  asc_sign: 'rising_sign',
  mc_sign: 'midheaven_sign',
  clock_span: 'birth_clock_rough',
  date_span: 'birth_period',
};
/** Facts that pin a date or an hour with whole-second boundaries; two of these are drawn (seeded) beside `pillar_day` and `date_span`. */
const WHOLE_POOL = [
  'pillar_year',
  'pillar_month',
  'pillar_hour',
  'hour_branch',
  'weekday',
  'lunar_date',
  'zodiac_animal',
  'yun_age',
  'clock_span',
];
const ROOT_KEYS = ['sun_state', 'moon_sign', 'asc_sign', 'mc_sign'];
/** A sign fact is left out this close to a sign edge, so the bisected edge cannot exclude the true minute (E5a does the same for the Moon). */
const SIGN_EDGE_DEG = 0.05;

export type SetKind = 'whole' | 'root';
export interface DeriveCase {
  id: string;
  person: string;
  kind: SetKind;
  /** The true instant: it must lie inside a listed window. */
  truth: number;
  /** The fact names this set holds (a fact the person lacks is already left out). */
  facts: string[];
  /** True when at least one root-found kind is present, so the root-found tolerance applies. */
  hasRoot: boolean;
  params: DeriveParams;
}
export interface DeriveBattery {
  pack: QuestionPack;
  cases: DeriveCase[];
}

export async function loadRealPack(): Promise<QuestionPack> {
  const files = await readPackDir(PACK_DIR);
  const data: Record<string, unknown> = {};
  for (const name of ['questions.yaml', 'schools.yaml']) {
    const bytes = files.get(name);
    if (!bytes) throw new Error(`rectification-default has no ${name}`);
    const r = parseYaml(new TextDecoder().decode(bytes), name);
    if (!r.ok) throw new Error(`${name} does not parse`);
    data[name] = r.value;
  }
  const pack = buildQuestionPack('rectification-default@1.0.0', data);
  if (!pack) throw new Error('rectification-default does not build');
  return pack;
}

function angleFacts(p: GoldenPerson): Record<string, AnswerValue> {
  const { asc, mc } = ascMc(p.instant, p.place.lat, p.place.lon);
  const sign = (deg: number): AnswerValue | null =>
    deg % 30 < SIGN_EDGE_DEG || deg % 30 > 30 - SIGN_EDGE_DEG
      ? null
      : { kind: 'sign', sign: Math.floor(deg / 30) };
  const out: Record<string, AnswerValue> = {};
  const a = asc === null ? null : sign(asc);
  const m = sign(mc);
  if (a) out.asc_sign = a;
  if (m) out.mc_sign = m;
  return out;
}

export async function buildDeriveBattery(people = PEOPLE): Promise<DeriveBattery> {
  const pack = await loadRealPack();
  const school = (id: string) => {
    const s = pack.schools.find((x) => x.id === id);
    if (!s) throw new Error(`school ${id}`);
    return { id: s.id, ...s.conventions };
  };
  const cases: DeriveCase[] = [];
  goldenPeople(people).forEach((p, i) => {
    const facts: Record<string, AnswerValue> = { ...p.facts, ...angleFacts(p) };
    const next = mulberry32(GOLDEN_SEED + 31 * i + 17);
    const date = p.local.slice(0, 10);
    const shift = (n: number) =>
      new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
    const settings = CaseSettings.parse({
      range: { from: shift(-183), to: shift(183), entered_as: 'solar' },
      places: [p.place],
      gender: p.gender,
      // Every second person also lets the late 子 hour keep its day: two school variants over the same facts.
      schools: i % 2 === 1 ? [school('common'), school('late_zi_same_day')] : [school('common')],
    });
    const tz = {
      source: { kind: 'server' as const },
      places: {
        [p.place.id]: buildTzSegments(p.place.tz, p.instant - 2 * YEAR, p.instant + 2 * YEAR),
      },
    };
    const sets: Record<SetKind, string[]> = {
      whole: ['pillar_day', 'date_span', ...permute(WHOLE_POOL, next).slice(0, 2)],
      root: ['pillar_month', ...ROOT_KEYS],
    };
    for (const kind of ['whole', 'root'] as const) {
      const keep = sets[kind].filter((k) => facts[k]);
      const answers: AnswersMap = {};
      for (const k of keep) answers[PACK_ID[k] as string] = goldenEntry(facts[k] as AnswerValue);
      cases.push({
        id: `${p.id}-${kind}`,
        person: p.label,
        kind,
        truth: p.instant,
        facts: keep,
        hasRoot: keep.some((k) => ROOT_KEYS.includes(k)),
        params: { runner: 'server', settings, answers, pack, tz },
      });
    }
  });
  return { pack, cases };
}

/** The same case for the browser runner: only the runner kind differs, and it is not part of `input_hash`. */
export const forBrowser = (c: DeriveCase): DeriveParams => ({
  ...c.params,
  runner: 'browser-worker',
});
