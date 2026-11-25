// Shared set-up of the MM.4b server tests (western-blocks-*.test.ts): Swiss Ephemeris in its built-in Moshier mode, so the houses and
// the lots exist; one person born at a known place; the blocks (lots, patterns, parallels and, with the star file, the fixed stars)
// switched on or off through the settings route, as a person does.
import type { BundleRender, EntityCharts, EntityView } from '@seshatlas/core';
import { setEphemerisBackend } from '@seshatlas/core';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

export const AS_OF = '2026-06-15';
export const KL = { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 };
export const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: KL,
};
export const BLOCKS = ['lots', 'patterns', 'parallels', 'fixed_stars'] as const;
export const ALL_ON = { lots: true, patterns: true, parallels: true, fixed_stars: true } as const;
/** The seven keys the blocks add to the `western` group of the settings. */
export const BLOCK_KEYS = [
  'lots',
  'lot_set',
  'sect_rule',
  'patterns',
  'parallels',
  'fixed_stars',
  'star_set',
] as const;

/** The Swiss backend of the real server: the bundled `.se1` files and the bundled `sefstars.txt`, so the star block has its file. */
export const swissWithStars = () =>
  createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
/** The Swiss backend of the fixture's default: no data folder, so no star file (the star block says `needs_data_files`). */
export const swissWithoutStars = () => createSwissBackend({});

export interface Fixture {
  s: TestServer;
  c: TestClient;
  entityId: string;
  readingId: string;
  /** A personal prompt block that uses the block variables and the footer. */
  blockId: string;
  close: () => Promise<void>;
}

/** A server, a signed-in owner whose clipboard and file leave unredacted, one entity with a birth place and a reading about it. */
export async function openFixture(
  env: Record<string, string> = {},
  opts: { stars?: boolean } = {},
): Promise<Fixture> {
  setEphemerisBackend(await (opts.stars ? swissWithStars() : swissWithoutStars()));
  const s = await testServer(env);
  const c = s.client;
  await c.setup();
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', { ...doc, redaction_defaults: { clipboard: 'none', file: 'none' } }),
  );
  const entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Lot Lindqvist',
        gender: 'female',
        birth: BORN,
      }),
      201,
    )
  ).id;
  const readingId = (
    await c.ok<{ reading: { id: string } }>(
      c.post('/api/readings', threeCard({ tags: [], querent: { type: 'entity', id: entityId } })),
      201,
    )
  ).reading.id;
  const blockId = (
    await c.ok<{ id: string }>(
      c.post('/api/prompts/personal/blocks', {
        category: 'context',
        title: { en: 'My western blocks' },
        body: {
          en: [...BLOCKS.map((k) => `{{western.${k}}}`), '{{western.footer}}'].join('\n'),
        },
      }),
      201,
    )
  ).id;
  return {
    s,
    c,
    entityId,
    readingId,
    blockId,
    close: async () => {
      setEphemerisBackend(null);
      await s.close();
    },
  };
}

/** Sets (or, with null, clears) keys of the `western` group the way the Charts form does. */
export const setWestern = (c: TestClient, western: Record<string, unknown>) =>
  c.ok(c.patch('/api/settings/charts', { western }));

/** Switches every block off by clearing the keys: the same as never having set them. */
export const clearBlocks = (c: TestClient) =>
  setWestern(c, Object.fromEntries(BLOCK_KEYS.map((k) => [k, null])));

/** The western chart of the entity as the owner's page gets it (not an egress). */
export async function ownerWestern(f: Fixture, asOf = AS_OF) {
  const d = await f.c.ok<EntityCharts>(f.c.get(`/api/entities/${f.entityId}/charts?as_of=${asOf}`));
  const w = d.charts.find((x) => x.provider_id === 'western-astrology');
  return {
    chart: w,
    payload: (w?.payload ?? null) as {
      options: Record<string, unknown>;
      labels: Record<string, unknown>;
      natal: Record<string, unknown> & {
        lots?: { status: string; reason?: string; lots?: { lot: string; house: number }[] };
        patterns?: { status: string; found?: unknown[] };
        parallels?: { status: string; pairs?: unknown[]; declinations?: unknown[] };
        fixed_stars?: {
          status: string;
          reason?: string;
          star_set?: string;
          conjunctions?: { star: string; body: string; difference: number; orb: number }[];
        };
      };
    } | null,
    text: w?.rendered_text?.en ?? '',
  };
}

/** The bundle preview of the reading with the western variables block, or with the charts section. */
export const bundle = (f: Fixture, body: Record<string, unknown>) =>
  f.c.ok<BundleRender>(f.c.post(`/api/readings/${f.readingId}/bundle-preview`, body));
export const variables = (f: Fixture) => bundle(f, { template_draft: { blocks: [f.blockId] } });
export const chartsSection = (f: Fixture) =>
  bundle(f, { toggles: { charts: true }, variant: 'full' });

export type Profile = 'none' | 'pseudonymize' | 'strip';
export interface Case {
  name: string;
  profile: Profile;
  keep_birth_data: boolean;
  keep_locations: boolean;
  coarsen_dates: 'month' | null;
  /** What `chartsMayLeave` says (the chart gate: the birth date and time). */
  chart: boolean;
  /** What `chartPlaceMayLeave` says (the place gate: the birth place). */
  place: boolean;
}
const kase = (
  profile: Profile,
  keep_birth_data: boolean,
  keep_locations: boolean,
  coarsen_dates: 'month' | null,
  chart: boolean,
  place: boolean,
  note = '',
): Case => ({
  name: `${profile}, keep_birth_data ${keep_birth_data ? 'on' : 'off'}, keep_locations ${keep_locations ? 'on' : 'off'}${coarsen_dates ? ', dates coarsened to the month' : ''}${note}`,
  profile,
  keep_birth_data,
  keep_locations,
  coarsen_dates,
  chart,
  place,
});
/** The redaction settings of SPEC 10.5 that decide the two gates, as the other chart gate tests lay them out. */
export const CASES: Case[] = [
  kase('none', false, false, null, true, true),
  kase('none', false, false, 'month', true, true, ' (coarsening belongs to a profile)'),
  kase('pseudonymize', false, false, null, false, false),
  kase(
    'pseudonymize',
    false,
    true,
    null,
    false,
    true,
    ' (the place gate does not open the birth gate)',
  ),
  kase('pseudonymize', true, false, null, true, false),
  kase('pseudonymize', true, true, null, true, true),
  kase('pseudonymize', true, false, 'month', false, false),
  kase('pseudonymize', true, true, 'month', false, true),
  kase('strip', true, true, null, false, true, ' (the place gate is open, the birth gate is not)'),
  kase('strip', true, false, null, false, false),
];

/** The owner's redaction settings: the clipboard and file defaults are the profile under test. */
export async function configure(c: TestClient, k: Case) {
  const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      redaction_defaults: { clipboard: k.profile, file: k.profile },
      redaction_options: {
        ...cur.redaction_options,
        keep_birth_data: k.keep_birth_data,
        keep_locations: k.keep_locations,
        coarsen_dates: k.coarsen_dates,
      },
    }),
  );
}
