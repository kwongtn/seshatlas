// CP-3 helpers (docs/CHART-DIAGRAM-PACKS.md, ADR-0134, ADR-0135): the three example diagram packs as zips, the import with the
// importer's acknowledgement through the API, a western diagram pack that reads the birth place (for the place gate), and a small
// glyph-set zip. Test-side only: nothing here is a published value, and every pack is our own geometry (CC0).
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { strToU8, zipSync } from 'fflate';
import type { Diary } from '../fixtures.js';
import { zipDir } from './data.js';
import { REPO } from './paths.js';
import type { Server } from './server.js';

const EXAMPLES = join(REPO, 'packages/packs/examples/diagram');

/** The three example packs of `packages/packs/examples/diagram/`: the folder, the pack id, the kind it draws and the provider (tab). */
export const PACKS = {
  eight: {
    dir: 'feng-shui-compass',
    id: 'diagram-eight-sectors',
    kind: 'pack:diagram-eight-sectors/eight-sectors',
    provider: 'feng-shui',
    ref: 'diagram-eight-sectors@1.0.0',
  },
  maya: {
    dir: 'maya-numerals',
    id: 'diagram-maya-numerals',
    kind: 'pack:diagram-maya-numerals/long-count-numerals',
    provider: 'mesoamerican',
    ref: 'diagram-maya-numerals@1.0.0',
  },
  centres: {
    dir: 'human-design-centres',
    id: 'diagram-nine-centres',
    kind: 'pack:diagram-nine-centres/nine-centres',
    provider: 'human-design',
    ref: 'diagram-nine-centres@1.0.0',
  },
} as const;
export type Example = (typeof PACKS)[keyof typeof PACKS];

/** The credit line the footer of a saved file carries (`diagramCreditLine`, SPEC 12.18), as the example packs write their credits. */
export const CREDIT_LINE = {
  eight: 'diagram diagram-eight-sectors@1.0.0 layout CC0-1.0 Layout by the Seshatlas project, CC0',
  maya: 'diagram diagram-maya-numerals@1.0.0 layout CC0-1.0 Layout by the Seshatlas project, CC0; art CC0-1.0 Shell drawn by the Seshatlas project, CC0',
} as const;

/** The zip of an example pack (files at the archive root, as `POST /api/packs/import` takes it). */
export const exampleZip = (p: Example, edit?: (path: string, text: string) => string): Buffer =>
  zipDir(join(EXAMPLES, p.dir), edit);

/** The same pack with every credit made "personal use only": the mirror leaves its files out (ADR-0135). */
export const personalUse = (path: string, text: string) =>
  path === 'diagram.yaml' ? text.replaceAll('use: shared', 'use: personal') : text;

/** `POST /api/packs/import` with the importer's acknowledgement (`ack=true`) or without it; the raw response. */
export function importDiagram(diary: Diary, buffer: Buffer, ack = true) {
  return diary.request.post('/api/packs/import', {
    headers: { origin: diary.origin, 'x-csrf-token': diary.csrf },
    multipart: {
      file: { name: 'pack.zip', mimeType: 'application/zip', buffer },
      ...(ack ? { ack: 'true' } : {}),
    },
  });
}

/** Installs an example (acknowledged) and checks it went in. */
export async function installExample(
  diary: Diary,
  p: Example,
  edit?: Parameters<typeof exampleZip>[1],
) {
  const r = await importDiagram(diary, exampleZip(p, edit));
  const text = await r.text();
  if (!r.ok()) throw new Error(`import of ${p.id} -> ${r.status()}: ${text}`);
  return JSON.parse(text) as { installed: { ref: string }[] };
}

/**
 * Switches an installed pack on or off in the database. The running server keeps its pack list in memory until a pack is installed, so
 * the caller imports a throwaway pack (`westernPlacePack` under a new id) afterwards: that import makes it read the table again.
 */
export function setPackEnabled(server: Server, packId: string, enabled: boolean) {
  const db = new DatabaseSync(join(server.dataDir, 'db.sqlite'));
  try {
    db.prepare('UPDATE packs SET enabled = ? WHERE pack_id = ?').run(enabled ? 1 : 0, packId);
  } finally {
    db.close();
  }
}

// ---- a western diagram pack that reads the birth place -------------------------------------------------------------------------

type Json = Record<string, unknown> | unknown[] | string | number | boolean | null;
const fn = (name: string, ...args: Json[]) => ({ fn: name, args });
const ptr = (p: string) => ({ ptr: p });
const polar = (r: number, deg: Json) => fn('polar', 150, 150, r, deg);
const OK = fn('eq', ptr('/natal/houses/status'), 'ok');

/**
 * A western pack that reads the cusps of the houses (so `reads_place: true`) and the latitude. With `branch` it draws the cusps and the
 * latitude only when the houses are in the payload (the absent branch: the picture is a picture without the place); without it the cusps
 * are read unguarded and a payload without them cannot be drawn, which the export route answers as `CHART_NEEDS_PLACE`.
 */
export function westernPlacePack(id: string, branch: boolean): Buffer {
  const cusps = {
    for: 'h',
    over: Array.from({ length: 12 }, (_, i) => i),
    ...(branch ? { when: OK } : {}),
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
  };
  const method = {
    schema: 'seshatlas/method/v1',
    id,
    version: '1.0.0',
    name: { en: `Place ring ${branch ? 'with' : 'without'} an absent branch` },
    description: {
      en: 'A test diagram pack: the cusps of the houses on a ring. Our own geometry; names and numbers only.',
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
    kind: 'ring',
    name: { en: `Place ring ${branch ? 'with' : 'without'} an absent branch` },
    provider: 'western-astrology',
    requires: { provider_version: '1' },
    reads: ['/natal/houses/status', '/natal/houses/cusps/*/longitude', '/natal/houses/latitude'],
    reads_place: true,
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
    table: { caption: 'Cusps', columns: ['House'] },
    nodes: [
      {
        type: 'circle',
        key: 'ring',
        layer: 'grid',
        at: [150, 150],
        r: 140,
        tone: 'line.strong',
        width: 1.5,
      },
      cusps,
      {
        type: 'text',
        key: 'where',
        layer: 'terms',
        at: [10, 290],
        text: fn('fmt', ptr('/natal/houses/latitude'), 'fixed2'),
        size: 10,
        tone: 'muted',
        anchor: 'start',
        when: OK,
      },
    ],
  };
  const sample = {
    natal: {
      houses: {
        status: 'ok',
        latitude: 3.139,
        cusps: Array.from({ length: 12 }, (_, i) => ({ longitude: i * 30 })),
      },
    },
  };
  return Buffer.from(
    zipSync({
      'method.yaml': strToU8(JSON.stringify(method)),
      'diagram.yaml': strToU8(JSON.stringify(diagram)),
      'samples/natal.json': strToU8(JSON.stringify(sample)),
    }),
  );
}

// ---- a glyph set of a person's own ---------------------------------------------------------------------------------------------

/** The twenty glyph keys of the Tzolk'in day signs (`labels.maya[sign].glyph`), `tzolkin-imix` to `tzolkin-ajaw`. */
export const DAY_SIGN_GLYPHS = [
  'imix',
  'ik',
  'akbal',
  'kan',
  'chikchan',
  'kimi',
  'manik',
  'lamat',
  'muluk',
  'ok',
  'chuwen',
  'eb',
  'ben',
  'ix',
  'men',
  'kib',
  'kaban',
  'etznab',
  'kawak',
  'ajaw',
].map((n) => `tzolkin-${n}`);

/** A flat zip of a set: `set.yaml` and twenty tiny one-colour SVG files (no script, no link); `edit` changes the manifest or a file. */
export function glyphSetZip(
  id: string,
  name: string,
  over: { svg?: (key: string) => string; licence?: string } = {},
): Buffer {
  const files: Record<string, Uint8Array> = {};
  const lines = [
    `id: ${id}`,
    `name: "${name}"`,
    'adapter: mesoamerican',
    'kind: tzolkin-day-signs',
    `licence: "${over.licence ?? 'CC0-1.0'}"`,
    'attribution: "Drawn for this test, CC0"',
    'monochrome: true',
    'glyphs:',
  ];
  for (const key of DAY_SIGN_GLYPHS) {
    const file = `${key.replace('tzolkin-', '')}.svg`;
    lines.push(`  ${key}: ${file}`);
    files[file] = strToU8(
      over.svg?.(key) ??
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M1 1L9 9M9 1L1 9" stroke="#000" stroke-width="1" fill="none"/></svg>`,
    );
  }
  files['set.yaml'] = strToU8(`${lines.join('\n')}\n`);
  return Buffer.from(zipSync(files));
}
