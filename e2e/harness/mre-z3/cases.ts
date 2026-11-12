// MRE Z3: the cases that are timed. Node only (reads the real packs from disk); a browser gets the plain JSON params. The person is the
// first golden person (Kuala Lumpur, 1982-01-01 01:15), whose true instant lies inside every range below. Real packs, real tz data.
import { join } from 'node:path';
import { readPackDir } from '../../../packages/core/src/node/read-dir.js';
import { parseYaml } from '../../../packages/core/src/packs/yaml.js';
import { ascMc } from '../../../packages/core/src/rectify/angles/index.js';
import { buildTzSegments } from '../../../packages/core/src/rectify/civil/index.js';
import { buildQuestionPack } from '../../../packages/core/src/rectify/pack/index.js';
import {
  type GoldenPerson,
  goldenEntry,
  goldenPeople,
} from '../../../packages/core/src/rectify/testing/golden.js';
import {
  type AnswersMap,
  CaseSettings,
  type Place,
  type QuestionPack,
} from '../../../packages/core/src/rectify/types.js';
import type { DeriveParams } from '../mre-parity/derive/run.js';
import { REPO } from '../paths.js';

const PACKS = join(REPO, 'packages/packs/methods');
export const SHANGHAI: Place = { id: 'p2', lat: 31.23, lon: 121.47, tz: 'Asia/Shanghai' };

/** Reads a pack folder the way the server does (`readPackDir`, the pack loader's YAML reader, `buildQuestionPack`). */
export async function loadPack(folder: string, ref: string): Promise<QuestionPack> {
  const files = await readPackDir(join(PACKS, folder));
  const data: Record<string, unknown> = {};
  for (const name of ['questions.yaml', 'schools.yaml', 'techniques.yaml']) {
    const bytes = files.get(name);
    if (!bytes) continue;
    const r = parseYaml(new TextDecoder().decode(bytes), name);
    if (!r.ok) throw new Error(`${folder}/${name} does not parse`);
    data[name] = r.value;
  }
  const pack = buildQuestionPack(ref, data);
  if (!pack) throw new Error(`${folder} does not build`);
  return pack;
}

export const person = (): GoldenPerson => goldenPeople(6)[0] as GoldenPerson;

/** The person's true facts as answers to the questions of the real default pack (the id of each question there). */
function facts(p: GoldenPerson, keys: readonly string[]): AnswersMap {
  const asc = ascMc(p.instant, p.place.lat, p.place.lon).asc;
  const byKey: Record<string, [string, unknown]> = {
    pillar_year: ['year_pillar', p.facts.pillar_year],
    pillar_day: ['day_pillar', p.facts.pillar_day],
    hour_branch: ['birth_hour_branch', p.facts.hour_branch],
    sun_state: ['dark_or_light', p.facts.sun_state],
    moon_sign: ['moon_sign', p.facts.moon_sign],
    asc_sign: [
      'rising_sign',
      asc === null ? undefined : { kind: 'sign', sign: Math.floor(asc / 30) },
    ],
  };
  const answers: AnswersMap = {};
  for (const k of keys) {
    const [id, value] = byKey[k] as [string, Parameters<typeof goldenEntry>[0] | undefined];
    if (value) answers[id] = goldenEntry(value);
  }
  return answers;
}

const TZ = { id: 'tz', kind: 'tz_rule' as const };
const MAN = { id: 'man', kind: 'manual_offset' as const, minutes: 480 };
const ROOT = ['sun_state', 'moon_sign', 'asc_sign'];

interface Spec {
  name: string;
  /** Calendar years in the range, for the table. */
  years: number;
  from: string;
  to: string;
  keys: readonly string[];
  schools?: readonly string[];
  places?: Place[];
  civil?: unknown[];
}
const R20 = { years: 20, from: '1972-01-01', to: '1991-12-31' };
const R60 = { years: 60, from: '1952-01-01', to: '2011-12-31' };
const R130 = { years: 130, from: '1900-01-01', to: '2030-12-31' };

export const HARD_CASES: readonly Spec[] = [
  { name: '20y none', ...R20, keys: [] },
  { name: '20y year pillar', ...R20, keys: ['pillar_year'] },
  { name: '20y day pillar + hour', ...R20, keys: ['pillar_day', 'hour_branch'] },
  { name: '20y sun + moon + asc', ...R20, keys: ROOT },
  {
    name: '20y year pillar, 3 schools',
    ...R20,
    keys: ['pillar_year'],
    schools: ['common', 'late_zi_same_day', 'lunar_new_year'],
  },
  {
    name: '20y year pillar, 2 civil x 2 schools',
    ...R20,
    keys: ['pillar_year'],
    schools: ['common', 'late_zi_same_day'],
    civil: [TZ, MAN],
  },
  { name: '20y sun + asc, 2 places', ...R20, keys: ['sun_state', 'asc_sign'], places: [SHANGHAI] },
  { name: '20y hour, true solar', ...R20, keys: ['hour_branch'], schools: ['true_solar'] },
  { name: '60y none', ...R60, keys: [] },
  { name: '60y year pillar', ...R60, keys: ['pillar_year'] },
  { name: '60y day pillar + hour', ...R60, keys: ['pillar_day', 'hour_branch'] },
  { name: '60y sun + moon + asc', ...R60, keys: ROOT },
  {
    name: '60y none, 3 schools',
    ...R60,
    keys: [],
    schools: ['common', 'late_zi_same_day', 'lunar_new_year'],
  },
  { name: '60y year pillar, 2 civil', ...R60, keys: ['pillar_year'], civil: [TZ, MAN] },
  { name: '130y none (whole span)', ...R130, keys: [] },
  { name: '130y year pillar (whole span)', ...R130, keys: ['pillar_year'] },
];

/** The ICU of this machine, once per place, for the whole span: built outside every timer, one data set for both runners. */
export async function hardParams(spec: Spec, pack: QuestionPack): Promise<DeriveParams> {
  const p = person();
  const places = [p.place, ...(spec.places ?? [])];
  const school = (id: string) => {
    const s = pack.schools.find((x) => x.id === id);
    if (!s) throw new Error(`school ${id}`);
    return { id: s.id, ...s.conventions };
  };
  const settings = CaseSettings.parse({
    range: { from: spec.from, to: spec.to, entered_as: 'solar' },
    places,
    gender: p.gender,
    ...(spec.schools ? { schools: spec.schools.map(school) } : {}),
    ...(spec.civil ? { civil: spec.civil } : {}),
  });
  return {
    runner: 'server',
    settings,
    answers: facts(p, spec.keys),
    pack,
    tz: {
      source: { kind: 'server' },
      places: Object.fromEntries(
        places.map((x) => [
          x.id,
          buildTzSegments(x.tz, Date.UTC(1899, 11, 1), Date.UTC(2031, 5, 1)),
        ]),
      ),
    },
  };
}
