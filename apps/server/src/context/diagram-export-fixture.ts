// Fixtures of the diagram-pack export tests (CP-3, ADR-0134): the three example packs installed through the real pack install path
// (`installPackFiles`, the one the import route and the boot use: Docker is not needed), and four small western packs of our own for the
// place gate. Test helper only; the packs are our own geometry (CC0), and nothing here is a published value.
import { join } from 'node:path';
import { getProvider } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { strToU8 } from 'fflate';
import type { AppContext } from '../context.js';
import { installPackFiles } from '../packs/install.js';

const EXAMPLES = join(import.meta.dirname, '../../../../packages/packs/examples/diagram');

/** The three example packs of `packages/packs/examples/diagram/`, as the export names them. */
export const EXAMPLE_PACKS = [
  {
    dir: 'feng-shui-compass',
    id: 'diagram-eight-sectors',
    kind: 'pack:diagram-eight-sectors/eight-sectors',
    provider: 'feng-shui',
    file: 'pack-eight-sectors',
  },
  {
    dir: 'maya-numerals',
    id: 'diagram-maya-numerals',
    kind: 'pack:diagram-maya-numerals/long-count-numerals',
    provider: 'mesoamerican',
    file: 'pack-long-count-numerals',
  },
  {
    dir: 'human-design-centres',
    id: 'diagram-nine-centres',
    kind: 'pack:diagram-nine-centres/nine-centres',
    provider: 'human-design',
    file: 'pack-nine-centres',
  },
] as const;
export type ExamplePack = (typeof EXAMPLE_PACKS)[number];

export async function exampleFiles(dir: string): Promise<Map<string, Uint8Array>> {
  return readPackDir(join(EXAMPLES, dir));
}

/** An example pack under another id (a copy, so a test can break, disable or re-version it without touching the original). */
export async function exampleCopy(
  dir: string,
  from: string,
  to: string,
  edit: (name: string, text: string) => string = (_n, t) => t,
): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  for (const [name, bytes] of await exampleFiles(dir)) {
    const text = new TextDecoder().decode(bytes);
    out.set(
      name,
      strToU8(edit(name, name === 'method.yaml' ? text.replace(`id: ${from}`, `id: ${to}`) : text)),
    );
  }
  return out;
}

// `ack: true`: a diagram pack is not installed without the importer's acknowledgement (the installer's gate, CP-3 writer B).
export const install = (app: AppContext, files: ReadonlyMap<string, Uint8Array>) =>
  installPackFiles(app, files, { source: 'import', ack: true });

export const installExamples = async (app: AppContext) => {
  for (const p of EXAMPLE_PACKS) await install(app, await exampleFiles(p.dir));
};

// ---- the western packs of the place gate -------------------------------------------------------------------------------------------

type Json = Record<string, unknown> | unknown[] | string | number | boolean | null;
const ptr = (p: string) => ({ ptr: p });
const fn = (name: string, ...args: Json[]) => ({ fn: name, args });
const polar = (r: number, deg: Json) => fn('polar', 150, 150, r, deg);
const OK = fn('eq', ptr('/natal/houses/status'), 'ok');
const H = Array.from({ length: 12 }, (_, i) => i);

const ring = {
  type: 'circle',
  key: 'ring',
  layer: 'grid',
  at: [150, 150],
  r: 140,
  tone: 'line.strong',
  width: 1.5,
};
/** The first three bodies by their longitude: place-free (the allow-list of `place.ts`). */
const bodies = {
  for: 'b',
  over: [0, 1, 2],
  nodes: [
    {
      type: 'circle',
      key: 'body.{b}',
      layer: 'bodies',
      at: polar(100, ptr('/natal/bodies/{b}/longitude')),
      r: 4,
      tone: 'ink',
      fill: 'ink',
      width: 1,
    },
  ],
};
const cusp = (guard: boolean) => ({
  for: 'h',
  over: H,
  ...(guard ? { when: OK } : {}),
  nodes: [
    {
      type: 'line',
      key: 'cusp.{h}',
      layer: 'houses',
      from: polar(60, ptr('/natal/houses/cusps/{h}/longitude')),
      to: polar(140, ptr('/natal/houses/cusps/{h}/longitude')),
      tone: 'line',
      width: 1,
    },
  ],
});
/** The latitude of the birth place, written as a number: the one thing that must never be in a place-free file. */
const latitude = {
  type: 'text',
  key: 'where',
  layer: 'terms',
  at: [10, 290],
  text: fn('fmt', ptr('/natal/houses/latitude'), 'fixed2'),
  size: 10,
  tone: 'muted',
  anchor: 'start',
  when: OK,
};
/** A houses layer of literal geometry: drawn with or without the place, so a pack that does this has no absent branch. */
const staticHouses = {
  type: 'text',
  key: 'houses.note',
  layer: 'houses',
  at: [10, 20],
  text: 'Houses',
  size: 10,
  tone: 'muted',
  anchor: 'start',
};

const SAMPLE = {
  natal: {
    bodies: [{ longitude: 10 }, { longitude: 100 }, { longitude: 200 }],
    houses: {
      status: 'ok',
      latitude: 3.139,
      cusps: H.map((i) => ({ longitude: i * 30 })),
    },
  },
};

const ALL = [
  '/natal/bodies/*/longitude',
  '/natal/houses/status',
  '/natal/houses/cusps/*/longitude',
  '/natal/houses/latitude',
];

/** The four western packs: what each reads, what it draws without the place, and so how the export must answer. */
export const WEST_PACKS = [
  // Reads the place and has the branch: the houses and the latitude only `when` the houses are there.
  {
    id: 'diagram-test-ring',
    kind: 'ring',
    reads: ALL,
    place: true,
    nodes: [ring, bodies, cusp(true), latitude],
  },
  // Reads the place and has NO branch: the cusps are read unguarded, so a payload without them cannot be drawn.
  {
    id: 'diagram-test-bare',
    kind: 'bare',
    reads: ALL,
    place: true,
    nodes: [ring, bodies, cusp(false)],
  },
  // Reads the place and draws a houses layer of literal geometry without a branch: the backstop on the layer names catches it.
  {
    id: 'diagram-test-static',
    kind: 'static',
    reads: ALL,
    place: true,
    nodes: [ring, bodies, staticHouses],
  },
  // Reads no place (the bodies' longitudes are on the allow-list): never refused for the place.
  {
    id: 'diagram-test-bodies',
    kind: 'bodies',
    reads: ['/natal/bodies/*/longitude'],
    place: false,
    nodes: [ring, bodies],
  },
] as const;
export type WestPack = (typeof WEST_PACKS)[number];
export const westKind = (p: WestPack) => `pack:${p.id}/${p.kind}` as const;

/** The files of one western pack, as the pack reader gives them. */
export function westFiles(p: WestPack, overrides: { provider_version?: string } = {}) {
  const method = {
    schema: 'seshatlas/method/v1',
    id: p.id,
    version: '1.0.0',
    name: { en: `Test ring ${p.kind}` },
    description: {
      en: 'A test diagram pack: the first bodies of a Western chart on a ring. Our own geometry; names and numbers only.',
    },
    publisher: 'seshatlas-test',
    license: {
      spdx: 'CC0-1.0',
      note: 'Our own drawing: no third-party art and no third-party arrangement.',
    },
    adapter: 'chart-diagram',
    input_kind: 'chart',
    data: ['./diagram.yaml', './samples/natal.json'],
  };
  const diagram = {
    schema: 'seshatlas/diagram/v1',
    kind: p.kind,
    name: { en: `Test ring ${p.kind}` },
    provider: 'western-astrology',
    requires: {
      provider_version: overrides.provider_version ?? getProvider('western-astrology')?.version,
    },
    reads: p.reads,
    reads_place: p.place,
    family: 'western',
    canvas: { w: 300, h: 300 },
    credits: [
      {
        what: 'layout',
        licence: 'CC0-1.0',
        author: 'The Seshatlas project',
        attribution: 'Test layout by the Seshatlas project, CC0',
        use: 'shared',
      },
    ],
    table: { caption: 'Bodies', columns: ['Body'] },
    nodes: p.nodes,
  };
  return new Map<string, Uint8Array>([
    ['method.yaml', strToU8(JSON.stringify(method))],
    ['diagram.yaml', strToU8(JSON.stringify(diagram))],
    ['samples/natal.json', strToU8(JSON.stringify(SAMPLE))],
  ]);
}
