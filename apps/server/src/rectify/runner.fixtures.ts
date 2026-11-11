// TEST HELPERS (MRE R2a): golden synthetic people (E5a, seeded) turned into server derive inputs. Not part of the build.
import { CaseSettings, type DeriveInput, type DeriveStage } from '@seshatlas/core';
import {
  degrade,
  type GoldenPerson,
  goldenPack,
  goldenPeople,
} from '../../../../packages/core/src/rectify/testing/golden.js';
import { serverDeriveInput } from './tz.js';

export const DAY = 86_400_000;
export const FIXTURE_WORKER = new URL('./runner.fixture-worker.ts', import.meta.url);
export const people = (n: number): GoldenPerson[] => goldenPeople(n);

/** The local date of a person's birth +- `pad` days (the search range of a small, quick case). */
const rangeOf = (p: GoldenPerson, pad: number) => {
  const d = (n: number) =>
    new Date(Date.parse(`${p.local.slice(0, 10)}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
  return { from: d(-pad), to: d(pad), entered_as: 'solar' as const };
};

/** A server derive input for a golden person: the given true facts, the range around the birth, the person's place and gender. */
export function inputFor(
  p: GoldenPerson,
  o: {
    keys: readonly string[];
    padDays?: number;
    stage?: DeriveStage;
    settings?: Partial<CaseSettings>;
  } = {
    keys: [],
  },
): DeriveInput {
  const settings = CaseSettings.parse({
    range: rangeOf(p, o.padDays ?? 30),
    places: [p.place],
    gender: p.gender,
    ...o.settings,
  });
  return serverDeriveInput({
    stage: o.stage ?? 'hard',
    settings,
    answers: degrade(p, o.keys),
    pack: goldenPack(),
  });
}

/** A soft-stage input whose one technique REQUIRES `ephemeris.swiss`: the worker must register the Swiss backend to run it. No windows to score. */
export function softSwissInput(): DeriveInput {
  const hard = inputFor(people(1)[0] as GoldenPerson, { keys: [], settings: { places: [] } });
  const technique = {
    id: 'swiss_probe',
    kind: 'western.transit_to_angle' as const,
    tradition: 'western' as const,
    name: { en: 'Swiss probe' },
    enabled_default: false,
    requires: ['kernel.angles' as const, 'ephemeris.swiss' as const],
    orb_by_precision: { day: 1, month: 2, year: 3 },
    rules: [],
    source: 'test fixture',
  };
  return {
    ...hard,
    stage: 'soft',
    settings: { ...hard.settings, soft: { enabled: true, techniques: [technique.id] } },
    pack: { ...hard.pack, techniques: [technique] },
    windows: [],
    technique_ids: [technique.id],
  };
}
