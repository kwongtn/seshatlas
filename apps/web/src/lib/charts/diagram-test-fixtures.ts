// Test fixtures of the diagram packs on the chart page (CP phase 3): the three example packs of `packages/packs/examples/diagram/`, read
// from disk as the TEXT of their files exactly as `GET /api/chart-diagrams/:ref` sends them, with the summary core makes of the compiled
// pack and a checksum of the files. The server is not involved: a test answers the two routes with these.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppError, type DiagramPackFiles } from '@seshatlas/core';
import {
  diagramFilesFromText,
  diagramPackSummary,
  parseChartDiagram,
} from '@seshatlas/core/chartviz';
import { packChecksum } from '@seshatlas/core/node';
import type { Handlers } from '../../test/fake-api.js';

const EXAMPLES = join(import.meta.dirname, '../../../../../packages/packs/examples/diagram');
export const EXAMPLE_NAMES = [
  'maya-numerals',
  'feng-shui-compass',
  'human-design-centres',
] as const;
export type ExampleName = (typeof EXAMPLE_NAMES)[number];

/** The provider each example pack draws (its tab). */
export const EXAMPLE_TAB = {
  'maya-numerals': 'mesoamerican',
  'feng-shui-compass': 'feng-shui',
  'human-design-centres': 'human-design',
} as const satisfies Record<ExampleName, string>;

/** The text of an example pack's own files, keyed as the route sends them (`./diagram.yaml`, `./art.yaml`, `./samples/<name>.json`). */
export function exampleText(name: ExampleName): Record<string, string> {
  const dir = join(EXAMPLES, name);
  const text = (rel: string) => readFileSync(join(dir, rel), 'utf8');
  const files: Record<string, string> = { './diagram.yaml': text('diagram.yaml') };
  if (readdirSync(dir).includes('art.yaml')) files['./art.yaml'] = text('art.yaml');
  for (const f of readdirSync(join(dir, 'samples')).sort())
    files[`./samples/${f}`] = text(`samples/${f}`);
  return files;
}

const NOW = '2026-11-30T09:00:00+08:00';

/** What `GET /api/chart-diagrams/:ref` answers for an example pack (or for these files, when a test changes them). */
export function packFiles(
  name: ExampleName,
  over: { files?: Record<string, string> } = {},
): DiagramPackFiles {
  const method = readFileSync(join(EXAMPLES, name, 'method.yaml'), 'utf8');
  const id = /^id: (\S+)$/m.exec(method)?.[1] as string;
  const version = /^version: (\S+)$/m.exec(method)?.[1] as string;
  const files = over.files ?? exampleText(name);
  // As the server installs it: a character of the outlined set is allowed in an attribution (`diagrams/installed.ts`).
  const parsed = parseChartDiagram(diagramFilesFromText(files).files, {
    packId: id,
    outlineMissing: () => [],
  });
  if (!parsed.pack) throw new Error(`the example pack ${name} did not compile`);
  return {
    summary: diagramPackSummary(parsed.pack, {
      id,
      version,
      installedAt: NOW,
      enabled: true,
      hasGuide: false,
    }),
    hash: packChecksum(new Map(Object.entries(files))) as `sha256:${string}`,
    files,
  };
}

/** The kind id of the picture an example pack draws. */
export const kindOfPack = (p: DiagramPackFiles) =>
  (p.summary.kinds[0] as DiagramPackFiles['summary']['kinds'][number]).kind;

/** The two routes, answered from `packs` (`gone` names refs whose file view answers 404, as a pack removed meanwhile does). */
export function diagramHandlers(
  packs: readonly DiagramPackFiles[],
  gone: readonly string[] = [],
): Pick<Handlers, 'GET /api/chart-diagrams' | 'GET /api/chart-diagrams/:ref'> {
  return {
    'GET /api/chart-diagrams': () => ({ items: packs.map((p) => p.summary) }),
    'GET /api/chart-diagrams/:ref': ({ params }) => {
      const hit = packs.find(
        (p) =>
          (p.summary.id === params.ref || `${p.summary.id}@${p.summary.version}` === params.ref) &&
          !gone.includes(p.summary.id),
      );
      if (!hit) throw new AppError('NOT_FOUND');
      return hit;
    },
  };
}
