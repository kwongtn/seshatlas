// MRE.3 T0: helpers for the Reverse engineer specs (`e2e/tests/mre-*.spec.ts`, contracts section 10). A case goes through the real API
// (`/api/rectify/cases`), as the web sends it. The golden answer sets are plain literals, not a generator, each written against the
// built-in question pack `rectification-default` (its question ids and value kinds: packages/packs/methods/rectification-default).
// Server environment for a test: `test.use({ serverEnv: COMPUTE_SERVER_OFF })` (fixtures.ts starts the server with it).
import type {
  CaseView,
  CreateCase,
  PatchCase,
  RectifyCapabilities,
} from '../../packages/core/src/rectify/api.js';
import type {
  AnswerInput,
  CaseSettingsInput,
  Place,
} from '../../packages/core/src/rectify/types.js';
import type { Diary } from '../fixtures.js';
import { startClock } from './m85-clock.js';

/** The clock rule every MRE spec that depends on "now" installs (contracts 11.12). `(page, testInfo)`, as in m85-clock.ts. */
export { startClock as installClock };

/** The operator switch of server-side compute, off (contracts 8). */
export const COMPUTE_SERVER_OFF = { SESHATLAS_COMPUTE_SERVER_ENABLED: 'false' } as const;

/** Kuala Lumpur, the suite's zone (fixtures.ts TZ). A place's id is `p1`..`p5` (contracts 4.2). */
export const KL: Place = {
  id: 'p1',
  name: 'Kuala Lumpur',
  lat: 3.139,
  lon: 101.687,
  tz: 'Asia/Kuala_Lumpur',
};

/** Case settings as the set-up screen would send them. */
export const SETTINGS = {
  /** A pillar-only start: no place (contracts 4.2). */
  noPlace: {},
  /** Kuala Lumpur, female, a range of 1990 (entered as solar dates). */
  kualaLumpur1990: {
    places: [KL],
    gender: 'female',
    range: { from: '1990-01-01', to: '1990-12-31', entered_as: 'solar' },
  },
} satisfies Record<string, CaseSettingsInput>;

/** Answer sets with literal values. Each key is a question of the built-in pack and each value its predicate's kind. */
export const GOLDEN = {
  /** Year pillar 庚午 (stem 6, branch 6), the 1990 pillar: a pillar answer, no place needed. */
  yearPillar: {
    year_pillar: {
      state: 'answered',
      value: { kind: 'ganzhi', ganzhi: { stem: 6, branch: 6 } },
      confidence: 'certain',
    },
  },
  /** A written date range and a written clock span, both with a stated precision. */
  dateAndClock: {
    birth_period: {
      state: 'answered',
      value: { kind: 'date_range', from: '1990-01-01', to: '1990-12-31' },
      confidence: 'think_so',
    },
    doc_birth_clock: {
      state: 'answered',
      value: { kind: 'clock', from: '06:00', to: '06:30' },
      precision: '5min',
      confidence: 'certain',
    },
  },
  /** A sun-state answer (it needs a place, contracts 4.2). */
  darkOrLight: {
    dark_or_light: {
      state: 'answered',
      value: { kind: 'choice', option: 'dark' },
      confidence: 'think_so',
    },
  },
  /** The person pressed Skip: inert for the engine, kept in the case. */
  skipped: { weekday: { state: 'skipped' } },
} satisfies Record<string, Record<string, AnswerInput>>;

/** `POST /api/rectify/cases`: the title is the only required field; answers and settings default to empty and the defaults. */
export function createCase(diary: Diary, body: CreateCase): Promise<CaseView> {
  return diary.send<CaseView>('POST', '/api/rectify/cases', body);
}

/** `GET /api/rectify/cases/:id`: the case as the server holds it. Never writes. */
export function readCase(diary: Diary, id: string): Promise<CaseView> {
  return diary.send<CaseView>('GET', `/api/rectify/cases/${id}`);
}

/** `PATCH /api/rectify/cases/:id`: autosave. Answers merge by key; settings replace the whole group. */
export function patchCase(diary: Diary, id: string, body: PatchCase): Promise<CaseView> {
  return diary.send<CaseView>('PATCH', `/api/rectify/cases/${id}`, body);
}

/** `GET /api/rectify/capabilities`: what the runners provide here and whether server-side compute is available. */
export function capabilities(diary: Diary): Promise<RectifyCapabilities> {
  return diary.get<RectifyCapabilities>('/api/rectify/capabilities');
}
