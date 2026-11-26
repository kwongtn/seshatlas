// Shared set-up of the MM.5b and MM.5d server tests (vedic-blocks-*.test.ts): the Swiss backend with the bundled ephemeris files, one
// person born at the probe of the status files (1990-01-15 12:00 IST at Ayodhya, a coordinate pair and not a person's place), the three
// block options switched on or off through the settings route as a person does, and a pack importer. Every value pinned from the sky in
// these tests is computed on the Swiss backend and is not a published value, unless the test name says otherwise.
import { join } from 'node:path';
import type { ChartSettingsInput, EntityCharts, EntityView, VedicPayload } from '@seshatlas/core';
import { setEphemerisBackend } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { zipSync } from 'fflate';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import type { ChartSubject } from './charts.js';
import { noonOf } from './charts.js';

export const AS_OF = '2026-06-15';
export const TZ = 'Asia/Kolkata';
export const AYODHYA = { lat: 26.7922, lon: 82.1998 };
export const PROBE = '1990-01-15T12:00:00+05:30';
export const BORN = {
  calendar: 'solar',
  datetime: PROBE,
  tz: TZ,
  time_known: 'exact',
  location: AYODHYA,
};
export const BUILTIN_DIR = join(
  import.meta.dirname,
  '../../../../packages/packs/methods/vedic-default',
);
/** The seven keys the blocks add to the `vedic` group of the settings. */
export const BLOCK_KEYS = [
  'vargas',
  'varga_set',
  'varga_rules',
  'ashtakavarga',
  'ashtakavarga_table',
  'rule_held',
  'rule_set',
] as const;
/** The three keys a block adds to the payload (in this order, between `panchang` and `library`). */
export const PAYLOAD_KEYS = ['vargas', 'ashtakavarga', 'rule_held'] as const;
/** The three prompt variables of the blocks. */
export const BLOCK_VARIABLES = PAYLOAD_KEYS.map((k) => `vedic.${k}`);
export const ALL_ON = { vargas: true, ashtakavarga: true, rule_held: true } as const;
export const FOOTER = 'Computed by vedic v1. This is a calculation, not an interpretation.';

export type Swiss = Awaited<ReturnType<typeof createSwissBackend>>;
export const swissBackend = () =>
  createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });

export interface Fixture {
  s: TestServer;
  c: TestClient;
  swiss: Swiss;
  entityId: string;
  readingId: string;
  /** A personal prompt block holding the three block variables, the five old ones and the footer. */
  blockId: string;
  close: () => Promise<void>;
}

/** A server with Vedic on, an owner whose clipboard and file leave unredacted, one entity born at the probe and a reading about it. */
export async function openFixture(env: Record<string, string> = {}): Promise<Fixture> {
  const swiss = await swissBackend();
  setEphemerisBackend(swiss);
  const s = await testServer(env);
  const c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { vedic: { enabled: true } }));
  const entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Mara Blockwright', birth: BORN }),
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
        title: { en: 'My sidereal blocks' },
        body: {
          en: [
            ...['grahas', 'lagna', 'houses', 'dasha', 'panchang'].map((k) => `{{vedic.${k}}}`),
            ...BLOCK_VARIABLES.map((n) => `{{${n}}}`),
            '{{vedic.footer}}',
          ].join('\n'),
        },
      }),
      201,
    )
  ).id;
  return {
    s,
    c,
    swiss,
    entityId,
    readingId,
    blockId,
    close: () => {
      setEphemerisBackend(null);
      return s.close();
    },
  };
}

/** `charts.vedic` as the person sets it (a PATCH: null clears a key). */
export const setVedic = (c: TestClient, vedic: Record<string, unknown>) =>
  c.ok(c.patch('/api/settings/charts', { vedic }));
export const blocksOn = (c: TestClient, over: Record<string, unknown> = {}) =>
  setVedic(c, { ...ALL_ON, ...over });
export const blocksOff = (c: TestClient) =>
  setVedic(c, Object.fromEntries(BLOCK_KEYS.map((k) => [k, null])));

/** The chart entry of the owner page (`GET /api/entities/:id/charts`), as the web reads it. */
export const vedicEntry = async (c: TestClient, id: string, asOf = AS_OF) =>
  (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=${asOf}`))).charts.find(
    (x) => x.provider_id === 'vedic',
  );
export const vedicPayload = async (c: TestClient, id: string) =>
  (await vedicEntry(c, id))?.payload as VedicPayload | undefined;

/** A source for `chartOptionsFor` and `chartsAsOf`, with the Vedic group as given (no pack: the built-in data). */
export const source = (vedic?: NonNullable<ChartSettingsInput['vedic']>): ChartSource => ({
  tz: TZ,
  late_zi_next_day: false,
  ui_locale: 'en',
  charts: { vedic: { enabled: true, ...vedic } },
});
export const SUBJECT: ChartSubject = {
  birth: { ...BORN, calendar: 'solar', time_known: 'exact' },
  gender: null,
  type: 'person',
  property: null,
  spellings: null,
};
export const WHEN = { at: noonOf(AS_OF, TZ), tz: TZ };

type Files = Map<string, Uint8Array>;
export const editFile = (files: Files, path: string, change: (t: string) => string) =>
  files.set(path, new TextEncoder().encode(change(new TextDecoder().decode(files.get(path)))));
/** The built-in Vedic pack under another id, edited by `change`, imported as a person's own pack (a built-in is never edited, P9). */
export async function importPack(
  c: TestClient,
  id: string,
  change: (files: Files) => void = () => {},
) {
  const files = await readPackDir(BUILTIN_DIR);
  editFile(files, 'method.yaml', (t) =>
    t.replace('id: vedic-default', `id: ${id}`).replace(/^publisher: builtin\n/m, ''),
  );
  change(files);
  const form = new FormData();
  form.set(
    'file',
    new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'p.zip', {
      type: 'application/zip',
    }),
  );
  return c.request('POST', '/api/packs/import', { form });
}
/** The seven files of 5a and nothing else: the pack of a person who has not written the block files. */
export const withoutBlockFiles = (files: Files) => {
  for (const f of ['vargas', 'ashtakavarga', 'rules']) {
    files.delete(`${f}.yaml`);
    editFile(files, 'method.yaml', (t) => t.replace(new RegExp(`\\n\\s*- \\./${f}\\.yaml`), ''));
  }
};
export const putActive = async (c: TestClient, active: Record<string, string>) => {
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
  return c.put('/api/settings', { ...cur, method_packs: { active } });
};
